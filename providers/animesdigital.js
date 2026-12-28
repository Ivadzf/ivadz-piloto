// providers/animesdigital.js — AnimesDigital (v0.9.121, go Davi
// 2026-12-28, codinome Citrina).
//
// Sonda ANIMESDIGITAL-SONDA-2026-12-28.md: busca casa pelo titulo
// romaji/original; temporada e dublado sao entradas separadas;
// episodio com numero explicito; player api.anivideo.net abre com
// headers de iframe (sem conta/captcha/cookie) e expoe HLS claro
// maximaimg. Playlist/segmento pedem Referer raiz do site nos dois
// IPs (sem sessao/IP-lock) -> headers no cartao (proxyHeaders),
// padrao Apatita; play inteiro no celular ainda pendente.
//
// Cartao honesto: Legendado = entrada sem "Dublado" (hardsub PT-BR
// provado no frame na sonda); Dublado = campo explicito da entrada.
// Qualidade MEDIDA: RESOLUTION do master ou SPS do 1o segmento
// (lib/h264); sem leitura, sem rotulo. Playlist e segmento sao
// validados com o Referer do cartao — host morto de catalogo velho
// (ex. serverotaku01) nao vira cartao. Zero proxy nosso.
//
// Matching: variantes do titulo (info + alternative_titles do TMDB,
// que traz o romaji) casam frase completa; S1 = entrada exata sem
// marcador; S>1 = marcador explicito (\"Jujutsu Kaisen 2\") ou arcos
// prefixo ordenados por ano da pagina (Demon Slayer: Mugen/Yuukaku/
// Katanakaji/Hashira = S2..S5 do TMDB). Filme/OVA/especial fora;
// \"Part 2\" fora (numeracao reinicia, fail-closed).

const { normalizeNumerals } = require('../lib/numerals');
const { qualityFromDims, qualityFromMaster } = require('../lib/mp4probe');
const { resolutionFromTs } = require('../lib/h264');

const BASE = 'https://animesdigital.org';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const TIMEOUT_MS = 8000;
const SEARCH_TTL_MS = 60 * 60 * 1000;
const PAGE_TTL_MS = 6 * 60 * 60 * 1000;
const ALT_TTL_MS = 24 * 60 * 60 * 1000;
const BREAKER_STEPS_MS = [30, 60, 120].map((m) => m * 60 * 1000);

let breakerUntil = 0;
let breakerStrikes = 0;
const inflight = new Map();
const searchCache = new Map();
const pageCache = new Map();
const altCache = new Map();

function norm(s) {
  return normalizeNumerals(String(s || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim());
}

function decodeEntities(s) {
  return String(s || '')
    .replace(/&#8211;|&#8212;/g, '-')
    .replace(/&#0?38;/g, '&').replace(/&amp;/g, '&').replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
}

function stripTags(s) {
  return decodeEntities(String(s || '').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ').trim();
}

function tripBreaker(status) {
  const step = BREAKER_STEPS_MS[Math.min(breakerStrikes, BREAKER_STEPS_MS.length - 1)];
  breakerStrikes += 1;
  breakerUntil = Date.now() + step;
  console.log('[AnimesDigital] HTTP ' + status + ', breaker ' + (step / 60000) + ' min');
}

async function fetchText(url, headers) {
  if (Date.now() < breakerUntil) return null;
  let res;
  try {
    res = await fetch(url, {
      headers: { 'User-Agent': UA, ...(headers || {}) },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (_) {
    return null;
  }
  if (res.status === 403 || res.status === 429) {
    tripBreaker(res.status);
    return null;
  }
  if (!res.ok) return null;
  breakerStrikes = 0;
  try { return await res.text(); } catch (_) { return null; }
}

function cacheGet(map, key, ttl) {
  const hit = map.get(key);
  return hit && Date.now() - hit.at < ttl ? hit.data : undefined;
}
function cacheSet(map, key, data, cap) {
  map.set(key, { at: Date.now(), data });
  while (map.size > cap) map.delete(map.keys().next().value);
}

// Titulos alternativos do TMDB (romaji mora aqui; original_name vem
// em japones). Chave so do ambiente; sem ela, so info.title/original.
async function altTitles(tmdbId) {
  const key = String(tmdbId || '');
  const hit = cacheGet(altCache, key, ALT_TTL_MS);
  if (hit !== undefined) return hit;
  const apiKey = globalThis.TMDB_API_KEY;
  if (!key || typeof apiKey !== 'string' || !apiKey.trim()) return [];
  try {
    const res = await fetch(
      'https://api.themoviedb.org/3/tv/' + encodeURIComponent(key) +
        '/alternative_titles?api_key=' + encodeURIComponent(apiKey.trim()),
      { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) return [];
    const json = await res.json();
    const titles = (json.results || [])
      .map((r) => String((r && r.title) || '').trim())
      .filter((t) => t && norm(t));
    cacheSet(altCache, key, titles, 200);
    return titles;
  } catch (_) {
    return [];
  }
}

function titleVariants(info, alts) {
  const out = new Set();
  // Partes de ":" so do titulo principal ("Demon Slayer: Kimetsu
  // no Yaiba" -> romaji). Alt com ":" e arco/temporada; a parte
  // depois dos dois-pontos ("Yuukaku-hen") polui o matching.
  for (const t of [info && info.originalTitle, info && info.title]) {
    const s = String(t || '').trim();
    if (!s || !norm(s)) continue;
    out.add(norm(s));
    if (s.includes(':')) {
      out.add(norm(s.split(':')[0]));
      out.add(norm(s.split(':').slice(1).join(':')));
    }
  }
  for (const t of alts || []) {
    const s = String(t || '').trim();
    if (s && norm(s)) out.add(norm(s));
  }
  out.delete('');
  // Alt de arco ("Kimetsu no Yaiba: Yuukaku-hen") comeca com a
  // variante base: fora, senao casa como entrada exata da S1.
  // Sem regra de sufixo: "sousou no frieren" termina em "frieren"
  // e e justamente a variante que casa.
  const all = [...out];
  return all.filter((v) => !all.some((u) => u !== v && v.startsWith(u + ' ')));
}

function parseSearch(html) {
  const out = [];
  const re = /href="([^"]*\/anime\/a\/[^"]+)"[^>]*>(.*?)<\/a>/gis;
  for (const m of String(html || '').matchAll(re)) {
    const slug = m[1].replace(/\/$/, '').split('/anime/a/')[1];
    const title = stripTags(m[2]);
    if (!slug || !title || out.some((c) => c.slug === slug)) continue;
    out.push({ slug, title, rank: out.length });
  }
  return out;
}

// Entrada da busca -> {slug,title,audio,base,markerSeason,arc}
// audio pelo sufixo explicito "Dublado"; base sem audio/marcador.
function enrich(card) {
  let title = card.title.replace(/\s+/g, ' ').trim();
  if (/\b(movie|filme|ova|special|especial)\b/i.test(title)) return null;
  let audio = 'Legendado';
  if (/\bdublado\b/i.test(title)) {
    audio = 'Dublado';
    title = title.replace(/\s*\bdublado\b\s*$/i, '').trim();
  }
  const t = norm(title);
  if (/\bpart\s*[2-9]\b/.test(t)) return null; // numeracao reinicia
  let markerSeason = null;
  let base = t;
  let m = t.match(/\b(?:season|temporada)\s+(\d{1,2})\b/) ||
    t.match(/\b(\d{1,2})(?:st|nd|rd|th)\s+season\b/);
  if (m) {
    markerSeason = Number(m[1]);
    base = t.replace(m[0], ' ').replace(/\s+/g, ' ').trim();
  } else if ((m = t.match(/^(.+?)\s+([2-9])$/))) {
    markerSeason = Number(m[2]);
    base = m[1].trim();
  }
  return { slug: card.slug, title: card.title, audio, base, norm: t, markerSeason, rank: card.rank };
}

// Candidatos por audio p/ a temporada: S1 exato; S>1 marcador
// explicito; sem marcador, arcos prefixo (ordenar por ano depois).
function pickCandidates(cards, variants, season) {
  const pool = cards.map(enrich).filter(Boolean);
  const exact = pool.filter((c) => variants.includes(c.base) && !c.markerSeason);
  const marked = pool.filter((c) =>
    c.markerSeason === season && variants.includes(c.base));
  const arcs = pool.filter((c) => !c.markerSeason &&
    variants.some((v) => c.base.startsWith(v + ' ')));
  if (season === 1) return { chosen: exact, arcs: [] };
  if (marked.length) return { chosen: marked, arcs: [] };
  return { chosen: [], arcs };
}

async function search(query) {
  const key = norm(query);
  const hit = cacheGet(searchCache, key, SEARCH_TTL_MS);
  if (hit !== undefined) return hit;
  const html = await fetchText(BASE + '/pesquisa/' + encodeURIComponent(query) + '/');
  if (html == null) return null;
  const cards = parseSearch(html);
  cacheSet(searchCache, key, cards, 200);
  return cards;
}

function parseEpisodes(html) {
  const eps = new Map();
  const re = /href="([^"]*\/video\/a\/[^"]+)"[^>]*>(.*?)<\/a>/gis;
  for (const m of String(html || '').matchAll(re)) {
    const text = stripTags(m[2]);
    const num = /epis[oó]dio\s+(\d{1,4})\b/i.exec(text);
    if (!num) continue;
    const n = Number(num[1]);
    if (!eps.has(n)) eps.set(n, m[1]);
  }
  return eps;
}

function parseYear(html) {
  const text = stripTags(String(html || '').replace(/<script[\s\S]*?<\/script>/gi, ' '));
  const m = /\bAno\s+(\d{4})\b/.exec(text);
  return m ? Number(m[1]) : null;
}

async function titlePage(slug) {
  const hit = cacheGet(pageCache, slug, PAGE_TTL_MS);
  if (hit !== undefined) return hit;
  const html = await fetchText(BASE + '/anime/a/' + slug);
  if (html == null) return null;
  const data = { episodes: parseEpisodes(html), year: parseYear(html) };
  cacheSet(pageCache, slug, data, 300);
  return data;
}

// Arcos sem marcador: S = posicao na ordem cronologica + 1 (a S1
// exata ocupa a primeira). Ano da pagina; empate = ordem inversa da
// busca (busca lista do mais novo p/ o mais velho). Arco curto
// (<3 eps) e especial/filme disfarcado: fora da contagem.
async function pickArc(arcs, season, audio) {
  const mine = arcs.filter((c) => c.audio === audio);
  if (!mine.length) return null;
  const pages = await Promise.all(mine.map(async (c) => ({
    card: c, page: await titlePage(c.slug),
  })));
  const usable = pages.filter((p) => p.page && p.page.episodes.size >= 3);
  usable.sort((a, b) =>
    ((a.page.year || 9999) - (b.page.year || 9999)) || (b.card.rank - a.card.rank));
  const hit = usable[season - 2];
  return hit ? hit.card : null;
}

async function resolveEpisode(episodeUrl) {
  const page = await fetchText(episodeUrl);
  if (page == null) return null;
  const iframes = [...page.matchAll(/<iframe[^>]+src="([^"]+)"/gi)]
    .map((m) => decodeEntities(m[1]));
  const player = iframes.find((u) => /api\.anivideo\.net/i.test(u));
  if (!player) return null;
  const html = await fetchText(player, {
    Referer: episodeUrl,
    'Sec-Fetch-Dest': 'iframe',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'cross-site',
  });
  if (html == null) return null;
  const m = /file\s*:\s*["']([^"']+\.m3u8[^"']*)["']/i.exec(html) ||
    /["'](https?:\\?\/\\?\/[^"']+\.m3u8[^"']*)["']/i.exec(html);
  if (!m) return null;
  const url = m[1].replace(/\\\//g, '/');
  return /^https:\/\//i.test(url) ? url : null;
}

// Valida playlist+segmento com o Referer do cartao e mede a
// qualidade (RESOLUTION ou SPS). null = nao vira cartao.
async function validateHls(url) {
  const headers = { 'User-Agent': UA, Referer: BASE + '/' };
  let text;
  try {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(7000) });
    if (!res.ok) return null;
    text = await res.text();
  } catch (_) {
    return null;
  }
  if (!text.trimStart().startsWith('#EXTM3U')) return null;
  let quality = qualityFromMaster(text);
  let playlistUrl = url;
  if (text.includes('#EXT-X-STREAM-INF')) {
    const lines = text.split(/\r?\n/);
    let best = null;
    let bestScore = -1;
    for (let i = 0; i < lines.length; i++) {
      if (!lines[i].includes('#EXT-X-STREAM-INF')) continue;
      const next = (lines[i + 1] || '').trim();
      if (!next || next.startsWith('#')) continue;
      const r = /RESOLUTION=(\d+)x(\d+)/.exec(lines[i]);
      const score = r ? Number(r[1]) * Number(r[2]) : 0;
      if (score > bestScore) { bestScore = score; best = next; }
    }
    if (!best) return null;
    playlistUrl = new URL(best, url).href;
    try {
      const res = await fetch(playlistUrl, { headers, signal: AbortSignal.timeout(7000) });
      if (!res.ok) return null;
      text = await res.text();
    } catch (_) {
      return null;
    }
    if (!text.trimStart().startsWith('#EXTM3U')) return null;
  }
  const seg = text.split(/\r?\n/).map((l) => l.trim())
    .find((l) => l && !l.startsWith('#'));
  if (!seg) return null;
  try {
    const res = await fetch(new URL(seg, playlistUrl).href, {
      headers: { ...headers, Range: 'bytes=0-262143' },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok && res.status !== 206) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (!quality) {
      const dims = resolutionFromTs(buf);
      if (dims) quality = qualityFromDims(dims.width, dims.height);
    }
  } catch (_) {
    return null;
  }
  return { quality: quality || '' };
}

async function streamFor(card, episode) {
  const page = await titlePage(card.slug);
  if (!page) return null;
  const episodeUrl = page.episodes.get(episode);
  if (!episodeUrl) return null;
  const url = await resolveEpisode(episodeUrl);
  if (!url) return null;
  const valid = await validateHls(url);
  if (!valid) return null;
  return {
    name: 'AnimesDigital',
    title: card.audio,
    url,
    quality: valid.quality,
    headers: { 'User-Agent': UA, Referer: BASE + '/' },
  };
}

async function getStreamsInner(tmdbId, mediaType, season, episode, info) {
  if (mediaType !== 'tv' || !season || !episode) return [];
  const lang = info && info.originalLanguage;
  if (lang && lang !== 'ja') return [];
  if (Date.now() < breakerUntil) return [];

  const alts = await altTitles(tmdbId);
  const variants = titleVariants(info, alts);
  if (!variants.length) return [];

  // Busca pelas variantes mais especificas primeiro (romaji longo
  // antes do titulo PT); para na primeira com candidato casavel.
  // So variantes minimas como query (alt cru de arco busca a
  // entrada errada e gasta o teto de buscas); mais longa primeiro
  // (romaji completo antes de "Demon Slayer").
  const queries = variants.slice().sort((a, b) =>
    ((/ no /.test(b) ? 1 : 0) - (/ no /.test(a) ? 1 : 0)) ||
    (b.length - a.length)).slice(0, 8);

  // Nao para na primeira busca casavel: alt longo pode casar
  // entrada de arco cuja midia falha; tenta as proximas queries
  // ate render stream (busca/pagina em cache, repeticao barata).
  let out = [];
  for (const q of queries) {
    const cards = await search(q);
    if (cards == null) return [];
    const picked = pickCandidates(cards, variants, season);
    if (!picked.chosen.length && !picked.arcs.length) {
      if (Date.now() < breakerUntil) return [];
      continue;
    }
    const byAudio = new Map();
    for (const c of picked.chosen) {
      if (!byAudio.has(c.audio)) byAudio.set(c.audio, c);
    }
    if (!picked.chosen.length && picked.arcs.length) {
      for (const audio of ['Legendado', 'Dublado']) {
        const card = await pickArc(picked.arcs, season, audio);
        if (card) byAudio.set(audio, card);
      }
    }
    if (!byAudio.size) continue;
    const settled = await Promise.allSettled(
      [...byAudio.values()].map((card) => streamFor(card, episode)));
    out = settled
      .filter((x) => x.status === 'fulfilled' && x.value)
      .map((x) => x.value);
    if (out.length) break;
    if (Date.now() < breakerUntil) return [];
  }
  if (out.length) {
    console.log('[AnimesDigital] S' + season + 'E' + episode + ' tmdb=' + tmdbId +
      ' ' + out.map((s) => s.title + ' ' + (s.quality || '?')).join(', '));
  }
  return out;
}

async function getStreams(tmdbId, mediaType, season, episode, info = {}) {
  const key = `${tmdbId}:${season || 0}:${episode || 0}`;
  if (inflight.has(key)) return inflight.get(key);
  const job = getStreamsInner(tmdbId, mediaType, season, episode, info).catch(() => []);
  inflight.set(key, job);
  try { return await job; } finally { inflight.delete(key); }
}

module.exports = { getStreams };
module.exports._test = { norm, parseSearch, parseEpisodes, enrich, pickCandidates, titleVariants };
