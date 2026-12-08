// lib/probe.js — rota TEMPORÁRIA de diagnóstico do Rivo.st (2026-12-08).
// Aprovada pelo Davi ("Pode fazer a probe do rivo"). REMOVER depois do probe.
// Testa, a partir do IP do BeamUp, se o /api/source do Rivo responde 200.
// Da VM dá 403 em todos os 5 servidores (ver RIVO-REVISAO.md); o plugin
// funciona no celular do Davi (IP residencial) — quase certamente gate de
// IP no endpoint de fonte. Se voltar 200 do BeamUp, o port destrava.
// NÃO é proxy aberto: URLs fixas, sem parâmetro de URL livre; devolve só
// status/bytes/flags, nunca o corpo da resposta nem URLs de vídeo.

const express = require('express');

const API = 'https://f.rivo.st';
// Headers exatos do plugin Rivo do GuiRepo (Rivo.kt) — o Referer certo é
// https://f.rivo.st/ (com o f.); o errado (https://rivo.st/) travava
// até /api/servers e /api/meta. Corrigir destravou os dois, mas NÃO o source.
const API_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36',
  'Accept': 'application/json, text/plain, */*',
  'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
  'X-Requested-With': 'XMLHttpRequest',
  'Referer': 'https://f.rivo.st/',
  'Origin': 'https://f.rivo.st',
};
const SERVERS = [
  { id: '1', label: 'Oracle' },
  { id: '2', label: 'Phoenix' },
  { id: '3', label: 'Kraken' },
  { id: '4', label: 'Titan' },
  { id: '5', label: 'Zenith' },
];

async function fetchSource(kind, tmdbId, season, episode, server) {
  const path = kind === 'movie'
    ? '/api/source/movie/' + tmdbId + '?server=' + server.id
    : '/api/source/tv/' + tmdbId + '?s=' + season + '&e=' + episode + '&server=' + server.id;
  try {
    const res = await fetch(API + path, { headers: API_HEADERS, signal: AbortSignal.timeout(10000) });
    const text = await res.text();
    // Só flags — nunca devolver URLs de vídeo nem o corpo da resposta.
    let sources = 0;
    let kinds = [];
    let qualities = [];
    try {
      const data = JSON.parse(text);
      if (Array.isArray(data.sources)) {
        sources = data.sources.length;
        kinds = [...new Set(data.sources.map((s) => s && s.kind).filter(Boolean))];
        qualities = [...new Set(data.sources.map((s) => s && s.quality).filter(Boolean))].slice(0, 10);
      }
    } catch (e) { /* corpo não-JSON (ex.: {"error":"Forbidden"}) */ }
    return { server: server.id, label: server.label, status: res.status, bytes: text.length, sources, kinds, qualities };
  } catch (err) {
    return { server: server.id, label: server.label, status: 0, bytes: 0, sources: 0, kinds: [], qualities: [], error: String(err && err.message ? err.message : err).slice(0, 120) };
  }
}

const probeRouter = express.Router();

probeRouter.get('/_probe-rivo', async (req, res) => {
  try {
    // Controle: /api/servers deve dar 200 — prova que a rota alcança f.rivo.st.
    let servers = { status: 0, bytes: 0, count: 0 };
    try {
      const r = await fetch(API + '/api/servers?v=7', { headers: API_HEADERS, signal: AbortSignal.timeout(10000) });
      const t = await r.text();
      let count = 0;
      try {
        const d = JSON.parse(t);
        count = Array.isArray(d.servers) ? d.servers.length : 0;
      } catch (e) { /* não-JSON */ }
      servers = { status: r.status, bytes: t.length, count };
    } catch (err) {
      servers = { status: 0, bytes: 0, count: 0, error: String(err && err.message ? err.message : err).slice(0, 120) };
    }
    // Os 5 servidores em paralelo, nos 2 títulos — o front-proxy do BeamUp
    // corta em ~13 s sem resposta, e os fetches são pequenos e paralelos.
    const movie = await Promise.all(SERVERS.map((s) => fetchSource('movie', 598, 0, 0, s)));
    const series = await Promise.all(SERVERS.map((s) => fetchSource('tv', 1396, 1, 1, s)));
    res.json({
      site: 'rivo.st',
      servers,
      movie: { tmdbId: 598, title: 'Cidade de Deus', results: movie },
      series: { tmdbId: 1396, title: 'Breaking Bad', season: 1, episode: 1, results: series },
    });
  } catch (err) {
    res.status(500).json({ error: String(err && err.message ? err.message : err).slice(0, 200) });
  }
});

module.exports = { probeRouter };
