const { normalizeNumerals } = require('../lib/numerals');
// providers/animesfhd.js — provider AnimesFHD (2026-12-16)
//
// Fonte: animesfhd.net, API JSON sem login (busca /api/search é
// 401, mas /api/series?q= responde sem conta). Probe Render
// 2026-12-16 (REIDOS-ANIMESFHD-FENIXTV-ANALISE.md): playlist e
// segmento 200/206 sem Referer, cross-IP provado, qualidade
// real 720p (ffprobe 1280x720) apesar do nome FHD — rotular
// 720p medido, nunca 1080p.
//
// Cadeia:
//   1. GET /api/series?q=<romaji> — candidatos com title +
//      alt_titles (linhas romaji/EN). Casamento frase completa
//      normalizada contra originalTitle/título (e partes de ":").
//   2. GET /api/series/<id> — versions[] por temporada×áudio
//      (season/audio/episode_count/series_id). Temporada exata;
//      versão fundida (Jujutsu: 59 eps numa "temporada 1") só
//      serve temporada 1 — sem offset provado, temporada >1 sem
//      version própria volta [] em vez de episódio errado.
//   3. GET /api/series/<version_id>[?page=N] — episodes[]
//      (100/página) -> id do episódio pedido.
//   4. GET /api/episodes/<ep_id> — sources[] com audio explícito
//      (dublado/legendado). Fontes mistas: s3/s6 HLS via
//      /api/v/...&playlist=.m3u8; s5 pode dar 502; s13 redirect
//      p/ MP4 direto assinado. Cada fonte é VALIDADA (playlist
//      #EXTM3U ou Range MP4) e 502/erro cai p/ próxima fonte do
//      mesmo áudio; no máximo 1 stream por áudio.
//
// Só série, gate japonês quando conhecido. Caches: busca 6 h,
// versions/episódios 6 h (só o mapa, payload descartado).
// Sources/playlist frescos por lista (assinatura com expires,
// TTL do provider no index 60 min + graça SWR 15). Transitório
// (rede/timeout/5xx em tudo) lança p/ não cachear vazio; sem
// match/temporada/episódio é [].

const BASE = 'https://animesfhd.net';
const TIMEOUT_MS = 3500;
const DEADLINE_MS = 10500;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const H = 60 * 60 * 1000;

function normalize(s) { return normalizeNumerals(normalizeRaw(s)); }
function normalizeRaw(s) {
  return String(s || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function makeCache(cap) {
  const map = new Map();
  return {
    get(key) {
      const e = map.get(key);
      if (!e) return undefined;
      if (Date.now() - e.at > e.ttl) { map.delete(key); return undefined; }
      return e.value;
    },
    set(key, value, ttl) {
      if (map.has(key)) map.delete(key);
      map.set(key, { at: Date.now(), ttl, value });
      while (map.size > cap) map.delete(map.keys().next().value);
    },
  };
}
const searchCache = makeCache(200);
const seriesCache = makeCache(200); // id -> {versions, episodes:{n:id}, pages}

async function fetchTimeout(url, deadline, opts) {
  const left = deadline - Date.now();
  if (left <= 0) {
    const err = new Error('AnimesFHD deadline');
    err.transient = true;
    throw err;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(TIMEOUT_MS, left));
  try {
    return await fetch(url, Object.assign({
      headers: { 'User-Agent': UA, Referer: BASE + '/' },
      signal: controller.signal, redirect: 'follow',
    }, opts || {}));
  } finally {
    clearTimeout(timer);
  }
}

async function getJson(url, deadline) {
  const res = await fetchTimeout(url, deadline);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('AnimesFHD HTTP ' + res.status + ' ' + url.split('?')[0]);
  return res.json();
}

function titleVariants(info) {
  const out = new Set();
  for (const t of [info.originalTitle, info.title]) {
    const s = String(t || '').trim();
    if (!s) continue;
    out.add(normalize(s));
    if (s.includes(':')) {
      out.add(normalize(s.split(':')[0]));
      out.add(normalize(s.split(':').slice(1).join(':')));
    }
  }
  out.delete('');
  return out;
}

function searchQueries(info) {
  const seen = new Set();
  const out = [];
  const push = (s) => {
    const q = String(s || '').trim();
    if (!q || !/[a-z]/i.test(normalize(q))) return;
    const k = normalize(q);
    if (seen.has(k)) return;
    seen.add(k);
    out.push(q);
  };
  push(info.originalTitle); // romaji primeiro (Frieren só assim)
  push(info.title);
  for (const t of [info.title, info.originalTitle]) {
    const s = String(t || '');
    if (s.includes(':')) push(s.split(':').slice(1).join(':'));
  }
  return out.slice(0, 3);
}

async function search(query, deadline) {
  const key = normalize(query);
  const cached = searchCache.get(key);
  if (cached !== undefined) return cached;
  const data = await getJson(BASE + '/api/series?q=' + encodeURIComponent(query), deadline);
  const list = (data && Array.isArray(data.series)) ? data.series : [];
  // Só o necessário p/ matching (payload traz descrição/capas).
  const slim = list.map((s) => ({
    id: s.id, title: s.title, alt: s.alt_titles || '', year: s.year || null,
    category: s.category || '',
  }));
  searchCache.set(key, slim, slim.length ? 6 * H : 30 * 60 * 1000);
  return slim;
}

// Candidato casa se title ou alguma linha de alt_titles é frase
// completa igual a uma variante. Filme fora (category filme).
function pickSeries(cands, variants) {
  for (const c of cands) {
    if (/filme/i.test(c.category)) continue;
    const names = [c.title].concat(String(c.alt).split('\n'));
    if (names.some((n) => variants.has(normalize(n)))) return c;
  }
  return null;
}

// Detalhe enxuto: versions + mapa episódio->id da página 1.
// Páginas seguintes buscadas sob demanda e fundidas no cache.
async function seriesDetail(id, deadline) {
  const cached = seriesCache.get(String(id));
  if (cached !== undefined) return cached;
  const data = await getJson(BASE + '/api/series/' + id, deadline);
  if (!data) return null;
  const episodes = {};
  for (const e of data.episodes || []) {
    if (e && e.episode_number) episodes[e.episode_number] = e.id;
  }
  const detail = {
    versions: (data.versions || []).map((v) => ({
      seriesId: v.series_id, season: v.season, audio: v.audio,
      count: v.episode_count || 0,
    })),
    episodes,
    pages: data.pages || 1,
    perPage: data.per_page || 100,
  };
  seriesCache.set(String(id), detail, 6 * H);
  return detail;
}

async function episodeId(versionId, episode, deadline) {
  let detail = await seriesDetail(versionId, deadline);
  if (!detail) return null;
  if (detail.episodes[episode]) return detail.episodes[episode];
  const page = Math.floor((episode - 1) / (detail.perPage || 100)) + 1;
  if (page <= 1 || page > (detail.pages || 1)) return null;
  const data = await getJson(
    BASE + '/api/series/' + versionId + '?page=' + page, deadline);
  if (!data) return null;
  for (const e of data.episodes || []) {
    if (e && e.episode_number) detail.episodes[e.episode_number] = e.id;
  }
  return detail.episodes[episode] || null;
}

// Valida uma fonte: HLS precisa #EXTM3U; MP4 (redirect s13)
// precisa responder Range. Devolve URL final ou null (502 etc).
async function validateSource(src, deadline) {
  let url = String(src.url || '');
  if (!url) return null;
  if (url.startsWith('/')) url = BASE + url;
  const isHls = /\.m3u8(\?|$)/.test(url) || /playlist=/.test(url);
  try {
    if (isHls) {
      const res = await fetchTimeout(url, deadline);
      if (!res.ok) return null;
      const text = await res.text();
      return text.includes('#EXTM3U') ? url : null;
    }
    const res = await fetchTimeout(url, deadline, {
      headers: { 'User-Agent': UA, Referer: BASE + '/', Range: 'bytes=0-1023' },
    });
    if (!res.ok && res.status !== 206) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    const looksMp4 = buf.length > 8 && buf.toString('latin1', 4, 8) === 'ftyp';
    if (!looksMp4 && !/video|octet/.test(res.headers.get('content-type') || '')) return null;
    const finalUrl = res.url || url;
    return /\.mp4(\?|$)/.test(finalUrl) ? finalUrl : finalUrl + '#video.mp4';
  } catch {
    return null; // fonte morta cai p/ próxima, sem derrubar o áudio
  }
}

async function resolveAudio(version, episode, deadline) {
  const epId = await episodeId(version.seriesId, episode, deadline);
  if (!epId) return null;
  const data = await getJson(BASE + '/api/episodes/' + epId, deadline);
  if (!data || !Array.isArray(data.sources)) return null;
  const want = version.audio; // 'dublado' | 'legendado'
  const sources = data.sources.filter((s) => !s.audio || s.audio === want);
  for (const src of sources) {
    const url = await validateSource(src, deadline);
    if (url) {
      return {
        title: want === 'dublado' ? 'Dublado' : 'Legendado',
        url, quality: '720p', // medido ffprobe no probe
      };
    }
  }
  return null;
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  if (mediaType !== 'tv' || !season || !episode) return [];
  if (info && info.originalLanguage && info.originalLanguage !== 'ja') return [];
  if (!info) return [];
  const variants = titleVariants(info);
  const queries = searchQueries(info);
  if (!variants.size || !queries.length) return [];
  const deadline = Date.now() + DEADLINE_MS;

  let picked = null;
  for (const q of queries) {
    picked = pickSeries(await search(q, deadline), variants);
    if (picked) break;
  }
  if (!picked) return [];

  const detail = await seriesDetail(picked.id, deadline);
  if (!detail) return [];
  const versions = detail.versions.filter((v) =>
    v.season === season && (v.audio === 'dublado' || v.audio === 'legendado'));
  // Um por áudio; episódio além da contagem da version = fora.
  const byAudio = {};
  for (const v of versions) {
    if (v.count && episode > v.count) continue;
    if (!byAudio[v.audio]) byAudio[v.audio] = v;
  }
  const list = Object.values(byAudio);
  if (!list.length) return [];

  const settled = await Promise.allSettled(
    list.map((v) => resolveAudio(v, episode, deadline)));
  const streams = [];
  let firstError = null;
  for (const r of settled) {
    if (r.status === 'fulfilled' && r.value) streams.push(r.value);
    else if (r.status === 'rejected' && !firstError) firstError = r.reason;
  }
  if (!streams.length && firstError) throw firstError;
  const seen = new Set();
  return streams.filter((s) => !seen.has(s.url) && seen.add(s.url));
}

module.exports = { getStreams };
