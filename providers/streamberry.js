// providers/streamberry.js — provider Streamberry (v0.9.8, 2026-12-09)
//
// Fonte: streamberry.com.br, API própria `/api/v1`, sem autenticação
// nos endpoints usados (o site tem Turnstile/planos VIP no front, mas
// a API de leitura respondeu 200 anônima da VM) — cadeia provada em
// POPPLAY-ANALISE.md §2.2:
//
//   1. Lookup POR TÍTULO (não há lookup direto por TMDB id — sondado
//      2026-12-09: `?tmdbId=`, `?tmdb=`, `?tmdb_id=` e `?search=` são
//      IGNORADOS (devolvem a lista dos últimos lançamentos);
//      `/movies/569094` -> 404 "Filme não encontrado.";
//      `/movies/tmdb/569094` e `/api/v1/search` -> 404 route not found).
//      `GET /api/v1/movies?q=<título>&limit=10` (ou `/series`) ->
//      `{items:[{tmdbId, slug, title, ...}], pagination}` — casa-se o
//      item pelo `tmdbId` (nunca se pega o 1º da lista: `q=aranha`
//      devolve 5 itens e o alvo é o 4º; `q=gift` em /movies casa outro
//      filme). A busca casa também pelo título ORIGINAL em inglês
//      (provado: `q=spider-man` e `q=across the spider-verse` acham o
//      tmdb 569094) — por isso o título em inglês do Cinemeta (sem
//      TMDB_API_KEY) ainda funciona em muitos casos; quando não casa,
//      tenta-se o título sem o subtítulo após ':'.
//   2. Ficha por slug: `GET /api/v1/movies/<slug>` -> 200, 52.573 B
//      (`tmdbId: 569094`, `imdbId: tt9362722`) com `players[]` (8):
//      BYSE/LULU/VIDARA/LOADVID × DUB/LEG, 1080p, `isDirect: false`.
//      Série: `GET /api/v1/series/<slug>` -> `seasons[].episodes[]`
//      com `players[]` embutido por episódio (Gift S1E1: BYSE DUB/LEG
//      1080p; a série tem ainda STREAMCASH, também fora do escopo).
//      Título fora do catálogo -> busca vazia -> [] (CdD e BB não
//      estão no catálogo — cobertura, não cadeia).
//   3. SÓ BYSE (LULU/VIDARA/LOADVID/STREAMCASH vistos, NÃO percorridos
//      até o vídeo — redundância futura, fora do escopo). O embed BYSE
//      vem com um sufixo de slug (`/e/<code>/<TITULO>_<AUDIO>`) e o
//      `resolveByse` usa o ÚLTIMO segmento do path como código —
//      passar o embed INTEIRO dá 404 no playback ("video record
//      missing", provado 2026-12-09). O provider CORTA o embed p/
//      `https://<host>/e/<code>` antes de resolver.
//   4. Fluxo Byse (lib/byse.js) -> master .m3u8 do CDN
//      (`edge<N>-<região>-sprintcdn.<id>.com/hls2/...`, mesmo CDN do
//      Pomfy). PoW dificuldade 12 (<200 ms nos testes).
//   5. O master é validado (#EXTM3U) e o HLS passa pelo proxy do
//      addon (lib/proxy.js, rotas /proxy/streamberry/hls/*): o CDN
//      EXIGE o UA do cliente Android do Byse — com UA de Windows dá
//      404 no master E nos segmentos (provado 2026-12-09); o Referer
//      NÃO é exigido (200 sem ele), mas vai junto como no Pomfy.
//      O master NÃO traz #EXT-X-MEDIA (áudio muxado, sem legenda
//      declarada) — por isso o áudio vem do `players[].audioType`
//      (DUBLADO -> Dublado, LEGENDADO -> Legendado), não do parse do
//      master; a qualidade vem de `players[].quality` (1080p).
//
// O master é assinado com ~3 h de vida (`e=10800`; expiresAt do
// playback ~3 h à frente) — por isso o provider roda FRESCO a cada
// request (freshJobs), fora do cache de 10 min. Nenhuma credencial,
// sem login, sem captcha.
//
// RISCOS (server-side, não do código): a dificuldade do PoW hoje é 12
// (<1 s), mas era 16 em 2026-11-10 — a 16 o PoW leva 18–87 s e o
// provider estoura o timeout de 30 s. A dificuldade é lida do captcha
// (nunca hardcodada) e logada; se for >12, lib/byse.js avisa no log.
// CdD (tmdb 598) e BB (tmdb 1396) NÃO estão no catálogo Streamberry.

const { resolveByse } = require('../lib/byse');
const { qualityFromMaster, probeMp4 } = require('../lib/mp4probe');

const BASE = 'https://streamberry.com.br';
const API = BASE + '/api/v1';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const FETCH_TIMEOUT_MS = 10000;

async function fetchTimeout(url, { headers = {}, method = 'GET' } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { headers, method, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// GET JSON; 404 -> null (sem ficha / fora do catálogo); outro status -> lança.
async function fetchJson(url) {
  const res = await fetchTimeout(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
  if (res.status === 404) return null;
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} em ${url}: ${text.slice(0, 120)}`);
  let json = null;
  try { json = JSON.parse(text); } catch (_) { /* não-JSON */ }
  if (!json || typeof json !== 'object') throw new Error(`JSON inválido em ${url}`);
  return json;
}

function parseAttrs(s) {
  const out = {};
  const re = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`,]+))/g;
  let m;
  while ((m = re.exec(String(s || '')))) {
    out[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
  }
  return out;
}

// Lê o master: áudios, legendas e alturas das variantes (mesmo padrão
// do Pomfy — o master do Byse aqui não traz #EXT-X-MEDIA, mas se um
// dia trouxer, o parse já cobre legendas e qualidade).
function parseMaster(text) {
  const audio = [];
  const subtitles = [];
  const heights = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith('#EXT-X-STREAM-INF:')) {
      const a = parseAttrs(line.slice(18));
      const h = String(a.resolution || '').match(/^(\d+)x(\d+)$/);
      if (h) heights.push(Number(h[2]));
    } else if (line.startsWith('#EXT-X-MEDIA:')) {
      const a = parseAttrs(line.slice(13));
      const entry = {
        type: String(a.type || '').toUpperCase(),
        language: String(a.language || '').toLowerCase(),
        name: a.name || '',
        isDefault: String(a.default || '').toUpperCase() === 'YES',
        uri: a.uri || '',
      };
      if (entry.type === 'AUDIO') audio.push(entry);
      else if (entry.type === 'SUBTITLES') subtitles.push(entry);
    }
  }
  return { audio, subtitles, heights, raw: String(text || '') };
}

function normLang(l) {
  const s = String(l || '').toLowerCase().replace(/_/g, '-');
  if (s === 'por' || s === 'pt-br' || s === 'pt') return 'pt';
  if (s === 'eng' || s === 'en-us' || s === 'en') return 'en';
  return s.split('-')[0];
}

// Áudio: o `players[].audioType` manda (o master não declara áudio).
// DUBLADO -> Dublado; LEGENDADO -> Legendado; fallback pelo serverName.
function audioLabel(player) {
  const t = String(player.audioType || '').toUpperCase();
  if (/DUBLAD/.test(t)) return 'Dublado';
  if (/LEGENDAD/.test(t)) return 'Legendado';
  const n = String(player.serverName || '').toUpperCase();
  if (/\bDUB\b/.test(n)) return 'Dublado';
  if (/\bLEG\b/.test(n)) return 'Legendado';
  return 'Original';
}

// Qualidade: SO a maior variante do master (classe 1280x536 =
// 720p). NUNCA o label do player/fonte: medido 2026-12-19 label
// 1080p em arquivo 1280x720 e 1280x534. Sem RESOLUTION -> ''.
function qualityLabel(parsed) {
  return qualityFromMaster(parsed.raw || '');
}

// Legenda PT do master (se houver): .vtt/.srt/.ass DIRETA
// (v0.9.74 — /proxy desmontado desde a v0.9.20). .m3u8 e
// playlist de legenda, nao entra aqui.
function subtitleEntries(parsed, masterUrl) {
  const out = [];
  const seen = new Set();
  const pts = parsed.subtitles.filter((s) => normLang(s.language) === 'pt');
  pts.sort((a, b) => (b.isDefault ? 1 : 0) - (a.isDefault ? 1 : 0));
  for (const s of pts) {
    if (!s.uri) continue;
    let abs;
    try { abs = new URL(s.uri, masterUrl).toString(); } catch (_) { continue; }
    if (seen.has(abs)) continue;
    seen.add(abs);
    let path = '';
    try { path = new URL(abs).pathname.toLowerCase(); } catch (_) { continue; }
    if (/\.(vtt|srt|ass)$/.test(path)) out.push({ url: abs, lang: 'pt' });
  }
  return out;
}

// O embed BYSE vem com sufixo de slug (`/e/<code>/<TITULO>_<AUDIO>`)
// e o resolveByse usa o último segmento do path como código — cortar
// p/ `https://<host>/e/<code>` (sem o sufixo o playback dá 404).
function stripEmbedUrl(embedUrl) {
  const m = String(embedUrl || '').match(/^(https?:\/\/[^/?#]+\/e\/[^/?#]+)/i);
  return m ? m[1] : String(embedUrl || '');
}

function isBysePlayer(p) {
  return p && typeof p.embedUrl === 'string' && p.isActive !== false &&
    /^BYSE\b/i.test(String(p.serverName || ''));
}

// DIRECT/DIRETO (v0.9.74): MP4 direto no R2 publico
// (pub-*.r2.dev/filmes/<tmdb>.mp4, series/<tmdb>/t<S>/e<E>.mp4),
// sem token. Aceito com probe SPS (lib/mp4probe.js): qualidade
// medida, nunca o label. Range morto descarta o player.
function isDirectPlayer(p) {
  return p && typeof p.embedUrl === 'string' && p.isActive !== false &&
    p.isDirect === true && /^https:\/\/[^/]+\.r2\.dev\/[^?#]+\.mp4$/i.test(p.embedUrl);
}

async function resolveDirectPlayer(player, originalLanguage) {
  const probe = await probeMp4(player.embedUrl, {
    cacheKey: 'streamberry:' + player.embedUrl.split('/').slice(-3).join('/'),
  });
  if (!probe.ok) return null;
  let audio = audioLabel(player);
  if (audio === 'Dublado' && originalLanguage === 'pt') audio = 'Original';
  return {
    name: 'Streamberry',
    title: audio,
    url: player.embedUrl,
    quality: probe.quality,
    language: audio,
    headers: {},
  };
}

// Busca por título e casa pelo tmdbId (nunca o 1º da lista). Devolve o
// slug ou null. Tenta o título cheio e, sem acerto, o título sem o
// subtítulo após ':' (ex.: "Homem-Aranha: Através do Aranhaverso" ->
// "Homem-Aranha") — a busca casa por substring no título PT e no
// original em inglês, e o tmdbId filtra falsos positivos.
async function findSlug(tmdbId, mediaType, title) {
  const kind = mediaType === 'tv' ? 'series' : 'movies';
  const queries = [title];
  const short = String(title || '').split(/[:–—]/)[0].trim();
  if (short && short !== title) queries.push(short);
  for (const q of queries) {
    if (!q) continue;
    const data = await fetchJson(`${API}/${kind}?q=${encodeURIComponent(q)}&limit=10`);
    const items = data && Array.isArray(data.items) ? data.items : [];
    const hit = items.find((it) => it && Number(it.tmdbId) === Number(tmdbId) && typeof it.slug === 'string');
    if (hit) return hit.slug;
  }
  return null;
}

async function resolveBysePlayer(player, parentPage, originalLanguage) {
  const embedUrl = stripEmbedUrl(player.embedUrl);
  const resolved = await resolveByse(embedUrl, { parentPage, parentOrigin: 'streamberry.com.br' });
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
  const parsed = parseMaster(masterText);
  let audio = audioLabel(player);
  if (audio === 'Dublado' && originalLanguage === 'pt') audio = 'Original';
  const quality = qualityLabel(parsed);
  let subtitles = subtitleEntries(parsed, best.url);
  if (!subtitles.length && Array.isArray(resolved.tracks)) {
    // Fallback: legendas vindas do playback (o master do Byse aqui
    // não traz #EXT-X-MEDIA de legendas).
    for (const t of resolved.tracks) {
      const kind = String(t.kind || t.type || '').toLowerCase();
      if (!['subtitle', 'subtitles', 'captions', 'caption'].includes(kind)) continue;
      const u = t.file || t.url || t.src;
      if (typeof u !== 'string' || !u) continue;
      const label = String(t.label || t.name || t.language || '').toLowerCase();
      if (!/por|pt/.test(label) && !/pt/.test(String(t.srclang || t.lang || ''))) continue;
      const path = u.split('?')[0].toLowerCase();
      if (path.endsWith('.m3u8') || !/\.(vtt|srt|ass)$/.test(path)) continue;
      subtitles.push({ url: u, lang: 'pt' });
    }
  }
  return {
    name: 'Streamberry',
    title: audio,
    // Master DIRETO (v0.9.14): o UA do cliente Android + Referer do
    // embed vão em proxyHeaders — o CDN exige esse UA no
    // master/variante/segmentos (o de Windows dá 404 — 2026-12-09).
    url: best.url,
    quality,
    headers: { 'User-Agent': resolved.userAgent, Referer: embedUrl },
    ...(subtitles.length ? { subtitles } : {}),
  };
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  try {
    if (!/^\d+$/.test(String(tmdbId || ''))) return [];
    const isTv = mediaType === 'tv';
    const title = info && typeof info.title === 'string' ? info.title.trim() : '';
    if (!title) return [];
    const s = Number(season) || 1;
    const e = Number(episode) || 1;
    const t0 = Date.now();
    const slug = await findSlug(tmdbId, isTv ? 'tv' : 'movie', title);
    if (!slug) return []; // fora do catálogo (CdD, BB) ou título sem acerto
    const kind = isTv ? 'series' : 'movies';
    const detail = await fetchJson(`${API}/${kind}/${encodeURIComponent(slug)}`);
    if (!detail) return [];
    let players = [];
    if (isTv) {
      const seasons = Array.isArray(detail.seasons) ? detail.seasons : [];
      const seasonObj = seasons.find((x) => x && Number(x.seasonNumber) === s);
      const episodes = seasonObj && Array.isArray(seasonObj.episodes) ? seasonObj.episodes : [];
      const ep = episodes.find((x) => x && Number(x.episodeNumber) === e);
      players = ep && Array.isArray(ep.players) ? ep.players : [];
    } else {
      players = Array.isArray(detail.players) ? detail.players : [];
    }
    // DIRECT (MP4 R2) + BYSE — LULU/VIDARA/LOADVID/STREAMCASH
    // fora do escopo. Por audio, DIRECT primeiro (estavel, sem
    // PoW); BYSE so se nao houver DIRECT vivo daquele audio.
    const direct = players.filter(isDirectPlayer);
    const byse = players.filter(isBysePlayer);
    if (!direct.length && !byse.length) return [];
    const parentPage = `${BASE}/${isTv ? 'series' : 'filmes'}/${slug}`;
    const lang = info && info.originalLanguage;
    const streams = [];
    const audiosComDirect = new Set();
    const settledDirect = await Promise.allSettled(
      direct.map((p) => resolveDirectPlayer(p, lang)));
    settledDirect.forEach((r, i) => {
      if (r.status === 'fulfilled' && r.value) {
        streams.push(r.value);
        audiosComDirect.add(audioLabel(direct[i]));
      } else if (r.status === 'rejected') {
        console.warn('[Streamberry] direct falhou:', r.reason && r.reason.message ? r.reason.message : r.reason);
      }
    });
    const byseJobs = byse.filter((p) => !audiosComDirect.has(audioLabel(p)));
    if (byseJobs.length) {
      const settled = await Promise.allSettled(
        byseJobs.map((p) => resolveBysePlayer(p, parentPage, lang)));
      for (const r of settled) {
        if (r.status === 'fulfilled' && r.value) streams.push(r.value);
        else if (r.status === 'rejected') console.warn('[Streamberry] player falhou:', r.reason && r.reason.message ? r.reason.message : r.reason);
      }
    }
    if (streams.length) {
      console.log(`[Streamberry] ${isTv ? 'S' + s + 'E' + e : 'filme'} tmdb=${tmdbId} ${streams.length} stream(s) em ${Date.now() - t0}ms`);
    }
    return streams;
  } catch (err) {
    console.warn('[Streamberry] erro:', err && err.message ? err.message : err);
    return [];
  }
}

module.exports = { getStreams };
