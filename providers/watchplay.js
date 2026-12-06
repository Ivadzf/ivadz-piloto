// WatchPlay (watchplay.shop) — site público de streaming (player
// "MyPlayer"), sem login, sem conta, sem credencial. O KingVod é só um
// proxy fino deste site; o que se aproveita aqui é o site público, não
// o código dele. Ver WATCHPLAY-INVESTIGACAO.md.
//
// Cadeia (provada com curl, sem cookie/JS): buscar a página do título,
// que já embute a URL assinada fresca no HTML, e extrair com regex:
//
//   Filme:  GET https://v2.watchplay.shop/movie/<tmdbId>
//   Série:  GET https://v2.watchplay.shop/tvshow/<tmdbId>/<s>/<e>/
//   Página: window.MyPlayerAudio="Dublado" + createMyPlayer({..., url:
//           "https://vid...hclod.qzz.io/.../playlist.m3u8?md5=<22 chars>&expires=<unix>"})
//
// A assinatura é nginx secure_link (md5 + expires, 10 min) e NÃO é
// reproduzível offline (segredo do servidor) — mas não precisa ser: a
// página entrega a URL fresca. Por isso este provider NÃO vai para o
// cache compartilhado de 10 min do piloto (ver index.js): é re-resolvido
// fresco a cada request, senão a URL em cache expira antes do uso (403).
//
// Título inexistente: HTTP 404 ("Filme não encontrado." / "Episódio não
// encontrado.") -> devolve [], sem quebrar o pedido.
//
// Playback: o m3u8 exige User-Agent de navegador + Referer com origem
// https://v2.watchplay.shop (os segmentos só precisam dos mesmos
// headers, sem assinatura). Só dublado PT-BR, só 720p, 1 stream por
// título — provider de fallback, não substituto do MovieBox.

const BASE = 'https://v2.watchplay.shop';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// O site aceita IMDb id e TMDB id na URL; o piloto passa o TMDB id
// (info.tmdbId), que já chega resolvido pelo Cinemeta/TMDB.
function pageUrl(tmdbId, mediaType, season, episode) {
  if (mediaType === 'tv') {
    return BASE + '/tvshow/' + tmdbId + '/' + (Number(season) || 1) + '/' + (Number(episode) || 1) + '/';
  }
  return BASE + '/movie/' + tmdbId;
}

// A URL vem escapada no JS da página (https:\/\/...\/playlist.m3u8?...):
// extrai e desfaz o escape \/ -> /.
function extractStreamUrl(html) {
  const h = String(html || '');
  const m = h.match(/url\s*:\s*"((?:https?:)?\\?\/\\?\/[^"]*?playlist\.m3u8\?md5=[^"\\&]+&expires=\d+)"/);
  if (!m) return null;
  return m[1].replace(/\\\//g, '/');
}

function extractAudio(html) {
  const m = String(html || '').match(/MyPlayerAudio\s*=\s*"([^"]+)"/);
  return m ? m[1].trim() : 'Dublado';
}

async function getStreams(tmdbId, mediaType, season, episode, infoOverride) {
  try {
    if (!tmdbId) return [];
    const url = pageUrl(tmdbId, mediaType, season, episode);
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, Referer: BASE + '/' },
    });
    // 404 = título/episódio não está no site: vazio, sem erro.
    if (!res.ok) return [];
    const html = await res.text();
    const streamUrl = extractStreamUrl(html);
    if (!streamUrl) return [];
    return [{
      name: 'WatchPlay',
      title: extractAudio(html),
      url: streamUrl,
      quality: '720p',
      headers: { 'User-Agent': UA, Referer: url },
    }];
  } catch (error) {
    console.error('[WatchPlay] Erro:', error && error.message ? error.message : error);
    return [];
  }
}

module.exports = { getStreams };

// Exportado só para testes em Node (não usado pelo Nuvio).
module.exports._test = { extractStreamUrl, extractAudio, pageUrl };
