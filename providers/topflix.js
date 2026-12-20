const { normalizeNumerals, titleVariants } = require('../lib/numerals');
// TopFlix (topflix.actor) — filmes e séries em PT-BR (Dublado +
// Legendado), API JSON direta, sem login, sem WebView, sem credencial.
// Ver GUIREPO-PROVIDERS-ANALISE.md §5.2 (prova ponta a ponta).
//
// ATENÇÃO — este NÃO é o TopFlix da investigação anterior. O site
// antigo (topflix2.cyou, fontes Superflix/WarezCDN, 419 no start)
// continua fechado e NÃO é este provider. Este é o topflix.actor +
// CDN topflixfilm.live, com API JSON própria — a reversão do NÃO PODE
// ("SuperFlixAPI/TopFlix") foi explícita do Davi em 2026-12-07, SÓ
// para o topflix.actor.
//
// Cadeia (provada ao vivo, Cidade de Deus e Breaking Bad 1x1):
//   1. Busca: POST /index.php?do=search (do=search, subaction=search,
//      story=<título>) -> cartão do título (/filmes/... ou /series/...)
//      com título + ano.
//   2. Página do título -> `itemId = "896"` (CdD) / `"2797"` (BB).
//   3. CDN lido de /templates/common/localcdn.js (hoje
//      https://topflixfilm.live — extraído em runtime, nunca hardcodado).
//   4. GET {cdn}/json?id={itemId}&version={0=Dublado,1=Leg}
//      [&season=S&series=E] -> video_url (.m3u8 relativo), video_subs
//      (.vtt) e a árvore de temporadas/episódios.
//   5. Master .m3u8 validado (#EXTM3U) e a qualidade lida do SPS
//      H.264 do 1º segmento (lib/h264.js, Range de 16 KB (v0.9.58; era 64 KB)) — o master é
//      playlist única, sem variantes nem RESOLUTION.
//
// Fresco por request (fora do cache de 10 min, como WatchPlay/FSHD/
// FilmeFlix/Pomfy): as URLs dos segmentos são assinadas (md5 + expires)
// e expiram em ~3 h. O master funciona até sem Referer, e o segmento 0
// volta 200 video/mp2t com UA padrão e sem Referer — por isso a stream
// vai DIRETA (sem proxy do addon), com os headers em proxyHeaders.
// Retry nos 502 intermitentes do JSON (BB legendado deu 502 em 3 de 4
// tentativas na investigação — hoje passou de primeira, mas o retry
// fica). Se as duas versões devolverem o MESMO video_url (só Dublado
// no título, caso do CdD), sai 1 stream só.
//
// Qualidade varia por título/versão (CdD 720p, BB dub 360p, BB leg
// 720p). Limitação conhecida (igual ao FilmeFlix/PrimeFlix): a busca é
// por título PT-BR — sem TMDB_API_KEY o título chega em inglês pelo
// Cinemeta ("City of God") e a busca não acha; com a chave, funciona.

const { resolutionFromTs } = require('../lib/h264');
const probeCache = require('../lib/probecache');

const BASE = 'https://topflix.actor';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const FETCH_TIMEOUT_MS = 10000;
const JSON_RETRIES = 3;
const RETRY_DELAY_MS = 400;

async function fetchTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs || FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { signal: controller.signal, ...options });
  } finally {
    clearTimeout(timer);
  }
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

// GET com retry nos 502/503/504 (o JSON do TopFlix é intermitente).
// Devolve {status, text} ou lança no último erro.
async function fetchTextRetry(url, headers, attempts) {
  let lastErr = null;
  for (let i = 0; i < (attempts || JSON_RETRIES); i++) {
    try {
      const res = await fetchTimeout(url, { headers });
      const text = await res.text();
      if (res.status === 502 || res.status === 503 || res.status === 504) {
        lastErr = new Error(`HTTP ${res.status} em ${url}`);
        if (i + 1 < (attempts || JSON_RETRIES)) await sleep(RETRY_DELAY_MS);
        continue;
      }
      return { status: res.status, text };
    } catch (err) {
      lastErr = err;
      if (i + 1 < (attempts || JSON_RETRIES)) await sleep(RETRY_DELAY_MS);
    }
  }
  throw lastErr || new Error('fetch falhou em ' + url);
}

// Normaliza título p/ comparar: minúsculas, sem acento, só [a-z0-9 ].
// "Cidade de Deus" == "cidade de deus"; "A Luta Não Para" não bate.
function normalizeTitle(s) { return normalizeNumerals(normalizeTitleRaw(s)); }
function normalizeTitleRaw(s) {
  return String(s || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// Extrai os resultados da busca: {url, title, year, kind} por cartão.
// kind vem do prefixo da URL (/filmes/ -> movie, /series/ -> tv).
function parseSearchResults(html, mediaType) {
  const out = [];
  const wantKind = mediaType === 'tv' ? 'series' : 'filmes';
  const re = /<h3 class="poster__title"><a\s+href="([^"]+)"><span>([^<]+)<\/span><\/a><\/h3>[\s\S]{0,400}?<div class="bslide__meta"><span>(\d{4})<\/span>/g;
  let m;
  while ((m = re.exec(String(html || ''))) !== null) {
    const url = m[1];
    if (!url.startsWith(BASE + '/' + wantKind + '/')) continue;
    out.push({ url, title: m[2].trim(), year: Number(m[3]) || null, kind: wantKind });
  }
  return out;
}

// A árvore do JSON lista os áudios e, por áudio, temporadas/episódios:
// [{title:'Dublado', folder:[{title:'s1', folder:[{title:'e1'}...]}]}].
// Confere se a temporada/episódio pedidos existem em algum áudio.
function treeHasEpisode(tree, season, episode) {
  const wantS = 's' + Number(season);
  const wantE = 'e' + Number(episode);
  const walk = (nodes) => {
    for (const n of Array.isArray(nodes) ? nodes : []) {
      const folders = Array.isArray(n.folder) ? n.folder : [];
      const s = folders.find((f) => String(f.title || '').toLowerCase() === wantS);
      if (s && Array.isArray(s.folder) && s.folder.some((e) => String(e.title || '').toLowerCase() === wantE)) return true;
      if (walk(folders)) return true;
    }
    return false;
  };
  return walk(tree);
}

// CDN do /templates/common/localcdn.js — cache em memória do processo
// (o valor é estável; o processo reinicia a cada deploy).
let cdnCache = null;
async function resolveCdn() {
  if (cdnCache) return cdnCache;
  const res = await fetchTimeout(BASE + '/templates/common/localcdn.js', {
    headers: { 'User-Agent': UA, Referer: BASE + '/' },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`localcdn.js HTTP ${res.status}`);
  const m = text.match(/cdnUrl\s*=\s*"([^"]+)"/);
  if (!m) throw new Error('cdnUrl não achado em localcdn.js');
  cdnCache = m[1].replace(/\/+$/, '');
  return cdnCache;
}

// Qualidade pela altura do SPS do 1º segmento (Range de 16 KB (v0.9.58; era 64 KB)).
function qualityFromHeight(h) {
  if (!h || h <= 0) return 'Auto';
  if (h >= 2160) return '2160p';
  if (h >= 1440) return '1440p';
  if (h >= 1080) return '1080p';
  if (h >= 720) return '720p';
  if (h >= 480) return '480p';
  if (h >= 360) return '360p';
  return Math.round(h) + 'p';
}

async function probeQuality(masterUrl, pageUrl, cacheKey) {
  try {
    // Range: so #EXTM3U + 1o segmento importam; a lista inteira
    // (centenas de segmentos) custava dezenas de KB (v0.9.57).
    const mres = await fetchTimeout(masterUrl, { headers: { 'User-Agent': UA, Referer: pageUrl, Range: 'bytes=0-16383' } });
    const master = await mres.text();
    if (!mres.ok || !master.startsWith('#EXTM3U')) return { quality: 'Auto', segments: 0, masterOk: false };
    const segLines = master.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#') && /\.ts(\?|$)/i.test(l));
    if (!segLines.length) return { quality: 'Auto', segments: 0, masterOk: true };
    // v0.9.23: qualidade já conhecida deste título/versão — pula o
    // Range de 16 KB (v0.9.58; era 64 KB) do 1º segmento (banda da Render). O master acima
    // já validou que a stream está viva.
    const cachedQuality = cacheKey ? probeCache.get(cacheKey) : null;
    if (cachedQuality) return { quality: cachedQuality, segments: segLines.length, masterOk: true };
    const firstSeg = new URL(segLines[0], masterUrl).toString();
    const sres = await fetchTimeout(firstSeg, {
      headers: { 'User-Agent': UA, Referer: pageUrl, Range: 'bytes=0-16383' }, // v0.9.58 banda: era 64 KB; SPS fica nos 1os pacotes TS
    });
    if (!sres.ok && sres.status !== 206) return { quality: 'Auto', segments: segLines.length, masterOk: true };
    const buf = Buffer.from(await sres.arrayBuffer());
    const res = resolutionFromTs(buf);
    const quality = qualityFromHeight(res && res.height);
    if (cacheKey) probeCache.set(cacheKey, quality);
    return { quality, segments: segLines.length, masterOk: true };
  } catch (err) {
    console.error('[TopFlix] probe de qualidade falhou:', err && err.message ? err.message : err);
    return { quality: 'Auto', segments: 0, masterOk: false };
  }
}

// Resolve UMA versão (0=Dublado, 1=Legendado) de um itemId.
// Devolve {videoUrl, subs, audio} ou null.
async function resolveVersion(cdn, itemId, version, mediaType, season, episode, pageUrl) {
  const audio = version === 0 ? 'Dublado' : 'Legendado';
  const qs = new URLSearchParams({ id: String(itemId), version: String(version) });
  if (mediaType === 'tv') {
    qs.set('season', String(Number(season) || 1));
    qs.set('series', String(Number(episode) || 1));
  }
  const { status, text } = await fetchTextRetry(cdn + '/json?' + qs.toString(), {
    'User-Agent': UA, Accept: 'application/json', Referer: pageUrl,
  });
  if (status !== 200) throw new Error(`JSON TopFlix HTTP ${status}`);
  let data = null;
  try { data = JSON.parse(text); } catch (_) { /* não-JSON */ }
  if (!data || typeof data.video_url !== 'string' || !data.video_url) return null;
  // Sanidade: o tipo que o JSON diz tem que bater com o pedido.
  if (data.video_type && ((mediaType === 'tv' && data.video_type !== 'series') ||
      (mediaType !== 'tv' && data.video_type !== 'movie'))) return null;
  if (mediaType === 'tv' && Array.isArray(data.json) &&
      !treeHasEpisode(data.json, season, episode)) return null;
  const videoUrl = new URL(data.video_url, cdn + '/').toString();
  let subs = null;
  if (typeof data.video_subs === 'string' && data.video_subs.trim()) {
    const subUrl = new URL(data.video_subs.trim(), cdn + '/').toString();
    if (/\.(vtt|srt|ass)(\?|$)/i.test(subUrl.split('?')[0])) subs = { url: subUrl, lang: 'pt' };
  }
  return { videoUrl, subs, audio };
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  try {
    const title = info && typeof info.title === 'string' ? info.title.trim() : '';
    const year = info && info.year ? Number(info.year) : null;
    if (!title) return [];
    const t0 = Date.now();
    // 1. Busca por título.
    const want = normalizeTitle(title);
    let hit = null;
    for (const q of titleVariants(title)) {
      const body = new URLSearchParams({
        do: 'search', subaction: 'search', story: q,
        search_start: '0', full_search: '0', result_from: '1',
      }).toString();
      const sres = await fetchTimeout(BASE + '/index.php?do=search', {
        method: 'POST',
        headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded', Referer: BASE + '/' },
        body,
      });
      const searchHtml = await sres.text();
      if (!sres.ok) throw new Error(`busca HTTP ${sres.status}`);
      const results = parseSearchResults(searchHtml, mediaType);
      hit = results.find((r) => normalizeTitle(r.title) === want && year && r.year === Number(year)) ||
        results.find((r) => normalizeTitle(r.title) === want);
      if (hit) break;
    }
    if (!hit) return [];
    // 2. Página do título -> itemId.
    const page = await fetchTimeout(hit.url, { headers: { 'User-Agent': UA, Referer: BASE + '/' } });
    const pageHtml = await page.text();
    if (!page.ok) throw new Error(`página do título HTTP ${page.status}`);
    const itemId = pageHtml.match(/itemId\s*=\s*"(\d+)"/)?.[1];
    if (!itemId) return [];
    // 3. CDN + JSON das duas versões (em paralelo).
    const cdn = await resolveCdn();
    const versions = await Promise.all([0, 1].map(async (v) => {
      try {
        return await resolveVersion(cdn, itemId, v, mediaType, season, episode, hit.url);
      } catch (err) {
        console.error(`[TopFlix] versão ${v} falhou:`, err && err.message ? err.message : err);
        return null;
      }
    }));
    // Dedupe: se as duas versões devolverem o MESMO video_url (só
    // Dublado no título), fica só o Dublado.
    const seen = new Set();
    const uniq = versions.filter(Boolean).filter((v) => {
      if (seen.has(v.videoUrl)) return false;
      seen.add(v.videoUrl);
      return true;
    });
    if (!uniq.length) return [];
    // 4. Valida o master e lê a qualidade de cada versão (em paralelo).
    const probed = await Promise.all(uniq.map(async (v) => {
      const probe = await probeQuality(v.videoUrl, hit.url,
        'topflix:' + itemId + ':' + v.audio + ':' + (mediaType === 'tv' ? (Number(season)||1) + 'x' + (Number(episode)||1) : 'filme'));
      if (!probe.masterOk) return null;
      const stream = {
        name: 'TopFlix',
        title: v.audio,
        url: v.videoUrl,
        quality: probe.quality,
        headers: { 'User-Agent': UA, Referer: hit.url },
      };
      if (v.subs) stream.subtitles = [v.subs];
      console.log(`[TopFlix] ${mediaType === 'tv' ? 'S' + (Number(season) || 1) + 'E' + (Number(episode) || 1) : 'filme'} itemId=${itemId} ${v.audio} ${probe.quality} (${probe.segments} segs)${v.subs ? ' + legenda PT' : ''} em ${Date.now() - t0}ms`);
      return stream;
    }));
    return probed.filter(Boolean);
  } catch (error) {
    console.error('[TopFlix] Erro:', error && error.message ? error.message : error);
    return [];
  }
}

module.exports = { getStreams };

// Exportado só para testes em Node (não usado pelo addon).
module.exports._test = { normalizeTitle, parseSearchResults, treeHasEpisode, qualityFromHeight, resolveCdn, _resetCdn: () => { cdnCache = null; } };
