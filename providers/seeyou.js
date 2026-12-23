// providers/seeyou.js — provider SeeYou VOD (v0.9.74, 2026-12-19)
//
// Fonte: seeyou.tube, catálogo PT (Filmes/Séries/Animes/Doramas/
// Novelas) com tmdb_id+tmdb_type, sem conta. Probe geo na VPS
// EletricHost (IP BR) em PROBE-GEO-VPS-2026-12-19.md: catálogo
// 38.189 títulos, amostra 25/25, mídia Range 206 sem Referer,
// cross-IP provado. TV ao vivo FORA (apps_only nos 523 canais).
//
// Cadeia:
//   1. Índice singleton lazy de seeyou.tube/catalogo.json
//      (44,8 MB cru / 10,6 MB gzip) em streaming (lib/jsonindex.js),
//      guardando só tmdb_type:tmdb_id -> {id, category, hasDub,
//      hasLeg}. TTL 12 h, stale em falha (revalida em 15 min).
//      has_dub=false && has_leg=false pula (601 sem mídia).
//   2. Resolve POST api.seeyou.tube/v2/services/content-media
//      {id,tz,locale} com Origin/Referer do site, sem credencial.
//      Cache por content id 45 min (série grande = 844 KB de
//      player_ids; URL assinada R2 expira em 5 h, play token sem
//      expiry provado — 45 min é conservador). Concorrência
//      limitada a 3 resolves simultâneos (1,4–3,4 s cada).
//   3. Série: mapa episódio->uuid via POST /v2/data (episodes,
//      select id,season,number), cache 6 h por content id.
//   4. Servidores: rsvod/nixvod = dublado, *:leg = legendado
//      (áudio eng provado no leg do BB; dub por provado). Cada
//      candidato é validado com Range 0-0 e descartado se não
//      for 206 de vídeo (leg do DS devolveu 200 texto de erro).
//
// Qualidade: sem campo na fonte; medido 720p dominante, 1080p
// pontual, scope 1280x534 -> cartão SEM qualidade (regra sem
// prova). Áudio pelo servidor + has_dub/has_leg; conteúdo PT com
// servidor dub = Original.
//
// Gate de categoria x idioma do meta: Animes só ja (ou idioma
// desconhecido), Doramas ko/zh/ja/th, Novelas pt/es; Filmes/
// Séries sem gate. Só resolve com hit no índice (tmdb+tipo).
//
// Breaker: mesmo dono do Supercine; gate por reputação de IP já
// fechou na Render após a 1ª rodada. region/locked/403 ->
// cooldown fixo de 30 min devolvendo [] (v0.9.110: capado —
// janela positiva de ~1 h em 22/12/2026, breaker progressivo
// até 2 h pulava a janela). Mídia direta, zero proxy.

const { fetchJsonIndex } = require('../lib/jsonindex');

const SITE = 'https://seeyou.tube';
const API = 'https://api.seeyou.tube';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const INDEX_TTL_MS = 12 * 60 * 60 * 1000;
const INDEX_RETRY_MS = 15 * 60 * 1000;
const RESOLVE_TTL_MS = 45 * 60 * 1000;
const EPISODES_TTL_MS = 6 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 8000;
const MAX_RESOLVE_CONCURRENT = 3;

let indexState = null; // { at, etag, byTmdb: Map }
let indexInflight = null;
const resolveCache = new Map(); // contentId -> { at, data }
const episodesCache = new Map(); // contentId -> { at, map: Map<'S-E', uuid> }
const breaker = { until: 0, strikes: 0 };

function tripBreaker(reason) {
  breaker.strikes++;
  const wait = 30 * 60 * 1000;
  breaker.until = Date.now() + wait;
  console.error('[SeeYou] breaker ' + reason + ': cooldown ' +
    Math.round(wait / 60000) + ' min (strike ' + breaker.strikes + ')');
}

async function loadIndex() {
  if (indexState && Date.now() - indexState.at < INDEX_TTL_MS) return indexState;
  if (indexInflight) return indexInflight;
  indexInflight = (async () => {
    try {
      const byTmdb = new Map();
      const r = await fetchJsonIndex(SITE + '/catalogo.json', {
        rowDepth: 2,
        etag: indexState && indexState.etag,
        wireCap: 16 * 1024 * 1024,
        decodedCap: 64 * 1024 * 1024,
        timeoutMs: 30000,
        onRow(row) {
          const tmdbId = Number(row.tmdb_id);
          const type = row.tmdb_type === 'tv' ? 'tv'
            : row.tmdb_type === 'movie' ? 'movie' : null;
          if (!tmdbId || !type || !row.id) return;
          if (row.status && row.status !== 'published') return;
          if (row.is_premium) return;
          const hasDub = row.has_dub === true;
          const hasLeg = row.has_leg === true;
          if (!hasDub && !hasLeg) return;
          const key = type + ':' + tmdbId;
          // Colisão tmdb filme x série é real (1396): a chave leva
          // o tipo. Duplicata no mesmo tipo: a com mais áudio vence.
          const prev = byTmdb.get(key);
          const score = (hasDub ? 1 : 0) + (hasLeg ? 1 : 0);
          if (!prev || score > prev.score) {
            byTmdb.set(key, {
              id: String(row.id),
              category: String(row.category || ''),
              hasDub, hasLeg, score,
            });
          }
        },
      });
      if (r.notModified && indexState) {
        indexState.at = Date.now();
        return indexState;
      }
      if (!byTmdb.size) throw new Error('SeeYou índice vazio');
      indexState = { at: Date.now(), etag: r.etag, byTmdb };
      console.log('[SeeYou] índice carregado: ' + byTmdb.size + ' títulos');
      return indexState;
    } catch (err) {
      if (err && err.status === 403) tripBreaker('índice 403');
      if (indexState) {
        indexState.at = Date.now() - INDEX_TTL_MS + INDEX_RETRY_MS;
        console.error('[SeeYou] revalidação falhou, índice stale: ' + err.message);
        return indexState;
      }
      throw err;
    } finally {
      indexInflight = null;
    }
  })();
  return indexInflight;
}

// Semáforo simples de resolves (content-media leva 1,4–3,4 s e a
// resposta de série grande é pesada; rajada de listas não pode
// empilhar dezenas de resolves no host deles nem na memória).
let resolveRunning = 0;
const resolveQueue = [];
function withResolveSlot(fn) {
  return new Promise((resolve, reject) => {
    const run = () => {
      resolveRunning++;
      Promise.resolve().then(fn).then(resolve, reject).finally(() => {
        resolveRunning--;
        const next = resolveQueue.shift();
        if (next) next();
      });
    };
    if (resolveRunning < MAX_RESOLVE_CONCURRENT) run();
    else resolveQueue.push(run);
  });
}

async function postJson(path, body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(API + path, {
      method: 'POST',
      headers: {
        'User-Agent': UA,
        Origin: SITE,
        Referer: SITE + '/',
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch (_) { /* não-JSON */ }
    if (res.status === 403) {
      tripBreaker('HTTP 403 em ' + path);
      return null;
    }
    if (!res.ok) throw new Error('SeeYou HTTP ' + res.status + ' em ' + path);
    if (!json || typeof json !== 'object') {
      throw new Error('SeeYou JSON inválido em ' + path);
    }
    return json;
  } finally {
    clearTimeout(timer);
  }
}

// content-media enxuto: filme {playerIds, videoUrl}, série
// {episodes: Map<uuid, playerIds>}. Payload cru descartado.
async function resolveContent(contentId) {
  const hit = resolveCache.get(contentId);
  if (hit && Date.now() - hit.at < RESOLVE_TTL_MS) return hit.data;
  const data = await withResolveSlot(() => postJson(
    '/v2/services/content-media',
    { id: contentId, tz: 'America/Sao_Paulo', locale: 'pt-BR' }));
  if (!data) return null; // breaker disparado
  if (data.locked || data.region) {
    tripBreaker(data.locked ? 'locked' : 'region=' + data.region);
    return null;
  }
  breaker.strikes = 0;
  const episodes = new Map();
  if (data.episodes && typeof data.episodes === 'object') {
    for (const [uuid, ep] of Object.entries(data.episodes)) {
      if (ep && ep.player_ids && typeof ep.player_ids === 'object') {
        episodes.set(uuid, ep.player_ids);
      }
    }
  }
  const slim = {
    playerIds: (data.player_ids && typeof data.player_ids === 'object')
      ? data.player_ids : {},
    videoUrl: typeof data.video_url === 'string' ? data.video_url : null,
    episodes,
  };
  resolveCache.set(contentId, { at: Date.now(), data: slim });
  while (resolveCache.size > 50) {
    resolveCache.delete(resolveCache.keys().next().value);
  }
  return slim;
}

async function episodeMap(contentId) {
  const hit = episodesCache.get(contentId);
  if (hit && Date.now() - hit.at < EPISODES_TTL_MS) return hit.map;
  const data = await postJson('/v2/data', {
    kind: 'table',
    name: 'episodes',
    method: 'GET',
    params: [
      ['select', 'id,season,number'],
      ['content_id', 'eq.' + contentId],
      ['order', 'season.asc,number.asc'],
    ],
    prefer: '',
  });
  if (!data) return null;
  const map = new Map();
  for (const ep of Array.isArray(data.data) ? data.data : []) {
    if (ep && ep.id && ep.season != null && ep.number != null) {
      map.set(Number(ep.season) + '-' + Number(ep.number), String(ep.id));
    }
  }
  episodesCache.set(contentId, { at: Date.now(), map });
  while (episodesCache.size > 200) {
    episodesCache.delete(episodesCache.keys().next().value);
  }
  return map;
}

// Valida candidato: Range 0-0 precisa 206 de vídeo. O leg de
// episódio quebrado devolve 200 texto "ERRO: Vídeo não
// encontrado" — sem esta validação o cartão nasce morto.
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

function categoryGate(category, mediaType, lang) {
  const cat = String(category || '').toLowerCase();
  if (mediaType === 'movie') {
    if (!/filme|anime/.test(cat)) return false;
  } else if (!/s[ée]rie|anime|dorama|novela/.test(cat)) {
    return false;
  }
  if (!lang) return true; // idioma desconhecido: índice manda
  if (/anime/.test(cat)) return lang === 'ja';
  if (/dorama/.test(cat)) return ['ko', 'zh', 'ja', 'th'].includes(lang);
  if (/novela/.test(cat)) return lang === 'pt' || lang === 'es';
  return true;
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  if (!/^\d+$/.test(String(tmdbId || ''))) return [];
  const isTv = mediaType === 'tv';
  if (isTv && (!season || !episode)) return [];
  if (Date.now() < breaker.until) return [];
  const lang = (info && info.originalLanguage) || null;

  const index = await loadIndex();
  const entry = index.byTmdb.get((isTv ? 'tv' : 'movie') + ':' + Number(tmdbId));
  if (!entry) return [];
  if (!categoryGate(entry.category, mediaType, lang)) return [];
  if (Date.now() < breaker.until) return [];

  const resolved = await resolveContent(entry.id);
  if (!resolved) return [];

  let playerIds = resolved.playerIds;
  if (isTv) {
    const map = await episodeMap(entry.id);
    if (!map) return [];
    const uuid = map.get(Number(season) + '-' + Number(episode));
    if (!uuid) return [];
    playerIds = resolved.episodes.get(uuid) || {};
  }

  const candidates = [];
  for (const [server, url] of Object.entries(playerIds || {})) {
    if (typeof url !== 'string' || !url.startsWith('https://')) continue;
    const leg = /:leg$/i.test(server);
    const base = server.replace(/:leg$/i, '').toLowerCase();
    if (base !== 'rsvod' && base !== 'nixvod') continue;
    if (leg && !entry.hasLeg) continue;
    if (!leg && !entry.hasDub) continue;
    candidates.push({
      url,
      audio: leg ? 'Legendado' : (lang === 'pt' ? 'Original' : 'Dublado'),
    });
  }
  if (!candidates.length && resolved.videoUrl &&
      resolved.videoUrl.startsWith('https://') && !isTv) {
    // video_url sem servidor: áudio só pelo has_dub/has_leg
    // exclusivo; ambíguo não rotula.
    if (entry.hasDub && !entry.hasLeg) {
      candidates.push({
        url: resolved.videoUrl,
        audio: lang === 'pt' ? 'Original' : 'Dublado',
      });
    } else if (entry.hasLeg && !entry.hasDub) {
      candidates.push({ url: resolved.videoUrl, audio: 'Legendado' });
    }
  }
  if (!candidates.length) return [];

  const settled = await Promise.allSettled(
    candidates.map(async (c) => ((await validateMedia(c.url)) ? c : null)));
  const out = [];
  const seen = new Set();
  for (const r of settled) {
    if (r.status !== 'fulfilled' || !r.value) continue;
    if (seen.has(r.value.url)) continue;
    seen.add(r.value.url);
    const url = /\.mp4($|\?)/i.test(r.value.url)
      ? r.value.url : r.value.url + '#video.mp4';
    out.push({ name: 'SeeYou', title: r.value.audio, url, quality: '', headers: {} });
  }
  if (out.length) {
    console.log('[SeeYou] ' + (isTv ? 'S' + season + 'E' + episode : 'filme') +
      ' tmdb=' + tmdbId + ' ' + out.length + ' stream(s) (' +
      entry.category + ')');
  }
  return out;
}

module.exports = { getStreams };
module.exports._test = { categoryGate };
