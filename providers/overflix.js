const { normalizeNumerals } = require('../lib/numerals');
// providers/overflix.js — provider Overflix (v0.9.76, go Davi 2026-12-19)
//
// Fonte: overflix.codes (ex-.cafe), IPS/videobox PT-BR sem conta
// (GUIREPO-REANALISE-2026-12-19.md). Cadeia provada da VPS:
//   GET /index.php?app=videobox&module=video&controller=index
//       &do=buscarContent&q=&type=filmes|series&genre=&year=&page=1
//     -> {html} com fichas /filmes|series/online/<slug>-<id>/
//        ("HD DUB <título> <ano>")
//   GET ficha -> data-video-id + data-tmdb-id (confere o TMDB id:
//        casamento título/ano da busca nunca serve título errado)
//   série: GET ...&controller=view&do=episodesList&id=<videoId>
//          &season=<s>&audio=Dublado|Legendado
//          -> episodes[{number,url:/episodios/online/...-<epId>/}]
//   GET ...&controller=view&do=playerData&id=<videoId|epId>
//     -> {players:[{label:"Byse",url:"https://bysebuho.com/e/"},…],
//         servers_dub:"byse=<code>&mixdrop=…", servers_leg:"…"}
//   SÓ Byse, via lib/byse.js existente (PoW 12, ~35 ms–1,5 s) ->
//   master sprintcdn RESOLUTION=1920x1032 (1080p) no controle;
//   segmento 206 cross-IP só com UA Android (headers da stream).
// MixDrop/DoodStream/Streamtape fora (não percorridos/provados).
//
// Áudio pela etiqueta servers_dub/servers_leg do site (master sem
// tag de áudio no controle); master com faixa PT + outra = dual.
// Qualidade pela RESOLUTION do master, sem ela = sem rótulo.
// Master expira ~15 min (expires_at do playback) — TTL curto.
// 403/challenge = breaker 30 min devolvendo [].

const { resolveByse } = require('../lib/byse');
const { parseMaster, isPtTrack } = require('../lib/hlsmaster');

const BASE = 'https://www.overflix.codes';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const FETCH_TIMEOUT_MS = 10000;
const BREAKER_MS = 30 * 60 * 1000;
const FICHA_TTL_MS = 6 * 60 * 60 * 1000;
let breakerUntil = 0;
const fichaCache = new Map(); // tmdb+tipo -> {at, ficha|null}
const fichaInflight = new Map(); // dedupe busca simultânea
// Semáforo (v0.9.78): a busca ajax da origem degrada sob
// concorrência (3 s -> 13 s medido na estreia); no máximo 3
// resoluções Overflix ao mesmo tempo, fila curta e desiste.
let activeJobs = 0;
const jobQueue = [];
function acquireJob() {
  if (activeJobs < 3) { activeJobs++; return Promise.resolve(true); }
  return new Promise((resolve) => {
    const waiter = { resolve, timer: null };
    waiter.timer = setTimeout(() => {
      const i = jobQueue.indexOf(waiter);
      if (i >= 0) jobQueue.splice(i, 1);
      resolve(false);
    }, 4000);
    jobQueue.push(waiter);
  });
}
function releaseJob() {
  const waiter = jobQueue.shift();
  if (waiter) {
    clearTimeout(waiter.timer);
    waiter.resolve(true); // vaga passa direto, activeJobs igual
  } else {
    activeJobs = Math.max(0, activeJobs - 1);
  }
}

function normalize(s) { return normalizeNumerals(normalizeRaw(s)); }
function normalizeRaw(s) {
  return String(s || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

async function fetchTimeout(url, headers) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, {
      headers: { 'User-Agent': UA, 'Accept-Language': 'pt-BR,pt;q=0.9', ...(headers || {}) },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJson(url, referer) {
  const res = await fetchTimeout(url, {
    'X-Requested-With': 'XMLHttpRequest',
    Accept: 'application/json',
    Referer: referer || BASE + '/buscar',
  });
  if (res.status === 403) {
    breakerUntil = Date.now() + BREAKER_MS;
    console.error('[Overflix] 403: breaker 30 min');
    return null;
  }
  if (!res.ok) throw new Error('Overflix HTTP ' + res.status);
  return res.json();
}

// Resultados da busca: [{url, slug, id, title, year, audioTag}]
function parseSearchHtml(html) {
  const out = [];
  const re = /href=["']([^"']*\/(?:filmes|series)\/online\/([^"']+?)-(\d+)\/)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(String(html || '')))) {
    const label = m[4].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const lm = /^(?:HD|SD|4K)?\s*(DUB|LEG|DUAL)?\s*(.+?)\s+((?:19|20)\d\d)$/i.exec(label);
    out.push({
      url: m[1].startsWith('http') ? m[1] : BASE + m[1],
      slug: m[2],
      id: m[3],
      audioTag: lm ? (lm[1] || '') : '',
      title: lm ? lm[2].trim() : label,
      year: lm ? Number(lm[3]) : null,
    });
  }
  return out;
}

function slugBase(slug) {
  return String(slug || '').replace(/-(dublado|legendado|dual)$/i, '');
}

function matchResult(results, info) {
  const titles = [info && info.title, info && info.originalTitle]
    .map(normalize).filter(Boolean);
  const year = info && info.year ? Number(info.year) : null;
  const exact = results.filter((r) =>
    titles.includes(normalize(r.title)) ||
    titles.includes(normalize(slugBase(r.slug).replace(/-/g, ' '))));
  const pool = exact.length ? exact : [];
  if (!pool.length) return null;
  if (year) {
    const byYear = pool.filter((r) => r.year && Math.abs(r.year - year) <= 1);
    if (byYear.length) return byYear[0];
    // Ano presente e nenhum bate: remake/homônimo — não arrisca.
    if (pool.some((r) => r.year)) return null;
  }
  return pool[0];
}

async function searchFicha(tmdbId, isTv, info) {
  const key = (isTv ? 'tv:' : 'movie:') + tmdbId;
  const hit = fichaCache.get(key);
  if (hit && Date.now() - hit.at < FICHA_TTL_MS) return hit.ficha;
  if (fichaInflight.has(key)) return fichaInflight.get(key);
  const promise = searchFichaUncached(key, tmdbId, isTv, info)
    .finally(() => fichaInflight.delete(key));
  fichaInflight.set(key, promise);
  return promise;
}

async function searchFichaUncached(key, tmdbId, isTv, info) {
  const queries = [...new Set([info && info.title, info && info.originalTitle]
    .map((t) => String(t || '').trim()).filter(Boolean))];
  let ficha = null;
  // Busca sem filtro de ano (o casamento confere o ano): a ajax
  // leva ~3 s da origem, repetir com/sem ano estourava o teto do
  // job sob carga (v0.9.77). Título PT primeiro, original depois.
  for (const q of queries) {
    const url = BASE + '/index.php?app=videobox&module=video&controller=index&do=buscarContent' +
      '&q=' + encodeURIComponent(q) +
      '&type=' + (isTv ? 'series' : 'filmes') +
      '&genre=&year=&page=1';
    const data = await fetchJson(url);
    if (!data) return null; // breaker
    const found = matchResult(parseSearchHtml(data.html || ''), info);
    if (found) { ficha = found; break; }
  }
  if (ficha) {
    // Confere o TMDB id na ficha: busca por título nunca serve
    // título errado (homônimo/remake com ano igual).
    const res = await fetchTimeout(ficha.url, { Referer: BASE + '/' });
    if (res.status === 403) {
      breakerUntil = Date.now() + BREAKER_MS;
      console.error('[Overflix] 403 na ficha: breaker 30 min');
      return null;
    }
    if (!res.ok) throw new Error('Overflix ficha HTTP ' + res.status);
    const html = await res.text();
    const tmdb = /data-tmdb-id=["'](\d+)["']/.exec(html);
    const video = /data-video-id=["'](\d+)["']/.exec(html);
    if (!tmdb || tmdb[1] !== String(tmdbId) || !video) ficha = null;
    else ficha = { ...ficha, videoId: video[1] };
  }
  fichaCache.set(key, { at: Date.now(), ficha });
  while (fichaCache.size > 500) fichaCache.delete(fichaCache.keys().next().value);
  return ficha;
}

function parseServers(raw) {
  const out = {};
  if (!raw) return out;
  const params = new URLSearchParams(String(raw).replace(/&amp;/g, '&'));
  params.forEach((value, key) => {
    const v = String(value || '').trim();
    if (v && v.toLowerCase() !== 'hide') out[key.toLowerCase().trim()] = v;
  });
  return out;
}

async function resolveByseStream(playerData, audioKey, fichaUrl) {
  const servers = parseServers(audioKey === 'dub' ? playerData.servers_dub : playerData.servers_leg);
  const code = servers.byse;
  if (!code) return null;
  const player = (Array.isArray(playerData.players) ? playerData.players : [])
    .find((p) => p && /byse/i.test(String(p.label || '')) && typeof p.url === 'string');
  if (!player) return null;
  const embedUrl = player.url + code;
  const resolved = await resolveByse(embedUrl, {
    parentPage: fichaUrl,
    parentOrigin: 'www.overflix.codes',
    powTimeoutMs: 8000,
  });
  const candidates = (resolved.sources || [])
    .filter((x) => x && typeof x.url === 'string' && x.url.startsWith('https://'));
  if (!candidates.length) return null;
  candidates.sort((a, b) => (Number(b.height) || 0) - (Number(a.height) || 0));
  const best = candidates[0];
  const masterRes = await fetchTimeout(best.url, {
    'User-Agent': resolved.userAgent,
    Referer: embedUrl,
  });
  if (masterRes.status !== 200) return null;
  const masterText = await masterRes.text();
  if (!masterText.startsWith('#EXTM3U')) return null;
  const parsed = parseMaster(masterText);
  const ptAudio = parsed.audio.some(isPtTrack);
  const otherAudio = parsed.audio.some((t) => !isPtTrack(t));
  const label = (ptAudio && otherAudio) ? 'dual'
    : (audioKey === 'dub' ? 'Dublado' : 'Legendado');
  const subtitles = parsed.subtitles
    .filter((t) => isPtTrack(t) && t.uri && /\.(vtt|srt|ass)(\?|$)/i.test(t.uri))
    .map((t) => ({ url: new URL(t.uri, best.url).toString(), lang: 'pt' }));
  return {
    name: 'Overflix',
    title: label,
    url: best.url,
    quality: parsed.quality || '',
    headers: { 'User-Agent': resolved.userAgent, Referer: embedUrl },
    ...(subtitles.length ? { subtitles } : {}),
  };
}

async function playerDataFor(id, referer) {
  return fetchJson(
    BASE + '/index.php?app=videobox&module=video&controller=view&do=playerData&id=' +
    encodeURIComponent(id), referer);
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  if (!/^\d+$/.test(String(tmdbId || ''))) return [];
  if (!info || (!info.title && !info.originalTitle)) return [];
  if (Date.now() < breakerUntil) return [];
  if (!(await acquireJob())) return [];
  try {
    return await getStreamsInner(tmdbId, mediaType, season, episode, info);
  } finally {
    releaseJob();
  }
}

async function getStreamsInner(tmdbId, mediaType, season, episode, info) {
  const isTv = mediaType === 'tv';
  const s = Number(season) || 1;
  const e = Number(episode) || 1;
  const ficha = await searchFicha(tmdbId, isTv, info);
  if (!ficha) return [];

  const jobs = [];
  if (!isTv) {
    const data = await playerDataFor(ficha.videoId, ficha.url);
    if (!data) return [];
    jobs.push(resolveByseStream(data, 'dub', ficha.url));
    jobs.push(resolveByseStream(data, 'leg', ficha.url));
  } else {
    // Episódio tem id próprio por áudio: lista dub+leg em paralelo,
    // playerData de cada um, servers da etiqueta correspondente.
    for (const [audioKey, audioName] of [['dub', 'Dublado'], ['leg', 'Legendado']]) {
      jobs.push((async () => {
        const list = await fetchJson(
          BASE + '/index.php?app=videobox&module=video&controller=view&do=episodesList&id=' +
          encodeURIComponent(ficha.videoId) + '&season=' + s +
          '&audio=' + encodeURIComponent(audioName), ficha.url);
        const eps = list && Array.isArray(list.episodes) ? list.episodes : [];
        const ep = eps.find((x) => Number(x && x.number) === e);
        const m = ep && /-(\d+)\/?$/.exec(String(ep.url || ''));
        if (!m) return null;
        const data = await playerDataFor(m[1], ep.url);
        if (!data) return null;
        return resolveByseStream(data, audioKey, ep.url);
      })());
    }
  }
  const settled = await Promise.allSettled(jobs);
  const out = [];
  let firstError = null;
  for (const r of settled) {
    if (r.status === 'fulfilled' && r.value) out.push(r.value);
    else if (r.status === 'rejected' && !firstError) firstError = r.reason;
  }
  if (!out.length && firstError) throw firstError;
  if (out.length) {
    console.log('[Overflix] tmdb=' + tmdbId + ' ' +
      out.map((x) => x.title + ' ' + (x.quality || '?')).join(', '));
  }
  return out;
}

module.exports = { getStreams };
module.exports._test = { normalize, parseSearchHtml, matchResult, parseServers };
