// providers/vidbolt.js — VidBolt (v0.9.102, go Davi 2026-12-22,
// codinome Jade).
//
// Reteste pelo metodo dos addons + prova do resolve: embed
// vidbolt.xyz/{movie/<tmdb>|tv/<tmdb>/<s>/<e>} com headers de
// iframe emite token de sessao runtime (window.__vbTok, nao e
// chave fixa); /api/resolve?type=&id=[&season=&episode=] com
// x-vb-token e headers completos de navegador -> 200 VM e VPS
// BR nos controles (headers simples = 403, gate de contexto).
// Sources HLS em api.vidbolt.cymru, master inline na resposta
// (source Auto) + source 4K separada quando existe;
// freshUntil = resolvedAt + 10 min (cache curto).
//
// Midia Referer-gated padrao Granada/Apatita: master/variante/
// segmento 404 sem Referer, 200/206 com Referer do embed,
// cross-IP sem IP-lock. Referer/UA vao nos headers da stream
// (proxyHeaders); risco de corte se o player nao propagar —
// play do Davi decide. Segmento disfarcado .jpg/.m4s.
//
// Cartao pelo master declarado: faixa pt + outra = Dual Audio
// (ordena com dublados), so pt = Dublado, legenda pt sem audio
// pt = Legendado, dual sem PT rotula idiomas e ordena Original
// (lib/streams.js), multi sem PT = Multi Audio, sem faixas
// declaradas = Original. Qualidade = maior RESOLUTION do
// master (4K separada: master buscado p/ provar resolucao e
// legenda; sem prova, qualidade declarada e Original).
// 403/429 = breaker 30 min (host unico, headers frageis).

const BASE = 'https://vidbolt.xyz';
const UA = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Mobile Safari/537.36';
const BROWSER_HEADERS = {
  'User-Agent': UA,
  Accept: '*/*',
  'Sec-Fetch-Dest': 'empty',
  'Sec-Fetch-Mode': 'cors',
  'Sec-Fetch-Site': 'same-origin',
  'sec-ch-ua': '"Chromium";v="154", "Android WebView";v="154"',
  'sec-ch-ua-mobile': '?1',
  'sec-ch-ua-platform': '"Android"',
};

let breakerUntil = 0;
const inflight = new Map();

function isPt(lang) {
  return /^(pt|por|pob)/i.test(String(lang || ''));
}

const LANG_NAMES = {
  en: 'Inglês', hi: 'Hindi', ko: 'Coreano', es: 'Espanhol',
  fr: 'Francês', de: 'Alemão', it: 'Italiano', ja: 'Japonês',
  zh: 'Chinês', ru: 'Russo', tr: 'Turco', ar: 'Árabe',
  pt: 'Português', nl: 'Holandês', pl: 'Polonês', sv: 'Sueco',
  da: 'Dinamarquês', fi: 'Finlandês', nb: 'Norueguês',
  cs: 'Tcheco', el: 'Grego', he: 'Hebraico', hu: 'Húngaro',
  id: 'Indonésio', th: 'Tailandês', vi: 'Vietnamita',
  ro: 'Romeno', uk: 'Ucraniano', bg: 'Búlgaro', ca: 'Catalão',
};
function langName(code) {
  return LANG_NAMES[String(code || '').toLowerCase().slice(0, 2)] || null;
}

// Faixas declaradas no master: TYPE=AUDIO/SUBTITLES com
// LANGUAGE/NAME/DEFAULT. DEFAULT primeiro.
function parseMaster(master) {
  const audio = [];
  const subs = [];
  for (const line of String(master || '').split('\n')) {
    if (!line.startsWith('#EXT-X-MEDIA:')) continue;
    const type = (line.match(/TYPE=([A-Z]+)/) || [])[1];
    const lang = (line.match(/LANGUAGE="([^"]+)"/) || [])[1] || '';
    const isDefault = /DEFAULT=YES/.test(line);
    if (type === 'AUDIO') audio.push({ lang, isDefault });
    else if (type === 'SUBTITLES') subs.push({ lang, isDefault });
  }
  audio.sort((a, b) => (b.isDefault ? 1 : 0) - (a.isDefault ? 1 : 0));
  const heights = [...String(master || '').matchAll(/RESOLUTION=\d+x(\d+)/g)]
    .map((m) => Number(m[1]));
  return { audio, subs, maxHeight: heights.length ? Math.max(...heights) : 0 };
}

function qualityFromHeight(h) {
  if (h >= 2000) return '2160p';
  if (h >= 1000) return '1080p';
  if (h >= 700) return '720p';
  if (h >= 460) return '480p';
  if (h > 0) return '360p';
  return '';
}

function labelFor({ audio, subs }) {
  const langs = [];
  for (const a of audio) {
    const name = langName(a.lang);
    if (name && !langs.includes(name)) langs.push(name);
  }
  const hasPtAudio = audio.some((a) => isPt(a.lang));
  const hasPtSub = subs.some((s) => isPt(s.lang));
  if (hasPtAudio) return langs.length > 1 ? 'Dual Áudio' : 'Dublado';
  if (hasPtSub) return 'Legendado';
  if (langs.length === 2) return `Dual Áudio (${langs.join('/')})`;
  if (langs.length > 2) return 'Multi Áudio';
  return 'Original';
}

async function fetchResolve(tmdbId, mediaType, season, episode) {
  if (Date.now() < breakerUntil) return [];
  const path = mediaType === 'movie'
    ? `movie/${tmdbId}` : `tv/${tmdbId}/${season}/${episode}`;
  const embed = `${BASE}/${path}`;
  let token = '';
  try {
    const res = await fetch(embed, {
      headers: {
        ...BROWSER_HEADERS,
        Accept: 'text/html',
        'Sec-Fetch-Dest': 'iframe',
        'Sec-Fetch-Mode': 'navigate',
        'Sec-Fetch-Site': 'cross-site',
      },
      signal: AbortSignal.timeout(8000),
    });
    if (res.status === 403 || res.status === 429) {
      breakerUntil = Date.now() + 30 * 60 * 1000;
      console.log(`[VidBolt] embed HTTP ${res.status}, breaker 30 min`);
      return [];
    }
    if (!res.ok) return [];
    const html = await res.text();
    token = (html.match(/__vbTok="([^"]+)"/) || [])[1] || '';
  } catch { return []; }
  if (!token) return [];

  const q = mediaType === 'movie'
    ? `type=movie&id=${tmdbId}`
    : `type=tv&id=${tmdbId}&season=${season}&episode=${episode}`;
  let data;
  try {
    const res = await fetch(`${BASE}/api/resolve?${q}`, {
      headers: { ...BROWSER_HEADERS, Referer: embed, 'x-vb-token': token },
      signal: AbortSignal.timeout(8000),
    });
    if (res.status === 403 || res.status === 429) {
      breakerUntil = Date.now() + 30 * 60 * 1000;
      console.log(`[VidBolt] resolve HTTP ${res.status}, breaker 30 min`);
      return [];
    }
    if (!res.ok) return [];
    data = await res.json();
  } catch { return []; }

  const sources = data && data.stream && Array.isArray(data.stream.sources)
    ? data.stream.sources : [];
  const streams = [];
  for (const src of sources) {
    if (!src || !/^https:\/\//.test(src.url || '')) continue;
    let master = src.master || '';
    if (!master) {
      // Source separada (4K): busca o master p/ provar
      // resolucao/faixas; sem prova, qualidade declarada.
      try {
        const res = await fetch(src.url, {
          headers: { 'User-Agent': UA, Referer: embed },
          signal: AbortSignal.timeout(8000),
        });
        if (res.ok) master = await res.text();
      } catch { /* segue sem master */ }
    }
    const parsed = parseMaster(master);
    const quality = qualityFromHeight(parsed.maxHeight)
      || (/4k/i.test(src.quality || '') ? '2160p' : '');
    const label = master ? labelFor(parsed) : 'Original';
    streams.push({
      name: 'VidBolt',
      title: label,
      url: src.url,
      quality,
      headers: { 'User-Agent': UA, Referer: embed, Origin: BASE },
    });
  }
  if (streams.length) {
    console.log(`[VidBolt] ${path} ${streams.map((s) => `${s.title} ${s.quality || '?'}`).join(' | ')}`);
  }
  return streams;
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  if (!tmdbId) return [];
  const key = `${mediaType}:${tmdbId}:${season || ''}:${episode || ''}`;
  if (inflight.has(key)) return inflight.get(key);
  const job = fetchResolve(tmdbId, mediaType, season, episode);
  inflight.set(key, job);
  try { return await job; } finally { inflight.delete(key); }
}

module.exports = { getStreams };
