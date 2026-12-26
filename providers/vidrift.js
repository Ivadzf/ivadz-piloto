// providers/vidrift.js — provider VidRift (v0.9.76, go Davi 2026-12-19)
//
// Fonte EN com PT parcial (RETESTE-DATACENTER-IPBR-2026-12-19.md):
// embed SSR por TMDB, sem token no HLS:
//   GET embed.vidrift.net/embed/movie/<tmdb>
//       (e /embed/tv/<tmdb>/<s>/<e>)
//     -> HTML com bigbangUrl (master HLS), bigbangFallback,
//        subtitleTracks[] (/api/subtitles/.../<code>) e
//        bigbangSubtitles[] (.vtt direto)
// Master/variante/segmento sem Referer, cross-IP provado.
// v0.9.79 (decisão Davi): exceção de idioma tipo frameXTV — serve
// também sem PT. Cartão honesto via lib/hlsmaster audioLabel:
// Dublado/Dual só com áudio PT provado no master (NAME Portuguese/
// Portuguese Brazil — BB S1E1, CdD), Legendado só com legenda PT
// provada (faixa SUBTITLES pt/pt-br no master, ou legenda externa
// pt validada WEBVTT — Matrix/Duna 2/Ultimato/Oppenheimer 4/4 com
// texto PT), sem PT = Original. Áudio de filme com NAME estranho
// único (Chinese/Ukrainian/English [CC]) NÃO vira Dublado.
// Qualidade pela RESOLUTION da variante (SPS CdD 1920x1032;
// variante nomeada 720p com RES 1080p e bitrate baixo — nome e
// bitrate nunca rotulam). Segmentos fMP4 .m4s.jpg/.png: play no
// celular decide. 403/challenge = breaker 30 min.

const https = require('node:https');
const http2 = require('node:http2');
const { parseMaster, audioLabel, isPtLang, isPtName } = require('../lib/hlsmaster');

const BASE = 'https://embed.vidrift.net';
// UA Android: o desktop Chrome/131 recebe 403 (9 B) no embed;
// Android e UA simples passam (provado na VPS 2026-12-19).
const UA = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const FETCH_TIMEOUT_MS = 8000;
const BREAKER_MS = 30 * 60 * 1000;
let breakerUntil = 0;

// O fetch (undici) recebe 403 "Embed this page in an iframe" no
// embed e 403 CF na API de legendas, com qualquer header — o
// https puro passa 200 (provado na VPS 2026-12-19, igual curl/
// python). Embed e validação de legenda vão por https com teto
// de corpo e timeout próprios; o master HLS aceita fetch normal.
function httpsGetText(url, headers, capBytes, timeoutMs) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, {
      headers: { 'User-Agent': UA, ...(headers || {}) },
      timeout: timeoutMs || FETCH_TIMEOUT_MS,
    }, (res) => {
      const chunks = [];
      let total = 0;
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        resolve({
          status: res.statusCode,
          text: Buffer.concat(chunks).toString('utf8'),
        });
      };
      res.on('data', (c) => {
        if (settled) return;
        total += c.length;
        chunks.push(c.subarray(0, Math.max(0, capBytes - (total - c.length))));
        // Servidor pode ignorar o Range e mandar o .vtt inteiro:
        // teto atingido resolve com o parcial (WEBVTT já veio).
        if (total >= capBytes) { finish(); req.destroy(); }
      });
      res.on('end', finish);
      res.on('error', (err) => { if (!settled) reject(err); });
    });
    req.on('timeout', () => req.destroy(new Error('VidRift https timeout')));
    req.on('error', reject);
  });
}

async function fetchTimeout(url, headers, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs || FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, {
      headers: { 'User-Agent': UA, ...(headers || {}) },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

function jsonField(html, field) {
  const m = new RegExp(field + '\\\\?":\\\\?"([^"]*)').exec(html);
  return m ? m[1].replace(/\\\//g, '/').replace(/\\u0026/g, '&') : '';
}

function jsonArrayField(html, field) {
  const m = new RegExp(field + '\\\\?":(\\[[\\s\\S]*?\\])\\\\?[,}]').exec(html);
  if (!m) return [];
  try {
    const arr = JSON.parse(m[1].replace(/\\"/g, '"').replace(/\\\//g, '/'));
    return Array.isArray(arr) ? arr : [];
  } catch (_) {
    return [];
  }
}

function subtitleTracks(html) {
  const i = html.indexOf('subtitleTracks = ');
  if (i < 0) return [];
  const j = html.indexOf('];', i);
  if (j < 0) return [];
  try {
    const arr = JSON.parse(html.slice(i + 'subtitleTracks = '.length, j + 1));
    return Array.isArray(arr) ? arr : [];
  } catch (_) {
    return [];
  }
}

// Legendas PT externas candidatas, BR primeiro.
function ptExternalSubs(html) {
  const out = [];
  for (const t of subtitleTracks(html)) {
    if (!t || !t.url) continue;
    const code = String(t.code || '');
    const label = String(t.label || '');
    const lang = String(t.lang || '');
    if (isPtLang(lang) || isPtLang(code) || isPtName(label)) {
      out.push({
        url: t.url.startsWith('http') ? t.url : BASE + t.url,
        br: /\(BR\)|brazil|brasil/i.test(label) || /pt-br/i.test(code + lang),
      });
    }
  }
  for (const t of jsonArrayField(html, 'bigbangSubtitles')) {
    if (!t || !t.url) continue;
    if (isPtLang(t.lang) || isPtName(t.label)) {
      out.push({ url: String(t.url), br: /pt-br/i.test(String(t.lang || '')) });
    }
  }
  out.sort((a, b) => (b.br ? 1 : 0) - (a.br ? 1 : 0));
  const seen = new Set();
  return out.filter((x) => !seen.has(x.url) && seen.add(x.url));
}

// Prova da legenda externa: Range curto tem que abrir com WEBVTT.
async function validateSubtitle(url) {
  try {
    const res = await httpsGetText(url,
      { Range: 'bytes=0-2047', Referer: BASE + '/' }, 4096, 5000);
    if (res.status !== 200 && res.status !== 206) return false;
    return res.text.includes('WEBVTT');
  } catch (_) {
    return false;
  }
}

async function fetchMaster(url) {
  const res = await fetchTimeout(url);
  if (res.status !== 200) return null;
  const text = await res.text();
  return text.startsWith('#EXTM3U') ? text : null;
}

// v0.9.87 (2026-12-20): o bigbang SSR morreu p/ maioria dos
// títulos não-anime (master 404 nos dois CDN, embed segue 200 com
// bigbangUrl vazio ou morto; anime segue vivo). A fonte real
// migrou p/ GET /api/source/<movie|tv>/<tmdb>[/s/e]?token=<
// playbackToken do embedMeta>&provider=<orion|vela|titan|atlas|
// lyra> — o player novo chama isso. Cloudflare barra /api/* p/
// https puro e fetch (403), mas HTTP/2 passa (provado na VPS:
// titan/vela 200, stream hscow 720p m3u8 vivo). Cascata curta titan -> atlas (v0.9.117: vela 502 em tudo,
// atlas vivo 720p — VIDRIFT-ORION-2026-12-26.md); lyra com
// master morto ou 502 nos controles, fora. Rate-sensitive:
// 403 no source = breaker 10 min, sem martelar.
let sourceBreakerUntil = 0;
const SOURCE_BREAKER_MS = 10 * 60 * 1000;

function http2GetText(path, referer) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (v) => { if (!settled) { settled = true; resolve(v); } };
    let client;
    try {
      client = http2.connect(BASE);
    } catch (_) {
      return done(null);
    }
    const timer = setTimeout(() => { try { client.destroy(); } catch (_) {} done(null); }, FETCH_TIMEOUT_MS);
    client.on('error', () => { clearTimeout(timer); done(null); });
    const req = client.request({
      ':path': path,
      'user-agent': UA,
      referer,
      accept: '*/*',
      'sec-fetch-dest': 'empty',
      'sec-fetch-mode': 'cors',
      'sec-fetch-site': 'same-origin',
    });
    let status = 0;
    const chunks = [];
    let total = 0;
    req.on('response', (h) => { status = h[':status'] || 0; });
    req.on('data', (c) => {
      total += c.length;
      if (total <= 256 * 1024) chunks.push(c);
    });
    req.on('end', () => {
      clearTimeout(timer);
      try { client.close(); } catch (_) {}
      done({ status, text: Buffer.concat(chunks).toString('utf8') });
    });
    req.on('error', () => { clearTimeout(timer); done(null); });
    req.end();
  });
}

// v0.9.118 (2026-12-26, ideia Davi): um cartão por resultado/
// servidor retornado, sem cascata escondida escolher um só — o
// VidRift erra resultado mesmo com TMDB id e o fallback pode vir
// errado; com todos os cartões o usuário pula pro próximo.
// Servidores da cascata do player (orion vai pelo embed, abaixo):
// titan/atlas/lyra/iarch em paralelo via /api/source. Stream
// utilizável: URL https, nome PT/English/Multi/sem nome (idioma
// único estranho tipo Hindi fora), master/variante vivo
// (#EXTM3U). Qualidade: maior RESOLUTION do master ou maxRes
// declarado; sem prova, sem rótulo. Teto 2 streams/servidor.
const SOURCE_PROVIDERS = ['titan', 'atlas', 'lyra', 'iarch'];
async function sourceCards(html, embedUrl, isTv, tmdbId, s, e) {
  if (Date.now() < sourceBreakerUntil) return [];
  const token = jsonField(html, 'playbackToken');
  if (!token) return [];
  const srcPath = isTv
    ? '/api/source/tv/' + tmdbId + '/' + s + '/' + e
    : '/api/source/movie/' + tmdbId;
  const perProvider = await Promise.all(SOURCE_PROVIDERS.map(async (provider) => {
    const path = srcPath + '?token=' + encodeURIComponent(token) +
      '&provider=' + provider + '&parent=';
    const res = await http2GetText(path, embedUrl);
    if (!res) return [];
    if (res.status === 403) {
      sourceBreakerUntil = Date.now() + SOURCE_BREAKER_MS;
      console.error('[VidRift] 403 no /api/source: breaker 10 min');
      return [];
    }
    if (res.status !== 200) return [];
    let data;
    try { data = JSON.parse(res.text); } catch (_) { return []; }
    if (!data || !data.success || !Array.isArray(data.streams)) return [];
    const candidates = data.streams.filter((st) => {
      if (!st || !st.url || !String(st.url).startsWith('https://')) return false;
      const name = String(st.name || '');
      return !name || /multi|english|portuguese|portugu[eê]s/i.test(name);
    }).slice(0, 2);
    const cards = await Promise.all(candidates.map(async (st) => {
      const masterText = await fetchMaster(st.url);
      if (!masterText) return null;
      const parsed = parseMaster(masterText);
      return {
        url: st.url,
        parsed,
        quality: parsed.quality ||
          (Number(data.maxRes) >= 144 ? Number(data.maxRes) + 'p' : ''),
        ptAudio: isPtName(st.name),
        via: provider,
      };
    }));
    return cards.filter(Boolean);
  }));
  return perProvider.flat();
}

// bigbang do embed: master principal e fallback, cada um vira
// cartão se vivo e URL distinta (v0.9.118).
async function bigbangCards(html) {
  const urls = [jsonField(html, 'bigbangUrl'), jsonField(html, 'bigbangFallback')]
    .filter((u) => u && u.startsWith('https://'));
  const cards = await Promise.all([...new Set(urls)].map(async (url) => {
    const masterText = await fetchMaster(url);
    if (!masterText) return null;
    const parsed = parseMaster(masterText);
    return { url, parsed, quality: parsed.quality || '', ptAudio: false, via: 'bigbang' };
  }));
  return cards.filter(Boolean);
}

// URLs extras do embedMeta (evion/vexon/selfhost): vazias nos
// controles de 2026-12-26, mas se vierem preenchidas e vivas
// viram cartão também (v0.9.118).
async function embedExtraCards(html) {
  const fields = ['evionUrl', 'vexonUrl', 'selfhostUrl']
    .map((f) => ({ f, url: jsonField(html, f) }))
    .filter((x) => x.url && x.url.startsWith('https://'));
  const seenU = new Set();
  const cards = await Promise.all(fields
    .filter((x) => !seenU.has(x.url) && seenU.add(x.url))
    .map(async ({ f, url }) => {
    const masterText = await fetchMaster(url);
    if (!masterText) return null;
    const parsed = parseMaster(masterText);
    return { url, parsed, quality: parsed.quality || '', ptAudio: false, via: f.replace(/Url$/,'') };
  }));
  return cards.filter(Boolean);
}

// v0.9.117 (2026-12-26, go Davi): Orion voltou — orionStreams[]
// no embedMeta, master /api/orion/<hash>/master.m3u8 no proprio
// embed, rungs ate 3840 (4K HEVC), master/variante exigem
// Referer raiz, segmentos abertos. Cobertura parcial (1/12 da
// amostra recente). Cartao extra honesto: qualidade pelos
// rungs, Original salvo PT provado em orionDubs (Dublado/Dual)
// ou legenda PT no subtitleListUrl (Legendado); legenda EN
// anexada como English. Play celular decide o Referer-gate.
function jsonArrayBalanced(html, field) {
  const key = '"' + field + '":';
  const i = html.indexOf(key);
  if (i < 0) return [];
  let j = i + key.length;
  while (j < html.length && html[j] !== '[') {
    if (!/\s/.test(html[j])) return [];
    j++;
  }
  let depth = 0, inStr = false, esc = false;
  for (let k = j; k < html.length; k++) {
    const c = html[k];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === '[') depth++;
    else if (c === ']' && --depth === 0) {
      try {
        const arr = JSON.parse(html.slice(j, k + 1));
        return Array.isArray(arr) ? arr : [];
      } catch (_) { return []; }
    }
  }
  return [];
}

function orionQuality(rungs) {
  let w = 0;
  for (const r of rungs || []) w = Math.max(w, Number(r && r.width) || 0);
  if (w >= 3000) return '2160p';
  if (w >= 2300) return '1440p';
  if (w >= 1700) return '1080p';
  if (w >= 1100) return '720p';
  if (w >= 700) return '480p';
  return w >= 400 ? '360p' : '';
}

async function orionCards(html, info) {
  const streams = jsonArrayBalanced(html, 'orionStreams')
    .filter((st) => st && st.url && String(st.url).startsWith('/api/orion/'))
    .slice(0, 2);
  if (!streams.length) return [];
  const dubs = jsonArrayBalanced(html, 'orionDubs').map(String);
  const ptDub = dubs.some((d) => isPtName(d) || /^pt/i.test(d));
  const cards = [];
  for (const st of streams) {
    let subs = [];
    if (st.subtitleListUrl) {
      try {
        const res = await httpsGetText(BASE + st.subtitleListUrl,
          { Referer: BASE + '/' }, 64 * 1024, 5000);
        const data = res.status === 200 ? JSON.parse(res.text) : null;
        subs = ((data && data.tracks) || [])
          .filter((t) => t && t.url &&
            (isPtLang(t.lang) || isPtLang(t.code) || isPtName(t.label) ||
             /^en/i.test(String(t.lang || t.code || ''))))
          .slice(0, 2)
          .map((t) => ({
            url: String(t.url).startsWith('http') ? String(t.url) : BASE + t.url,
            lang: (isPtLang(t.lang) || isPtLang(t.code) || isPtName(t.label)) ? 'pt' : 'en',
          }));
      } catch (_) { subs = []; }
    }
    const ptSub = subs.some((x) => x.lang === 'pt');
    const origLang = info && info.originalLanguage;
    const label = ptDub
      ? (dubs.length > 1 || origLang !== 'pt' ? 'dual' : 'Original')
      : ptSub ? 'Legendado' : 'Original';
    cards.push({
      name: 'VidRift',
      serverName: 'Orion',
      title: label,
      url: BASE + st.url,
      quality: orionQuality(st.rungs),
      headers: { Referer: BASE + '/', 'User-Agent': UA },
      ...(subs.length ? { subtitles: subs } : {}),
    });
  }
  console.log('[VidRift] Orion ' + cards.map((c) => c.title + ' ' + (c.quality || '?')).join(' | '));
  return cards;
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  if (!/^\d+$/.test(String(tmdbId || ''))) return [];
  if (Date.now() < breakerUntil) return [];
  const isTv = mediaType === 'tv';
  const s = Number(season) || 1;
  const e = Number(episode) || 1;
  const embedUrl = BASE + (isTv
    ? '/embed/tv/' + tmdbId + '/' + s + '/' + e
    : '/embed/movie/' + tmdbId);
  const res = await httpsGetText(embedUrl,
    { 'Accept-Language': 'pt-BR,pt;q=0.9' }, 512 * 1024);
  if (res.status === 403) {
    breakerUntil = Date.now() + BREAKER_MS;
    console.error('[VidRift] 403 no embed: breaker 30 min');
    return [];
  }
  if (res.status !== 200) throw new Error('VidRift embed HTTP ' + res.status);
  const html = res.text;

  // v0.9.118: todos os resultados em paralelo — bigbang (+
  // fallback), servidores /api/source, Orion e URLs extras do
  // embed. Legenda externa PT valida junto (BR primeiro).
  const candidates = ptExternalSubs(html).slice(0, 3);
  const [bigbang, source, orion, extras, validated] = await Promise.all([
    bigbangCards(html),
    sourceCards(html, embedUrl, isTv, tmdbId, s, e),
    orionCards(html, info),
    embedExtraCards(html),
    Promise.all(candidates.map(async (c) =>
      (await validateSubtitle(c.url)) ? c : null)),
  ]);
  const validSubs = validated.filter(Boolean)
    .slice(0, 2).map((c) => ({ url: c.url, lang: 'pt' }));

  const cards = [];
  for (const r of [...bigbang, ...source, ...extras]) {
    let label = audioLabel(r.parsed, validSubs.length > 0,
      info && info.originalLanguage);
    if (r.ptAudio && label !== 'dual') {
      label = (info && info.originalLanguage) === 'pt' ? 'Original' : 'Dublado';
    }
    cards.push({
      name: 'VidRift',
      serverName: r.via === 'bigbang' ? 'BigBang'
        : r.via.charAt(0).toUpperCase() + r.via.slice(1),
      title: label,
      url: r.url,
      quality: r.quality || '',
      headers: {},
      ...(validSubs.length ? { subtitles: validSubs } : {}),
      _via: r.via,
    });
  }
  cards.push(...orion.map((c) => ({ ...c, _via: 'orion' })));

  // Dedup URL idêntica + teto de cartões (ordenação global
  // áudio/qualidade decide a posição; cartao mostra
  // "Aventurina · <Servidor>" v0.9.119 go Davi).
  const seen = new Set();
  const out = cards
    .filter((c) => !seen.has(c.url) && seen.add(c.url))
    .slice(0, 10);
  console.log('[VidRift] tmdb=' + tmdbId + ' ' + out.length + ' cartões: ' +
    out.map((c) => c._via + ' ' + c.title + ' ' + (c.quality || '?')).join(' | '));
  return out.map(({ _via, ...c }) => c);
}
module.exports = { getStreams };
module.exports._test = { jsonField, subtitleTracks, ptExternalSubs, jsonArrayBalanced, orionQuality };
