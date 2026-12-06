// lib/streams.js — normaliza o formato dos providers (formato do plugin
// Nuvio: {name, title, url, quality, headers, subtitles, ...}) para o
// formato do protocolo Stremio:
//
//   { name, title, url, behaviorHints: { bingeGroup, proxyHeaders }, subtitles }
//
// Headers (ex.: o Referer do PrimeFlix, o Referer/User-Agent/Cookie assinado
// do MovieBox) vão em behaviorHints.proxyHeaders.request — o campo do SDK /
// do protocolo Stremio para headers que o player precisa enviar. O VenoPlay
// NÃO manda Referer (o uqload serve promo com Referer) e devolve headers {}.
// O Cookie do MovieBox é um token assinado de curta duração devolvido pela
// própria API p/ aquele stream, não uma credencial de usuário.

function toStremioStream(s, provider, imdbId) {
  if (!s || !s.url) return null;
  const slug = String(provider).toLowerCase().replace(/[^a-z0-9]+/g, '');
  const quality = s.quality || '';
  // O plugin do MovieBox põe o rótulo completo no title
  // ("MovieBox · 1080p · Dublado"); os outros põem só o áudio no title
  // ("Dublado") e a qualidade no quality.
  let title = s.title || '';
  if (provider === 'MovieBox') {
    title = s.title || [s.quality, s.language].filter(Boolean).join(' · ');
  } else {
    const audio = s.title || s.language || '';
    title = [quality, audio].filter(Boolean).join(' · ') || provider;
  }
  const headers = (s.headers && typeof s.headers === 'object') ? s.headers : {};
  const hasHeaders = Object.keys(headers).length > 0;

  const out = {
    name: provider,
    title: title,
    url: s.url,
    behaviorHints: {
      // Mesmo grupo p/ todos os episódios do mesmo título+provider:
      // é o que permite o "próximo episódio" automático no Stremio.
      bingeGroup: 'ivadz-' + slug + '|' + imdbId,
    },
  };
  if (hasHeaders) out.behaviorHints.proxyHeaders = { request: headers };
  if (Array.isArray(s.subtitles) && s.subtitles.length) {
    out.subtitles = s.subtitles
      .filter((c) => c && c.url)
      .map((c) => ({ url: c.url, lang: c.language || c.lang || 'und' }));
  }
  return out;
}

module.exports = { toStremioStream };
