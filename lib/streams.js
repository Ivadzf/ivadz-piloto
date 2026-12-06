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
// FORMATADOR (King Cine v0.3.0): igual ao BestCine/FenixFlix, o nome em
// destaque no cartão é o do ADDON, não o da fonte. O `name` da stream é
// sempre "👑 King Cine" e o `title` monta as linhas abaixo:
//
//   <qualidade>                  (ex.: 1080p — primeira linha, em destaque)
//   🎬 <título> (<ano>)          (ex.: 🎬 Daredevil (2015))
//   T01•E01                     (só séries, formato igual ao do BestCine)
//   🎞️ <Filme|Série> · <áudio>  (ex.: 🎞️ Série · Dublado)
//   ⚡ Servidor: <fonte>         (ex.: ⚡ Servidor: MovieBox)
//
// O nome da fonte continua aparecendo (última linha), não some. Só entram
// dados que já existem: provider, qualidade e áudio de cada fonte,
// título/ano/tipo vindos do meta (Cinemeta, ou TMDB quando a chave existe).
// Nada é inventado: sem tamanho, sem codec. O título vem do meta — sem
// TMDB_API_KEY ele chega em inglês (Cinemeta), com a chave, em PT-BR.

function cleanQuality(s) {
  // O MovieBox põe "1080p · Dublado" no quality; os outros, só "1080p".
  const m = String(s || '').match(/(\d{3,4}p|4K)/i);
  return m ? m[1].replace(/^4k$/i, '2160p') : String(s || '').trim();
}

function streamAudio(s, provider) {
  // MovieBox: language ("Dublado", "Original Audio", "Russian Dub"...).
  // PrimeFlix: o áudio vem no title ("Dublado"/"Legendado").
  // BRFlix: language vem como "Dublado 720p" / "Legendado 720p".
  let audio = '';
  if (s.language) audio = String(s.language).trim();
  else if (provider === 'MovieBox') {
    const m = String(s.title || '').match(/·\s*([^·]+)\s*$/);
    audio = m ? m[1].trim() : '';
  } else {
    audio = String(s.title || '').trim();
  }
  // A qualidade já está na linha 1 do cartão — tirar o "720p" que alguns
  // providers (BRFlix) colam no fim do áudio, senão sai "Dublado 720p".
  return audio.replace(/\s*(2160p|1440p|1080p|720p|480p|360p|240p|4K)\s*$/i, '').trim();
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function formatTitle(s, provider, display) {
  const quality = cleanQuality(s.quality);
  const audio = streamAudio(s, provider);
  const lines = [];

  // Linha 1: qualidade em destaque (sem ela, o provider como fallback).
  lines.push(quality || provider);

  // Linha 2: título + ano vindos do meta.
  if (display && display.title) {
    let line2 = '🎬 ' + display.title;
    if (display.year) line2 += ' (' + display.year + ')';
    lines.push(line2);
  }

  // Linha 3 (só séries): temporada/episódio no formato T01•E01.
  if (display && display.type === 'series' && display.season && display.episode) {
    lines.push('T' + pad2(display.season) + '•E' + pad2(display.episode));
  }

  // Tipo + áudio.
  const kind = display && display.type === 'series' ? 'Série' : 'Filme';
  lines.push(audio ? '🎞️ ' + kind + ' · ' + audio : '🎞️ ' + kind);

  // Última linha: o servidor/fonte (o nome da fonte não some).
  lines.push('⚡ Servidor: ' + provider);

  return lines.filter(Boolean).join('\n');
}

function toStremioStream(s, provider, imdbId, display) {
  if (!s || !s.url) return null;
  const slug = String(provider).toLowerCase().replace(/[^a-z0-9]+/g, '');
  const headers = (s.headers && typeof s.headers === 'object') ? s.headers : {};
  const hasHeaders = Object.keys(headers).length > 0;

  const out = {
    // Nome em destaque no cartão é o do addon (com a coroa), igual em
    // todas as streams — como o BestCine/FenixFlix fazem com o nome deles.
    name: '👑 King Cine',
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
