// providers/netcineprobe.js — PROBE TEMPORARIO Netcine (app)
// (2026-12-22, go Davi). NAO e porte definitivo: injeta cartao
// so nos 3 controles p/ Davi tocar no celular e provar se o
// Nuvio aplica proxyHeaders User-Agent do app na playlist E
// nos segmentos. Remover apos o relato dele (ou virar porte
// com go). Ver MEGACINEMA-NETCINE-EMBEDMOVIES-2026-12-22.md.
//
// Cadeia guest (UA exato do app, sem conta/captcha/VIP):
// ficha -> iframe hlsarchive.php?n=<CODE>&p=zorel -> pagina
// hls.php (HTML) -> <source mpegURL> = playlist .php -> HLS
// VOD, segmentos em host proprio. Medido 2026-12-22: playlist
// e segmento so aceitam UA do app (ExoPlayer/curl = 302/404,
// app UA = 200/206); token nao preso ao IP. Cartao sem
// qualidade (playlist sem RESOLUTION); Dublado/Legendado pelo
// sufixo DUB/LEG do codigo (PT provado por ffprobe/hardsub
// nos controles na analise).

const BASE = 'https://netcineencryptedapp.online';
const APP_UA = 'Mozilla/5.0 (Android Mobile) NetCineApp/2.5';
const TIMEOUT_MS = 9000;

// So os controles do probe: imdb -> caminho da ficha/episodio.
const CONTROLS = {
  tt0317248: '/cidade-de-deus/',
  tt15239678: '/duna-parte-dois/',
  'tt0903747:1:1': '/episode/bb-1x01/',
};

async function fetchText(url, referer) {
  const res = await fetch(url, {
    headers: { 'User-Agent': APP_UA, ...(referer ? { Referer: referer } : {}) },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) return '';
  return res.text();
}

async function getStreams(tmdbId, mediaType, season, episode, info = {}) {
  const key = mediaType === 'series'
    ? `${info.imdbId}:${season}:${episode}` : info.imdbId;
  const path = CONTROLS[key];
  if (!path) return [];
  const pageUrl = BASE + path;
  const page = await fetchText(pageUrl);
  if (!page) return [];
  const codes = [...new Set(
    [...page.matchAll(/hlsarchive\.php\?n=([A-Za-z0-9]+)&(?:amp;)?p=zorel/g)]
      .map((m) => m[1]),
  )];
  const streams = [];
  for (const code of codes.slice(0, 2)) {
    const player = await fetchText(
      `${BASE}/media-player/hlsarchive.php?n=${code}&p=zorel`, pageUrl);
    const hlsPage = (player.match(/https?:\/\/[^"'\s]+hls\.php[^"'\s]+/) || [])[0];
    if (!hlsPage) continue;
    const html = await fetchText(hlsPage.replace(/&amp;/g, '&'), pageUrl);
    const playlist = (html.match(/<source[^>]+type="application\/x-mpegURL"[^>]+src="([^"]+)"/) || [])[1]
      || (html.match(/<source[^>]+src="([^"]+)"[^>]+type="application\/x-mpegURL"/) || [])[1];
    if (!playlist) continue;
    streams.push({
      name: 'Probe Netcine',
      title: /LEG$/i.test(code) ? 'Legendado' : 'Dublado',
      url: playlist.replace(/&amp;/g, '&'),
      quality: '',
      headers: { 'User-Agent': APP_UA, Referer: BASE + '/' },
    });
  }
  return streams;
}

module.exports = { getStreams };
