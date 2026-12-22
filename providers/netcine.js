// providers/netcine.js — Netcine app (v0.9.108, go Davi
// 2026-12-22, codinome Turquesa).
//
// Nao e a cara web netcine.cv (cap.js/Abyss): o app e wrapper
// Median com dominio proprio e UA forcado. Cadeia guest sem
// conta/captcha/VIP (cloaking por UA exato do app; UA comum
// 302 Google): busca WP -> ficha (IMDb ID na pagina, matching
// confirmavel) -> iframe hlsarchive.php?n=<CODE>&p=zorel ->
// pagina hls.php -> <source mpegURL> playlist .php -> HLS VOD
// segmentos em host proprio. Zero decrypt/proxy de terceiro.
//
// Medido 2026-12-22 (VM=VPS, ffprobe): CdD Dublado 1918x1040
// AAC por; Duna 2 Dublado 1920x800 por, Legendado eng+hardsub
// PT; BB S1E1 Dublado 1278x720 por. Probe no celular do Davi:
// BB inteiro 1080p — Nuvio aplica proxyHeaders User-Agent na
// playlist E nos segmentos (ambos exigem UA do app; ExoPlayer
// puro 404). Token nao preso ao IP, sem gate de Referer.
//
// Cartao: Dublado/Legendado pelo sufixo DUB/LEG do codigo
// (PT provado por tag/hardsub nos controles); sem rotulo de
// qualidade (playlist sem master/RESOLUTION). Serie: episodio
// exato pelo "datex" S - E da ficha. 403/429/302 = breaker
// 30 min (cloaking pode rotacionar). Cache busca->ficha 6 h;
// playlist resolve na hora (expiracao do token desconhecida,
// TTL curto no index.js).

const BASE = 'https://netcineencryptedapp.online';
const APP_UA = 'Mozilla/5.0 (Android Mobile) NetCineApp/2.5';
const TIMEOUT_MS = 9000;

let breakerUntil = 0;
const inflight = new Map();
const fichaCache = new Map(); // imdbId|tipo -> {url, at}
const FICHA_TTL_MS = 6 * 60 * 60 * 1000;

function norm(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

async function fetchText(url, referer) {
  if (Date.now() < breakerUntil) return '';
  const res = await fetch(url, {
    headers: { 'User-Agent': APP_UA, ...(referer ? { Referer: referer } : {}) },
    redirect: 'manual',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.status === 403 || res.status === 429 || res.status === 302) {
    breakerUntil = Date.now() + 30 * 60 * 1000;
    console.log(`[Netcine] HTTP ${res.status}, breaker 30 min`);
    return '';
  }
  if (!res.ok) return '';
  return res.text();
}

// Candidatos da busca WP: filme = slug raiz, serie = /tvshows/.
function parseSearch(html, mediaType) {
  const out = [];
  const re = /<div class="movie">[\s\S]*?<a href="(https?:\/\/[^"]+)">[\s\S]*?<h2>([^<]+)<\/h2>\s*<span class="year">(\d{4})?/g;
  for (const m of String(html || '').matchAll(re)) {
    const url = m[1];
    const isSeries = /\/tvshows\//.test(url);
    if (mediaType === 'tv' ? !isSeries : isSeries) continue;
    if (/\/(category|episode|genre)\//.test(url)) continue;
    out.push({ url, title: m[2].trim(), year: m[3] ? Number(m[3]) : 0 });
  }
  return out;
}

async function findFicha(info, mediaType) {
  const cacheKey = `${info.imdbId || norm(info.title)}:${mediaType}`;
  const hit = fichaCache.get(cacheKey);
  if (hit && Date.now() - hit.at < FICHA_TTL_MS) return hit.url;
  const queries = [info.title, info.originalTitle].filter(Boolean);
  const seen = new Set();
  const candidates = [];
  for (const q of queries) {
    const html = await fetchText(`${BASE}/?s=${encodeURIComponent(q)}`);
    for (const c of parseSearch(html, mediaType)) {
      if (!seen.has(c.url)) { seen.add(c.url); candidates.push(c); }
    }
    if (candidates.length) break;
  }
  // Prioriza titulo exato (PT ou original) e ano compativel.
  const wanted = new Set(queries.map(norm));
  candidates.sort((a, b) => {
    const sa = (wanted.has(norm(a.title)) ? 2 : 0) + (info.year && a.year === info.year ? 1 : 0);
    const sb = (wanted.has(norm(b.title)) ? 2 : 0) + (info.year && b.year === info.year ? 1 : 0);
    return sb - sa;
  });
  for (const c of candidates.slice(0, 4)) {
    const html = await fetchText(c.url);
    if (!html) continue;
    if (info.imdbId) {
      if (!html.includes(info.imdbId)) continue; // matching por IMDb
    } else if (!wanted.has(norm(c.title)) || (info.year && c.year && c.year !== info.year)) {
      continue; // sem IMDb: titulo exato + ano
    }
    fichaCache.set(cacheKey, { url: c.url, at: Date.now() });
    return { url: c.url, html };
  }
  return null;
}

function codesFrom(html) {
  const codes = [];
  for (const m of String(html || '').matchAll(/hlsarchive\.php\?n=([A-Za-z0-9]+)&(?:amp;)?p=/g)) {
    if (!codes.includes(m[1])) codes.push(m[1]);
  }
  return codes.slice(0, 2);
}

async function resolveCode(code, pageUrl) {
  const player = await fetchText(
    `${BASE}/media-player/hlsarchive.php?n=${code}&p=zorel`, pageUrl);
  const hlsPage = (player.match(/https?:\/\/[^"'\s]+hls\.php[^"'\s]+/) || [])[0];
  if (!hlsPage) return null;
  const html = await fetchText(hlsPage.replace(/&amp;/g, '&'), pageUrl);
  const playlist = (html.match(/<source[^>]+type="application\/x-mpegURL"[^>]+src="([^"]+)"/) || [])[1]
    || (html.match(/<source[^>]+src="([^"]+)"[^>]+type="application\/x-mpegURL"/) || [])[1];
  if (!playlist) return null;
  return {
    name: 'Netcine',
    title: /LEG$/i.test(code) ? 'Legendado' : 'Dublado',
    url: playlist.replace(/&amp;/g, '&'),
    quality: '',
    headers: { 'User-Agent': APP_UA, Referer: BASE + '/' },
  };
}

async function getStreamsInner(tmdbId, mediaType, season, episode, info) {
  if (Date.now() < breakerUntil) return [];
  const ficha = await findFicha(info, mediaType);
  if (!ficha) return [];
  const fichaUrl = typeof ficha === 'string' ? ficha : ficha.url;
  let pageUrl = fichaUrl;
  let html = typeof ficha === 'string' ? await fetchText(fichaUrl) : ficha.html;
  if (mediaType === 'tv') {
    // Episodio exato: <a href=".../episode/..."> <span class="datex">S - E</span>
    const re = /<a href="(https?:\/\/[^"]+\/episode\/[^"]+)">\s*<span class="datex">\s*(\d+)\s*-\s*(\d+)\s*<\/span>/g;
    let epUrl = null;
    for (const m of String(html || '').matchAll(re)) {
      if (Number(m[2]) === Number(season) && Number(m[3]) === Number(episode)) { epUrl = m[1]; break; }
    }
    if (!epUrl) return [];
    pageUrl = epUrl;
    html = await fetchText(epUrl, fichaUrl);
  }
  const codes = codesFrom(html);
  if (!codes.length) return [];
  const streams = await Promise.all(codes.map((c) => resolveCode(c, pageUrl).catch(() => null)));
  return streams.filter(Boolean);
}

async function getStreams(tmdbId, mediaType, season, episode, info = {}) {
  const key = `${mediaType}:${info.imdbId || tmdbId}:${season || 0}:${episode || 0}`;
  if (inflight.has(key)) return inflight.get(key);
  const job = getStreamsInner(tmdbId, mediaType, season, episode, info).catch(() => []);
  inflight.set(key, job);
  try { return await job; } finally { inflight.delete(key); }
}

module.exports = { getStreams };
