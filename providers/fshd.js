// FSHD (fshd.link) — séries e filmes em PT-BR, sem login, sem captcha,
// sem WebView, sem credencial. Ver VIZER-INVESTIGACAO.md e
// GUIREPO-PROVIDERS-ANALISE.md §8.
//
// Séries (provado com curl, BB 1x1 — 720p Dublado):
//   GET /serie/<tmdb>/<s>/<e> -> data-contentid do episódio
//   POST /api/options {content_id, content_type: "2"} -> options [{ID, type}]
//     (type 1 = Dublado, 2 = Legendado)
//   POST /api/players {content_info, content_type: "2", video_id} -> video_url
//   GET video_url -> redirect JS p/ o player (host efêmero)
//   GET página do player -> packer JS com videoUrl "/hls/<vhash>/master.txt"
//   A URL final é o master.txt (HLS 720p, segmentos TS disfarçados de .jpg).
//
// Filmes (provado no BeamUp, probe /_probe-abyss 2026-12-06 — 3 de 3 com
// 206 e MP4 válido):
//   GET /filme/<imdb> -> CONTENT_INFO, CONTENT_TYPE e as opções já no HTML
//     (server-selector data-id/data-lang; lang 1 = Dublado, 2 = Legendado)
//   POST /api/players {content_info, content_type: "1", video_id} -> video_url
//   GET video_url -> redirect JS p/ o player Abyss (abyssplayer.com)
//   GET página do Abyss -> blob `datas` -> decrypt (lib/abyss.js) -> URL
//     direta da mídia (MP4 720p; rota legacy como fallback).
//
// O video_url do FSHD é um token de vida curta — cache curto por
// provider no index.js (FSHD: 5 min; v0.9.23). Hosts efêmeros são
// extraídos em runtime, nunca hardcodados. Título sem fonte no FSHD
// (ex.: Cidade de Deus, 404) devolve [], sem quebrar o pedido.
//
// v0.9.25 (correção de instabilidade, go do Davi 2026-12-12 — ver
// FSHD-INSTABILIDADE.md): no King Cine as streams apareciam e sumiam,
// enquanto no plugin (celular, IP próprio) ficavam. Causas tratadas:
//   1. Falha transitória (429/403/5xx/timeout/rede/redirect/player)
//      NÃO vira mais []: o provider LANÇA o erro e o handler não
//      cacheia erro — antes o [] era cacheado por 2 min e escondia
//      o FSHD mesmo depois de a fonte voltar. [] só em vazio
//      legítimo (página 404, sem contentid, sem opções).
//   2. Log por etapa (status + tempo, sem URL/token) p/ diagnosticar
//      em produção onde a cadeia quebra.
//   3. Requisição igual à do plugin: TMDB ID na rota da série (com
//      fallback IMDb), content_type como string e headers completos
//      (Origin, X-Requested-With, Accept) nas chamadas ao fshd.link.
//   4. Validação do master suavizada: se baixar o master falhar, a
//      stream é entregue mesmo assim (sem rótulo de qualidade, v0.9.62), como
//      o plugin faz — a validação vira só leitura de resolução/log.

// v0.9.27 (OOM + 429 constante na Render, prints do Davi em
// 2026-12-12): o /api/players passou a responder 429 em praticamente
// TODA chamada sob uso real (IP compartilhado da Render), e como erro
// não cacheia (v0.9.25), cada lista repetia page+options+players p/
// falhar de novo — martelando a fonte, gastando banda/CPU e mantendo
// o limite quente. Circuit breaker global do provider: ao tomar 429,
// para de chamar a fonte por 10 min (retorna [] sem rede); depois,
// UMA chamada de prova (meia-abertura) — se passar sem 429, fecha;
// se tomar 429 de novo, reabre por mais 10 min. Não é cache de vazio
// por título: é pausa global p/ o limite resetar.

const { resolveAbyssMedia, buildAbyssMediaUrls } = require('../lib/abyss');
const { proxyMp4Url } = require('../lib/proxy');

const BASE = 'https://fshd.link';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const FETCH_TIMEOUT_MS = 10000;

// Headers no formato do plugin (v0.9.25): o fshd.link recebe Origin,
// X-Requested-With e Accept, como um XHR de navegador de verdade.
const SITE_HEADERS = {
  Accept: 'application/json, text/javascript, */*; q=0.01',
  Origin: BASE,
  'X-Requested-With': 'XMLHttpRequest',
};
const PAGE_HEADERS = {
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
};

function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs || FETCH_TIMEOUT_MS);
  return fetch(url, { signal: controller.signal, ...options })
    .finally(() => clearTimeout(timer));
}

// Log por etapa (v0.9.25): status e tempo, nunca URL/token.
function logStage(kind, stage, status, t0) {
  console.log('[FSHD] ' + kind + ' ' + stage + '=' + status + ' ' + (Date.now() - t0) + 'ms');
}

async function fetchText(kind, stage, url, headers, timeoutMs) {
  const t0 = Date.now();
  try {
    const res = await fetchWithTimeout(url, { headers: { 'User-Agent': UA, ...headers } }, timeoutMs);
    const text = await res.text();
    logStage(kind, stage, res.status, t0);
    return { status: res.status, text };
  } catch (err) {
    logStage(kind, stage, 'erro-rede', t0);
    throw err;
  }
}

async function fetchJson(kind, stage, url, body, referer, timeoutMs) {
  const t0 = Date.now();
  let res;
  try {
    res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: {
        'User-Agent': UA, 'Content-Type': 'application/json', Referer: referer, ...SITE_HEADERS,
      },
      body: JSON.stringify(body),
    }, timeoutMs);
  } catch (err) {
    logStage(kind, stage, 'erro-rede', t0);
    throw err;
  }
  const text = await res.text();
  logStage(kind, stage, res.status, t0);
  if (res.status !== 200) {
    const err = new Error(`HTTP ${res.status} em ${stage}`);
    err.status = res.status;
    throw err;
  }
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
  const pl = await fetchJson('tv', 'players', BASE + '/api/players',
    { content_info: contentId, content_type: '2', video_id: Number(option.ID) }, pageUrl);
  const videoUrl = pl && typeof pl.video_url === 'string' ? pl.video_url : '';
  if (!/^https?:\/\//.test(videoUrl)) throw new Error('video_url inválido no /api/players');
  const vpage = await fetchText('tv', 'video', videoUrl, { Referer: pageUrl, ...PAGE_HEADERS });
  if (vpage.status !== 200) throw new Error(`página do vídeo HTTP ${vpage.status}`);
  const redir = vpage.text.match(/window\.location\.href\s*=\s*["']([^"']+)["']/)?.[1] ||
    vpage.text.match(/location\.replace\(["']([^"']+)["']\)/)?.[1];
  if (!redir || !/^https?:\/\//.test(redir)) throw new Error('redirect p/ o player não achado');
  const playerPage = await fetchText('tv', 'player', redir, { Referer: videoUrl, ...PAGE_HEADERS });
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

async function getSeriesStreams(tmdbId, imdbId, season, episode) {
  const s = Number(season) || 1;
  const e = Number(episode) || 1;
  // v0.9.25: TMDB ID primeiro, como o plugin; IMDb é fallback se a
  // rota TMDB der 404 ou vier sem contentid.
  const ids = [];
  if (tmdbId) ids.push(String(tmdbId));
  if (imdbId && !ids.includes(imdbId)) ids.push(imdbId);
  let pageUrl = null;
  let contentId = null;
  for (const id of ids) {
    const url = `${BASE}/serie/${id}/${s}/${e}`;
    const page = await fetchText('tv', 'page', url, { Referer: BASE + '/', ...PAGE_HEADERS });
    if (page.status === 404) continue;
    // 429/403/5xx na página é transitório: lança p/ não cachear vazio.
    if (page.status !== 200) throw new Error(`página da série HTTP ${page.status}`);
    contentId = extractContentId(page.text, s, e);
    if (contentId) { pageUrl = url; break; }
  }
  if (!contentId) return []; // vazio legítimo: sem página/contentid
  const opt = await fetchJson('tv', 'options', BASE + '/api/options',
    { content_id: contentId, content_type: '2' }, pageUrl);
  const options = Array.isArray(opt.options) ? opt.options : [];
  if (!options.length) return []; // vazio legítimo: sem opções
  const streams = [];
  const failures = [];
  await Promise.all(options.map(async (option) => {
    try {
      const audio = audioLabel(option.type);
      const { masterUrl, playerUrl } = await resolveSeriesPlayer(contentId, pageUrl, option);
      // v0.9.25: master só p/ ler a resolução. Se a validação falhar
      // (host efêmero limitando o IP, lentidão), entrega a stream
      // mesmo assim sem rótulo (v0.9.62) — como o plugin, que não
      // valida. Antes, essa falha descartava a opção inteira.
      let quality = ''; // v0.9.62: master não lido = sem rótulo
      try {
        const master = await fetchText('tv', 'master', masterUrl, { Referer: playerUrl });
        if (master.status === 200 && master.text.startsWith('#EXTM3U')) {
          const res = master.text.match(/RESOLUTION=\d+x(\d+)/);
          if (res) quality = res[1] + 'p';
        } else {
          console.log('[FSHD] tv master não validou (HTTP ' + master.status + '), entregando mesmo assim');
        }
      } catch (err) {
        console.log('[FSHD] tv master falhou (' + (err && err.message ? err.message : err) + '), entregando mesmo assim');
      }
      streams.push({
        name: 'FSHD',
        title: audio,
        // v0.9.14: master DIRETO (corte do proxy p/ o teste na
        // Render) — Referer/UA vão em proxyHeaders (lib/streams.js) e
        // o player (Stremio/Nuvio) os envia nos segmentos.
        // v0.9.28: sufixo #video.m3u8 — o master vem .txt/text/plain e
        // os segmentos (.jpg, outro host) EXIGEM o Referer do player;
        // no Nuvio a stream tocava só ~10 s (buffer inicial), sinal de
        // segmento barrado. O fragmento não vai p/ o servidor (master
        // responde 200 igual, variante relativa resolve igual) e ajuda
        // player que decide o tipo pela extensão a tratar como HLS.
        url: masterUrl + '#video.m3u8',
        quality,
        headers: { 'User-Agent': UA, Referer: playerUrl },
      });
    } catch (err) {
      failures.push(err);
      console.error('[FSHD] opção série falhou:', err && err.message ? err.message : err);
    }
  }));
  // v0.9.25: havia opções mas nenhuma resolveu = falha transitória,
  // não ausência. Lança p/ o handler não cachear o vazio por 2 min.
  if (!streams.length && failures.length) throw failures[0];
  return streams;
}

// --- Filmes (Abyss) --------------------------------------------------------

async function resolveMoviePlayer(contentInfo, contentType, pageUrl, option) {
  const pl = await fetchJson('movie', 'players', BASE + '/api/players',
    { content_info: contentInfo, content_type: String(contentType), video_id: Number(option.id) }, pageUrl);
  const videoUrl = pl && typeof pl.video_url === 'string' ? pl.video_url : '';
  if (!/^https?:\/\//.test(videoUrl)) throw new Error('video_url inválido no /api/players');
  const vpage = await fetchText('movie', 'video', videoUrl, { Referer: pageUrl, ...PAGE_HEADERS });
  if (vpage.status !== 200) throw new Error(`página do vídeo HTTP ${vpage.status}`);
  const redir = vpage.text.match(/window\.location\.href\s*=\s*["']([^"']+)["']/)?.[1] ||
    vpage.text.match(/location\.replace\(["']([^"']+)["']\)/)?.[1];
  if (!redir || !/abyssplayer/i.test(redir)) throw new Error('redirect p/ o Abyss não achado');
  const playerUrl = redir.split('?')[0];
  const ab = await fetchText('movie', 'player', playerUrl, { Referer: videoUrl, ...PAGE_HEADERS });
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
  const page = await fetchText('movie', 'page', pageUrl, { Referer: BASE + '/', ...PAGE_HEADERS });
  if (page.status === 404) return [];
  if (page.status !== 200) throw new Error(`página do filme HTTP ${page.status}`);
  const ci = page.text.match(/CONTENT_INFO\s*=\s*['"]?(\d+)/)?.[1];
  const ct = page.text.match(/CONTENT_TYPE\s*=\s*['"]?(\d+)/)?.[1] || '1';
  if (!ci) return [];
  // As opções já vêm no HTML (server-selector data-id/data-lang).
  let options = [...page.text.matchAll(/server-selector[^>]*data-id="(\d+)"[^>]*data-lang="(\d+)"/g)]
    .map((o) => ({ id: Number(o[1]), lang: Number(o[2]) }));
  if (!options.length) {
    // Fallback: /api/options (mesmo formato das séries). Falha aqui é
    // transitória (429/5xx/rede): lança em vez de fingir vazio.
    const opt = await fetchJson('movie', 'options', BASE + '/api/options',
      { content_id: Number(ci), content_type: String(ct) }, pageUrl);
    options = (Array.isArray(opt.options) ? opt.options : [])
      .map((o) => ({ id: Number(o.ID), lang: Number(o.type) }));
  }
  if (!options.length) return [];
  const streams = [];
  const failures = [];
  await Promise.all(options.map(async (option) => {
    try {
      const audio = audioLabel(option.lang);
      const { urls, playerUrl, subtitles } = await resolveMoviePlayer(Number(ci), ct, pageUrl, option);
      const stream = {
        name: 'FSHD',
        title: audio,
        // v0.6.0: o MP4 vai pelo proxy do addon (lib/proxy.js) — tenta
        // a legacy (MP4 puro) e, se falhar, a direta decifrando o 1º
        // bloco em streaming. O player nunca toca o host do Abyss.
        // O seed do proxy é o nome do arquivo da URL direta (urls.seed),
        // não o `{user_id}:{slug}:{md5_id}` do blob datas (ver lib/abyss.js).
        url: proxyMp4Url({ legacyUrl: urls.legacy, directUrl: urls.direct, seed: urls.seed, size: urls.size, referer: playerUrl }),
        quality: urls.quality || '',
        headers: { 'User-Agent': UA, Referer: playerUrl },
      };
      if (subtitles) stream.subtitles = subtitles;
      streams.push(stream);
    } catch (err) {
      failures.push(err);
      console.error('[FSHD] opção filme falhou:', err && err.message ? err.message : err);
    }
  }));
  if (!streams.length && failures.length) throw failures[0];
  return streams;
}

// --- Circuit breaker (v0.9.27) -------------------------------------------
// Estado global do provider (não por título): abertoAté = timestamp em
// que a pausa termina; provando = já há uma chamada de prova em voo.
// v0.9.98 (go do Davi, 2026-12-22): pausa progressiva 10 -> 30 ->
// 60 min em 429 repetido (volume de usuarios bate no limite por IP
// da fonte; bater a cada 10 min mantem o limite quente). Sucesso
// zera a escada.
const BREAKER_PAUSES_MS = [10, 30, 60].map((m) => m * 60 * 1000);
const breaker = { openUntil: 0, probing: false, lastSkipLogAt: 0, trips: 0 };

function is429(err) {
  return !!err && (err.status === 429 || /\b429\b/.test(String(err.message || '')));
}

// Decide se esta chamada pode ir à rede. Aberto: não. Pausa vencida:
// a primeira chamada vira prova (meia-abertura) e as outras esperam
// o veredito retornando [] — sem fila, a próxima lista já pega o
// estado novo.
function breakerGate() {
  const now = Date.now();
  if (now < breaker.openUntil) {
    if (now - breaker.lastSkipLogAt > 60 * 1000) {
      breaker.lastSkipLogAt = now;
      console.log('[FSHD] breaker aberto (429), pulando sem rede por mais ' +
        Math.ceil((breaker.openUntil - now) / 1000) + 's');
    }
    return { allowed: false, probe: false };
  }
  if (breaker.openUntil > 0) {
    if (breaker.probing) return { allowed: false, probe: false };
    breaker.probing = true;
    console.log('[FSHD] breaker meia-aberto: chamada de prova');
    return { allowed: true, probe: true };
  }
  return { allowed: true, probe: false };
}

function breakerTrip() {
  const wasOpen = Date.now() < breaker.openUntil;
  const pause = BREAKER_PAUSES_MS[Math.min(breaker.trips, BREAKER_PAUSES_MS.length - 1)];
  breaker.trips += 1;
  breaker.openUntil = Date.now() + pause;
  breaker.probing = false;
  if (!wasOpen) {
    console.log('[FSHD] breaker ABERTO: 429 da fonte, pausa de ' +
      (pause / 60000) + ' min sem chamar o fshd.link');
  }
}

function breakerSuccess(wasProbe) {
  if (wasProbe) console.log('[FSHD] breaker FECHADO: prova passou sem 429');
  breaker.openUntil = 0;
  breaker.probing = false;
  breaker.trips = 0;
}

// Prova falhou por outro motivo (rede/5xx): não fecha nem reabre —
// libera a próxima chamada p/ provar de novo.
function breakerReleaseProbe() {
  breaker.probing = false;
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  const imdbId = info && typeof info.imdbId === 'string' ? info.imdbId : '';
  // Circuit breaker (v0.9.27): aberto = [] imediato, sem rede.
  const gate = breakerGate();
  if (!gate.allowed) return [];
  try {
    const streams = await getStreamsInner(tmdbId, mediaType, season, episode, imdbId);
    breakerSuccess(gate.probe);
    return streams;
  } catch (err) {
    if (is429(err)) breakerTrip();
    else if (gate.probe) breakerReleaseProbe();
    throw err;
  }
}

async function getStreamsInner(tmdbId, mediaType, season, episode, imdbId) {
  // v0.9.25: erro transitório SOBE p/ o handler (que não cacheia
  // erro). Antes tudo virava [] e o vazio ficava 2 min no cache.
  if (mediaType === 'tv') {
    if (!tmdbId && !/^tt\d+$/.test(imdbId)) return [];
    return getSeriesStreams(tmdbId, imdbId, season, episode);
  }
  if (!/^tt\d+$/.test(imdbId)) return [];
  return getMovieStreams(imdbId);
}

module.exports = { getStreams };

// Exportado só para testes em Node (não usado pelo addon).
module.exports._test = { extractContentId, extractMasterPath, unpackPacker, audioLabel, breaker, is429 };
