// providers/oneplayer.js — provider OnePlayer (fonte do Zynner) (v0.9.21, 2026-12-12)
//
// Cadeia provada ao vivo (ZYNNER-ANALISE.md, ONEPLAYER-COBERTURA.md e
// probe na Render em 2026-12-12 — player 200 e MP4 206 do IP da Render):
//
//   Filme:  GET https://oneplayer.site/player/filmes/?i=<imdb>&s=HD4
//   Série:  GET https://oneplayer.site/player/series/?i=<tmdb>&e=<ep>&t=<temp>&s=HD0
//   (UA de navegador + Referer do site parceiro; sem Referer a página
//   redireciona p/ google.com) -> página JW Player com MP4 direto
//   dublado, sem token/assinatura/login, em *.oneplayer.site.
//
// O MP4 é resolvido pela página do player a cada request (o segmento
// fixo do caminho pode rotacionar — nunca embutir a URL final) e
// confirmado com Range bytes=0-0: a biblioteca puxa p/ lançamentos
// (cobertura 2026-12-12: famosos recentes 8/10, clássicos 1/10,
// pouco conhecidos 2/10, séries 2/13) e o arquivo inexistente dá 404 —
// sem a confirmação, o cartão apareceria e quebraria no play. 404 vira
// "sem stream" limpo ([]).
//
// ÁUDIO: a fonte rotula Dublado em todas as opções vistas. QUALIDADE
// desconhecida (FHD4/SHD0 são nomes de servidor, não resolução provada)
// — quality vazio, sem rótulo inventado, como o CNVS.
//
// Sem credencial embutida, sem login, sem captcha, sem proxy: o vídeo
// vai da origem direto pro celular. Host do vídeo fixado na família
// provada (*.oneplayer.site); qualquer outro é descartado (fail-closed).

const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const REFERER = 'http://apps.zynner.site/';
const PLAYER_BASE = 'https://oneplayer.site/player/';
const TIMEOUT_MS = 8000;

async function fetchTimeout(url, headers) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { headers, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  let playerUrl;
  if (mediaType === 'movie') {
    const imdbId = info && info.imdbId;
    if (!imdbId || !/^tt\d+$/.test(imdbId)) return [];
    playerUrl = PLAYER_BASE + 'filmes/?i=' + imdbId + '&s=HD4';
  } else if (mediaType === 'tv') {
    if (!tmdbId || !season || !episode) return [];
    playerUrl = PLAYER_BASE + 'series/?i=' + tmdbId + '&e=' + episode + '&t=' + season + '&s=HD0';
  } else {
    return [];
  }

  const page = await fetchTimeout(playerUrl, { 'User-Agent': UA, Referer: REFERER });
  if (!page.ok) return [];
  const html = await page.text();
  const m = html.match(/https?:\/\/[a-z0-9]+\.oneplayer\.site\/[^"'\s]+\.mp4/i);
  if (!m) return [];
  const url = m[0];

  // Confirma que o arquivo existe (404 = título fora da biblioteca).
  const check = await fetchTimeout(url, { Range: 'bytes=0-0' });
  try { if (check.body) await check.body.cancel(); } catch {}
  if (check.status !== 206 && check.status !== 200) return [];

  return [{ name: 'OnePlayer', title: 'Dublado', url, quality: '', headers: {} }];
}

module.exports = { getStreams };
