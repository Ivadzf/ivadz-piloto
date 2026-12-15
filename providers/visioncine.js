// providers/visioncine.js — provider VisionCine (v0.9.26, 2026-12-12)
//
// Fonte: visioncine.lol (DLE, PT-BR) -> player watch.brstream.cc
// (o mesmo do Cinegratis), HLS direto 720p com áudio PT (faixa "por"
// confirmada na playlist do probe na Render em 2026-12-12).
// Porte do provider do repo de plugins (go do Davi em 2026-12-12;
// cobertura 5/5 séries no teste PLUGINS-COBERTURA.md e probe na
// Render aprovado: Breaking Bad T1E1 cadeia 200, 720p, áudio por).
//
// Filmes: o teste de cobertura deu 0/15, mas era artefato do harness
// (IMDb stubado igual p/ todos). Com IMDb real, Cidade de Deus e
// Matrix retornaram stream da VM em 2026-12-12 — o caminho de filme
// do original funciona, então o provider entra com filmes + séries.
//
// Cadeia (casamento por IMDb ID, sem busca por título — o addon já
// resolveu o IMDb no handler, então nem precisa do TMDB aqui):
//   1. Busca DLE por IMDb: /index.php?do=search&subaction=search
//      &story=<imdb> -> página do título do tipo certo
//      (/ver-filmes-hd-online-gratis/ ou /series-online/).
//   2. Página -> espelhos <span data-link="https://watch.brstream
//      .cc/...">ROTULO</span>; prefere o DUBLADO (o rótulo vira o
//      áudio do cartão; só Legendado -> cartão Legendado).
//   3. Filme: espelho /watch?v=<slug>. Série: espelho /tv/<slug> ->
//      fetch_series_data.php?seriesSlug=<slug> -> video_slug do
//      episódio -> /watch/<slug>.
//   4. Página do player -> JSON do vídeo (uid/md5/id/status) ->
//      master https://watch.brstream.cc/m3u8/<uid>/<md5>/master.txt
//      ?s=1&id=<id>&cache=<status>, direto com Referer do player.
//
// Qualidade lida da playlist (RESOLUTION); sem leitura, sem
// rótulo (v0.9.62 — antes chutava 720p). Master determinístico, mas
// os segmentos carregam token opaco por request (mesmo desenho do
// Cinegratis) — TTL curto no cache por provider (ver index.js).
//
// Falha transitória (rede/429/403/5xx em qualquer etapa) LANÇA p/
// não cachear como vazio (lição FSHD v0.9.25); vazio legítimo
// (busca sem página, sem espelho, episódio inexistente) retorna [].
// Sem login, sem captcha, sem credencial.

const BASE = 'https://visioncine.lol';
const PLAYER = 'https://watch.brstream.cc';
const TIMEOUT_MS = 8000;
// UA de Chrome desktop: com UA mobile simples a página de filme
// toma 403 do Cloudflare (observado no provider original).
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36';

async function fetchTimeout(url, headers) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { headers, signal: controller.signal, redirect: 'follow' });
  } finally {
    clearTimeout(timer);
  }
}

// GET texto; status de erro vira exceção (transitório não cacheia).
async function getText(url, referer, etapa) {
  const res = await fetchTimeout(url, { 'User-Agent': UA, Referer: referer });
  if (!res.ok) throw new Error('VisionCine ' + etapa + ' HTTP ' + res.status);
  return res.text();
}

// Busca DLE por IMDb ID; devolve a página do título do tipo certo
// ou null (vazio legítimo).
async function searchTitlePage(imdbId, isTv) {
  const html = await getText(
    BASE + '/index.php?do=search&subaction=search&story=' + encodeURIComponent(imdbId),
    BASE + '/', 'busca');
  const re = /href="(https:\/\/visioncine\.lol\/(?:ver-filmes-hd-online-gratis|series-online|filmes-online-hd)\/(\d+)-([^"]+?)\.html)"/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    const pageUrl = m[1];
    if (isTv && !pageUrl.includes('/series-online/')) continue;
    if (!isTv && pageUrl.includes('/series-online/')) continue;
    return pageUrl;
  }
  return null;
}

// Espelhos do player na página, com o rótulo de áudio de cada um.
// Prefere DUBLADO; devolve { url, audio } ou null.
function extractMirror(html) {
  const mirrors = [];
  // Espelho é <a ... data-link="...">svg + rótulo</a> (ou span no
  // desenho antigo): captura a URL e o texto até o fechamento.
  const re = /data-link="([^"]+)"[^>]*>([\s\S]{0,600}?)<\/(?:a|span)>/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    if (!/watch\.brstream\.cc/.test(m[1])) continue;
    const label = m[2].replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    mirrors.push({ url: m[1], label });
  }
  if (!mirrors.length) {
    const bare = html.match(/data-link="(https:\/\/watch\.brstream\.cc[^"]+)"/);
    return bare ? { url: bare[1], audio: 'Dublado' } : null;
  }
  const dubbed = mirrors.find((x) => /dublado/i.test(x.label));
  if (dubbed) return { url: dubbed.url, audio: 'Dublado' };
  const subbed = mirrors.find((x) => /legendado/i.test(x.label));
  if (subbed) return { url: subbed.url, audio: 'Legendado' };
  return { url: mirrors[0].url, audio: 'Dublado' };
}

// JSON do vídeo na página do player (uid/md5/id/status).
function extractVideoJson(html) {
  const m = html.match(/\{[^{}]*"md5"\s*:\s*"([a-f0-9]{32})"[^{}]*\}/);
  if (!m) return null;
  let obj = null;
  try { obj = JSON.parse(m[0]); } catch (_) { return null; }
  if (!obj || !obj.uid || !obj.md5 || !obj.id) return null;
  return {
    uid: String(obj.uid), md5: String(obj.md5),
    id: String(obj.id), status: String(obj.status || '1'),
  };
}

// Série: video_slug do episódio; episódio inexistente = null
// (vazio legítimo), erro de rede/status = exceção.
async function getEpisodeSlug(seriesSlug, season, episode) {
  const res = await fetchTimeout(
    PLAYER + '/fetch_series_data.php?seriesSlug=' + encodeURIComponent(seriesSlug),
    { 'User-Agent': UA, Referer: PLAYER + '/tv/' + seriesSlug });
  if (!res.ok) throw new Error('VisionCine episódios HTTP ' + res.status);
  const data = await res.json().catch(() => null);
  const eps = (data && data.seasons && data.seasons[String(season)]) || [];
  const ep = eps.find((x) => String(x.episode_number) === String(episode));
  return ep && ep.video_slug ? String(ep.video_slug) : null;
}

// Qualidade pela maior RESOLUTION do master; falha de leitura não
// derruba a stream (volta null e o cartão usa o declarado).
async function probeQuality(masterUrl, referer) {
  try {
    const res = await fetchTimeout(masterUrl, { 'User-Agent': UA, Referer: referer, Range: 'bytes=0-8191' }); // v0.9.57 banda
    if (!res.ok && res.status !== 206) return null;
    const text = await res.text();
    let best = 0;
    const re = /RESOLUTION=\d+x(\d+)/g;
    let m;
    while ((m = re.exec(text)) !== null) best = Math.max(best, parseInt(m[1], 10) || 0);
    if (best >= 1080) return '1080p';
    if (best >= 720) return '720p';
    if (best >= 480) return '480p';
    if (best > 0) return '360p';
  } catch (_) { /* qualidade declarada cobre */ }
  return null;
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  const imdbId = info && info.imdbId;
  if (!/^tt\d+$/.test(String(imdbId || ''))) return [];
  const isTv = mediaType === 'tv';

  const pageUrl = await searchTitlePage(imdbId, isTv);
  if (!pageUrl) return [];
  const pageHtml = await getText(pageUrl, BASE + '/', 'ficha');
  const mirror = extractMirror(pageHtml);
  if (!mirror) return [];

  let watchUrl;
  const tvMatch = mirror.url.match(/\/tv\/([^/?#]+)/);
  if (tvMatch) {
    const videoSlug = await getEpisodeSlug(
      tvMatch[1], Number(season) || 1, Number(episode) || 1);
    if (!videoSlug) return [];
    watchUrl = PLAYER + '/watch/' + videoSlug;
  } else {
    watchUrl = mirror.url;
  }

  const watchHtml = await getText(watchUrl, pageUrl, 'player');
  const video = extractVideoJson(watchHtml);
  if (!video) return [];
  const masterUrl = PLAYER + '/m3u8/' + video.uid + '/' + video.md5 +
    '/master.txt?s=1&id=' + video.id + '&cache=' + video.status;

  const quality = (await probeQuality(masterUrl, watchUrl)) || ''; // v0.9.62
  return [{
    name: 'VisionCine',
    title: mirror.audio,
    url: masterUrl,
    quality,
    headers: { Referer: watchUrl, 'User-Agent': UA },
  }];
}

module.exports = { getStreams };
