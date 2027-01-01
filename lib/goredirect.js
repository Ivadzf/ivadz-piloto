// lib/goredirect.js — redirecionador assinado /go (v0.9.136,
// lote 0+1, go Davi 2027-01-01; plano em
// REDIRECIONADOR-ASSINADO-PLANO-2027-01-01.md, relatorio local).
//
// O cartao da allowlist sai com URL do proprio addon
// (/go/<token>.mp4) em vez da URL crua da fonte; o player segue
// o 302 e a midia vai da fonte direto pro aparelho — ZERO video
// pelo servidor (nunca proxy de midia). Navegador confirmado
// recebe a pagina "Transmissao Protegida", nao o redirect.
//
// Token stateless cifrado AES-256-GCM (URL + expiracao 6 h +
// codinome + tipo), formato v1.<kid>.<payload>. Sem vinculo a
// IP. Sobrevive a restart/deploy (auto-deploy de 5 min).
// Segredo so de env (GO_TOKEN_SECRET, >=32 chars; rotacao com
// GO_TOKEN_SECRET_PREV opcional aceita a chave anterior).
// PUBLIC_BASE_URL fixo de env — NUNCA derivado do header Host.
// Sem segredo/base/flag: fail-closed p/ URL direta (addon igual
// a hoje), nunca assinar com segredo padrao/embutido.
// Flag GO_REDIRECT=allowlist liga a EMISSAO; a rota /go fica no
// ar mesmo com emissao desligada (rollback = flag off + restart,
// links ja entregues valem ate expirar).
//
// Allowlist lote 1 (matriz do plano): so MP4 direto sem headers
// proprios — OnePlayer, AniBunker, SuperAnimes, LikePlay.
// Grupo Referer, UA de app, HLS, TV e legendas ficam FORA (URL
// direta como hoje) ate lote proprio com prova no celular.
// Defesa extra na emissao: mesmo provider da allowlist so
// tokeniza se os headers forem SO o UA generico de fallback,
// sem legendas embutidas e com URL http/https de MP4.
//
// Lote 2 (v0.9.138, go Davi 2027-01-01, lote 0+1 confirmado no
// celular): HLS sem Referer + so-UA generico — Lemovie,
// CNVS, PowerSinema, RedeFlix, ZappTV (so VOD; TV ao
// vivo monta cartao em caminho proprio, sem maybeWrap). Tipo
// esperado por provider conferido no codigo (master HLS
// validado #EXTM3U na origem / MP4 forcado no provider) e a
// URL nao pode contradizer o tipo. Cartao tokenizado do lote
// 2 sai SEM o UA generico (headers/proxyHeaders removidos da
// copia; player manda o dele) — lote 1 mantem o cartao como
// testado. GoodVideos FORA: o cartao carrega UA de app (nao
// generico). Cartao com legenda embutida continua direto
// (legendas = lote 4), igual ao lote 1. RedeFlix: URL de
// serie expira ~3 h na fonte, entao o token dela vale 2 h
// (margem p/ idade da URL em cache) — nao promete alem da
// fonte. Grupo Referer segue FORA (lote 3).
//
// v0.9.139: AnimeFire FORA da allowlist (relato Davi
// 2027-01-01: tokenizado falhava no celular e o player
// trocava de fonte; os demais do lote 2 funcionaram). O
// /go entregava o 302 e a cadeia master/variante/segmento
// respondia 200/206 da VPS BR com qualquer UA, mas a fonte
// tem gate geo/bot estrito (403 HTML fora do BR) e a master
// e disfarcada (.jpg, variantes relativas .jpg) — o que
// barra no aparelho pos-redirect nao da p/ provar da VM/
// VPS. Volta p/ URL direta + UA generico, formato com play
// confirmado; so reentra com prova nova no celular (ex.:
// token mantendo o UA generico, lote proprio).
//
// Lote 3 TESTE (v0.9.140, go Davi 2027-01-01): 1 provider
// Referer HLS p/ provar se o player reaplica proxyHeaders
// apos o 302 cross-host e nos segmentos — Anikoto (Referer
// RAIZ estavel do embed + UA desktop generico, master/
// variante/segmento gated sem Referer, play inteiro
// confirmado no celular). Cartao tokenizado MANTEM headers
// e proxyHeaders (Referer+UA): o dominio do Referer segue
// exposto no JSON durante o teste, declarado — a URL da
// midia e que some. Defesa: so tokeniza com exatamente
// UA generico + Referer raiz https (sem path/query), sem
// legenda embutida (cartao Legendado segue direto, lote 4)
// e HLS sem contradicao de tipo. Resto do grupo Referer
// segue direto. Reversao so do teste, sem deploy:
// GO_REDIRECT_REFERER=off na env + restart (lotes 1/2
// seguem tokenizando; token ja entregue vale ate expirar).
// TTL padrao 6 h. (Teste revertido no celular 2027-01-01:
// flag off na VPS, grupo Referer direto — ver relatorio
// do lote 3.)
//
// Lote 4 (v0.9.141, go Davi 2027-01-01): TV ao vivo +
// legendas, atras de flags PROPRIAS que nascem DESLIGADAS
// (GO_REDIRECT_TV=on / GO_REDIRECT_SUBS=on na env +
// restart p/ ligar; rollback = tirar/off + restart, sem
// deploy; lotes 1/2 intactos). TV: so linha https sem
// Referer proprio (ZappTV/Fluorita e Multicanais/Calcita,
// cartao so-UA generico, UA removido igual lote 2),
// sufixo .m3u8 (o .txt do Multicanais perde o fragmento
// #video.m3u8 — o sufixo assume a deteccao), TTL 6 h —
// NAO os 12 h do plano: a sessao guest do ZappTV vale 6 h
// e degrada p/ loop demo, e o hash do Multicanais
// rotaciona por fetch; token nao promete alem da sessao,
// reabrir o canal resolve linha fresca. Linha http fica
// DIRETA (302 https->http e downgrade que player pode
// recusar; direto e o formato com play conhecido).
// Legendas: cartao Legendado da allowlist (sem Referer)
// destrava — URL da legenda embutida tokeniza junto
// (.srt/.vtt/.ass conforme a origem, TTL 12 h do plano:
// busca durante play/seek) e o resource subtitles entrega
// a mesma legenda tokenizada (token fresco na entrega).
// Legenda do ZappTV ja sai pela rota /subtitle/pt.vtt do
// addon (content-type): o token embrulha ESSA URL (so
// esse path do proprio host) e o 302 cai nela — o host
// da fonte some do base64 exposto. Legenda http, sem
// extensao conhecida ou de provider Referer/fora da
// allowlist: direta como hoje (e cartao com legenda nao
// tokenizavel segue inteiro direto, fail-closed).

const crypto = require('node:crypto');
const { BROWSER_UA, displayName } = require('./streams');

const TOKEN_TTL_MS = 6 * 60 * 60 * 1000; // 6 h (plano §1)
// Lote 4: TV 6 h (teto da sessao guest, ver cabecalho);
// legenda 12 h (plano §lote 4, busca durante play/seek).
const TV_TTL_MS = 6 * 60 * 60 * 1000;
const SUBS_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_TTL_MS = SUBS_TTL_MS;
const MAX_URL_LEN = 4096;
const MAX_TOKEN_LEN = 8192;
// Allowlist com tipo esperado conferido no provider. stripUa:
// remove o UA generico do cartao tokenizado (lote 2). ttlMs:
// teto proprio quando a URL da fonte expira antes (RedeFlix).
const ALLOWLIST = {
  // Lote 1 — MP4 direto sem headers proprios (cartao intacto).
  OnePlayer: { tipo: 'mp4' },
  AniBunker: { tipo: 'mp4' },
  SuperAnimes: { tipo: 'mp4' },
  LikePlay: { tipo: 'mp4' },
  // Lote 2 — HLS sem Referer + so-UA generico.
  // AnimeFire fora desde a v0.9.139 (ver cabecalho).
  Lemovie: { tipo: 'hls', stripUa: true },
  CNVS: { tipo: 'mp4', stripUa: true },
  PowerSinema: { tipo: 'hls', stripUa: true },
  RedeFlix: { tipo: 'mp4', stripUa: true, ttlMs: 2 * 60 * 60 * 1000 },
  ZappTV: { tipo: 'hls', stripUa: true }, // so VOD (TV fora)
  // Lote 3 TESTE — Referer HLS, headers ficam no cartao.
  Anikoto: { tipo: 'hls', referer: true },
};
const ALLOWLIST_PROVIDERS = new Set(Object.keys(ALLOWLIST));
// Lote 4: fontes de TV ao vivo (cartao montado em tvStreams,
// index.js, so-UA generico sem Referer nas duas).
const TV_PROVIDERS = new Set(['ZappTV', 'Multicanais']);

function validMediaUrl(raw) {
  if (typeof raw !== 'string' || !raw || raw.length > MAX_URL_LEN) return null;
  let u;
  try { u = new URL(raw); } catch (_) { return null; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (u.username || u.password) return null;
  return u;
}

// Base publica SO da env, validada: https (http so localhost p/
// teste), sem credencial/query/hash. Qualquer outra coisa =
// redirecionador desligado (fail-closed).
function parseBaseUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  let u;
  try { u = new URL(raw.trim()); } catch (_) { return null; }
  const local = /^(localhost|127\.)/.test(u.hostname);
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) return null;
  if (u.username || u.password || u.search || u.hash) return null;
  const path = u.pathname.replace(/\/+$/, '');
  return { base: u.origin + path, host: u.host };
}

function keyFor(secret) {
  return crypto.createHash('sha256').update(String(secret), 'utf8').digest();
}
function kidFor(secret) {
  return crypto.createHash('sha256').update(String(secret), 'utf8')
    .digest('hex').slice(0, 10);
}

// Navegador confirmado (plano §2): Accept text/html + UA de
// navegador + sem Range. Na duvida, 302 (quebrar play e pior
// que mostrar redirect p/ navegador). Player/WebView/Cast e
// sondagem com Range nunca veem a pagina.
const PLAYER_UA = /exoplayer|okhttp|dart\/|vlc|stremio|nuvio|cast|crkey|; wv\)|smarttv|android tv/i;
const BROWSER_UA_RE = /mozilla\/5\.0/i;
const BROWSER_ENGINE = /chrome\/|chromium\/|safari\/|firefox\/|edg\//i;
function isBrowserRequest(req) {
  if (!req) return false;
  if (req.method && req.method !== 'GET') return false;
  const get = (name) => {
    if (typeof req.get === 'function') return req.get(name) || '';
    const h = req.headers || {};
    return h[name] || h[name.toLowerCase()] || '';
  };
  if (get('range')) return false;
  const fetchMode = String(get('sec-fetch-mode') || '').toLowerCase();
  if (fetchMode && fetchMode !== 'navigate') return false;
  const fetchDest = String(get('sec-fetch-dest') || '').toLowerCase();
  if (fetchDest === 'video' || fetchDest === 'audio') return false;
  const accept = String(get('accept') || '').toLowerCase();
  if (!accept.includes('text/html')) return false;
  const ua = String(get('user-agent') || '');
  if (!ua || PLAYER_UA.test(ua)) return false;
  return BROWSER_UA_RE.test(ua) && BROWSER_ENGINE.test(ua);
}

function createGoRedirect(opts) {
  const o = opts || {};
  const env = o.env || process.env;
  const nowFn = o.now || Date.now;
  const mode = String(env.GO_REDIRECT || 'off').trim().toLowerCase();
  const secret = typeof env.GO_TOKEN_SECRET === 'string'
    ? env.GO_TOKEN_SECRET : '';
  const prevSecret = typeof env.GO_TOKEN_SECRET_PREV === 'string'
    ? env.GO_TOKEN_SECRET_PREV : '';
  const baseInfo = parseBaseUrl(env.PUBLIC_BASE_URL);

  const keys = new Map(); // kid -> chave AES-256
  let currentKid = null;
  if (secret.length >= 32) {
    currentKid = kidFor(secret);
    keys.set(currentKid, keyFor(secret));
  }
  if (prevSecret.length >= 32 && prevSecret !== secret) {
    keys.set(kidFor(prevSecret), keyFor(prevSecret));
  }

  // Lote 3: kill-switch so do teste Referer, sem deploy
  // (GO_REDIRECT_REFERER=off + restart; lotes 1/2 intactos).
  const refererOn =
    String(env.GO_REDIRECT_REFERER || 'on').trim().toLowerCase() !== 'off';

  // Lote 4: flags proprias que nascem DESLIGADAS — deploy
  // sobe sem mudar TV/legenda, liga na VPS apos verificacao
  // (GO_REDIRECT_TV=on / GO_REDIRECT_SUBS=on + restart);
  // rollback de cada frente = off/tirar + restart.
  const tvOn =
    String(env.GO_REDIRECT_TV || 'off').trim().toLowerCase() === 'on';
  const subsOn =
    String(env.GO_REDIRECT_SUBS || 'off').trim().toLowerCase() === 'on';

  // Emissao so com flag + segredo + base fixa. Rota decodifica
  // sempre que houver segredo (rollback nao mata link vivo).
  const emissionOn = mode === 'allowlist' && !!currentKid && !!baseInfo;
  const status = {
    mode,
    emissionOn,
    refererOn,
    tvOn,
    subsOn,
    routeOn: keys.size > 0,
    reason: emissionOn ? 'allowlist'
      : mode !== 'allowlist' ? 'flag-off'
        : !currentKid ? 'sem-segredo' : 'sem-base-publica',
  };

  // Contador agregado por minuto (plano §5): ok (302)/pagina/
  // invalido/expirado (410), por codinome+tipo quando o token
  // prova os dois (lote 2: medir sondagem HLS x MP4 no pico).
  // Nunca token, URL, host da fonte ou IP.
  const counters = new Map();
  function count(result, codinome, tipo) {
    const safe = codinome && /^[\p{L}][\p{L} -]{0,29}$/u.test(codinome)
      ? codinome : null;
    const safeTipo = ['hls', 'mp4', 'tv', 'srt', 'vtt', 'ass']
      .includes(tipo) ? tipo : null;
    const key = safe
      ? result + ':' + safe + (safeTipo ? ':' + safeTipo : '')
      : result;
    counters.set(key, (counters.get(key) || 0) + 1);
  }
  function flushCounters() {
    if (!counters.size) return;
    const parts = [...counters.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => k + '=' + v);
    console.log('[go] ultimo minuto: ' + parts.join(' '));
    counters.clear();
  }
  if (!o.noTimer) {
    const timer = setInterval(flushCounters, 60 * 1000);
    if (timer.unref) timer.unref();
  }

  function encodeToken(url, codinome, tipo, ttlMs) {
    if (!currentKid) return null;
    const ttl = typeof ttlMs === 'number' && ttlMs > 0 && ttlMs <= MAX_TTL_MS
      ? ttlMs : TOKEN_TTL_MS;
    const payload = JSON.stringify({
      u: url,
      exp: nowFn() + ttl,
      p: codinome,
      t: tipo,
    });
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv(
      'aes-256-gcm', keys.get(currentKid), iv);
    cipher.setAAD(Buffer.from('v1.' + currentKid, 'utf8'));
    const ct = Buffer.concat([
      cipher.update(payload, 'utf8'), cipher.final(),
    ]);
    const blob = Buffer.concat([iv, cipher.getAuthTag(), ct]);
    return 'v1.' + currentKid + '.' + blob.toString('base64url');
  }

  // { ok:true, url, codinome, tipo } | { ok:false, expired }
  // Invalido e expirado indistinguiveis de fora (so o contador
  // agregado separa, sem token/URL).
  function decodeToken(token) {
    const fail = (expired) => ({ ok: false, expired: !!expired });
    if (typeof token !== 'string' || !token ||
        token.length > MAX_TOKEN_LEN) return fail(false);
    const parts = token.split('.');
    if (parts.length !== 3 || parts[0] !== 'v1') return fail(false);
    const key = keys.get(parts[1]);
    if (!key || !/^[A-Za-z0-9_-]+$/.test(parts[2])) return fail(false);
    let payload;
    try {
      const blob = Buffer.from(parts[2], 'base64url');
      if (blob.length < 12 + 16 + 2) return fail(false);
      const decipher = crypto.createDecipheriv(
        'aes-256-gcm', key, blob.subarray(0, 12));
      decipher.setAAD(Buffer.from('v1.' + parts[1], 'utf8'));
      decipher.setAuthTag(blob.subarray(12, 28));
      const plain = Buffer.concat([
        decipher.update(blob.subarray(28)), decipher.final(),
      ]).toString('utf8');
      payload = JSON.parse(plain);
    } catch (_) {
      return fail(false);
    }
    if (!payload || typeof payload !== 'object') return fail(false);
    const u = validMediaUrl(payload.u);
    if (!u) return fail(false);
    if (typeof payload.exp !== 'number' ||
        payload.exp > nowFn() + 7 * 24 * 60 * 60 * 1000) return fail(false);
    if (payload.exp <= nowFn()) return fail(true);
    const codinome = typeof payload.p === 'string' &&
      payload.p.length <= 40 ? payload.p : '';
    const tipo = ['hls', 'mp4', 'tv', 'srt', 'vtt', 'ass']
      .includes(payload.t) ? payload.t : 'mp4';
    return { ok: true, url: payload.u, codinome, tipo };
  }

  // Headers so UA generico de navegador = sem header proprio
  // da fonte (grupo Referer/UA de app fica fora mesmo se um
  // provider da allowlist mudar amanha). Lote 2: vale o UA de
  // fallback (BROWSER_UA) e os UAs desktop/Android Chrome que
  // os providers so-UA poe no cartao; UA de app (sem Mozilla/
  // AppleWebKit de navegador, ex. GoodVideos) nao passa.
  const GENERIC_UA_RE =
    /^Mozilla\/5\.0 .*AppleWebKit\/[\d.]+ \(KHTML, like Gecko\) (Chrome|Chromium|Firefox)\/[\d.]+/i;
  function isGenericUa(ua) {
    return ua === BROWSER_UA ||
      (typeof ua === 'string' && GENERIC_UA_RE.test(ua) &&
        !/; wv\)/i.test(ua));
  }
  function onlyGenericUa(stream) {
    const headers = stream && stream.headers;
    if (!headers || typeof headers !== 'object') return false;
    const entries = Object.entries(headers);
    if (entries.length !== 1 ||
        entries[0][0].toLowerCase() !== 'user-agent') return false;
    return isGenericUa(entries[0][1]);
  }

  // Lote 3 TESTE: headers tem que ser EXATAMENTE UA generico
  // + Referer RAIZ https (path so "/", sem query/hash/
  // credencial) — Referer com path do embed/titulo, Origin,
  // Cookie ou UA de app = URL direta. E o proxyHeaders do
  // cartao tem que espelhar os mesmos dois valores: e ele
  // que o player reaplica (ou nao) apos o 302, o objeto do
  // teste. Sem espelho, nao tokeniza.
  function refererHeadersOk(stream) {
    const headers = stream && stream.headers;
    if (!headers || typeof headers !== 'object') return false;
    const byKey = {};
    for (const [k, v] of Object.entries(headers)) {
      byKey[k.toLowerCase()] = v;
    }
    if (Object.keys(byKey).length !== 2 ||
        !isGenericUa(byKey['user-agent']) ||
        typeof byKey.referer !== 'string') return false;
    const ref = validMediaUrl(byKey.referer);
    if (!ref || ref.protocol !== 'https:' ||
        ref.pathname !== '/' || ref.search || ref.hash) return false;
    const ph = stream.behaviorHints &&
      stream.behaviorHints.proxyHeaders &&
      stream.behaviorHints.proxyHeaders.request;
    if (!ph || typeof ph !== 'object') return false;
    const phByKey = {};
    for (const [k, v] of Object.entries(ph)) phByKey[k.toLowerCase()] = v;
    return phByKey['user-agent'] === byKey['user-agent'] &&
      phByKey.referer === byKey.referer;
  }

  // Lote 4: tokeniza a URL de UMA legenda da allowlist.
  // So https com extensao conhecida (.srt/.vtt/.ass — o
  // sufixo do /go diz o formato ao player); excecao: a
  // legenda do ZappTV ja vem reescrita p/ a rota
  // /subtitle/pt.vtt do proprio addon (content-type
  // certo, lib/subtitle.js) — embrulha essa URL, e so
  // esse path do proprio host. Http (downgrade pos-302),
  // sem extensao ou host proprio fora desse path = null
  // (legenda direta como hoje).
  function wrapSubtitleUrl(rawUrl, provider) {
    const u = validMediaUrl(rawUrl);
    if (!u || u.protocol !== 'https:') return null;
    let tipo = null;
    const m = /\.(srt|vtt|ass)$/i.exec(u.pathname);
    if (m) tipo = m[1].toLowerCase();
    if (u.host === baseInfo.host) {
      if (u.pathname !== '/subtitle/pt.vtt') return null;
      tipo = 'vtt';
    }
    if (!tipo) return null;
    const token = encodeToken(
      rawUrl, displayName(provider), tipo, SUBS_TTL_MS);
    if (!token) return null;
    return baseInfo.base + '/go/' + token + '.' + tipo;
  }

  // Entrada do resource subtitles (e copia p/ entrega):
  // tokeniza quando a legenda e de provider da allowlist
  // sem Referer e a flag esta ligada; senao devolve copia
  // direta. Campo interno _goProvider nunca sai daqui.
  function maybeWrapSubtitle(entry, provider) {
    if (!entry || typeof entry !== 'object') return entry;
    const { _goProvider, ...rest } = entry;
    const prov = provider || _goProvider;
    if (!emissionOn || !subsOn || !rest.url) return rest;
    const cfg = ALLOWLIST[prov];
    if (!cfg || cfg.referer) return rest; // Referer segue direto
    const wrapped = wrapSubtitleUrl(rest.url, prov);
    return wrapped ? { ...rest, url: wrapped } : rest;
  }

  // Troca a URL do cartao pela /go quando elegivel; senao
  // devolve o cartao intacto (URL direta como hoje). Nunca
  // muta o objeto do cache — copia rasa com url nova; no
  // lote 2 (stripUa) a copia sai sem headers/proxyHeaders
  // (sub-objetos copiados, cache intacto).
  function maybeWrap(stream, provider) {
    if (!emissionOn || !stream || !stream.url || stream.externalUrl) {
      return stream;
    }
    const cfg = ALLOWLIST[provider];
    if (!cfg) return stream;
    // Lote 4: cartao com legenda embutida destrava quando a
    // flag de legendas esta ligada e TODAS as legendas
    // tokenizam (copia profunda da lista — cache intacto).
    // Flag desligada, provider Referer ou legenda nao
    // tokenizavel (http/sem extensao): cartao inteiro
    // direto, como ate o lote 3.
    let wrappedSubs = null;
    if (Array.isArray(stream.subtitles) && stream.subtitles.length) {
      if (!subsOn || cfg.referer) return stream;
      wrappedSubs = [];
      for (const sub of stream.subtitles) {
        const url = sub && wrapSubtitleUrl(sub.url, provider);
        if (!url) return stream;
        wrappedSubs.push({ ...sub, url });
      }
    }
    if (cfg.referer) {
      // Lote 3 TESTE: kill-switch proprio + defesa Referer.
      if (!refererOn || !refererHeadersOk(stream)) return stream;
    } else if (!onlyGenericUa(stream)) return stream;
    const u = validMediaUrl(stream.url);
    if (!u || u.host === baseInfo.host) return stream;
    // Defesa de tipo: a URL nao pode contradizer o tipo
    // esperado do provider (conferido no codigo dele).
    // MP4: HLS/DASH disfarcado nao entra. HLS: MP4/DASH nao
    // entra; fragmento so o #video.m3u8 de deteccao.
    if (cfg.tipo === 'mp4') {
      if (/\.(m3u8|mpd)$/i.test(u.pathname) ||
          /m3u8|mpd/i.test(u.hash || '')) return stream;
    } else {
      if (/\.(mp4|mpd|mkv)$/i.test(u.pathname) ||
          /mp4|mpd/i.test(u.hash || '')) return stream;
    }
    const token = encodeToken(
      stream.url, displayName(provider), cfg.tipo, cfg.ttlMs);
    if (!token) return stream;
    const suffix = cfg.tipo === 'hls' ? '.m3u8' : '.mp4';
    // Lote 1 e lote 3 (referer): headers/proxyHeaders ficam
    // no cartao como estao (copia rasa, cache nao mutado).
    const wrapped = {
      ...stream, url: baseInfo.base + '/go/' + token + suffix,
    };
    if (wrappedSubs) wrapped.subtitles = wrappedSubs;
    if (cfg.stripUa) {
      // So-UA generico: o UA nao e exigencia da fonte e nao
      // viaja no cartao tokenizado — o player manda o dele
      // no /go e apos o 302 (segmentos resolvem no host
      // final; redirect so da master no HLS).
      delete wrapped.headers;
      if (wrapped.behaviorHints &&
          typeof wrapped.behaviorHints === 'object') {
        wrapped.behaviorHints = { ...wrapped.behaviorHints };
        delete wrapped.behaviorHints.proxyHeaders;
      }
    }
    return wrapped;
  }

  // Lote 4: TV ao vivo. Cartao de canal (tvStreams) so
  // tokeniza com flag ligada, provider de TV conhecido,
  // headers so-UA generico (sem Referer proprio — quem
  // exigir header fica direto) e linha https (http =
  // downgrade pos-302, fica direto declarado). Fragmento
  // so o #video.m3u8 de deteccao do Multicanais (.txt):
  // sai do token, o sufixo .m3u8 do /go assume. UA
  // generico removido da copia, igual lote 2. TTL 6 h
  // (sessao guest; ver cabecalho). Catalogo/meta/rows
  // nao passam por aqui — intactos.
  function maybeWrapTv(stream, provider) {
    if (!emissionOn || !tvOn || !stream || !stream.url ||
        stream.externalUrl) return stream;
    if (!TV_PROVIDERS.has(provider)) return stream;
    if (Array.isArray(stream.subtitles) && stream.subtitles.length) {
      return stream;
    }
    if (!onlyGenericUa(stream)) return stream;
    const u = validMediaUrl(stream.url);
    if (!u || u.protocol !== 'https:' || u.host === baseInfo.host) {
      return stream;
    }
    if (/\.(mp4|mpd|mkv)$/i.test(u.pathname) ||
        (u.hash && u.hash !== '#video.m3u8')) return stream;
    const target = u.hash ? stream.url.slice(0, -u.hash.length)
      : stream.url;
    const token = encodeToken(
      target, displayName(provider), 'tv', TV_TTL_MS);
    if (!token) return stream;
    const wrapped = {
      ...stream, url: baseInfo.base + '/go/' + token + '.m3u8',
    };
    delete wrapped.headers;
    if (wrapped.behaviorHints &&
        typeof wrapped.behaviorHints === 'object') {
      wrapped.behaviorHints = { ...wrapped.behaviorHints };
      delete wrapped.behaviorHints.proxyHeaders;
    }
    return wrapped;
  }

  // Rota GET/HEAD /go/<token>[.mp4|.m3u8|.srt|.vtt|.ass] —
  // registrada antes
  // do router do SDK, fora do semaforo/fila de listas.
  // pageHtml: () -> HTML da pagina protegida (lib/configure).
  function createHandler(pageHtml) {
    return (req, res) => {
      const rawPath = String(req.path || req.url || '').split('?')[0];
      let token = rawPath.replace(/^\/go\//, '');
      try { token = decodeURIComponent(token); } catch (_) { /* cru */ }
      token = token.replace(/\.(mp4|m3u8|srt|vtt|ass)$/i, '');
      const decoded = decodeToken(token);
      const browser = isBrowserRequest(req);
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Referrer-Policy', 'no-referrer');
      if (browser) {
        count('pagina',
          decoded.ok ? decoded.codinome : null,
          decoded.ok ? decoded.tipo : null);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.status(200).end(pageHtml());
      }
      if (!decoded.ok) {
        count(decoded.expired ? 'expirado' : 'invalido', null);
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        return res.status(410).end(JSON.stringify({
          error: 'link expirado ou invalido',
        }));
      }
      count('ok', decoded.codinome, decoded.tipo);
      res.setHeader('Location', decoded.url);
      return res.status(302).end();
    };
  }

  return {
    status, maybeWrap, maybeWrapTv, maybeWrapSubtitle,
    createHandler, flushCounters,
    _test: {
      encodeToken, decodeToken, counters,
      TOKEN_TTL_MS, TV_TTL_MS, SUBS_TTL_MS,
    },
  };
}

const goRedirect = createGoRedirect();

module.exports = {
  goRedirect,
  createGoRedirect,
  isBrowserRequest,
  parseBaseUrl,
  ALLOWLIST,
  ALLOWLIST_PROVIDERS,
  TOKEN_TTL_MS,
};
