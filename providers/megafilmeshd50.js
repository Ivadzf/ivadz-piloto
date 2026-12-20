const { normalizeNumerals } = require('../lib/numerals');
// providers/megafilmeshd50.js — provider MegaFilmesHD50 (v0.9.8, 2026-12-09)
//
// Fonte: megafilmeshd.city (v0.9.74; era .center, que virou 404
// na busca — probe VPS IP BR 2026-12-19) — IPS (Invision Community) + app videobox, filmes + séries
// PT-BR, dublado e legendado. Cadeia provada em LEVA-LIETBR-6-ANALISE.md
// §1 (VM, tudo como guest, sem login, sem Turnstile):
//
//   1. Sessão: GET na homepage captura o cookie `ips4_IPSSessionFront`
//      (Set-Cookie). A busca SÓ funciona via POST com esse cookie +
//      header `X-Requested-With: XMLHttpRequest` — o GET direto dá 403
//      "Sorry, you do not have permission for that!" (erro 2VB4/1).
//      O cookie fica guardado em módulo (mesmo padrão do Kairou) e é
//      renovado no próximo 403.
//   2. Busca: POST `/?app=videobox&module=video&controller=index&
//      do=buscarContent` (form `q=<título>`) -> 200 JSON `{html}` com
//      os cartões (`/filmes/online/<slug>-<id>/`, `/series/online/
//      <slug>-<id>/`, `<h3>` título + `<p>` ano). Casa-se por título
//      normalizado (+ ano, quando o info traz) — nunca se pega o 1º
//      da lista (`q=breaking bad` devolve 10 resultados).
//   3. Série: `GET ...&do=episodesList&id=<id>&season=<s>` -> 200 JSON
//      `{episodes:[{number, title, url}]}`; o id do episódio sai do
//      fim da URL (`-3425/`). Filme: o id já vem do cartão da busca.
//   4. `GET ...&do=playerData&id=<id>` (header XHR) -> 200 JSON:
//      `players[]` (`{label, url}` — base do embed, ex. Byse
//      `https://bysebuho.com/e/`) + `servers_dub` / `servers_leg`
//      (`byse=<código>&mixdrop=...&...`, com `&amp;` escapado).
//   5. SÓ BYSE (MixDrop: MP4 403 da VM; DoodStream: 403 CF; Streamtape:
//      código `hide` / 404 — nenhum dos três foi provado, NÃO entram).
//      Embed `https://bysebuho.com/e/<código>` -> fluxo Byse via o
//      `lib/byse.js` já existente, sem adaptação (parentPage = ficha
//      do título no .city). PoW dificuldade 12 (<100 ms nos testes).
//   6. Master `.m3u8` do CDN (`edge<N>-<região>-sprintcdn.<id>.com/
//      hls2/...`, mesmo CDN do Pomfy/Streamberry) validado (#EXTM3U)
//      e servido DIRETO (proxy desmontado desde a v0.9.20). O CDN
//      exige o UA do cliente Android do Byse (UA de Windows dá
//      404) — o UA + Referer vão nos headers da stream.
//
// Áudio: vem de QUAL lista o código saiu (`servers_dub` -> Dublado,
// `servers_leg` -> Legendado) — o master é variante única sem
// #EXT-X-MEDIA (áudio muxado, sem declaração) e o Byse devolve
// `tracks: []` nos dois áudios. O legendado ENTROU porque o mesmo
// fluxo Byse foi provado localmente (BB 1x1 LEG: master 200, 632 B,
// variante 1280x720). Ressalva: nenhuma legenda é declarada no
// master nem no playback — a legenda do legendado é presumivelmente
// embutida no vídeo (não provado); o teste no celular decide.
//
// Qualidade: da MAIOR altura do master (não do label "1080p" do
// Byse — o LEG do BB 1x1 traz label 1080p mas o master é 1280x720;
// o cartão tem que dizer 720p, que é o vídeo real). CdD DUB:
// variante 1920x1032 -> 1080p; BB 1x1 DUB: 1920x1080 -> 1080p;
// BB 1x1 LEG: 1280x720 -> 720p.
//
// FRESCO por request (fora do cache de 10 min): o master é URL
// assinada com ~3 h de vida (`e=10800`, expiresAt do playback ~3 h
// à frente) — mesmo motivo do Streamberry/Pomfy/Kairou.
//
// Limitação conhecida (mesma do TopFlix/FilmeFlix): a busca é por
// título PT-BR — sem TMDB_API_KEY o título chega em inglês pelo
// Cinemeta ("City of God") e a busca não acha; com a chave no
// servidor, funciona. Título inexistente / fora do catálogo -> [].
//
// RISCOS (server-side, não do código): a dificuldade do PoW hoje é 12
// (<1 s), mas era 16 em 2026-11-10 — a 16 o PoW leva 18–87 s e o
// provider estoura o timeout de 12 s. A dificuldade é lida do captcha
// (nunca hardcodada) e logada pelo lib/byse.js.

const { resolveByse } = require('../lib/byse');
const { qualityFromMaster } = require('../lib/mp4probe');

const BASE = 'https://www.megafilmeshd.city'; // v0.9.74: dominio novo (probe VPS 2026-12-19)
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const FETCH_TIMEOUT_MS = 6000;
// Breaker Cloudflare (v0.9.74): rajada de listas disparou
// cf-mitigated: challenge na homepage (403) em 2026-12-19.
// Challenge nunca se fura: cooldown 30 min devolvendo [] rapido
// (sem segurar a lista nem martelar o site).
let breakerUntil = 0;
// Caches de busca/playerData (codigos Byse estaveis; master
// assinado continua fresco): menos requests ao site por titulo
// repetido = menos pressao no CF e cadeia mais curta.
const searchCache = new Map(); // titulo norm -> { at, cards }
const playerDataCache = new Map(); // videoId -> { at, pd }
const SITE_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

// Cookie da sessão IPS (`ips4_IPSSessionFront=<valor>`) — capturado do
// Set-Cookie do GET na homepage e reutilizado entre chamadas; renovado
// no próximo 403 (mesmo padrão do Kairou).
let sessionCookie = '';

async function fetchTimeout(url, { headers = {}, method = 'GET', body } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { headers, method, body, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// Guarda o `ips4_IPSSessionFront` de um Set-Cookie (só o par nome=valor).
function storeSessionCookie(res) {
  try {
    const raw = typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : [res.headers.get('set-cookie') || ''];
    for (const c of raw) {
      const m = /ips4_IPSSessionFront=([^;\s]+)/.exec(String(c || ''));
      if (m) { sessionCookie = `ips4_IPSSessionFront=${m[1]}`; return; }
    }
  } catch (_) { /* sem cookie na resposta */ }
}

// Cria/renova a sessão: GET na homepage e captura o Set-Cookie.
async function createSession() {
  const res = await fetchTimeout(BASE + '/', { headers: { 'User-Agent': UA } });
  storeSessionCookie(res);
  if (res.status === 403) {
    breakerUntil = Date.now() + 30 * 60 * 1000;
    console.error('[MegaFilmesHD50] 403 homepage (challenge CF?): cooldown 30 min');
  }
  if (!res.ok) throw new Error(`HTTP ${res.status} na homepage ${BASE}`);
  if (!sessionCookie) throw new Error('Homepage não devolveu o cookie ips4_IPSSessionFront');
  return sessionCookie;
}

// Headers do site: UA + XHR + Referer + cookie de sessão (quando há).
function siteHeaders(referer) {
  const h = {
    'User-Agent': UA,
    'X-Requested-With': 'XMLHttpRequest',
    Referer: referer || BASE + '/',
  };
  if (sessionCookie) h.Cookie = sessionCookie;
  return h;
}

// GET/POST no site com retry de sessão 1x no 403: sem cookie (ou com
// cookie expirado) o IPS devolve 403 — aí cria a sessão e repete o
// request 1x com o Cookie novo. Devolve a Response (chamador lê o corpo).
async function fetchSite(url, { method = 'GET', body, referer, contentType } = {}) {
  if (!sessionCookie) await createSession();
  const headers = siteHeaders(referer);
  if (contentType) headers['Content-Type'] = contentType;
  let res = await fetchTimeout(url, { headers, method, body });
  if (res.status === 403) {
    await createSession();
    const headers2 = siteHeaders(referer);
    if (contentType) headers2['Content-Type'] = contentType;
    res = await fetchTimeout(url, { headers: headers2, method, body });
  }
  storeSessionCookie(res);
  return res;
}

async function fetchSiteJson(url, opts) {
  const res = await fetchSite(url, opts);
  if (!res.ok) throw new Error(`HTTP ${res.status} em ${url}`);
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (_) { /* não-JSON */ }
  if (!json || typeof json !== 'object') throw new Error(`JSON inválido em ${url}`);
  return json;
}

function normalizeTitle(s) { return normalizeNumerals(normalizeTitleRaw(s)); }
function normalizeTitleRaw(s) {
  return String(s || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

// Cartões da busca: <a href=".../(filmes|series|episodios)/online/<slug>-<id>/">
// ... <h3>Título</h3><p>Ano</p>. O <h3>/<p> fica dentro do mesmo cartão
// (poucas centenas de bytes depois da âncora).
function parseSearchCards(html) {
  const out = [];
  const re = /<a\s+href="([^"]+\/(filmes|series|episodios)\/online\/[^"]+)"[^>]*>[\s\S]{0,2000}?<h3>([^<]*)<\/h3>\s*<p>(\d{4})<\/p>/g;
  let m;
  while ((m = re.exec(String(html || '')))) {
    const url = m[1].replace(/&amp;/g, '&');
    const idm = url.match(/-(\d+)\/?$/);
    if (!idm) continue;
    out.push({
      url,
      kind: m[2], // filmes | series | episodios
      id: idm[1],
      title: String(m[3] || '').trim(),
      year: Number(m[4]) || 0,
    });
  }
  return out;
}

// Casa o cartão pelo título normalizado (+ ano, quando o info traz).
// Tenta o título cheio e, sem acerto, o título sem o subtítulo após ':'.
function findCard(cards, kind, title, year) {
  const queries = [title];
  const short = String(title || '').split(/[:–—]/)[0].trim();
  if (short && short !== title) queries.push(short);
  for (const q of queries) {
    const norm = normalizeTitle(q);
    if (!norm) continue;
    // Título + ano primeiro; sem ano (ou sem acerto), só o título.
    const withYear = year
      ? cards.find((c) => c.kind === kind && normalizeTitle(c.title) === norm && c.year === Number(year))
      : null;
    if (withYear) return withYear;
    const byTitle = cards.find((c) => c.kind === kind && normalizeTitle(c.title) === norm);
    if (byTitle) return byTitle;
  }
  return null;
}

// Busca POST (só com cookie + XHR). Devolve os cartões ou [].
async function searchCards(title) {
  const key = normalizeTitle(title);
  const hit = searchCache.get(key);
  if (hit && Date.now() - hit.at < SITE_CACHE_TTL_MS) return hit.cards;
  const url = BASE + '/?app=videobox&module=video&controller=index&do=buscarContent';
  const data = await fetchSiteJson(url, {
    method: 'POST',
    body: 'q=' + encodeURIComponent(title),
    contentType: 'application/x-www-form-urlencoded; charset=UTF-8',
  });
  const cards = parseSearchCards(data.html || '');
  if (cards.length) {
    searchCache.set(key, { at: Date.now(), cards });
    while (searchCache.size > 200) searchCache.delete(searchCache.keys().next().value);
  }
  return cards;
}

// Episódios de uma temporada: {episodes:[{number, title, url}]}.
// O id do episódio sai do fim da URL (`-3425/`).
async function getEpisodes(seriesId, season) {
  const url = BASE + '/?app=videobox&module=video&controller=view&do=episodesList&id=' +
    encodeURIComponent(seriesId) + '&season=' + Number(season);
  const data = await fetchSiteJson(url);
  return Array.isArray(data.episodes) ? data.episodes : [];
}

// playerData: players[] (base do embed por label) + servers_dub/leg
// (`byse=<código>&mixdrop=...`, com `&amp;` escapado).
async function getPlayerData(videoId, parentPage) {
  const hit = playerDataCache.get(String(videoId));
  if (hit && Date.now() - hit.at < SITE_CACHE_TTL_MS) return hit.pd;
  const url = BASE + '/?app=videobox&module=video&controller=view&do=playerData&id=' +
    encodeURIComponent(videoId);
  const pd = await fetchSiteJson(url, { referer: parentPage });
  playerDataCache.set(String(videoId), { at: Date.now(), pd });
  while (playerDataCache.size > 200) {
    playerDataCache.delete(playerDataCache.keys().next().value);
  }
  return pd;
}

// `servers_dub`/`servers_leg` -> {byse: <código>, ...} (só o Byse interessa).
function parseServers(str) {
  const out = {};
  const clean = String(str || '').replace(/&amp;/g, '&');
  for (const part of clean.split('&')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const k = part.slice(0, eq).trim().toLowerCase();
    const v = part.slice(eq + 1).trim();
    if (k && v && v !== 'hide') out[k] = v;
  }
  return out;
}

// Qualidade pela maior variante do master (classe 1280x536 =
// 720p); o label "1080p" do Byse nao manda. Sem RESOLUTION ->
// '' (cartao sem qualidade, v0.9.74 — era 'Auto').
function qualityFromMasterText(text) {
  return qualityFromMaster(text);
}

async function resolveByseCode(byseBase, code, parentPage, audio) {
  const embedUrl = String(byseBase).replace(/\/?$/, '/') + code;
  const resolved = await resolveByse(embedUrl, { parentPage });
  const candidates = (resolved.sources || []).filter((x) => x && typeof x.url === 'string' && x.url.startsWith('https://'));
  if (!candidates.length) return null;
  candidates.sort((a, b) => (Number(b.height) || 0) - (Number(a.height) || 0));
  const best = candidates[0];
  // Valida o master (com UA do cliente + Referer = embedUrl, os
  // headers que o CDN exige) antes de devolver a stream.
  const masterRes = await fetchTimeout(best.url, { headers: { 'User-Agent': resolved.userAgent, Referer: embedUrl } });
  if (masterRes.status !== 200) return null;
  const masterText = await masterRes.text();
  if (!masterText.startsWith('#EXTM3U')) return null;
  return {
    name: 'MegaFilmesHD50',
    title: audio,
    // Master DIRETO (v0.9.14): o UA do cliente Android + Referer do
    // embed vão em proxyHeaders — o CDN exige esse UA no
    // master/variante/segmentos (o de Windows dá 404 — 2026-12-09).
    url: best.url,
    quality: qualityFromMasterText(masterText),
    language: audio,
    headers: { 'User-Agent': resolved.userAgent, Referer: embedUrl },
    // Sem subtitles: o master não traz #EXT-X-MEDIA e o Byse devolve
    // tracks: [] — a legenda do legendado é presumivelmente embutida
    // no vídeo (não provado; o celular decide).
  };
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  try {
    if (!/^\d+$/.test(String(tmdbId || ''))) return [];
    const isTv = mediaType === 'tv';
    const title = info && typeof info.title === 'string' ? info.title.trim() : '';
    const year = info && info.year ? Number(info.year) : 0;
    if (!title) return [];
    if (Date.now() < breakerUntil) return [];
    const s = Number(season) || 1;
    const e = Number(episode) || 1;
    const t0 = Date.now();

    // 1) Busca -> cartão do título (filme) ou da série.
    const cards = await searchCards(title);
    if (!cards.length) return [];
    let videoId = '';
    let parentPage = '';
    if (!isTv) {
      const card = findCard(cards, 'filmes', title, year);
      if (!card) return []; // fora do catálogo ou título sem acerto
      videoId = card.id;
      parentPage = card.url;
    } else {
      // Episódio direto no resultado (se o site devolver) ou via série.
      const epCard = cards.find((c) => c.kind === 'episodios' &&
        new RegExp(`-${s}x${e}-\\d+/?$`).test(c.url) &&
        normalizeTitle(c.title).startsWith(normalizeTitle(title)));
      if (epCard) {
        videoId = epCard.id;
        parentPage = epCard.url;
      } else {
        const card = findCard(cards, 'series', title, year);
        if (!card) return []; // fora do catálogo ou título sem acerto
        const episodes = await getEpisodes(card.id, s);
        const ep = episodes.find((x) => x && Number(x.number) === e && typeof x.url === 'string');
        if (!ep) return []; // episódio fora da lista
        const idm = String(ep.url).match(/-(\d+)\/?$/);
        if (!idm) return [];
        videoId = idm[1];
        parentPage = String(ep.url);
      }
    }

    // 2) playerData -> códigos Byse (dublado + legendado).
    const pd = await getPlayerData(videoId, parentPage);
    const players = Array.isArray(pd.players) ? pd.players : [];
    const bysePlayer = players.find((p) => p && /^byse$/i.test(String(p.label || '')) && typeof p.url === 'string');
    if (!bysePlayer) return [];
    const dub = parseServers(pd.servers_dub);
    const leg = parseServers(pd.servers_leg);
    const jobs = [];
    if (dub.byse) jobs.push([info && info.originalLanguage === 'pt' ? 'Original' : 'Dublado', dub.byse]);
    if (leg.byse && leg.byse !== dub.byse) jobs.push(['Legendado', leg.byse]);
    if (!jobs.length) return [];

    // 3) DUB + LEG em paralelo (cada resolve ~2 s; sequencial dobraria).
    const settled = await Promise.allSettled(
      jobs.map(([audio, code]) => resolveByseCode(bysePlayer.url, code, parentPage, audio)),
    );
    const streams = [];
    for (const r of settled) {
      if (r.status === 'fulfilled' && r.value) streams.push(r.value);
      else if (r.status === 'rejected') console.warn('[MegaFilmesHD50] player falhou:', r.reason && r.reason.message ? r.reason.message : r.reason);
    }
    if (streams.length) {
      console.log(`[MegaFilmesHD50] ${isTv ? 'S' + s + 'E' + e : 'filme'} tmdb=${tmdbId} ${streams.length} stream(s) em ${Date.now() - t0}ms`);
    }
    return streams;
  } catch (err) {
    console.warn('[MegaFilmesHD50] erro:', err && err.message ? err.message : err);
    return [];
  }
}

module.exports = { getStreams };

// Exportado só para testes em Node (não usado pelo addon).
module.exports._test = { normalizeTitle, parseSearchCards, findCard, parseServers, qualityFromMaster: qualityFromMasterText };
