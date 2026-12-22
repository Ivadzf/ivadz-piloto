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
// Rate-limit agressivo sob carga real (403 apos ~6 pedidos em
// rajada, 2026-12-22): serializa as chamadas a API com espacamento
// minimo; cache de 60 min do index absorve repeticao por titulo.
let queue = Promise.resolve();
let lastCallAt = 0;
function throttled(fn) {
  const run = queue.then(async () => {
    const wait = Math.max(0, lastCallAt + 1500 - Date.now());
    if (wait) await new Promise((r) => setTimeout(r, wait));
    lastCallAt = Date.now();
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

async function getStreams(tmdbId, mediaType, season, episode, info) {
  if (!tmdbId) return [];
  if (Date.now() < breakerUntil) return [];
  const path = mediaType === 'movie'
    ? `movie/${tmdbId}.json`
    : `tv/${tmdbId}/${season}/${episode}.json`;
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
    return [];
  }
  if (res.status === 404) return [];
  if (res.status === 403 || res.status === 429) {
    // Rate-limit sob carga real (403 apos rajada, 2026-12-22):
    // uma retentativa curta resolve transiente; persistindo,
    // breaker curto p/ nao esconder a fonte por meia hora.
    await new Promise((r) => setTimeout(r, 1500));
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
    } catch { return []; }
    if (res.status === 404) return [];
    if (!res.ok) {
      breakerUntil = Date.now() + 10 * 60 * 1000;
      console.log(`[Punkflix] HTTP ${res.status} apos retry, breaker 10 min`);
      return [];
    }
  }
  if (!res.ok) return [];
  let data;
  try { data = await res.json(); } catch { return []; }
  const url = data && data.stream && (data.stream.hls || data.stream.original);
  if (!url || !/^https:\/\//.test(url)) return [];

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
  return [{
    name: 'Punkflix',
    title: label,
    url,
    quality,
    headers: { 'User-Agent': UA, Referer: REFERER, Origin: 'https://player.vidqueen.st' },
  }];
}

module.exports = { getStreams };
