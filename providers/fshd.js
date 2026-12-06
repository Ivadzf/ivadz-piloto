// FSHD (fshd.link) — séries e filmes em PT-BR, sem login, sem captcha,
// sem WebView, sem credencial. Ver VIZER-INVESTIGACAO.md e
// GUIREPO-PROVIDERS-ANALISE.md §8.
//
// Séries (provado com curl, BB 1x1 — 720p Dublado):
//   GET /serie/<imdb>/<s>/<e> -> data-contentid do episódio
//   POST /api/options {content_id, content_type: 2} -> options [{ID, type}]
//     (type 1 = Dublado, 2 = Legendado)
//   POST /api/players {content_info, content_type: 2, video_id} -> video_url
//   GET video_url -> redirect JS p/ o player (host efêmero)
//   GET página do player -> packer JS com videoUrl "/hls/<vhash>/master.txt"
//   A URL final é o master.txt (HLS 720p, segmentos TS disfarçados de .jpg).
//
// Filmes (provado no BeamUp, probe /_probe-abyss 2026-12-06 — 3 de 3 com
// 206 e MP4 válido):
//   GET /filme/<imdb> -> CONTENT_INFO, CONTENT_TYPE e as opções já no HTML
//     (server-selector data-id/data-lang; lang 1 = Dublado, 2 = Legendado)
//   POST /api/players {content_info, content_type: 1, video_id} -> video_url
//   GET video_url -> redirect JS p/ o player Abyss (abyssplayer.com)
//   GET página do Abyss -> blob `datas` -> decrypt (lib/abyss.js) -> URL
//     direta da mídia (MP4 720p; rota legacy como fallback).
//
// O video_url do FSHD é um token de vida curta — o provider é resolvido
// fresco a cada request, fora do cache de 10 min (mesmo padrão do
// WatchPlay, ver index.js). Hosts efêmeros são extraídos em runtime,
// nunca hardcodados. Título sem fonte no FSHD (ex.: Cidade de Deus,
// 404) devolve [], sem quebrar o pedido.

const { resolveAbyssMedia, buildAbyssMediaUrls } = require('../lib/abyss');
const { proxyHlsMasterUrl, proxyMp4Url } = require('../lib/proxy');

const BASE = 'https://fshd.link';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const FETCH_TIMEOUT_MS = 10000;

function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs || FETCH_TIMEOUT_MS);
  return fetch(url, { signal: controller.signal, ...options })
    .finally(() => clearTimeout(timer));
}

async function fetchText(url, headers, timeoutMs) {
  const res = await fetchWithTimeout(url, { headers: { 'User-Agent': UA, ...headers } }, timeoutMs);
  const text = await res.text();
  return { status: res.status, text };
}

async function fetchJson(url, body, referer, timeoutMs) {
  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: { 'User-Agent': UA, 'Content-Type': 'application/json', Referer: referer },
    body: JSON.stringify(body),
  }, timeoutMs);
  const text = await res.text();
  if (res.status !== 200) throw new Error(`HTTP ${res.status} em ${url}`);
  return JSON.parse(text);
}

function audioLabel(typeOrLang) {
  const n = Number(typeOrLang);
  if (n === 1) return 'Dublado';
  if (n === 2) return 'Legendado';
  return '';
}

// --- Packer (Dean Edwards) ---------------------------------------------
// A página do player traz o config do JWPlayer dentro de um
// eval(function(p,a,c,k,e,d){...}('...',62,79,'...'.split('|'),0,{})).
// O unpack é substituição determinística de strings (base62) — replicável
// sem executar JS de terceiros.

function base62(n, a) {
  return (n < a ? '' : base62(Math.floor(n / a), a)) +
    ((n % a) > 35 ? String.fromCharCode((n % a) + 29) : (n % a).toString(36));
}

function unpackPacker(packed, a, count, dict) {
  let p = packed;
  let c = count;
  while (c--) {
    if (dict[c]) {
      p = p.replace(new RegExp('\\b' + base62(c, a) + '\\b', 'g'), () => dict[c]);
    }
  }
  return p;
}

// Extrai o videoUrl ("/hls/<vhash>/master.txt") da página do player.
// Fallback: monta a partir do parâmetro `data` da URL do player.
function extractMasterPath(playerHtml, playerUrl) {
  const m = String(playerHtml || '').match(
    /eval\(function\(p,a,c,k,e,d\)\{[\s\S]*?\}\('((?:[^'\\]|\\.)*)',(\d+),(\d+),'((?:[^'\\]|\\.)*)'\.split\('\|'\),0,\{\}\)\)/);
  if (m) {
    try {
      const dict = m[4].split('|');
      // O packer traz a URL com `\/` escapado — e às vezes `\\/` (barra
      // escapada duas vezes). Um único replace deixava `\/` no meio da
      // URL (`https://112234152.xyz\/hls\/...`): o fetch do Node
      // normaliza `\` p/ `/` e validava, mas o player do celular resolve
      // o host como `112234152.xyz\` e o DNS falha. Colapsar qualquer
      // sequência de barras invertidas antes de uma `/` p/ uma `/` só.
      const unpacked = unpackPacker(m[1], Number(m[2]), Number(m[3]), dict).replace(/\\+\//g, '/').replace(/\\/g, '');
      const v = unpacked.match(/"videoUrl"\s*:\s*"([^"]+)"/);
      if (v && v[1]) return v[1];
    } catch (_) { /* cai no fallback abaixo */ }
  }
  try {
    const data = new URL(playerUrl).searchParams.get('data');
    if (data) return '/hls/' + data + '/master.txt';
  } catch (_) { /* sem fallback */ }
  return null;
}

// Extrai o contentid do episódio (S/E) da página da série. A página é
// pedida já no S/E certo, então o episódio ativo é o procurado; se não
// houver marcação de ativo, procura o bloco da temporada e o número do
// episódio dentro dele.
function extractContentId(html, season, episode) {
  const h = String(html || '');
  const active = h.match(/<div class="episodeOption active"[^>]*data-contentid="(\d+)"/);
  if (active) return Number(active[1]);
  const seasonBlock = h.match(new RegExp(
    '<div class="episodeSelector[^>]*data-season="' + season + '"[^>]*>([\\s\\S]*?)(?:<div class="episodeSelector|$)'));
  const scope = seasonBlock ? seasonBlock[1] : h;
  const pairs = [...scope.matchAll(/data-contentid="(\d+)"[\s\S]{0,400}?<div class="episodeNum">Episódio (\d+)<\/div>/g)];
  const hit = pairs.find((p) => Number(p[2]) === Number(episode));
  if (hit) return Number(hit[1]);
  const first = scope.match(/data-contentid="(\d+)"/);
  return first ? Number(first[1]) : null;
}

// --- Séries ---------------------------------------------------------------

async function resolveSeriesPlayer(contentId, pageUrl, option) {
  const pl = await fetchJson(BASE + '/api/players',
    { content_info: contentId, content_type: 2, video_id: Number(option.ID) }, pageUrl);
  const videoUrl = pl && typeof pl.video_url === 'string' ? pl.video_url : '';
  if (!/^https?:\/\//.test(videoUrl)) throw new Error('video_url inválido no /api/players');
  const vpage = await fetchText(videoUrl, { Referer: pageUrl });
  if (vpage.status !== 200) throw new Error(`página do vídeo HTTP ${vpage.status}`);
  const redir = vpage.text.match(/window\.location\.href\s*=\s*["']([^"']+)["']/)?.[1] ||
    vpage.text.match(/location\.replace\(["']([^"']+)["']\)/)?.[1];
  if (!redir || !/^https?:\/\//.test(redir)) throw new Error('redirect p/ o player não achado');
  const playerPage = await fetchText(redir, { Referer: videoUrl });
  if (playerPage.status !== 200) throw new Error(`página do player HTTP ${playerPage.status}`);
  const masterPath = extractMasterPath(playerPage.text, redir);
  if (!masterPath) throw new Error('videoUrl não achado na página do player');
  const origin = new URL(redir).origin;
  const rawUrl = masterPath.startsWith('http') ? masterPath : origin + masterPath;
  // Segunda barreira: nenhuma `\` pode sobreviver na URL do master —
  // o player do celular não normaliza como o Node e o DNS falha.
  const masterUrl = new URL(rawUrl.replace(/\\/g, '/')).href;
  return { masterUrl, playerUrl: redir };
}

async function getSeriesStreams(imdbId, season, episode) {
  const s = Number(season) || 1;
  const e = Number(episode) || 1;
  const pageUrl = `${BASE}/serie/${imdbId}/${s}/${e}`;
  const page = await fetchText(pageUrl, { Referer: BASE + '/' });
  if (page.status === 404) return [];
  if (page.status !== 200) throw new Error(`página da série HTTP ${page.status}`);
  const contentId = extractContentId(page.text, s, e);
  if (!contentId) return [];
  const opt = await fetchJson(BASE + '/api/options',
    { content_id: contentId, content_type: 2 }, pageUrl);
  const options = Array.isArray(opt.options) ? opt.options : [];
  if (!options.length) return [];
  const streams = [];
  await Promise.all(options.map(async (option) => {
    try {
      const audio = audioLabel(option.type);
      const { masterUrl, playerUrl } = await resolveSeriesPlayer(contentId, pageUrl, option);
      // Valida o master (evita devolver stream morto): tem que ser #EXTM3U.
      const master = await fetchText(masterUrl, { Referer: playerUrl });
      if (master.status !== 200 || !master.text.startsWith('#EXTM3U')) return;
      const res = master.text.match(/RESOLUTION=\d+x(\d+)/);
      const quality = res ? res[1] + 'p' : '720p';
      streams.push({
        name: 'FSHD',
        title: audio,
        // v0.6.0: o master vai pelo proxy do addon (lib/proxy.js) — o
        // host dos segmentos exige Referer e o player do celular não o
        // manda; pelo proxy, o Referer é resolvido no servidor.
        url: proxyHlsMasterUrl(masterUrl, playerUrl),
        quality,
        headers: { 'User-Agent': UA, Referer: playerUrl },
      });
    } catch (err) {
      console.error('[FSHD] opção série falhou:', err && err.message ? err.message : err);
    }
  }));
  return streams;
}

// --- Filmes (Abyss) --------------------------------------------------------

async function resolveMoviePlayer(contentInfo, contentType, pageUrl, option) {
  const pl = await fetchJson(BASE + '/api/players',
    { content_info: contentInfo, content_type: contentType, video_id: Number(option.id) }, pageUrl);
  const videoUrl = pl && typeof pl.video_url === 'string' ? pl.video_url : '';
  if (!/^https?:\/\//.test(videoUrl)) throw new Error('video_url inválido no /api/players');
  const vpage = await fetchText(videoUrl, { Referer: pageUrl });
  if (vpage.status !== 200) throw new Error(`página do vídeo HTTP ${vpage.status}`);
  const redir = vpage.text.match(/window\.location\.href\s*=\s*["']([^"']+)["']/)?.[1] ||
    vpage.text.match(/location\.replace\(["']([^"']+)["']\)/)?.[1];
  if (!redir || !/abyssplayer/i.test(redir)) throw new Error('redirect p/ o Abyss não achado');
  const playerUrl = redir.split('?')[0];
  const ab = await fetchText(playerUrl, { Referer: videoUrl });
  if (ab.status !== 200 || ab.text.length < 1000) throw new Error(`página Abyss HTTP ${ab.status}`);
  const { data, media } = resolveAbyssMedia(ab.text);
  const urls = buildAbyssMediaUrls(media, data);
  // Legenda: o redirect do FSHD carrega o .srt (?sub=...&lang=...).
  let subtitles;
  try {
    const sub = new URL(redir).searchParams.get('sub');
    if (sub) subtitles = [{ url: sub, lang: 'pt' }];
  } catch (_) { /* sem legenda */ }
  return { urls, playerUrl, subtitles };
}

async function getMovieStreams(imdbId) {
  const pageUrl = `${BASE}/filme/${imdbId}`;
  const page = await fetchText(pageUrl, { Referer: BASE + '/' });
  if (page.status === 404) return [];
  if (page.status !== 200) throw new Error(`página do filme HTTP ${page.status}`);
  const ci = page.text.match(/CONTENT_INFO\s*=\s*['"]?(\d+)/)?.[1];
  const ct = page.text.match(/CONTENT_TYPE\s*=\s*['"]?(\d+)/)?.[1] || '1';
  if (!ci) return [];
  // As opções já vêm no HTML (server-selector data-id/data-lang).
  let options = [...page.text.matchAll(/server-selector[^>]*data-id="(\d+)"[^>]*data-lang="(\d+)"/g)]
    .map((o) => ({ id: Number(o[1]), lang: Number(o[2]) }));
  if (!options.length) {
    // Fallback: /api/options (mesmo formato das séries).
    try {
      const opt = await fetchJson(BASE + '/api/options',
        { content_id: Number(ci), content_type: Number(ct) }, pageUrl);
      options = (Array.isArray(opt.options) ? opt.options : [])
        .map((o) => ({ id: Number(o.ID), lang: Number(o.type) }));
    } catch (_) { /* sem opções */ }
  }
  if (!options.length) return [];
  const streams = [];
  await Promise.all(options.map(async (option) => {
    try {
      const audio = audioLabel(option.lang);
      const { urls, playerUrl, subtitles } = await resolveMoviePlayer(Number(ci), Number(ct), pageUrl, option);
      const stream = {
        name: 'FSHD',
        title: audio,
        // v0.6.0: o MP4 vai pelo proxy do addon (lib/proxy.js) — tenta
        // a legacy (MP4 puro) e, se falhar, a direta decifrando o 1º
        // bloco em streaming. O player nunca toca o host do Abyss.
        // O seed do proxy é o nome do arquivo da URL direta (urls.seed),
        // não o `{user_id}:{slug}:{md5_id}` do blob datas (ver lib/abyss.js).
        url: proxyMp4Url({ legacyUrl: urls.legacy, directUrl: urls.direct, seed: urls.seed, size: urls.size, referer: playerUrl }),
        quality: urls.quality || '720p',
        headers: { 'User-Agent': UA, Referer: playerUrl },
      };
      if (subtitles) stream.subtitles = subtitles;
      streams.push(stream);
    } catch (err) {
      console.error('[FSHD] opção filme falhou:', err && err.message ? err.message : err);
    }
  }));
  return streams;
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  try {
    const imdbId = info && typeof info.imdbId === 'string' ? info.imdbId : '';
    if (!/^tt\d+$/.test(imdbId)) return [];
    if (mediaType === 'tv') return await getSeriesStreams(imdbId, season, episode);
    return await getMovieStreams(imdbId);
  } catch (error) {
    console.error('[FSHD] Erro:', error && error.message ? error.message : error);
    return [];
  }
}

module.exports = { getStreams };

// Exportado só para testes em Node (não usado pelo addon).
module.exports._test = { extractContentId, extractMasterPath, unpackPacker, audioLabel };
