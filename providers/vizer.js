// providers/vizer.js — provider Vizer (v0.9.76, go Davi 2026-12-19)
//
// Fonte: vizer.courses, player próprio por TMDB id, sem login/
// captcha/credencial (GUIREPO-REANALISE-2026-12-19.md; da VM/Render
// era 403 Cloudflare, o IP BR da VPS destravou):
//   GET /player/index.php?id=<tmdb>&audio=dub|leg[&s=&e=]
//     (exige Referer da home; sem ele "Player bloqueado" 403;
//      cookie PHPSESSID de sessão)
//     -> sourcesToken no HTML
//   GET /player/sources.php?token=… (mesma sessão)
//     -> {sources:[{file:/player/vod-redirect.php?token=…,
//        label:"VOD DUB|VOD LEG", type:"video/mp4", subtitle}]}
//   vod-redirect -> 302 p/ MP4 assinado R2 (X-Amz-Expires=18000,
//   5 h), 206 cross-IP sem Referer. Serve-se a URL final do R2.
//
// Áudio: dub provado (CdD/BB/Kimetsu, faixa `por` no ffprobe) =
// Dublado (Original se o conteúdo já é PT). Leg só entra com
// legenda PT PROVADA no campo subtitle (nos controles veio vazio —
// cartão Legendado sem prova não sai). Qualidade medida no moov
// (lib/mp4probe; controles 720p), sem medida = sem rótulo.
// 502 ocasional no sources (CdD leg) = aquela faixa cai, a outra
// fica. 403/challenge = breaker 30 min devolvendo [].

const { probeMp4 } = require('../lib/mp4probe');

const BASE = 'https://vizer.courses';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const FETCH_TIMEOUT_MS = 8000;
const BREAKER_MS = 30 * 60 * 1000;
let breakerUntil = 0;

async function fetchTimeout(url, opts) {
  const o = opts || {};
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), o.timeoutMs || FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, {
      method: o.method || 'GET',
      headers: { 'User-Agent': UA, 'Accept-Language': 'pt-BR,pt;q=0.9', ...(o.headers || {}) },
      redirect: o.redirect || 'follow',
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

function sessionCookie(res) {
  const raw = typeof res.headers.getSetCookie === 'function'
    ? res.headers.getSetCookie()
    : [res.headers.get('set-cookie') || ''];
  for (const c of raw) {
    const pair = String(c || '').split(';')[0].trim();
    if (/^PHPSESSID=/.test(pair)) return pair;
  }
  return '';
}

// Legenda PT provada no campo subtitle: string URL/path com marca
// pt/por/portuguese, ou objeto/array com lang pt. Vazio ou sem
// marca = sem prova (não serve o leg).
function ptSubtitle(subtitle) {
  const items = Array.isArray(subtitle) ? subtitle : [subtitle];
  for (const it of items) {
    if (!it) continue;
    if (typeof it === 'object') {
      const lang = String(it.lang || it.language || it.label || '').toLowerCase();
      const url = it.url || it.file || it.src || '';
      if (url && /^(pt|por|portugu)/.test(lang)) return String(url);
      continue;
    }
    const s = String(it).trim();
    if (s && /(^|[\/_.\-])(pt|por|pt-br|portuguese|portugues)([\/_.\-]|$)/i.test(s)) return s;
  }
  return '';
}

async function resolveAudio(tmdbId, isTv, season, episode, audio) {
  const playerUrl = BASE + '/player/index.php?id=' + encodeURIComponent(tmdbId) +
    '&audio=' + audio + (isTv ? '&s=' + season + '&e=' + episode : '');
  let cookie = '';
  let res = await fetchTimeout(playerUrl, { headers: { Referer: BASE + '/' } });
  cookie = sessionCookie(res) || cookie;
  if (res.status === 403) {
    // Sessão fria: aquece na home e repete 1x com o cookie.
    try { await res.text(); } catch (_) { /* corpo do bloqueio */ }
    const home = await fetchTimeout(BASE + '/');
    cookie = sessionCookie(home) || cookie;
    try { await home.text(); } catch (_) { /* só o cookie importa */ }
    res = await fetchTimeout(playerUrl, {
      headers: { Referer: BASE + '/', ...(cookie ? { Cookie: cookie } : {}) },
    });
    cookie = sessionCookie(res) || cookie;
  }
  if (res.status === 403) {
    breakerUntil = Date.now() + BREAKER_MS;
    console.error('[Vizer] 403 no player: breaker 30 min');
    return null;
  }
  if (!res.ok) return null;
  const html = await res.text();
  const tok = /sourcesToken["']?\s*[:=]\s*["']([^"']+)["']/.exec(html);
  if (!tok) return null;
  const srcRes = await fetchTimeout(
    BASE + '/player/sources.php?token=' + encodeURIComponent(tok[1]), {
      headers: {
        Referer: playerUrl,
        'X-Requested-With': 'XMLHttpRequest',
        Accept: 'application/json',
        ...(cookie ? { Cookie: cookie } : {}),
      },
    });
  if (!srcRes.ok) return null; // 502 ocasional: faixa cai limpa
  let data = null;
  try { data = await srcRes.json(); } catch (_) { return null; }
  const sources = Array.isArray(data && data.sources) ? data.sources
    : (Array.isArray(data) ? data : []);
  const src = sources.find((s) => s && typeof s.file === 'string' && s.file);
  if (!src) return null;
  return src;
}

// vod-redirect -> URL final assinada (R2, 5 h). Sem Location,
// vale a própria URL do redirect se ela servir mídia.
async function finalMediaUrl(file, cookie) {
  const url = file.startsWith('http') ? file : BASE + (file.startsWith('/') ? file : '/' + file);
  try {
    const res = await fetchTimeout(url, {
      redirect: 'manual',
      headers: { Range: 'bytes=0-0', ...(cookie ? { Cookie: cookie } : {}) },
    });
    const loc = res.headers.get('location');
    try { if (res.body) await res.body.cancel(); } catch (_) { /* ok */ }
    if (loc) return new URL(loc, url).toString();
    if (res.status === 200 || res.status === 206) return url;
  } catch (_) { /* probe decide */ }
  return url;
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  if (!/^\d+$/.test(String(tmdbId || ''))) return [];
  if (Date.now() < breakerUntil) return [];
  const isTv = mediaType === 'tv';
  const s = Number(season) || 1;
  const e = Number(episode) || 1;
  const settled = await Promise.allSettled([
    resolveAudio(tmdbId, isTv, s, e, 'dub'),
    resolveAudio(tmdbId, isTv, s, e, 'leg'),
  ]);
  const out = [];
  let firstError = null;
  for (let i = 0; i < settled.length; i++) {
    const audio = i === 0 ? 'dub' : 'leg';
    const r = settled[i];
    if (r.status === 'rejected') { if (!firstError) firstError = r.reason; continue; }
    const src = r.value;
    if (!src) continue;
    let label;
    let subtitles;
    if (audio === 'dub') {
      label = (info && info.originalLanguage === 'pt') ? 'Original' : 'Dublado';
    } else {
      // v0.9.93 (go Davi): leg sem legenda PT provada entra Original.
      const sub = ptSubtitle(src.subtitle);
      label = sub ? 'Legendado' : 'Original';
      if (sub) subtitles = [{
        url: sub.startsWith('http') ? sub : BASE + (sub.startsWith('/') ? sub : '/' + sub),
        lang: 'pt',
      }];
    }
    const url = await finalMediaUrl(src.file, '');
    const probe = await probeMp4(url, {
      headers: { 'User-Agent': UA },
      cacheKey: 'vizer:' + tmdbId + ':' + (isTv ? s + 'x' + e : 'filme') + ':' + audio,
      timeoutMs: 6000,
    });
    if (!probe.ok) continue;
    out.push({
      name: 'Vizer',
      title: label,
      url,
      quality: probe.quality || '',
      headers: {},
      ...(subtitles ? { subtitles } : {}),
    });
  }
  if (!out.length && firstError && Date.now() >= breakerUntil) throw firstError;
  if (out.length) {
    console.log('[Vizer] tmdb=' + tmdbId + ' ' + out.map((x) => x.title + ' ' + (x.quality || '?')).join(', '));
  }
  return out;
}

module.exports = { getStreams };
module.exports._test = { ptSubtitle };
