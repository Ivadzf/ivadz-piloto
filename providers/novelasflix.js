// NovelasFlix (novelascdn.link) — novelas BR/mexicanas + reality,
// white-label da mesma família/protocolo do FSHD (ver
// NOVELASFLIX-ANALISE.md; cobertura 11/11 + probe Render aprovados
// em 2026-12-14, go do Davi).
//
// Cadeia (clone do caminho de séries do providers/fshd.js, base
// própria): GET /serie/<tmdb>/<s>/<e> -> data-contentid do capítulo
// -> POST /api/options {content_id, content_type:"2"} -> options
// [{ID,type}] (só type 1 = áudio PT original/dublado; type 2 não
// aparece no catálogo e não é emitido) -> POST /api/players ->
// video_url -> redirect JS p/ player (host efêmero) -> packer JS
// com videoUrl "/hls/<hash>/master.txt" -> HLS direto, segmentos
// exigem Referer do player (proxyHeaders + #video.m3u8, igual FSHD).
//
// Casamento por TMDB direto (novela = série T1, capítulo =
// episódio); fora do catálogo de 213 novelas a página dá 404
// rápido = vazio legítimo []. Qualidade lida do master (atuais
// 720p, clássicas/mexicanas 480p); se o master não validar,
// entrega mesmo assim sem rótulo (v0.9.62; como o FSHD,
// que não descarta stream boa por falha de validação).
// Transitório (429/403/5xx/rede/player) LANÇA p/ não cachear
// vazio; breaker 429 padrão (pausa 10 min, prova meia-aberta),
// estado próprio — o novelascdn tem limite separado do fshd.link.
// TTL 5 min no index.js (video_url de vida curta, igual FSHD).

const BASE = 'https://novelascdn.link';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const FETCH_TIMEOUT_MS = 10000;

const SITE_HEADERS = {
  Accept: 'application/json, text/javascript, */*; q=0.01',
  Origin: BASE,
  'X-Requested-With': 'XMLHttpRequest',
};
const PAGE_HEADERS = {
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
};

function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs || FETCH_TIMEOUT_MS);
  return fetch(url, { signal: controller.signal, ...options })
    .finally(() => clearTimeout(timer));
}

function logStage(stage, status, t0) {
  console.log('[NovelasFlix] ' + stage + '=' + status + ' ' + (Date.now() - t0) + 'ms');
}

async function fetchText(stage, url, headers, timeoutMs) {
  const t0 = Date.now();
  try {
    const res = await fetchWithTimeout(url, { headers: { 'User-Agent': UA, ...headers } }, timeoutMs);
    const text = await res.text();
    logStage(stage, res.status, t0);
    return { status: res.status, text };
  } catch (err) {
    logStage(stage, 'erro-rede', t0);
    throw err;
  }
}

async function fetchJson(stage, url, body, referer, timeoutMs) {
  const t0 = Date.now();
  let res;
  try {
    res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: {
        'User-Agent': UA, 'Content-Type': 'application/json', Referer: referer, ...SITE_HEADERS,
      },
      body: JSON.stringify(body),
    }, timeoutMs);
  } catch (err) {
    logStage(stage, 'erro-rede', t0);
    throw err;
  }
  const text = await res.text();
  logStage(stage, res.status, t0);
  if (res.status !== 200) {
    const err = new Error(`HTTP ${res.status} em ${stage}`);
    err.status = res.status;
    throw err;
  }
  return JSON.parse(text);
}

// --- Packer (Dean Edwards), mesmo unpack determinístico do FSHD ---
function base62(n, a) {
  return (n < a ? '' : base62(Math.floor(n / a), a)) +
    ((n % a) > 35 ? String.fromCharCode((n % a) + 29) : (n % a).toString(36));
}

function unpackPacker(packed, a, count, dict) {
  let p = packed;
  let c = count;
  while (c--) {
    if (dict[c]) {
      p = p.replace(new RegExp('\\b' + base62(c, a) + '\\b', 'g'), () => dict[c]);
    }
  }
  return p;
}

function extractMasterPath(playerHtml, playerUrl) {
  const m = String(playerHtml || '').match(
    /eval\(function\(p,a,c,k,e,d\)\{[\s\S]*?\}\('((?:[^'\\]|\\.)*)',(\d+),(\d+),'((?:[^'\\]|\\.)*)'\.split\('\|'\),0,\{\}\)\)/);
  if (m) {
    try {
      const dict = m[4].split('|');
      const unpacked = unpackPacker(m[1], Number(m[2]), Number(m[3]), dict).replace(/\\+\//g, '/').replace(/\\/g, '');
      const v = unpacked.match(/"videoUrl"\s*:\s*"([^"]+)"/);
      if (v && v[1]) return v[1];
    } catch (_) { /* fallback abaixo */ }
  }
  try {
    const data = new URL(playerUrl).searchParams.get('data');
    if (data) return '/hls/' + data + '/master.txt';
  } catch (_) { /* sem fallback */ }
  return null;
}

function extractContentId(html, season, episode) {
  const h = String(html || '');
  const active = h.match(/<div class="episodeOption active"[^>]*data-contentid="(\d+)"/);
  if (active) return Number(active[1]);
  const seasonBlock = h.match(new RegExp(
    '<div class="episodeSelector[^>]*data-season="' + season + '"[^>]*>([\\s\\S]*?)(?:<div class="episodeSelector|$)'));
  const scope = seasonBlock ? seasonBlock[1] : h;
  const pairs = [...scope.matchAll(/data-contentid="(\d+)"[\s\S]{0,400}?<div class="episodeNum">Episódio (\d+)<\/div>/g)];
  const hit = pairs.find((p) => Number(p[2]) === Number(episode));
  if (hit) return Number(hit[1]);
  const first = scope.match(/data-contentid="(\d+)"/);
  return first ? Number(first[1]) : null;
}

async function resolvePlayer(contentId, pageUrl, option) {
  const pl = await fetchJson('players', BASE + '/api/players',
    { content_info: contentId, content_type: '2', video_id: Number(option.ID) }, pageUrl);
  const videoUrl = pl && typeof pl.video_url === 'string' ? pl.video_url : '';
  if (!/^https?:\/\//.test(videoUrl)) throw new Error('video_url inválido no /api/players');
  const vpage = await fetchText('video', videoUrl, { Referer: pageUrl, ...PAGE_HEADERS });
  if (vpage.status !== 200) throw new Error(`página do vídeo HTTP ${vpage.status}`);
  const redir = vpage.text.match(/window\.location\.href\s*=\s*["']([^"']+)["']/)?.[1] ||
    vpage.text.match(/location\.replace\(["']([^"']+)["']\)/)?.[1];
  if (!redir || !/^https?:\/\//.test(redir)) throw new Error('redirect p/ o player não achado');
  const playerPage = await fetchText('player', redir, { Referer: videoUrl, ...PAGE_HEADERS });
  if (playerPage.status !== 200) throw new Error(`página do player HTTP ${playerPage.status}`);
  const masterPath = extractMasterPath(playerPage.text, redir);
  if (!masterPath) throw new Error('videoUrl não achado na página do player');
  const origin = new URL(redir).origin;
  const rawUrl = masterPath.startsWith('http') ? masterPath : origin + masterPath;
  const masterUrl = new URL(rawUrl.replace(/\\/g, '/')).href;
  return { masterUrl, playerUrl: redir };
}

async function getSeriesStreams(tmdbId, season, episode) {
  const s = Number(season) || 1;
  const e = Number(episode) || 1;
  const pageUrl = `${BASE}/serie/${tmdbId}/${s}/${e}`;
  const page = await fetchText('page', pageUrl, { Referer: BASE + '/', ...PAGE_HEADERS });
  if (page.status === 404) return []; // fora do catálogo: vazio legítimo
  if (page.status !== 200) throw new Error(`página da série HTTP ${page.status}`);
  const contentId = extractContentId(page.text, s, e);
  if (!contentId) return [];
  const opt = await fetchJson('options', BASE + '/api/options',
    { content_id: contentId, content_type: '2' }, pageUrl);
  // v0.9.93 (go Davi): type 1 = áudio PT (Dublado); type 2 entra
  // como Original (sem legenda PT provada, nunca Legendado).
  const options = (Array.isArray(opt.options) ? opt.options : [])
    .filter((o) => [1, 2].includes(Number(o.type)));
  if (!options.length) return [];
  const streams = [];
  const failures = [];
  await Promise.all(options.map(async (option) => {
    try {
      const { masterUrl, playerUrl } = await resolvePlayer(contentId, pageUrl, option);
      let quality = ''; // v0.9.62: master não lido = sem rótulo
      try {
        const master = await fetchText('master', masterUrl, { Referer: playerUrl });
        if (master.status === 200 && master.text.startsWith('#EXTM3U')) {
          const res = master.text.match(/RESOLUTION=\d+x(\d+)/);
          if (res) quality = res[1] + 'p';
        } else {
          console.log('[NovelasFlix] master não validou (HTTP ' + master.status + '), entregando mesmo assim');
        }
      } catch (err) {
        console.log('[NovelasFlix] master falhou (' + (err && err.message ? err.message : err) + '), entregando mesmo assim');
      }
      streams.push({
        name: 'NovelasFlix',
        title: Number(option.type) === 1 ? 'Dublado' : 'Original',
        url: masterUrl + '#video.m3u8',
        quality,
        headers: { 'User-Agent': UA, Referer: playerUrl },
      });
    } catch (err) {
      failures.push(err);
      console.error('[NovelasFlix] opção falhou:', err && err.message ? err.message : err);
    }
  }));
  if (!streams.length && failures.length) throw failures[0];
  return streams;
}

// --- Circuit breaker 429 (padrão FSHD v0.9.27, estado próprio) ---
const BREAKER_PAUSE_MS = 10 * 60 * 1000;
const breaker = { openUntil: 0, probing: false, lastSkipLogAt: 0 };

function is429(err) {
  return !!err && (err.status === 429 || /\b429\b/.test(String(err.message || '')));
}

function breakerGate() {
  const now = Date.now();
  if (now < breaker.openUntil) {
    if (now - breaker.lastSkipLogAt > 60 * 1000) {
      breaker.lastSkipLogAt = now;
      console.log('[NovelasFlix] breaker aberto (429), pulando sem rede por mais ' +
        Math.ceil((breaker.openUntil - now) / 1000) + 's');
    }
    return { allowed: false, probe: false };
  }
  if (breaker.openUntil > 0) {
    if (breaker.probing) return { allowed: false, probe: false };
    breaker.probing = true;
    console.log('[NovelasFlix] breaker meia-aberto: chamada de prova');
    return { allowed: true, probe: true };
  }
  return { allowed: true, probe: false };
}

function breakerTrip() {
  const wasOpen = Date.now() < breaker.openUntil;
  breaker.openUntil = Date.now() + BREAKER_PAUSE_MS;
  breaker.probing = false;
  if (!wasOpen) {
    console.log('[NovelasFlix] breaker ABERTO: 429 da fonte, pausa de ' +
      (BREAKER_PAUSE_MS / 60000) + ' min sem chamar o novelascdn.link');
  }
}

function breakerSuccess(wasProbe) {
  if (wasProbe) console.log('[NovelasFlix] breaker FECHADO: prova passou sem 429');
  breaker.openUntil = 0;
  breaker.probing = false;
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  if (mediaType !== 'tv' || !tmdbId) return [];
  const gate = breakerGate();
  if (!gate.allowed) return [];
  try {
    const streams = await getSeriesStreams(tmdbId, season, episode);
    breakerSuccess(gate.probe);
    return streams;
  } catch (err) {
    if (is429(err)) breakerTrip();
    else if (gate.probe) breaker.probing = false;
    throw err;
  }
}

module.exports = { getStreams };
module.exports._test = { extractContentId, extractMasterPath, unpackPacker, breaker, is429 };
