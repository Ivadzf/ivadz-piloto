// PobreFlix Direct — filmes e séries PT-BR (só Dublado), MP4 direto,
// sem login, sem captcha, sem credencial.
// Ver POPPLAY-ANALISE.md §2.1 (cadeia provada ponta a ponta da VM).
//
// Cadeia (provada ao vivo, CdD / BB 1x1 / Matrix):
//   1. Índice: GET https://raw.githubusercontent.com/WaveLy2308/
//      api_pobreflix_filmes/refs/heads/main/<tmdb>.json (filme) ou
//      <tmdb>_S<s>E<e>.json (série, ex.: 1396_S1E1.json) -> 200.
//      O arquivo NÃO é JSON: é uma página HTML (ficha de vídeo,
//      canonical redetoons.cards) com JSON-LD e `contentUrl` MP4.
//      Tenta JSON.parse e cai no regex de fallback p/ `contentUrl` /
//      `embedUrl` / `.mp4`.
//   2. Vídeo: http://awnagk.gviudclrb.com/vod/<32hex>_media.mp4.
//      Range bytes=0-99 -> 206 video/mp4, ftyp isom; HEAD CdD -> 200,
//      content-length 1555101150 (~1,45 GB), accept-ranges: bytes.
//   3. Título fora do índice (404 no raw) -> [].
//
// RESSALVA http (crítica): o host de vídeo NÃO serve HTTPS — o TLS
// completa e o servidor fecha a conexão (000 mesmo com --insecure /
// --http1.1). O porte MANTÉM `http://`; reescrever p/ https mata a URL.
// O MP4 passa pelo proxy do addon (rota /proxy/pobreflixdirect/
// mp4.mp4, lib/proxy.js): o host não serve HTTPS e o cliente recebe
// https + .mp4, com Range repassado (mesmo precedente do MP4 do
// FSHD; o AOTV decide o tipo pela extensão, fix v0.8.1). O fetch
// upstream http:// com Range funciona da VM (206 em 0,2 s).
//
// Cache de 10 min (cacheJobs), como os providers de URL estável: as
// URLs do índice são estáveis, sem token de expiração visível — o
// hash é fixo por título/episódio (mesmo hash do CdD na análise de
// 2026-12-08 e no teste de 2026-12-09).
//
// Qualidade: o HTML do índice NÃO traz pista confiável (o único
// "480p" é CSS `max-width: 480px`; título/label/JSON-LD sem
// resolução). A qualidade vem do SPS do MP4 (mesmo parser de
// lib/h264.js do RedeCanaisBuilders/TopFlix, nos 1ºs 64 KB). Se o
// SPS não estiver no início do arquivo, o default é '1080p':
// CdD tem ~1,45 GB p/ 2h10 (~1,9 Mbps médios) — coerente com 1080p
// re-encode, não com 720p (~0,9 GB) nem 480p.
//
// Cache de 10 min (cacheJobs): as URLs do índice são estáveis, sem
// token de expiração visível — ver header acima.

const { parseSps, removeEmulationPrevention } = require('../lib/h264');
const { proxyPobreFlixMp4Url } = require('../lib/proxy');

const BASE = 'https://raw.githubusercontent.com/WaveLy2308/api_pobreflix_filmes/refs/heads/main';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const FETCH_TIMEOUT_MS = 10000;
const PROBE_TIMEOUT_MS = 8000;
const PROBE_RANGE_BYTES = 65535; // 1ºs 64 KB: validam o MP4 e trazem o avcC (SPS)
const DEFAULT_QUALITY = '1080p'; // ver header: CdD ~1,45 GB / 2h10

async function fetchTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs || FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { signal: controller.signal, ...options });
  } finally {
    clearTimeout(timer);
  }
}

// Nome do arquivo do índice pelo TMDB id. Filme: <tmdb>.json.
// Série: <tmdb>_S<s>E<e>.json (ex.: 1396_S1E1.json — sem zero-pad).
function buildIndexFile(tmdbId, mediaType, season, episode) {
  const id = Number(tmdbId);
  if (!id) return null;
  if (mediaType === 'tv') {
    if (season === undefined || episode === undefined) return null;
    return id + '_S' + Number(season) + 'E' + Number(episode) + '.json';
  }
  return id + '.json';
}

// URL .mp4 candidata: tem que ser http(s) e terminar em .mp4
// (query opcional). O host de vídeo é http:// — NÃO reescrever p/ https.
function isMp4Url(u) {
  return typeof u === 'string' && /^https?:\/\/[^\/'"\s]+\/[^"'\s]+\.mp4(\?[^"'\s]*)?$/i.test(u.trim());
}

// Extrai o MP4 do arquivo do índice. Caminho 1: JSON de verdade
// (contentUrl / embedUrl / url). Caminho 2: a página HTML com JSON-LD
// — regex por `contentUrl` / `embedUrl` e, por último, qualquer URL
// .mp4 no texto. Devolve a URL ou null.
function extractMp4(text) {
  const body = String(text || '');
  try {
    const json = JSON.parse(body);
    for (const key of ['contentUrl', 'embedUrl', 'url']) {
      if (json && isMp4Url(json[key])) return json[key].trim();
    }
  } catch (_) { /* não é JSON — cai no regex (o caso real) */ }
  const keyed = body.match(/"(?:contentUrl|embedUrl|url)"\s*:\s*"([^"]+)"/i);
  if (keyed && isMp4Url(keyed[1])) return keyed[1].trim();
  const any = body.match(/"(https?:\/\/[^"]+\.mp4(?:\?[^"]*)?)"/i);
  if (any && isMp4Url(any[1])) return any[1].trim();
  return null;
}

// Qualidade pela altura do SPS (mesmos cortes do TopFlix).
function qualityFromHeight(h) {
  if (!h || h <= 0) return DEFAULT_QUALITY;
  if (h >= 2160) return '2160p';
  if (h >= 1440) return '1440p';
  if (h >= 1080) return '1080p';
  if (h >= 720) return '720p';
  if (h >= 480) return '480p';
  if (h >= 360) return '360p';
  return Math.round(h) + 'p';
}

// Resolução do SPS dentro do box avcC do MP4 (moov faststart no início
// do arquivo). Devolve {width, height} ou null (o chamador cai p/ o
// default — nunca quebra o provider). Mesmo layout do
// RedeCanaisBuilders: avcC + 10 bytes de header, spsLength BE (2 bytes).
function resolutionFromAvcc(buf) {
  try {
    const p = buf.indexOf(Buffer.from('avcC'));
    if (p < 0 || p + 12 > buf.length) return null;
    const spsLen = buf.readUInt16BE(p + 10);
    if (spsLen <= 0 || p + 12 + spsLen > buf.length) return null;
    const sps = buf.subarray(p + 12, p + 12 + spsLen);
    const res = parseSps(removeEmulationPrevention(sps.subarray(1)));
    if (res.width > 0 && res.height > 0 && res.width <= 8192 && res.height <= 8192) return res;
  } catch (_) { /* sem resolução — o chamador usa o default */ }
  return null;
}

// GET com Range nos 1ºs 64 KB: 206/200 + content-type video/* + 'ftyp'
// no início = MP4 vivo (e traz o SPS p/ a qualidade real). Falha
// definitiva (4xx/5xx, content-type não-vídeo ou sem ftyp) descarta a
// stream; erro de rede/timeout NÃO descarta (a URL veio do índice —
// mesmo padrão do TopFilmes) e devolve o default '1080p'.
async function probeMp4(url) {
  try {
    const res = await fetchTimeout(url, {
      method: 'GET',
      headers: { 'User-Agent': UA, Range: 'bytes=0-' + PROBE_RANGE_BYTES },
    }, PROBE_TIMEOUT_MS);
    if (res.status >= 400) return { ok: false };
    if (res.status !== 200 && res.status !== 206) return { ok: false };
    const ct = res.headers.get('content-type') || '';
    if (ct && !/^video\//i.test(ct)) return { ok: false };
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 12 || buf.toString('latin1', 4, 8) !== 'ftyp') return { ok: false };
    const res2 = resolutionFromAvcc(buf);
    return { ok: true, quality: qualityFromHeight(res2 && res2.height) };
  } catch (err) {
    console.error('[PobreFlixDirect] probe falhou (mantendo stream):', err && err.message ? err.message : err);
    return { ok: true, quality: DEFAULT_QUALITY };
  }
}

async function getStreams(tmdbId, mediaType, season, episode) {
  if (!tmdbId) return [];
  if (mediaType === 'tv' && (season === undefined || episode === undefined)) return [];
  const file = buildIndexFile(tmdbId, mediaType, season, episode);
  if (!file) return [];
  try {
    const t0 = Date.now();
    const indexUrl = BASE + '/' + file;
    const res = await fetchTimeout(indexUrl, {
      headers: { 'User-Agent': UA, Accept: 'text/html,application/json,*/*' },
    });
    // 404 = título fora do índice -> [] (sem erro, sem log).
    if (res.status === 404) return [];
    if (!res.ok) throw new Error(`índice HTTP ${res.status}`);
    const url = extractMp4(await res.text());
    if (!url) return [];
    const probe = await probeMp4(url);
    if (!probe.ok) return [];
    const stream = {
      name: 'PobreFlixDirect',
      title: 'Dublado',
      url: proxyPobreFlixMp4Url(url),
      quality: probe.quality,
      headers: { 'User-Agent': UA },
    };
    console.log(`[PobreFlixDirect] ${mediaType === 'tv' ? 'S' + season + 'E' + episode : 'filme'} tmdb=${tmdbId} Dublado ${probe.quality} em ${Date.now() - t0}ms`);
    return [stream];
  } catch (error) {
    console.error('[PobreFlixDirect] Erro:', error && error.message ? error.message : error);
    return [];
  }
}

module.exports = { getStreams };

// Exportado só para testes em Node (não usado pelo addon).
module.exports._test = { buildIndexFile, extractMp4, qualityFromHeight, resolutionFromAvcc };
