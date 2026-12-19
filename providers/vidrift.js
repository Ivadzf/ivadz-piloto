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
  const masterUrl = jsonField(html, 'bigbangUrl');
  if (!masterUrl || !masterUrl.startsWith('https://')) return [];
  let masterText = await fetchMaster(masterUrl);
  let usedUrl = masterUrl;
  if (!masterText) {
    const fallback = jsonField(html, 'bigbangFallback');
    if (fallback && fallback !== masterUrl) {
      masterText = await fetchMaster(fallback);
      usedUrl = fallback;
    }
  }
  if (!masterText) return [];
  const parsed = parseMaster(masterText);

  // Legenda externa PT: valida candidatas em paralelo (BR
  // primeiro na ordem), anexa até 2 válidas.
  const candidates = ptExternalSubs(html).slice(0, 3);
  const validated = await Promise.all(
    candidates.map(async (c) => (await validateSubtitle(c.url)) ? c : null));
  const validSubs = validated.filter(Boolean)
    .slice(0, 2).map((c) => ({ url: c.url, lang: 'pt' }));
  const label = audioLabel(parsed, validSubs.length > 0, info && info.originalLanguage);
  console.log('[VidRift] tmdb=' + tmdbId + ' ' + label + ' ' +
    (parsed.quality || '?') + (validSubs.length ? ' + legenda PT' : ''));
  return [{
    name: 'VidRift',
    title: label,
    url: usedUrl,
    quality: parsed.quality || '',
    headers: {},
    ...(validSubs.length ? { subtitles: validSubs } : {}),
  }];
}

module.exports = { getStreams };
module.exports._test = { jsonField, subtitleTracks, ptExternalSubs };
