// lib/meta.js — resolve título/ano/runtime/TMDB id a partir do IMDb id.
//
// Ordem (sem nenhuma chave embutida — regra dura do repo):
//   1. Cinemeta (sem chave): GET https://v3-cinemeta.strem.io/meta/<movie|series>/<tt-id>.json
//      -> meta.name (em inglês, na maioria dos casos), meta.year, meta.runtime
//         ("129 min"), meta.moviedb_id (o TMDB id numérico que os providers usam).
//   2. Se a variável de ambiente TMDB_API_KEY existir, o TMDB é consultado
//      pelo moviedb_id para trazer o título em PT-BR, o título original, o
//      runtime exato e o idioma original — melhoria opcional, nunca obrigatória.
//      Sem a variável, o addon funciona só com o Cinemeta.
//
// Limitação conhecida (Cinemeta-only): o título vem em inglês. Providers que
// buscam por título PT-BR no site (PrimeFlix) podem não achar títulos cujo
// nome PT-BR difere do original — ex.: "Cidade de Deus" (Cinemeta: "City of
// God"). Com TMDB_API_KEY, esse caso passa a funcionar. O MovieBox não sofre
// com isso: ele busca pelo título em inglês, como o app oficial.

const CINEMETA_BASE = 'https://v3-cinemeta.strem.io/meta';
const TMDB_API_URL = 'https://api.themoviedb.org/3';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

async function fetchJson(url, headers) {
  // v0.9.27: timeout de 8 s — sem ele, um Cinemeta/TMDB pendurado
  // segurava a lista (e a vaga do semáforo) por tempo indefinido.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(url, { headers: headers || { 'User-Agent': UA }, signal: controller.signal });
    if (!res.ok) throw new Error('HTTP ' + res.status + ' em ' + url);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function parseRuntimeMin(s) {
  const m = String(s || '').match(/(\d+)\s*min/i);
  return m ? parseInt(m[1], 10) : 0;
}

function parseYear(y) {
  const m = String(y || '').match(/(\d{4})/);
  return m ? parseInt(m[1], 10) : null;
}

async function fromCinemeta(imdbId, type) {
  const kind = type === 'series' ? 'series' : 'movie';
  const data = await fetchJson(CINEMETA_BASE + '/' + kind + '/' + imdbId + '.json');
  const meta = (data && data.meta) || null;
  if (!meta || !meta.name) throw new Error('Cinemeta sem meta para ' + imdbId);
  return {
    tmdbId: meta.moviedb_id != null ? String(meta.moviedb_id) : null,
    title: String(meta.name).trim(),
    originalTitle: String(meta.name).trim(),
    year: parseYear(meta.year),
    runtimeMin: parseRuntimeMin(meta.runtime),
    originalLanguage: null,
    source: 'cinemeta',
  };
}

async function fromTmdb(tmdbId, mediaType) {
  const key = process.env.TMDB_API_KEY;
  const kind = mediaType === 'tv' ? 'tv' : 'movie';
  const url =
    TMDB_API_URL + '/' + kind + '/' + tmdbId +
    '?api_key=' + encodeURIComponent(key) + '&language=pt-BR';
  const data = await fetchJson(url, { Accept: 'application/json' });
  if (!data) throw new Error('TMDB não retornou dados para ' + kind + ' ' + tmdbId);
  const title = mediaType === 'tv' ? data.name : data.title;
  const originalTitle = mediaType === 'tv' ? data.original_name : data.original_title;
  const date = mediaType === 'tv' ? data.first_air_date : data.release_date;
  if (!title) throw new Error('TMDB não retornou título para ' + kind + ' ' + tmdbId);
  let runtimeMin = 0;
  if (kind === 'movie') {
    runtimeMin = data.runtime || 0;
  } else if (Array.isArray(data.episode_run_time) && data.episode_run_time.length > 0) {
    runtimeMin = data.episode_run_time[0] || 0;
  } else if (data.last_episode_to_air && data.last_episode_to_air.runtime) {
    runtimeMin = data.last_episode_to_air.runtime;
  }
  return {
    tmdbId: String(tmdbId),
    title: String(title).trim(),
    originalTitle: originalTitle ? String(originalTitle).trim() : '',
    year: date ? parseInt(String(date).slice(0, 4), 10) || null : null,
    runtimeMin: runtimeMin,
    originalLanguage: data.original_language || null,
    source: 'tmdb',
  };
}

// Resolve tudo que os providers precisam a partir do IMDb id.
// Devolve {tmdbId, title, originalTitle, year, runtimeMin, originalLanguage, source}.
async function resolveInfo(imdbId, type) {
  const mediaType = type === 'series' ? 'tv' : 'movie';
  const base = await fromCinemeta(imdbId, type);
  if (!base.tmdbId) throw new Error('Cinemeta não retornou moviedb_id para ' + imdbId);
  if (process.env.TMDB_API_KEY) {
    try {
      return await fromTmdb(base.tmdbId, mediaType);
    } catch (err) {
      console.error('[meta] TMDB falhou, usando Cinemeta:', err && err.message ? err.message : err);
    }
  }
  return base;
}

module.exports = { resolveInfo };
