'use strict';
// PROBE TEMPORÁRIA (2026-12-14) — candidatos EN: fprime/Astra, lemovie
// sources 2+3, VidRift. Autorizada pelo Davi só pra provar resolução do
// IP da Render + URL tocando no celular. NÃO é provider: remover esta
// rota (e este arquivo) depois do teste no celular. Ver SITES-EN-ANALISE.md.
// A chave AES do Astra NÃO fica no repo: é extraída do bundle do site
// em runtime (homepage -> chunk Watch -> literal hex de 64 chars) e
// guardada só em memória.
const crypto = require('node:crypto');
const https = require('node:https');

// UA com Chrome/131.0 (sem .0.0): o Astra devolve 403 determinístico
// p/ "Chrome/131.0.0.0" e 200 p/ "Chrome/131.0" — provado da VM
// 2026-12-14 alternando os dois (3x cada).
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/131.0 Safari/537.36';

const TITLES = [
  { key: 'duna2', label: 'Duna 2 (filme)', type: 'movie', tmdb: 693134, title: 'Dune: Part Two', year: 2024 },
  { key: 'bb-s01e01', label: 'Breaking Bad T1E1', type: 'tv', tmdb: 1396, season: 1, episode: 1, title: 'Breaking Bad', year: 2008 },
];

async function timedFetch(url, opts = {}, timeoutMs = 25000) {
  const t0 = Date.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...opts,
      signal: ctrl.signal,
      headers: { 'User-Agent': UA, ...(opts.headers || {}) },
      redirect: 'follow',
    });
    const text = await res.text();
    return { status: res.status, ms: Date.now() - t0, text };
  } catch (e) {
    return { status: 0, ms: Date.now() - t0, text: '', error: String(e && e.message || e) };
  } finally {
    clearTimeout(timer);
  }
}


// GET via https.get com caixa dos headers preservada. O VidRift barra
// o fetch/undici (403 "Embed this page in an iframe") mesmo com os
// mesmos headers; curl e https.get passam. Provado da VM 2026-12-14.
function httpsGet(url, headers, timeoutMs = 25000) {
  return new Promise(resolve => {
    const t0 = Date.now();
    const req = https.get(url, { headers: { 'User-Agent': UA, ...headers }, timeout: timeoutMs }, res => {
      let d = '';
      res.on('data', c => { d += c; });
      res.on('end', () => resolve({ status: res.statusCode, ms: Date.now() - t0, text: d }));
    });
    req.on('timeout', () => { req.destroy(); resolve({ status: 0, ms: Date.now() - t0, text: '', error: 'timeout' }); });
    req.on('error', e => resolve({ status: 0, ms: Date.now() - t0, text: '', error: e.message }));
  });
}

// Qualidade declarada na master playlist (maior RESOLUTION) + status.
async function probePlaylist(url) {
  // httpsGet (não undici): o host lookup do Astra fecha p/ fetch e p/
  // IP diferente do que resolveu — erro detalhado ajuda a distinguir.
  const r = await httpsGet(url, { Accept: '*/*', Referer: 'https://fprime.at/' }, 15000);
  const heights = [...r.text.matchAll(/RESOLUTION=\d+x(\d+)/g)].map(m => Number(m[1]));
  const bandwidths = [...r.text.matchAll(/BANDWIDTH=(\d+)/g)].map(m => Number(m[1]));
  return {
    playlistStatus: r.status,
    playlistMs: r.ms,
    isPlaylist: r.text.includes('#EXTM3U'),
    maxHeight: heights.length ? Math.max(...heights) : null,
    maxBandwidthKbps: bandwidths.length ? Math.round(Math.max(...bandwidths) / 1000) : null,
    ...(r.error ? { playlistError: r.error } : {}),
  };
}

// ---- fprime / Astra -------------------------------------------------
let astraKeyCache = null; // { keys: [hex...], ms }
async function astraKeys() {
  if (astraKeyCache) return astraKeyCache;
  const t0 = Date.now();
  const home = await timedFetch('https://fprime.at/');
  const indexAsset = (home.text.match(/assets\/index-[A-Za-z0-9_-]+\.js/) || [])[0];
  if (!indexAsset) throw new Error('bundle index não encontrado na homepage (HTTP ' + home.status + ')');
  const index = await timedFetch('https://fprime.at/' + indexAsset);
  const watchAsset = (index.text.match(/assets\/Watch-[A-Za-z0-9_-]+\.js/) || [])[0];
  if (!watchAsset) throw new Error('chunk Watch não encontrado no bundle index');
  const watch = await timedFetch('https://fprime.at/' + watchAsset, {}, 30000);
  const keys = [...new Set([...watch.text.matchAll(/"([0-9a-f]{64})"/g)].map(m => m[1]))];
  if (!keys.length) throw new Error('nenhum literal hex de 64 chars no chunk Watch');
  astraKeyCache = { keys, ms: Date.now() - t0 };
  return astraKeyCache;
}

function astraDecrypt(payloadHex, keys) {
  const buf = Buffer.from(payloadHex, 'hex');
  const iv = buf.subarray(0, 12);
  const ct = buf.subarray(12, -16);
  const tag = buf.subarray(-16);
  for (const k of keys) {
    try {
      const d = crypto.createDecipheriv('aes-256-gcm', Buffer.from(k, 'hex'), iv);
      d.setAuthTag(tag);
      return Buffer.concat([d.update(ct), d.final()]).toString('utf8');
    } catch { /* tenta a próxima candidata */ }
  }
  throw new Error('decifra AES-GCM falhou com ' + keys.length + ' chave(s) candidata(s)');
}

async function probeFprime(t) {
  const out = { candidate: 'fprime-astra', title: t.key };
  const { keys, ms: keyMs } = await astraKeys();
  out.keyExtractMs = keyMs;
  const qs = t.type === 'movie'
    ? `tmdbId=${t.tmdb}&type=movie`
    : `tmdbId=${t.tmdb}&type=tv&seasonId=${t.season}&episodeId=${t.episode}`;
  let r = await timedFetch('https://serverone.insidethisplaceiswarm.cc/astra?' + qs);
  out.attempts = 1;
  if (r.status === 403 || r.status === 502) {
    await new Promise(res => setTimeout(res, 3000));
    r = await timedFetch('https://serverone.insidethisplaceiswarm.cc/astra?' + qs);
    out.attempts = 2;
  }
  out.status = r.status;
  out.resolveMs = r.ms;
  if (r.error) { out.error = r.error; return out; }
  let url = null;
  try {
    const j = JSON.parse(r.text);
    const enc = j && j.sources && j.sources.Astra && j.sources.Astra.url;
    if (enc && enc.startsWith('as_')) url = astraDecrypt(enc.slice(3), keys);
    else if (enc) url = enc;
    out.declaredLabel = j && j.sources && j.sources.Astra && j.sources.Astra.label;
  } catch (e) {
    out.error = 'parse/decifra: ' + e.message;
    out.bodyHead = r.text.slice(0, 200);
    return out;
  }
  out.streamUrl = url;
  if (url) Object.assign(out, await probePlaylist(url));
  const subUrl = t.type === 'movie'
    ? `https://sub.vdrk.site/v1/movie/${t.tmdb}`
    : `https://sub.vdrk.site/v1/tv/${t.tmdb}/${t.season}/${t.episode}`;
  const s = await timedFetch(subUrl, {}, 15000);
  out.subtitlesStatus = s.status;
  try {
    const arr = JSON.parse(s.text);
    out.ptSubtitles = arr
      .filter(x => /portuguese/i.test(x.label || ''))
      .map(x => ({ label: x.label, url: x.file }));
  } catch { out.ptSubtitles = []; out.subtitlesBodyHead = s.text.slice(0, 200); }
  return out;
}

// ---- lemovie sources 2+3 --------------------------------------------
async function probeLemovieSource(t, n) {
  const path = t.type === 'movie'
    ? `/source${n}/movie/${t.tmdb}`
    : `/source${n}/tv/${t.tmdb}/${t.season}/${t.episode}`;
  const url = `https://segments${n}.lemovie.site${path}` +
    `?title=${encodeURIComponent(t.title)}&year=${t.year}&format=png`;
  const r = await timedFetch(url, {}, 30000);
  const out = { source: n, status: r.status, resolveMs: r.ms };
  if (r.error) { out.error = r.error; return out; }
  try {
    const j = JSON.parse(r.text);
    out.streamUrl = j.url || null;
    out.captionsTotal = Array.isArray(j.captions) ? j.captions.length : 0;
    out.ptSubtitles = (j.captions || [])
      .filter(c => /^(pt|por|pob)/i.test(c.language || c.label || ''))
      .map(c => ({ label: c.label, language: c.language, url: c.url }));
  } catch (e) {
    out.error = 'parse: ' + e.message;
    out.bodyHead = r.text.slice(0, 200);
    return out;
  }
  if (out.streamUrl) Object.assign(out, await probePlaylist(out.streamUrl));
  return out;
}

async function probeLemovie(t) {
  const t0 = Date.now();
  const sources = await Promise.all([probeLemovieSource(t, 2), probeLemovieSource(t, 3)]);
  return { candidate: 'lemovie', title: t.key, parallelMs: Date.now() - t0, sources };
}

// ---- VidRift ---------------------------------------------------------
async function probeVidrift(t) {
  const out = { candidate: 'vidrift', title: t.key };
  const path = t.type === 'movie'
    ? `/embed/movie/${t.tmdb}`
    : `/embed/tv/${t.tmdb}/${t.season}/${t.episode}`;
  const r = await httpsGet('https://embed.vidrift.net' + path, {
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
    Referer: `https://sweetfox.st/watch/${t.type}/${t.tmdb}`,
    'sec-fetch-dest': 'iframe',
    'sec-fetch-mode': 'navigate',
    'sec-fetch-site': 'cross-site',
  }, 30000);
  out.status = r.status;
  out.resolveMs = r.ms;
  if (r.error) { out.error = r.error; return out; }
  if (r.status !== 200) { out.bodyHead = r.text.slice(0, 200); return out; }
  const m = r.text.match(/bigbangUrl"\s*:\s*"([^"]+)"/) ||
            r.text.match(/bigbangUrl\s*=\s*"([^"]+)"/);
  out.streamUrl = m ? m[1].replace(/\\\//g, '/') : null;
  const sm = r.text.match(/subtitleTracks\s*=\s*(\[[\s\S]*?\]);/);
  out.ptSubtitles = [];
  if (sm) {
    try {
      const arr = JSON.parse(sm[1]);
      out.subtitlesTotal = arr.length;
      out.ptSubtitles = arr
        .filter(x => /portuguese/i.test(x.label || '') || /^(pt|por|pob)/i.test(x.lang || ''))
        .map(x => ({
          label: x.label, lang: x.lang,
          url: x.url && x.url.startsWith('/') ? 'https://embed.vidrift.net' + x.url : x.url,
        }));
    } catch (e) { out.subtitlesError = e.message; }
  }
  if (out.streamUrl) Object.assign(out, await probePlaylist(out.streamUrl));
  return out;
}

async function serveProbeEn(req, res) {
  const t0 = Date.now();
  const results = [];
  for (const t of TITLES) {
    for (const fn of [probeFprime, probeLemovie, probeVidrift]) {
      results.push(await fn(t).catch(e => ({
        candidate: fn.name.replace('probe', '').toLowerCase(), title: t.key, error: e.message,
      })));
    }
  }
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify({
    probe: 'en-candidates',
    note: 'rota temporária — remover depois do teste no celular',
    totalMs: Date.now() - t0,
    results,
  }, null, 2));
}

module.exports = { serveProbeEn };
