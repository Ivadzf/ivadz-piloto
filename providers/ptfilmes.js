const { normalizeNumerals, titleVariants } = require('../lib/numerals');
// providers/ptfilmes.js — provider PtFilmes (v0.9.30, 2026-12-13)
//
// Fonte: ptfilmes.site (DLE "SeriesFlix", PT-BR), achada pelo Davi
// nos plugins do repo CloudStream do TLN/Amenic. HLS direto próprio
// (playlist no domínio, segmentos em *.printhouse.casa), sem login,
// sem captcha, sem credencial. Cobertura 15/20 e probe na Render
// aprovado em 2026-12-13 (PTFILMES-COBERTURA.md); Davi aprovou o
// porte sabendo do teto de qualidade: playlist variante única, sem
// RESOLUTION; bitrate baixo (0,26–0,73 Mbps), mas a resolução real
// do segmento é 720p (CdD 1324x720, Duna 2 1724x720, ffprobe
// 2026-12-13 após correção do Davi). Cartão rotulado 720p.
// dublado, forte em clássicos/séries (5/5 e 5/5 na cobertura).
//
// Cadeia:
//   1. Busca DLE por título: /index.php?do=search&subaction=search
//      &story=<título>. Query com "&" volta vazia (observado) —
//      busca sem o "&" e, se não casar, pelo título curto (antes de
//      "&"/":"). Casamento por nome normalizado exato + ano do card
//      (bslide__meta) + tipo do card (categoria Filmes/Séries) —
//      homônimo filme/série existe (Cidade de Deus filme 2002 vs
//      série 2024). Card de série às vezes sem ano: ano ausente é
//      tolerado em série, e em filme só com candidato único.
//      Sem casamento confiante -> [] (nunca chute título errado).
//   2. JSON do player: /json?id=<id>&version=<n>&season=<T>
//      &series=<E>&a=false&android=0 -> video_url HLS relativo ao
//      domínio, video_subs (.vtt quando há), video_type
//      (movie/series — confere com o tipo pedido) e json[0].folder
//      com as versões na ordem do parâmetro version
//      (["Dublado"] ou ["Dublado","Leg"]). Episódio inexistente
//      volta video_url vazio (vazio legítimo).
//   3. Cada versão Dublado/Leg é resolvida e a playlist é VALIDADA
//      (#EXTM3U) antes de entregar: 4/20 títulos da cobertura têm
//      playlist 404 persistente (entrada morta) — descartada sem
//      derrubar a outra versão. Leg só entra com legenda PT (.vtt
//      em video_subs) anexada em subtitles.
//
// Playlist/segmento respondem sem Referer (medido 2026-12-13), mas
// os headers vão mesmo assim (Referer do site + UA), padrão da casa.
// video_url é caminho estável sem token/expires conhecido — TTL de
// 30 min no cache por provider (ver index.js).
//
// Falha transitória (rede/timeout/403/429/5xx em busca, JSON ou
// playlist) LANÇA p/ não cachear como vazio (lição FSHD v0.9.25; o
// /json já deu 502 intermitente); vazio legítimo (sem match,
// episódio inexistente, playlist 404 morta) retorna []/descarta.

const BASE = 'https://ptfilmes.site';
const TIMEOUT_MS = 8000;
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

function normalize(s) { return normalizeNumerals(normalizeRaw(s)); }
function normalizeRaw(s) {
  return String(s || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/&/g, ' e ')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

function decodeEntities(s) {
  return String(s || '')
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
}

// Cards da busca DLE: categoria (Filmes/Séries), título+id, ano.
function parseCards(html) {
  const cards = [];
  for (const rawChunk of String(html).split('poster grid-item').slice(1)) {
    // Limita ao card: sem o corte, o último chunk engole o rodapé
    // (que tem link /series/ "Séries") e o filme vira "série".
    const metaAt = rawChunk.indexOf('bslide__meta');
    const chunk = metaAt >= 0 ? rawChunk.slice(0, metaAt + 80) : rawChunk.slice(0, 3000);
    const titleMatch = chunk.match(
      /poster__title">\s*<a\s+href="https:\/\/ptfilmes\.site\/[^"]*?\/(\d+)-[^"]*">\s*<span>([^<]+)<\/span>/);
    if (!titleMatch) continue;
    const yearMatch = chunk.match(/bslide__meta"><span>(\d{4})<\/span>/);
    cards.push({
      id: titleMatch[1],
      title: decodeEntities(titleMatch[2]).trim(),
      year: yearMatch ? Number(yearMatch[1]) : null,
      isTv: /\/series\/">Séries</.test(chunk),
      isMovie: /\/filmes\/">Filmes</.test(chunk),
    });
  }
  return cards;
}

async function searchCards(query) {
  const res = await fetchTimeout(
    BASE + '/index.php?do=search&subaction=search&story=' + encodeURIComponent(query),
    { 'User-Agent': UA, Referer: BASE + '/' });
  if (!res.ok) throw new Error('PtFilmes busca HTTP ' + res.status);
  return parseCards(await res.text());
}

// Casa o card com o título pedido: nome normalizado exato, tipo
// compatível e ano dentro de ±2 (meta pode vir do Cinemeta com ano
// de lançamento internacional — CdD 2004 vs card 2002; precedente
// Carnaval). Filme sem ano no card só casa se for o único
// candidato exato do tipo.
function matchCard(cards, title, year, mediaType) {
  const wantName = normalize(title);
  if (!wantName) return null;
  const exact = cards.filter((c) => normalize(c.title) === wantName &&
    (mediaType === 'tv' ? !c.isMovie : !c.isTv));
  for (const c of exact) {
    if (year && c.year && Math.abs(c.year - Number(year)) > 2) continue;
    if (year && !c.year && mediaType !== 'tv' && exact.length !== 1) continue;
    return c;
  }
  return null;
}

async function fetchJson(id, version, season, episode) {
  const url = BASE + '/json?id=' + encodeURIComponent(id) +
    '&version=' + version + '&season=' + season + '&series=' + episode +
    '&a=false&android=0';
  const res = await fetchTimeout(url, { 'User-Agent': UA, Referer: BASE + '/' });
  if (!res.ok) throw new Error('PtFilmes json HTTP ' + res.status);
  return res.json().catch(() => null);
}

// Playlist válida = 200 com #EXTM3U. 404 é entrada morta (descarta);
// 5xx/timeout é transitório (lança, não cacheia vazio).
async function playlistAlive(url) {
  const res = await fetchTimeout(url, { 'User-Agent': UA, Referer: BASE + '/' });
  if (res.status === 404) return false;
  if (!res.ok) throw new Error('PtFilmes playlist HTTP ' + res.status);
  const text = await res.text();
  return text.trimStart().startsWith('#EXTM3U');
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  const title = info && info.title;
  if (!title || (mediaType !== 'movie' && mediaType !== 'tv')) return [];
  if (mediaType === 'tv' && (!season || !episode)) return [];
  const s = mediaType === 'tv' ? Number(season) : 1;
  const e = mediaType === 'tv' ? Number(episode) : 1;

  // Query com "&" volta vazia: tenta sem "&" e depois o título curto.
  // Título de exibição pode vir em inglês (Cinemeta); o original
  // (TMDB) entra como segunda tentativa de busca/casamento.
  const titles = [...new Set([title, info.originalTitle].filter(Boolean))];
  let card = null;
  for (const t of titles) {
    const queries = [...new Set([
      ...titleVariants(t).map((v) => v.replace(/&/g, ' ').replace(/\s+/g, ' ').trim()),
      t.split(/[&:]/)[0].trim(),
    ].filter(Boolean))];
    for (const q of queries) {
      card = matchCard(await searchCards(q), t, info.year, mediaType);
      if (card) break;
    }
    if (card) break;
  }
  if (!card) return [];

  const first = await fetchJson(card.id, 0, s, e);
  if (!first || !first.video_url) return [];
  if (first.video_type && first.video_type !== (mediaType === 'tv' ? 'series' : 'movie')) return [];

  const folders = (first.json && first.json[0] && Array.isArray(first.json[0].folder))
    ? first.json[0].folder : [{ title: 'Dublado' }];

  const streams = [];
  const seenUrls = new Set();
  for (let version = 0; version < folders.length; version++) {
    const label = String((folders[version] && folders[version].title) || '');
    const audio = /dublado/i.test(label) ? 'Dublado'
      : /^leg/i.test(label) ? 'Legendado' : null;
    if (!audio) continue;

    const data = version === 0 ? first : await fetchJson(card.id, version, s, e);
    if (!data || !data.video_url) continue;
    const url = new URL(data.video_url, BASE).href;
    if (seenUrls.has(url)) continue;

    const subUrl = data.video_subs ? new URL(data.video_subs, BASE).href : null;
    // v0.9.92 (go Davi): sem .vtt PT nao descarta — entra Original.
    const titleAudio = audio === 'Legendado' && !subUrl ? 'Original' : audio;

    if (!(await playlistAlive(url))) continue;
    seenUrls.add(url);
    streams.push({
      name: 'PtFilmes',
      title: titleAudio,
      url,
      quality: '720p',
      headers: { Referer: BASE + '/', 'User-Agent': UA },
      subtitles: subUrl ? [{ url: subUrl, lang: 'pt' }] : [],
    });
  }
  return streams;
}

module.exports = { getStreams };
