// lib/proxy.js — proxy de mídia do addon (v0.6.0 FSHD, v0.8.0 Pomfy,
// v0.8.1 sufixos .m3u8/.mp4 p/ o player do AOTV, v0.9.1 DoramaOnline,
// v0.9.4 HypeFlix VIP):
// o addon serve a mídia pelo BeamUp, com os headers resolvidos no
// servidor, em vez de devolver a URL direta do host efêmero p/ o player.
//
// Por que (provado no celular em 2026-12-06):
//   - SÉRIES (FSHD): o host dos segmentos (venom.<n>.xyz) EXIGE Referer
//     (página do player ou master). Sem Referer a conexão morre ou dá
//     403; o player do celular não manda Referer nos segmentos — só os
//     primeiros segundos carregam e o episódio entra em loop (duração
//     6/9/13 s). A playlist é completa (362 segmentos, ~48 min,
//     #EXT-X-ENDLIST).
//   - FILMES (FSHD/Abyss): a URL direta do Abyss tem os primeiros 64 KB
//     cifrados (AES-256-CTR, lib/abyss.js) e nenhum player lê o container;
//     a legacy (/sora/<size>/<token>, MP4 puro) precisa de UA+Referer.
//     O proxy tenta a legacy primeiro e, se falhar, serve a direta
//     decifrando o 1º bloco em streaming (nunca carrega o filme todo).
//   - POMFY (v0.8.0): os segmentos do CDN (edge*-sprintcdn) exigem UA de
//     navegador + Referer — o player do celular não manda nenhum dos dois
//     nos segmentos (mesma lição do FSHD), então o HLS passa pelo proxy
//     (rotas /proxy/pomfy/hls/*, mesmas regras do FSHD).
//   - DORAMAONLINE (v0.9.1): os segmentos do CDN (hosts *-limit-*.
//     com, que rotacionam a cada request) exigem UA de navegador —
//     sem UA dá 403; o player do celular não manda UA nos segmentos.
//     O master é uma media playlist (segmentos .ts diretos, sem
//     variantes), por isso o reescritor do master manda linha .ts
//     p/ a rota seg (ver hlsMasterMapper).
//
//   - HYPEFLIXVIP (v0.9.4): o master assinado do vaiquecol.com
//     (`/cdn/hls/<hash>/master.m3u8?md5=...&expires=...`, ~2 h de
//     vida) e os segmentos/variantes sob `/cdn/hls/` ou `/hls/` —
//     host fixo, sem rotação. O player do celular não manda
//     Referer/UA nos segmentos (mesma lição do FSHD).
//
// NÃO é um proxy aberto: só os hosts e paths de cada provider entram na
// allowlist (qualquer outro host/path -> 400), os parâmetros upstream vão
// codificados em base64url num query param, e nada é cacheado
// (Cache-Control: no-store). Erros upstream viram 502 com corpo texto.
// Timeout de conexão upstream: 10s; depois dos headers, um watchdog de
// inatividade (30s sem chunk) derruba o stream parado.
//
// Rotas (registradas no Express em index.js, ANTES do router do SDK):
//   GET /proxy/<provider>/hls/master.m3u8?u=<b64url masterUrl>&r=<b64url playerUrl>[&ua=<b64url userAgent>]
//   GET /proxy/<provider>/hls/variant.m3u8?u=<b64url variantUrl>&r=<b64url masterUrl>&p=<b64url playerUrl>[&ua=...]
//   GET /proxy/<provider>/hls/seg?u=<b64url segUrl>&r=<b64url playerUrl>[&ua=...]
//   GET|HEAD /proxy/<provider>/hls/file?u=<b64url fileUrl>&r=<b64url playerUrl>[&ua=...]
//     (v0.8.1: master/variant ganharam o sufixo .m3u8 e o MP4 .mp4 — o
//     player do AOTV decide o tipo do stream pela extensão da URL e,
//     sem ela, tratava a playlist como arquivo progressivo; as rotas
//     antigas sem sufixo continuam registradas p/ URLs já cacheadas.)
//     (arquivo de legenda .vtt/.srt/.ass; `provider` é fshd ou pomfy)
//     O `ua` é opcional: quando vem, o proxy usa esse User-Agent no
//     upstream (o Pomfy passa o UA do cliente Android do Byse — o CDN
//     dele dá 404 no master com o UA de Windows; o FSHD não passa e
//     fica com o UA fixo de navegador, como na v0.6.0).
//   GET|HEAD /proxy/fshd/mp4.mp4?u=<b64url JSON {legacyUrl, directUrl, seed, size, referer}>
//     O `seed` do payload é o NOME DO ARQUIVO da URL direta (último
//     segmento do path) — é ele que decifra o 1º bloco do MP4 (ver
//     lib/abyss.js); o `{user_id}:{slug}:{md5_id}` só decifra o blob
//     `datas` e NÃO serve p/ o 1º bloco.
//
// O `r` da variante é o master (Referer da variante); o `p` carrega o
// playerUrl p/ reescrever os segmentos com Referer da página do player
// (o host de segmentos aceita Referer da página do player OU do master).

const crypto = require('node:crypto');
const express = require('express');
const { Transform, Readable, pipeline } = require('node:stream');
const { promisify } = require('node:util');
const { decryptRange, ENCRYPTED_LEN } = require('./abyss');

const pipelineAsync = promisify(pipeline);

// Base pública p/ montar as URLs do proxy. Prioridade: env
// PUBLIC_BASE_URL (config explícita) > host da última requisição
// (registrado pelo middleware em index.js — funciona em qualquer
// host: Render, BeamUp, ...) > fallback histórico da BeamUp. Sem
// isso, num host novo as URLs do proxy apontavam p/ a BeamUp morta.
let runtimeBaseUrl = null;
function setPublicBaseUrl(url) {
  if (url) runtimeBaseUrl = url;
}
function publicBaseUrl() {
  return process.env.PUBLIC_BASE_URL || runtimeBaseUrl ||
    'https://cf2d369ae40b-ivadz-piloto.baby-beamup.club';
}
const UPSTREAM_TIMEOUT_MS = 10000; // 10s p/ conectar e receber os headers
const UPSTREAM_IDLE_MS = 30000; // 30s sem chunk derruba o stream parado
const MAX_PARAM_LEN = 8192;

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// --- base64url ------------------------------------------------------------

function b64urlEncode(str) {
  return Buffer.from(String(str), 'utf8').toString('base64url');
}

function b64urlDecode(s) {
  if (typeof s !== 'string' || !s || s.length > MAX_PARAM_LEN) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(s)) return null;
  try {
    return Buffer.from(s, 'base64url').toString('utf8');
  } catch (_) {
    return null;
  }
}

// --- allowlist (nunca proxy aberto) ----------------------------------------
// HLS por provider: cada um com seus hosts e paths. O FSHD (v0.6.0) usa os
// hosts efêmeros do player (112234152.xyz, venom.<n>.xyz); o Pomfy (v0.8.0)
// usa a edge do CDN (`edge<N>-<região>-sprintcdn.<id>.com` — o host muda
// por título/região, por isso o padrão, não um host fixo). O DoramaOnline
// (v0.9.1) usa os hosts de mídia do booonceivu, que ROTACIONAM a cada
// request (`<x>-limit[-<y>].<domínio>.com` — observados: delivery-limit.
// cuevana19.com, data-limit-c.solo-latino.com, vod-limit-stream.
// dramasfree.com, stream-limit-vid.321moviesfree.com, c4-limit.
// cuevana4br.com, delivery-limit-c.123pelicula.com). Por isso o host é
// um regex do padrão, não uma lista fixa — uma allowlist de hosts fixos
// quebraria na próxima rotação. O regex continua restrito a esse padrão
// (fail-closed: qualquer outro host/path -> 400). O path da mídia é
// `/<32hex>/<hash>-<q>.m3u8`, sem prefixo fixo — por isso hlsPaths ['/'].
// O MP4 (Abyss) continua só com os hosts sssrr (HOST_ALLOW abaixo).

const HLS_PROVIDERS = {
  fshd: { hosts: [/^112234152\.xyz$/, /^venom\.\d+\.xyz$/], hlsPaths: ['/hls/', '/m3/', '/cdn/down/'] },
  pomfy: { hosts: [/^edge\d+-[a-z]+-sprintcdn\.[a-z0-9]+\.com$/], hlsPaths: ['/hls2/'] },
  doramasonline: { hosts: [/^[a-z0-9]+-limit(-[a-z0-9]+)?\.[a-z0-9-]+\.com$/], hlsPaths: ['/'] },
  hypeflixvip: { hosts: [/^vaiquecol\.com$/], hlsPaths: ['/cdn/hls/', '/hls/'] },
  // Streamberry (v0.9.8): mesmo CDN Byse do Pomfy
  // (`edge<N>-<região>-sprintcdn.<id>.com`, host muda por título/
  // região) e mesmo prefixo de path observado ao vivo (`/hls2/` —
  // master, variante e segmentos sob ele; provado 2026-12-09).
  streamberry: { hosts: [/^edge\d+-[a-z]+-sprintcdn\.[a-z0-9]+\.com$/], hlsPaths: ['/hls2/'] },
  // Cinegratis (v0.9.9): DLE + watch.brstream.cc; master /m3u8/, variante
  // e áudio /stream/, segmentos /ts/ (host sN.brsosiskablack.site pode
  // rotacionar — regex, não host fixo; provado 2026-12-09).
  cinegratis: { hosts: [/^watch\.brstream\.cc$/, /^s\d+\.brsosiskablack\.site$/], hlsPaths: ['/m3u8/', '/stream/', '/ts/'] },
  // MegaFilmesHD50 (v0.9.9): mesmo CDN Byse do Pomfy/Streamberry
  // (edge<N>-<região>-sprintcdn.<id>.com, /hls2/; provado 2026-12-09).
  megafilmeshd50: { hosts: [/^edge\d+-[a-z]+-sprintcdn\.[a-z0-9]+\.com$/], hlsPaths: ['/hls2/'] },
  // MegaEmbed (v0.9.12): fonte direta (mgeb.lat) — hosts efêmeros do
  // file host (strm<N>.uqload.vc, /hls2/) e do host de marketforecasting
  // (<sub>.marketforecasting.cfd, /<token>/hls3/); master pode ser
  // .m3u8 ou .txt, segmentos .ts ou .woff2 — por isso hlsPaths ['/'].
  // O proxy hls.php NÃO entra: bloqueado do BeamUp (probe 2026-12-09,
  // playlist 404) — só a fonte direta passa pelo proxy.
  megaembed: { hosts: [/^strm\d+\.uqload\.vc$/, /^[a-z0-9]+\.marketforecasting\.cfd$/], hlsPaths: ['/'] },
};

const HOST_ALLOW = [/^112234152\.xyz$/, /^venom\.\d+\.xyz$/, /^[a-z0-9]+\.sssrr\.org$/];

function parseUpstream(raw) {
  if (typeof raw !== 'string' || !raw) return null;
  let u;
  try {
    u = new URL(raw);
  } catch (_) {
    return null;
  }
  if (u.protocol !== 'https:') return null;
  if (!HOST_ALLOW.some((re) => re.test(u.hostname))) return null;
  return u;
}

function parseHlsUpstream(raw, provider) {
  const cfg = HLS_PROVIDERS[provider];
  if (!cfg) return null;
  if (typeof raw !== 'string' || !raw) return null;
  let u;
  try {
    u = new URL(raw);
  } catch (_) {
    return null;
  }
  if (u.protocol !== 'https:') return null;
  if (!cfg.hosts.some((re) => re.test(u.hostname))) return null;
  return u;
}

function isHlsUpstream(raw, provider) {
  const u = parseHlsUpstream(raw, provider || 'fshd');
  if (!u) return false;
  const cfg = HLS_PROVIDERS[provider || 'fshd'];
  return cfg.hlsPaths.some((p) => u.pathname.startsWith(p));
}

// Uma URL HLS é serviável pelo proxy? (o provider checa antes de
// devolver a stream — se o host mudou, devolve [] em vez de stream morta).
function isProxiableHlsUrl(raw, provider) {
  return isHlsUpstream(raw, provider || 'fshd');
}

function isMp4Upstream(raw, kind) {
  const u = parseUpstream(raw);
  if (!u) return false;
  if (kind === 'legacy') return u.pathname.startsWith('/sora/');
  return true; // direta: qualquer path no host sssrr (vem do provider)
}

// --- URLs públicas do proxy ------------------------------------------------
// `provider` é 'fshd' (padrão, rotas v0.6.0), 'pomfy' (v0.8.0),
// 'doramasonline' (v0.9.1), 'hypeflixvip' (v0.9.4), 'streamberry'
// (v0.9.8 — mesmo CDN Byse do Pomfy, prefixo /hls2/) ou 'megaembed'
// (v0.9.12 — fonte direta do mgeb.lat: uqload/marketforecasting).
// O path da rota carrega o provider; os params continuam base64url.
// v0.8.1: master/variant saem com .m3u8 e o MP4 com .mp4 — o AOTV
// decide o tipo do stream pela extensão da URL.

function proxyHlsMasterUrl(masterUrl, playerUrl, provider, userAgent) {
  const p = provider || 'fshd';
  return publicBaseUrl() + '/proxy/' + p + '/hls/master.m3u8?u=' + b64urlEncode(masterUrl) +
    '&r=' + b64urlEncode(playerUrl) + (userAgent ? '&ua=' + b64urlEncode(userAgent) : '');
}

function proxyHlsVariantUrl(variantUrl, masterUrl, playerUrl, provider, userAgent) {
  const p = provider || 'fshd';
  return publicBaseUrl() + '/proxy/' + p + '/hls/variant.m3u8?u=' + b64urlEncode(variantUrl) +
    '&r=' + b64urlEncode(masterUrl) + '&p=' + b64urlEncode(playerUrl) +
    (userAgent ? '&ua=' + b64urlEncode(userAgent) : '');
}

function proxyHlsSegUrl(segUrl, playerUrl, provider, userAgent) {
  const p = provider || 'fshd';
  return publicBaseUrl() + '/proxy/' + p + '/hls/seg?u=' + b64urlEncode(segUrl) +
    '&r=' + b64urlEncode(playerUrl) + (userAgent ? '&ua=' + b64urlEncode(userAgent) : '');
}

function proxyHlsFileUrl(fileUrl, playerUrl, provider, userAgent) {
  const p = provider || 'fshd';
  return publicBaseUrl() + '/proxy/' + p + '/hls/file?u=' + b64urlEncode(fileUrl) +
    '&r=' + b64urlEncode(playerUrl) + (userAgent ? '&ua=' + b64urlEncode(userAgent) : '');
}

function proxyMp4Url({ legacyUrl, directUrl, seed, size, referer }) {
  const payload = JSON.stringify({
    legacyUrl: legacyUrl || null,
    directUrl: directUrl || null,
    seed,
    size: Number(size) || 0,
    referer,
  });
  return publicBaseUrl() + '/proxy/fshd/mp4.mp4?u=' + b64urlEncode(payload);
}

// --- helpers ----------------------------------------------------------------

function fail(res, status, msg) {
  if (res.headersSent) return;
  res.status(status)
    .set('Cache-Control', 'no-store')
    .type('text/plain; charset=utf-8')
    .send(msg + '\n');
}

function logErr(route, err) {
  console.error('[proxy] ' + route + ' falhou: ' + (err && err.message ? err.message : err));
}

// Range "bytes=a-b" / "bytes=a-" válido; qualquer outro formato é ignorado
// (o request segue sem Range).
function parseRange(header) {
  if (typeof header !== 'string') return null;
  const t = header.trim();
  return /^bytes=\d+-\d*$/.test(t) ? t : null;
}

// Offset absoluto do 1º byte do corpo upstream: do Content-Range
// ("bytes S-E/T") quando há 206; sem ele, o corpo começa em 0.
function bodyStartOffset(upRes) {
  const cr = upRes.headers.get('content-range');
  const m = cr && /^bytes (\d+)-\d+\/(?:\d+|\*)$/.exec(cr);
  return m ? Number(m[1]) : 0;
}

function copyHeaders(upRes, res, names) {
  for (const n of names) {
    const v = upRes.headers.get(n);
    if (v !== null) res.set(n, v);
  }
}

// GET upstream com timeout de 10s p/ conectar e receber os headers.
// O timer é limpo quando os headers chegam; o corpo longo (MP4) passa a
// ser vigiado pelo watchdog de inatividade no pipe.
function fetchUpstream(url, { method = 'GET', headers = {}, range } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  const h = { ...headers };
  if (range) h.Range = range;
  return fetch(url, { method, headers: h, signal: controller.signal })
    .then((res) => {
      clearTimeout(timer);
      return res;
    })
    .catch((err) => {
      clearTimeout(timer);
      throw err;
    });
}

// Transform que decifra só os bytes com offset absoluto < ENCRYPTED_LEN
// (o resto passa puro). `startOffset` é o offset do 1º byte do chunk.
function makeDecryptTransform(seed, startOffset) {
  let pos = startOffset;
  return new Transform({
    transform(chunk, _enc, cb) {
      try {
        let out = chunk;
        if (pos < ENCRYPTED_LEN) {
          const n = Math.min(chunk.length, ENCRYPTED_LEN - pos);
          if (n > 0) {
            const dec = decryptRange(chunk.subarray(0, n), seed, pos);
            out = n === chunk.length ? dec : Buffer.concat([dec, chunk.subarray(n)]);
          }
        }
        pos += chunk.length;
        cb(null, out);
      } catch (err) {
        cb(err);
      }
    },
  });
}

// Transmite o corpo upstream p/ o cliente em streaming (sem carregar em
// memória). Watchdog: 30s sem chunk derruba o stream parado.
async function pipeBody(upRes, clientRes, decrypt) {
  const src = Readable.fromWeb(upRes.body);
  const stages = [src];
  let timer = null;
  const arm = () => {
    clearTimeout(timer);
    timer = setTimeout(() => src.destroy(new Error('upstream parado ' + (UPSTREAM_IDLE_MS / 1000) + 's')), UPSTREAM_IDLE_MS);
  };
  const watchdog = new Transform({
    transform(chunk, _enc, cb) {
      arm();
      cb(null, chunk);
    },
    flush(cb) {
      clearTimeout(timer);
      cb();
    },
  });
  stages.push(watchdog);
  if (decrypt) stages.push(decrypt);
  stages.push(clientRes);
  arm();
  try {
    await pipelineAsync(stages);
  } finally {
    clearTimeout(timer);
  }
}

// --- HLS ---------------------------------------------------------------------
// Um provider HLS tem 4 rotas: master, variant, seg e file. O master e a
// variante são playlists: o proxy reescreve as URLs internas p/ o proxy
// (variante/áudio/legenda -> rota variant; segmento -> rota seg; arquivo
// de legenda .vtt/.srt -> rota file). URLs relativas são resolvidas
// contra a playlist upstream (o FSHD usa absolutas; o Pomfy pode trazer
// relativas). URL que não é serviável (host fora da allowlist) fica
// como está — o player tenta direto, em vez de o proxy quebrar a playlist.
// O `file` serve arquivos pequenos do CDN (legenda .vtt/.srt/.ass) com
// UA+Referer resolvidos no servidor.

const proxyRouter = express.Router();

function resolveUrl(u, base) {
  try {
    return new URL(u, base).toString();
  } catch (_) {
    return null;
  }
}

function isPlaylistUrl(abs) {
  try {
    return new URL(abs).pathname.toLowerCase().endsWith('.m3u8');
  } catch (_) {
    return false;
  }
}

function isSubtitleFileUrl(abs) {
  try {
    return /\.(vtt|srt|ass)$/.test(new URL(abs).pathname.toLowerCase());
  } catch (_) {
    return false;
  }
}

// Reescreve uma playlist: linhas de URL e atributos URI="..." viram URLs
// do proxy (via `mapUrl`); linhas que não mapeiam ficam intactas.
// `mapUrl` recebe (abs, inUri): inUri=true p/ atributos URI="..." (ex.:
// o I-FRAME do FSHD não é .m3u8 e fica direto, como na v0.6.0).
function rewritePlaylist(text, baseUrl, mapUrl) {
  return String(text || '').split('\n').map((line) => {
    const t = line.trim();
    if (!t) return line;
    if (t.startsWith('#')) {
      return line.replace(/URI="([^"]+)"/g, (whole, uri) => {
        const abs = resolveUrl(uri, baseUrl);
        const mapped = abs ? mapUrl(abs, true) : null;
        return mapped ? `URI="${mapped}"` : whole;
      });
    }
    const abs = resolveUrl(t, baseUrl);
    const mapped = abs ? mapUrl(abs, false) : null;
    return mapped || line;
  }).join('\n');
}

// UA upstream: o `ua` (base64url) que veio na URL do proxy, ou o UA
// fixo de navegador. O Pomfy passa o UA do cliente Android do Byse —
// o CDN dele devolve 404 p/ o master com o UA de Windows (provado
// 2026-12-06); o FSHD não passa nada e fica com o fixo (v0.6.0).
function upstreamUa(req) {
  const ua = b64urlDecode(req.query.ua);
  return ua || UA;
}

function hlsMasterMapper(provider, masterUrl, playerUrl, userAgent) {
  return (abs, inUri) => {
    // Linha solta: qualquer URL serviável vira variante — a variante do
    // FSHD é um token base64 sob /m3/, sem .m3u8 (por isso a v0.6.0
    // reescrevia toda linha http). EXCEÇÃO (v0.9.1, DoramaOnline): o
    // "master" dele é uma media playlist — as linhas soltas são
    // segmentos .ts, não variantes — e vão p/ a rota seg; variante é
    // só .m3u8/token. FSHD/Pomfy não têm linha .ts no master, então
    // nada muda p/ eles. Atributo URI="...": só playlist
    // .m3u8 (áudio/legenda do Pomfy) ou arquivo de legenda — o I-FRAME
    // do FSHD fica direto, como na v0.6.0.
    if (!inUri && isHlsUpstream(abs, provider)) {
      let path = '';
      try { path = new URL(abs).pathname.toLowerCase(); } catch (_) { path = ''; }
      if (/\.(ts|m4s)$/.test(path)) return proxyHlsSegUrl(abs, playerUrl, provider, userAgent);
      return proxyHlsVariantUrl(abs, masterUrl, playerUrl, provider, userAgent);
    }
    if (inUri && isPlaylistUrl(abs) && isHlsUpstream(abs, provider)) return proxyHlsVariantUrl(abs, masterUrl, playerUrl, provider, userAgent);
    if (isSubtitleFileUrl(abs) && parseHlsUpstream(abs, provider)) return proxyHlsFileUrl(abs, playerUrl, provider, userAgent);
    return null;
  };
}

function hlsVariantMapper(provider, masterUrl, playerUrl, userAgent) {
  return (abs, inUri) => {
    if (inUri && isPlaylistUrl(abs) && isHlsUpstream(abs, provider)) return proxyHlsVariantUrl(abs, masterUrl, playerUrl, provider, userAgent);
    if (isSubtitleFileUrl(abs) && parseHlsUpstream(abs, provider)) return proxyHlsFileUrl(abs, playerUrl, provider, userAgent);
    if (!inUri && isHlsUpstream(abs, provider)) return proxyHlsSegUrl(abs, playerUrl, provider, userAgent);
    return null;
  };
}

function handleHlsMaster(provider) {
  return async (req, res) => {
    const masterUrl = b64urlDecode(req.query.u);
    const playerUrl = b64urlDecode(req.query.r);
    if (!isHlsUpstream(masterUrl, provider) || !playerUrl || !/^https?:\/\//.test(playerUrl)) {
      return fail(res, 400, 'URL inválida');
    }
    try {
      const upRes = await fetchUpstream(masterUrl, { headers: { 'User-Agent': upstreamUa(req), Referer: playerUrl } });
      if (upRes.status !== 200) return fail(res, 502, 'upstream ' + upRes.status);
      const text = await upRes.text();
      if (!text.startsWith('#EXTM3U')) return fail(res, 502, 'master inválido');
      const rewritten = rewritePlaylist(text, masterUrl, hlsMasterMapper(provider, masterUrl, playerUrl, upstreamUa(req)));
      res.set('Cache-Control', 'no-store').type('application/vnd.apple.mpegurl').send(rewritten);
    } catch (err) {
      logErr('hls/master', err);
      return fail(res, 502, 'upstream indisponível');
    }
  };
}

function handleHlsVariant(provider) {
  return async (req, res) => {
    const variantUrl = b64urlDecode(req.query.u);
    const masterUrl = b64urlDecode(req.query.r);
    const playerUrl = b64urlDecode(req.query.p);
    if (!isHlsUpstream(variantUrl, provider) || !masterUrl || !playerUrl) {
      return fail(res, 400, 'URL inválida');
    }
    try {
      const upRes = await fetchUpstream(variantUrl, { headers: { 'User-Agent': upstreamUa(req), Referer: masterUrl } });
      if (upRes.status !== 200) return fail(res, 502, 'upstream ' + upRes.status);
      const text = await upRes.text();
      if (!text.startsWith('#EXTM3U')) return fail(res, 502, 'variante inválida');
      const rewritten = rewritePlaylist(text, variantUrl, hlsVariantMapper(provider, masterUrl, playerUrl, upstreamUa(req)));
      res.set('Cache-Control', 'no-store').type('application/vnd.apple.mpegurl').send(rewritten);
    } catch (err) {
      logErr('hls/variant', err);
      return fail(res, 502, 'upstream indisponível');
    }
  };
}

function segmentContentType(segUrl) {
  const path = String(segUrl || '').split('?')[0].toLowerCase();
  if (path.endsWith('.vtt')) return 'text/vtt';
  if (path.endsWith('.srt')) return 'application/x-subrip';
  if (path.endsWith('.m4s')) return 'video/iso.segment';
  return 'video/mp2t'; // .ts e .jpg (TS disfarçado do FSHD)
}

function handleHlsSeg(provider) {
  return async (req, res) => {
    const segUrl = b64urlDecode(req.query.u);
    const playerUrl = b64urlDecode(req.query.r);
    if (!isHlsUpstream(segUrl, provider) || !playerUrl || !/^https?:\/\//.test(playerUrl)) {
      return fail(res, 400, 'URL inválida');
    }
    const headers = { 'User-Agent': upstreamUa(req), Referer: playerUrl };
    try {
      if (req.method === 'HEAD') {
        const upRes = await fetchUpstream(segUrl, { method: 'HEAD', headers });
        if (upRes.status !== 200) return fail(res, 502, 'upstream ' + upRes.status);
        res.status(200);
        copyHeaders(upRes, res, ['content-length', 'accept-ranges']);
        res.set({ 'Content-Type': segmentContentType(segUrl), 'Cache-Control': 'no-store' }).end();
        return;
      }
      const range = parseRange(req.headers.range);
      const upRes = await fetchUpstream(segUrl, { headers, range: range || undefined });
      if (upRes.status !== 200 && upRes.status !== 206) return fail(res, 502, 'upstream ' + upRes.status);
      res.status(upRes.status);
      copyHeaders(upRes, res, ['content-length', 'content-range', 'accept-ranges']);
      res.set({ 'Content-Type': segmentContentType(segUrl), 'Cache-Control': 'no-store' });
      await pipeBody(upRes, res, null);
    } catch (err) {
      logErr('hls/seg', err);
      if (!res.headersSent) return fail(res, 502, 'upstream indisponível');
      res.destroy();
    }
  };
}

// Arquivo pequeno do CDN (legenda .vtt/.srt/.ass): busca com UA+Referer
// e devolve com o content-type do upstream (ou pela extensão).
function handleHlsFile(provider) {
  return async (req, res) => {
    const fileUrl = b64urlDecode(req.query.u);
    const playerUrl = b64urlDecode(req.query.r);
    const cfg = HLS_PROVIDERS[provider];
    const u = parseHlsUpstream(fileUrl, provider);
    const okPath = u && (cfg.hlsPaths.some((p) => u.pathname.startsWith(p)) ||
      /\.(vtt|srt|ass|m3u8)$/.test(u.pathname.toLowerCase()));
    if (!okPath || !playerUrl || !/^https?:\/\//.test(playerUrl)) {
      return fail(res, 400, 'URL inválida');
    }
    try {
      if (req.method === 'HEAD') {
        const upRes = await fetchUpstream(fileUrl, { method: 'HEAD', headers: { 'User-Agent': upstreamUa(req), Referer: playerUrl } });
        if (upRes.status !== 200) return fail(res, 502, 'upstream ' + upRes.status);
        res.status(200);
        copyHeaders(upRes, res, ['content-length']);
        res.set({ 'Content-Type': upRes.headers.get('content-type') || segmentContentType(fileUrl), 'Cache-Control': 'no-store' }).end();
        return;
      }
      const upRes = await fetchUpstream(fileUrl, { headers: { 'User-Agent': upstreamUa(req), Referer: playerUrl } });
      if (upRes.status !== 200) return fail(res, 502, 'upstream ' + upRes.status);
      res.status(200);
      copyHeaders(upRes, res, ['content-length']);
      res.set({ 'Content-Type': upRes.headers.get('content-type') || segmentContentType(fileUrl), 'Cache-Control': 'no-store' });
      await pipeBody(upRes, res, null);
    } catch (err) {
      logErr('hls/file', err);
      if (!res.headersSent) return fail(res, 502, 'upstream indisponível');
      res.destroy();
    }
  };
}

for (const provider of Object.keys(HLS_PROVIDERS)) {
  // v0.8.1: o path com sufixo é o que o builder emite; o sem sufixo
  // fica p/ URLs já cacheadas no app (compat).
  proxyRouter.get(`/proxy/${provider}/hls/master.m3u8`, handleHlsMaster(provider));
  proxyRouter.get(`/proxy/${provider}/hls/master`, handleHlsMaster(provider));
  proxyRouter.get(`/proxy/${provider}/hls/variant.m3u8`, handleHlsVariant(provider));
  proxyRouter.get(`/proxy/${provider}/hls/variant`, handleHlsVariant(provider));
  proxyRouter.get(`/proxy/${provider}/hls/seg`, handleHlsSeg(provider));
  proxyRouter.head(`/proxy/${provider}/hls/seg`, handleHlsSeg(provider));
  proxyRouter.get(`/proxy/${provider}/hls/file`, handleHlsFile(provider));
  proxyRouter.head(`/proxy/${provider}/hls/file`, handleHlsFile(provider));
}

// --- MP4 (filmes Abyss) --------------------------------------------------------

async function passthroughMp4(upRes, res, decrypt) {
  res.status(upRes.status);
  copyHeaders(upRes, res, ['content-length', 'content-range', 'accept-ranges']);
  res.set({ 'Content-Type': 'video/mp4', 'Cache-Control': 'no-store' });
  await pipeBody(upRes, res, decrypt || null);
}

async function handleMp4(req, res) {
  const raw = b64urlDecode(req.query.u);
  let payload = null;
  try {
    payload = raw && JSON.parse(raw);
  } catch (_) {
    payload = null;
  }
  if (!payload || typeof payload !== 'object' || typeof payload.seed !== 'string' || !payload.seed ||
      !(Number(payload.size) > 0) || typeof payload.referer !== 'string' || !/^https?:\/\//.test(payload.referer)) {
    return fail(res, 400, 'parâmetros inválidos');
  }
  const { legacyUrl, directUrl, seed, referer } = payload;
  const size = Number(payload.size);
  const legacyOk = legacyUrl && isMp4Upstream(legacyUrl, 'legacy');
  const directOk = directUrl && isMp4Upstream(directUrl, 'direct');
  if (!legacyOk && !directOk) return fail(res, 400, 'URL inválida');

  // HEAD: só headers (o tamanho vem do payload — sem chamar o upstream).
  if (req.method === 'HEAD') {
    res.status(200).set({
      'Content-Type': 'video/mp4',
      'Content-Length': String(size),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-store',
    }).end();
    return;
  }

  const range = parseRange(req.headers.range);
  const headers = { 'User-Agent': UA, Referer: referer };

  // 1) Legacy primeiro: MP4 puro, passthrough com Range.
  if (legacyOk) {
    try {
      const upRes = await fetchUpstream(legacyUrl, { headers, range: range || undefined });
      if (upRes.status === 200 || upRes.status === 206) {
        return await passthroughMp4(upRes, res, null);
      }
      console.error('[proxy] mp4 legacy upstream ' + upRes.status);
    } catch (err) {
      logErr('mp4 legacy', err);
      // Se o pipe já começou (headers enviados), a resposta está em curso
      // ou destruída — derrubá-la p/ o cliente não ficar pendurado; não
      // tentar a rota seguinte nela.
      if (res.headersSent || res.destroyed) { res.destroy(); return; }
    }
  }
  // 2) Direta com decrypt do 1º bloco (streaming; o resto passa puro).
  if (directOk) {
    try {
      const upRes = await fetchUpstream(directUrl, { headers, range: range || undefined });
      if (upRes.status === 200 || upRes.status === 206) {
        const decrypt = makeDecryptTransform(seed, bodyStartOffset(upRes));
        return await passthroughMp4(upRes, res, decrypt);
      }
      console.error('[proxy] mp4 direta upstream ' + upRes.status);
    } catch (err) {
      logErr('mp4 direta', err);
      if (res.headersSent || res.destroyed) { res.destroy(); return; }
    }
  }
  return fail(res, 502, 'upstream indisponível');
}

proxyRouter.get('/proxy/fshd/mp4.mp4', handleMp4);
proxyRouter.get('/proxy/fshd/mp4', handleMp4);
proxyRouter.head('/proxy/fshd/mp4.mp4', handleMp4);
proxyRouter.head('/proxy/fshd/mp4', handleMp4);

// --- MP4 PobreFlix Direct (v0.9.8, http-only, sem decrypt) -------------------
// Host fixo do índice (WaveLy2308/api_pobreflix_filmes): o path é sempre
// /vod/<32 hex>_media.mp4. http:// de propósito — o host não serve
// HTTPS (TLS completa e o servidor fecha, 000 mesmo com --insecure).
// Validador próprio, http-only, host fixo + path restrito (fail-closed).
// NÃO reutiliza o handleMp4: ele exige payload {seed, size, referer}
// (Abyss) e o parseUpstream só aceita https:.

function parsePobreFlixUpstream(raw) {
  if (typeof raw !== 'string' || !raw) return null;
  let u;
  try {
    u = new URL(raw);
  } catch (_) {
    return null;
  }
  if (u.protocol !== 'http:') return null;
  if (u.hostname !== 'awnagk.gviudclrb.com') return null;
  if (!/^\/vod\/[0-9a-f]{32}_media\.mp4$/i.test(u.pathname)) return null;
  if (u.search) return null; // sem query: a URL do índice não tem
  return u;
}

function isPobreFlixUpstream(raw) {
  return parsePobreFlixUpstream(raw) !== null;
}

// URL pública do proxy p/ um MP4 do PobreFlix Direct (o provider usa
// esta função no lugar da URL http:// direta — o cliente recebe
// https + .mp4, com Range repassado).
function proxyPobreFlixMp4Url(mp4Url) {
  return publicBaseUrl() + '/proxy/pobreflixdirect/mp4.mp4?u=' + b64urlEncode(JSON.stringify({ url: mp4Url }));
}

async function handlePobreFlixMp4(req, res) {
  const raw = b64urlDecode(req.query.u);
  let payload = null;
  try {
    payload = raw && JSON.parse(raw);
  } catch (_) {
    payload = null;
  }
  if (!payload || typeof payload !== 'object' || !isPobreFlixUpstream(payload.url)) {
    return fail(res, 400, 'URL inválida');
  }
  const url = payload.url;

  // HEAD: só headers — o tamanho vem de um HEAD no upstream.
  if (req.method === 'HEAD') {
    try {
      const upHead = await fetchUpstream(url, { method: 'HEAD', headers: { 'User-Agent': UA } });
      if (upHead.status !== 200) return fail(res, 502, 'upstream indisponível');
      const len = upHead.headers.get('content-length');
      res.status(200).set({
        'Content-Type': 'video/mp4',
        ...(len ? { 'Content-Length': len } : {}),
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-store',
      }).end();
      return;
    } catch (err) {
      logErr('pobreflixdirect mp4 head', err);
      return fail(res, 502, 'upstream indisponível');
    }
  }

  const range = parseRange(req.headers.range);
  try {
    const upRes = await fetchUpstream(url, { headers: { 'User-Agent': UA }, range: range || undefined });
    if (upRes.status === 200 || upRes.status === 206) {
      return await passthroughMp4(upRes, res, null); // sem decrypt — MP4 puro
    }
    console.error('[proxy] pobreflixdirect mp4 upstream ' + upRes.status);
  } catch (err) {
    logErr('pobreflixdirect mp4', err);
    if (res.headersSent || res.destroyed) { res.destroy(); return; }
  }
  return fail(res, 502, 'upstream indisponível');
}

proxyRouter.get('/proxy/pobreflixdirect/mp4.mp4', handlePobreFlixMp4);
proxyRouter.get('/proxy/pobreflixdirect/mp4', handlePobreFlixMp4);
proxyRouter.head('/proxy/pobreflixdirect/mp4.mp4', handlePobreFlixMp4);
proxyRouter.head('/proxy/pobreflixdirect/mp4', handlePobreFlixMp4);

module.exports = { proxyRouter, proxyHlsMasterUrl, proxyHlsVariantUrl, proxyHlsSegUrl, proxyHlsFileUrl, proxyMp4Url, proxyPobreFlixMp4Url, isProxiableHlsUrl, setPublicBaseUrl, publicBaseUrl };

// Exportado só para testes em Node (não usado pelo addon).
module.exports._test = { b64urlEncode, b64urlDecode, parseUpstream, isHlsUpstream, isMp4Upstream, parseRange, bodyStartOffset, makeDecryptTransform, rewritePlaylist, resolveUrl };
