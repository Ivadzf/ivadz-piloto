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
// /filmes/cidade-de-deus/. O player da rede foi provado no espelho
// hypeflixtv.lat: embed myembed.biz/serie/133727/3/5 — e o myembed.biz
// já está no NÃO PODE por gate de IP (precedente Mega Filmes: da VM
// devolve a página estacionada, 200, 94.951 bytes, "Investidor.blog").
// Ou seja: a probe mede a cadeia REAL do vip:
//   homepage -> /filmes/cidade-de-deus/ (data-post) ->
//   /wp-json/dooplayer/v2/<id>/movie/1 (embed_url) ->
//   1 salto no embed (myembed.biz) ->
//   (+1 fetch, se o embed trouxer URL direta .m3u8/.mp4, p/ provar o
//   vídeo final: master 200 + #EXTM3U ou MP4 206).
// Se a homepage der 200 sem challenge, o bloqueio caiu p/ o BeamUp e
// a cadeia passa a ser mensurável; se der 403 igual à VM, o bloqueio
// continua e o HypeFlix VIP segue NÃO PORTÁVEL do BeamUp; e se o
// BeamUp passar no site mas o myembed devolver a página estacionada,
// o port morre aí.
//
// Rodada 2 (2026-12-08, aprovada pelo Davi): a 1ª rodada do BeamUp
// passou na homepage (200) e no título (data-post 78935), mas a API
// DooPlayer devolveu 200 com corpo VAZIO (0 bytes, sem embed_url).
// O passo da API agora tenta, em ordem: (1) GET com headers de
// navegador + cookies da homepage/título; (2) se continuar sem
// embed_url, POST no mesmo endpoint, mesmos headers + cookies, com
// corpo VAZIO — o JS do site é ilegível da VM (403 em tudo, então
// não dá p/ saber o corpo que o endpoint espera) e nenhum campo foi
// inventado. O JSON registra qual variante devolveu o embed_url
// (apiMethod) e os bytes de cada tentativa.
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

// Cheiro da página estacionada do myembed.biz (precedente Mega Filmes:
// 200, 94.951 bytes, "Investidor.blog").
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
// filme — é o que alimenta a API do DooPlayer.
function extractDataPost(html) {
  const s = String(html || '');
  const m = /data-post=["'](\d+)["']/.exec(s);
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

// Extrai a primeira URL direta de vídeo (.m3u8 ou .mp4) do corpo do
// embed — só vale se o player a expuser no HTML/JS.
function extractDirectVideoUrl(html) {
  const s = String(html || '');
  const m = /(https?:\/\/[^\s"'<>\\]+\.(?:m3u8|mp4)(?:\?[^\s"'<>\\]*)?)/i.exec(s);
  return m ? m[1] : null;
}

const probeRouter = express.Router();

probeRouter.get('/_probe-hypeflixvip', async (req, res) => {
  const started = Date.now();
  const out = {
    site: 'hypeflixvip.com',
    homepage: null,
    title: null,
    api: null,
    embed: null,
    video: null,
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
  // data-post/embed_url; nunca vai para a resposta. Os cookies
  // (nome=valor) voltam sempre, p/ o passo da API reutilizá-los.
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

  // Prova o vídeo final: .m3u8 precisa dar 200 e começar com #EXTM3U;
  // .mp4 é provado com 1 byte-range (206), sem baixar o arquivo.
  async function measureVideo(url) {
    const t0 = Date.now();
    const isM3u8 = /\.m3u8/i.test(url);
    const hp = hostAndPath(url);
    const base = {
      url: hp.host + (hp.path || ''),
      kind: isM3u8 ? 'm3u8' : 'mp4',
      status: null,
      ms: 0,
      bytes: 0,
    };
    if (remainingMs() <= 0) {
      base.timeout = true;
      base.skipped = true;
      return base;
    }
    let r;
    try {
      r = await fetchTimeout(
        url,
        { headers: isM3u8 ? { 'User-Agent': UA } : { 'User-Agent': UA, Range: 'bytes=0-1023' } },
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
    try {
      if (isM3u8) {
        const body = await r.text();
        base.bytes = body.length;
        base.hasExtm3u = body.trimStart().startsWith('#EXTM3U');
      } else {
        const buf = await r.arrayBuffer();
        base.bytes = buf.byteLength;
        base.is206 = r.status === 206;
      }
    } catch (err) {
      base.error = 'ler corpo falhou: ' + (err && err.message ? err.message : err);
    }
    return base;
  }

  // Encerramento parcial: preenche os passos que faltam como skipped
  // e responde (a probe diz o que conseguiu medir, sem estourar o
  // teto do proxy).
  const finish = (step, reason) => {
    if (step === 'title') {
      out.title = { skipped: true, reason };
      out.api = { skipped: true, reason: 'sem página do título' };
      out.embed = { skipped: true, reason: 'sem embed_url' };
      out.video = { skipped: true, reason: 'sem embed' };
    } else if (step === 'api') {
      out.api = { skipped: true, reason };
      out.embed = { skipped: true, reason: 'sem embed_url' };
      out.video = { skipped: true, reason: 'sem embed' };
    } else if (step === 'embed') {
      out.embed = { skipped: true, reason };
      out.video = { skipped: true, reason: 'sem embed' };
    } else if (step === 'video') {
      out.video = { skipped: true, reason };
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
      // HTML real para extrair o data-post).
      return finish('title', 'homepage HTTP ' + home.status + (home.challenge ? ' (challenge)' : ''));
    }

    // 2. Página do título (Cidade de Deus) — extrai o data-post.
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
      return finish('api', 'página do título: ' + (ti.timeout ? 'timeout' : 'erro'));
    }
    if (ti.status !== 200) {
      return finish('api', 'página do título HTTP ' + ti.status + (ti.challenge ? ' (challenge)' : ''));
    }
    const dataPost = extractDataPost(ti.body || '');
    out.title.dataPost = dataPost || null;
    if (!dataPost) {
      return finish('api', 'página do título sem data-post');
    }

    // 3. API do DooPlayer — devolve JSON com embed_url.
    // Rodada 2: na 1ª rodada do BeamUp o GET devolveu 200 com corpo
    // VAZIO (0 bytes, sem embed_url). Tentativas, em ordem, cada uma
    // com o stepTimeout() que respeita o que resta do teto global:
    // (1) GET com headers de navegador + cookies da homepage/título;
    // (2) se continuar sem embed_url, POST no mesmo endpoint, mesmos
    // headers + cookies, corpo VAZIO — o JS do site é ilegível da VM
    // (403 em tudo), então não há como saber o corpo que o endpoint
    // espera; nenhum campo foi inventado. Se a 1ª tentativa devolver
    // embed_url, a 2ª nem roda.
    const apiUrl = BASE + '/wp-json/dooplayer/v2/' + dataPost + '/movie/1';
    const apiHeaders = {
      'User-Agent': UA,
      Referer: titleUrl,
      'X-Requested-With': 'XMLHttpRequest',
      Accept: 'application/json',
    };
    const apiCookie = cookieHeaderValue([...(home.cookies || []), ...(ti.cookies || [])]);
    if (apiCookie) apiHeaders.Cookie = apiCookie;
    const attempts = [];
    let embedUrl = null;
    let apiJsonInvalid = false;
    for (const method of ['GET', 'POST']) {
      if (remainingMs() <= 0) break;
      const a = await measure(apiUrl, apiHeaders, true, { method });
      attempts.push({ method, status: a.status, ms: a.ms, bytes: a.bytes, challenge: !!a.challenge, timeout: !!a.timeout, error: a.error || null });
      if (a.skipped) break;
      if (a.timeout || a.error || a.status !== 200) {
        // GET falhou de rede/timeout/HTTP: ainda tenta o POST, dentro
        // do teto; se o POST também falhar, o passo fecha como erro.
        if (method === 'POST') break;
        continue;
      }
      apiJsonInvalid = false;
      try {
        const data = JSON.parse(a.body || '');
        if (data && typeof data.embed_url === 'string' && data.embed_url) embedUrl = data.embed_url;
      } catch (e) {
        apiJsonInvalid = true;
      }
      if (embedUrl) break;
      // Corpo vazio / JSON sem embed_url: tenta o POST.
    }
    const last = attempts[attempts.length - 1] || { method: 'GET', status: null, ms: 0, bytes: 0, challenge: false, timeout: false, error: null };
    out.api = {
      url: apiUrl,
      status: last.status,
      ms: last.ms,
      bytes: last.bytes,
      challenge: last.challenge,
      apiMethod: embedUrl ? last.method : (attempts.length ? attempts[attempts.length - 1].method : 'GET'),
      apiBytes: last.bytes,
    };
    if (last.timeout) out.api.timeout = true;
    if (last.error) out.api.error = last.error;
    if (attempts.length > 1) {
      out.api.getStatus = attempts[0].status;
      out.api.getBytes = attempts[0].bytes;
      out.api.postBody = 'vazio';
    }
    if (apiJsonInvalid && !embedUrl) out.api.error = 'JSON inválido na resposta da API DooPlayer';
    if (!embedUrl) {
      const noBudget = attempts.length === 0;
      // 403/HTTP é resultado medido, não falha (como na rodada 1);
      // só timeout/erro de rede preenche failedAt.
      const lastNetFailed = attempts.length > 0 && last.status === null;
      if (noBudget) {
        fail('api');
        return finish('embed', 'API DooPlayer: sem teto p/ tentar');
      }
      if (lastNetFailed) {
        fail('api');
        return finish('embed', 'API DooPlayer: timeout/erro (GET ' + (attempts[0].status === null ? 'timeout/erro' : attempts[0].status + '/' + attempts[0].bytes + 'B') + (attempts.length > 1 ? '; POST timeout/erro' : '') + ')');
      }
      if (last.status !== 200) {
        return finish('embed', 'API DooPlayer HTTP ' + last.status + ' (GET ' + attempts[0].status + '/' + attempts[0].bytes + 'B' + (attempts.length > 1 ? '; POST ' + last.status + '/' + last.bytes + 'B' : '') + ')');
      }
      return finish('embed', 'API DooPlayer sem embed_url (GET ' + attempts[0].status + '/' + attempts[0].bytes + 'B' + (attempts.length > 1 ? '; POST ' + last.status + '/' + last.bytes + 'B, corpo vazio' : '') + ')');
    }
    {
      const hp = hostAndPath(embedUrl);
      out.api.embedHost = hp.host;
      out.api.embedPath = hp.path;
    }

    // 4. Um salto no embed (myembed.biz): anota challenge, página
    // estacionada e se o corpo já traz .m3u8.
    const em = await measure(embedUrl, { 'User-Agent': UA, Referer: titleUrl }, true);
    const hp = hostAndPath(embedUrl);
    out.embed = {
      url: hp.host + (hp.path || ''),
      status: em.status,
      ms: em.ms,
      bytes: em.bytes,
      challenge: em.challenge,
      isParked: looksParked(em.body || ''),
      hasM3u8: /\.m3u8/i.test(em.body || ''),
    };
    if (em.timeout) out.embed.timeout = true;
    if (em.error) out.embed.error = em.error;
    if (em.timeout || em.error) {
      fail('embed');
      return finish('video', 'embed: ' + (em.timeout ? 'timeout' : 'erro'));
    }

    // 5. Se o embed trouxer URL direta de vídeo, +1 fetch p/ provar
    // o vídeo final (dentro do teto global). Se não trouxer, a
    // cadeia termina no embed — o vídeo final fica sem prova.
    const videoUrl = extractDirectVideoUrl(em.body || '');
    if (!videoUrl) {
      out.video = { skipped: true, reason: 'embed sem URL direta .m3u8/.mp4' };
      out.totalMs = Date.now() - started;
      return res.json(out);
    }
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
