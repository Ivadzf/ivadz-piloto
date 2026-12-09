// Probe temporário — MegaEmbed: o proxy hls.php passa do BeamUp?
// Aprovado pelo Davi em 2026-12-09 ("testa o Proxy no beamup antes do
// Megaembed virar provider").
// Rota de diagnóstico, TEMPORÁRIA: testar se o IP do BeamUp passa onde
// a VM não passa (o proxy hls.php dá 403 da VM, mesmo com o Referer
// correto). Remover depois que o Davi deployar e a probe for lida no
// vivo — a remoção vem numa etapa posterior, não neste commit.
// NÃO é proxy aberto: URLs fixas, sem parâmetro livre; a rota devolve
// só status/bytes/flags, nunca o corpo da mídia nem URLs assinadas
// completas (só host + padrão do path).
//
// Cadeia fixa: GET https://mgeb.lat/embed/598 (Cidade de Deus, TMDB 598)
// → var sources no HTML → entrada do proxy hls.php → HEAD + GET da
// playlist (Referer embedplayer2.xyz) → HEAD + GET do 1º segmento.
// A fonte direta uqload NÃO é testada aqui: já provada da VM (ver
// MEGAEMBED-ANALISE.md).

const express = require('express');
const { BROWSER_UA } = require('./streams');

const EMBED_URL = 'https://mgeb.lat/embed/598';
const REFERER = 'https://embedplayer2.xyz/';
const TIMEOUT_MS = 10000;
const MAX_EMBED_BYTES = 256 * 1024;
const MAX_PLAYLIST_BYTES = 512 * 1024;
const MAX_SEGMENT_BYTES = 64 * 1024;

function fetchWithTimeout(url, options, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return fetch(url, { ...options, signal: controller.signal })
    .finally(() => clearTimeout(timer));
}

// Lê no máximo maxBytes do corpo; devolve { buf, truncated }.
async function readCapped(res, maxBytes) {
  if (!res.body) return { buf: Buffer.alloc(0), truncated: false };
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  let truncated = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (total + value.length > maxBytes) {
      chunks.push(value.subarray(0, Math.max(0, maxBytes - total)));
      truncated = true;
      try { await reader.cancel(); } catch (_) { /* ignora */ }
      break;
    }
    chunks.push(value);
    total += value.length;
  }
  return { buf: Buffer.concat(chunks), truncated };
}

// Extrai o array `var sources = [...]` do HTML do embed.
function extractSources(html) {
  const m = /var\s+sources\s*=\s*(\[[\s\S]*?\]);/.exec(html)
    || /var\s+sources\s*=\s*(\[[\s\S]*\]);/.exec(html);
  if (!m) return null;
  try {
    const parsed = JSON.parse(m[1]);
    return Array.isArray(parsed) ? parsed : null;
  } catch (_) {
    return null;
  }
}

// Primeira URL de mídia de uma playlist HLS: variante (master) ou
// segmento (media). Devolve null se não houver.
function firstMediaUrl(playlistText, playlistUrl) {
  const lines = playlistText.split(/\r?\n/);
  const isMaster = playlistText.includes('#EXT-X-STREAM-INF');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.startsWith('#')) continue;
    if (isMaster) {
      // Variante: a linha depois do #EXT-X-STREAM-INF.
      if (i > 0 && lines[i - 1].includes('#EXT-X-STREAM-INF')) {
        return new URL(line, playlistUrl).href;
      }
    } else if (i > 0 && lines[i - 1].startsWith('#EXTINF')) {
      return new URL(line, playlistUrl).href;
    }
  }
  return null;
}

const probeRouter = express.Router();

probeRouter.get('/_probe-megaembed', async (req, res) => {
  const started = Date.now();
  const out = {
    probe: 'megaembed-proxy',
    title: 'Cidade de Deus',
    tmdbId: 598,
    verdict: 'embed-failed',
    embed: null,
    proxy: null,
    playlist: null,
    segment: null,
  };
  try {
    // 1. Embed fixo do MegaEmbed (CdD, TMDB 598).
    let embedRes;
    try {
      embedRes = await fetchWithTimeout(EMBED_URL, {
        headers: { 'User-Agent': BROWSER_UA, Accept: 'text/html,*/*' },
      }, TIMEOUT_MS);
    } catch (e) {
      out.embed = { status: 0, error: String(e && e.name === 'AbortError' ? 'timeout' : e.message || e) };
      return res.json(out);
    }
    const { buf: embedBuf } = await readCapped(embedRes, MAX_EMBED_BYTES);
    const embedHtml = embedBuf.toString('utf8');
    const sources = embedRes.status === 200 ? extractSources(embedHtml) : null;
    const proxyEntry = sources
      ? sources.find((s) => s && typeof s.file === 'string'
        && s.file.includes('hls.php') && s.direct !== true)
      : null;
    out.embed = {
      status: embedRes.status,
      bytes: embedBuf.length,
      contentType: embedRes.headers.get('content-type') || null,
      hasSources: !!sources,
      sourcesCount: sources ? sources.length : 0,
      hasProxy: !!proxyEntry,
    };
    if (!proxyEntry) return res.json(out);

    // 2. Entrada do proxy hls.php — só host + path vão p/ a resposta.
    const proxyUrl = new URL(proxyEntry.file);
    out.proxy = {
      host: proxyUrl.host,
      path: proxyUrl.pathname,
      referer: REFERER,
    };
    const proxyHeaders = {
      'User-Agent': BROWSER_UA,
      Referer: REFERER,
      Accept: '*/*',
    };

    // 3. HEAD + GET da playlist do proxy.
    const playlist = {};
    try {
      const head = await fetchWithTimeout(proxyUrl.href, { method: 'HEAD', headers: proxyHeaders }, TIMEOUT_MS);
      playlist.head = {
        status: head.status,
        contentType: head.headers.get('content-type') || null,
        contentLength: head.headers.get('content-length') || null,
      };
    } catch (e) {
      playlist.head = { status: 0, error: String(e && e.name === 'AbortError' ? 'timeout' : e.message || e) };
    }
    let playlistText = '';
    try {
      const get = await fetchWithTimeout(proxyUrl.href, { headers: proxyHeaders }, TIMEOUT_MS);
      const { buf } = await readCapped(get, MAX_PLAYLIST_BYTES);
      playlistText = buf.toString('utf8');
      playlist.get = {
        status: get.status,
        bytes: buf.length,
        contentType: get.headers.get('content-type') || null,
        isPlaylist: playlistText.startsWith('#EXTM3U'),
        isMaster: playlistText.includes('#EXT-X-STREAM-INF'),
        segmentCount: (playlistText.match(/#EXTINF/g) || []).length,
      };
    } catch (e) {
      playlist.get = { status: 0, error: String(e && e.name === 'AbortError' ? 'timeout' : e.message || e) };
    }
    out.playlist = playlist;
    if (!playlist.get || playlist.get.status !== 200 || !playlist.get.isPlaylist) {
      out.verdict = 'proxy-blocked';
      out.failedStep = 'playlist';
      out.ms = Date.now() - started;
      return res.json(out);
    }

    // 4. HEAD + GET do 1º segmento (Range curto — basta provar mídia).
    const mediaUrl = firstMediaUrl(playlistText, proxyUrl.href);
    const segment = {};
    if (!mediaUrl) {
      out.verdict = 'proxy-blocked';
      out.failedStep = 'segment-none';
      out.segment = segment;
      out.ms = Date.now() - started;
      return res.json(out);
    }
    const segHost = new URL(mediaUrl).host;
    segment.host = segHost;
    try {
      const head = await fetchWithTimeout(mediaUrl, { method: 'HEAD', headers: proxyHeaders }, TIMEOUT_MS);
      segment.head = {
        status: head.status,
        contentType: head.headers.get('content-type') || null,
        contentLength: head.headers.get('content-length') || null,
      };
    } catch (e) {
      segment.head = { status: 0, error: String(e && e.name === 'AbortError' ? 'timeout' : e.message || e) };
    }
    try {
      const get = await fetchWithTimeout(mediaUrl, {
        headers: { ...proxyHeaders, Range: 'bytes=0-65535' },
      }, TIMEOUT_MS);
      const { buf } = await readCapped(get, MAX_SEGMENT_BYTES);
      segment.get = {
        status: get.status,
        bytes: buf.length,
        contentType: get.headers.get('content-type') || null,
        firstByte: buf.length ? '0x' + buf[0].toString(16).padStart(2, '0') : null,
        isTs: buf.length > 0 && buf[0] === 0x47,
      };
    } catch (e) {
      segment.get = { status: 0, error: String(e && e.name === 'AbortError' ? 'timeout' : e.message || e) };
    }
    out.segment = segment;
    const segOk = segment.get
      && (segment.get.status === 200 || segment.get.status === 206)
      && segment.get.isTs === true;
    out.verdict = segOk ? 'proxy-ok' : 'proxy-blocked';
    if (!segOk) out.failedStep = 'segment';
  } catch (e) {
    out.error = String((e && e.message) || e);
  }
  out.ms = Date.now() - started;
  return res.json(out);
});

module.exports = { probeRouter };
