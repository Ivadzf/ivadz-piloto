// providers/punkflix.js — Punkflix/SweetFox (v0.9.99, go Davi
// 2026-12-22, codinome Granada).
//
// Achado no reteste pelo metodo dos addons: a API Punkflix e
// direta por TMDB — GET punkflix.net/{movie/<tmdb>|
// tv/<tmdb>/<s>/<e>}.json com Referer/Origin do player VidQueen
// (player.vidqueen.st, do CSP do SweetFox). O 403 anterior era
// header, nao IP: 200 VM e VPS BR nos controles (Duna 2 master
// 1080p+2160p reais, CdD 1920x1040, BB S1E1 1080p). Filme e
// serie provados; episodio exato pela rota; fora do catalogo
// 404 (vazio legitimo). Expiracao declarada 4 h.
//
// Sem PT provado nos controles (audio en/hi/und, legenda en):
// cartao Original, Dublado/Dual PT so com faixa PT declarada na
// API, Legendado so com legenda PT declarada (excecao de idioma
// tipo Cornalina/Obsidiana, go Davi). v0.9.100 (play do Davi):
// Duna 2 toca inteiro e e dual ingles+hindi — a API declara os
// idiomas em audio[] (hin/eng; CdD/BB und faixa unica, Round 6
// kor), entao dual SEM PT rotula "Dual Audio (Ingles/Hindi)" com
// os idiomas declarados e NAO ordena junto dos dublados PT
// (lib/streams.js); faixa unica/und continua Original. Qualidade pela resolucao
// declarada na API (altura -> classe). Midia Referer-gated:
// master 403 sem Referer, 206 cross-IP com — Referer/Origin/UA
// vao nos headers da stream (proxyHeaders); risco padrao
// NovelasFlix (cortar) vs Apatita (tocar inteiro), play do Davi
// decide. Segmento fMP4 disfarcado de .jpg, padrao Cornalina.
// 403/429 = breaker 30 min (host unico, pode fechar).

const BASE = 'https://punkflix.net';
const REFERER = 'https://player.vidqueen.st/';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';

let breakerUntil = 0;
let breakerLevel = 0;
// Tuning anti-rate-limit (v0.9.101, go Davi 2026-12-22): logs
// mostraram ~3 sucessos em rajada -> 403 -> breaker 10 min ->
// repete; fila de 1,5 s nao segurava e o retry piorava. Agora:
// espacamento 7,5 s entre chamadas (v0.9.111: orcamento baixou
// de 3 p/ 2/min apos 403 mesmo a 3/min na vigia 2026-12-23),
// SEM retry em 403/429, cache
// por titulo no provider (positivo 150 min, dentro da expiracao
// declarada de 4 h; 404 negativo 30 min), coalescing de pedidos
// simultaneos do mesmo titulo, stale servido durante breaker, e
// fila com teto de espera (titulo frio atras de fila longa volta
// vazio/stale em vez de empilhar chamada). Respeita o limite da
// API, sem rotacao de IP/identidade.
const SPACING_MS = 7500;
const POS_TTL = 150 * 60 * 1000;
const NEG_TTL = 30 * 60 * 1000;
const MAX_QUEUE_WAIT = 8000;
const BUDGET_CALLS = 2; // v0.9.111: 3/min ainda tomou 403 (vigia 2026-12-23)
const BUDGET_WINDOW = 60000;
const callTimes = [];
const cache = new Map(); // path -> {streams, until, staleUntil}
const inflight = new Map(); // path -> Promise
let queue = Promise.resolve();
let lastCallAt = 0;
let queueDepth = 0;
function throttled(fn) {
  queueDepth++;
  const run = queue.then(async () => {
    queueDepth--;
    const wait = Math.max(0, lastCallAt + SPACING_MS - Date.now());
    if (wait) await new Promise((r) => setTimeout(r, wait));
    const now = Date.now();
    while (callTimes.length && now - callTimes[0] > BUDGET_WINDOW) callTimes.shift();
    if (callTimes.length >= BUDGET_CALLS) return null; // orcamento da janela esgotado: stale/vazio, sem chamar
    callTimes.push(now);
    lastCallAt = now;
    return fn();
  });
  queue = run.catch(() => {});
  return run;
}

function qualityLabel(resolution) {
  const m = String(resolution || '').match(/(\d+)x(\d+)/);
  if (!m) return '';
  const h = Number(m[2]);
  if (h >= 2000) return '2160p';
  if (h >= 1000) return '1080p';
  if (h >= 700) return '720p';
  if (h >= 460) return '480p';
  if (h > 0) return '360p';
  return '';
}

function isPt(lang) {
  return /^(pt|por|pob)/i.test(String(lang || ''));
}

// Nome PT do idioma declarado (codigo ISO 639-2/1 da API).
const LANG_NAMES = {
  eng: 'Inglês', en: 'Inglês', hin: 'Hindi', hi: 'Hindi',
  kor: 'Coreano', ko: 'Coreano', spa: 'Espanhol', es: 'Espanhol',
  fra: 'Francês', fr: 'Francês', deu: 'Alemão', ger: 'Alemão', de: 'Alemão',
  ita: 'Italiano', it: 'Italiano', jpn: 'Japonês', ja: 'Japonês',
  zho: 'Chinês', chi: 'Chinês', zh: 'Chinês', rus: 'Russo', ru: 'Russo',
  tur: 'Turco', tr: 'Turco', ara: 'Árabe', ar: 'Árabe',
  por: 'Português', pt: 'Português', pob: 'Português',
};
function langName(code) {
  return LANG_NAMES[String(code || '').toLowerCase()] || null;
}

async function fetchStreams(path) {
  if (Date.now() < breakerUntil) return null;
  let res;
  try {
    res = await throttled(() => fetch(`${BASE}/${path}`, {
      headers: {
        'User-Agent': UA,
        Accept: 'application/json',
        Referer: REFERER,
        Origin: 'https://player.vidqueen.st',
      },
      signal: AbortSignal.timeout(8000),
    }));
  } catch {
    return null;
  }
  if (!res) return null;
  if (res.status === 404) return { neg: true };
  if (res.status === 403 || res.status === 429) {
    breakerLevel = Math.min(breakerLevel + 1, 3);
    const mins = [10, 30, 60][breakerLevel - 1]; // penalidade de IP longa: deixar expirar
    breakerUntil = Date.now() + mins * 60 * 1000;
    console.log(`[Punkflix] HTTP ${res.status} sem retry, breaker ${mins} min (nivel ${breakerLevel})`);
    return null;
  }
  if (!res.ok) return null;
  breakerLevel = 0;
  let data;
  try { data = await res.json(); } catch { return null; }
  const url = data && data.stream && (data.stream.hls || data.stream.original);
  if (!url || !/^https:\/\//.test(url)) return { neg: true };

  const audio = Array.isArray(data.audio) ? data.audio : [];
  const subs = Array.isArray(data.subtitles) ? data.subtitles : [];
  const hasPtAudio = audio.some((a) => isPt(a && a.language));
  const hasPtSub = subs.some((s) => isPt(s && s.language));
  // Idiomas distintos declarados (und nao conta), faixa default
  // primeiro: Duna 2 = eng(default)+hin -> (Ingles/Hindi).
  const langs = [];
  for (const a of [...audio].sort((x, y) => (y && y.default ? 1 : 0) - (x && x.default ? 1 : 0))) {
    const name = langName(a && a.language);
    if (name && !langs.includes(name)) langs.push(name);
  }
  let label = 'Original';
  if (hasPtAudio) label = langs.length > 1 ? 'Dual Áudio' : 'Dublado';
  else if (hasPtSub) label = 'Legendado';
  else if (langs.length > 1) label = `Dual Áudio (${langs.join('/')})`;
  const quality = qualityLabel(data.quality && data.quality.resolution);
  console.log(`[Punkflix] ${path} ${label} ${quality || '?'} audio=${audio.map((a) => a.language).join(',')}`);
  return { streams: [{
    name: 'Punkflix',
    title: label,
    url,
    quality,
    headers: { 'User-Agent': UA, Referer: REFERER, Origin: 'https://player.vidqueen.st' },
  }] };
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  if (!tmdbId) return [];
  const path = mediaType === 'movie'
    ? `movie/${tmdbId}.json`
    : `tv/${tmdbId}/${season}/${episode}.json`;
  const now = Date.now();
  const hit = cache.get(path);
  if (hit && now < hit.until) return hit.streams;
  if (inflight.has(path)) return inflight.get(path);
  // Fila longa demais p/ titulo frio: serve stale ou vazio, sem
  // empilhar chamada na API (prioriza quem ja esta na fila).
  if (queueDepth * SPACING_MS > MAX_QUEUE_WAIT) {
    return hit && now < hit.staleUntil ? hit.streams : [];
  }
  const job = (async () => {
    const out = await fetchStreams(path);
    const t = Date.now();
    if (out && out.streams) {
      cache.set(path, { streams: out.streams, until: t + POS_TTL, staleUntil: t + 4 * 60 * 60 * 1000 });
      return out.streams;
    }
    if (out && out.neg) {
      cache.set(path, { streams: [], until: t + NEG_TTL, staleUntil: t + NEG_TTL });
      return [];
    }
    // Erro/breaker: stale se houver, senao vazio (sem cachear erro).
    const stale = cache.get(path);
    return stale && t < stale.staleUntil ? stale.streams : [];
  })();
  inflight.set(path, job);
  try { return await job; } finally { inflight.delete(path); }
}

module.exports = { getStreams };
