const { normalizeNumerals } = require('../lib/numerals');
// providers/animezey.js — provider AnimeZeY (v0.9.52, 2026-12-14)
//
// Fonte: índice Google Drive (template Bhadoo) atrás de Cloudflare
// Workers — 2 drives (Animes e Desenhos / Filmes e Séries), sem
// login. Acervo todo PT, todos os tipos (filme/série/anime/dorama/
// novela). Análise + probe na Render aprovados em 2026-12-14 (go do
// Davi — ANIMEZEY-ANALISE.md): busca e mídia MKV HTTPS direta
// (Range 206 sem header) do IP da Render; qualidade real alta
// (CdD 1080p PT, Breaking Bad 2160p HEVC dual + legenda PT
// embutida, Avenida Brasil 720p). Implementação própria da fonte;
// o provider de referência (repo All-in-One-Nuvio) é ofuscado e
// embute chave TMDB de terceiros — NÃO reutilizada: títulos vêm da
// meta central do King Cine (PT-BR + original).
//
// Cadeia:
//   1. POST /<drive>:search {"q": título} no worker (drive 0 =
//      animes, 1 = filmes/séries; a busca varre o conjunto) ->
//      {data:{files:[{name,mimeType,size,link}]}} (máx. ~100).
//      2–3 buscas em paralelo: filme = título PT, PT+ano, original;
//      série = PT+SxxExx, original+SxxExx, PT puro (anime/novela
//      numeram absoluto: "[Anitsu] Jujutsu Kaisen - 01",
//      "Avenida Brasil - 001").
//   2. Cada arquivo traz link relativo /download.aspx?file=…&
//      expiry=…&mac=… assinado pelo próprio worker (sem mac = 401).
//      PAREAMENTO (descoberta do probe): o link só vale no
//      deployment que assinou — busca num host + download em outro
//      = 500 "Decryption failed". Pares (busca, download) fixos,
//      fallback entre pares, NUNCA misturar.
//   3. Mídia MKV direta, zero proxy. Sufixo #video.mkv: a URL
//      termina em .aspx e o AOTV decide o tipo pela extensão.
//
// CASAMENTO RIGOROSO (busca é fuzzy: "Jujutsu Kaisen S01E01"
// devolveu S02E01): só vídeo (mkv/mp4); título normalizado
// (sem acento/pontuação) precisa ser a frase COMPLETA do nome —
// v0.9.56 (bug Dexter, teste do Davi 2026-12-14: T1E1 trouxe
// "O Laboratório de Dexter" e "Dexter: New Blood"): palavra de
// título extra antes da frase (só tag em colchetes/artigo/marca
// técnica pode preceder) ou depois dela antes do marcador
// (SxxExx/absoluto/ano/qualidade) rejeita — derivado/franquia
// não casa por prefixo. Depois do SxxExx/absoluto vale título
// do episódio. Série exige SxxExx exato — ou número
// absoluto/capítulo igual ao episódio quando temporada = 1 e
// não há SxxExx conflitante; filme exige ano ±1 quando o nome
// traz ano. Episódio errado nunca sai.
//
// ÁUDIO pelo nome: DUAL -> tipo 'dual' (v0.9.54, cartão "🇧🇷🇺🇸
// Dual Áudio" junto dos dublados, modelo FenixFlix — decisão do
// Davi; dual traz faixa PT + original e legenda PT embutida,
// provado no BB); NACIONAL/DUBLADO/PT-BR -> Dublado; LEGENDADO/LEG ->
// Legendado; sem marca -> Dual Áudio (v0.9.55, a pedido do Davi:
// inferência do acervo — dual é o padrão lá; o 1080p do BB sem
// marca é DUAL EN+PT 5.1, print das faixas do Davi no celular,
// 2026-12-14; a presunção v0.9.53 "sem marca = Dublado" escondia
// o dual), exceto conteúdo de idioma original PT, que vira
// Original (não dual). QUALIDADE do nome (2160/1080/720/480 — rótulos
// provados confiáveis por ffprobe). Ordenação interna: áudio,
// 1080p H.264 antes de 2160p HEVC (decoder/peso — o 4K não rodou
// no celular do Davi), menor tamanho; máx. 3 streams. MKV pesado
// (filme até ~19 GB) é da fonte.
//
// v0.9.53: `sortQuality` leva a demotion do 2160p HEVC p/ a
// ordenação global (lib/streams.js), que antes desfazia a interna
// e punha o 4K no topo do grupo dublado; `detail` (MKV/codec/
// Dual-Audio/PT-BR; tamanho removido na v0.9.55 a pedido do
// Davi) entra no cartão p/ o "Best match" do Nuvio ler os
// metadados do texto, como lê nos cartões do Saimuel — sem isso o
// cartão AnimeZeY caía junto dos Original/Legendado no celular.
// A faixa PT do MKV marcada "Português (portugal)" no player é
// metadado embutido do arquivo (código `por`, sem região) — o
// addon não tem como corrigir; o áudio é PT-BR.
//
// TTL do expiry desconhecido (blob cifrado) -> cache do handler
// curto (15 min, PROVIDER_TTL_MS no index.js) até medir reuso.
//
// v0.9.58 (banda, go do Davi 2026-12-15): circuit breaker de 429
// estilo FSHD — os workers tomaram 429 na vigia de 2026-12-15 e
// cada lista repetia 2-3 buscas x 2 pares (~22 KB) contra o
// limite quente. 429 em TODAS as buscas (nenhum par respondeu)
// abre pausa de 10 min sem rede; vencida, UMA chamada de prova
// (meia-abertura): passou, fecha; 429 de novo, reabre. Sucesso
// parcial (um par responde) NÃO abre — fonte viva não pausa.

// v0.9.59 (2026-12-15): rate limit confirmado pelo Davi (Cloudflare
// Error 1027 — dono estourou o limite do plano Workers). Checagem
// 1x cada: busca em animezeydl e animezey23112022 = 429/1027; o
// host de download animezey16082023 (outra conta) responde busca
// tambem e o link assinado dele toca no mesmo host (Range 206) —
// vira o par principal. Os pares limitados ficam de fallback com
// cooldown proprio (nao queimar a quota deles a cada titulo).
// v0.9.72 (2026-12-17): dono brigando com a Cloudflare (Telegram
// oficial: contas banidas, dominio animezey.xyz morto). Par
// principal 16082023 = 404/1042, 23112022 = 404/1042, animezeydl
// = 429/1027. Host novo anunciado no Telegram
// (animezey2.orezraey2.workers.dev): raiz 200 mas busca 500/1101
// (worker quebrado/sincronizando) — entra como 1o par p/ recuperar
// sozinho quando o dono arrumar; cooldown longo segura o custo.
const PAIRS = [
  {
    search: 'https://animezey2.orezraey2.workers.dev',
    download: 'https://animezey2.orezraey2.workers.dev',
  },
  {
    search: 'https://animezey16082023.animezey16082023.workers.dev',
    download: 'https://animezey16082023.animezey16082023.workers.dev',
  },
  {
    search: 'https://1.animezeydl.workers.dev',
    download: 'https://1.animezeydl.workers.dev',
  },
  {
    search: 'https://1.animezey23112022.workers.dev',
    download: 'https://animezey16082023.animezey16082023.workers.dev',
  },
];
// Cooldown por par apos erro: 429/1027 = 60 min (quota do dono);
// par morto (404/1042, 500/1101, rede) = 2 h (v0.9.72, nao gastar
// banda batendo em worker banido/quebrado a cada titulo).
const PAIR_COOLDOWN_MS = 60 * 60 * 1000;
const PAIR_DEAD_COOLDOWN_MS = 2 * 60 * 60 * 1000;
const pairCooldownUntil = new Map();
const SEARCH_TIMEOUT_MS = 5000;
const MAX_STREAMS = 3;
const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const VIDEO_RE = /\.(mkv|mp4)$/i;
const STOPWORDS = new Set(['de', 'do', 'da', 'dos', 'das', 'e', 'o', 'a', 'os', 'as', 'um', 'uma', 'the', 'of', 'and', 'no', 'na', 'em', 'ao', 'à']);

function normalize(s) { return normalizeNumerals(normalizeRaw(s)); }
function normalizeRaw(s) {
  return String(s || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function tokens(s) {
  const n = normalize(s);
  return n ? n.split(' ') : [];
}

function isLatin(s) {
  // Título original em alfabeto não-latino (japonês/coreano/chinês)
  // não casa com nome de arquivo — fora das buscas e do casamento.
  return /[a-z]/i.test(String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
}

// Variantes de título p/ casamento: inteiro + partes separadas por
// ':'/'-' longo (ex. "Demon Slayer: Kimetsu no Yaiba" casa também
// só "Kimetsu no Yaiba"). Parte curta demais (<2 tokens ou <5
// letras) é genérica demais e fica fora.
function titleVariants(title) {
  const out = [];
  const seen = new Set();
  const add = (t) => {
    const toks = tokens(t);
    const key = toks.join(' ');
    if (toks.length && !seen.has(key)) { seen.add(key); out.push(toks); }
  };
  add(title);
  for (const part of String(title || '').split(/[:\u2013\u2014]/)) {
    const toks = tokens(part);
    if (toks.length >= 2 || (toks.length === 1 && toks[0].length >= 5)) add(part);
  }
  return out;
}

// Marcas técnicas/áudio/qualidade que podem cercar o título sem
// fazer parte dele. Palavra fora desta lista (e fora dos
// colchetes) antes da frase ou entre a frase e o marcador é
// palavra de título extra = outro título (derivado/franquia).
const TECH_TOKENS = new Set([
  // qualidade/codec/áudio técnico
  '2160p', '1440p', '1080p', '720p', '480p', '360p', '4k', 'uhd',
  'hevc', 'x265', 'h265', 'x264', 'h264', 'avc', 'av1', '10bit',
  'aac', 'ac3', 'eac3', 'ddp', 'dd', 'dts', 'flac', 'opus', 'mp3',
  'atmos', 'hdr', 'hdr10', 'dv', 'dolby', 'vision', 'remux',
  // fonte/origem
  'web', 'dl', 'webdl', 'webrip', 'bluray', 'blu', 'ray', 'bdrip',
  'bd', 'brrip', 'dvdrip', 'hdtv', 'hdrip', 'nf', 'cr', 'amzn',
  'dsnp', 'hmax', 'atvp', 'pcok', 'paramount', 'netflix',
  'amazon', 'hbo', 'max', 'disney', 'star', 'globoplay', 'hulu',
  // áudio/idioma
  'dual', 'audio', 'dublado', 'dublada', 'legendado', 'legendada',
  'leg', 'nacional', 'portugues', 'pt', 'br', 'ptbr', 'eng',
  'sub', 'subs', 'multi', 'dublado', 'original',
  // estrutura/edição
  'temporada', 'season', 'episodio', 'episodios', 'episode', 'ep',
  'capitulo', 'capitulos', 'cap', 'complete', 'completa',
  'completo', 'proper', 'repack', 'extended', 'cut', 'directors',
  'director', 'unrated', 'theatrical', 'remastered', 'edition',
  'versao', 'estendida', 'final', 'ova', 'special', 'especial',
]);
const NUMBER_WORDS = {
  dois: '2', duas: '2', tres: '3', quatro: '4', cinco: '5',
  seis: '6', sete: '7', oito: '8', nove: '9', dez: '10',
  two: '2', three: '3', four: '4', five: '5', six: '6',
  seven: '7', eight: '8', nine: '9', ten: '10',
};

function isTechToken(t) {
  return TECH_TOKENS.has(t) ||
    /^\d+$/.test(t) || // ano, absoluto, canal 5.1, parte
    /^\d+p$/.test(t) ||
    /^s\d{1,2}(e\d{1,3})?$/.test(t) ||
    /^\d{1,2}x\d{1,3}$/.test(t) ||
    /^(ddp|dd|aac|eac3|ac3)\d*$/.test(t) ||
    /^[0-9a-f]{6,10}$/.test(t); // hash de fansub [7AC0D93D]
}

function isEpisodeMarker(t) {
  return /^s\d{1,2}e\d{1,3}$/.test(t) || /^\d{1,2}x\d{1,3}$/.test(t);
}

// Título = frase completa (v0.9.56): a variante precisa aparecer
// contígua, sem palavra de título extra antes (só artigo/marca
// técnica; grupos em colchetes/parênteses são tag de
// fansub/plataforma/ano e saem antes) nem depois antes do
// marcador. Depois do SxxExx (ou do número absoluto em série)
// pode vir o título do episódio. Número por extenso vira dígito
// dos dois lados ("Parte Dois" = "Parte 2").
function titleMatches(baseName, variants) {
  const cleaned = String(baseName || '')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ');
  const fileTokens = tokens(cleaned)
    .map((t) => NUMBER_WORDS[t] || t);
  for (const rawVariant of variants) {
    const vt = rawVariant.map((t) => NUMBER_WORDS[t] || t);
    if (!vt.length) continue;
    outer: for (let i = 0; i + vt.length <= fileTokens.length; i++) {
      for (let j = 0; j < vt.length; j++) {
        if (fileTokens[i + j] !== vt[j]) continue outer;
      }
      // Antes da frase: só artigo/marca técnica.
      const beforeOk = fileTokens.slice(0, i)
        .every((t) => STOPWORDS.has(t) || isTechToken(t));
      if (!beforeOk) continue;
      // Depois da frase: palavra comum antes de qualquer marca
      // técnica/marcador é título extra ("Dexter New Blood
      // S01E01", "One Piece Film Gold 2016") e rejeita. Após
      // SxxExx/número absoluto vale título do episódio; após
      // marca técnica sem SxxExx depois, só grupo de release
      // curto no fim ("Filme 2024 1080p WEB-DL Grupo").
      const after = fileTokens.slice(i + vt.length);
      let markerSeen = false;
      let epMarkerSeen = false;
      let afterOk = true;
      for (let k = 0; k < after.length; k++) {
        const t = after[k];
        if (isEpisodeMarker(t)) {
          markerSeen = true; epMarkerSeen = true; continue;
        }
        if (isTechToken(t)) {
          markerSeen = true;
          // Número solto de 1-3 dígitos é o absoluto em série
          // ("Titulo - 01 Nome do Episodio"); ano (4 dígitos)
          // não libera palavra seguinte.
          if (/^\d{1,3}$/.test(t)) epMarkerSeen = true;
          continue;
        }
        if (epMarkerSeen) continue; // título do episódio/grupo
        if (markerSeen &&
            !after.slice(k).some(isEpisodeMarker) &&
            after.slice(k).filter((x) => !isTechToken(x)).length <= 2) {
          continue; // grupo de release no fim
        }
        afterOk = false;
        break;
      }
      if (afterOk) return true;
    }
  }
  return false;
}

function parseSeasonEpisode(name) {
  const m = /\bs(\d{1,2})e(\d{1,3})\b/i.exec(name) ||
    /\b(\d{1,2})x(\d{1,3})\b/.exec(name);
  return m ? { season: Number(m[1]), episode: Number(m[2]) } : null;
}

// Número absoluto/capítulo: "Titulo - 001", "Titulo - 01 [1080p]",
// "EP01", "Episodio 01", "Capitulo 001". Só vale temporada 1 (sem
// mapa absoluto p/ temporadas seguintes) e sem SxxExx no nome.
function parseAbsoluteEpisode(name) {
  const m = /\b(?:ep|episodio|capitulo|cap)\.?\s*0*(\d{1,4})\b/i.exec(name) ||
    /-\s*0*(\d{1,4})(?=\s*(?:\[|\(|\.|$))/.exec(name);
  return m ? Number(m[1]) : null;
}

function parseYear(name) {
  const years = [...String(name).matchAll(/\b(19\d{2}|20[0-2]\d)\b/g)]
    .map((m) => Number(m[1]))
    .filter((y) => y !== 1080 && y !== 2160);
  return years.length ? years[0] : null;
}

function parseQuality(name) {
  const m = /\b(2160|1440|1080|720|480|360)p\b/i.exec(name);
  if (m) return m[1] + 'p';
  if (/\b4k\b/i.test(name)) return '2160p';
  return '';
}

function parseAudio(name, originalLanguage) {
  // DUAL no nome -> tipo 'dual' (v0.9.54): cartão "🇧🇷🇺🇸 Dual
  // Áudio" ordenando junto dos dublados (lib/streams.js).
  if (/\bdual\b/i.test(name)) return 'dual';
  if (/\b(nacional|dublado|pt[-\s]?br|portugues)\b/i.test(name)) return 'Dublado';
  if (/\b(legendado|leg)\b/i.test(name)) return 'Legendado';
  if (/^pt/i.test(String(originalLanguage || ''))) return 'Original';
  // Sem marca = Dual Áudio (v0.9.55, inferência do acervo a
  // pedido do Davi — dual é o padrão lá; ver cabeçalho).
  return 'dual';
}

async function searchPair(pair, drive, query) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SEARCH_TIMEOUT_MS);
  try {
    const res = await fetch(pair.search + '/' + drive + ':search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': UA },
      body: JSON.stringify({ q: query }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const err = new Error('HTTP ' + res.status);
      err.status = res.status;
      throw err;
    }
    const data = await res.json();
    const files = data && data.data && Array.isArray(data.data.files) ? data.data.files : [];
    return files;
  } finally {
    clearTimeout(timer);
  }
}

async function getStreamsInner(tmdbId, mediaType, season, episode, opts) {
  const o = opts || {};
  const title = String(o.title || '').trim();
  if (!title) return [];
  const originalTitle = String(o.originalTitle || '').trim();
  const year = o.year || null;
  const isSeries = mediaType === 'tv';
  const drive = isSeries && o.originalLanguage === 'ja' ? 0 : 1;

  const titles = [title];
  if (originalTitle && isLatin(originalTitle) &&
      normalize(originalTitle) !== normalize(title)) {
    titles.push(originalTitle);
  }

  // Busca em ETAPAS (v0.9.59, rate limit 1027): 1 busca principal;
  // fallback so se ela nao render candidato casado. Antes eram
  // 2-3 buscas paralelas por titulo em cada par.
  let queries;
  if (isSeries) {
    if (!season || !episode) return [];
    const sxxexx = 'S' + String(season).padStart(2, '0') +
      'E' + String(episode).padStart(2, '0');
    queries = [title + ' ' + sxxexx];
    if (titles[1]) queries.push(titles[1] + ' ' + sxxexx);
    queries.push(title); // absoluto/capitulo (anime, novela)
  } else {
    queries = [title];
    if (titles[1]) queries.push(titles[1]);
    if (year) queries.push(title + ' ' + year);
  }
  queries = [...new Set(queries)].slice(0, 3);

  const variants = titles.flatMap(titleVariants);

  // Pares em ordem, buscas em etapas dentro do par (v0.9.59):
  // para na primeira busca que render candidato casado. Erro
  // HTTP/rede abandona o par (429/1027 poe o par em cooldown de
  // 60 min); resultado sem candidato tenta a proxima query. Par
  // que respondeu e nao achou = ausencia (mesmo acervo nos
  // outros pares, repetir so queimaria quota). So se TODOS os
  // pares tentados falharem com erro e que lanca (breaker).
  const extract = (files, pairUsed) => {
  const seen = new Set();
  const candidates = [];
  for (const f of files) {
    const name = String((f && f.name) || '');
    const link = String((f && f.link) || '');
    if (!VIDEO_RE.test(name)) continue;
    if (!link.startsWith('/download.aspx?') ||
        !/[?&]mac=/.test(link) || !/[?&]expiry=/.test(link)) continue;
    const size = Number(f.size) || 0;
    const dedupeKey = name.toLowerCase() + '|' + size;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const baseName = name.replace(VIDEO_RE, '');
    if (!titleMatches(baseName, variants)) continue;

    if (isSeries) {
      const se = parseSeasonEpisode(baseName);
      if (se) {
        if (se.season !== season || se.episode !== episode) continue;
      } else if (season === 1) {
        if (parseAbsoluteEpisode(baseName) !== episode) continue;
      } else {
        continue;
      }
    } else if (year) {
      const fileYear = parseYear(baseName);
      if (fileYear && Math.abs(fileYear - year) > 1) continue;
    }

    candidates.push({
      name,
      size,
      url: pairUsed.download + link + '#video.mkv',
      quality: parseQuality(baseName),
      audio: parseAudio(baseName, o.originalLanguage),
      hevc: /\b(hevc|x265|h265)\b/i.test(baseName),
      h264: /\b(h264|x264|avc)\b/i.test(baseName),
    });
  }

    return candidates;
  };

  let candidates = null;
  let saw429 = false;
  let anyPairTried = false;
  for (const pair of PAIRS) {
    if (Date.now() < (pairCooldownUntil.get(pair.search) || 0)) continue;
    anyPairTried = true;
    let pairFailed = false;
    for (const q of queries) {
      let files;
      try {
        files = await searchPair(pair, drive, q);
      } catch (err) {
        pairFailed = true;
        if (is429(err)) {
          saw429 = true;
          pairCooldownUntil.set(pair.search, Date.now() + PAIR_COOLDOWN_MS);
          console.log('[AnimeZeY] par ' + pair.search + ' 429/1027, cooldown 60 min');
        } else {
          pairCooldownUntil.set(pair.search, Date.now() + PAIR_DEAD_COOLDOWN_MS);
          console.log('[AnimeZeY] par ' + pair.search + ' erro (' +
            String(err && err.message || err).slice(0, 80) + '), cooldown 2 h');
        }
        break; // erro abandona o par, nao insiste nas queries
      }
      const found = extract(files, pair);
      if (found.length) { candidates = found; break; }
    }
    if (candidates) break;
    if (!pairFailed) { candidates = []; break; }
  }
  if (!candidates) {
    if (!anyPairTried) return []; // todos em cooldown: vazio limpo
    const err = new Error('AnimeZeY: buscas falharam nos pares' +
      (saw429 ? ' (429)' : ''));
    if (saw429) err.status = 429;
    err.allPairsFailed = true; // breaker pausa longa (v0.9.72)
    throw err;
  }

  const audioRank = { dual: 0, Dublado: 0, Legendado: 1, Original: 2 };
  const qualityScore = (c) => {
    const q = parseInt(c.quality, 10) || 0;
    // 2160p HEVC abaixo de 1080p: decoder do celular e peso.
    return q >= 2160 && c.hevc ? 1079 : q;
  };
  candidates.sort((a, b) =>
    (audioRank[a.audio] - audioRank[b.audio]) ||
    (qualityScore(b) - qualityScore(a)) ||
    ((a.hevc ? 1 : 0) - (b.hevc ? 1 : 0)) ||
    ((a.size || Infinity) - (b.size || Infinity)));

  return candidates.slice(0, MAX_STREAMS).map((c) => {
    // Linha de metadados legível pelo cliente (v0.9.53; tamanho
    // removido na v0.9.55 a pedido do Davi): codec só se o nome
    // declara, PT-BR só quando o áudio é PT (dual/Dublado/
    // Original PT).
    const detail = [
      'MKV',
      c.hevc ? 'HEVC' : c.h264 ? 'H.264' : '',
      c.audio === 'dual' ? 'Dual-Audio' : '',
      (c.audio === 'dual' || c.audio === 'Dublado' || c.audio === 'Original') ? 'PT-BR' : '',
    ].filter(Boolean).join(' · ');
    return {
      name: 'AnimeZeY',
      title: c.audio,
      language: c.audio,
      url: c.url,
      quality: c.quality,
      // Demotion do 2160p HEVC p/ a ordenação global (1079 =
      // logo abaixo de 1080p); sem isso o sort global punha o 4K
      // no topo do grupo dublado (v0.9.53).
      sortQuality: qualityScore(c),
      detail,
      headers: {},
    };
  });
}


// --- Circuit breaker 429 (v0.9.58, estilo FSHD v0.9.27) ---------
const BREAKER_PAUSE_MS = 2 * 60 * 60 * 1000; // v0.9.72: 2 h (workers banidos/quebrados; prova depois e 1 busca so, etapas)
const breaker = { openUntil: 0, probing: false, lastSkipLogAt: 0 };

function is429(err) {
  return !!err && (err.status === 429 || /\b429\b/.test(String(err.message || '')));
}

function breakerGate() {
  const now = Date.now();
  if (now < breaker.openUntil) {
    if (now - breaker.lastSkipLogAt > 60 * 1000) {
      breaker.lastSkipLogAt = now;
      console.log('[AnimeZeY] breaker aberto (429), pulando sem rede por mais ' +
        Math.ceil((breaker.openUntil - now) / 1000) + 's');
    }
    return { allowed: false, probe: false };
  }
  if (breaker.openUntil > 0) {
    if (breaker.probing) return { allowed: false, probe: false };
    breaker.probing = true;
    console.log('[AnimeZeY] breaker meia-aberto: chamada de prova');
    return { allowed: true, probe: true };
  }
  return { allowed: true, probe: false };
}

function breakerTrip() {
  const wasOpen = Date.now() < breaker.openUntil;
  breaker.openUntil = Date.now() + BREAKER_PAUSE_MS;
  breaker.probing = false;
  if (!wasOpen) {
    console.log('[AnimeZeY] breaker ABERTO: 429 dos workers, pausa de ' +
      (BREAKER_PAUSE_MS / 60000) + ' min sem buscar');
  }
}

function breakerSuccess(wasProbe) {
  if (wasProbe) console.log('[AnimeZeY] breaker FECHADO: prova passou sem 429');
  breaker.openUntil = 0;
  breaker.probing = false;
}

// Prova falhou por outro motivo (rede/5xx/timeout): não fecha nem
// reabre — libera a próxima chamada p/ provar de novo.
function breakerReleaseProbe() {
  breaker.probing = false;
}

// Dedupe simultaneo por titulo (v0.9.59): listas concorrentes do
// mesmo titulo compartilham 1 busca em vez de repetir no worker.
const inflight = new Map();

async function getStreams(tmdbId, mediaType, season, episode, opts) {
  const key = mediaType + ':' + tmdbId + ':' + (season || '') + ':' + (episode || '');
  if (inflight.has(key)) return inflight.get(key);
  const run = (async () => {
    const gate = breakerGate();
    if (!gate.allowed) return [];
    try {
      const streams = await getStreamsInner(tmdbId, mediaType, season, episode, opts);
      breakerSuccess(gate.probe);
      return streams;
    } catch (err) {
      if (is429(err) || err.allPairsFailed) breakerTrip();
      else if (gate.probe) breakerReleaseProbe();
      throw err;
    }
  })();
  inflight.set(key, run);
  try { return await run; } finally { inflight.delete(key); }
}

module.exports = { getStreams, _test: { titleMatches, titleVariants, breaker, is429 } };
