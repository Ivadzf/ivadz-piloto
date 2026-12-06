// lib/proxy.js — proxy FSHD (v0.6.0): o addon serve a mídia pelo BeamUp,
// com os headers resolvidos no servidor, em vez de devolver a URL direta
// do host efêmero p/ o player.
//
// Por que (provado no celular em 2026-12-06):
//   - SÉRIES: o host dos segmentos (venom.<n>.xyz) EXIGE Referer (página
//     do player ou master). Sem Referer a conexão morre ou dá 403; o
//     player do celular não manda Referer nos segmentos — só os primeiros
//     segundos carregam e o episódio entra em loop (duração 6/9/13 s).
//     A playlist é completa (362 segmentos, ~48 min, #EXT-X-ENDLIST).
//   - FILMES: a URL direta do Abyss tem os primeiros 64 KB cifrados
//     (AES-256-CTR, lib/abyss.js) e nenhum player lê o container; a
//     legacy (/sora/<size>/<token>, MP4 puro) precisa de UA+Referer.
//     O proxy tenta a legacy primeiro e, se falhar, serve a direta
//     decifrando o 1º bloco em streaming (nunca carrega o filme todo).
//
// NÃO é um proxy aberto: só os hosts e paths do FSHD/Abyss entram na
// allowlist (qualquer outro host/path -> 400), os parâmetros upstream vão
// codificados em base64url num query param, e nada é cacheado
// (Cache-Control: no-store). Erros upstream viram 502 com corpo texto.
// Timeout de conexão upstream: 10s; depois dos headers, um watchdog de
// inatividade (30s sem chunk) derruba o stream parado.
//
// Rotas (registradas no Express em index.js, ANTES do router do SDK):
//   GET /proxy/fshd/hls/master?u=<b64url masterUrl>&r=<b64url playerUrl>
//   GET /proxy/fshd/hls/variant?u=<b64url variantUrl>&r=<b64url masterUrl>&p=<b64url playerUrl>
//   GET /proxy/fshd/hls/seg?u=<b64url segUrl>&r=<b64url playerUrl>
//   GET|HEAD /proxy/fshd/mp4?u=<b64url JSON {legacyUrl, directUrl, seed, size, referer}>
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

const PUBLIC_BASE_URL = process.env.PUBLIC_BASE_URL ||
  'https://cf2d369ae40b-ivadz-piloto.baby-beamup.club';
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

const HOST_ALLOW = [/^112234152\.xyz$/, /^venom\.\d+\.xyz$/, /^[a-z0-9]+\.sssrr\.org$/];
const HLS_PATH_PREFIXES = ['/hls/', '/m3/', '/cdn/down/'];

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

function isHlsUpstream(raw) {
  const u = parseUpstream(raw);
  return !!u && HLS_PATH_PREFIXES.some((p) => u.pathname.startsWith(p));
}

function isMp4Upstream(raw, kind) {
  const u = parseUpstream(raw);
  if (!u) return false;
  if (kind === 'legacy') return u.pathname.startsWith('/sora/');
  return true; // direta: qualquer path no host sssrr (vem do provider)
}

// --- URLs públicas do proxy ------------------------------------------------

function proxyHlsMasterUrl(masterUrl, playerUrl) {
  return PUBLIC_BASE_URL + '/proxy/fshd/hls/master?u=' + b64urlEncode(masterUrl) +
    '&r=' + b64urlEncode(playerUrl);
}

function proxyHlsVariantUrl(variantUrl, masterUrl, playerUrl) {
  return PUBLIC_BASE_URL + '/proxy/fshd/hls/variant?u=' + b64urlEncode(variantUrl) +
    '&r=' + b64urlEncode(masterUrl) + '&p=' + b64urlEncode(playerUrl);
}

function proxyHlsSegUrl(segUrl, playerUrl) {
  return PUBLIC_BASE_URL + '/proxy/fshd/hls/seg?u=' + b64urlEncode(segUrl) +
    '&r=' + b64urlEncode(playerUrl);
}

function proxyMp4Url({ legacyUrl, directUrl, seed, size, referer }) {
  const payload = JSON.stringify({
    legacyUrl: legacyUrl || null,
    directUrl: directUrl || null,
    seed,
    size: Number(size) || 0,
    referer,
  });
  return PUBLIC_BASE_URL + '/proxy/fshd/mp4?u=' + b64urlEncode(payload);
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

const proxyRouter = express.Router();

proxyRouter.get('/proxy/fshd/hls/master', async (req, res) => {
  const masterUrl = b64urlDecode(req.query.u);
  const playerUrl = b64urlDecode(req.query.r);
  if (!isHlsUpstream(masterUrl) || !playerUrl || !/^https?:\/\//.test(playerUrl)) {
    return fail(res, 400, 'URL inválida');
  }
  try {
    const upRes = await fetchUpstream(masterUrl, { headers: { 'User-Agent': UA, Referer: playerUrl } });
    if (upRes.status !== 200) return fail(res, 502, 'upstream ' + upRes.status);
    const text = await upRes.text();
    if (!text.startsWith('#EXTM3U')) return fail(res, 502, 'master inválido');
    const rewritten = text.split('\n').map((line) => {
      const t = line.trim();
      if (t.startsWith('http')) return proxyHlsVariantUrl(t, masterUrl, playerUrl);
      return line;
    }).join('\n');
    res.set('Cache-Control', 'no-store').type('application/vnd.apple.mpegurl').send(rewritten);
  } catch (err) {
    logErr('hls/master', err);
    return fail(res, 502, 'upstream indisponível');
  }
});

proxyRouter.get('/proxy/fshd/hls/variant', async (req, res) => {
  const variantUrl = b64urlDecode(req.query.u);
  const masterUrl = b64urlDecode(req.query.r);
  const playerUrl = b64urlDecode(req.query.p);
  if (!isHlsUpstream(variantUrl) || !masterUrl || !playerUrl) {
    return fail(res, 400, 'URL inválida');
  }
  try {
    const upRes = await fetchUpstream(variantUrl, { headers: { 'User-Agent': UA, Referer: masterUrl } });
    if (upRes.status !== 200) return fail(res, 502, 'upstream ' + upRes.status);
    const text = await upRes.text();
    if (!text.startsWith('#EXTM3U')) return fail(res, 502, 'variante inválida');
    const rewritten = text.split('\n').map((line) => {
      const t = line.trim();
      if (t.startsWith('http')) return proxyHlsSegUrl(t, playerUrl);
      return line;
    }).join('\n');
    res.set('Cache-Control', 'no-store').type('application/vnd.apple.mpegurl').send(rewritten);
  } catch (err) {
    logErr('hls/variant', err);
    return fail(res, 502, 'upstream indisponível');
  }
});

async function handleSeg(req, res) {
  const segUrl = b64urlDecode(req.query.u);
  const playerUrl = b64urlDecode(req.query.r);
  if (!isHlsUpstream(segUrl) || !playerUrl || !/^https?:\/\//.test(playerUrl)) {
    return fail(res, 400, 'URL inválida');
  }
  const headers = { 'User-Agent': UA, Referer: playerUrl };
  try {
    if (req.method === 'HEAD') {
      const upRes = await fetchUpstream(segUrl, { method: 'HEAD', headers });
      if (upRes.status !== 200) return fail(res, 502, 'upstream ' + upRes.status);
      res.status(200);
      copyHeaders(upRes, res, ['content-length', 'accept-ranges']);
      res.set({ 'Content-Type': 'video/mp2t', 'Cache-Control': 'no-store' }).end();
      return;
    }
    const range = parseRange(req.headers.range);
    const upRes = await fetchUpstream(segUrl, { headers, range: range || undefined });
    if (upRes.status !== 200 && upRes.status !== 206) return fail(res, 502, 'upstream ' + upRes.status);
    res.status(upRes.status);
    copyHeaders(upRes, res, ['content-length', 'content-range', 'accept-ranges']);
    res.set({ 'Content-Type': 'video/mp2t', 'Cache-Control': 'no-store' });
    await pipeBody(upRes, res, null);
  } catch (err) {
    logErr('hls/seg', err);
    if (!res.headersSent) return fail(res, 502, 'upstream indisponível');
    res.destroy();
  }
}

proxyRouter.get('/proxy/fshd/hls/seg', handleSeg);
proxyRouter.head('/proxy/fshd/hls/seg', handleSeg);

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

proxyRouter.get('/proxy/fshd/mp4', handleMp4);
proxyRouter.head('/proxy/fshd/mp4', handleMp4);

module.exports = { proxyRouter, proxyHlsMasterUrl, proxyHlsVariantUrl, proxyHlsSegUrl, proxyMp4Url, PUBLIC_BASE_URL };

// Exportado só para testes em Node (não usado pelo addon).
module.exports._test = { b64urlEncode, b64urlDecode, parseUpstream, isHlsUpstream, isMp4Upstream, parseRange, bodyStartOffset, makeDecryptTransform };
