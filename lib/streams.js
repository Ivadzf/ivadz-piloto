// UA de navegador genérico (o mesmo do MovieBox H5) — fallback de
// playback (v0.4.1): stream sem headers próprios ganha esse UA em
// proxyHeaders, senão o player busca com o UA padrão do ExoPlayer e
// hosts com proteção de bot (Cloudflare) devolvem HTML 403 onde o
// player esperava #EXTM3U (erro visto no AOTV no BRFlix, Dexter T2E3).
const BROWSER_UA =
  'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Mobile Safari/537.36';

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
// O nome da stream carrega a qualidade (estilo FenixFlix): "👑 King Cine
// 720p" — por isso o `title` NÃO repete a qualidade na primeira linha.
//   🎬 <título> (<ano>)          (ex.: 🎬 Daredevil (2015))
//   T01•E01                     (só séries, formato igual ao do BestCine)
//   🎞️ <Filme|Série> · <bandeira> <áudio>  (ex.: 🎞️ Série · 🇧🇷 Dublado;
//      Legendado/Original levam a bandeira do idioma ORIGINAL do conteúdo
//      — ex.: 🎞️ Filme · 🇺🇸 Legendado, estilo BestCine; Dual Áudio leva
//      as duas — ex.: 🎞️ Série · 🇧🇷🇺🇸 Dual Áudio, estilo FenixFlix)
//   ⚡ Servidor: <fonte>         (ex.: ⚡ Servidor: MovieBox)
//
// O nome da fonte continua aparecendo (última linha), não some. Só entram
// dados que já existem: provider, qualidade e áudio de cada fonte,
// título/ano/tipo vindos do meta (Cinemeta, ou TMDB quando a chave existe).
// Nada é inventado: sem tamanho, sem codec. O título vem do meta — sem
// TMDB_API_KEY ele chega em inglês (Cinemeta), com a chave, em PT-BR.


// Codinomes de exibicao (v0.9.83, pedido do Davi; v0.9.115 colisoes
// dos desativados corrigidas: RedeFlix Nefrita, MegaEmbed Almandina,
// FilmeFlix Crisocola, PobreFlixDirect Pedra-da-Lua — ativos intactos): fontes com nome
// obviamente de site/servico aparecem no cartao com codinome;
// nomes genericos ficam. Interno (jobs, cache, logs, bingeGroup)
// continua com o nome real — so a linha "Servidor:" muda.
const DISPLAY_NAMES = {
  MovieBox: 'Safira', PrimeFlix: 'Rubi', BRFlix: 'Esmeralda',
  CineAgora: 'Topázio', EmbedMovies: 'Ônix', RedeFlix: 'Nefrita',
  PobreFlixDirect: 'Pedra-da-Lua', WatchPlay: 'Quartzo', FSHD: 'Ametista',
  FilmeFlix: 'Crisocola', Pomfy: 'Coral', TopFlix: 'Âmbar',
  TopFilmes: 'Marfim', Seudorama: 'Ébano', DoramaOnline: 'Prata',
  Kairou: 'Bronze', HypeFlixVIP: 'Cobre',
  RedeCanaisBuilders: 'Cristal', Cinegratis: 'Pérola',
  MegaFilmesHD50: 'Diamante', MegaEmbed: 'Almandina', CNVS: 'Lápis',
  OnePlayer: 'Ágata', Seekee: 'Jaspe', VisionCine: 'Hematita',
  frameXTV: 'Obsidiana', PtFilmes: 'Sodalita', GoodVideos: 'Citrino',
  ZappTV: 'Fluorita', AnimesOnline: 'Malaquita',
  Otakulogia: 'Turmalina', Animy: 'Berilo', NovelasFlix: 'Espinela',
  ZAYRO: 'Alexandrita', LikePlay: 'Morganita', AnimeZeY: 'Kunzita',
  Homura: 'Tanzanita', BetterAnime: 'Rodolita', AnimesFHD: 'Iolita',
  SeeYou: 'Zircônia', SuperAnimes: 'Peridoto', Vizer: 'Cianita',
  Overflix: 'Amazonita', Lemovie: 'Labradorita', VidRift: 'Aventurina',
  Multicanais: 'Calcita', AniBunker: 'Selenita', PowerSinema: 'Cornalina', Anikoto: 'Apatita', Punkflix: 'Granada', VidBolt: 'Jade', Netcine: 'Turquesa', AnimeFire: 'Opala', AnimesDigital: 'Citrina',
};
function displayName(provider) {
  return DISPLAY_NAMES[provider] || provider;
}

// Nome generico do servidor interno do provider (v0.9.119, go
// Davi: servidores VidRift Orion/Titan/Atlas/BigBang sao nomes
// genericos, nao sites separados — vao no cartao como
// "Aventurina · Orion"). Allowlist estrita: so letras/espaco,
// teto curto; qualquer outra coisa e ignorada.
function serverSuffix(s) {
  const raw = String((s && s.serverName) || '').trim();
  return /^[A-Za-z][A-Za-z ]{0,19}$/.test(raw) ? ' · ' + raw : '';
}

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

// Bandeira do idioma do áudio (v0.9.1, ideia do Davi, com o refinamento
// dele: Legendado leva a bandeira do idioma ORIGINAL, estilo BestCine).
// Dublado é sempre 🇧🇷 (o dublado é PT-BR). Legendado e Original levam a
// bandeira do idioma original do conteúdo (display.originalLanguage, do
// TMDB quando a chave existe — sem ela, cai em 🇺🇸, o caso mais comum).
// Outros idiomas, pela palavra do rótulo ("Hindi Dub" → 🇮🇳...). Sem
// idioma conhecido, sem bandeira.
const LANG_FLAGS = {
  pt: '🇧🇷', en: '🇺🇸', es: '🇪🇸', fr: '🇫🇷', de: '🇩🇪', it: '🇮🇹',
  ja: '🇯🇵', ko: '🇰🇷', zh: '🇨🇳', hi: '🇮🇳', ru: '🇷🇺', tr: '🇹🇷',
};
const WORD_FLAGS = [
  [/portugu[eê]s|dublado/, '🇧🇷'],
  [/hindi|hindu/, '🇮🇳'],
  [/russian|russo/, '🇷🇺'],
  [/spanish|espanhol|castellano/, '🇪🇸'],
  [/french|franc[eê]s/, '🇫🇷'],
  [/german|alem[aã]o/, '🇩🇪'],
  [/italian|italiano/, '🇮🇹'],
  [/japanese|japon[eê]s/, '🇯🇵'],
  [/korean|coreano/, '🇰🇷'],
  [/chinese|chin[eê]s|mandarin/, '🇨🇳'],
  [/turkish|turco/, '🇹🇷'],
  [/english|ingl[eê]s|dubbed/, '🇺🇸'],
];
function audioFlag(audio, display) {
  const a = String(audio || '').toLowerCase();
  if (!a) return '';
  // Dual Áudio (v0.9.54, decisão do Davi, modelo FenixFlix): faixa PT
  // + faixa original no mesmo arquivo -> bandeira PT + bandeira do
  // idioma original (🇧🇷🇺🇸 no caso comum). Conteúdo já em PT não
  // duplica a bandeira; sem idioma conhecido, original cai em 🇺🇸.
  if (/dual/.test(a)) {
    // Dual SEM PT com idiomas declarados (v0.9.100, Punkflix
    // "Dual Áudio (Inglês/Hindi)"): bandeiras dos idiomas do
    // parêntese, sem 🇧🇷 — não é dual PT.
    const paren = a.match(/\(([^)]+)\)/);
    if (paren && !/portugu[eê]s/.test(paren[1])) {
      const flags = [];
      for (const part of paren[1].split('/')) {
        for (const [re, flag] of WORD_FLAGS) {
          if (re.test(part.trim())) { if (!flags.includes(flag)) flags.push(flag); break; }
        }
      }
      if (flags.length) return flags.join('');
    }
    const lang = display && display.originalLanguage;
    const orig = (lang && LANG_FLAGS[String(lang).toLowerCase()]) || '🇺🇸';
    return orig === '🇧🇷' ? '🇧🇷' : '🇧🇷' + orig;
  }
  for (const [re, flag] of WORD_FLAGS) if (re.test(a)) return flag;
  if (/legendado|legenda|subbed|original/.test(a)) {
    const lang = display && display.originalLanguage;
    return (lang && LANG_FLAGS[String(lang).toLowerCase()]) || '🇺🇸';
  }
  return '';
}

function formatTitle(s, provider, display) {
  const rawAudio = streamAudio(s, provider);
  // Tipo canônico 'dual' (v0.9.54): provider emite language/title
  // 'dual' (AnimeZeY, PrimeFlix) ou já rotulado "Dual Áudio"/
  // "Dual-Audio" (CineAgora) — o cartão normaliza p/ "Dual Áudio".
  // Dual com idiomas declarados (v0.9.100, Punkflix) mantém o
  // parêntese: é dual sem PT, não normaliza p/ o dual PT.
  const audio = /dual/i.test(rawAudio) && !/\(/.test(rawAudio) ? 'Dual Áudio' : rawAudio;
  const flag = audioFlag(audio, display);
  const lines = [];

  // Sem linha de qualidade aqui: ela já vai no nome da stream
  // ("👑 King Cine 720p", estilo FenixFlix) — não repetir.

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

  // Tipo + áudio (com a bandeira do idioma).
  const kind = display && display.type === 'series' ? 'Série' : 'Filme';
  const audioLabel = audio ? (flag ? flag + ' ' + audio : audio) : '';
  lines.push(audioLabel ? '🎞️ ' + kind + ' · ' + audioLabel : '🎞️ ' + kind);

  // Linha opcional de metadados do provider (v0.9.53, AnimeZeY:
  // "3.53 GB · MKV · H.264 · PT-BR"). O "Best match" do Nuvio lê
  // tamanho/codec/idioma do texto do cartão (é assim que ele
  // ranqueia os cartões do Saimuel); sem a linha, o cartão caía
  // junto dos Original/Legendado mesmo sendo Dublado. Uma linha
  // só, teto de tamanho — provider não monta cartão livre.
  const detail = String(s.detail || '').replace(/\s*\n\s*/g, ' ').trim().slice(0, 80);
  if (detail) lines.push('💾 ' + detail);

  // Última linha: o servidor/fonte (o nome da fonte não some).
  lines.push('⚡ Servidor: ' + displayName(provider) + serverSuffix(s));

  return lines.filter(Boolean).join('\n');
}

// Ordem de áudio (v0.4.1, ideia do Davi): Dublado primeiro, depois
// Legendado, depois Original, por último outros idiomas ("Hindi Dub",
// "Russian Dub"...). Dual Áudio (v0.9.54) ordena JUNTO dos dublados
// (mesmo grupo, qualidade dentro) — tem faixa PT, decisão do Davi.
// Classifica pelo áudio da linha "🎞️ <tipo> · <áudio>"
// do cartão — sem inventar dado novo. "Dub" sozinho NÃO conta como
// Dublado (senão "Hindi Dub" iria para o topo); só "Dublado"/"Dubbed".
// Dual PT (v0.9.54) ordena junto dos dublados; dual SEM PT com
// idiomas declarados (v0.9.100, Punkflix "Dual Áudio
// (Inglês/Hindi)", bandeiras sem 🇧🇷) ordena com os Original —
// tem faixa original, mas não é dublado PT. O cartão dual PT
// sempre leva 🇧🇷 (audioFlag), é o marcador.
function isDualPt(audio) {
  return /dual/.test(audio) && (/🇧🇷/.test(audio) || /portugu[eê]s/.test(audio));
}
function isDualNonPt(audio) {
  return /dual/.test(audio) && !isDualPt(audio);
}

function audioRank(title) {
  const m = String(title || '').match(/🎞️[^\n]*·\s*([^\n]+)/);
  const audio = (m ? m[1] : '').trim().toLowerCase();
  if (isDualPt(audio) || /dublado|dubbed|portugu[eê]s/.test(audio)) return 0;
  if (/legendado|subbed|legenda/.test(audio)) return 1;
  if (/original/.test(audio) || isDualNonPt(audio)) return 2;
  return 3;
}

// Valor numérico da qualidade a partir do nome do cartão
// ("👑 King Cine 1080p" → 1080, "👑 King Cine 4K" → 2160).
// Sem qualidade conhecida → -1 (por último dentro do grupo).
function qualityValue(name) {
  const n = String(name || '');
  if (/4K\s*$/.test(n)) return 2160;
  const m = n.match(/(\d+)\s*p\s*$/);
  return m ? parseInt(m[1], 10) : -1;
}

// Rank do idioma EFETIVO do áudio (v0.9.2): o que manda é o idioma que
// o usuário vai ouvir. Dublado é sempre PT-BR. Original e Legendado
// usam o idioma original do conteúdo (display.originalLanguage, do TMDB
// quando a chave existe): num filme brasileiro (pt), o áudio original JÁ
// é PT-BR — Dublado e Original são o mesmo idioma e caem no mesmo grupo.
// Sem idioma conhecido (null), cai no comportamento antigo (Dublado →
// Legendado → Original).
function effectiveAudioRank(title, originalLanguage) {
  const m = String(title || '').match(/🎞️[^\n]*·\s*([^\n]+)/);
  const audio = (m ? m[1] : '').trim().toLowerCase();
  // Dual Áudio PT tem faixa PT -> idioma efetivo PT-BR, grupo do
  // Dublado (v0.9.54), independente do idioma original. Dual sem
  // PT (v0.9.100) cai no grupo Original, nunca no dos dublados.
  const isDub = isDualPt(audio) || /dublado|dubbed|portugu[eê]s/.test(audio);
  const isLeg = /legendado|subbed|legenda/.test(audio);
  const isOrig = /original/.test(audio) || isDualNonPt(audio);
  if (originalLanguage == null) {
    if (isDub) return 0;
    if (isLeg) return 1;
    if (isOrig) return 2;
    return 3;
  }
  const isPT = /^pt(-br)?$/i.test(String(originalLanguage).trim());
  if (isDub) return 0;
  if (isLeg) return isPT ? 0 : 1;
  if (isOrig) return isPT ? 0 : 2;
  return 3;
}

// Ordenação (v0.9.2, ideia do Davi): áudio primeiro, qualidade dentro.
// 1º idioma efetivo do áudio (PT-BR primeiro — Dublado sempre, e
// Original/Legendado quando o conteúdo já é em PT-BR); 2º qualidade
// decrescente (1080p antes de 720p, 4K no topo); 3º a ordem antiga de
// áudio (Dublado antes de Legendado antes de Original); por último a
// ordem original da lista (sort estável). O `display` (com
// originalLanguage) existe nos dois ramos do handler — cache quente e
// frio — e chega aqui como 2º argumento.
function sortStreamsByAudio(streams, display) {
  const originalLanguage = display && display.originalLanguage;
  return streams.slice().sort((a, b) => {
    const ra = effectiveAudioRank(a.title, originalLanguage);
    const rb = effectiveAudioRank(b.title, originalLanguage);
    if (ra !== rb) return ra - rb;
    // _sortQuality (v0.9.53): provider pode rebaixar a própria
    // stream na ordenação sem mudar o rótulo do cartão — AnimeZeY
    // 2160p HEVC vale 1079 (abaixo de 1080p: decoder/peso; o 4K
    // não rodou no celular do Davi). Campo interno: o handler
    // tira antes de responder (cache guarda o objeto com ele).
    const qa = typeof a._sortQuality === 'number' ? a._sortQuality : qualityValue(a.name);
    const qb = typeof b._sortQuality === 'number' ? b._sortQuality : qualityValue(b.name);
    if (qa !== qb) return qb - qa;
    const oa = audioRank(a.title);
    const ob = audioRank(b.title);
    if (oa !== ob) return oa - ob;
    return 0;
  });
}

function toStremioStream(s, provider, imdbId, display) {
  if (!s || !s.url) return null;
  const slug = String(provider).toLowerCase().replace(/[^a-z0-9]+/g, '');
  // Headers do provider (Referer/UA/Cookie). Sem headers, o fallback é o
  // UA de navegador — nunca deixar uma stream sem proxyHeaders (ver
  // BROWSER_UA acima). O Referer continua sendo do provider, quando há.
  const headers = (s.headers && typeof s.headers === 'object') ? { ...s.headers } : {};
  if (!headers['User-Agent'] && !headers['user-agent']) {
    headers['User-Agent'] = BROWSER_UA;
  }

  // Qualidade no nome (estilo FenixFlix): "👑 King Cine 720p" / "👑 King Cine 4K".
  // Só entra se for uma resolução conhecida (nunca um rótulo solto como "Auto").
  const q = cleanQuality(s.quality);
  const nameQuality = /^(1440p|1080p|720p|480p|360p|240p)$/i.test(q) ? q
    : q === '2160p' ? '4K' : '';
  const out = {
    // Nome em destaque no cartão é o do addon (com a coroa), igual em
    // todas as streams — como o BestCine/FenixFlix fazem com o nome deles.
    name: nameQuality ? '👑 King Cine ' + nameQuality : '👑 King Cine',
    title: formatTitle(s, provider, display),
    url: s.url,
    // v0.9.28: espelho dos headers no campo `headers` (formato do
    // plugin Nuvio), além do proxyHeaders do protocolo. Motivo: o
    // FSHD é o único provider ativo cujos segmentos EXIGEM Referer
    // (os outros respondem sem — medido em 2026-12-12), e no Nuvio
    // a stream dele tocava só ~10 s, sinal de que o Referer do
    // proxyHeaders não estava chegando aos segmentos. Cliente que
    // não conhece o campo ignora; o proxyHeaders continua igual.
    headers,
    behaviorHints: {
      // Mesmo grupo p/ todos os episódios do mesmo título+provider:
      // é o que permite o "próximo episódio" automático no Stremio.
      bingeGroup: 'ivadz-' + slug + '|' + imdbId,
      // Toda stream sai com proxyHeaders (headers do provider, ou o
      // fallback de UA de navegador) — ver BROWSER_UA acima.
      proxyHeaders: { request: headers },
    },
  };
  // Campo interno de ordenação (v0.9.53, ver sortStreamsByAudio):
  // nunca vai p/ o cliente — o handler remove na saída.
  if (typeof s.sortQuality === 'number') out._sortQuality = s.sortQuality;
  // Campo interno do redirecionador assinado (v0.9.136, ver
  // lib/goredirect.js): provider p/ a allowlist do /go na
  // entrega (finalizeStreams). Nunca vai p/ o cliente — o
  // handler remove na saída, igual ao _sortQuality. O cache
  // interno guarda a URL real; o token nasce na entrega.
  out._goProvider = provider;
  if (Array.isArray(s.subtitles) && s.subtitles.length) {
    // Protocolo Stremio: {id, url, lang} com lang ISO 639-2 —
    // sem id e com 'pt' o player do Nuvio não listava a legenda
    // externa do ZappTV (v0.9.36). 'pob' (pt-BR, como o
    // OpenSubtitles), não 'por': com 'por' o Nuvio jogava as
    // legendas no balde "Português (Portugal)" (print do Davi,
    // v0.9.40).
    // Legenda .vtt do CDN do ZappTV sai via rota do addon
    // (content-type octet-stream na origem; ver lib/subtitle.js).
    const { subtitleUrl } = require('./subtitle');
    const crypto = require('node:crypto');
    // Nome da legenda (v0.9.103, pedido do Davi): o Nuvio mostra
    // o `id` como linha da legenda — "kc-<hash>" nao dizia nada.
    // Estilo OpenSubtitles: Titulo.S01E01.Portugues.(Brasil).Jade
    // (+ hash curto da URL no fim p/ unicidade/estabilidade).
    // Filme leva o ano no lugar do episodio. So codinome, nunca
    // o nome interno da fonte.
    const slugDots = (v) => String(v || '')
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^A-Za-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '');
    const LANG_NAMES = {
      pob: 'Portugues.(Brasil)', por: 'Portugues', pt: 'Portugues.(Brasil)',
      eng: 'English', en: 'English', spa: 'Espanol', es: 'Espanol',
      jpn: 'Japanese', ja: 'Japanese', kor: 'Korean', ko: 'Korean',
      hin: 'Hindi', hi: 'Hindi', ita: 'Italiano', it: 'Italiano',
      fra: 'Francais', fr: 'Francais', deu: 'Deutsch', de: 'Deutsch',
    };
    out.subtitles = s.subtitles
      .filter((c) => c && c.url)
      .map((c) => {
        const lang = c.language || c.lang || 'und';
        const url = subtitleUrl(c.url) || c.url;
        const langOut = /^pt/i.test(lang) ? 'pob' : lang;
        const parts = [];
        const titleSlug = slugDots(display && display.title);
        if (titleSlug) parts.push(titleSlug);
        if (display && display.type === 'series' && display.season && display.episode) {
          parts.push('S' + pad2(display.season) + 'E' + pad2(display.episode));
        } else if (display && display.year) {
          parts.push(String(display.year));
        }
        parts.push(LANG_NAMES[String(langOut).toLowerCase()] ||
          slugDots(langOut) || 'Legenda');
        parts.push(slugDots(displayName(provider) + serverSuffix(s)) || 'King.Cine');
        parts.push(crypto.createHash('sha1').update(c.url).digest('hex').slice(0, 8));
        return { id: parts.join('.'), url, lang: langOut };
      });
  }
  return out;
}

module.exports = { displayName, toStremioStream, audioRank, sortStreamsByAudio, qualityValue, effectiveAudioRank, BROWSER_UA };
