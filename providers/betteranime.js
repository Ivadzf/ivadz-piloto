const { normalizeNumerals } = require('../lib/numerals');
// providers/betteranime.js — provider BetterAnime (2026-12-15)
//
// Fonte: betteranime.lol (WordPress tema animesdigital), sem login.
// Análise + probe Render em APPS-ANIME-2026-12-15-ANALISE.md:
// busca/páginas 200 do IP da Render sem challenge, mídia
// cross-IP ok, ressalva Blogspot 429 intermitente. Ganho é
// redundância de anime (teto 720p igual AnimesOnline/Otakulogia/
// Animy), cadeia mais frágil e lenta — breaker + caches abaixo.
//
// Cadeia (provada da VM 2026-12-15, Kimetsu dub E1 e Jujutsu
// leg E1 ponta a ponta):
//   1. Busca /pesquisa/<query>/ — só romaji ("Demon Slayer"
//      vazio, "Kimetsu no Yaiba" acha). originalTitle primeiro,
//      título de exibição e parte após ":" como reserva. Cards
//      itemA: slug /anime/a/<slug> (com lixo numérico do WP,
//      ex. kimetsu-no-yaiba-198 leg / kimetsu-no-yaiba-2 dub) e
//      título limpo em span.title_anime. Dub/leg são entradas
//      separadas; marcador confiável é o sufixo "Dublado" do
//      TÍTULO (slug nem sempre traz: jujutsukdu009t é o dub do
//      Jujutsu, kimetsu-...-movie-... sem -dublado é dub) —
//      slug com "dublado" entra como sinal secundário.
//   2. Casamento: título normalizado em frase completa (variante
//      do originalTitle/título, incl. antes/depois de ":") após
//      tirar sufixo Dublado e temporada explícita ("Jujutsu
//      Kaisen 2", "2 Dublado", temporada/season N, romano II+).
//      Temporada 1 aceita sem número ou "1"; temporada >1 exige
//      número explícito batendo — arco sem número (Yuukaku-hen)
//      NÃO casa (numeração de arco × TMDB não é confiável).
//      Filme (sufixo Filme) fora. Sem casamento -> [].
//   3. Página do anime: episódios item_ep com texto "Episódio N"
//      no title_anime -> /video/a/<id>. (Há item sem número —
//      "Episódio " vazio — ignorado; número nunca sai da data.)
//   4. Página do episódio: só o "Player 2" (#player2). O "Player
//      FHD" (api.anivideo.net) está quebrado na origem
//      (403 DOMAIN_NOT_ALLOWED p/ o próprio site) — ignorado.
//      Iframe do Player 2: betteranime.lol/<segmento>/<índice>/
//      bg.mp4?p=2 — segmento base64 = URL do post Blogspot com
//      todos os episódios, índice = episódio-1. Segmento opaco
//      não-base64 existe (Kimetsu legendado): não decodifica p/
//      *.blogspot.com -> pula essa opção sem quebrar a outra.
//   5. Post Blogspot: iframes blogger.com/video.g?token=... em
//      ordem, rótulos "0Ep01","1Ep02"... antes de cada um —
//      episódio escolhido pelo rótulo, índice da URL como
//      reserva. Post é estático: tokens em cache 24 h (teto).
//   6. video.g fresco por request (URL googlevideo expira ~8 h
//      e traz ip nos parâmetros, mas cross-IP provado VM/Render):
//      itag 22 = MP4 720p direto sem Referer; itag 18 (360p) só
//      como reserva honesta se o 22 faltar. ATENÇÃO (medido da VM
//      2026-12-15): a URL é presa ao UA EXATO usado no video.g —
//      Chrome 130 vs 131, UA Android, ExoPlayer e mpv tomam 403;
//      mesmo UA = 206. Por isso a stream devolve headers com o
//      UA do provider (sem isso o lib/streams injeta o BROWSER_UA
//      dele e o player toma 403). Cliente que ignora proxyHeaders
//      (AOTV hoje) não toca esta fonte até o fix no app; no Nuvio
//      é MP4 único (sem segmento), headers na requisição inicial.
//
// Só série; gate idioma original japonês quando conhecido
// (desconhecido roda — busca romaji sem match volta []).
// Cloudflare sensível: UA Chrome + Referer do site em toda
// página, ritmo é o do job (dub/leg em paralelo, sem rajada).
// Blogspot 429 intermitente do IP da Render (probe 2026-12-15):
// breaker pausa 10 min, depois 1 prova (meia-abertura).
// Caches de módulo (banda Render): busca 6 h, mapa de episódios
// 6 h, segmento do episódio 24 h, tokens do post 24 h — título
// quente custa só o video.g (~27 KB/áudio); frio ~430 KB.
// Timeouts curtos (3,5 s/req, deadline 10,5 s) cabendo no job
// de 12 s. Transitório (rede/timeout/403/429/5xx) lança p/ não
// cachear vazio; sem match/episódio 404/segmento opaco é [].

const BASE = 'https://betteranime.lol';
const TIMEOUT_MS = 3500;
const DEADLINE_MS = 10500;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

async function fetchTimeout(url, referer, deadline) {
  const left = deadline - Date.now();
  if (left <= 0) {
    const err = new Error('BetterAnime deadline');
    err.transient = true;
    throw err;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(TIMEOUT_MS, left));
  try {
    return await fetch(url, {
      headers: { 'User-Agent': UA, Referer: referer || BASE + '/' },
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

function decodeEntities(s) {
  return String(s || '')
    .replace(/&#0?38;/g, '&').replace(/&amp;/g, '&').replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&#8211;|&#8212;/g, '-');
}

// --- caches de módulo (TTL + teto, poda por inserção) -----------
function makeCache(cap) {
  const map = new Map();
  return {
    get(key) {
      const e = map.get(key);
      if (!e) return undefined;
      if (Date.now() - e.at > e.ttl) { map.delete(key); return undefined; }
      return e.value;
    },
    set(key, value, ttl) {
      if (map.has(key)) map.delete(key);
      map.set(key, { at: Date.now(), ttl, value });
      while (map.size > cap) map.delete(map.keys().next().value);
    },
  };
}
const H = 60 * 60 * 1000;
const searchCache = makeCache(200);   // query normalizada -> candidatos
const episodeCache = makeCache(200);  // URL do anime -> { ep: url }
const segmentCache = makeCache(500);  // URL do episódio -> {post,index}|null
const tokenCache = makeCache(100);    // URL do post -> [{ep,token}]

// --- breaker 429 Blogspot/blogger (estilo FSHD/AnimeZeY) --------
const BREAKER_PAUSE_MS = 10 * 60 * 1000;
const breaker = { openUntil: 0, probing: false, lastSkipLogAt: 0 };

function breakerGate() {
  const now = Date.now();
  if (now < breaker.openUntil) {
    if (now - breaker.lastSkipLogAt > 60 * 1000) {
      breaker.lastSkipLogAt = now;
      console.log('[BetterAnime] breaker Blogspot aberto (429), pulando sem rede por mais ' +
        Math.ceil((breaker.openUntil - now) / 1000) + 's');
    }
    return { allowed: false, probe: false };
  }
  if (breaker.openUntil > 0) {
    if (breaker.probing) return { allowed: false, probe: false };
    breaker.probing = true;
    console.log('[BetterAnime] breaker Blogspot meia-aberto: chamada de prova');
    return { allowed: true, probe: true };
  }
  return { allowed: true, probe: false };
}

function breakerTrip() {
  breaker.openUntil = Date.now() + BREAKER_PAUSE_MS;
  breaker.probing = false;
  console.log('[BetterAnime] Blogspot 429, breaker aberto por 10 min');
}

function breakerOk(probe) {
  if (probe) {
    breaker.openUntil = 0;
    breaker.probing = false;
    console.log('[BetterAnime] prova Blogspot ok, breaker fechado');
  }
}

function breakerRelease(probe) {
  // Erro que não é 429 na prova: libera a meia-abertura sem
  // reabrir nem fechar — próxima chamada prova de novo.
  if (probe) breaker.probing = false;
}

// --- busca e casamento -------------------------------------------
function titleVariants(info) {
  const out = new Set();
  for (const t of [info.originalTitle, info.title]) {
    const s = String(t || '').trim();
    if (!s) continue;
    out.add(normalize(s));
    if (s.includes(':')) {
      out.add(normalize(s.split(':')[0]));
      out.add(normalize(s.split(':').slice(1).join(':')));
    }
  }
  out.delete('');
  return out;
}

function searchQueries(info) {
  const seen = new Set();
  const out = [];
  const push = (s) => {
    const q = String(s || '').trim();
    // Query sem letra latina (originalTitle em japonês) não casa
    // na busca romaji — nem gastar a requisição.
    if (!q || !/[a-z]/i.test(normalize(q))) return;
    const k = normalize(q);
    if (seen.has(k)) return;
    seen.add(k);
    out.push(q);
  };
  push(info.originalTitle); // romaji primeiro
  push(info.title);
  for (const t of [info.title, info.originalTitle]) {
    const s = String(t || '');
    if (s.includes(':')) push(s.split(':').slice(1).join(':'));
  }
  return out.slice(0, 3);
}

// Cards itemA da busca: URL do anime + título limpo.
function parseCandidates(html) {
  const out = [];
  const re = /<a href="(https:\/\/betteranime\.lol\/anime\/[^"]+)"[^>]*>.*?<span class="title_anime">([^<]+)<\/span>/gs;
  for (const m of String(html).matchAll(re)) {
    const url = m[1];
    if (out.some((c) => c.url === url)) continue;
    out.push({ url, title: decodeEntities(m[2]).trim() });
  }
  return out;
}

const ROMAN = { ii: 2, iii: 3, iv: 4, v: 5 };

// Título do card -> { base, season, audio, film } normalizado.
// "Jujutsu Kaisen 2 Dublado" -> base "jujutsu kaisen", season 2,
// audio Dublado. Número final só vira temporada se 1..12 e a
// frase inteira não casou antes (Mob Psycho 100 fica inteiro).
function parseCardTitle(card, variants) {
  let t = normalize(card.title);
  let audio = 'Legendado';
  if (/\bdublad[oa]$/.test(t)) {
    audio = 'Dublado';
    t = t.replace(/\s*dublad[oa]$/, '').trim();
  } else if (/dublado/.test(card.url)) {
    audio = 'Dublado';
  }
  if (/\bfilme$/.test(t) || /\bmovie\b/.test(t)) {
    return { base: t, season: null, audio, film: true };
  }
  if (variants.has(t)) return { base: t, season: null, audio, film: false };
  let m = t.match(/^(.*?)\s+(?:temporada|season)\s+0*(\d{1,2})$/) ||
    t.match(/^(.*?)\s+0*(\d{1,2})(?:st|nd|rd|th)\s+season$/) ||
    t.match(/^(.*?)\s+0*(\d{1,2})$/);
  if (m && Number(m[2]) >= 1 && Number(m[2]) <= 12) {
    return { base: m[1].trim(), season: Number(m[2]), audio, film: false };
  }
  m = t.match(/^(.*?)\s+(ii|iii|iv|v)$/);
  if (m) return { base: m[1].trim(), season: ROMAN[m[2]], audio, film: false };
  // Temporada só no slug (título sem número): -temporada-N etc.
  const sm = card.url.match(/-(?:temporada|season)-0*(\d{1,2})(?:[-/]|$)/) ||
    card.url.match(/-0*(\d{1,2})(?:st|nd|rd|th)-season(?:[-/]|$)/);
  return { base: t, season: sm ? Number(sm[1]) : null, audio, film: false };
}

// Escolhe no máximo um card por áudio p/ a temporada pedida.
function pickCards(cands, variants, season) {
  const picks = {};
  for (const c of cands) {
    const p = parseCardTitle(c, variants);
    if (p.film || !variants.has(p.base)) continue;
    if (season === 1) {
      if (p.season !== null && p.season !== 1) continue;
    } else if (p.season !== season) {
      continue; // temporada >1 exige número explícito batendo
    }
    if (!picks[p.audio]) picks[p.audio] = { url: c.url, audio: p.audio };
  }
  return picks;
}

async function search(query, deadline) {
  const key = normalize(query);
  const cached = searchCache.get(key);
  if (cached !== undefined) return cached;
  const url = BASE + '/pesquisa/' + encodeURIComponent(query) + '/';
  const res = await fetchTimeout(url, BASE + '/', deadline);
  if (res.status === 404) {
    searchCache.set(key, [], 30 * 60 * 1000);
    return [];
  }
  if (!res.ok) throw new Error('BetterAnime busca HTTP ' + res.status);
  const cands = parseCandidates(await res.text());
  // Vazio pode ser romaji errado ou soluço do site: TTL curto.
  searchCache.set(key, cands, cands.length ? 6 * H : 30 * 60 * 1000);
  return cands;
}

// --- episódios ----------------------------------------------------
// item_ep: link /video/... + title_anime "... Episódio N" (número
// no fim do texto; item sem número é ignorado, data nunca conta).
function parseEpisodes(html) {
  const eps = {};
  const re = /<a href="(https:\/\/betteranime\.lol\/video\/[^"]+)"[^>]*>.*?<div class="title_anime">([^<]+)<\/div>/gs;
  for (const m of String(html).matchAll(re)) {
    const mm = decodeEntities(m[2]).trim().match(/Epis[óo]dio\s+0*(\d+)\s*$/i);
    if (mm && !eps[Number(mm[1])]) eps[Number(mm[1])] = m[1];
  }
  return eps;
}

async function episodeMap(animeUrl, referer, deadline) {
  const cached = episodeCache.get(animeUrl);
  if (cached !== undefined) return cached;
  const res = await fetchTimeout(animeUrl, referer, deadline);
  if (res.status === 404) return null; // slug morto: vazio legítimo
  if (!res.ok) throw new Error('BetterAnime anime HTTP ' + res.status);
  const eps = parseEpisodes(await res.text());
  if (Object.keys(eps).length) episodeCache.set(animeUrl, eps, 6 * H);
  return eps;
}

// Player 2 da página do episódio -> { post, index } ou null
// (sem player2, ou segmento opaco que não decodifica p/ Blogspot).
function parsePlayer2(html) {
  const m = String(html).match(/id="player2"[^>]*>\s*<iframe[^>]+src="([^"]+)"/);
  if (!m) return null;
  const src = decodeEntities(m[1]);
  const um = src.match(/^https:\/\/betteranime\.lol\/([^/?#]+)(?:\/(\d+))?\/bg\.mp4(?:\?|$)/) ||
    src.match(/^https:\/\/betteranime\.lol\/([^/?#]+)\/(\d+)(?:\/\d+)?\/bg\.mp4(?:\?|$)/);
  if (!um) return null;
  let post = null;
  try {
    const seg = um[1].replace(/-/g, '+').replace(/_/g, '/');
    const decoded = Buffer.from(seg, 'base64').toString('utf8');
    if (/^https:\/\/[a-z0-9-]+\.blogspot\.com\/[^\s"']+\.html$/.test(decoded)) {
      post = decoded;
    }
  } catch { /* segmento opaco: pula a opção */ }
  if (!post) return null;
  const index = um[2] !== undefined ? Number(um[2]) : null;
  return { post, index };
}

async function episodeSegment(episodeUrl, referer, deadline) {
  const cached = segmentCache.get(episodeUrl);
  if (cached !== undefined) return cached;
  const res = await fetchTimeout(episodeUrl, referer, deadline);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('BetterAnime episódio HTTP ' + res.status);
  const seg = parsePlayer2(await res.text());
  // Segmento é estático (24 h); null pode ser soluço — 30 min.
  segmentCache.set(episodeUrl, seg, seg ? 24 * H : 30 * 60 * 1000);
  return seg;
}

// --- Blogspot -> video.g -> googlevideo ---------------------------
// Tokens do post em ordem, com rótulo "NEpMM" quando presente.
function parsePostTokens(html) {
  const out = [];
  let pendingEp = null;
  const re = /<div>\d+Ep0*(\d+)<\/div>|blogger\.com\/video\.g\?token=([^&"']+)/g;
  let m;
  while ((m = re.exec(String(html))) !== null) {
    if (m[1] !== undefined) {
      pendingEp = Number(m[1]);
    } else {
      out.push({ ep: pendingEp, token: decodeEntities(m[2]) });
      pendingEp = null;
    }
  }
  return out;
}

async function postTokens(postUrl, referer, deadline) {
  const cached = tokenCache.get(postUrl);
  if (cached !== undefined) return cached;
  const gate = breakerGate();
  if (!gate.allowed) return null; // pausa 429: sem rede, vazio limpo
  try {
    const res = await fetchTimeout(postUrl, referer, deadline);
    if (res.status === 429) {
      breakerTrip();
      const err = new Error('BetterAnime Blogspot HTTP 429');
      err.status = 429;
      throw err;
    }
    if (res.status === 404) { breakerOk(gate.probe); return null; }
    if (!res.ok) throw new Error('BetterAnime Blogspot HTTP ' + res.status);
    const tokens = parsePostTokens(await res.text());
    breakerOk(gate.probe);
    if (tokens.length) tokenCache.set(postUrl, tokens, 24 * H);
    return tokens;
  } catch (err) {
    if (!err || err.status !== 429) breakerRelease(gate.probe);
    throw err;
  }
}

// URL googlevideo do video.g: itag 22 (720p), reserva itag 18.
function parseVideoG(html) {
  const dec = decodeEntities(String(html))
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\\//g, '/');
  const byItag = {};
  for (const m of dec.matchAll(/https:\/\/[a-z0-9.-]*googlevideo\.com\/videoplayback\?[^"'<>\s\]]+/g)) {
    const itag = (m[0].match(/[?&]itag=(\d+)/) || [])[1];
    if (itag && !byItag[itag]) byItag[itag] = m[0];
  }
  if (byItag['22']) return { url: byItag['22'], quality: '720p' };
  if (byItag['18']) return { url: byItag['18'], quality: '360p' };
  return null;
}

async function resolveVideoG(token, postUrl, deadline) {
  const gate = breakerGate();
  if (!gate.allowed) return null;
  const origin = new URL(postUrl).hostname;
  const url = 'https://www.blogger.com/video.g?token=' +
    encodeURIComponent(token) + '&origin=' + encodeURIComponent(origin);
  try {
    const res = await fetchTimeout(url, postUrl, deadline);
    if (res.status === 429) {
      breakerTrip();
      const err = new Error('BetterAnime video.g HTTP 429');
      err.status = 429;
      throw err;
    }
    if (!res.ok) throw new Error('BetterAnime video.g HTTP ' + res.status);
    const media = parseVideoG(await res.text());
    breakerOk(gate.probe);
    return media;
  } catch (err) {
    if (!err || err.status !== 429) breakerRelease(gate.probe);
    throw err;
  }
}

// Um áudio ponta a ponta. null = vazio legítimo (sem episódio,
// segmento opaco, breaker aberto); transitório lança.
async function resolveAudio(pick, episode, searchUrl, deadline) {
  const eps = await episodeMap(pick.url, searchUrl, deadline);
  if (!eps || !eps[episode]) return null;
  const seg = await episodeSegment(eps[episode], pick.url, deadline);
  if (!seg) return null;
  const tokens = await postTokens(seg.post, eps[episode], deadline);
  if (!tokens || !tokens.length) return null;
  // Rótulo do post manda; índice da URL (episódio-1) é reserva.
  let entry = tokens.find((t) => t.ep === episode);
  if (!entry && seg.index !== null && tokens[seg.index] &&
      tokens[seg.index].ep === null) {
    entry = tokens[seg.index];
  }
  if (!entry && seg.index === null && tokens[episode - 1] &&
      tokens[episode - 1].ep === null) {
    entry = tokens[episode - 1];
  }
  if (!entry) return null;
  const media = await resolveVideoG(entry.token, seg.post, deadline);
  if (!media) return null;
  // headers: UA idêntico ao do video.g (URL presa ao UA, ver topo).
  return {
    title: pick.audio, url: media.url, quality: media.quality,
    headers: { 'User-Agent': UA },
  };
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  if (mediaType !== 'tv' || !season || !episode) return [];
  // Só anime: idioma original japonês quando conhecido; sem a
  // informação roda mesmo assim (busca romaji filtra no match).
  if (info && info.originalLanguage && info.originalLanguage !== 'ja') return [];
  if (!info) return [];
  const variants = titleVariants(info);
  const queries = searchQueries(info);
  if (!variants.size || !queries.length) return [];
  const deadline = Date.now() + DEADLINE_MS;

  let picks = {};
  let searchUrl = BASE + '/';
  for (const q of queries) {
    searchUrl = BASE + '/pesquisa/' + encodeURIComponent(q) + '/';
    const cands = await search(q, deadline);
    picks = pickCards(cands, variants, season);
    if (picks.Dublado && picks.Legendado) break;
    // Um áudio só pode ser o que existe; mas se a próxima query
    // é outra grafia do mesmo título, ela pode trazer o par.
    // Só continua se nada casou — banda manda.
    if (picks.Dublado || picks.Legendado) break;
  }
  const list = [picks.Dublado, picks.Legendado].filter(Boolean);
  if (!list.length) return [];

  const settled = await Promise.allSettled(
    list.map((p) => resolveAudio(p, episode, searchUrl, deadline)));
  const streams = [];
  let firstError = null;
  for (const r of settled) {
    if (r.status === 'fulfilled' && r.value) streams.push(r.value);
    else if (r.status === 'rejected' && !firstError) firstError = r.reason;
  }
  // Um áudio resolvido volta mesmo se o outro falhou transitório;
  // nada resolvido + erro transitório lança (não cacheia vazio).
  if (!streams.length && firstError) throw firstError;
  const seen = new Set();
  return streams.filter((s) => !seen.has(s.url) && seen.add(s.url));
}

module.exports = { getStreams };
