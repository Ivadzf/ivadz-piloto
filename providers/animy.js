const { normalizeNumerals } = require('../lib/numerals');
// providers/animy.js — provider Animy (v0.9.44, 2026-12-14)
//
// Fonte: animy.net (API JSON pública /api/v1, sem auth). Cobertura
// 10/12 e probe na Render aprovados em 2026-12-14
// (ANIME-DORAMA-NOVELA-COBERTURA.md); cadeia validada ao vivo.
//
//   1. GET /animes?search=<título>&sort=popular&limit=8 — dub e leg
//      são entradas separadas no catálogo (ids distintos, sufixo
//      "(Dublado)"), mas o rótulo da série às vezes mente; a
//      verdade é streams[].audio do episódio. Ano da entrada
//      dublada também pode vir errado — ano só desempata.
//   2. GET /animes/<id>/episodes/<S>/<E> p/ até 3 candidatos em
//      paralelo. 404 em todos -> detalhe e procura número absoluto
//      em episodes[] (numeração de arco, ex. One Piece).
//
// Mídia: MP4 direto (feralstream.animy.net), Range 206 sem headers,
// ffprobe 1280x720 nas amostras — cartão 720p. Legendado = hardsub
// queimado. Só série idioma original japonês. TTL 30 min.
// Transitório (rede/timeout/5xx) lança, com retry 1x em erro de
// rede (conexão fechada intermitente vista da VM); 404/sem match
// é vazio legítimo [].

const API = 'https://animy.net/api/v1';
const TIMEOUT_MS = 8000;
const UA = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';

async function fetchJson(url, retry) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      signal: controller.signal,
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error('Animy HTTP ' + res.status);
    return await res.json();
  } catch (err) {
    if (retry && err && err.name !== 'AbortError' && !/HTTP \d/.test(err.message || '')) {
      return fetchJson(url, false);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function normalize(s) { return normalizeNumerals(normalizeRaw(s)); }
function normalizeRaw(s) {
  return String(s || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
    .replace(/\s+(dublado|legendado)$/, '');
}

function titleVariants(info) {
  const out = new Set();
  for (const t of [info.title, info.originalTitle]) {
    const s = String(t || '').trim();
    if (!s) continue;
    out.add(normalize(s));
    if (s.includes(':')) out.add(normalize(s.split(':')[0]));
  }
  return out;
}

function itemMatches(item, variants) {
  const names = [item.t, item.nativeTitle,
    ...((item.altTitles || []).map((a) => a && a.title))];
  return names.some((n) => {
    if (!n) return false;
    const norm = normalize(n);
    return variants.has(norm) || variants.has(normalize(String(n).split(':')[0]));
  });
}

function streamsOf(episodeJson, seen) {
  const out = [];
  for (const s of (episodeJson && episodeJson.streams) || []) {
    if (!s || !s.url || !/^https?:\/\//.test(s.url)) continue;
    if (s.kind && s.kind !== 'mp4' && s.kind !== 'hls') continue;
    if (seen.has(s.url)) continue;
    const audio = s.audio === 'dublado' ? 'Dublado'
      : s.audio === 'legendado' ? 'Legendado' : null;
    if (!audio) continue;
    seen.add(s.url);
    const q = String(s.quality || '').match(/(\d{3,4}p)/i);
    out.push({ title: audio, url: s.url, quality: q ? q[1] : '' });
  }
  return out;
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  if (mediaType !== 'tv' || !season || !episode) return [];
  if (!info || info.originalLanguage !== 'ja') return [];
  const variants = titleVariants(info);
  if (!variants.size) return [];
  const queries = [...new Set([info.title, info.originalTitle]
    .map((t) => String(t || '').trim()).filter(Boolean))];
  let items = [];
  for (const query of queries) {
    const search = await fetchJson(
      API + '/animes?search=' + encodeURIComponent(query) + '&sort=popular&limit=8', true);
    items = (search && search.items) || [];
    if (items.some((it) => itemMatches(it, variants))) break;
  }
  const cands = items
    .filter((it) => (!it.kind || it.kind === 'tv') && itemMatches(it, variants))
    .sort((a, b) => {
      const ya = info.year && a.y ? Math.abs(a.y - info.year) : 99;
      const yb = info.year && b.y ? Math.abs(b.y - info.year) : 99;
      return ya - yb;
    })
    .slice(0, 3);
  if (!cands.length) return [];

  const seen = new Set();
  let streams = [];
  const eps = await Promise.all(cands.map((c) =>
    fetchJson(API + '/animes/' + c.id + '/episodes/' + season + '/' + episode, true)
      .catch(() => undefined)));
  let anyTransient = false;
  for (const ep of eps) {
    if (ep === undefined) { anyTransient = true; continue; }
    if (ep) streams = streams.concat(streamsOf(ep, seen));
  }
  if (streams.length) return streams;

  // Fallback numeração absoluta: detalhe do 1º candidato, procura
  // episodes[] por number == episode e chama com o par do catálogo.
  for (const c of cands) {
    const detail = await fetchJson(API + '/animes/' + c.id, true).catch(() => null);
    const found = ((detail && detail.episodes) || [])
      .find((e) => e && e.number === episode && e.season);
    if (!found) continue;
    const ep = await fetchJson(
      API + '/animes/' + c.id + '/episodes/' + found.season + '/' + found.number, true)
      .catch(() => null);
    if (ep) streams = streams.concat(streamsOf(ep, seen));
    if (streams.length) return streams;
  }
  if (anyTransient) throw new Error('Animy episódio transitório');
  return [];
}

module.exports = { getStreams };
