const { normalizeNumerals } = require('../lib/numerals');
// providers/superanimes.js — provider Super Animes (v0.9.74)
//
// Fonte: api.animestvs.org, anime dub+leg sem conta. Antes 403
// geo; probe na VPS EletricHost (IP BR) 2026-12-19 destravou:
// dublados 1.291 + legendados 7.312, MP4 direto cdn.animestvs.org
// sem token, Range 206 sem Referer, cross-IP provado
// (PROBE-GEO-VPS-2026-12-19.md).
//
// Cadeia:
//   1. Índices singleton lazy /animes-dublados + /animes-
//      legendados em streaming (lib/jsonindex.js; legendados
//      4,7 MB decodificado passa do teto do fetchguard), TTL
//      12 h, stale em falha. Guarda só {titulo limpo, ano, qtd
//      episódios, kind, slug}.
//   2. Casamento frase completa normalizada (romaji do
//      originalTitle primeiro, título PT e partes de ":") +
//      ano/marcador de temporada/arco — mesmo desenho do Homura:
//      exato = temporada 1 (ano ±1 desempata remake); marcador
//      "2nd Season"/"Season 2"/"2: arco"/"2" final = temporada
//      dele; arco sem marcador ordenado por ano (temporada N ≈
//      N-ésima entrada não-filme). Entrada única longa (One
//      Piece, numeração absoluta) só serve temporada 1 —
//      temporada >1 sem marcador/arco volta [] em vez de
//      episódio errado. Filme/spin-off fora (só série).
//   3. Slug = slugify(título SEM "(Dublado)"): kimetsu-no-yaiba
//      dub = 26 eps; com sufixo a API devolve [] (o plugin
//      atual quebra no dublado por isso).
//   4. /animes-{kind}/{slug}/episodios, cache 6 h por slug+kind
//      (One Piece = 251–333 KB). link_video MP4 direto validado
//      com Range 0-0 (206) antes do cartão.
//
// Qualidade pelo token do path, amostragem extra 2026-12-19
// (stsd via Range, 13 episódios/9 títulos): fullhd = 1920x1080
// em 7/7, hd3 = altura 720 em 5/5, hd2 = altura 720 em 3/3.
// Token fora disso (like/iphoneb) = sem rótulo.
//
// Gate japonês (idioma conhecido != ja nem roda; desconhecido
// roda — casamento romaji protege). 403 geo de volta ->
// cooldown 2 h devolvendo [].

const { fetchJsonIndex } = require('../lib/jsonindex');

const API = 'https://api.animestvs.org';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const INDEX_TTL_MS = 12 * 60 * 60 * 1000;
const INDEX_RETRY_MS = 15 * 60 * 1000;
const EPISODES_TTL_MS = 6 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 8000;
const TOKEN_QUALITY = { fullhd: '1080p', hd3: '720p', hd2: '720p' };

let indexState = null; // { at, entries: [] }
let indexInflight = null;
const episodesCache = new Map(); // kind/slug -> { at, map }
let breakerUntil = 0;

function normalize(s) { return normalizeNumerals(normalizeRaw(s)); }
function normalizeRaw(s) {
  return String(s || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function slugify(title) {
  return normalizeRaw(title).replace(/ /g, '-'); // slug do catálogo: sem numeral
}

function cleanTitle(titulo) {
  return String(titulo || '').replace(/\s*\(dublado\)\s*$/i, '').trim();
}

const ROMAN = { ii: 2, iii: 3, iv: 4, v: 5, vi: 6 };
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
  m = /^(.+?)\s+([2-9])$/.exec(s);
  if (m) return { season: Number(m[2]), base: m[1].trim() };
  m = /^(.+?)\s+(II|III|IV|V|VI)$/.exec(s);
  if (m) return { season: ROMAN[m[2].toLowerCase()], base: m[1].trim() };
  return null;
}

async function loadIndex() {
  if (indexState && Date.now() - indexState.at < INDEX_TTL_MS) return indexState;
  if (indexInflight) return indexInflight;
  indexInflight = (async () => {
    try {
      const entries = [];
      for (const kind of ['dublados', 'legendados']) {
        await fetchJsonIndex(API + '/animes-' + kind, {
          rowDepth: 1,
          wireCap: 4 * 1024 * 1024,
          decodedCap: 8 * 1024 * 1024,
          timeoutMs: 20000,
          onRow(row) {
            const title = cleanTitle(row.titulo);
            if (!title) return;
            const marker = seasonMarker(title);
            entries.push({
              title,
              norm: normalize(title),
              baseNorm: marker ? normalize(marker.base) : null,
              markerSeason: marker ? marker.season : null,
              year: Number(row.ano) || null,
              count: Number(row.episodios) || 0,
              kind,
              slug: slugify(title),
              movie: /\b(movie|filme)\b/i.test(title),
            });
          },
        });
      }
      if (!entries.length) throw new Error('Super Animes índice vazio');
      indexState = { at: Date.now(), entries };
      console.log('[SuperAnimes] índice carregado: ' + entries.length + ' títulos');
      return indexState;
    } catch (err) {
      if (err && err.status === 403) {
        breakerUntil = Date.now() + 2 * 60 * 60 * 1000;
        console.error('[SuperAnimes] 403 geo: cooldown 2 h');
      }
      if (indexState) {
        indexState.at = Date.now() - INDEX_TTL_MS + INDEX_RETRY_MS;
        console.error('[SuperAnimes] revalidação falhou, índice stale: ' + err.message);
        return indexState;
      }
      throw err;
    } finally {
      indexInflight = null;
    }
  })();
  return indexInflight;
}

function titleVariants(info) {
  const out = new Set();
  for (const t of [info && info.originalTitle, info && info.title]) {
    const s = String(t || '').trim();
    if (!s) continue;
    out.add(normalize(s));
    if (s.includes(':')) {
      out.add(normalize(s.split(':')[0]));
      out.add(normalize(s.split(':').slice(1).join(':')));
    }
  }
  out.delete('');
  return [...out];
}

// Candidatos de um kind p/ (temporada, episódio, info), ordenados.
// Frase completa: exato, base do marcador, ou prefixo-frase de arco
// (variante + espaço) — derivado com palavra extra antes nunca casa.
function candidates(entries, kind, season, episode, info) {
  const variants = titleVariants(info);
  if (!variants.length) return [];
  const year = info && info.year ? Number(info.year) : null;
  const pool = [];
  for (const e of entries) {
    if (e.kind !== kind || e.movie) continue;
    if (e.count && episode > e.count) continue;
    let match = null; // 'exact' | 'marker' | 'arc'
    for (const v of variants) {
      if (e.norm === v) { match = 'exact'; break; }
      if (e.baseNorm && e.baseNorm === v) { match = 'marker'; break; }
      if (e.norm.startsWith(v + ' ')) match = match || 'arc';
    }
    if (!match) continue;
    if (season === 1) {
      // Temporada 1 = entrada exata sem marcador de outra
      // temporada, ano ±1 quando conhecido (remake homônimo).
      if (match !== 'exact') continue;
      if (e.markerSeason && e.markerSeason !== 1) continue;
      if (year && e.year && Math.abs(e.year - year) > 1) continue;
    } else {
      if (match === 'exact' && !e.markerSeason) continue; // é a T1/absoluta
      if (e.markerSeason && e.markerSeason !== season) {
        // Marcador de outra temporada entra só como arco ordenado
        // por ano (ex.: Hashira T4 sem marcador, pool com 2:/3:).
        match = 'arc';
      }
      if (year && e.year && e.year < year - 1) continue;
      // Especial/OVA curto com prefixo do título não é arco de
      // temporada (One Piece Fan Letter etc.).
      if (match === 'arc' && e.count > 0 && e.count < 6) continue;
    }
    pool.push({ entry: e, match });
  }
  if (season === 1) {
    pool.sort((a, b) =>
      ((year && a.entry.year ? Math.abs(a.entry.year - year) : 1) -
       (year && b.entry.year ? Math.abs(b.entry.year - year) : 1)) ||
      (b.entry.count - a.entry.count));
    return pool.map((p) => p.entry);
  }
  const marked = pool.filter((p) => p.entry.markerSeason === season);
  if (marked.length) {
    marked.sort((a, b) => (a.entry.year || 9999) - (b.entry.year || 9999));
    return marked.map((p) => p.entry);
  }
  // Arco sem marcador da temporada: entradas por ano, temporada N
  // ≈ N-ésima entrada (a exata T1 não está no pool). Primário é o
  // índice season-2; reservas na ordem p/ episódio ausente.
  const arcs = pool.slice().sort((a, b) =>
    ((a.entry.year || 9999) - (b.entry.year || 9999)) ||
    a.entry.title.localeCompare(b.entry.title));
  if (!arcs.length) return [];
  const idx = Math.min(season - 2, arcs.length - 1);
  const primary = arcs[idx];
  return [primary, ...arcs.filter((p) => p !== primary)].map((p) => p.entry);
}

async function episodeMap(kind, slug) {
  const key = kind + '/' + slug;
  const hit = episodesCache.get(key);
  if (hit && Date.now() - hit.at < EPISODES_TTL_MS) return hit.map;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(API + '/animes-' + kind + '/' + slug + '/episodios', {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      signal: controller.signal,
    });
    if (res.status === 403) {
      breakerUntil = Date.now() + 2 * 60 * 60 * 1000;
      console.error('[SuperAnimes] 403 geo em episódios: cooldown 2 h');
      return null;
    }
    if (!res.ok) throw new Error('Super Animes HTTP ' + res.status + ' em episódios');
    const data = await res.json();
    const map = new Map();
    (Array.isArray(data) ? data : []).forEach((ep, i) => {
      if (!ep || typeof ep.link_video !== 'string') return;
      const m = /(\d+)\s*$/.exec(String(ep.episodio || ''));
      const num = m ? Number(m[1]) : i + 1;
      if (!map.has(num)) map.set(num, ep.link_video);
    });
    episodesCache.set(key, { at: Date.now(), map });
    while (episodesCache.size > 100) {
      episodesCache.delete(episodesCache.keys().next().value);
    }
    return map;
  } finally {
    clearTimeout(timer);
  }
}

async function validateMedia(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, Range: 'bytes=0-0' },
      signal: controller.signal,
    });
    try { if (res.body) await res.body.cancel(); } catch (_) { /* ok */ }
    if (res.status !== 206) return false;
    const ct = res.headers.get('content-type') || '';
    return /^video\//i.test(ct) || /octet-stream/i.test(ct);
  } catch (_) {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

function qualityFromUrl(url) {
  const m = /\/([^/]+)\/[^/]+\.mp4(?:\?|$)/i.exec(String(url || ''));
  return (m && TOKEN_QUALITY[m[1].toLowerCase()]) || '';
}

async function resolveKind(entries, kind, season, episode, info) {
  const cands = candidates(entries, kind, season, episode, info).slice(0, 3);
  for (const entry of cands) {
    const map = await episodeMap(kind, entry.slug);
    if (!map) return null; // breaker
    const url = map.get(episode);
    if (!url || !url.startsWith('https://')) continue;
    if (!(await validateMedia(url))) continue;
    return {
      name: 'SuperAnimes',
      title: kind === 'dublados' ? 'Dublado' : 'Legendado',
      url,
      quality: qualityFromUrl(url),
      headers: {},
    };
  }
  return null;
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  if (mediaType !== 'tv' || !season || !episode) return [];
  if (!info || (!info.title && !info.originalTitle)) return [];
  const lang = info.originalLanguage || null;
  if (lang && lang !== 'ja') return [];
  if (Date.now() < breakerUntil) return [];

  const index = await loadIndex();
  if (Date.now() < breakerUntil) return [];
  const settled = await Promise.allSettled([
    resolveKind(index.entries, 'dublados', season, episode, info),
    resolveKind(index.entries, 'legendados', season, episode, info),
  ]);
  const out = [];
  let firstError = null;
  for (const r of settled) {
    if (r.status === 'fulfilled' && r.value) out.push(r.value);
    else if (r.status === 'rejected' && !firstError) firstError = r.reason;
  }
  if (!out.length && firstError) throw firstError;
  if (out.length) {
    console.log('[SuperAnimes] S' + season + 'E' + episode + ' tmdb=' +
      tmdbId + ' ' + out.length + ' stream(s)');
  }
  return out;
}

module.exports = { getStreams };
module.exports._test = {
  normalize, slugify, cleanTitle, seasonMarker, candidates, qualityFromUrl,
};
