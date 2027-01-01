// Kairou — provider do Nuvio, portado p/ o addon King Cine (2026-12-06).
// Origem: providers/kairou.js do repo Ivadzf/ivadz-nuvio-repo (main).
// Adaptação (mínima, igual ao padrão de providers/primeflix.js): getStreams
// aceita um 5º argumento infoOverride {title, originalTitle, year} vindo
// do addon (Cinemeta/TMDB — ver lib/meta.js). Com ele, o título vai
// direto p/ o /api/extract sem consultar o TMDB; sem ele, vale o caminho
// original do plugin (TMDB via globalThis.TMDB_API_KEY).
// TMDB_API_KEY: só p/ o título, quando não há infoOverride. Sem a chave
// e sem infoOverride, devolve [] limpo (erro capturado, sem quebrar).
// Nenhuma credencial embutida.
// Kairou — provider do Nuvio.
//
// Site: https://www.kairou.space/ (filmes e séries PT-BR, dublado e legendado).
// O site é um front TMDB com proxy próprio; o player busca os vídeos em
//   GET /api/extract?tmdbId=<id>&type=movie|series&season=<s>&episode=<e>&title=<título>
// que devolve {ok, sources: [...], subtitles: [...], errors: [...]}.
// Cada source tem {id, provider, serverLabel, title, url, proxiedUrl,
// kind: "mp4"|"hls"|"dash", resolution, height, latencyMs, needsProxy,
// qualities, audioTracks: [{label, language}], subtitles}. As URLs vêm
// como /api/proxy?url=<upstream codificado>&referer=<...>&mediaToken=<...>
// (o proxy do Kairou repassa o vídeo e reescreve os segmentos .m3u8 para
// passarem por ele também) ou diretas (needsProxy: false). Não precisa de
// login nem de chave (o login do site é só para perfis/comentários).
//
// Fix 2026-12-08 (ver KAIROU-DIAGNOSTICO.md): o /api/extract passou a
// exigir um cookie de sessão de playback — sem ele, 403
// `playback_session_required` — e o schema mudou de `streams[]` para
// `sources[]`. O fetch do Node não tem cookie jar: o provider cria a
// sessão com POST /api/playback/session (header X-Kairou-Playback: 1 +
// Origin), captura o Set-Cookie do 204 e o repassa como header Cookie
// manual, com retry 1x no 403 (igual ao frontend do site). O cookie fica
// guardado em módulo e é renovado no próximo 403.
// As URLs são assinadas e de vida curta (mediaToken no /api/proxy) — o
// provider deve rodar fresco por request, fora do cache de 10 min
// (mover para freshJobs em index.js — ver KAIROU-DIAGNOSTICO.md §5.4).
// kind "dash" (zephyr): mantido como vem — decidir no teste no celular.
//
// Validado ao vivo na VM (2026-12-08, após o fix): Cidade de Deus
// (3 sources: arara 1080p dublado MP4 direto, jade 1080p dublado HLS via
// proxy, solstice 1080p HLS via proxy) e Breaking Bad 1x1 (4 sources: as
// 3 acima + zephyr 1080p DASH via proxy). Antes do fix, 0 streams.
//
// v0.9.75 (2026-12-19, IP BR da VPS): a sessão passou a exigir PoW
// (GET /api/playback/challenge -> SHA-256(challenge:nonce) com N bits
// zero, N=12 medido; headers X-Kairou-Challenge/Nonce no POST session,
// igual ao frontend) e o extract trocou type=series por type=tv
// (series = 400 Invalid media type). Só entram fontes DIRETAS
// (needsProxy=false, na prática arara MP4 em filmes; séries só têm
// fonte via /api/proxy deles e devolvem [] — zero proxy). Qualidade
// medida no moov (lib/mp4probe), nunca do label (jade dizia 1080p com
// master 720p); sem medida = cartão sem qualidade. Cross-IP provado:
// MP4 206 sem Referer de outro IP (CdD 1080p, Duna 2/Ultimato 4K+1080p).

const MAIN_URL = 'https://www.kairou.space';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const TMDB_API_URL = 'https://api.themoviedb.org/3';
const crypto = require('crypto');
const { probeMp4, qualityFromMaster } = require('../lib/mp4probe');
const { resolutionFromTs } = require('../lib/h264');

// Cookie da sessão de playback ("kairou_playback=<valor>") — capturado
// do Set-Cookie do POST /api/playback/session e reutilizado entre
// chamadas; renovado no próximo 403 playback_session_required.
// Max-Age do cookie: 8 h (28800 s).
let sessionCookie = '';

async function fetchJson(url, options) {
  const res = await fetch(url, options || {});
  if (!res.ok) throw new Error('HTTP ' + res.status + ' em ' + url);
  return res.json();
}

// Cria a sessão de playback: POST /api/playback/session com
// X-Kairou-Playback: 1 + Origin (sem Origin, 403 playback_origin_denied).
// Devolve 204 + Set-Cookie; guarda só o par nome=valor.
function powOk(buf, bits) {
  const full = Math.floor(bits / 8);
  const rem = bits % 8;
  for (let i = 0; i < full; i++) if (buf[i] !== 0) return false;
  if (rem && (buf[full] & ((0xff << (8 - rem)) & 0xff)) !== 0) return false;
  return true;
}

async function createPlaybackSession() {
  // PoW do frontend: challenge -> nonce SHA-256 com N bits zero.
  const chRes = await fetch(MAIN_URL + '/api/playback/challenge', {
    signal: AbortSignal.timeout(5000),
    headers: {
      'X-Kairou-Playback': '1',
      Origin: MAIN_URL,
      Referer: MAIN_URL + '/',
      'User-Agent': UA,
    },
  });
  if (!chRes.ok) throw new Error('HTTP ' + chRes.status + ' em challenge');
  const { challenge } = await chRes.json();
  const bits = Number(String(challenge).split('.')[2]) || 12;
  let nonce = 0;
  while (!powOk(crypto.createHash('sha256').update(challenge + ':' + nonce).digest(), bits)) {
    nonce++;
    if (nonce > 2000000) throw new Error('PoW Kairou esgotado');
  }
  const res = await fetch(MAIN_URL + '/api/playback/session', {
    signal: AbortSignal.timeout(5000),
    method: 'POST',
    headers: {
      'X-Kairou-Playback': '1',
      'X-Kairou-Challenge': challenge,
      'X-Kairou-Nonce': String(nonce),
      Origin: MAIN_URL,
      Referer: MAIN_URL + '/',
      'User-Agent': UA,
    },
  });
  if (!res.ok) {
    throw new Error('HTTP ' + res.status + ' em ' + MAIN_URL + '/api/playback/session');
  }
  const raw = typeof res.headers.getSetCookie === 'function'
    ? res.headers.getSetCookie()
    : [res.headers.get('set-cookie') || ''];
  const pair = String(raw[0] || '').split(';')[0].trim();
  if (pair) sessionCookie = pair;
  return sessionCookie;
}

// GET no /api/extract com retry de sessão (igual ao frontend do site):
// sem cookie (ou com cookie expirado) o extract devolve 403
// playback_session_required — aí cria a sessão e repete o request 1x
// com o Cookie manual. O Origin só é exigido no POST da sessão, não
// no extract.
async function fetchExtractJson(url, timeoutMs) {
  // 2026-12-21: extract sozinho leva 5-13 s sob carga; sem teto por
  // tentativa, 1 chamada lenta + retry estourava o job de 30 s e o
  // Bronze sumia dos controles. Teto por tentativa deixa o retry caber.
  const budget = timeoutMs || 13000;
  const baseHeaders = { 'User-Agent': UA, Referer: MAIN_URL + '/' };
  const headers = sessionCookie
    ? { ...baseHeaders, Cookie: sessionCookie }
    : baseHeaders;
  let res = await fetch(url, { headers, signal: AbortSignal.timeout(budget) });
  if (res.status === 403) {
    let code = '';
    try {
      const body = await res.clone().json();
      code = body && body.code ? String(body.code) : '';
    } catch (_) {
      code = '';
    }
    if (code === 'playback_session_required') {
      await createPlaybackSession();
      res = await fetch(url, {
        headers: { ...baseHeaders, Cookie: sessionCookie },
        signal: AbortSignal.timeout(budget),
      });
    }
  }
  if (res.status === 429) {
    await new Promise((r) => setTimeout(r, 1500));
    res = await fetch(url, {
      headers: sessionCookie ? { ...baseHeaders, Cookie: sessionCookie } : baseHeaders,
      signal: AbortSignal.timeout(budget),
    });
  }
  if (!res.ok) throw new Error('HTTP ' + res.status + ' em ' + url);
  return res.json();
}

function readApiKey() {
  const key = globalThis.TMDB_API_KEY;
  if (typeof key !== 'string' || key.trim() === '') {
    throw new Error('TMDB_API_KEY indisponível: o app não forneceu a chave do TMDB ao plugin');
  }
  return key.trim();
}

// TMDB -> título em PT-BR (o extract usa o título para resolver o vídeo).
async function getTmdbTitle(tmdbId, mediaType) {
  const key = readApiKey();
  const kind = mediaType === 'tv' ? 'tv' : 'movie';
  const url =
    TMDB_API_URL + '/' + kind + '/' + tmdbId +
    '?api_key=' + encodeURIComponent(key) + '&language=pt-BR';
  const data = await fetchJson(url);
  if (!data) throw new Error('TMDB não retornou dados para ' + kind + ' ' + tmdbId);
  const title = mediaType === 'tv' ? data.name : data.title;
  if (!title) throw new Error('TMDB não retornou título para ' + kind + ' ' + tmdbId);
  return String(title).trim();
}

function normalizeQuality(q) {
  const s = String(q || '').trim();
  if (/4k/i.test(s)) return '2160p';
  const m = /(\d{3,4})p/.exec(s);
  if (m) return m[1] + 'p';
  return '';
}

// Áudio a partir de serverLabel + audioTracks (novo schema):
// - "Dub" no rótulo (ex.: serverLabel "Arara (1080p) · PT-BR Dub" ou
//   audioTrack "PT-BR Dub") -> Dublado.
// - rótulo "Original" explícito vence a heurística de idioma: o áudio
//   original de um filme brasileiro também é pt-BR, mas não é dublado.
// - sem rótulo explícito, faixa pt-BR é dublagem (caso Jade: label
//   "Português (Brasil)" + language pt-BR, serverLabel com "PT-BR Dub").
// - resto: Legendado (faixa em outro idioma que não o original rotulado).
function detectAudio(src) {
  const labels = [];
  if (src.serverLabel) labels.push(String(src.serverLabel));
  const tracks = Array.isArray(src.audioTracks) ? src.audioTracks : [];
  for (const t of tracks) {
    if (t && t.label) labels.push(String(t.label));
  }
  if (labels.some((l) => /dub/i.test(l))) return 'Dublado';
  if (labels.some((l) => /original/i.test(l))) return 'Original';
  const langs = tracks.map((t) => (t && t.language ? String(t.language).toLowerCase() : ''));
  if (langs.some((l) => l === 'pt-br' || l === 'pt_br' || l === 'pt')) return 'Dublado';
  return 'Legendado';
}

// Headers do stream: UA de navegador + Referer (v0.4.1 — sem UA o player
// busca com o UA padrão do ExoPlayer e hosts com proteção de bot podem
// devolver HTML 403 no lugar do manifest, caso BRFlix). O Cookie da
// sessão vai junto SÓ nas URLs do próprio Kairou (/api/proxy) — é o
// escopo do cookie (Path=/api) e o caso em que o proxy pode exigi-lo no
// playback; ainda não provado no celular (ver KAIROU-DIAGNOSTICO.md §6).
function streamHeaders(fullUrl) {
  const headers = { 'User-Agent': UA, Referer: MAIN_URL + '/' };
  if (sessionCookie && fullUrl.startsWith(MAIN_URL)) {
    headers.Cookie = sessionCookie;
  }
  return headers;
}

function absoluteUrl(u) {
  if (u.startsWith('http')) return u;
  return MAIN_URL + (u.startsWith('/') ? u : '/' + u);
}

// Schema novo (sources[]): name = provider, title = serverLabel,
// quality de resolution (fallback: height), áudio de serverLabel +
// audioTracks. kind "dash" mantido como vem (decidir no celular).
function mapSource(src) {
  const serverLabel = String(src.serverLabel || src.title || src.provider || '').trim();
  const fullUrl = absoluteUrl(String(src.url));
  return {
    name: String(src.provider || 'Kairou').trim(),
    title: serverLabel,
    url: fullUrl,
    quality: normalizeQuality(src.resolution || (src.height ? src.height + 'p' : '')),
    // lib/streams.js lê s.language como áudio do cartão (antes de s.title).
    language: detectAudio(src),
    headers: streamHeaders(fullUrl),
    _latencyMs: Number(src.latencyMs),
  };
}

// Schema antigo (streams[]) — fallback, caso volte. Mantido como era:
// name Kairou, title providerName ou Dublado/Legendado, ordenação por
// alive/status.
function mapLegacyStream(st) {
  const fullUrl = absoluteUrl(String(st.url));
  return {
    name: 'Kairou',
    title: String(st.providerName || (st.isDub ? 'Dublado' : 'Legendado')).trim(),
    url: fullUrl,
    quality: normalizeQuality(st.quality),
    headers: streamHeaders(fullUrl),
    _alive: st.alive === true,
    _status: Number(st.status) || 0,
  };
}


// v0.9.80: Arara (direta) caiu; fontes vêm needsProxy=true com url
// /api/proxy?url=<upstream>&referer=... O upstream desembrulhado
// responde direto sem Referer (jade/embedplayer2, gaviao/topflix
// provados 2026-12-19) — servir o upstream, nunca o proxy deles.
function unwrapProxy(u) {
  try {
    const url = new URL(absoluteUrl(u));
    if (url.pathname === '/api/proxy') {
      const up = url.searchParams.get('url') || '';
      if (/^https?:\/\//.test(up)) return up;
    }
  } catch (_) {}
  return absoluteUrl(u);
}

async function fetchTextTimeout(url, timeoutMs) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), timeoutMs || 4000);
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: c.signal });
    if (!res.ok) return null;
    return await res.text();
  } catch (_) { return null; } finally { clearTimeout(t); }
}

// Valida HLS direto sem Referer (master->variante->segmento) e mede
// qualidade: RESOLUTION do master ou SPS do 1o segmento. null=descarta.
async function validateHls(url) {
  let text = await fetchTextTimeout(url);
  if (!text || !text.includes('#EXTM3U')) return null;
  let quality = qualityFromMaster(text);
  let playlistUrl = url;
  if (text.includes('#EXT-X-STREAM-INF')) {
    const lines = text.split(/\r?\n/);
    let best = null, bestScore = -1;
    for (let i = 0; i < lines.length; i++) {
      const m = /RESOLUTION=(\d+)x(\d+)/.exec(lines[i]);
      const next = (lines[i + 1] || '').trim();
      if (lines[i].includes('#EXT-X-STREAM-INF') && next && !next.startsWith('#')) {
        const score = m ? Number(m[1]) * Number(m[2]) : 0;
        if (score > bestScore) { bestScore = score; best = next; }
      }
    }
    if (!best) return null;
    playlistUrl = new URL(best, url).href;
    text = await fetchTextTimeout(playlistUrl);
    if (!text || !text.includes('#EXTM3U')) return null;
  }
  // 2026-12-28 (relato Davi: Bronze tocando vídeo-aviso "Método Não
  // Autorizado"): upstream pode servir playlist de aviso curta com
  // 200 — segmento válido não prova conteúdo. Duração total da
  // variante tem que ser de filme/episódio, não de bumper.
  const dur = [...text.matchAll(/#EXTINF:([\d.]+)/g)]
    .reduce((a, m) => a + Number(m[1]), 0);
  if (dur && dur < 240) return null;
  const seg = text.split(/\r?\n/).map((l) => l.trim()).find((l) => l && !l.startsWith('#'));
  if (!seg) return null;
  const segUrl = new URL(seg, playlistUrl).href;
  try {
    const c = new AbortController();
    const t = setTimeout(() => c.abort(), 4000);
    const res = await fetch(segUrl, { headers: { 'User-Agent': UA, Range: 'bytes=0-262143' }, signal: c.signal });
    clearTimeout(t);
    if (!res.ok && res.status !== 206) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (!quality) {
      const dims = resolutionFromTs(buf);
      if (dims) quality = require('../lib/mp4probe').qualityFromDims(dims.width, dims.height);
    }
  } catch (_) { return null; }
  return { quality: quality || '' };
}

async function getStreams(tmdbId, mediaType, season, episode, infoOverride) {
  try {
    const isTv = mediaType === 'tv';
    const s = Number(season) || 1;
    const e = Number(episode) || 1;

    // No addon, o título vem de fora (infoOverride) e o TMDB só é
    // consultado sem ele — caminho original do plugin.
    const title = infoOverride && infoOverride.title
      ? String(infoOverride.title).trim()
      : await getTmdbTitle(tmdbId, mediaType);

    const url =
      MAIN_URL + '/api/extract?tmdbId=' + encodeURIComponent(tmdbId) +
      '&type=' + (isTv ? 'tv' : 'movie') +
      '&season=' + s + '&episode=' + e +
      '&title=' + encodeURIComponent(title);
    // 2026-12-20 (relato Davi: Bronze sem streams): a 1a chamada pode
    // vir ok mas PARCIAL — errors cached_miss enquanto o cache deles
    // aquece — e a validacao pode descartar tudo num transiente
    // (gaviao 402, arara 429 medidos na VPS; minutos depois os mesmos
    // upstreams respondem 200/206). Sem retry, lista zerava.
    // v0.9.127 (2027-01-01): maximo 2 tentativas (eram 3) cabendo
    // no teto de job de 15 s (era 30 s) com a validacao — com o
    // deadline parcial da lista o usuario nao espera o Bronze, e
    // a cauda longa so segurava background. Orcamentos: 1a
    // extract ate 8 s; retry so se o decorrido for <=7 s (extract
    // aquecido/cached_miss responde rapido — repetir extract que
    // ja consumiu >7 s e repetir upstream lento), espera de
    // 1,5 s mantida, 2a extract ate 5 s.
    let data = null;
    let streams = [];
    let fallback = [];
    const startedAt = Date.now();
    for (let attempt = 0; attempt < 2; attempt++) {
      if (attempt) {
        if (Date.now() - startedAt > 7000) break;
        await new Promise((r) => setTimeout(r, 1500));
      }
      try {
        data = await fetchExtractJson(url, attempt ? 5000 : 8000);
      } catch (_) { data = null; }
      if (!data || !data.ok || !Array.isArray(data.sources)) continue;
      const direct = data.sources.filter((src) =>
        src && typeof src.url === 'string' && src.url && src.kind !== 'dash' &&
        !unwrapProxy(src.url).startsWith(MAIN_URL));
      const validated = await Promise.all(direct.map(async (src) => {
        const st = mapSource({ ...src, url: unwrapProxy(src.url) });
        st.headers = { 'User-Agent': UA };
        if (/\.m3u8(\?|$)/i.test(st.url) || src.kind === 'hls') {
          const v = await validateHls(st.url);
          // HLS que não valida (403/aviso curto) não vira cartão
          // fallback: era o cartão morto/aviso do relato de
          // 2026-12-28. Fallback fica só p/ MP4 429/402 transiente.
          if (!v) return null;
          st.quality = v.quality;
        } else {
          const probe = await probeMp4(st.url, {
            headers: { 'User-Agent': UA },
            cacheKey: 'kairou:' + tmdbId + ':' + (src.height || ''),
            timeoutMs: 1800,
          });
          if (!probe.ok) {
            if (probe.status === 429 || probe.status === 402) {
              st.quality = ''; st._fallback = true; return st;
            }
            return null;
          }
          st.quality = probe.quality || '';
          // MP4-aviso (painel servindo bumper p/ ID inválido) passa
          // no ftyp/dims; tamanho total pequeno denuncia. Filme/
          // episódio real tem centenas de MB; aviso, poucos MB.
          try {
            const h = await fetch(st.url, {
              headers: { 'User-Agent': UA, Range: 'bytes=0-0' },
              signal: AbortSignal.timeout(1800),
            });
            const cr = h.headers.get('content-range') || '';
            const total = Number((cr.match(/\/(\d+)$/) || [])[1]) ||
              Number(h.headers.get('content-length')) || 0;
            if (total && total < 20 * 1024 * 1024) return null;
          } catch (_) { /* sem prova de tamanho, mantém */ }
        }
        return st;
      }));
      const got = validated.filter((x) => x && !x._fallback);
      const fb = validated.filter((x) => x && x._fallback);
      if (fb.length > fallback.length) fallback = fb;
      if (got.length > streams.length) streams = got;
      const warming = (data.errors || []).some((e) => e && e.reason === 'cached_miss');
      if (streams.length) break;
      if (!direct.length && !warming) break;
      // Fallback sem qualidade ja existe e nao e aquecimento:
      // devolver ele em vez de gastar outro extract lento.
      if (fallback.length && !warming) break;
    }
    if (!data || !data.ok) return [];

    // Novo schema: sources[]; fallback para o antigo streams[].
    if (Array.isArray(data.sources)) {
      if (!streams.length) streams = fallback;
      // Ordena por latencyMs (menor primeiro); sem latência, mantém a
      // ordem do backend (sort estável).
      streams.sort((a, b) => {
        const la = Number.isFinite(a._latencyMs) ? a._latencyMs : Infinity;
        const lb = Number.isFinite(b._latencyMs) ? b._latencyMs : Infinity;
        return la - lb;
      });
      return streams.map(({ _latencyMs, _fallback, ...rest }) => rest);
    }

    if (Array.isArray(data.streams)) {
      const streams = data.streams
        .filter((st) => st && typeof st.url === 'string' && st.url &&
          !absoluteUrl(st.url).startsWith(MAIN_URL))
        .map(mapLegacyStream);
      // Ordena: vivos (alive=true) e com sonda 200 primeiro, mantendo a
      // ordem do backend dentro de cada grupo.
      streams.sort((a, b) => {
        const rank = (x) => (x._alive ? 0 : x._status === 200 ? 1 : 2);
        return rank(a) - rank(b);
      });
      return streams.map(({ _alive, _status, ...rest }) => rest);
    }

    return [];
  } catch (error) {
    console.error('[Kairou] Erro:', error && error.message ? error.message : error);
    return [];
  }
}

module.exports = { getStreams };

// Exportado só para testes em Node (não usado pelo Nuvio).
module.exports._test = { normalizeQuality, detectAudio };
