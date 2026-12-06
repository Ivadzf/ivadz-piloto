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
//
// FORMATADOR (King Cine): o `title` da stream é montado em 3 linhas para o
// cartão do Nuvio/Stremio mostrar o conteúdo de cara:
//
//   <Provider · qualidade>
//   🎬 <título> (<ano>) [— SxE, p/ séries]
//   🎞️ <Filme|Série> · <áudio>
//
// O `name` continua sendo o nome do provider (é o que o Nuvio usa no cartão).
// Só entram dados que já existem: provider, qualidade e áudio de cada fonte,
// título/ano/tipo vindos do meta (Cinemeta, ou TMDB quando a chave existe).
// Nada é inventado: sem tamanho, sem servidor com nome próprio, sem codec.
// O título vem do meta — sem TMDB_API_KEY ele chega em inglês (Cinemeta),
// com a chave, em PT-BR.

function cleanQuality(s) {
  // O MovieBox põe "1080p · Dublado" no quality; os outros, só "1080p".
  const m = String(s || '').match(/(\d{3,4}p|4K)/i);
  return m ? m[1].replace(/^4k$/i, '2160p') : String(s || '').trim();
}

function streamAudio(s, provider) {
  // MovieBox: language ("Dublado", "Original Audio", "Russian Dub"...).
  // PrimeFlix/VenoPlay: o áudio vem no title ("Dublado"/"Legendado").
  if (s.language) return String(s.language).trim();
  if (provider === 'MovieBox') {
    const m = String(s.title || '').match(/·\s*([^·]+)\s*$/);
    return m ? m[1].trim() : '';
  }
  return String(s.title || '').trim();
}

function formatTitle(s, provider, display) {
  const quality = cleanQuality(s.quality);
  const audio = streamAudio(s, provider);
  const line1 = quality ? provider + ' · ' + quality : provider;

  let line2 = '';
  if (display && display.title) {
    line2 = '🎬 ' + display.title;
    if (display.year) line2 += ' (' + display.year + ')';
    if (display.type === 'series' && display.season && display.episode) {
      line2 += ' — ' + display.season + 'x' + display.episode;
    }
  }

  const kind = display && display.type === 'series' ? 'Série' : 'Filme';
  const line3 = audio ? '🎞️ ' + kind + ' · ' + audio : '🎞️ ' + kind;

  return [line1, line2, line3].filter(Boolean).join('\n');
}

function toStremioStream(s, provider, imdbId, display) {
  if (!s || !s.url) return null;
  const slug = String(provider).toLowerCase().replace(/[^a-z0-9]+/g, '');
  const headers = (s.headers && typeof s.headers === 'object') ? s.headers : {};
  const hasHeaders = Object.keys(headers).length > 0;

  const out = {
    name: provider,
    title: formatTitle(s, provider, display),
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
