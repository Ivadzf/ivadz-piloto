// lib/probe.js — probe TEMPORÁRIA de diagnóstico do HypeFlix VIP
// (2026-12-08, aprovada pelo Davi; REMOVER depois que rodar do BeamUp).
//
// GET /_probe-hypeflixvip — testa, a partir do servidor (BeamUp), se
// o hypeflixvip.com passa no Cloudflare, onde da VM dá 403 total.
//
// Contexto: o hypeflixvip.com é WordPress/DooPlay PT-BR, gratuito,
// mesmo título do hypeflix.club (instalações separadas — ver
// HYPEFLIX-REDEFLIX-LEVA.md §2). Da VM, TODAS as rotas devolvem
// Cloudflare 403 "Your request was blocked." (25 bytes), com qualquer
// UA; só o /robots.txt passa (200, 838 bytes). Não há login, Turnstile,
// paywall nem o ad-gate do club (o plugin adgate-cliente dá 404 aqui).
// O catálogo foi confirmado via crawler (outro egresso): Cidade de
// Deus e Breaking Bad existem; a página do CdD existe em
// /filmes/cidade-de-deus/.
//
// A cadeia REAL não passa pela API do DooPlayer — ela MORREU:
// rodada 1 do BeamUp: API 200 com corpo vazio (0 bytes, sem
// embed_url). Rodada 2: GET com headers de navegador + cookies
// devolveu 200/0 B de novo e o POST no mesmo endpoint deu 404
// (153 bytes); e o `admin-ajax.php` (`doo_player_ajax`, testado no
// celular) devolve `{"embed_url":"","type":false}` — o ajax não
// resolve player p/ esse post. A API não é o caminho: removida da
// probe. A cadeia real foi provada no celular do Davi (2026-12-08,
// Termux), passo a passo:
//   homepage -> /filmes/cidade-de-deus/ (data-post, só p/ registro) ->
//   iframe estático p/ vaiquecol.com/embed2/<imdb> no HTML do título ->
//   GET do embed (player FirePlayer, "Pobre Play") ->
//   POST /player/index.php?data=<ID>&do=getVideo (hash=<ID>,
//   r=<URL do título>) -> JSON com securedLink (master .m3u8
//   assinado, hls:true) -> GET do master (#EXTM3U, áudio
//   LANGUAGE="por").
// O vaiquecol é 403 da VM (datacenter) — o probe no BeamUp é que
// decide se o addon passa ou se fica só p/ o plugin repo. NÃO é
// torrent (HLS; os trackers WebTorrent da config são fallback).
//
// Rodada 3 (2026-12-08, aprovada pelo Davi): a probe mede a cadeia
// vaiquecol acima, em 6 passos: homepage, title, iframe, embed,
// getVideo, master. O data-post continua extraído e registrado (pode
// ser útil p/ o futuro), mas NÃO alimenta mais nenhum passo — a
// cadeia vaiquecol usa o iframe, não a API.
//
// Tempo: o front-proxy do BeamUp mata a resposta com ~13 s sem
// primeiro byte. Por isso cada passo tem timeout de 4 s E há um teto
// global de ~9,5 s para a probe inteira (o timeout de cada passo é o
// menor entre 4 s e o tempo que resta do teto); um passo que estoura
// o timeout é registrado com `timeout: true` e a probe segue para o
// próximo passo que ainda fizer sentido (os dependentes dele ficam
// com `skipped: true`). Um 403/challenge NÃO é falha — é resultado
// medido; `failedAt` só é preenchido quando um erro de rede/timeout
// impede a cadeia de rodar (o nome do passo que travou).
//
// NÃO é proxy aberto: URLs fixas, sem parâmetro de URL livre; a rota
// devolve só status/bytes/flags (e host+caminho do player/vídeo, sem
// query), nunca corpo de vídeo nem URL assinada.

const express = require('express');

const BASE = 'https://www.hypeflixvip.com';
const TITLE_PATH = '/filmes/cidade-de-deus/'; // Cidade de Deus, TMDB 598
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const STEP_TIMEOUT_MS = 4000;
const TOTAL_BUDGET_MS = 9500; // teto global: pior caso fica abaixo de ~10 s

async function fetchTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs || STEP_TIMEOUT_MS);
  try {
    return await fetch(url, { signal: controller.signal, ...options });
  } finally {
    clearTimeout(timer);
  }
}

// Cheiro de página de challenge do Cloudflare no corpo.
function looksLikeChallenge(html) {
  const s = String(html || '');
  return /just a moment|checking your browser|attention required|cf-challenge|cf-turnstile/i.test(s);
}

// Cheiro da página estacionada (precedente Mega Filmes / myembed.biz:
// 200, 94.951 bytes, "Investidor.blog"). O embed do vaiquecol pode
// devolver uma página estacionada em vez do player — vale o mesmo
// cheiro aqui.
function looksParked(html) {
  const s = String(html || '');
  return /investidor\.blog|domain.{0,20}parked|p[aá]gina estacionada/i.test(s);
}

// Só host+caminho (sem query) — a URL do player/vídeo pode carregar
// token; o que interessa é PARA ONDE ela aponta.
function hostAndPath(url) {
  try {
    const u = new URL(url);
    return { host: u.hostname, path: u.pathname };
  } catch (e) {
    return { host: null, path: null };
  }
}

// Extrai o data-post (id do título no WordPress) do HTML da página do
// filme — registrado só p/ referência futura; a cadeia vaiquecol não
// usa ele (a API do DooPlayer morreu, ver cabeçalho).
function extractDataPost(html) {
  const s = String(html || '');
  const m = /data-post=["'](\d+)["']/.exec(s);
  return m ? m[1] : null;
}

// Extrai o src do iframe estático do vaiquecol do HTML da página do
// título (ex.: vaiquecol.com/embed2/tt0317248). Devolve a URL
// absoluta ou null. O src pode vir protocol-relative (//...) ou
// relativo — o `new URL(src, BASE)` normaliza os dois casos.
function extractEmbedIframe(html) {
  const s = String(html || '');
  const m = /<iframe[^>]+src=["']([^"']*vaiquecol\.com\/embed2\/[A-Za-z0-9]+)["']/i.exec(s);
  if (!m) return null;
  try {
    return new URL(m[1], BASE).toString();
  } catch (e) {
    return null;
  }
}

// Extrai o ID do FirePlayer do HTML do embed — a chamada é
// `FirePlayer("<32 hex>", {...})`. Devolve só o ID (32 hex); o HTML
// nunca vai p/ a resposta.
function extractFireplayerId(html) {
  const s = String(html || '');
  const m = /FirePlayer\("([a-f0-9]{32})"/.exec(s);
  return m ? m[1] : null;
}

// O fetch do Node não tem jar de cookies: coleta manual. Devolve só
// os pares nome=valor dos Set-Cookie (sem atributos), prontos p/ o
// header Cookie da próxima chamada. Valores nunca vão p/ a resposta.
function parseSetCookie(response) {
  try {
    const raw = typeof response.headers.getSetCookie === 'function'
      ? response.headers.getSetCookie()
      : [];
    return (raw || []).map((c) => String(c).split(';')[0].trim()).filter(Boolean);
  } catch (e) {
    return [];
  }
}

function cookieHeaderValue(cookies) {
  return (cookies || []).filter(Boolean).join('; ');
}

const probeRouter = express.Router();

probeRouter.get('/_probe-hypeflixvip', async (req, res) => {
  const started = Date.now();
  const out = {
    site: 'hypeflixvip.com',
    homepage: null,
    title: null,
    iframe: null,
    embed: null,
    getVideo: null,
    master: null,
    failedAt: null,
  };
  // Tempo que resta do teto global; o passo usa o menor entre 4 s e
  // o que resta (mínimo 500 ms para não abortar um passo já começado).
  const remainingMs = () => Math.max(0, TOTAL_BUDGET_MS - (Date.now() - started));
  const stepTimeout = () => Math.max(500, Math.min(STEP_TIMEOUT_MS, remainingMs()));
  const fail = (step) => {
    if (!out.failedAt) out.failedAt = step;
  };

  // Mede um GET (ou outro método, via `init`) e devolve { status, ms,
  // bytes, challenge, timeout, error, cookies, body? } — o corpo só
  // volta quando o chamador pedir (needBody), para extrair
  // data-post/iframe/FirePlayer ID/securedLink; nunca vai para a
  // resposta. Os cookies (nome=valor) voltam sempre, p/ os passos
  // seguintes reutilizá-los.
  async function measure(url, headers, needBody, init) {
    const t0 = Date.now();
    if (remainingMs() <= 0) return { status: null, ms: 0, bytes: 0, challenge: false, timeout: true, skipped: true, cookies: [] };
    let r;
    try {
      r = await fetchTimeout(url, { headers, ...(init || {}) }, stepTimeout());
    } catch (err) {
      const aborted = err && err.name === 'AbortError';
      return {
        status: null,
        ms: Date.now() - t0,
        bytes: 0,
        challenge: false,
        timeout: !!aborted,
        error: aborted ? 'timeout de ' + STEP_TIMEOUT_MS + 'ms' : 'fetch falhou: ' + (err && err.message ? err.message : err),
        cookies: [],
      };
    }
    const cookies = parseSetCookie(r);
    let body = '';
    try {
      body = await r.text();
    } catch (err) {
      return {
        status: r.status,
        ms: Date.now() - t0,
        bytes: 0,
        challenge: false,
        error: 'ler corpo falhou: ' + (err && err.message ? err.message : err),
        cookies,
      };
    }
    const m = {
      status: r.status,
      ms: Date.now() - t0,
      bytes: body.length,
      challenge: looksLikeChallenge(body),
      cookies,
    };
    if (needBody) m.body = body;
    return m;
  }

  // Encerramento parcial: preenche os passos que faltam como skipped
  // e responde (a probe diz o que conseguiu medir, sem estourar o
  // teto do proxy).
  const finish = (step, reason) => {
    if (step === 'title') {
      out.title = { skipped: true, reason };
      out.iframe = { skipped: true, reason: 'sem página do título' };
      out.embed = { skipped: true, reason: 'sem iframe' };
      out.getVideo = { skipped: true, reason: 'sem embed' };
      out.master = { skipped: true, reason: 'sem getVideo' };
    } else if (step === 'iframe') {
      out.iframe = { skipped: true, reason };
      out.embed = { skipped: true, reason: 'sem iframe' };
      out.getVideo = { skipped: true, reason: 'sem embed' };
      out.master = { skipped: true, reason: 'sem getVideo' };
    } else if (step === 'embed') {
      out.embed = { skipped: true, reason };
      out.getVideo = { skipped: true, reason: 'sem embed' };
      out.master = { skipped: true, reason: 'sem getVideo' };
    } else if (step === 'getVideo') {
      out.getVideo = { skipped: true, reason };
      out.master = { skipped: true, reason: 'sem getVideo' };
    } else if (step === 'master') {
      out.master = { skipped: true, reason };
    }
    out.totalMs = Date.now() - started;
    return res.json(out);
  };

  try {
    // 1. Homepage — da VM dá 403 (25 bytes, "Your request was
    // blocked."); do BeamUp é o passo que diz se o bloqueio caiu.
    const home = await measure(BASE + '/', { 'User-Agent': UA }, true);
    out.homepage = {
      url: BASE + '/',
      status: home.status,
      ms: home.ms,
      bytes: home.bytes,
      challenge: home.challenge,
    };
    if (home.timeout) out.homepage.timeout = true;
    if (home.error) out.homepage.error = home.error;
    if (home.timeout || home.error) {
      fail('homepage');
      return finish('title', 'homepage sem corpo (' + (home.timeout ? 'timeout' : 'erro') + ')');
    }
    if (home.status !== 200) {
      // 403 é resultado medido, não falha: registra e para (não há
      // HTML real para extrair o data-post/iframe).
      return finish('title', 'homepage HTTP ' + home.status + (home.challenge ? ' (challenge)' : ''));
    }

    // 2. Página do título (Cidade de Deus) — extrai o data-post (só
    // p/ registro) e o iframe do vaiquecol (o que alimenta a cadeia).
    const titleUrl = BASE + TITLE_PATH;
    const ti = await measure(titleUrl, { 'User-Agent': UA, Referer: BASE + '/' }, true);
    out.title = {
      url: titleUrl,
      status: ti.status,
      ms: ti.ms,
      bytes: ti.bytes,
      challenge: ti.challenge,
    };
    if (ti.timeout) out.title.timeout = true;
    if (ti.error) out.title.error = ti.error;
    if (ti.timeout || ti.error) {
      fail('title');
      return finish('iframe', 'página do título: ' + (ti.timeout ? 'timeout' : 'erro'));
    }
    if (ti.status !== 200) {
      return finish('iframe', 'página do título HTTP ' + ti.status + (ti.challenge ? ' (challenge)' : ''));
    }
    const dataPost = extractDataPost(ti.body || '');
    out.title.dataPost = dataPost || null;
    const embedUrl = extractEmbedIframe(ti.body || '');
    if (!embedUrl) {
      out.iframe = { found: false };
      return finish('embed', 'página do título sem iframe vaiquecol');
    }
    {
      const hp = hostAndPath(embedUrl);
      out.iframe = { found: true, embedHost: hp.host, embedPath: hp.path };
    }

    // 3. Embed do vaiquecol (player FirePlayer) — extrai o ID do
    // FirePlayer do HTML. Cookies da homepage/título, como na
    // rodada 2 (o fetch do Node não tem jar — coleta manual).
    const embedHeaders = { 'User-Agent': UA, Referer: titleUrl };
    const embedCookie = cookieHeaderValue([...(home.cookies || []), ...(ti.cookies || [])]);
    if (embedCookie) embedHeaders.Cookie = embedCookie;
    const em = await measure(embedUrl, embedHeaders, true);
    const hp = hostAndPath(embedUrl);
    const fireplayerId = extractFireplayerId(em.body || '');
    out.embed = {
      url: hp.host + (hp.path || ''),
      status: em.status,
      ms: em.ms,
      bytes: em.bytes,
      challenge: em.challenge,
      isParked: looksParked(em.body || ''),
      fireplayerIdFound: !!fireplayerId,
    };
    if (em.timeout) out.embed.timeout = true;
    if (em.error) out.embed.error = em.error;
    if (em.timeout || em.error) {
      fail('embed');
      return finish('getVideo', 'embed: ' + (em.timeout ? 'timeout' : 'erro'));
    }
    if (em.status !== 200) {
      return finish('getVideo', 'embed HTTP ' + em.status + (em.challenge ? ' (challenge)' : ''));
    }
    if (!fireplayerId) {
      return finish('getVideo', 'embed sem ID do FirePlayer');
    }

    // 4. getVideo — POST no player do vaiquecol com o ID do
    // FirePlayer: devolve JSON com securedLink (master .m3u8
    // assinado) e hls:true. O securedLink NUNCA vai p/ a resposta
    // (URL assinada, como credencial): só o host, o hls e o
    // expires (só o número, sem a URL nem o token md5).
    let getVideoUrl;
    try {
      getVideoUrl = new URL('/player/index.php?data=' + fireplayerId + '&do=getVideo', embedUrl).toString();
    } catch (e) {
      getVideoUrl = null;
    }
    if (!getVideoUrl) {
      fail('getVideo');
      return finish('master', 'URL do getVideo inválida');
    }
    const gvHeaders = {
      'User-Agent': UA,
      Referer: embedUrl,
      'X-Requested-With': 'XMLHttpRequest',
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    };
    if (embedCookie) gvHeaders.Cookie = embedCookie;
    const gvBody = 'hash=' + encodeURIComponent(fireplayerId) + '&r=' + encodeURIComponent(titleUrl);
    const gv = await measure(getVideoUrl, gvHeaders, true, { method: 'POST', body: gvBody });
    let securedLink = null;
    let gvHls = null;
    let gvJsonInvalid = false;
    if (gv.status === 200 && !gv.timeout && !gv.error) {
      try {
        const data = JSON.parse(gv.body || '');
        if (data && typeof data.securedLink === 'string' && data.securedLink) securedLink = data.securedLink;
        if (data && typeof data.hls === 'boolean') gvHls = data.hls;
      } catch (e) {
        gvJsonInvalid = true;
      }
    }
    let videoHost = null;
    let videoExpires = null;
    if (securedLink) {
      try {
        const u = new URL(securedLink);
        videoHost = u.hostname;
        const exp = u.searchParams.get('expires');
        if (exp && /^\d+$/.test(exp)) videoExpires = exp;
      } catch (e) {
        videoHost = null;
      }
    }
    out.getVideo = {
      status: gv.status,
      ms: gv.ms,
      bytes: gv.bytes,
      challenge: gv.challenge,
      hasSecuredLink: !!securedLink,
      hls: gvHls,
      videoHost,
      expires: videoExpires,
    };
    if (gv.timeout) out.getVideo.timeout = true;
    if (gv.error) out.getVideo.error = gv.error;
    if (gv.timeout || gv.error) {
      fail('getVideo');
      return finish('master', 'getVideo: ' + (gv.timeout ? 'timeout' : 'erro'));
    }
    if (gv.status !== 200) {
      return finish('master', 'getVideo HTTP ' + gv.status + (gv.challenge ? ' (challenge)' : ''));
    }
    if (gvJsonInvalid) {
      return finish('master', 'getVideo: JSON inválido');
    }
    if (!securedLink) {
      return finish('master', 'getVideo sem securedLink');
    }

    // 5. Master — GET do securedLink: prova o vídeo final (200 +
    // #EXTM3U + faixa de áudio em português). Referer = URL do
    // embed, como no teste do celular.
    const ma = await measure(securedLink, { 'User-Agent': UA, Referer: embedUrl }, true);
    out.master = {
      status: ma.status,
      ms: ma.ms,
      bytes: ma.bytes,
      challenge: ma.challenge,
      hasExtM3u: (ma.body || '').trimStart().startsWith('#EXTM3U'),
      hasPorAudio: /LANGUAGE="por"/.test(ma.body || ''),
    };
    if (ma.timeout) out.master.timeout = true;
    if (ma.error) out.master.error = ma.error;
    if (ma.timeout || ma.error) fail('master');
    out.totalMs = Date.now() - started;
    return res.json(out);
  } catch (err) {
    if (!out.failedAt) fail('probe');
    out.error = 'erro inesperado: ' + (err && err.message ? err.message : err);
  }

  out.totalMs = Date.now() - started;
  return res.json(out);
});

// Probe TEMPORÁRIA — Vizer (vizer.courses)
// (2026-12-08, aprovada pelo Davi; REMOVER depois que rodar do BeamUp).
//
// GET /_probe-vizer — testa, a partir do servidor (BeamUp), se o
// vizer.courses passa no WAF da Cloudflare, onde da VM dá 403 duro
// em tudo ("you have been blocked", sem challenge — ver
// POBREFLIX-VIZER-CINEVEO-LEVA.md §2).
//
// NÃO é o vizer.love/FSHD (outro host, outro player; FSHD já está no
// King Cine) nem o vizer.makeup da leva Telegram (kit white-label
// com backends fechados). A cadeia foi PROVADA no celular do Davi
// em 2026-12-08, via Termux, passo a passo:
//   homepage (200 do celular; 403 da VM) ->
//   /player/index.php?id=598&audio=dub (403 sem Referer; 200,
//   41.490 bytes, COM Referer + cookies da homepage; o HTML traz
//   `sourcesToken: "<32 hex>"`) ->
//   /player/sources.php?token=<token fresco> (403 com token velho;
//   200, 283 bytes, com token fresco + cookies do player — JSON
//   {"sources":[{"file":"/player/vod-redirect.php?token=<JWT>",
//   "label":"VOD DUB","type":"video/mp4"}]}) ->
//   /player/vod-redirect.php?token=<JWT> (302 p/ MP4 assinado no
//   R2: <hash>.r2.cloudflarestorage.com/cinevods/filmes/598.mp4,
//   expira em 5 h, "Cidade de Deus.mp4") ->
//   GET do R2 com Range bytes=0-1023 (206 video/mp4, bytes
//   0-1023/1132620283, ~1,05 GB).
//
// O sourcesToken MUDA a cada carregamento do player (uso único/
// tempo curto): a probe extrai um token FRESCO na mesma rodada,
// nunca usa um fixo. O JWT decodifica
// {"kind":"movie","id":598,"season":0,"episode":0,"legendado":false,
// "exp":1796781200} (expira 2026-12-08 22:53 -03) — mas a probe
// nunca o registra, só usa. O vídeo final é provado com GET + Range,
// NÃO com HEAD: a URL pré-assinada cobre o método GET e o HEAD dá
// 403.
//
// Mesmas regras da probe do HypeFlix VIP: timeout de 4 s por passo
// + teto global de ~9,5 s; um 403/JSON inválido é resultado medido,
// não `failedAt`; URLs fixas, sem parâmetro de URL livre; a rota
// devolve só status/bytes/flags (e host+caminho do redirect, sem
// query), nunca corpo, token, JWT ou URL assinada.

const VIZER_BASE = 'https://vizer.courses';
const VIZER_PLAYER_URL = VIZER_BASE + '/player/index.php?id=598&audio=dub'; // CdD, TMDB 598

// Extrai o sourcesToken (32 hex) do HTML do player — null se ausente.
function extractSourcesToken(html) {
  const s = String(html || '');
  const m = /sourcesToken:\s*"([a-f0-9]{32})"/.exec(s);
  return m ? m[1] : null;
}

// Extrai o `file` (path relativo do redirect) + label/type do JSON
// do sources.php — o JWT fica só na memória, nunca na resposta.
function extractRedirectFile(body) {
  try {
    const data = JSON.parse(String(body || ''));
    const src = data && Array.isArray(data.sources) && data.sources[0];
    if (src && typeof src.file === 'string' && src.file) {
      return {
        file: src.file,
        label: typeof src.label === 'string' ? src.label : null,
        type: typeof src.type === 'string' ? src.type : null,
      };
    }
  } catch (e) {
    // JSON inválido: sem file.
  }
  return { file: null, label: null, type: null };
}

// Total de bytes do `Content-Range: bytes 0-1023/1132620283`.
function parseContentRangeTotal(headerValue) {
  const m = /\/(\d+)\s*$/.exec(String(headerValue || ''));
  return m ? Number(m[1]) : null;
}

probeRouter.get('/_probe-vizer', async (req, res) => {
  const started = Date.now();
  const out = {
    site: 'vizer.courses',
    homepage: null,
    player: null,
    sources: null,
    redirect: null,
    video: null,
    failedAt: null,
  };
  const remainingMs = () => Math.max(0, TOTAL_BUDGET_MS - (Date.now() - started));
  const stepTimeout = () => Math.max(500, Math.min(STEP_TIMEOUT_MS, remainingMs()));
  const fail = (step) => {
    if (!out.failedAt) out.failedAt = step;
  };

  // Jar manual de cookies (nome -> valor, o último Set-Cookie vence):
  // o fetch do Node não tem jar; homepage -> player -> sources ->
  // redirect acumulam os cookies, como no teste do celular.
  const jar = new Map();
  const addCookies = (cookies) => {
    for (const c of cookies || []) {
      const eq = String(c).indexOf('=');
      if (eq > 0) jar.set(String(c).slice(0, eq).trim(), String(c).slice(eq + 1).trim());
    }
  };
  const cookieHeader = () => [...jar.entries()].map(([k, v]) => k + '=' + v).join('; ');

  // Mesmo formato da probe do HypeFlix VIP: { status, ms, bytes,
  // challenge, timeout, error, cookies, body? } — o corpo só volta
  // quando o chamador pedir (needBody), para extrair o sourcesToken
  // / o file do redirect; nunca vai para a resposta.
  async function measure(url, headers, needBody, init) {
    const t0 = Date.now();
    if (remainingMs() <= 0) return { status: null, ms: 0, bytes: 0, challenge: false, timeout: true, skipped: true, cookies: [] };
    let r;
    try {
      r = await fetchTimeout(url, { headers, ...(init || {}) }, stepTimeout());
    } catch (err) {
      const aborted = err && err.name === 'AbortError';
      return {
        status: null,
        ms: Date.now() - t0,
        bytes: 0,
        challenge: false,
        timeout: !!aborted,
        error: aborted ? 'timeout de ' + STEP_TIMEOUT_MS + 'ms' : 'fetch falhou: ' + (err && err.message ? err.message : err),
        cookies: [],
      };
    }
    const cookies = parseSetCookie(r);
    let body = '';
    try {
      body = await r.text();
    } catch (err) {
      return {
        status: r.status,
        ms: Date.now() - t0,
        bytes: 0,
        challenge: false,
        error: 'ler corpo falhou: ' + (err && err.message ? err.message : err),
        cookies,
      };
    }
    const m = {
      status: r.status,
      ms: Date.now() - t0,
      bytes: body.length,
      challenge: looksLikeChallenge(body),
      cookies,
    };
    if (needBody) m.body = body;
    return m;
  }

  // Prova o vídeo final no R2: GET com Range bytes=0-1023 (a URL
  // pré-assinada cobre GET; HEAD dá 403). Registra status (esperado
  // 206), content-type, total de bytes (do Content-Range) e bytes
  // baixados — nunca a URL assinada.
  async function measureVideo(url) {
    const t0 = Date.now();
    const base = { status: null, ms: 0, bytes: 0, contentType: null, totalBytes: null };
    if (remainingMs() <= 0) {
      base.timeout = true;
      base.skipped = true;
      return base;
    }
    let r;
    try {
      r = await fetchTimeout(
        url,
        { headers: { 'User-Agent': UA, Referer: VIZER_PLAYER_URL, Range: 'bytes=0-1023' } },
        stepTimeout()
      );
    } catch (err) {
      const aborted = err && err.name === 'AbortError';
      base.ms = Date.now() - t0;
      base.timeout = !!aborted;
      base.error = aborted ? 'timeout de ' + STEP_TIMEOUT_MS + 'ms' : 'fetch falhou: ' + (err && err.message ? err.message : err);
      return base;
    }
    base.status = r.status;
    base.ms = Date.now() - t0;
    base.contentType = r.headers.get('content-type');
    base.totalBytes = parseContentRangeTotal(r.headers.get('content-range'));
    try {
      const buf = await r.arrayBuffer();
      base.bytes = buf.byteLength;
      base.is206 = r.status === 206;
    } catch (err) {
      base.error = 'ler corpo falhou: ' + (err && err.message ? err.message : err);
    }
    return base;
  }

  // Encerramento parcial: preenche os passos que faltam como skipped
  // e responde (a probe diz o que conseguiu medir, sem estourar o
  // teto do proxy).
  const finish = (step, reason) => {
    if (step === 'player') {
      out.player = { skipped: true, reason };
      out.sources = { skipped: true, reason: 'sem página do player' };
      out.redirect = { skipped: true, reason: 'sem file do redirect' };
      out.video = { skipped: true, reason: 'sem redirect' };
    } else if (step === 'sources') {
      out.sources = { skipped: true, reason };
      out.redirect = { skipped: true, reason: 'sem file do redirect' };
      out.video = { skipped: true, reason: 'sem redirect' };
    } else if (step === 'redirect') {
      out.redirect = { skipped: true, reason };
      out.video = { skipped: true, reason: 'sem redirect' };
    } else if (step === 'video') {
      out.video = { skipped: true, reason };
    }
    out.totalMs = Date.now() - started;
    return res.json(out);
  };

  try {
    // 1. Homepage — da VM dá 403 (4.557 bytes, "you have been
    // blocked"); do celular deu 200. É o passo que diz se o WAF
    // barra o IP do BeamUp.
    const home = await measure(VIZER_BASE + '/', { 'User-Agent': UA }, true);
    addCookies(home.cookies);
    out.homepage = {
      url: VIZER_BASE + '/',
      status: home.status,
      ms: home.ms,
      bytes: home.bytes,
      challenge: home.challenge,
    };
    if (home.timeout) out.homepage.timeout = true;
    if (home.error) out.homepage.error = home.error;
    if (home.timeout || home.error) {
      fail('homepage');
      return finish('player', 'homepage sem corpo (' + (home.timeout ? 'timeout' : 'erro') + ')');
    }
    if (home.status !== 200) {
      // 403 é resultado medido, não falha: registra e para (sem
      // cookies/HTML real não há como pedir o player).
      return finish('player', 'homepage HTTP ' + home.status + (home.challenge ? ' (challenge)' : ''));
    }

    // 2. Player do CdD (dublado) — 403 sem Referer; 200 com Referer
    // + cookies da homepage. Extrai o sourcesToken fresco do HTML.
    const playerHeaders = { 'User-Agent': UA, Referer: VIZER_BASE + '/' };
    const ck = cookieHeader();
    if (ck) playerHeaders.Cookie = ck;
    const pl = await measure(VIZER_PLAYER_URL, playerHeaders, true);
    addCookies(pl.cookies);
    out.player = {
      url: VIZER_PLAYER_URL,
      status: pl.status,
      ms: pl.ms,
      bytes: pl.bytes,
      challenge: pl.challenge,
    };
    if (pl.timeout) out.player.timeout = true;
    if (pl.error) out.player.error = pl.error;
    if (pl.timeout || pl.error) {
      fail('player');
      return finish('sources', 'player: ' + (pl.timeout ? 'timeout' : 'erro'));
    }
    if (pl.status !== 200) {
      return finish('sources', 'player HTTP ' + pl.status + (pl.challenge ? ' (challenge)' : ''));
    }
    const sourcesToken = extractSourcesToken(pl.body || '');
    out.player.hasToken = !!sourcesToken;
    if (!sourcesToken) {
      return finish('sources', 'player sem sourcesToken');
    }

    // 3. sources.php com o token fresco + cookies do player e
    // Referer = URL do player. Extrai o `file` (path do redirect),
    // o label e o type — nunca o JWT.
    const sourcesUrl = VIZER_BASE + '/player/sources.php?token=' + encodeURIComponent(sourcesToken);
    const srcHeaders = { 'User-Agent': UA, Referer: VIZER_PLAYER_URL, Accept: 'application/json' };
    const ck2 = cookieHeader();
    if (ck2) srcHeaders.Cookie = ck2;
    const sr = await measure(sourcesUrl, srcHeaders, true);
    addCookies(sr.cookies);
    out.sources = {
      url: VIZER_BASE + '/player/sources.php',
      status: sr.status,
      ms: sr.ms,
      bytes: sr.bytes,
      challenge: sr.challenge,
    };
    if (sr.timeout) out.sources.timeout = true;
    if (sr.error) out.sources.error = sr.error;
    if (sr.timeout || sr.error) {
      fail('sources');
      return finish('redirect', 'sources: ' + (sr.timeout ? 'timeout' : 'erro'));
    }
    if (sr.status !== 200) {
      return finish('redirect', 'sources HTTP ' + sr.status + (sr.challenge ? ' (challenge)' : ''));
    }
    const redir = extractRedirectFile(sr.body || '');
    out.sources.hasFile = !!redir.file;
    if (redir.label) out.sources.label = redir.label;
    if (redir.type) out.sources.type = redir.type;
    if (!redir.file) {
      return finish('redirect', 'sources sem file (JSON inválido ou sem sources[0].file)');
    }

    // 4. Redirect — NÃO segue o redirect automaticamente: o 302
    // aponta p/ o MP4 assinado no R2. Registra só host + caminho,
    // nunca a query assinada.
    const redirectUrl = new URL(redir.file, VIZER_BASE).href;
    const rdHeaders = { 'User-Agent': UA, Referer: VIZER_PLAYER_URL };
    const ck3 = cookieHeader();
    if (ck3) rdHeaders.Cookie = ck3;
    let rd;
    const rdT0 = Date.now();
    if (remainingMs() <= 0) {
      rd = { status: null, ms: 0, timeout: true, skipped: true, error: null, location: null };
    } else {
      try {
        const r = await fetchTimeout(redirectUrl, { headers: rdHeaders, redirect: 'manual' }, stepTimeout());
        // Consome o corpo (vazio no 302) p/ não deixar o socket
        // pendente; o que interessa é o header Location.
        try { await r.text(); } catch (e) { /* corpo do 302 é vazio */ }
        rd = { status: r.status, ms: Date.now() - rdT0, timeout: false, error: null, location: r.headers.get('location') };
      } catch (err) {
        const aborted = err && err.name === 'AbortError';
        rd = { status: null, ms: Date.now() - rdT0, timeout: !!aborted, error: aborted ? 'timeout de ' + STEP_TIMEOUT_MS + 'ms' : 'fetch falhou: ' + (err && err.message ? err.message : err), location: null };
      }
    }
    out.redirect = {
      url: VIZER_BASE + '/player/vod-redirect.php',
      status: rd.status,
      ms: rd.ms,
    };
    if (rd.timeout) out.redirect.timeout = true;
    if (rd.error) out.redirect.error = rd.error;
    if (rd.timeout || rd.error) {
      fail('redirect');
      return finish('video', 'redirect: ' + (rd.timeout ? 'timeout' : 'erro'));
    }
    if (!rd.location) {
      return finish('video', 'redirect sem Location (HTTP ' + rd.status + ')');
    }
    {
      const hp = hostAndPath(new URL(rd.location, VIZER_BASE).href);
      out.redirect.redirectHost = hp.host;
      out.redirect.redirectPath = hp.path;
    }
    if (rd.status !== 302) {
      // Location existe mas não é 302: registra e não prova o vídeo
      // (a URL pode não ser o MP4 final).
      return finish('video', 'redirect HTTP ' + rd.status + ' (esperado 302)');
    }

    // 5. Vídeo final no R2: GET com Range bytes=0-1023 (esperado
    // 206 video/mp4; no celular: 0-1023/1132620283, ~1,05 GB).
    const videoUrl = new URL(rd.location, VIZER_BASE).href;
    out.video = await measureVideo(videoUrl);
    if (out.video.timeout || out.video.error) fail('video');
    out.totalMs = Date.now() - started;
    return res.json(out);
  } catch (err) {
    if (!out.failedAt) fail('probe');
    out.error = 'erro inesperado: ' + (err && err.message ? err.message : err);
  }

  out.totalMs = Date.now() - started;
  return res.json(out);
});

module.exports = { probeRouter };
