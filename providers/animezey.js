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
// (sem acento/pontuação) precisa aparecer no nome do arquivo
// (frase contígua ou todos os tokens significativos); série exige
// SxxExx exato — ou número absoluto/capítulo igual ao episódio
// quando temporada = 1 e não há SxxExx conflitante; filme exige
// ano ±1 quando o nome traz ano. Episódio errado nunca sai.
//
// ÁUDIO pelo nome: DUAL -> tipo 'dual' (v0.9.54, cartão "🇧🇷🇺🇸
// Dual Áudio" junto dos dublados, modelo FenixFlix — decisão do
// Davi; dual traz faixa PT + original e legenda PT embutida,
// provado no BB); NACIONAL/DUBLADO/PT-BR -> Dublado; LEGENDADO/LEG ->
// Legendado; sem marca -> Dublado (correção v0.9.53: o 1080p do BB
// sem marca é DUAL EN+PT 5.1 — print das faixas do Davi no
// celular, 2026-12-14; a presunção antiga "sem marca = Legendado"
// estava errada, acervo é PT), exceto conteúdo PT, que vira
// Original. QUALIDADE do nome (2160/1080/720/480 — rótulos
// provados confiáveis por ffprobe). Ordenação interna: áudio,
// 1080p H.264 antes de 2160p HEVC (decoder/peso — o 4K não rodou
// no celular do Davi), menor tamanho; máx. 3 streams. MKV pesado
// (filme até ~19 GB) é da fonte.
//
// v0.9.53: `sortQuality` leva a demotion do 2160p HEVC p/ a
// ordenação global (lib/streams.js), que antes desfazia a interna
// e punha o 4K no topo do grupo dublado; `detail` (tamanho/MKV/
// codec/PT-BR) entra no cartão p/ o "Best match" do Nuvio ler os
// metadados do texto, como lê nos cartões do Saimuel — sem isso o
// cartão AnimeZeY caía junto dos Original/Legendado no celular.
// A faixa PT do MKV marcada "Português (portugal)" no player é
// metadado embutido do arquivo (código `por`, sem região) — o
// addon não tem como corrigir; o áudio é PT-BR.
//
// TTL do expiry desconhecido (blob cifrado) -> cache do handler
// curto (15 min, PROVIDER_TTL_MS no index.js) até medir reuso.

const PAIRS = [
  {
    search: 'https://1.animezeydl.workers.dev',
    download: 'https://1.animezeydl.workers.dev',
  },
  {
    search: 'https://1.animezey23112022.workers.dev',
    download: 'https://animezey16082023.animezey16082023.workers.dev',
  },
];
const SEARCH_TIMEOUT_MS = 5000;
const MAX_STREAMS = 3;
const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const VIDEO_RE = /\.(mkv|mp4)$/i;
const STOPWORDS = new Set(['de', 'do', 'da', 'dos', 'das', 'e', 'o', 'a', 'os', 'as', 'um', 'uma', 'the', 'of', 'and', 'no', 'na', 'em', 'ao', 'à']);

function normalize(s) {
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

function titleMatches(fileTokens, variants) {
  const fileSet = new Set(fileTokens);
  for (const vt of variants) {
    // Frase contígua no nome do arquivo.
    outer: for (let i = 0; i + vt.length <= fileTokens.length; i++) {
      for (let j = 0; j < vt.length; j++) {
        if (fileTokens[i + j] !== vt[j]) continue outer;
      }
      return true;
    }
    // Todos os tokens significativos presentes (ordem trocada,
    // número por extenso virando dígito etc.). Exige >= 2 tokens
    // significativos p/ não casar título de 1 palavra comum.
    const sig = vt.filter((t) => !STOPWORDS.has(t) && t.length > 1);
    if (sig.length >= 2 && sig.every((t) => fileSet.has(t))) return true;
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
  return 'Dublado'; // sem marca = acervo PT (v0.9.53, ver cabeçalho)
}

function formatSize(bytes) {
  const n = Number(bytes) || 0;
  if (!n) return '';
  if (n >= 1e9) return (n / 1e9).toFixed(2) + ' GB';
  return Math.round(n / 1e6) + ' MB';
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
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    const files = data && data.data && Array.isArray(data.data.files) ? data.data.files : [];
    return files;
  } finally {
    clearTimeout(timer);
  }
}

async function getStreams(tmdbId, mediaType, season, episode, opts) {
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

  let queries;
  if (isSeries) {
    if (!season || !episode) return [];
    const sxxexx = 'S' + String(season).padStart(2, '0') +
      'E' + String(episode).padStart(2, '0');
    queries = titles.map((t) => t + ' ' + sxxexx);
    queries.push(title); // absoluto/capítulo (anime, novela)
  } else {
    queries = [title];
    if (year) queries.push(title + ' ' + year);
    if (titles[1]) queries.push(titles[1]);
  }
  queries = [...new Set(queries)].slice(0, 3);

  const variants = titles.flatMap(titleVariants);

  // Pares em ordem: só cai p/ o próximo se TODAS as buscas do par
  // falharem (rede/HTTP) — resultado vazio é ausência, não erro, e
  // repetir no outro par só queimaria banda.
  let files = null;
  let pairUsed = null;
  const startedAt = Date.now();
  for (const pair of PAIRS) {
    const results = await Promise.allSettled(
      queries.map((q) => searchPair(pair, drive, q)));
    const ok = results.filter((r) => r.status === 'fulfilled');
    if (!ok.length) {
      // Worker lento (timeout) não melhora trocando de par — os
      // dois são o mesmo backend. Fallback só p/ falha rápida
      // (host fora/HTTP), senão estoura o teto de 12 s do job.
      if (Date.now() - startedAt > 6000) break;
      continue;
    }
    pairUsed = pair;
    files = ok.flatMap((r) => r.value);
    break;
  }
  if (!files) throw new Error('AnimeZeY: buscas falharam nos dois pares');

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
    if (!titleMatches(tokens(baseName), variants)) continue;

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
      dual: /\bdual\b/i.test(baseName),
    });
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
    // Linha de metadados legível pelo cliente (v0.9.53): só dado
    // que existe — tamanho do índice, codec só se o nome declara,
    // PT-BR só quando o áudio é PT (Dublado/Original PT).
    const detail = [
      formatSize(c.size),
      'MKV',
      c.hevc ? 'HEVC' : c.h264 ? 'H.264' : '',
      c.dual ? 'Dual-Audio' : '',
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

module.exports = { getStreams };
