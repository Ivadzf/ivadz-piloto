// providers/cnvs.js — provider CNVS (FlixBrasil / MediaFlix) (v0.9.13, 2026-12-10)
//
// Cadeia provada ao vivo da VM em 2026-12-10 (investigação completa em
// APPS-API-EXTRACAO.md §14; o app é o mod TekMods do FlixBrasil,
// pacote com.flix.brapp, backend MediaFlix):
//
//   1. Firebase Remote Config (SEM login): POST
//      https://firebaseremoteconfig.googleapis.com/v1/projects/flixbrasil-7dezembro/namespaces/firebase:fetch?key=<FIREBASE_API_KEY>
//      com {sdk_version, app_instance_id (UUID aleatório), app_id,
//      country_code 'BR', language_code 'pt-BR', time_zone
//      'America/Sao_Paulo', app_version '74', platform_version '13'}
//      -> 200, state 'UPDATE', entries.api_enc_key (44 chars base64 =
//      chave AES-256, 32 bytes) + entries.api_enc_key_ver (versionada).
//      A chave e o app ID vêm de VARIÁVEIS DE AMBIENTE no servidor
//      (FLIXBRASIL_FIREBASE_API_KEY e FLIXBRASIL_FIREBASE_APP_ID,
//      mesmo padrão do TMDB_API_KEY em lib/meta.js) — NUNCA embutidos
//      no código e NUNCA logados. A api_enc_key vive SÓ na memória do
//      processo (buscada 1x; se um decrypt falhar, busca de novo e
//      tenta mais uma vez — a chave roda, o app faz assim).
//   2. GET https://fb.mediaflixvideos.com/api/cnvs_proxy?imdbid=<tt>
//      (sem auth, UA de navegador) -> 200
//      {"v":1,"iv":...,"ct":...,"tag":...} (todos base64). AES-256-GCM,
//      SEM AAD, tag em campo separado (não anexada ao ct) ->
//      {"subtitle": <URL de um .srt PT>, "url": <URL MP4 em
//      server-1.cnvods.com>}. A URL decifrada TOCA: Range -> 206
//      video/mp4, accept-ranges bytes, sem Referer (provado 2026-12-10
//      p/ CdD tt0317248 e BB tt0903747). A URL tem token por request na
//      query — NUNCA entra no cache de 10 min do addon (lote fresco em
//      index.js) e o provider não guarda URL nenhuma: chama o proxy
//      fresco a cada request.
//   3. IMDb SÓ: o proxy só aceita IMDb ID (tt...); TMDB numérico devolve
//      {"error":"Video not found"}. O IMDb ID chega no 5º argumento
//      (info.imdbId), como o FSHD.
//
// FILMES SÓ: séries devolvem UM vídeo por série. O template do proxy
// só tem `imdbid` (log NEW_V3 no dex:
// "Requesting from: .../cnvs_proxy?imdbid="); não há param de
// temporada/episódio, e IMDb IDs de episódios dão 404 (tt0959621,
// BB S1E1, verificado ao vivo). A mesma api_enc_key decifra o payload
// da série (BB verificado) — NÃO há segunda chave p/ séries: cavado
// o dex (2026-12-10), as constantes base64 de 44 chars são em grande
// parte fragmentos de blobs maiores (ex.: PNG) ou strings de UI
// codificadas, e nenhuma tem call site que a ligue a decrypt; o
// bloqueio das séries é o endpoint (1 URL, sem como endereçar
// episódio), não a chave. mediaType !== 'movie' -> [].
//
// ÁUDIO/QUALIDADE DESCONHECIDOS: o proxy não declara idioma de áudio
// nem resolução — title e quality vazios, como o MegaEmbed quando não
// sabe (o formatador mostra só "🎞️ Filme", sem rótulo inventado).
// A legenda PT (.srt) vai em `subtitles` (formato Stremio {url, lang});
// toStremioStream (lib/streams.js) preserva o campo.
//
// Sem credencial embutida, sem rota de probe, sem login, sem captcha.
// Host do vídeo fixado na família provada (*.cnvods.com); qualquer
// outro host é descartado com warn (fail-closed).

const crypto = require('node:crypto');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const RC_URL = 'https://firebaseremoteconfig.googleapis.com/v1/projects/flixbrasil-7dezembro/namespaces/firebase:fetch?key=';
const CNVS_BASE = 'https://fb.mediaflixvideos.com/api/cnvs_proxy?imdbid=';
const RC_TIMEOUT_MS = 8000;
const PROXY_TIMEOUT_MS = 8000;

// Chave em memória do processo SÓ — nunca vai p/ arquivo, log ou disco.
// null = ainda não buscada; a busca acontece na 1ª chamada de getStreams.
let cachedKey = null;
let envWarned = false;

async function fetchTimeout(url, { headers = {}, method = 'GET', body = null } = {}, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { headers, method, body, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// Busca a api_enc_key no Remote Config (sem login, só a chave pública do
// projeto + app ID das env vars). Devolve o Buffer de 32 bytes ou null.
async function fetchApiKey() {
  const apiKey = process.env.FLIXBRASIL_FIREBASE_API_KEY;
  const appId = process.env.FLIXBRASIL_FIREBASE_APP_ID;
  if (!apiKey || !appId) {
    if (!envWarned) {
      envWarned = true;
      console.warn('[CNVS] FLIXBRASIL_FIREBASE_API_KEY / FLIXBRASIL_FIREBASE_APP_ID não definidas — provider desativado (fail-closed)');
    }
    return null;
  }
  const body = JSON.stringify({
    sdk_version: '21.6.0',
    app_instance_id: crypto.randomUUID(),
    app_id: appId,
    country_code: 'BR',
    language_code: 'pt-BR',
    time_zone: 'America/Sao_Paulo',
    app_version: '74',
    platform_version: '13',
  });
  const res = await fetchTimeout(RC_URL + encodeURIComponent(apiKey), {
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    method: 'POST',
    body,
  }, RC_TIMEOUT_MS);
  if (!res.ok) {
    console.warn('[CNVS] Remote Config HTTP ' + res.status);
    return null;
  }
  const json = await res.json();
  const encKey = json && json.entries && json.entries.api_enc_key;
  if (typeof encKey !== 'string' || encKey.length !== 44) {
    console.warn('[CNVS] Remote Config sem api_enc_key válida');
    return null;
  }
  const key = Buffer.from(encKey, 'base64');
  if (key.length !== 32) {
    console.warn('[CNVS] api_enc_key com tamanho inválido');
    return null;
  }
  console.log('[CNVS] chave obtida do Remote Config');
  return key;
}

async function getApiKey() {
  if (!cachedKey) cachedKey = await fetchApiKey();
  return cachedKey;
}

// Pré-aquece a chave no boot do addon (fire-and-forget): sem isso, a
// 1ª request de stream pagaria o fetch do Remote Config dentro do
// teto de 12 s do provider, junto com os outros 22 providers em
// paralelo — e o fetch já estourou 5 s uma vez nesse cenário (smoke
// 2026-12-10). Com a chave em memória, o caminho quente é só o proxy.
getApiKey().catch(() => { /* getStreams tenta de novo e falha fechado */ });

// Decifra o envelope do cnvs_proxy: {iv, ct, tag} em base64.
// AES-256-GCM, SEM AAD, tag em campo separado. Devolve o plaintext
// (string) ou lança (InvalidTag) se a chave não for a certa.
function decryptEnvelope(envelope, key) {
  const iv = Buffer.from(envelope.iv, 'base64');
  const ct = Buffer.from(envelope.ct, 'base64');
  const tag = Buffer.from(envelope.tag, 'base64');
  if (iv.length !== 12 || tag.length !== 16 || !ct.length) {
    throw new Error('envelope CNVS inválido');
  }
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
}

// Plaintext -> {url, subtitles} ou null. O payload provado é
// {"subtitle": <URL .srt PT>, "url": <URL MP4>}. Host do vídeo fixado
// na família provada (*.cnvods.com); fora dela, descarta (fail-closed).
function parsePayload(text) {
  let json;
  try {
    json = JSON.parse(String(text || ''));
  } catch (_) {
    return null;
  }
  if (!json || typeof json.url !== 'string') return null;
  let u;
  try {
    u = new URL(json.url);
  } catch (_) {
    return null;
  }
  if (u.protocol !== 'https:') return null;
  if (!u.pathname.toLowerCase().includes('.mp4')) return null;
  if (!u.hostname.endsWith('.cnvods.com')) {
    console.warn('[CNVS] host do vídeo fora da família provada: ' + u.hostname);
    return null;
  }
  const subtitles = [];
  const subs = Array.isArray(json.subtitle) ? json.subtitle : (typeof json.subtitle === 'string' ? [json.subtitle] : []);
  for (const s of subs) {
    if (typeof s !== 'string') continue;
    try {
      const su = new URL(s);
      if (su.protocol === 'https:' || su.protocol === 'http:') {
        subtitles.push({ url: s, lang: 'pt' });
      }
    } catch (_) { /* ignora legenda inválida */ }
  }
  return { url: json.url, subtitles };
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  try {
    // Filmes só: séries devolvem 1 vídeo por série, sem como endereçar
    // episódio (ver o cabeçalho do arquivo).
    if (mediaType !== 'movie') return [];
    const imdbId = info && info.imdbId;
    if (!imdbId || !/^tt\d+$/.test(String(imdbId))) return [];
    const t0 = Date.now();

    let key = await getApiKey();
    if (!key) return [];

    // 1) Envelope do proxy (fresco a cada request — a URL tem token
    // por request e nunca vai p/ cache).
    const res = await fetchTimeout(CNVS_BASE + encodeURIComponent(String(imdbId)), {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
    }, PROXY_TIMEOUT_MS);
    if (!res.ok) {
      console.warn('[CNVS] cnvs_proxy HTTP ' + res.status + ' p/ ' + imdbId);
      return [];
    }
    const envelope = await res.json();
    if (!envelope || typeof envelope.ct !== 'string') {
      console.warn('[CNVS] envelope do cnvs_proxy inválido p/ ' + imdbId);
      return [];
    }

    // 2) Decifra; se a tag falhar, a chave pode ter rodado: busca de
    // novo e tenta mais uma vez com o MESMO envelope.
    let plaintext;
    try {
      plaintext = decryptEnvelope(envelope, key);
    } catch (_) {
      cachedKey = await fetchApiKey();
      if (!cachedKey) return [];
      key = cachedKey;
      try {
        plaintext = decryptEnvelope(envelope, key);
      } catch (err2) {
        console.warn('[CNVS] decrypt falhou mesmo após refresh da chave:', err2 && err2.message ? err2.message : err2);
        return [];
      }
    }

    const parsed = parsePayload(plaintext);
    if (!parsed) {
      console.warn('[CNVS] payload inválido p/ ' + imdbId);
      return [];
    }
    let host = '';
    try { host = new URL(parsed.url).hostname; } catch (_) { host = ''; }
    console.log(`[CNVS] filme ${imdbId} MP4 (${host})${parsed.subtitles.length ? ' + legenda PT' : ''} em ${Date.now() - t0}ms`);
    const stream = {
      name: 'CNVS',
      title: '',
      url: parsed.url,
      quality: '',
      headers: { 'User-Agent': UA },
    };
    if (parsed.subtitles.length) stream.subtitles = parsed.subtitles;
    return [stream];
  } catch (err) {
    console.warn('[CNVS] erro:', err && err.message ? err.message : err);
    return [];
  }
}

module.exports = { getStreams };
module.exports._test = { decryptEnvelope, parsePayload };
