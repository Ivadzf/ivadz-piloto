const { normalizeNumerals } = require('../lib/numerals');
// providers/likeplay.js — provider LikePlay (v0.9.50, 2026-12-14)
//
// Fonte: catálogo "Outros" do app LikePlay (app.likeplay.android),
// storage público do Supabase, sem login/token/Referer. Análise e
// probe na Render aprovados em 2026-12-14 (go do Davi —
// LOOKE-LIKEPLAY-VUMETO-ANALISE.md): 30.676 títulos (21.751 filmes +
// 8.925 séries), MP4 direto Range 206 do IP da Render em CdD,
// Breaking Bad T1E1 e Duna 2 (dub+leg). TV ao vivo fora (Xtream com
// credencial embutida — regra dura). Catálogos Principal/Premium
// fora (pequenos; Premium em servidor caseiro).
//
// Cadeia:
//   1. others/search.json — índice completo (fio 1,58 MB Brotli,
//      decodificado 5,61 MB, ETag c/ revalidação 304 grátis).
//      Itens são tuplas [id, título, kind, nacional, seção, página,
//      pôster, raw, flag]. Casamento por título normalizado
//      (PT + original) + kind + ano ±1; duplicatas entre seções
//      (4.126 títulos) com teto de 4 páginas buscadas por título.
//   2. others/g/<seção>-<página>.json — filme traz `u` (URL de
//      mídia), série traz `e` = [[temporada, episódio, url], …].
//   3. URL streaming.likeplayfilmes.com/r/<hex>/<uuid> -> 302 ->
//      MP4 direto (final às vezes http em IP cru — o player segue;
//      confirmar cleartext no celular). Host pinado fail-closed.
//
// ÁUDIO pela seção/marcador: seções *legendados* ou [LEG]/(LEG) =
// Legendado; nacional + idioma original pt = Original; resto
// presumido Dublado. QUALIDADE: nenhum campo na fonte — 720p
// confirmado pelo Davi no celular nos dois testes (v0.9.51,
// 2026-12-14); cartão rotulado 720p.
//
// BANDA (Render, teto 5 GB/mês): o índice é o custo — 1,58 MB por
// acordada com uso VOD. Singleton lazy (manifest/TV/logo não
// pagam), TTL 6 h com ETag (304 = 0 B), stale em erro, mapa mínimo
// em memória (~11 MB heap). Carregado por https cru com tetos
// próprios (fio ≤ 3 MB, decodificado ≤ 16 MB, timeout 10 s): o
// fetchguard corta corpo em 4 MB e o índice decodificado tem
// 5,61 MB — NÃO subir o teto global (histórico de OOM). A carga é
// compartilhada entre listas simultâneas e limitada pelos tetos;
// se o job de 12 s estourar, ela termina sozinha e popula o cache.
// Páginas: LRU de 4 textos (série ~230 KB fio) + cache do item por
// seção/id (TTL 6 h, teto 300) p/ episódios seguintes da mesma
// série não refazerem a página. Resultado no handler: TTL 60 min
// (URL /r/… sem token; estabilidade entre gerações não provada).
// Sem validação de mídia por request (Range só no probe).

const https = require('node:https');
const zlib = require('node:zlib');

const BASE = 'https://kzfpngibcsosqjedltma.supabase.co/storage/v1/object/public/content-images/others/';
const INDEX_TTL_MS = 6 * 60 * 60 * 1000;
const INDEX_RETRY_MS = 15 * 60 * 1000;
const INDEX_WIRE_CAP = 3 * 1024 * 1024;
const INDEX_DECODED_CAP = 16 * 1024 * 1024;
const INDEX_TIMEOUT_MS = 10000;
const PAGE_TIMEOUT_MS = 8000;
const PAGE_CACHE_MAX = 8; // v0.9.57 banda: pagina de serie ~230 KB fio
const ITEM_CACHE_MAX = 300;
const ITEM_TTL_MS = 24 * 60 * 60 * 1000; // v0.9.57 banda
const MAX_PAGES_PER_TITLE = 4;
const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const MEDIA_RE = /^https:\/\/streaming\.likeplayfilmes\.com\/r\/[0-9a-f]+\/[0-9a-f-]{36}$/i;

let indexState = null; // { at, etag, byTitle: Map<string, candidate[]> }
let indexInflight = null;
const pageCache = new Map(); // "<seção>-<página>" -> { at, text }
const itemCache = new Map(); // "<seção>/<id>" -> { at, item }

function normalize(s) { return normalizeNumerals(normalizeRaw(s)); }
function normalizeRaw(s) {
  return String(s || '')
    .replace(/[\[(]\s*leg\s*[\])]/gi, ' ')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function candidateYear(id, raw) {
  const m = /\((?:19|20)\d{2}\)/.exec(String(raw || '')) ||
    /-((?:19|20)\d{2})(?:-leg|-l)?$/.exec(String(id || ''));
  if (!m) return null;
  const y = Number(m[1] || m[0].slice(1, 5));
  return y >= 1900 && y <= 2100 ? y : null;
}

// v0.9.64: build em chunks com yield — 30,7k itens com normalize
// sincrono bloqueava o event loop (manifest ~2 s sob carga na
// CPU 0.15 da Render). setImmediate a cada 2k devolve o loop
// p/ manifest/listas entre fatias; custo total igual.
async function buildIndex(items) {
  const byTitle = new Map();
  let n = 0;
  for (const it of items) {
    if (++n % 2000 === 0) await new Promise((r) => setImmediate(r));
    if (!Array.isArray(it) || it.length < 8) continue;
    const [id, title, kind, nacional, section, page, , raw] = it;
    if (!id || !title || (kind !== 'movie' && kind !== 'series')) continue;
    if (!section || typeof page !== 'number') continue;
    const leg = /legendado/.test(section) ||
      /[\[(]\s*leg\s*[\])]/i.test(title + ' ' + raw);
    const cand = {
      id, kind, section, page, leg,
      nacional: nacional === 1,
      year: candidateYear(id, raw),
    };
    const keys = new Set([normalize(title), normalize(String(raw || '').replace(/\((?:19|20)\d{2}\)\s*$/, ''))]);
    for (const key of keys) {
      if (!key) continue;
      let arr = byTitle.get(key);
      if (!arr) { arr = []; byTitle.set(key, arr); }
      arr.push(cand);
    }
  }
  return byTitle;
}

// GET cru do índice com tetos próprios (ver cabeçalho). Resolve
// { status, etag, text } — text null no 304.
function fetchIndexRaw(etag) {
  return new Promise((resolve, reject) => {
    const headers = { 'User-Agent': UA, 'Accept-Encoding': 'br, gzip' };
    if (etag) headers['If-None-Match'] = etag;
    const req = https.get(BASE + 'search.json', { headers }, (res) => {
      if (res.statusCode === 304) {
        res.resume();
        return resolve({ status: 304, etag, text: null });
      }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error('LikePlay índice HTTP ' + res.statusCode));
      }
      const enc = String(res.headers['content-encoding'] || '').toLowerCase();
      let stream = res;
      if (enc === 'br') stream = res.pipe(zlib.createBrotliDecompress());
      else if (enc === 'gzip') stream = res.pipe(zlib.createGunzip());
      let wire = 0;
      res.on('data', (chunk) => {
        wire += chunk.length;
        if (wire > INDEX_WIRE_CAP) req.destroy(new Error('LikePlay índice fio > teto'));
      });
      const chunks = [];
      let total = 0;
      stream.on('data', (chunk) => {
        total += chunk.length;
        if (total > INDEX_DECODED_CAP) {
          req.destroy(new Error('LikePlay índice decodificado > teto'));
          return;
        }
        chunks.push(chunk);
      });
      stream.on('end', () => resolve({
        status: 200,
        etag: res.headers.etag || null,
        text: Buffer.concat(chunks, total).toString('utf8'),
      }));
      stream.on('error', reject);
      res.on('error', reject);
    });
    req.setTimeout(INDEX_TIMEOUT_MS, () =>
      req.destroy(new Error('LikePlay índice timeout')));
    req.on('error', reject);
  });
}

async function loadIndex() {
  const now = Date.now();
  if (indexState && now - indexState.at < INDEX_TTL_MS) return indexState;
  if (indexInflight) return indexInflight;
  indexInflight = (async () => {
    try {
      const r = await fetchIndexRaw(indexState && indexState.etag);
      if (r.status === 304 && indexState) {
        indexState.at = Date.now();
        return indexState;
      }
      // Yield antes do parse sincrono de 5,61 MB: requests ja
      // enfileiradas (manifest) passam na frente do bloqueio.
      await new Promise((r2) => setImmediate(r2));
      const json = JSON.parse(r.text);
      const items = json && Array.isArray(json.items) ? json.items : null;
      if (!items || !items.length) throw new Error('LikePlay índice vazio');
      indexState = { at: Date.now(), etag: r.etag, byTitle: await buildIndex(items) };
      console.log('[likeplay] índice carregado: ' + items.length + ' títulos');
      return indexState;
    } catch (err) {
      if (indexState) {
        // Stale em erro: segue com o índice velho, revalida em 15 min.
        indexState.at = Date.now() - INDEX_TTL_MS + INDEX_RETRY_MS;
        console.error('[likeplay] revalidação falhou, índice stale: ' + err.message);
        return indexState;
      }
      throw err; // transitório: handler não cacheia vazio
    } finally {
      indexInflight = null;
    }
  })();
  return indexInflight;
}

async function fetchPage(section, page) {
  const key = section + '-' + page;
  const hit = pageCache.get(key);
  if (hit && Date.now() - hit.at < ITEM_TTL_MS) {
    pageCache.delete(key);
    pageCache.set(key, hit); // LRU: mais recente por último
    return hit.text;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PAGE_TIMEOUT_MS);
  try {
    const res = await fetch(BASE + 'g/' + key + '.json', {
      headers: { 'User-Agent': UA },
      signal: controller.signal,
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error('LikePlay página HTTP ' + res.status);
    const text = await res.text();
    pageCache.set(key, { at: Date.now(), text });
    while (pageCache.size > PAGE_CACHE_MAX) {
      pageCache.delete(pageCache.keys().next().value);
    }
    return text;
  } finally {
    clearTimeout(timer);
  }
}

async function resolveItem(cand) {
  const key = cand.section + '/' + cand.id;
  const hit = itemCache.get(key);
  if (hit && Date.now() - hit.at < ITEM_TTL_MS) return hit.item;
  const text = await fetchPage(cand.section, cand.page);
  if (!text) return null;
  let json;
  try { json = JSON.parse(text); } catch { return null; }
  const items = json && Array.isArray(json.items) ? json.items : [];
  const item = items.find((i) => i && i.id === cand.id) || null;
  if (item) {
    // Guarda só o necessário (URL do filme / episódios da série).
    const slim = item.k === 'series'
      ? { k: 'series', e: Array.isArray(item.e) ? item.e : [] }
      : { k: 'movie', u: item.u || null };
    itemCache.set(key, { at: Date.now(), item: slim });
    while (itemCache.size > ITEM_CACHE_MAX) {
      itemCache.delete(itemCache.keys().next().value);
    }
    return slim;
  }
  return null;
}

function audioTitle(cand, info) {
  if (cand.leg) return 'Legendado';
  if (cand.nacional && info && info.originalLanguage === 'pt') return 'Original';
  return 'Dublado';
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  if (!info || !info.title) return [];
  const kind = mediaType === 'movie' ? 'movie'
    : mediaType === 'tv' ? 'series' : null;
  if (!kind || (kind === 'series' && (!season || !episode))) return [];

  const index = await loadIndex();
  const seen = new Set();
  const candidates = [];
  for (const t of [info.title, info.originalTitle]) {
    const key = normalize(t);
    if (!key) continue;
    for (const cand of index.byTitle.get(key) || []) {
      if (cand.kind !== kind) continue;
      const dedupeKey = cand.section + '/' + cand.id;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      let yearScore = 2; // ano do candidato desconhecido
      if (info.year && cand.year) {
        const diff = Math.abs(cand.year - info.year);
        if (diff > 1) continue;
        yearScore = diff;
      } else if (!info.year) {
        yearScore = 1;
      }
      candidates.push({ cand, yearScore });
    }
  }
  if (!candidates.length) return [];
  // Ano exato primeiro; dublado antes de legendado (os dois entram
  // se couberem no teto de páginas).
  candidates.sort((a, b) =>
    (a.yearScore - b.yearScore) || ((a.cand.leg ? 1 : 0) - (b.cand.leg ? 1 : 0)));

  const out = [];
  const seenUrls = new Set();
  let pagesFetched = 0;
  let haveDub = false;
  let haveLeg = false;
  for (const { cand } of candidates) {
    if (pagesFetched >= MAX_PAGES_PER_TITLE) break;
    if (kind === 'movie' && haveDub && haveLeg) break;
    if (kind === 'series' && out.length) break;
    if (cand.leg && haveLeg) continue;
    if (!cand.leg && haveDub && kind === 'movie') {
      // Já tem dublado: só busca mais página se for o legendado.
      continue;
    }
    pagesFetched++;
    let item;
    try {
      item = await resolveItem(cand);
    } catch (err) {
      // Página falhou: tenta o próximo candidato; se nenhum der,
      // o erro sobe como transitório p/ não cachear vazio.
      if (!out.length && pagesFetched >= MAX_PAGES_PER_TITLE) throw err;
      continue;
    }
    if (!item) continue;
    let url = null;
    if (kind === 'movie') {
      url = item.u;
    } else {
      const ep = item.e.find((e) =>
        Array.isArray(e) && e[0] === season && e[1] === episode);
      url = ep && ep[2];
    }
    if (!url || !MEDIA_RE.test(url) || seenUrls.has(url)) continue;
    seenUrls.add(url);
    if (cand.leg) haveLeg = true; else haveDub = true;
    out.push({
      name: 'LikePlay',
      title: audioTitle(cand, info),
      url,
      quality: '720p',
      headers: {},
    });
  }
  return out;
}

module.exports = { getStreams };
