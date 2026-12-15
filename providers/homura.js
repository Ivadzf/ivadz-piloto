// providers/homura.js — provider Homura (2026-12-15)
//
// Fonte: API animes-api-v6.homura.online (apps Homura Animes /
// Homura Play / Play Animes TV — mesma base), anime/donghua +
// dorama. Análise e probe na Render aprovados em 2026-12-15
// (APPS-ANIME-2026-12-15-ANALISE.md): ~8,5 mil títulos (820
// dorama), dub/leg explícito, MP4 720p direto Range 206 sem
// Referer, assinatura ~4 h NÃO presa a IP (cross-IP provado:
// URL gerada na Render tocou da VM). Ganho é cobertura, não
// qualidade (teto 720p igual AnimesOnline/Otakulogia/Animy).
//
// EXCEÇÃO aprovada pelo Davi em 2026-12-15 (modelo Carnaval/
// GoodVideos): a API só responde com o Bearer estático embutido
// no app oficial (sem header = 403; não há endpoint que emita
// token nem login/guest). O valor abaixo foi extraído do APK
// oficial, assina como o app e é revogável por rotação — se
// rotacionar, o provider retorna erro transitório até atualizar
// (reserva mapeada: front HakaiAnimes, mesma base via AES).
// UA também é gate: Chrome/mobile toma 403 {"message":
// "Forbidden"}; UA Dart (o do app) passa — provado da VM.
//
// Cadeia:
//   1. GET /v3/anime/list — índice completo (597 KB gzip /
//      3,30 MB decodificado, ETag c/ revalidação 304 grátis).
//      Itens {id, name (romaji), alternative_name (lista por
//      vírgula, inclui título EN/PT), genres, year, dubbed,
//      has_dubbed, hidden, views, cover, card_cover}.
//      Temporada/arco = entrada separada ("Jujutsu Kaisen 2nd
//      Season", "Kimetsu no Yaiba 2: Yuukaku-hen", "Date A Live
//      II", arco sem número "Kimetsu no Yaiba: Hashira
//      Geiko-hen"); One Piece numeração absoluta (sub ~1180,
//      dub ~891). dubbed=1 = entrada só dublada (subbed vazio);
//      has_dubbed=1 = tem lista dubbed além da subbed.
//   2. GET /v3/anime/episodes/{id} — {subbed:[{id,name:
//      "Episódio NN",duration,thumbnail}], dubbed:[...]}.
//      Id inexistente = 200 com listas vazias (vazio legítimo).
//   3. GET /episode/stream/{episodeId} — {stream (MP4 assinado
//      cdn-*.hmr-cdn-768920.com/sN/{id}.mp4?expires&signature,
//      ~3–4 h), fallback_stream, user_agent, origin, referer}
//      (os três últimos vazios nas amostras; mídia direta sem
//      Referer). Stream resolvido fresco por request — quem
//      cacheia resultado é o handler, com TTL curto.
//
// Casamento: título normalizado frase completa (info.title PT +
// info.originalTitle; original em kanji/hangul normaliza p/
// vazio e só o título PT casa — alternative_name costuma trazer
// o título EN/PT). Chaves: nome/alternativos exatos, base sem
// marcador de temporada (Nnd Season/Season N/N:/N final/romano
// II–VI/Part N) e base sem subtítulo após ":" (arco). Entrada
// com marcador da temporada pedida ganha; exata sem marcador é
// a temporada 1; temporada >1 sem marcador cai na heurística de
// arco (entradas sem marcador por ano, índice temporada-1 —
// risco arco×TMDB igual aos providers atuais). Ano ±1 é filtro
// na temporada 1 (desempata remake/dorama homônimo, ex. Mouse
// anime 2003 × Mouse dorama 2021) e piso nas demais. Entrada
// Movie/Filme fora (só série). Episódio pelo número direto na
// entrada — cobre a numeração absoluta do One Piece e a interna
// da entrada de temporada; se não existir no candidato primário,
// tenta os próximos (teto 3 entradas).
//
// Gate interno: só série com idioma original ja (anime) ou
// ko/zh/ja/th (dorama/donghua); desconhecido roda, outro idioma
// conhecido retorna [] sem rede — sem isso toda lista de série
// pagaria o índice. ÁUDIO pelas listas subbed/dubbed explícitas
// (Legendado hardsub presumido, sem faixa de legenda). QUALIDADE
// 720p real provada (1280×720 H.264+AAC nas amostras).
//
// BANDA (Render, teto 5 GB/mês): índice singleton lazy TTL 6 h
// com ETag (304 = 0 B), stale em erro, mapa mínimo em memória.
// Carregado por https cru com tetos próprios (fio ≤ 2 MB,
// decodificado ≤ 8 MB, timeout 10 s) estilo LikePlay: o
// fetchguard corta corpo em 4 MB e a carga compartilhada não
// pode morrer no deadline de um job. Episódios em cache slim
// (só número->id) TTL 1 h, teto 50 entradas (One Piece:
// 298 KB decodificado viram dois mapas). Sem validação de mídia
// por request (Range só no probe/teste).
// Falha transitória (rede/timeout/403/429/5xx) LANÇA p/ não
// cachear vazio; sem match/episódio/stream 404 é [] legítimo.

const https = require('node:https');
const zlib = require('node:zlib');

const BASE = 'https://animes-api-v6.homura.online';
// Constante do protocolo do app oficial (exceção aprovada — ver topo).
const BEARER = 'U8EUCn0ARJ8WwKi3LE0B7ewWc';
const UA = 'Dart/3.5 (dart:io)';
const INDEX_TTL_MS = 6 * 60 * 60 * 1000;
const INDEX_RETRY_MS = 15 * 60 * 1000;
const INDEX_WIRE_CAP = 2 * 1024 * 1024;
const INDEX_DECODED_CAP = 8 * 1024 * 1024;
const INDEX_TIMEOUT_MS = 10000;
const FETCH_TIMEOUT_MS = 8000;
const EPISODES_TTL_MS = 60 * 60 * 1000;
const EPISODES_CACHE_MAX = 50;
const MAX_CANDIDATES = 3;
const GATE_LANGS = new Set(['ja', 'ko', 'zh', 'th']);
const MEDIA_RE = /^https:\/\/[a-z0-9-]+\.hmr-cdn-768920\.com\/[^?#]+\.mp4(?:\?[^#]*)?$/i;

let indexState = null; // { at, etag, exact: Map, base: Map, arc: Map }
let indexInflight = null;
const episodesCache = new Map(); // animeId -> { at, subbed: Map, dubbed: Map }

function normalize(s) {
  return String(s || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const ROMAN = { ii: 2, iii: 3, iv: 4, v: 5, vi: 6 };

// Extrai marcador de temporada de um nome: devolve { season, base }
// ou null. "2nd Season"/"Season 2"/"2:"/"2" final/romano final.
// Número final só 2–9 (título que termina em número grande, ex.
// "Mob Psycho 100", não é temporada; romano cobre II–VI).
function seasonMarker(name) {
  const s = String(name || '').trim();
  let m = /\b(\d{1,2})(?:st|nd|rd|th)\s+season\b/i.exec(s) ||
    /\bseason\s+(\d{1,2})\b/i.exec(s);
  if (m) {
    const base = (s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length))
      .replace(/[:\-–]\s*$/, '').trim();
    return { season: Number(m[1]), base };
  }
  m = /^(.+?)\s+([2-9])\s*:\s*\S/.exec(s); // "Kimetsu no Yaiba 2: Yuukaku-hen"
  if (m) return { season: Number(m[2]), base: m[1].trim() };
  m = /^(.+?)\s+([2-9])$/.exec(s); // "3-gatsu no Lion 2", "Demon Slayer 2"
  if (m) return { season: Number(m[2]), base: m[1].trim() };
  m = /^(.+?)\s+(II|III|IV|V|VI)$/.exec(s); // "Date A Live II"
  if (m) return { season: ROMAN[m[2].toLowerCase()], base: m[1].trim() };
  return null;
}

function buildIndex(items) {
  const exact = new Map();
  const base = new Map();
  const arc = new Map();
  const push = (map, key, entry) => {
    if (!key) return;
    let arr = map.get(key);
    if (!arr) { arr = []; map.set(key, arr); }
    if (!arr.includes(entry)) arr.push(entry);
  };
  for (const it of items) {
    if (!it || typeof it.id !== 'number' || !it.name) continue;
    const entry = {
      id: it.id,
      year: typeof it.year === 'number' && it.year > 0 ? it.year : null,
      hasDubbed: it.has_dubbed === 1 || it.dubbed === 1,
      isDorama: /dorama/i.test(String(it.genres || '')),
      movie: /\b(movie|filme)\b/i.test(it.name),
      views: typeof it.views === 'number' ? it.views : 0,
      seasons: new Set(),
    };
    const names = [it.name];
    const alt = String(it.alternative_name || '').trim();
    if (alt) {
      names.push(alt); // título com vírgula no meio casa inteiro
      for (const part of alt.split(',')) {
        const p = part.trim();
        if (p && p !== alt) names.push(p);
      }
    }
    for (const name of names) {
      push(exact, normalize(name), entry);
      // Variantes exatas: sem "(ano)"/"(ONA)" final, sem " - Dorama".
      const stripped = name
        .replace(/\s*\((?:19|20)\d{2}\)\s*$/, '')
        .replace(/\s*\(ona\)\s*$/i, '')
        .replace(/\s*-\s*dorama\s*$/i, '');
      if (stripped !== name) push(exact, normalize(stripped), entry);
      const marker = seasonMarker(name) || seasonMarker(stripped);
      if (marker) {
        entry.seasons.add(marker.season);
        push(base, normalize(marker.base), entry);
      }
      const part = /\bpart\s+(\d{1,2})\b/i.exec(name);
      if (part) {
        push(base, normalize(name.replace(part[0], ' ').replace(/[:\-–]\s*$/, '')), entry);
      }
      const colon = name.indexOf(':');
      if (colon > 0) push(arc, normalize(name.slice(0, colon)), entry);
      // Prefixos do nome (>= 2 tokens): entrada de arco cujo
      // alternativo começa com o título completo casa a query PT
      // ("Demon Slayer: Kimetsu no Yaiba Hashira Training Arc" p/
      // a query "Demon Slayer: Kimetsu no Yaiba", que sozinha só
      // casaria a entrada base da temporada 1).
      const tokens = normalize(name).split(' ').filter(Boolean);
      for (let n = 2; n < tokens.length; n++) {
        push(arc, tokens.slice(0, n).join(' '), entry);
      }
    }
  }
  return { exact, base, arc };
}

// GET cru do índice com tetos próprios (ver cabeçalho). Resolve
// { status, etag, text } — text null no 304.
function fetchIndexRaw(etag) {
  return new Promise((resolve, reject) => {
    const headers = {
      Authorization: 'Bearer ' + BEARER,
      'User-Agent': UA,
      Accept: 'application/json',
      'Accept-Encoding': 'gzip',
    };
    if (etag) headers['If-None-Match'] = etag;
    const req = https.get(BASE + '/v3/anime/list', { headers }, (res) => {
      if (res.statusCode === 304) {
        res.resume();
        return resolve({ status: 304, etag, text: null });
      }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error('Homura índice HTTP ' + res.statusCode));
      }
      const enc = String(res.headers['content-encoding'] || '').toLowerCase();
      let stream = res;
      if (enc === 'gzip') stream = res.pipe(zlib.createGunzip());
      else if (enc === 'br') stream = res.pipe(zlib.createBrotliDecompress());
      let wire = 0;
      res.on('data', (chunk) => {
        wire += chunk.length;
        if (wire > INDEX_WIRE_CAP) req.destroy(new Error('Homura índice fio > teto'));
      });
      const chunks = [];
      let total = 0;
      stream.on('data', (chunk) => {
        total += chunk.length;
        if (total > INDEX_DECODED_CAP) {
          req.destroy(new Error('Homura índice decodificado > teto'));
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
      req.destroy(new Error('Homura índice timeout')));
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
      const items = JSON.parse(r.text);
      if (!Array.isArray(items) || !items.length) {
        throw new Error('Homura índice vazio');
      }
      indexState = { at: Date.now(), etag: r.etag, ...buildIndex(items) };
      console.log('[homura] índice carregado: ' + items.length + ' títulos');
      return indexState;
    } catch (err) {
      if (indexState) {
        // Stale em erro: segue com o índice velho, revalida em 15 min.
        indexState.at = Date.now() - INDEX_TTL_MS + INDEX_RETRY_MS;
        console.error('[homura] revalidação falhou, índice stale: ' + err.message);
        return indexState;
      }
      throw err; // transitório: handler não cacheia vazio
    } finally {
      indexInflight = null;
    }
  })();
  return indexInflight;
}

async function fetchJson(path) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(BASE + path, {
      headers: {
        Authorization: 'Bearer ' + BEARER,
        'User-Agent': UA,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error('Homura HTTP ' + res.status + ' em ' + path.split('/').slice(0, 3).join('/'));
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function episodeMap(list) {
  const map = new Map();
  for (const ep of Array.isArray(list) ? list : []) {
    if (!ep || typeof ep.id !== 'number') continue;
    const m = /(\d+)\s*$/.exec(String(ep.name || ''));
    if (!m) continue;
    const num = Number(m[1]);
    if (!map.has(num)) map.set(num, ep.id); // duplicata: primeira vence
  }
  return map;
}

async function loadEpisodes(animeId) {
  const hit = episodesCache.get(animeId);
  if (hit && Date.now() - hit.at < EPISODES_TTL_MS) {
    episodesCache.delete(animeId);
    episodesCache.set(animeId, hit); // LRU: mais recente por último
    return hit;
  }
  const data = await fetchJson('/v3/anime/episodes/' + animeId);
  const slim = {
    at: Date.now(),
    subbed: episodeMap(data && data.subbed),
    dubbed: episodeMap(data && data.dubbed),
  };
  episodesCache.set(animeId, slim);
  while (episodesCache.size > EPISODES_CACHE_MAX) {
    episodesCache.delete(episodesCache.keys().next().value);
  }
  return slim;
}

async function resolveStream(episodeId) {
  const data = await fetchJson('/episode/stream/' + episodeId);
  if (!data) return null; // 404: mídia morta, vazio legítimo
  for (const url of [data.stream, data.fallback_stream]) {
    if (typeof url === 'string' && MEDIA_RE.test(url)) return url;
  }
  return null;
}

// Candidatos ordenados p/ (temporada, info). kind: 0 exato,
// 1 base sem marcador, 2 arco (base antes do ":").
function candidates(index, season, info) {
  const byId = new Map();
  const queries = [...new Set([info.title, info.originalTitle]
    .map(normalize).filter(Boolean))];
  for (const q of queries) {
    for (const [kind, map] of [[0, index.exact], [1, index.base], [2, index.arc]]) {
      for (const entry of map.get(q) || []) {
        const prev = byId.get(entry.id);
        if (!prev || kind < prev.kind) byId.set(entry.id, { entry, kind });
      }
    }
  }
  const lang = info.originalLanguage || null;
  const wantDorama = lang === 'ko' || lang === 'zh' || lang === 'th';
  const pool = [];
  const yearRejected = [];
  for (const { entry, kind } of byId.values()) {
    if (entry.movie) continue; // só série
    const seasonMatch = entry.seasons.has(season);
    // Marcador de outra temporada só passa em casamento exato
    // (ex. "Lupin III" é título, não temporada 3).
    if (entry.seasons.size && !seasonMatch && kind !== 0) continue;
    if (info.year && entry.year) {
      const diff = Math.abs(entry.year - info.year);
      if (season === 1 && diff > 1) { yearRejected.push({ entry, kind, seasonMatch }); continue; }
      if (season > 1 && entry.year < info.year - 1 && kind !== 0) continue;
    }
    pool.push({ entry, kind, seasonMatch });
  }
  // Ano rejeitou tudo (ex. ano do TMDB divergente): volta o pool
  // exato/base em vez de retornar vazio.
  const list = pool.length ? pool : yearRejected;
  const genreScore = (e) => (wantDorama === e.isDorama ? 0 : 1);
  const yearDiff = (e) => (info.year && e.year ? Math.abs(e.year - info.year) : 1);
  list.sort((a, b) =>
    ((b.seasonMatch ? 1 : 0) - (a.seasonMatch ? 1 : 0)) ||
    (a.kind - b.kind) ||
    (genreScore(a.entry) - genreScore(b.entry)) ||
    (yearDiff(a.entry) - yearDiff(b.entry)) ||
    ((b.entry.hasDubbed ? 1 : 0) - (a.entry.hasDubbed ? 1 : 0)) ||
    (b.entry.views - a.entry.views));
  if (season > 1 && !list.some((c) => c.seasonMatch) && list.length > 1) {
    // Arco sem marcador: entradas por ano, temporada N ≈ N-ésima
    // entrada (base é a 1ª). Primário rotaciona p/ frente; o
    // resto fica como reserva se o episódio não existir nele.
    const byYear = [...list].sort((a, b) =>
      ((a.entry.year || 9999) - (b.entry.year || 9999)) || (a.kind - b.kind));
    const primary = byYear[Math.min(season - 1, byYear.length - 1)];
    return [primary, ...list.filter((c) => c !== primary)];
  }
  return list;
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  if (mediaType !== 'tv' || !season || !episode) return [];
  if (!info || (!info.title && !info.originalTitle)) return [];
  const lang = info.originalLanguage || null;
  if (lang && !GATE_LANGS.has(lang)) return []; // fora do nicho, sem rede

  const index = await loadIndex();
  const cands = candidates(index, season, info).slice(0, MAX_CANDIDATES);
  if (!cands.length) return [];

  const found = {}; // 'Dublado' | 'Legendado' -> url
  let lastError = null;
  for (const { entry } of cands) {
    if (found.Dublado && found.Legendado) break;
    let eps;
    try {
      eps = await loadEpisodes(entry.id);
    } catch (err) {
      lastError = err;
      continue;
    }
    const jobs = [];
    if (!found.Dublado && eps.dubbed.has(episode)) {
      jobs.push(['Dublado', eps.dubbed.get(episode)]);
    }
    if (!found.Legendado && eps.subbed.has(episode)) {
      jobs.push(['Legendado', eps.subbed.get(episode)]);
    }
    if (!jobs.length) continue;
    const settled = await Promise.allSettled(
      jobs.map(([, epId]) => resolveStream(epId)));
    settled.forEach((r, i) => {
      if (r.status === 'fulfilled' && r.value) found[jobs[i][0]] = r.value;
      else if (r.status === 'rejected') lastError = r.reason;
    });
  }
  const out = [];
  for (const title of ['Dublado', 'Legendado']) {
    if (found[title]) out.push({ title, url: found[title], quality: '720p' });
  }
  if (!out.length && lastError) throw lastError; // transitório
  return out;
}

module.exports = { getStreams };
