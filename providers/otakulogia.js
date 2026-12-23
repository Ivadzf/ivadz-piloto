const crypto = require('crypto');
const { normalizeNumerals } = require('../lib/numerals');
const { probeMp4 } = require('../lib/mp4probe');
const probeCache = require('../lib/probecache');
// providers/otakulogia.js — provider Otakulogia (v0.9.44, 2026-12-14)
//
// Fonte: api.otakulogia.com (GraphQL pública, sem auth). Cobertura
// 10/12 e probe na Render aprovados em 2026-12-14
// (ANIME-DORAMA-NOVELA-COBERTURA.md); cadeia validada ao vivo.
//
//   1. searchAnimes(query) — casa name e nameEn (Demon Slayer acha
//      Kimetsu no Yaiba). Duplicatas e divisão por áudio entre cids
//      existem (Shippuden: um cid só LEG, outro só DUB) — detalhe
//      de todos os candidatos exatos (teto 4, paralelo) e fusão.
//   2. animeCatalogDetail(upstreamCid) — seasons (linha por áudio,
//      número no nome/slug) + episodes (videoUrl MP4 direto).
//      episodeNumber da API é lixo (= qtd. da temporada); número
//      real sai do título do episódio, fallback slug/arquivo.
//
// Mídia: MP4 direto nsrv.classotaku.app, Range 206 sem headers.
// Qualidade (v0.9.112, achado Playnex 2026-12-23): nos controles só
// videoUrl vem preenchido (videoUrlFhd/videoUrlSd vazios) e o arquivo
// varia — Demon Slayer/Frieren LEG 1920x1080, DUB 1280x720. O cartão
// antigo rotulava o campo como 720p fixo e sub-rotulava. Agora a
// qualidade é MEDIDA no stsd do MP4 (lib/mp4probe, cache 24 h por
// URL); nome de campo não é prova. Probe falhou/sem dimensão =
// quality '' (sem rótulo), mas a stream fica — probe é só medição,
// não validação. LEG = hardsub queimado, sem legenda externa.
// Só série idioma original japonês. TTL 180 min (index.js).
// Transitório (rede/timeout/5xx/GraphQL errors) lança; sem match
// é vazio legítimo [].

const API = 'https://api.otakulogia.com/graphql';
const TIMEOUT_MS = 8000;
const UA = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';

const SEARCH_Q = `query SearchAnimes($input: SearchAnimesInput) {
  searchAnimes(input: $input) {
    total items { upstreamCid name nameEn year audioMix }
  }
}`;
const DETAIL_Q = `query AnimeCatalogDetail($upstreamCid: Int!) {
  animeCatalogDetail(upstreamCid: $upstreamCid) {
    seasons { upstreamTid name slug audioType }
    episodes { title slug upstreamTempId videoUrl videoUrlFhd videoUrlSd audioType }
  }
}`;

async function gql(query, variables) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': UA },
      body: JSON.stringify({ query, variables }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error('Otakulogia HTTP ' + res.status);
    const json = await res.json();
    if (json.errors && json.errors.length) {
      throw new Error('Otakulogia GraphQL: ' + (json.errors[0].message || 'erro'));
    }
    return json.data || {};
  } finally {
    clearTimeout(timer);
  }
}

function normalize(s) { return normalizeNumerals(normalizeRaw(s)); }
function normalizeRaw(s) {
  return String(s || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function titleVariants(info) {
  const out = new Set();
  for (const t of [info.title, info.originalTitle]) {
    const s = String(t || '').trim();
    if (!s) continue;
    out.add(normalize(s));
    if (s.includes(':')) out.add(normalize(s.split(':')[0]));
  }
  return out;
}

function seasonNumber(season) {
  const m = String(season.name || '').match(/^(?:temporada|t)\s*0*(\d+)/i) ||
    String(season.slug || '').match(/^(?:temporada|t)-?0*(\d+)/i);
  return m ? Number(m[1]) : null;
}

function episodeNumber(ep) {
  const m = String(ep.title || '').match(/(?:EP\.?|Episódio|Episode)\s*0*(\d+)/i) ||
    String(ep.slug || '').match(/ep-0*(\d+)/i) ||
    String(ep.videoUrl || '').match(/\/0*(\d+)\.mp4(?:\?|$)/i);
  return m ? Number(m[1]) : null;
}

const QUALITY_RANK = {
  '2160p': 6, '1440p': 5, '1080p': 4, '720p': 3,
  '480p': 2, '360p': 1, '240p': 0,
};

// Mede a qualidade real de uma URL MP4 (stsd). Cache 24 h por hash da
// URL: a dimensão do arquivo não muda, e repetir o Range a cada lista
// é banda à toa. Qualquer falha devolve '' — quem chama mantém a
// stream sem rótulo em vez de derrubá-la por um probe transitório.
async function measuredQuality(url) {
  const key = 'otakulogia:' +
    crypto.createHash('sha1').update(url).digest('hex').slice(0, 16);
  const cached = probeCache.get(key);
  if (cached) return cached;
  const probe = await probeMp4(url, { timeoutMs: 4000, cacheKey: key });
  return (probe && probe.quality) || '';
}

// Entre os tiers do episódio (Fhd/Url/Sd), escolhe pela qualidade
// MEDIDA, não pelo nome do campo. Nenhum medido -> primeiro tier,
// quality '' (comportamento de entrega anterior, só sem o rótulo fixo).
async function pickTier(urls) {
  const measured = await Promise.all(urls.map(async (url) => ({
    url, quality: await measuredQuality(url).catch(() => ''),
  })));
  let best = null;
  for (const m of measured) {
    if (!m.quality) continue;
    if (!best || QUALITY_RANK[m.quality] > QUALITY_RANK[best.quality]) best = m;
  }
  return best || { url: urls[0], quality: '' };
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  if (mediaType !== 'tv' || !season || !episode) return [];
  if (!info || info.originalLanguage !== 'ja') return [];
  const variants = titleVariants(info);
  if (!variants.size) return [];
  // Título de exibição primeiro: originalTitle pode vir em japonês
  // (ナルト) e a busca não casa; original é fallback.
  const queries = [...new Set([info.title, info.originalTitle]
    .map((t) => String(t || '').trim()).filter(Boolean))];
  let items = [];
  for (const query of queries) {
    const data = await gql(SEARCH_Q, {
      input: { query, offset: 0, limit: 20, sort: 'NAME' },
    });
    items = (data.searchAnimes && data.searchAnimes.items) || [];
    if (items.length) break;
  }
  const cands = items.filter((it) => {
    const names = [normalize(it.name), normalize(it.nameEn),
      normalize(String(it.nameEn || '').split(':')[0])];
    if (!names.some((n) => n && variants.has(n))) return false;
    if (info.year && it.year && Math.abs(it.year - info.year) > 1) return false;
    return true;
  }).slice(0, 4);
  if (!cands.length) return [];

  const details = await Promise.all(cands.map((c) =>
    gql(DETAIL_Q, { upstreamCid: c.upstreamCid })
      .then((d) => d.animeCatalogDetail)
      .catch(() => null)));
  const candidates = [];
  const seen = new Set();
  const perAudio = {};
  for (const detail of details) {
    if (!detail || !detail.episodes || !detail.episodes.length) continue;
    const seasonTids = new Map();
    for (const s of detail.seasons || []) {
      if (seasonNumber(s) === season) seasonTids.set(s.upstreamTid, s.audioType);
    }
    if (!seasonTids.size) continue;
    for (const ep of detail.episodes) {
      if (!seasonTids.has(ep.upstreamTempId)) continue;
      if (episodeNumber(ep) !== episode) continue;
      const audioType = ep.audioType || seasonTids.get(ep.upstreamTempId);
      const audio = audioType === 'DUB' ? 'Dublado'
        : audioType === 'LEG' ? 'Legendado' : null;
      if (!audio) continue;
      // Tiers são só candidatos: o nome do campo não rotula nada
      // (v0.9.112). URL repetida entre cids/áudios entra uma vez.
      const urls = [ep.videoUrlFhd, ep.videoUrl, ep.videoUrlSd]
        .filter((u) => u && /^https?:\/\//.test(u) && !seen.has(u));
      if (!urls.length) continue;
      if ((perAudio[audio] = (perAudio[audio] || 0) + 1) > 2) continue;
      for (const u of urls) seen.add(u);
      candidates.push({ title: audio, urls });
    }
  }
  // Probes em paralelo (teto 2 por áudio): o job do provider é 10 s
  // e o host de mídia pode ser lento no primeiro Range.
  return Promise.all(candidates.map(async (c) => {
    const picked = await pickTier(c.urls);
    return { title: c.title, url: picked.url, quality: picked.quality };
  }));
}

module.exports = { getStreams };
