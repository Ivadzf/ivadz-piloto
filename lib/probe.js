// lib/probe.js — ROTAS TEMPORÁRIAS DE DIAGNÓSTICO (probe Doramogo + Mega Filmes HD).
//
// REMOVER após o probe no BeamUp (como as rotas /_probe, /_probe-netcine e
// /_probe-abyss, removidas nos commits 2b79dbc, 7ae661e e d5dabfd).
// Aprovado pelo Davi em 2026-12-08 ("Pode fazer a probe deles").
// NÃO é proxy aberto: as URLs são fixas (allowlist), sem parâmetro de URL
// livre; as rotas devolvem SÓ status, byte count e flags de formato —
// nunca o corpo do vídeo.
//
//   GET /_probe-doramogo    — m3u8 + 1 segmento .ts do Doramogo (Conspiração
//                            do Amor S01E02), com o md5 do segmento.
//                            Decoy conhecido (VM): 191.572 bytes, md5
//                            e660ca41777183dc9d9b917d8a59d4ed.
//   GET /_probe-megafilmes  — embed myembed.biz de BB 1x1 (via Mega Filmes
//                            HD): 200 + página estacionada "Investidor.blog"
//                            (94.951 bytes) na VM = gate por IP.

const express = require('express');
const crypto = require('node:crypto');

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const FETCH_TIMEOUT_MS = 10000;

// Doramogo — URLs exatas provadas na VM (ver LEVA-5-SITES.md §3).
// O m3u8 só responde 200 com Referer da página do episódio (+ nocache);
// sem Referer dá 403 (4.560 bytes). O segmento segue 302 e volta 200.
const DORAMOGO_EPISODE = 'https://www.doramogo.net/series/conspiracao-do-amor-2025-legendado/temporada-1/episodio-02';
const DORAMOGO_M3U8 = 'https://forks-doramas.madfirebox.shop/C/conspiracao-do-amor-2025-legendado/01-temporada/02/stream.m3u8';
const DORAMOGO_SEGMENT = 'https://forks-doramas.madfirebox.shop/C/conspiracao-do-amor-2025-legendado/01-temporada/02/02_000.ts';
const DORAMOGO_DECOY_MD5 = 'e660ca41777183dc9d9b917d8a59d4ed';
const DORAMOGO_DECOY_BYTES = 191572;

// Mega Filmes HD — embed_url do DooPlayer p/ BB 1x1 (ver LEVA-5-SITES.md §2).
const MEGAFILMES_EMBED = 'https://myembed.biz/serie/1396/1/1';
const MEGAFILMES_PARKED_BYTES = 94951;

async function fetchWithTimeout(url, options) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

function md5(buf) {
  return crypto.createHash('md5').update(buf).digest('hex');
}

// GET /_probe-doramogo
async function probeDoramogo(req, res) {
  const out = {
    site: 'doramogo.net',
    title: 'Conspiracao do Amor S01E02',
    decoyMd5: DORAMOGO_DECOY_MD5,
    decoyBytes: DORAMOGO_DECOY_BYTES,
  };
  try {
    const m3u8 = await fetchWithTimeout(DORAMOGO_M3U8 + '?nocache=' + Date.now(), {
      headers: { 'User-Agent': BROWSER_UA, Referer: DORAMOGO_EPISODE },
    });
    const m3u8Text = await m3u8.text();
    out.m3u8 = {
      status: m3u8.status,
      bytes: Buffer.byteLength(m3u8Text),
      contentType: m3u8.headers.get('content-type'),
      hasExtm3u: m3u8Text.includes('#EXTM3U'),
      segments: (m3u8Text.match(/\.ts/g) || []).length,
    };
  } catch (err) {
    out.m3u8 = { error: String(err && err.message ? err.message : err) };
  }
  try {
    const seg = await fetchWithTimeout(DORAMOGO_SEGMENT, {
      headers: { 'User-Agent': BROWSER_UA, Referer: DORAMOGO_EPISODE },
    });
    const buf = Buffer.from(await seg.arrayBuffer());
    const hash = md5(buf);
    out.segment = {
      status: seg.status,
      bytes: buf.length,
      contentType: seg.headers.get('content-type'),
      md5: hash,
      isDecoy: hash === DORAMOGO_DECOY_MD5,
    };
  } catch (err) {
    out.segment = { error: String(err && err.message ? err.message : err) };
  }
  res.json(out);
}

// GET /_probe-megafilmes
async function probeMegafilmes(req, res) {
  const out = {
    site: 'megafilmeshdonline.art',
    title: 'Breaking Bad 1x1',
    embedUrl: MEGAFILMES_EMBED,
    parkedBytes: MEGAFILMES_PARKED_BYTES,
  };
  try {
    const r = await fetchWithTimeout(MEGAFILMES_EMBED, {
      headers: { 'User-Agent': BROWSER_UA },
    });
    const text = await r.text();
    out.embed = {
      status: r.status,
      bytes: Buffer.byteLength(text),
      contentType: r.headers.get('content-type'),
      isParked: text.includes('Investidor'),
      hasM3u8: text.includes('.m3u8'),
      hasMp4: text.includes('.mp4'),
      hasJwplayer: /jwplayer/i.test(text),
    };
  } catch (err) {
    out.embed = { error: String(err && err.message ? err.message : err) };
  }
  res.json(out);
}

const probeRouter = express.Router();
probeRouter.get('/_probe-doramogo', probeDoramogo);
probeRouter.get('/_probe-megafilmes', probeMegafilmes);

module.exports = { probeRouter };
