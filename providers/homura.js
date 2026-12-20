const { normalizeNumerals } = require('../lib/numerals');
// providers/homura.js — provider Homura (2026-12-15)
//
// Fonte: API animes-api-v6.homura.online (apps Homura Animes /
// Homura Play / Play Animes TV — mesma base), anime/donghua +
// dorama. Análise e probe na Render aprovados em 2026-12-15
// (APPS-ANIME-2026-12-15-ANALISE.md): ~8,5 mil títulos (820
// dorama), dub/leg explícito, MP4 direto Range 206 sem
// Referer, assinatura ~4 h NÃO presa a IP (cross-IP provado:
// URL gerada na Render tocou da VM).
//
// QUALIDADE (correção v0.9.61, Davi no celular 2026-12-15):
// a API NÃO declara qualidade em nenhuma rota (lista/episódios/
// stream conferidos campo a campo) e o teto NÃO é 720p — o
// rótulo fixo 720p da v0.9.60 veio das amostras antigas
// (Kimetsu/Jujutsu/Round 6 = 1280×720), mas títulos recentes
// são majoritariamente 1920×1080 e mistura por faixa (ex.
// Gachiakuta E1 dublado 1080p, legendado 720p; BLEACH TYBW
// invertido). Qualidade é MEDIDA por episódio via probe MP4
// barato (ver probeQuality): ~6–8 KB de Range, cache 24 h por
// episodeId no probecache. Probe falhou = cartão sem qualidade
// (nunca chutar 720p/1080p).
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
// (Legendado hardsub presumido, sem faixa de legenda).
//
// BANDA (Render, teto 5 GB/mês): índice singleton lazy TTL 6 h
// com ETag (304 = 0 B), stale em erro, mapa mínimo em memória.
// Carregado por https cru com tetos próprios (fio ≤ 2 MB,
// decodificado ≤ 8 MB, timeout 10 s) estilo LikePlay: o
// fetchguard corta corpo em 4 MB e a carga compartilhada não
// pode morrer no deadline de um job. Episódios em cache slim
// (só número->id) TTL 1 h, teto 50 entradas (One Piece:
// 298 KB decodificado viram dois mapas). Probe de qualidade:
// 2 Range curtos (4 KB + 2 KB) por episódio, cache 24 h —
// ~12 KB/título frio, zero no quente.
// Falha transitória (rede/timeout/403/429/5xx) LANÇA p/ não
// cachear vazio; sem match/episódio/stream 404 é [] legítimo.

const https = require('node:https');
const zlib = require('node:zlib');
const probeCache = require('../lib/probecache');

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

function normalize(s) { return normalizeNumerals(normalizeRaw(s)); }
function normalizeRaw(s) {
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

// v0.9.64: build em chunks com yield (mesmo motivo do LikePlay:
// nao bloquear o event loop/manifest sob carga na CPU 0.15).
async function buildIndex(items) {
  const exact = new Map();
  const base = new Map();
  const arc = new Map();
  const push = (map, key, entry) => {
    if (!key) return;
    let arr = map.get(key);
    if (!arr) { arr = []; map.set(key, arr); }
    if (!arr.includes(entry)) arr.push(entry);
  };
  let n = 0;
  for (const it of items) {
    if (++n % 1000 === 0) await new Promise((r) => setImmediate(r));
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
      await new Promise((r2) => setImmediate(r2)); // manifest na frente do parse
      const items = JSON.parse(r.text);
      if (!Array.isArray(items) || !items.length) {
        throw new Error('Homura índice vazio');
      }
      indexState = { at: Date.now(), etag: r.etag, ...(await buildIndex(items)) };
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

// --- Probe de qualidade MP4 (v0.9.61) ---
// A API não declara qualidade e ela varia por episódio/faixa
// (720p no catálogo antigo, 1080p majoritário nos recentes).
// Medição barata pela estrutura de boxes do MP4, sem baixar o
// moov inteiro (0,5–1,3 MB — as tabelas de samples inflam):
//   1. Range 0–4095: acha o moov (faststart: logo após o ftyp;
//      moov no fim: offset = fim do mdat, pelo tamanho do box).
//   2. Percorre os filhos do moov pelos tamanhos dos headers
//      (pula o trak de áudio, que vem primeiro e tem ~140 KB+
//      de tabelas) e lê 2 KB do início de cada trak até achar
//      o stsd de vídeo (avc1/hvc1/...): width/height do
//      VisualSampleEntry. tkhd é fallback (nos arquivos antigos
//      width/height do tkhd vêm zerados).
// Custo medido: 2 requests, 6–8 KB por episódio; cache 24 h
// por episodeId (probecache). Falha = null (cartão sem
// qualidade), nunca derruba a stream.
const PROBE_TIMEOUT_MS = 4000;

function qualityFromDims(w, h) {
  if (!w || !h) return null;
  if (w >= 3840 || h >= 2160) return '2160p';
  if (w >= 2560 || h >= 1440) return '1440p';
  if (w >= 1920 || h >= 1040) return '1080p'; // 1920×1032 crop = 1080p
  if (w >= 1280 || h >= 700) return '720p';
  if (w >= 854 || h >= 460) return '480p';
  if (w >= 640 || h >= 340) return '360p';
  return '240p';
}

async function fetchRange(url, start, end) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, Range: 'bytes=' + start + '-' + end },
      signal: controller.signal,
    });
    if (res.status !== 206 && res.status !== 200) {
      throw new Error('Homura probe HTTP ' + res.status);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    const cr = res.headers.get('content-range') || '';
    const total = cr.includes('/') ? Number(cr.split('/')[1]) : null;
    return { buf, total: Number.isFinite(total) ? total : null };
  } finally {
    clearTimeout(timer);
  }
}

function boxAt(buf, off) {
  if (off < 0 || off + 8 > buf.length) return null;
  let size = buf.readUInt32BE(off);
  const type = buf.toString('ascii', off + 4, off + 8);
  let hdr = 8;
  if (size === 1) { // largesize 64-bit
    if (off + 16 > buf.length) return null;
    size = Number(buf.readBigUInt64BE(off + 8));
    hdr = 16;
  } else if (size === 0) {
    size = buf.length - off; // até o fim (só faz sentido no mdat final)
  }
  if (size < hdr) return null;
  return { type, size, hdr, start: off };
}

// Dimensões do stsd de vídeo (ou tkhd) num chunk do início de um trak.
function dimsInTrakChunk(buf) {
  let i = -1;
  while ((i = buf.indexOf('stsd', i + 1)) >= 0) {
    const entryOff = i + 4 + 4 + 4; // type + version/flags + entry_count
    if (entryOff + 40 > buf.length) continue;
    const etype = buf.toString('ascii', entryOff + 4, entryOff + 8);
    if (['avc1', 'hvc1', 'hev1', 'mp4v', 'av01', 'vp09'].includes(etype)) {
      // VisualSampleEntry: width/height após reserved+dataref+
      // pre_defined+reserved+pre_defined[3] (24 B do corpo).
      const w = buf.readUInt16BE(entryOff + 32);
      const h = buf.readUInt16BE(entryOff + 34);
      if (w > 0 && h > 0) return { w, h };
    }
  }
  i = -1;
  while ((i = buf.indexOf('tkhd', i + 1)) >= 0) {
    const start = i - 4;
    if (start < 0) continue;
    const size = buf.readUInt32BE(start);
    if (size >= 32 && start + size <= buf.length) {
      const w = buf.readUInt32BE(start + size - 8) / 65536;
      const h = buf.readUInt32BE(start + size - 4) / 65536;
      if (w > 0 && h > 0) return { w, h };
    }
  }
  return null;
}

async function probeQuality(url, episodeId) {
  const cacheKey = 'homura:' + episodeId;
  const cached = probeCache.get(cacheKey);
  if (cached) return cached;
  try {
    const head = await fetchRange(url, 0, 4095);
    // Boxes de topo: ftyp, [free], moov (faststart) ou mdat (moov no fim).
    let moovStart = null;
    let off = 0;
    while (off + 8 <= head.buf.length) {
      const b = boxAt(head.buf, off);
      if (!b) break;
      if (b.type === 'moov') { moovStart = off; break; }
      off += b.size;
      if (off >= 4096) { moovStart = off; break; } // próximo box = moov
    }
    if (moovStart == null) return null;
    let moovBuf = head.buf;
    let moovBase = 0;
    if (moovStart >= 4096) {
      const end = head.total ? Math.min(head.total - 1, moovStart + 4095)
        : moovStart + 4095;
      const m = await fetchRange(url, moovStart, end);
      moovBuf = m.buf;
      moovBase = moovStart;
      if (moovBuf.toString('ascii', 4, 8) !== 'moov') return null;
    }
    const moovBox = boxAt(moovBuf, moovStart - moovBase);
    if (!moovBox) return null;
    const moovEnd = moovStart + moovBox.size;
    let childAbs = moovStart + moovBox.hdr;
    let traks = 0;
    for (let guard = 0; guard < 8 && childAbs < moovEnd; guard++) {
      let chunk = moovBuf;
      let chunkBase = moovBase;
      const rel = childAbs - moovBase;
      if (rel < 0 || rel + 2048 > moovBuf.length) {
        const c = await fetchRange(url, childAbs, childAbs + 2047);
        chunk = c.buf;
        chunkBase = childAbs;
      }
      const b = boxAt(chunk, childAbs - chunkBase);
      if (!b) break;
      if (b.type === 'trak') {
        traks++;
        const dims = dimsInTrakChunk(chunk.subarray(childAbs - chunkBase));
        const quality = dims && qualityFromDims(dims.w, dims.h);
        if (quality) {
          probeCache.set(cacheKey, quality);
          return quality;
        }
        if (traks >= 3) break;
      }
      childAbs += b.size;
    }
    return null;
  } catch (err) {
    console.error('[homura] probe de qualidade falhou ep ' + episodeId +
      ': ' + (err && err.message ? err.message : err));
    return null;
  }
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

  const found = {}; // 'Dublado' | 'Legendado' -> { url, epId }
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
      if (r.status === 'fulfilled' && r.value) {
        found[jobs[i][0]] = { url: r.value, epId: jobs[i][1] };
      } else if (r.status === 'rejected') lastError = r.reason;
    });
  }
  // Qualidade medida por episódio (v0.9.61): probe MP4 barato
  // em paralelo, cache 24 h. Falha = sem quality (cartão limpo).
  const titles = ['Dublado', 'Legendado'].filter((t) => found[t]);
  const qualities = await Promise.all(
    titles.map((t) => probeQuality(found[t].url, found[t].epId)));
  const out = titles.map((title, i) => ({
    title,
    url: found[title].url,
    ...(qualities[i] ? { quality: qualities[i] } : {}),
  }));
  if (!out.length && lastError) throw lastError; // transitório
  return out;
}

module.exports = { getStreams };
