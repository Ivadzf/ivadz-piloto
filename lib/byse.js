// lib/byse.js — fluxo do player Byse (pomfy-cdn.shop), replicado limpo
// do `pomfy.js` do Kamirama-Plugin (funções `le` = fluxo, `hn`/`fn` =
// PoW, `an` = assinatura ECDSA, `dn` = decrypt AES-GCM) e PROVADO ao
// vivo em 2026-12-06 (CdD e BB 1x1, ~4,4–4,9 s, PoW dificuldade 12).
//
// Cadeia (tudo HTTP puro, sem WebView, sem login, sem Turnstile):
//   1. POST {origin}/api/videos/access/challenge {} -> {challenge_id, nonce, ...}
//   2. POST {origin}/api/videos/access/attest (assinatura ECDSA P-256 do
//      nonce + chave pública JWK + fingerprint de cliente Android falso)
//      -> {token, viewer_id, device_id, confidence}
//   3. POST {origin}/api/videos/<code>/embed/captcha {fingerprint}
//      -> {pow_nonce, pow_difficulty, pow_token}
//   4. PoW: resolve o hash customizado (tabela de 512 entradas) no
//      `pow_nonce` até a dificuldade — a 12 leva <1 s; a 16 levaria
//      18–87 s (medido) e estouraria o timeout do provider.
//   5. POST {origin}/api/videos/<code>/embed/captcha/verify
//      {pow_token, solution, fingerprint} -> {status:"ok", token}
//   6. POST {origin}/api/videos/<code>/embed/playback {fingerprint}
//      + X-Captcha-Token -> sources diretas OU `playback` cifrado
//      (AES-256-GCM: chave de 32 bytes montada de `key_parts` +
//      IV 12 bytes, tag nos últimos 16 bytes) -> sources[0].url (master).
//
// Detalhes que o teste ao vivo provou (não adivinhar):
//   - A assinatura é ECDSA-SHA256 do nonce (o `an` do Kamirama faz
//     hash SHA-256 do nonce e assina), com saída ieee-p1363 (r||s,
//     64 bytes) em base64url — e a chave pública JWK (x/y) também em
//     base64url. Hex aqui dá "public key is not on curve" (400).
//   - viewer_id/device_id são 16 bytes aleatórios em base64url.
//   - X-Embed-Origin: "api.pomfy.stream"; X-Embed-Parent: a página do
//     título no pomfy.my; Referer: o embedUrl; Origin: o host do Byse.
//   - O cookie byse_viewer_id/byse_device_id vai no captcha, verify
//     e playback.
//
// Só `node:crypto`, sem dependência nova. Nada de credencial: a chave
// ECDSA é gerada por request e descartada; o fingerprint é de um
// cliente Android falso (perfis fixos, como o `Ut` do Kamirama).

const crypto = require('node:crypto');

const FETCH_TIMEOUT_MS = 10000;
const POW_TIMEOUT_MS = 20000;
const PARENT_ORIGIN = 'api.pomfy.stream';

// Perfis de cliente Android falsos (mesmos do `Ut`/`Et` do Kamirama —
// são dados de fingerprint, não código copiado: 4 aparelhos com UA,
// modelo, versão, tela e renderer).
const ANDROID_PROFILES = [
  { userAgent: 'Mozilla/5.0 (Linux; Android 11; X96 Max+) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Mobile Safari/537.36', model: 'X96 Max+', platformVersion: '11.0.0', pixelRatio: 1, screenWidth: 1280, screenHeight: 720, touchPoints: 1, pointerType: 'coarse', renderer: 'ANGLE (ARM, Mali-G31 MP2, OpenGL ES 3.2)' },
  { userAgent: 'Mozilla/5.0 (Linux; Android 11; SM-A037F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Mobile Safari/537.36', model: 'SM-A037F', platformVersion: '11.0.0', pixelRatio: 1.5, screenWidth: 720, screenHeight: 1600, touchPoints: 5, pointerType: 'coarse,hover,touch', renderer: 'ANGLE (ARM, Mali-G57 MP1, OpenGL ES 3.2)' },
  { userAgent: 'Mozilla/5.0 (Linux; Android 10; TX6s) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Mobile Safari/537.36', model: 'TX6s', platformVersion: '10.0.0', pixelRatio: 1, screenWidth: 1280, screenHeight: 720, touchPoints: 1, pointerType: 'coarse', renderer: 'ANGLE (ARM, Mali-G31 MP2, OpenGL ES 3.2)' },
  { userAgent: 'Mozilla/5.0 (Linux; Android 10; Redmi 9A) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Mobile Safari/537.36', model: 'Redmi 9A', platformVersion: '10.0.0', pixelRatio: 1.5, screenWidth: 720, screenHeight: 1600, touchPoints: 5, pointerType: 'coarse,hover,touch', renderer: 'ANGLE (ARM, Mali-G52 MC2, OpenGL ES 3.2)' },
];

function sha256hex(str) {
  return crypto.createHash('sha256').update(String(str), 'utf8').digest('hex');
}

function randB64u(n) {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(n))).toString('base64url');
}

function buildAndroidClient() {
  const p = ANDROID_PROFILES[Math.floor(Math.random() * ANDROID_PROFILES.length)];
  const r = Math.random();
  return {
    user_agent: p.userAgent, architecture: 'arm64-v8a', bitness: '64', platform: 'Android',
    platform_version: p.platformVersion, model: p.model, ua_full_version: '137.0.7337.0',
    brand_full_versions: [{ brand: 'Chromium', version: '137.0.7337.0' }, { brand: 'Not/A)Brand', version: '24.0.0.0' }],
    pixel_ratio: p.pixelRatio, screen_width: p.screenWidth, screen_height: p.screenHeight,
    color_depth: 24, languages: ['pt-BR'], timezone: 'America/Recife', hardware_concurrency: 4,
    device_memory: 2, touch_points: p.touchPoints, webgl_vendor: 'Google Inc. (ARM)',
    webgl_renderer: p.renderer, canvas_hash: sha256hex(String(r)), audio_hash: sha256hex(String(r + 1)),
    webgl_params_hash: sha256hex(String(r + 2)), fonts_hash: sha256hex(String(r + 3)),
    codecs_hash: sha256hex(String(r + 4)), media_devices: 'ai1ao1vi4', pointer_type: p.pointerType,
    extra: { vendor: 'Google Inc.', appVersion: p.userAgent.slice(8) },
  };
}

// POST JSON com timeout de 10s; lança em HTTP != 2xx ou JSON inválido.
async function postJson(url, body, headers, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs || FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* não-JSON */ }
    if (!res.ok) {
      const err = new Error(`HTTP ${res.status} em ${url}: ${text.slice(0, 240)}`);
      err.status = res.status;
      err.body = text.slice(0, 240);
      throw err;
    }
    if (!json || typeof json !== 'object') throw new Error(`JSON inválido em ${url}`);
    return json;
  } finally {
    clearTimeout(timer);
  }
}

// --- PoW (hash customizado) ----------------------------------------------
// Reescrita limpa do `fn`/`hn` do Kamirama (e do `gr`/`Er` do
// byse-reference/pow_solve.mjs — mesmo algoritmo, validado ao vivo:
// o verify retorna status ok quando a solução é a certa). O hash
// reconstrói uma tabela de 512 entradas por hash (~1445 µs/hash na
// VM) e a solução é o menor inteiro cujo hash tem >= `difficulty`
// bits zero à esquerda.

const POW_TABLE_SIZE = 512;
const POW_TABLE_MASK = POW_TABLE_SIZE - 1;
const POW_DIFFUSION_ROUNDS = 2;
const POW_MUL_A = 2654435761;
const POW_MUL_B = 2246822519;

function rotl32(x, n) {
  return ((x << n) | (x >>> (32 - n))) >>> 0;
}

function quarterRound(s) {
  s[0] = (s[0] + s[1]) >>> 0;
  s[3] = rotl32((s[3] ^ s[0]) >>> 0, 16);
  s[2] = (s[2] + s[3]) >>> 0;
  s[1] = rotl32((s[1] ^ s[2]) >>> 0, 12);
  s[0] = (s[0] + s[1]) >>> 0;
  s[3] = rotl32((s[3] ^ s[0]) >>> 0, 8);
  s[2] = (s[2] + s[3]) >>> 0;
  s[1] = rotl32((s[1] ^ s[2]) >>> 0, 7);
}

function powHash(bytes) {
  const s = new Uint32Array([1779033703, 3144134277, 1013904242, 2773480762]);
  for (const byte of bytes) {
    s[0] = (s[0] + byte) >>> 0;
    s[0] = rotl32(s[0], 7);
    quarterRound(s);
  }
  for (let i = 0; i < 8; i++) quarterRound(s);
  const table = new Uint32Array(POW_TABLE_SIZE);
  for (let i = 0; i < POW_TABLE_SIZE; i++) {
    quarterRound(s);
    table[i] = (s[0] ^ s[2]) >>> 0;
  }
  for (let r = 0; r < POW_DIFFUSION_ROUNDS; r++) {
    for (let i = 0; i < POW_TABLE_SIZE; i++) {
      const j = table[i] & POW_TABLE_MASK;
      let c = (table[i] + table[j]) >>> 0;
      c = rotl32(c, 13);
      c = (c ^ Math.imul(table[(i + 1) & POW_TABLE_MASK], POW_MUL_A)) >>> 0;
      table[i] = c;
      s[0] = (s[0] ^ c) >>> 0;
      quarterRound(s);
    }
  }
  const out = new Uint32Array(8);
  for (let i = 0; i < 8; i++) {
    quarterRound(s);
    let acc = s[0];
    const base = i * 64;
    for (let j = 0; j < 64; j++) {
      const d = table[base + j];
      acc = (acc + d) >>> 0;
      acc = rotl32(acc, 5);
      acc = (acc ^ Math.imul(d, POW_MUL_B)) >>> 0;
    }
    out[i] = (acc ^ s[2]) >>> 0;
  }
  return out;
}

function leadingZeroBits(words) {
  let n = 0;
  for (const w of words) {
    if (w === 0) { n += 32; continue; }
    return n + Math.clz32(w);
  }
  return n;
}

// Resolve o PoW: menor inteiro tal que powHash("<nonce>:<n>") tem >=
// `difficulty` bits zero à esquerda. Devolve a solução como string ou
// null se estourar o timeout. Não-bloqueante (cede a cada 1024 hashes).
async function solvePow(nonce, difficulty, timeoutMs) {
  const diff = Math.max(0, Math.floor(Number(difficulty) || 0));
  if (!diff) return '0';
  const prefix = String(nonce) + ':';
  const started = Date.now();
  const limit = timeoutMs || POW_TIMEOUT_MS;
  const encoder = new TextEncoder();
  let candidate = 0;
  for (;;) {
    for (let i = 0; i < 1024; i++) {
      if (leadingZeroBits(powHash(encoder.encode(prefix + candidate))) >= diff) {
        return String(candidate);
      }
      candidate++;
    }
    if (Date.now() - started > limit) return null;
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

// --- Decrypt do playback (AES-256-GCM) ------------------------------------
// Reescrita limpa do `dn` do Kamirama (e do byse-reference/byse_resolve.mjs):
// n = parseInt(version); chave = key_parts[n-1] + key_parts[len-n]
// (ou os 2 primeiros se não houver version); concatena até 32 bytes;
// IV de 12 bytes; tag nos últimos 16 bytes do payload. Devolve o JSON
// decifrado ou null.

function b64uDecode(s) {
  return Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64');
}

function decryptPlayback(playback) {
  try {
    const parts = Array.isArray(playback?.key_parts) ? playback.key_parts : [];
    const n = parseInt(playback?.version, 10) || 0;
    const pick = (n && parts.length >= n) ? [parts[n - 1], parts[parts.length - n]] : parts.slice(0, 2);
    const bufs = pick.filter(Boolean).map(b64uDecode);
    const total = bufs.reduce((a, b) => a + b.length, 0);
    if (total < 32) return null;
    const key = Buffer.alloc(32);
    let off = 0;
    for (const b of bufs) {
      const m = Math.min(b.length, 32 - off);
      b.copy(key, off, 0, m);
      off += m;
      if (off >= 32) break;
    }
    let iv = b64uDecode(playback.iv);
    if (iv.length > 12) iv = iv.subarray(0, 12);
    else if (iv.length < 12) {
      const t = Buffer.alloc(12);
      iv.copy(t);
      iv = t;
    }
    const ct = b64uDecode(playback.payload);
    if (ct.length <= 16) return null;
    const d = crypto.createDecipheriv('aes-256-gcm', key, iv);
    d.setAuthTag(ct.subarray(ct.length - 16));
    return JSON.parse(Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]).toString('utf8'));
  } catch (_) {
    return null;
  }
}

// --- Fluxo Byse (`le`) -----------------------------------------------------
// embedUrl: https://<host>/e/<code> (do watch-sources). parentPage: a
// página do título no pomfy.my (vira o X-Embed-Parent). Devolve
// {videoId, sources, tracks, expiresAt, userAgent} ou lança.

async function resolveByse(embedUrl, { parentPage = '', parentOrigin = PARENT_ORIGIN, powTimeoutMs = POW_TIMEOUT_MS } = {}) {
  const m = String(embedUrl || '').trim().match(/^(https?):\/\/([^/?#]+)([^?#]*)/i);
  if (!m) throw new Error('URL do player Byse inválida');
  const origin = `${m[1].toLowerCase()}://${m[2]}`;
  const code = m[3].replace(/\/+$/, '').split('/').pop();
  if (!code) throw new Error('Código do vídeo Byse ausente');
  const client = buildAndroidClient();
  const headers = {
    'User-Agent': client.user_agent,
    Accept: 'application/json, text/plain, */*',
    Origin: origin,
    Referer: String(embedUrl),
    'X-Embed-Origin': parentOrigin,
    'X-Embed-Referer': String(embedUrl),
    'X-Embed-Parent': parentPage || String(embedUrl),
    'Sec-Fetch-Dest': 'empty',
    'Sec-Fetch-Mode': 'cors',
    'Sec-Fetch-Site': 'same-origin',
  };

  const challenge = await postJson(`${origin}/api/videos/access/challenge`, {}, headers);
  let viewerId = String(challenge.viewer_hint || '') || randB64u(16);
  let deviceId = randB64u(16);

  // Attest: chave P-256 fresca por request; assina o nonce com
  // ECDSA-SHA256 (ieee-p1363) e manda a pública em JWK/base64url.
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = publicKey.export({ format: 'jwk' });
  const nonce = String(challenge.nonce || '');
  const signature = crypto.sign('sha256', Buffer.from(nonce, 'utf8'), { key: privateKey, dsaEncoding: 'ieee-p1363' });
  const attest = await postJson(`${origin}/api/videos/access/attest`, {
    viewer_id: viewerId,
    device_id: deviceId,
    challenge_id: challenge.challenge_id,
    nonce,
    signature: signature.toString('base64url'),
    public_key: { crv: 'P-256', ext: true, key_ops: ['verify'], kty: 'EC', x: jwk.x, y: jwk.y },
    client,
    storage: { cookie: viewerId, local_storage: viewerId, indexed_db: `${viewerId}:${deviceId}`, cache_storage: `${viewerId}:${deviceId}` },
    attributes: { entropy: 'very_high' },
  }, headers);
  viewerId = String(attest.viewer_id || viewerId);
  deviceId = String(attest.device_id || deviceId);
  const fingerprint = { token: attest.token, viewer_id: viewerId, device_id: deviceId, confidence: attest.confidence || 0.93 };
  const authed = { ...headers, Cookie: `byse_viewer_id=${viewerId}; byse_device_id=${deviceId}` };

  const captcha = await postJson(`${origin}/api/videos/${code}/embed/captcha`, { fingerprint }, authed);
  const difficulty = Number(captcha.pow_difficulty) || 0;
  if (difficulty > 12) {
    console.warn(`[Byse] PoW dificuldade ${difficulty} (acima de 12 — risco de estourar o timeout)`);
  }
  const powT0 = Date.now();
  const solution = await solvePow(captcha.pow_nonce, difficulty, powTimeoutMs);
  console.log(`[Byse] PoW dificuldade ${difficulty} resolvido em ${Date.now() - powT0}ms`);
  if (solution === null) throw new Error('Tempo esgotado ao resolver o desafio Byse');
  const verify = await postJson(`${origin}/api/videos/${code}/embed/captcha/verify`, { pow_token: captcha.pow_token, solution, fingerprint }, authed);
  if (verify.status !== 'ok') throw new Error('captcha verify não-ok: ' + JSON.stringify(verify).slice(0, 200));
  const withToken = { ...authed };
  if (verify.token) withToken['X-Captcha-Token'] = verify.token;
  const playbackRes = await postJson(`${origin}/api/videos/${code}/embed/playback`, { fingerprint }, withToken);
  const direct = Array.isArray(playbackRes.sources) ? playbackRes.sources : [];
  const decrypted = direct.length ? null : decryptPlayback(playbackRes.playback);
  if (!direct.length && !decrypted) throw new Error('Playback Byse não retornou fontes');
  const data = direct.length ? playbackRes : decrypted;
  return {
    videoId: code,
    sources: Array.isArray(data.sources) ? data.sources : [],
    tracks: Array.isArray(data.tracks) ? data.tracks : [],
    expiresAt: data.expires_at || '',
    userAgent: client.user_agent,
  };
}

module.exports = { resolveByse, solvePow, decryptPlayback, buildAndroidClient, powHash, leadingZeroBits };

// Exportado só para testes em Node (não usado pelo addon).
module.exports._test = { powHash, solvePow, decryptPlayback, buildAndroidClient, leadingZeroBits };
