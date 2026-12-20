const { normalizeNumerals, titleVariants } = require('../lib/numerals');
// DoramasOnline (doramasonline.net) — doramas/séries em PT-BR, sem login,
// sem captcha, sem WebView, sem credencial. Ver VERIFICACAO-NAO-PORTAVEIS.md
// §2 (prova ponta a ponta na VM, 2026-12-08, Pousando no Amor S1E1).
//
// Cadeia (provada ao vivo, Pousando no Amor s1e1, TMDB 94796):
//   1. Busca: GET /?s=<título PT-BR> -> cartão do dorama
//      (/br/series/<slug>/) com título + ano.
//   2. Ficha do dorama -> lista de episódios (`<div class='numerando'>S - E`
//      + link /br/episodio/<slug>-temporada-S-episodio-E/).
//   3. Página do episódio -> opções do player DooPlay
//      (`data-type='tv' data-post='<id>' data-nume='<n>') com o rótulo
//      DUBLADO / LEGENDADO no `<span class='title'>`.
//   4. POST /wp-admin/admin-ajax.php (action=doo_player_ajax, post, nume,
//      type=tv) -> {"embed_url": "hhttps://<host>.booonceivu.shop/?id=...",
//      "type": "sk-api"} — o embed_url vem com UM `h` A MAIS (hhttps://);
//      cortar um `h` antes de usar.
//   5. GET no embed_url corrigido com `Accept: application/json` ->
//      {"status": "success", "midias": [{qualidade, url} x3],
//       "legendas": [{url, label} x15]}. As 3 mídias são HLS (.m3u8 com
//      token `hdnts`, ~7 dias) e os segmentos usam token `hdntl` (~40 h).
//   6. Master validado (#EXTM3U) e a qualidade lida do SPS H.264 do 1º
//      segmento (lib/h264.js, Range de 16 KB (v0.9.58; era 64 KB)) — SD=720p, LD=540p, FD=360p
//      no controle (o rótulo do CDN NÃO é a resolução: "SD" é 720p).
//   7. HLS pelo proxy do addon (lib/proxy.js, provider 'doramasonline'),
//      como o FSHD/Pomfy — o segmento exige UA de navegador (sem UA dá
//      403) e o player não manda UA nos segmentos. Legenda PT (.vtt)
//      DIRETA: o conversor legenda.vtt do booonceivu responde 200
//      text/vtt sem Referer especial (provado: 67.488 B, WEBVTT real).
//
// Fresco por request (fora do cache de 10 min, como WatchPlay/FSHD/
// FilmeFlix/Pomfy/TopFlix): as URLs são tokens assinados por episódio.
// O provider resolve por TÍTULO PT-BR — sem TMDB_API_KEY o título chega
// em inglês pelo Cinemeta ("Crash Landing on You") e a busca não acha
// (a busca do site só casa o título PT-BR); com a chave, funciona.
// Mesma limitação conhecida do TopFlix/FilmeFlix.
//
// DUBLADO — ATENÇÃO: na verificação do mesmo dia (2026-12-08) o segmento 0
// do DUBLADO deu 403 Akamai (gate de IP) e o JSON do booonceivu deu 500 na
// 1ª tentativa; NESTA implementação o teste da VM provou master 200 +
// segmento 0 200 nas 3 qualidades do DUBLADO (SD 733.012 B, LD 510.420 B,
// FD 197.400 B, video/MP2T) — o host da mídia rotacionou
// (hoje: data-limit-c.solo-latino.com; o LEG está em
// delivery-limit.cuevana19.com). Por isso o DUBLADO ENTRA, mas o teste no
// celular/BeamUp continua sendo o decider: se o DUBLADO der 403 lá,
// restringir às opções LEGENDADO (um filtro só, em parsePlayerOptions).
// Retry no JSON do booonceivu (500/502/503) por causa do 500 visto.

const { resolutionFromTs } = require('../lib/h264');
const probeCache = require('../lib/probecache');

const BASE = 'https://doramasonline.net';
const AJAX_URL = BASE + '/wp-admin/admin-ajax.php';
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

// GET/POST com retry nos 500/502/503/504 (o JSON do booonceivu deu 500 na 1ª
// tentativa do DUBLADO nesta implementação — hoje passou no retry).
// `options` são as opções do fetch (headers/method/body).
// Devolve {status, text} ou lança no último erro.
async function fetchTextRetry(url, options, attempts) {
  let lastErr = null;
  for (let i = 0; i < (attempts || JSON_RETRIES); i++) {
    try {
      const res = await fetchTimeout(url, options);
      const text = await res.text();
      if (res.status === 500 || res.status === 502 || res.status === 503 || res.status === 504) {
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
// "Pousando no Amor" == "pousando no amor".
function normalizeTitle(s) { return normalizeNumerals(normalizeTitleRaw(s)); }
function normalizeTitleRaw(s) {
  return String(s || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// Extrai os resultados da busca: {url, title, year} por cartão.
// O cartão é: <div class="title"><a href="/br/series/<slug>/">Título</a>
// </div><div class="meta">...<span class="year">2019</span></div>.
// Só séries (/br/series/) — este provider é doramas/séries só.
function parseSearchResults(html) {
  const out = [];
  const re = /<div class="title"><a href="(https:\/\/doramasonline\.net\/br\/series\/[^"]+\/)">([^<]+)<\/a><\/div>[\s\S]{0,400}?<span class="year">(\d{4})<\/span>/g;
  let m;
  while ((m = re.exec(String(html || ''))) !== null) {
    out.push({ url: m[1], title: m[2].trim(), year: Number(m[3]) || null });
  }
  return out;
}

// Extrai os episódios da ficha: {url, season, episode}.
// <div class='numerando'>1 - 1</div> ... <a href='/br/episodio/.../'>
function parseEpisodes(html) {
  const out = [];
  const re = /<div class='numerando'>(\d+)\s*-\s*(\d+)<\/div>[\s\S]{0,400}?<a href='(https:\/\/doramasonline\.net\/br\/episodio\/[^']+\/)'>/g;
  let m;
  while ((m = re.exec(String(html || ''))) !== null) {
    out.push({ url: m[3], season: Number(m[1]), episode: Number(m[2]) });
  }
  return out;
}

// Extrai as opções do player DooPlay da página do episódio:
// [{post, nume, label}] — label é "DUBLADO" ou "LEGENDADO".
// <li ... class='dooplay_player_option' data-type='tv' data-post='974'
//  data-nume='2'>...<span class='title'>LEGENDADO</span>
function parsePlayerOptions(html) {
  const out = [];
  const re = /data-type='([^']+)'\s+data-post='(\d+)'\s+data-nume='(\d+)'[^>]*>[\s\S]{0,300}?<span class='title'>([^<]+)<\/span>/g;
  let m;
  while ((m = re.exec(String(html || ''))) !== null) {
    out.push({ type: m[1], post: m[2], nume: m[3], label: m[4].trim() });
  }
  return out;
}

// O embed_url do ajax vem com um `h` a mais: "hhttps://...". Cortar um.
// Se já vier certo, não muda nada.
function fixEmbedUrl(u) {
  return String(u || '').replace(/^hhttps:\/\//i, 'https://');
}

// Qualidade pela altura do SPS do 1º segmento (Range de 16 KB (v0.9.58; era 64 KB)).
function qualityFromHeight(h) {
  if (!h || h <= 0) return 'Auto';
  if (h >= 2160) return '2160p';
  if (h >= 1440) return '1440p';
  if (h >= 1080) return '1080p';
  if (h >= 720) return '720p';
  if (h >= 540) return '540p';
  if (h >= 480) return '480p';
  if (h >= 360) return '360p';
  return Math.round(h) + 'p';
}

// Fallback quando o probe do segmento falha: o rótulo do CDN no controle
// (Pousando no Amor, provado pelo SPS do segmento 0): SD=720p, LD=540p,
// FD=360p. O rótulo NÃO é a resolução — "SD" é o melhor (720p).
function qualityFallback(label) {
  const l = String(label || '').trim().toUpperCase();
  if (l === 'SD') return '720p';
  if (l === 'LD') return '540p';
  if (l === 'FD') return '360p';
  if (l === 'HD') return '1080p';
  return 'Auto';
}

// Valida o master (#EXTM3U) e lê a qualidade do SPS do 1º segmento.
// Devolve {quality, segments, masterOk}.
async function probeQuality(masterUrl, referer, cacheKey) {
  try {
    const mres = await fetchTimeout(masterUrl, { headers: { 'User-Agent': UA, Referer: referer } });
    const master = await mres.text();
    if (!mres.ok || !master.startsWith('#EXTM3U')) return { quality: 'Auto', segments: 0, masterOk: false };
    const segLines = master.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#') && /\.ts(\?|$)/i.test(l));
    if (!segLines.length) return { quality: 'Auto', segments: 0, masterOk: true };
    // v0.9.23: qualidade já conhecida — pula o Range de 16 KB (v0.9.58; era 64 KB) (banda).
    const cachedQuality = cacheKey ? probeCache.get(cacheKey) : null;
    if (cachedQuality) return { quality: cachedQuality, segments: segLines.length, masterOk: true };
    const firstSeg = new URL(segLines[0], masterUrl).toString();
    const sres = await fetchTimeout(firstSeg, {
      headers: { 'User-Agent': UA, Referer: masterUrl, Range: 'bytes=0-16383' }, // v0.9.58 banda: era 64 KB; SPS fica nos 1os pacotes TS
    });
    if (!sres.ok && sres.status !== 206) return { quality: 'Auto', segments: segLines.length, masterOk: true };
    const buf = Buffer.from(await sres.arrayBuffer());
    const res = resolutionFromTs(buf);
    const quality = qualityFromHeight(res && res.height);
    if (cacheKey) probeCache.set(cacheKey, quality);
    return { quality, segments: segLines.length, masterOk: true };
  } catch (err) {
    console.error('[DoramaOnline] probe de qualidade falhou:', err && err.message ? err.message : err);
    return { quality: 'Auto', segments: 0, masterOk: false };
  }
}

// Resolve UMA opção de áudio (DUBLADO ou LEGENDADO) de um episódio.
// Devolve [{videoUrl, quality, audio, subtitles}] (uma por mídia SD/LD/FD)
// ou [].
async function resolveOption(episodeUrl, option) {
  const audio = /dublado/i.test(option.label) ? 'Dublado'
    : /legendado/i.test(option.label) ? 'Legendado' : option.label;
  // 1. ajax do DooPlay -> embed_url (com o `h` a mais).
  const body = new URLSearchParams({
    action: 'doo_player_ajax', post: String(option.post), nume: String(option.nume), type: 'tv',
  }).toString();
  const { status, text } = await fetchTextRetry(AJAX_URL, {
    method: 'POST',
    headers: {
      'User-Agent': UA,
      'Content-Type': 'application/x-www-form-urlencoded',
      'X-Requested-With': 'XMLHttpRequest',
      Referer: episodeUrl,
    },
    body,
  });
  void status;
  let ajax = null;
  try { ajax = JSON.parse(text); } catch (_) { /* não-JSON */ }
  if (!ajax || typeof ajax.embed_url !== 'string' || !ajax.embed_url) return [];
  const embedUrl = fixEmbedUrl(ajax.embed_url);
  if (!/^https:\/\//.test(embedUrl)) return [];
  // 2. JSON do booonceivu (Accept: application/json) -> mídias + legendas.
  const { status: bstatus, text: btext } = await fetchTextRetry(embedUrl, {
    headers: { 'User-Agent': UA, Accept: 'application/json', Referer: episodeUrl },
  });
  if (bstatus !== 200) throw new Error(`booonceivu HTTP ${bstatus}`);
  let data = null;
  try { data = JSON.parse(btext); } catch (_) { /* não-JSON */ }
  if (!data || !Array.isArray(data.midias) || !data.midias.length) return [];
  // 3. Legendas PT (.vtt) — só as com label Português; URL direta
  // (o conversor legenda.vtt responde 200 text/vtt sem Referer especial).
  const subs = [];
  const seenSub = new Set();
  for (const leg of Array.isArray(data.legendas) ? data.legendas : []) {
    if (!leg || typeof leg.url !== 'string' || !leg.url) continue;
    if (!/portugu/i.test(String(leg.label || ''))) continue;
    const u = leg.url;
    if (seenSub.has(u)) continue;
    seenSub.add(u);
    subs.push({ url: u, lang: 'pt' });
  }
  // 4. Cada mídia: valida o master + lê a qualidade (probeQuality
  // busca o master com UA + Referer e exige #EXTM3U; mídia que não
  // valida é descartada, não vira stream morta).
  const out = [];
  for (const media of data.midias) {
    if (!media || typeof media.url !== 'string' || !/^https:\/\//.test(media.url)) continue;
    const probe = await probeQuality(media.url, episodeUrl,
      'dorama:' + episodeUrl + ':' + audio + ':' + String(media.qualidade || ''));
    if (!probe.masterOk) continue;
    const quality = probe.quality !== 'Auto' ? probe.quality : qualityFallback(media.qualidade);
    out.push({ videoUrl: media.url, quality, audio, subtitles: subs });
  }
  return out;
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  try {
    // Doramas/séries só — filmes não entram (o site tem filmes, mas sem
    // prova ponta a ponta; o caminho provado é o de episódio).
    if (mediaType !== 'tv') return [];
    const title = info && typeof info.title === 'string' ? info.title.trim() : '';
    const year = info && info.year ? Number(info.year) : null;
    if (!title) return [];
    const s = Number(season) || 1;
    const e = Number(episode) || 1;
    const t0 = Date.now();
    // 1. Busca por título PT-BR.
    const want = normalizeTitle(title);
    let hit = null;
    for (const q of titleVariants(title)) {
      const sres = await fetchTimeout(BASE + '/?s=' + encodeURIComponent(q), {
        headers: { 'User-Agent': UA, Referer: BASE + '/' },
      });
      const searchHtml = await sres.text();
      if (!sres.ok) throw new Error(`busca HTTP ${sres.status}`);
      const results = parseSearchResults(searchHtml);
      hit = results.find((r) => normalizeTitle(r.title) === want && year && r.year === Number(year)) ||
        results.find((r) => normalizeTitle(r.title) === want);
      if (hit) break;
    }
    if (!hit) return [];
    // 2. Ficha -> episódio S/E.
    const fres = await fetchTimeout(hit.url, { headers: { 'User-Agent': UA, Referer: BASE + '/' } });
    const fichaHtml = await fres.text();
    if (!fres.ok) throw new Error(`ficha HTTP ${fres.status}`);
    const eps = parseEpisodes(fichaHtml);
    const ep = eps.find((x) => x.season === s && x.episode === e);
    if (!ep) return [];
    // 3. Página do episódio -> opções do player.
    const eres = await fetchTimeout(ep.url, { headers: { 'User-Agent': UA, Referer: hit.url } });
    const epHtml = await eres.text();
    if (!eres.ok) throw new Error(`episódio HTTP ${eres.status}`);
    const options = parsePlayerOptions(epHtml).filter((o) => o.type === 'tv');
    if (!options.length) return [];
    // 4. Cada opção de áudio (DUBLADO/LEGENDADO) em paralelo.
    const resolved = await Promise.all(options.map(async (o) => {
      try {
        return await resolveOption(ep.url, o);
      } catch (err) {
        console.error(`[DoramaOnline] opção ${o.label} falhou:`, err && err.message ? err.message : err);
        return [];
      }
    }));
    const flat = resolved.flat();
    if (!flat.length) return [];
    // Melhor qualidade primeiro dentro de cada áudio (720p > 540p > 360p);
    // a ordem Dublado -> Legendado é a global (sortStreamsByAudio).
    const rank = (q) => ({ '2160p': 0, '1440p': 1, '1080p': 2, '720p': 3, '540p': 4, '480p': 5, '360p': 6 }[q] ?? 9);
    flat.sort((a, b) => rank(a.quality) - rank(b.quality));
    const streams = flat.map((v) => {
      const stream = {
        name: 'DoramaOnline',
        title: v.audio,
        // Master DIRETO (v0.9.14, corte do proxy): UA + Referer vão
        // em proxyHeaders — o CDN dá 403 sem UA nos segmentos.
        url: v.videoUrl,
        quality: v.quality,
        headers: { 'User-Agent': UA, Referer: ep.url },
      };
      if (v.subtitles && v.subtitles.length) stream.subtitles = v.subtitles;
      return stream;
    });
    console.log(`[DoramaOnline] S${s}E${e} "${title}" ${streams.length} streams` +
      `${streams.some((x) => x.subtitles) ? ' + legenda PT' : ''} em ${Date.now() - t0}ms`);
    return streams;
  } catch (error) {
    console.error('[DoramaOnline] Erro:', error && error.message ? error.message : error);
    return [];
  }
}

module.exports = { getStreams };

// Exportado só para testes em Node (não usado pelo addon).
module.exports._test = { normalizeTitle, parseSearchResults, parseEpisodes, parsePlayerOptions, fixEmbedUrl, qualityFromHeight, qualityFallback };
