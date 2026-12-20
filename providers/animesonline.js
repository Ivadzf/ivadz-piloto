const { normalizeNumerals } = require('../lib/numerals');
// providers/animesonline.js — provider AnimesOnline (v0.9.43, 2026-12-14)
//
// Fonte: animesonline.cloud (WordPress/DooPlay PT-BR), usada no
// Iracema e indicada pelo Davi. Anime é a base fraca do addon;
// AniZone segue bloqueado no IP da Render e AnimeFire toma 403
// Cloudflare de datacenter (ANIME-DAHMER-ANALISE.md).
//
// Cadeia (provada da VM + probe Render + play no celular do Davi):
//   1. Busca /?s=<título> — indexa EN/romaji/sinônimo (buscar
//      "Demon Slayer" acha kimetsu-no-yaiba; "Attack on Titan" acha
//      shingeki-no-kyojin). Cards result-item com slug/título/ano.
//      Temporada/arco e variante -dublado são slugs separados.
//   2. Casamento: tokens do título (antes/depois de ":") + ano do
//      card (temporada 1) + sufixo de temporada do slug (-2,
//      -2nd-season; arco sem número só p/ temporada >1 e nunca o
//      slug-base exato, que é a temporada 1). Filme/spin-off fora.
//      Sem casamento confiante -> [] (nunca chute).
//   3. Episódio direto /episodio/<slug>-episodio-NN (e
//      <slug>-dublado-episodio-NN p/ dublado; slug dublado da busca
//      como reserva — há typo tipo sousou-no-friere-dublado).
//      Fontes nomeadas no HTML (data-source-name alinhado a
//      data-animeq-source): só <source> direto MP4 entra; iframe
//      Blogger (URL assinada com IP) e embeds animeshd/strp2p
//      (resolve 404, mortos) ficam fora. Nome da fonte pode trazer
//      o áudio ("Legendado"/"Dublado" na mesma página) — manda no
//      rótulo; senão vale o slug (dublado vs legendado embutido).
//
// Mídia: MP4 direto em mangas.cloud/animes.click/animeflix.blog/
// feralhosting/aniplay/ccdn, sem assinatura. mangas/animes.click
// tomam 403 Cloudflare de datacenter mas TOCAM no celular (Davi,
// 2026-12-14) — quem busca é o player, então NÃO validamos mídia
// aqui (validar derrubaria fonte boa). animeflix.blog responde
// 206 de datacenter; ffprobe da fonte "FullHD / HLS" = 1280x720
// h264 (Frieren T1E1) — rótulo FHD/FullHD vira cartão 720p (não
// 1080p: o rótulo da origem mente), SD/HD sem qualidade.
// Cobertura 2026-12-14: 15/15 com fonte legendada, ~10/15 com
// dublado (slug -dublado ou fonte Dublado na página).
//
// Só séries com idioma original japonês (info.originalLanguage):
// sem isso, toda lista de série pagaria a busca (~90 KB). URL de
// mídia é caminho estável sem token — TTL 30 min (index.js).
// Falha transitória (rede/timeout/403/429/5xx na busca ou no
// episódio) LANÇA p/ não cachear vazio; sem match/episódio 404 é
// vazio legítimo [].

const BASE = 'https://animesonline.cloud';
const TIMEOUT_MS = 8000;
const UA = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';

async function fetchTimeout(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, {
      headers: { 'User-Agent': UA, Referer: BASE + '/' },
      signal: controller.signal, redirect: 'follow',
    });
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

const STOP = new Set(['todos', 'os', 'episodios', 'dublado', 'the', 'a', 'an',
  'e', 'o', 'para', 'do', 'da', 'de', 'em', 'no', 'na', 'um', 'uma']);
function tokens(s) {
  return new Set(normalize(s).split(' ').filter((t) => t && !STOP.has(t)));
}

function decodeEntities(s) {
  return String(s || '')
    .replace(/&#0?38;/g, '&').replace(/&amp;/g, '&').replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
}

// Cards da busca DooPlay: slug, título, ano (no meta do card).
function parseCandidates(html) {
  const out = [];
  for (const chunk of String(html).split('result-item').slice(1)) {
    const m = chunk.match(
      /href="https:\/\/animesonline\.cloud\/anime\/([^"]+)".*?class="title"><a[^>]*>([^<]+)<\/a>/s);
    if (!m) continue;
    const slug = m[1];
    if (out.some((c) => c.slug === slug)) continue;
    const rest = chunk.slice(m.index + m[0].length, m.index + m[0].length + 800)
      .replace(/<[^>]+>/g, ' ');
    const ym = rest.match(/\b(?:19|20)\d\d\b/);
    out.push({
      slug,
      title: decodeEntities(m[2]).trim(),
      year: ym ? Number(ym[0]) : null,
    });
  }
  return out;
}

function seasonHint(slug) {
  const m = slug.match(/-(\d+)(?:st|nd|rd|th)-season$/) ||
    slug.match(/-season-(\d+)$/) || slug.match(/-(\d+)$/);
  return m ? Number(m[1]) : null;
}

// Escolhe o slug legendado da temporada pedida. Confiança: tokens
// batendo, ou ano exato na temporada 1 (sinônimo romaji sem token
// comum, ex.: Attack on Titan -> shingeki-no-kyojin 2013), ou
// sufixo de temporada batendo.
function pickSlug(cands, queries, year, season) {
  const qt = new Set();
  for (const q of queries) for (const t of tokens(q)) qt.add(t);
  if (!qt.size) return null;
  const scored = [];
  for (const c of cands) {
    const slug = c.slug;
    if (slug.endsWith('-dublado')) continue;
    if (/(movie|filme|memories|special|ova|vigilantes)/.test(slug)) continue;
    const tt = tokens(c.title + ' ' + slug.replace(/-/g, ' '));
    let inter = 0;
    for (const t of qt) if (tt.has(t)) inter++;
    const sim = tt.size ? inter / Math.min(qt.size, tt.size) : 0;
    const sh = seasonHint(slug);
    let score = sim * 10 - slug.length / 100;
    if (season === 1) {
      if (sh !== null && sh !== 1) continue;
      if (year && c.year && Math.abs(c.year - year) <= 1) score += 6;
      else if (year && c.year) score -= 6;
    } else {
      if (sh === season) score += 8;
      else if (sh !== null) continue;
      else {
        // Arco sem número. Slug-base exato (tokens == query) é a
        // temporada 1 — fora; arco tem token a mais no slug.
        const slugToks = tokens(slug.replace(/-/g, ' '));
        if (slugToks.size <= qt.size) continue;
        score -= 1;
      }
    }
    scored.push({ score, sim, c });
  }
  scored.sort((a, b) => b.score - a.score);
  if (!scored.length) return null;
  const top = scored[0];
  const yearOk = season === 1 && year && top.c.year && Math.abs(top.c.year - year) <= 1;
  const seasonOk = season > 1 && seasonHint(top.c.slug) === season;
  if (top.sim >= 0.5 || (yearOk && top.sim >= 0.25) ||
      (yearOk && scored.length === 1) || (seasonOk && top.sim >= 0.4)) {
    return top.c;
  }
  return null;
}

// Fontes diretas da página do episódio: nome do servidor alinhado
// por índice (data-source-name <-> data-animeq-source). Só <source>
// MP4; iframe (Blogger/animeshd/strp2p) fora.
function parseSources(html) {
  const names = [...String(html).matchAll(/data-source-name="([^"]+)"/g)].map((m) => m[1]);
  const out = [];
  const re = /data-animeq-source="(\d+)"(.*?)(?=data-animeq-source=|animeq-player__autoplay-notice)/gs;
  for (const m of String(html).matchAll(re)) {
    const name = names[Number(m[1])] || '';
    for (const sm of m[2].matchAll(/<source src="([^"]+)"/g)) {
      out.push({ name, url: decodeEntities(sm[1]) });
    }
  }
  return out;
}

async function episodeSources(slug, episode) {
  const ep = String(episode).padStart(2, '0');
  const res = await fetchTimeout(BASE + '/episodio/' + slug + '-episodio-' + ep);
  if (res.status === 404) return null; // episódio/slug inexistente: vazio legítimo
  if (!res.ok) throw new Error('AnimesOnline episódio HTTP ' + res.status);
  return parseSources(await res.text());
}

function qualityOf(name) {
  // Rótulo da origem mente ("FullHD / HLS" é MP4 720p real,
  // ffprobe 2026-12-14): FHD/FullHD -> 720p; resto sem qualidade.
  return /fhd|full\s*hd/i.test(name || '') ? '720p' : '';
}

function toStreams(sources, defaultAudio) {
  const out = [];
  const seen = new Set();
  // Melhor tier primeiro; no máximo 2 por áudio (principal + reserva).
  const sorted = (sources || []).slice().sort((a, b) =>
    (qualityOf(b.name) ? 1 : 0) - (qualityOf(a.name) ? 1 : 0));
  const perAudio = {};
  for (const s of sorted) {
    if (!/^https?:\/\//.test(s.url) || seen.has(s.url)) continue;
    seen.add(s.url);
    let audio = defaultAudio;
    if (/dublado/i.test(s.name)) audio = 'Dublado';
    else if (/legendado/i.test(s.name)) audio = 'Legendado';
    perAudio[audio] = (perAudio[audio] || 0) + 1;
    if (perAudio[audio] > 2) continue;
    out.push({
      title: audio,
      url: s.url,
      quality: qualityOf(s.name),
      headers: { 'User-Agent': UA, Referer: BASE + '/' },
    });
  }
  return out;
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  if (mediaType !== 'tv' || !season || !episode) return [];
  // Só anime: idioma original japonês (TMDB). Sem a chave do TMDB
  // o idioma vem null e o provider não roda — custo de busca em
  // toda lista de série não se paga.
  if (!info || info.originalLanguage !== 'ja') return [];
  const title = String(info.title || '').trim();
  if (!title) return [];
  const queries = [title];
  if (title.includes(':')) {
    queries.push(title.split(':')[0].trim(), title.split(':').slice(1).join(':').trim());
  }
  // Título PT longo sem romaji ("Frieren e a Jornada para o Além")
  // não casa na busca; a primeira palavra costuma ser o nome.
  const firstWord = title.split(/\s+/)[0];
  if (firstWord && firstWord.length >= 4 && !queries.includes(firstWord)) {
    queries.push(firstWord);
  }
  let cands = [];
  let pick = null;
  for (const q of queries) {
    if (!q) continue;
    const res = await fetchTimeout(BASE + '/?s=' + encodeURIComponent(q));
    if (!res.ok) throw new Error('AnimesOnline busca HTTP ' + res.status);
    cands = parseCandidates(await res.text());
    pick = pickSlug(cands, queries, info.year, season);
    if (pick) break;
  }
  if (!pick) return [];

  // Legendado e dublado em paralelo (página ~2,5 s cada).
  const dubSlugGuess = pick.slug + '-dublado';
  const [legSrc, dubSrc] = await Promise.all([
    episodeSources(pick.slug, episode),
    episodeSources(dubSlugGuess, episode),
  ]);
  let streams = toStreams(legSrc, 'Legendado');
  if (dubSrc && dubSrc.length) {
    streams = streams.concat(toStreams(dubSrc, 'Dublado'));
  } else {
    // Slug dublado da busca pode diferir do palpite (typo da origem).
    const alt = cands.find((c) => c.slug.endsWith('-dublado') &&
      c.slug !== dubSlugGuess &&
      seasonHint(c.slug.slice(0, -8)) === seasonHint(pick.slug));
    if (alt) {
      const altSrc = await episodeSources(alt.slug, episode);
      if (altSrc && altSrc.length) streams = streams.concat(toStreams(altSrc, 'Dublado'));
    }
  }
  // Dedupe final por URL (página legendada às vezes já traz a
  // fonte Dublado; a página dublada repetiria a mesma URL).
  const seen = new Set();
  return streams.filter((s) => !seen.has(s.url) && seen.add(s.url));
}

module.exports = { getStreams };
