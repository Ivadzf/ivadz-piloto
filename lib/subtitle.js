// lib/subtitle.js — legenda externa do ZappTV servida pelo addon.
//
// v0.9.36 (bug do celular, BB Legendado sem legenda): o .vtt do CDN
// gb.aiphotoalbum1.com é válido e PT, mas sai com
// Content-Type application/octet-stream e sem CORS — o player do
// Nuvio ignora e cai na trilha embutida CEA-608. Aqui o addon busca
// o arquivo (texto, ~36 KB, cacheável) e serve como text/vtt.
// NÃO é proxy de vídeo: só .vtt desse host, teto de 2 MB.
const { publicBaseUrl } = require('./proxy');

const SUB_HOST = 'gb.aiphotoalbum1.com';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function isZappSubtitleUrl(url) {
  try {
    const u = new URL(url);
    return u.hostname === SUB_HOST && u.pathname.toLowerCase().endsWith('.vtt');
  } catch { return false; }
}

// URL pública da legenda via addon; null se não for do ZappTV.
function subtitleUrl(url) {
  if (!isZappSubtitleUrl(url)) return null;
  const u = Buffer.from(url, 'utf8').toString('base64url');
  return publicBaseUrl() + '/subtitle/pt.vtt?u=' + u;
}

async function serveSubtitle(req, res) {
  let target = '';
  try { target = Buffer.from(String(req.query.u || ''), 'base64url').toString('utf8'); } catch { /* vazio */ }
  if (!isZappSubtitleUrl(target)) { res.status(404).end(); return; }
  try {
    const upstream = await fetch(target, {
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(8000),
    });
    if (!upstream.ok) { res.status(502).end(); return; }
    const buf = Buffer.from(await upstream.arrayBuffer());
    if (buf.length > 2 * 1024 * 1024 || !buf.subarray(0, 64).toString('utf8').includes('WEBVTT')) {
      res.status(502).end(); return;
    }
    res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.end(buf);
  } catch {
    res.status(502).end();
  }
}

module.exports = { subtitleUrl, serveSubtitle, isZappSubtitleUrl };
