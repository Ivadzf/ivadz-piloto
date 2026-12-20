const { normalizeNumerals } = require('../lib/numerals');
const { probeMp4 } = require('../lib/mp4probe');
// providers/anibunker.js — provider AniBunker (2026-12-20)
//
// Fonte: anibunker.com, anime legendado PT (hardsub presumido
// pelo slug -legendado; prova de hardsub é o play no celular).
// Antes 403 Cloudflare de datacenter (cobertura 2026-12-14:
// 0/4; VM segue 403); o IP BR da VPS EletricHost destravou
// (IRACEMA-ANIME-PROBE.md, revalidado 2026-12-20: busca/
// episódio/loader 200 da VPS, mídia Range 206 cross-IP da VM
// sem Referer em 3/3, T1E1 com mídia ok 6/8 controles —
// Shingeki url_hd 404, Hunter x Hunter (2011) sem url_hd).
// Dublado NÃO entra: desenho aprovado foi só legendado (slug
// -dublado existe direto p/ alguns títulos, áudio PT sem prova
// de escuta — decisão separada).
//
// Cadeia:
//   1. Busca /search?q=<romaji/título> (indexa sinônimo EN:
//      "Demon Slayer" acha kimetsu-no-yaiba). Cards
//      perfil--content com slug/título/formato; só formato
//      Anime, filme/OVA/especial fora.
//   2. Casamento frase completa normalizada (originalTitle
//      primeiro, título e partes de ":"): temporada 1 = título
//      exato (ano no título "(2011)" desempata remake e vence
//      o homônimo sem ano quando bate com info.year — escolha
//      única, sem reserva p/ outra versão); temporada >1 =
//      marcador ("2nd Season"/"Season 2"/"2" final/sufixo do
//      slug) ou arco prefixo ordenado por ano da página do
//      título (Ano/Total Episódios, cache 12 h; arco único ou
//      curto <6 eps não mapeia temporada — [] honesto em vez
//      de episódio errado, ex. One Piece absoluto).
//   3. Episódio previsível /anime/<slug>-episodio-N-legendado;
//      botões data-player-id na página: SÓ url_hd entra
//      (native = googlevideo assinado, token = token solto,
//      url_hd_2 = HLS que exige Referer, url_hd_3/sendvid =
//      embed, drive/mega = file-host — todos fora).
//   4. POST /php/loader.php (player_id=url_hd, video_id da
//      página, Origin+XHR, sem credencial) -> MP4 direto
//      Rumble/Wixstatic sem token/query. Qualidade MEDIDA no
//      arquivo (lib/mp4probe.js stsd, cache 24 h): Naruto
//      1440x1080, Kimetsu 1280x720, Frieren 854x480 — sem
//      dimensão legível, cartão sem qualidade.
//
// Gate japonês (idioma conhecido != ja nem roda; desconhecido
// roda — casamento romaji protege). 403 Cloudflare de volta
// -> cooldown 2 h devolvendo []; 429 (visto 2026-12-20 após
// ~10 resoluções rápidas seguidas) -> cooldown 15 min
// (Retry-After respeitado, teto 2 h), também []. Episódio 404/sem url_hd/
// mídia 4xx = vazio legítimo []; rede/5xx/loader quebrado
// lança (não cacheia vazio). TTL 180 min (index.js): MP4
// estável sem token, igual SuperAnimes.

const BASE = 'https://anibunker.com';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const TIMEOUT_MS = 8000;
const META_TTL_MS = 12 * 60 * 60 * 1000;
const BREAKER_MS = 2 * 60 * 60 * 1000;
const RATE_LIMIT_MS = 15 * 60 * 1000;

let breakerUntil = 0;
const metaCache = new Map(); // slug -> { at, year, count }

function normalize(s) { return normalizeNumerals(normalizeRaw(s)); }
function normalizeRaw(s) {
  return String(s || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function decodeEntities(s) {
  return String(s || '')
    .replace(/&#0?38;/g, '&').replace(/&amp;/g, '&').replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
}

const ROMAN = { ii: 2, iii: 3, iv: 4, v: 5, vi: 6 };
function seasonMarker(name) {
  const s = String(name || '').trim();
  let m = /\b(\d{1,2})(?:st|nd|rd|th)\s+season\b/i.exec(s) ||
    /\bseason\s+(\d{1,2})\b/i.exec(s);
  if (m) {
    const base = (s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length))
      .replace(/[:\-–]\s*$/, '').trim();
    return { season: Number(m[1]), base };
  }
  m = /^(.+?)\s+([2-9])\s*:\s*\S/.exec(s); // "Kimetsu no Yaiba 2: Yuukaku-hen"
  if (m) return { season: Number(m[2]), base: m[1].trim() };
  m = /^(.+?)\s+([2-9])$/.exec(s);
  if (m) return { season: Number(m[2]), base: m[1].trim() };
  m = /^(.+?)\s+(II|III|IV|V|VI)$/.exec(s);
  if (m) return { season: ROMAN[m[2].toLowerCase()], base: m[1].trim() };
  return null;
}

// Marcador pelo slug quando o título não traz: -2nd-season,
// -season-2, -2 final (my-hero-academia-8 = Final Season) ou
// -<dígito>- logo após o slug-base (kimetsu-no-yaiba-3-...).
function slugSeason(slug, variants) {
  let m = /-(\d{1,2})(?:st|nd|rd|th)-season$/.exec(slug) ||
    /-season-(\d{1,2})$/.exec(slug) || /-([2-9])$/.exec(slug);
  if (m) return Number(m[1]);
  for (const v of variants) {
    const baseSlug = v.replace(/ /g, '-');
    if (slug.startsWith(baseSlug + '-')) {
      const rest = slug.slice(baseSlug.length + 1);
      const d = /^([2-9])-(.+)$/.exec(rest);
      if (d) return Number(d[1]);
    }
  }
  return null;
}

function parseCards(html) {
  const out = [];
  const re = /<a href="\/anime\/([^"]+)">\s*<div class="perfil--content" title="([^"]*)">\s*<div class="content-format">([^<]*)<\/div>/g;
  for (const m of String(html || '').matchAll(re)) {
    const slug = m[1];
    if (out.some((c) => c.slug === slug)) continue;
    out.push({
      slug,
      title: decodeEntities(m[2]).trim(),
      format: decodeEntities(m[3]).trim(),
    });
  }
  return out;
}

function titleVariants(info) {
  const out = new Set();
  for (const t of [info && info.originalTitle, info && info.title]) {
    const s = String(t || '').trim();
    if (!s) continue;
    out.add(normalize(s));
    if (s.includes(':')) {
      out.add(normalize(s.split(':')[0]));
      out.add(normalize(s.split(':').slice(1).join(':')));
    }
  }
  out.delete('');
  return [...out];
}

// Enriquece o card: norm/baseNorm/marcador/ano-no-título e
// descarta formato != Anime e filme/OVA/especial no título.
function enrich(card, variants) {
  if (!/^anime$/i.test(card.format || '')) return null;
  if (/\b(movie|filme|ova|special|especial)\b/i.test(card.title)) return null;
  const yearM = /\((\d{4})\)\s*$/.exec(card.title);
  const titleYear = yearM ? Number(yearM[1]) : null;
  const clean = yearM ? card.title.slice(0, yearM.index).trim() : card.title;
  const marker = seasonMarker(clean);
  const markerSeason = (marker && marker.season) ||
    slugSeason(card.slug, variants) || null;
  return {
    slug: card.slug,
    title: card.title,
    norm: normalize(clean),
    baseNorm: marker ? normalize(marker.base) : null,
    markerSeason,
    titleYear,
  };
}

// Candidatos ordenados p/ (temporada, info), sem rede: S1 =
// escolha única exata; S>1 = marcadores da temporada (reserva
// Part 2) e, sem marcador, arcos prefixo p/ ordenar por ano.
function pickCandidates(cards, season, info) {
  const variants = titleVariants(info);
  if (!variants.length) return { marked: [], arcs: [] };
  const year = info && info.year ? Number(info.year) : null;
  const pool = cards.map((c) => enrich(c, variants)).filter(Boolean);
  if (season === 1) {
    const exact = pool.filter((e) =>
      variants.includes(e.norm) && (!e.markerSeason || e.markerSeason === 1));
    if (!exact.length) return { marked: [], arcs: [] };
    // Remake: card com ano no título batendo info.year vence o
    // homônimo sem ano; ano divergente sai. Escolha ÚNICA —
    // reserva serviria a outra versão (Hunter 1999 vs 2011).
    const yearHit = year && exact.find((e) => e.titleYear &&
      Math.abs(e.titleYear - year) <= 1);
    if (yearHit) return { marked: [yearHit], arcs: [] };
    const plain = exact.filter((e) => !e.titleYear ||
      !year || Math.abs(e.titleYear - year) <= 1);
    return { marked: plain.slice(0, 1), arcs: [] };
  }
  const marked = [];
  const arcs = [];
  for (const e of pool) {
    const baseHit = variants.includes(e.norm) ||
      (e.baseNorm && variants.includes(e.baseNorm));
    const prefixHit = variants.some((v) => e.norm.startsWith(v + ' '));
    if (!baseHit && !prefixHit) continue;
    if (variants.includes(e.norm) && !e.markerSeason) continue; // é a T1/absoluta
    if (e.markerSeason === season && (baseHit || prefixHit)) {
      marked.push(e);
    } else if (prefixHit && (!e.markerSeason || e.markerSeason > season)) {
      // Arco sem marcador (ou de temporada futura): entra na
      // ordenação por ano. Marcador de temporada passada já
      // foi consumido — fora, senão desloca o índice do arco.
      arcs.push(e);
    }
  }
  // "Season 3" antes de "Season 3 Part 2" (título mais curto).
  marked.sort((a, b) => a.title.length - b.title.length);
  return { marked: marked.slice(0, 2), arcs };
}

async function fetchPage(url, opts) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, ...((opts && opts.headers) || {}) },
      method: (opts && opts.method) || 'GET',
      body: opts && opts.body,
      signal: controller.signal,
    });
    if (res.status === 403 || res.status === 429) {
      let cooldown = res.status === 403 ? BREAKER_MS : RATE_LIMIT_MS;
      const retryAfter = Number(res.headers.get('retry-after'));
      if (res.status === 429 && retryAfter > 0) {
        cooldown = Math.min(retryAfter * 1000, BREAKER_MS);
      }
      breakerUntil = Date.now() + cooldown;
      console.error('[AniBunker] ' + res.status + ': cooldown ' +
        Math.round(cooldown / 60000) + ' min');
      try { if (res.body) await res.body.cancel(); } catch (_) { /* ok */ }
      return null; // breaker: vazio legítimo temporário
    }
    return res;
  } finally {
    clearTimeout(timer);
  }
}

// Ano/total de episódios da página do título (cache 12 h) —
// só p/ ordenar arcos de temporada >1 sem marcador.
async function titleMeta(slug) {
  const hit = metaCache.get(slug);
  if (hit && Date.now() - hit.at < META_TTL_MS) return hit;
  const res = await fetchPage(BASE + '/anime/' + slug);
  if (!res) return null;
  if (!res.ok) throw new Error('AniBunker título HTTP ' + res.status);
  const text = (await res.text())
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const yearM = /\bAno:\s*(\d{4})\b/.exec(text);
  const countM = /Total Episódios:\s*(\d+)/.exec(text);
  const meta = {
    at: Date.now(),
    year: yearM ? Number(yearM[1]) : null,
    count: countM ? Number(countM[1]) : 0,
  };
  metaCache.set(slug, meta);
  while (metaCache.size > 200) metaCache.delete(metaCache.keys().next().value);
  return meta;
}

// Arco da temporada: ordena por ano, temporada N ≈ N-ésima
// entrada (primário único, sem reserva — reserva serviria
// episódio de outro arco). Arco único/curto não mapeia.
async function pickArc(arcs, season, episode, info) {
  if (arcs.length < 2) return null;
  // Sequencial de propósito: rajada paralela de páginas de
  // título ajuda a tomar 429; cache 12 h paga o custo 1x.
  const metas = [];
  for (const e of arcs.slice(0, 6)) {
    const meta = await titleMeta(e.slug);
    metas.push(meta ? { entry: e, year: meta.year, count: meta.count } : null);
    if (Date.now() < breakerUntil) break;
  }
  if (Date.now() < breakerUntil) return null;
  const year = info && info.year ? Number(info.year) : null;
  // count 0 = "Total Episódios" ausente na página (Hashira
  // Geiko-hen, 2026-12-20) — desconhecido mantém; 1-5 é
  // especial/OVA curto, fora da ordenação de temporada.
  const usable = metas.filter(Boolean).filter((m) =>
    (m.count === 0 || m.count >= 6) &&
    (!m.count || episode <= m.count) &&
    (!year || !m.year || m.year >= year - 1));
  if (usable.length < 2) return null;
  usable.sort((a, b) =>
    ((a.year || 9999) - (b.year || 9999)) ||
    a.entry.title.localeCompare(b.entry.title));
  const idx = season - 2;
  if (idx >= usable.length) return null;
  return usable[idx].entry;
}

const BLOCKED_HOST = /(googlevideo|blogger|sendvid|maxima|drive\.google|mega\.)/i;

async function resolveEpisode(entry, episode) {
  const epUrl = BASE + '/anime/' + entry.slug +
    '-episodio-' + episode + '-legendado';
  const res = await fetchPage(epUrl);
  if (!res) return null; // breaker
  if (res.status === 404) return null; // episódio inexistente
  if (!res.ok) throw new Error('AniBunker episódio HTTP ' + res.status);
  const html = await res.text();
  const players = [...html.matchAll(/data-player-id="([^"]+)"/g)]
    .map((m) => m[1]);
  if (!players.includes('url_hd')) return null; // só url_hd entra
  const vid = (/data-video-id="(\d+)"/.exec(html) || [])[1];
  if (!vid) return null;
  const loader = await fetchPage(BASE + '/php/loader.php', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Origin: BASE,
      Referer: epUrl,
      'X-Requested-With': 'XMLHttpRequest',
    },
    body: 'player_id=url_hd&video_id=' + encodeURIComponent(vid) +
      '&user_agent=' + encodeURIComponent(UA),
  });
  if (!loader) return null;
  if (!loader.ok) throw new Error('AniBunker loader HTTP ' + loader.status);
  let data = null;
  try { data = await loader.json(); } catch (_) { /* abaixo */ }
  const url = data && data.success && typeof data.url === 'string'
    ? data.url : '';
  if (!url.startsWith('https://')) return null;
  let host = '';
  try { host = new URL(url).hostname; } catch (_) { return null; }
  if (BLOCKED_HOST.test(host) || /\.m3u8(?:\?|$)/i.test(url) ||
      !/\.mp4(?:\?|$)/i.test(url)) return null;
  const probe = await probeMp4(url, {
    timeoutMs: 6000,
    cacheKey: 'anibunker:' + entry.slug + ':' + episode,
  });
  if (!probe.ok) {
    // Mídia 4xx (ex. Shingeki url_hd 404) = vazio legítimo;
    // erro de rede/timeout lança p/ não cachear vazio.
    if (probe.status && probe.status >= 400 && probe.status < 500) return null;
    throw new Error('AniBunker mídia indisponível (' +
      (probe.status || probe.error || '?') + ')');
  }
  return {
    name: 'AniBunker',
    title: 'Legendado',
    url,
    quality: probe.quality || '',
    headers: {},
  };
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  if (mediaType !== 'tv' || !season || !episode) return [];
  if (!info || (!info.title && !info.originalTitle)) return [];
  const lang = info.originalLanguage || null;
  if (lang && lang !== 'ja') return [];
  if (Date.now() < breakerUntil) return [];

  const queries = [...new Set([info.originalTitle, info.title]
    .map((t) => String(t || '').trim()).filter(Boolean))];
  let picked = { marked: [], arcs: [] };
  for (const q of queries) {
    const res = await fetchPage(BASE + '/search?q=' + encodeURIComponent(q));
    if (!res) return []; // breaker 403
    if (!res.ok) throw new Error('AniBunker busca HTTP ' + res.status);
    const cards = parseCards(await res.text());
    picked = pickCandidates(cards, season, info);
    if (picked.marked.length || picked.arcs.length >= 2) break;
  }
  let candidates = picked.marked;
  if (!candidates.length && picked.arcs.length) {
    const arc = await pickArc(picked.arcs, season, episode, info);
    if (arc) candidates = [arc];
  }
  for (const entry of candidates) {
    if (Date.now() < breakerUntil) return [];
    const stream = await resolveEpisode(entry, episode);
    if (stream) {
      console.log('[AniBunker] S' + season + 'E' + episode +
        ' tmdb=' + tmdbId + ' 1 stream (' + (stream.quality || 'sem qualidade') + ')');
      return [stream];
    }
  }
  return [];
}

module.exports = { getStreams };
module.exports._test = {
  normalize, seasonMarker, slugSeason, parseCards, pickCandidates,
  _breakerUntil: () => breakerUntil,
};
