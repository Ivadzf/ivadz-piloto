// providers/animefire.js — AnimeFire (v0.9.109, go Davi
// 2026-12-22, codinome Opala).
//
// API publica api.animefire.one, guest sem conta/captcha/
// chave: busca (titulos BR/JP/US) -> /anime/<id> (episodios
// season/number) -> /episode/<id> (streams[] audio
// dublado/legendado, HLS direto akumast.net sem Referer,
// segmentos disfarcados .jpg — padrao Cornalina). Play no
// celular do Davi confirmado 2026-12-22.
//
// GEO BR: API e CDN devolvem 403 p/ IP US/datacenter (VM);
// a VPS BR resolve e a URL e identica entre resolves (nao e
// token por pedido nem amarrada ao IP resolvedor). Usuario
// fora do BR recebe 403 no play — limitacao da fonte.
// Breaker progressivo obrigatorio: 403/429 -> 30 min ->
// 60 min -> 2 h devolvendo [] (se a reputacao do IP da VPS
// piorar, fecha como o SeeYou em vez de martelar).
//
// Cartao honesto: Dublado/Legendado pelo campo audio da API
// (PT provado nos controles + play Davi; legenda queimada,
// sem faixa separada); legendado is_mtl (traducao automatica)
// nao entra como Legendado comum — pulado. Qualidade =
// maior RESOLUTION do master (declarado mente: Frieren leg
// declara 480p, master tem 360p); sem master legivel, sem
// rotulo. Sem proxyHeaders (Referer indiferente, fora do
// bug do Nuvio). Zero proxy nosso, sem credencial.
//
// Casamento: titulo exato normalizado contra BR/JP/US
// (numerais normalizados), ano de estreia desempata;
// filme/spin-off fora (so serie). Episodio exato
// season/number; entrada unica com numeracao absoluta
// (Jujutsu 59 eps "season 1", Frieren 38) mapeia S>1 pela
// contagem de episodios por temporada do TMDB quando a
// chave existe no ambiente — sem ela, fail-closed (sem
// episodio errado). Pedido absoluto (S1E<absoluto> de serie
// longa) casa pelo first_episode_number das temporadas.

const { normalizeNumerals } = require('../lib/numerals');
const { qualityFromMaster } = require('../lib/mp4probe');

const API = 'https://api.animefire.one';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const TIMEOUT_MS = 8000;
const SEARCH_TTL_MS = 60 * 60 * 1000;
const ANIME_TTL_MS = 6 * 60 * 60 * 1000;
const TMDB_SEASONS_TTL_MS = 24 * 60 * 60 * 1000;
const BREAKER_STEPS_MS = [30, 60, 120].map((m) => m * 60 * 1000);

let breakerUntil = 0;
let breakerStrikes = 0;
const inflight = new Map();
const searchCache = new Map(); // query norm -> {at, data}
const animeCache = new Map(); // id -> {at, data}
const tmdbSeasonsCache = new Map(); // tmdbId -> {at, counts}

function norm(s) {
  return normalizeNumerals(String(s || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim());
}

function tripBreaker(status) {
  const step = BREAKER_STEPS_MS[Math.min(breakerStrikes, BREAKER_STEPS_MS.length - 1)];
  breakerStrikes += 1;
  breakerUntil = Date.now() + step;
  console.log(`[AnimeFire] HTTP ${status}, breaker ${step / 60000} min`);
}

async function fetchJson(url) {
  if (Date.now() < breakerUntil) return null;
  let res;
  try {
    res = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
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
  try { return await res.json(); } catch (_) { return null; }
}

function cacheGet(map, key, ttl) {
  const hit = map.get(key);
  return hit && Date.now() - hit.at < ttl ? hit.data : undefined;
}
function cacheSet(map, key, data, cap) {
  map.set(key, { at: Date.now(), data });
  while (map.size > cap) map.delete(map.keys().next().value);
}

async function search(query) {
  const key = norm(query);
  const hit = cacheGet(searchCache, key, SEARCH_TTL_MS);
  if (hit !== undefined) return hit;
  const json = await fetchJson(`${API}/animes/pesquisar?q=${encodeURIComponent(query)}&page=1`);
  const data = json && Array.isArray(json.data) ? json.data : null;
  if (data) cacheSet(searchCache, key, data, 200);
  return data || [];
}

async function animeDetail(id) {
  const hit = cacheGet(animeCache, id, ANIME_TTL_MS);
  if (hit !== undefined) return hit;
  const json = await fetchJson(`${API}/anime/${encodeURIComponent(id)}`);
  const data = json && json.data ? json.data : null;
  if (data) cacheSet(animeCache, id, data, 100);
  return data;
}

// Contagem de episodios por temporada no TMDB (so p/ mapear
// numeracao absoluta de entrada unica). Chave so do ambiente.
async function tmdbSeasonCounts(tmdbId) {
  const hit = cacheGet(tmdbSeasonsCache, String(tmdbId), TMDB_SEASONS_TTL_MS);
  if (hit !== undefined) return hit;
  const key = globalThis.TMDB_API_KEY;
  if (!tmdbId || typeof key !== 'string' || !key.trim()) return null;
  try {
    const res = await fetch(
      `https://api.themoviedb.org/3/tv/${encodeURIComponent(tmdbId)}?api_key=${encodeURIComponent(key.trim())}`,
      { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) return null;
    const json = await res.json();
    const counts = {};
    for (const s of json.seasons || []) {
      if (s && s.season_number > 0) counts[s.season_number] = Number(s.episode_count) || 0;
    }
    if (!Object.keys(counts).length) return null;
    cacheSet(tmdbSeasonsCache, String(tmdbId), counts, 200);
    return counts;
  } catch (_) {
    return null;
  }
}

function titleVariants(info) {
  const out = new Set();
  for (const t of [info && info.originalTitle, info && info.title]) {
    const s = String(t || '').trim();
    if (!s) continue;
    out.add(norm(s));
    if (s.includes(':')) {
      out.add(norm(s.split(':')[0]));
      out.add(norm(s.split(':').slice(1).join(':')));
    }
  }
  out.delete('');
  return [...out];
}

function seasonMarker(name) {
  const t = norm(name);
  const m = t.match(/\b(?:season|temporada)\s+(\d{1,2})\b/) ||
    t.match(/\b(\d{1,2})(?:st|nd|rd|th)\s+season\b/) ||
    t.match(/\bpart\s+(\d{1,2})\b/);
  return m ? Number(m[1]) : null;
}

// Pontua candidatos da busca: exato contra qualquer titulo
// (BR/JP/US) vale mais; prefixo-frase so com marcador da
// temporada pedida (entrada de arco). Filme fora.
function rankCandidates(results, info, season) {
  const variants = titleVariants(info);
  if (!variants.length) return [];
  const year = info && info.year ? Number(info.year) : null;
  const scored = [];
  for (const r of results || []) {
    if (!r || !r.id || !r.titles) continue;
    const titles = Object.values(r.titles).filter(Boolean).map(norm);
    if (!titles.length) continue;
    const wantedMovie = variants.some((v) => /\b(movie|filme)\b/.test(v));
    if (!wantedMovie && titles.some((t) => /\b(o filme|the movie|movie)\b/.test(t))) continue;
    let score = 0;
    for (const t of titles) {
      for (const v of variants) {
        if (t === v) score = Math.max(score, 100);
        else if (t.startsWith(v + ' ') && seasonMarker(t) === season) {
          score = Math.max(score, 80);
        }
      }
    }
    if (!score) continue;
    const pubYear = r.published_at ? Number(String(r.published_at).slice(0, 4)) : null;
    if (year && pubYear) {
      const diff = Math.abs(pubYear - year);
      if (score === 100 && diff > 1 && season === 1) continue; // remake homonimo
      score -= Math.min(diff, 10);
    }
    scored.push({ id: r.id, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 3).map((s) => s.id);
}

// Episodio pedido dentro do detalhe: exato season/number;
// absoluto (S1E<abs>) pelo offset das temporadas; entrada
// unica absoluta + S>1 pela contagem TMDB (fail-closed).
async function pickEpisode(detail, tmdbId, season, episode) {
  const eps = Array.isArray(detail && detail.episodes) ? detail.episodes : [];
  if (!eps.length) return null;
  const exact = eps.find((e) => Number(e.season) === season && Number(e.number) === episode);
  if (exact) return exact;
  const seasons = Array.isArray(detail.seasons) ? detail.seasons : [];
  if (season === 1 && seasons.length > 1) {
    // Pedido em numeracao absoluta de serie longa.
    for (const s of seasons) {
      const start = Number(s.first_episode_number) || 0;
      if (!start || episode < start) continue;
      const hit = eps.find((e) => Number(e.season) === Number(s.number) &&
        start + Number(e.number) - 1 === episode);
      if (hit) return hit;
    }
    return null;
  }
  const onlySeason = new Set(eps.map((e) => Number(e.season)));
  if (season > 1 && onlySeason.size === 1) {
    const counts = await tmdbSeasonCounts(tmdbId);
    if (!counts) return null;
    let offset = 0;
    for (let s = 1; s < season; s += 1) {
      if (!counts[s]) return null;
      offset += counts[s];
    }
    const absolute = offset + episode;
    return eps.find((e) => Number(e.number) === absolute) || null;
  }
  return null;
}

async function masterQuality(url) {
  if (Date.now() < breakerUntil) return '';
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(7000),
    });
    if (res.status === 403 || res.status === 429) {
      tripBreaker(res.status);
      return '';
    }
    if (!res.ok) return '';
    const text = await res.text();
    if (!text.trimStart().startsWith('#EXTM3U')) return '';
    return qualityFromMaster(text);
  } catch (_) {
    return '';
  }
}

async function getStreamsInner(tmdbId, mediaType, season, episode, info) {
  if (mediaType !== 'tv' || !season || !episode) return [];
  if (!info || (!info.title && !info.originalTitle)) return [];
  const lang = info.originalLanguage || null;
  if (lang && lang !== 'ja') return [];
  if (Date.now() < breakerUntil) return [];

  const queries = [info.originalTitle, info.title].filter(Boolean);
  let candidateIds = [];
  for (const q of queries) {
    candidateIds = rankCandidates(await search(q), info, season);
    if (candidateIds.length) break;
    if (Date.now() < breakerUntil) return [];
  }

  for (const id of candidateIds) {
    const detail = await animeDetail(id);
    if (!detail || (detail.format && detail.format !== 'tv')) continue;
    const ep = await pickEpisode(detail, tmdbId, season, episode);
    if (!ep || !ep.id) continue;
    const epJson = await fetchJson(`${API}/episode/${encodeURIComponent(ep.id)}`);
    const streams = epJson && epJson.data && Array.isArray(epJson.data.streams)
      ? epJson.data.streams : [];
    const usable = streams.filter((s) => s && s.url && !s.is_offline &&
      (s.audio === 'dublado' || (s.audio === 'legendado' && !s.is_mtl)));
    if (!usable.length) continue;
    const out = await Promise.all(usable.map(async (s) => ({
      name: 'AnimeFire',
      title: s.audio === 'dublado' ? 'Dublado' : 'Legendado',
      url: s.url,
      quality: await masterQuality(s.url),
      headers: {},
    })));
    if (out.length) {
      console.log('[AnimeFire] S' + season + 'E' + episode + ' tmdb=' + tmdbId +
        ' ' + out.map((s) => s.title + ' ' + (s.quality || '?')).join(', '));
      return out;
    }
  }
  return [];
}

async function getStreams(tmdbId, mediaType, season, episode, info = {}) {
  const key = `${tmdbId}:${season || 0}:${episode || 0}`;
  if (inflight.has(key)) return inflight.get(key);
  const job = getStreamsInner(tmdbId, mediaType, season, episode, info).catch(() => []);
  inflight.set(key, job);
  try { return await job; } finally { inflight.delete(key); }
}

module.exports = { getStreams };
module.exports._test = { norm, rankCandidates, pickEpisode, seasonMarker };
