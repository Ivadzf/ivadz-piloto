// lib/probe.js — probe TEMPORÁRIA de diagnóstico do RedeCanais .in
// (2026-12-08, aprovada pelo Davi; REMOVER depois que rodar do BeamUp).
//
// GET /_probe-redecanaisin — testa, a partir do servidor (BeamUp), se
// o www18.redecanais.in passa no Cloudflare, onde da VM dá managed
// challenge 403 em tudo (ver REDECANAIS-VARIANTES-NETMOVIES-ANALISE.md
// §1). A pergunta que a probe responde: o bloqueio cai do IP do
// BeamUp (como caiu p/ o HypeFlix VIP) ou segue 403 (como o Vizer)?
//
// Contexto: outro site com o mesmo nome do RedeCanais principal, NÃO
// é espelho dele (o principal, www.redecanais.is, nem existe mais —
// 301 p/ outro domínio). Kit provável WordPress/DooPlay — via Wayback,
// snapshot do www9 de 2025-09 (tema dooplay-activated, busca ?s=).
// O kit ATUAL do www18 não foi confirmado ao vivo (nada visível atrás
// do muro) e o embed — que decidiria o port — é desconhecido.
//
// A cadeia esperada, se o kit DooPlay se confirmar: busca ?s= -> ficha
// do CdD -> doo_player_ajax -> embed_url (embed de terceiro) -> URL
// final de mídia. Se o embed for myembed/superflixapi/warezcdn, vira
// duplicata de backend do NÃO PODE; se for algo aberto, pode virar
// provider novo.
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

const BASE = 'https://www18.redecanais.in';
const SEARCH_URL = BASE + '/?s=cidade+de+deus'; // Cidade de Deus, TMDB 598
const AJAX_URL = BASE + '/wp-admin/admin-ajax.php';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const STEP_TIMEOUT_MS = 4000;
const TOTAL_BUDGET_MS = 9500; // teto global: pior caso fica abaixo de ~10 s

// Hosts de embed já barrados (NÃO PODE): se o ajax devolver um deles,
// a probe registra o host e para — não há cadeia nova a medir.
const BLOCKED_EMBED_HOSTS = ['myembed.biz', 'superflixapi.boats', 'superflixapi.my', 'warezcdn.com', 'warezcdn.link'];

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

// Extrai o link da ficha do CdD da página de busca do WordPress
// (/?s=cidade+de+deus). Prefere uma âncora p/ a ficha do CdD
// (/filmes/cidade-de-deus/); senão, a primeira âncora p/ /filmes/ ou
// /series/. Devolve a URL absoluta ou null.
function extractTitleLink(html) {
  const s = String(html || '');
  const anchors = [...s.matchAll(/<a[^>]+href=["']([^"']+)["']/gi)].map((m) => m[1]);
  const isTitle = (href) => /\/(filmes?|series?|episodios?|anime)\//i.test(href);
  const cdd = anchors.find((h) => /cidade-de-deus/i.test(h) && isTitle(h));
  if (cdd) {
    try { return new URL(cdd, BASE).toString(); } catch (e) { return null; }
  }
  const first = anchors.find(isTitle);
  if (first) {
    try { return new URL(first, BASE).toString(); } catch (e) { return null; }
  }
  return null;
}

// Extrai o data-post (id do título no WordPress) do HTML da ficha.
function extractDataPost(html) {
  const s = String(html || '');
  const m = /data-post=["'](\d+)["']/.exec(s);
  return m ? m[1] : null;
}

// Extrai as opções do player DooPlay da ficha
// (<li class="dooplay_player_option" data-type data-post data-nume>).
// Pula o trailer (data-nume='trailer'). Devolve a 1ª opção usável
// ({ post, nume, type }) ou null, + o nº total de opções achadas.
function extractPlayerOptions(html) {
  const s = String(html || '');
  const re = /dooplay_player_option[^>]*data-type=['"]([^'"]+)['"][^>]*data-post=['"](\d+)['"][^>]*data-nume=['"]([^'"]+)['"]/gi;
  const re2 = /dooplay_player_option[^>]*data-post=['"](\d+)['"][^>]*data-nume=['"]([^'"]+)['"][^>]*data-type=['"]([^'"]+)['"]/gi;
  const found = [];
  let m;
  while ((m = re.exec(s)) !== null) found.push({ type: m[1], post: m[2], nume: m[3] });
  while ((m = re2.exec(s)) !== null) found.push({ post: m[1], nume: m[2], type: m[3] });
  const usable = found.filter((o) => o.nume && o.nume !== 'trailer');
  return { count: found.length, first: usable[0] || null };
}

// Nonce do ajax, SE houver um na página (o FilmeFlix e o DoramaOnline
// não mandam nonce e funcionam — só é enviado se aparecer junto de
// doo_player_ajax/dooplay no HTML; nunca inventado).
function extractNonce(html) {
  const s = String(html || '');
  const m = /(?:doo_player_ajax|dooplay)[\s\S]{0,500}?nonce["']?\s*[:=]\s*["']([A-Za-z0-9_-]{6,})["']/i.exec(s);
  return m ? m[1] : null;
}

// O embed_url do DooPlay às vezes vem com um `h` a mais (hhttps://),
// mesmo defeito do DoramaOnline — cortar um.
function fixEmbedUrl(url) {
  return String(url || '').replace(/^hhttps:\/\//i, 'https://');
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

probeRouter.get('/_probe-redecanaisin', async (req, res) => {
  const started = Date.now();
  const out = {
    site: 'www18.redecanais.in',
    homepage: null,
    search: null,
    title: null,
    player: null,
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
  // volta quando o chamador pedir (needBody), para extrair o link da
  // ficha / data-post / embed_url; nunca vai para a resposta. Os
  // cookies (nome=valor) voltam sempre, p/ os passos seguintes
  // reutilizá-los. `finalUrl` é a URL após redirects (só host/path
  // vão p/ a resposta). Uma tentativa a mais se a leitura do corpo
  // falhar (o egress da VM às vezes corta o stream do challenge —
  // medido 2026-12-08: 1 de 3 leituras "terminated" — sem estourar o
  // teto: o retry usa o stepTimeout() do que resta).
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
      // Retry único: o status já veio (é resultado medido), só o
      // corpo se perdeu no caminho.
      try {
        const r2 = await fetchTimeout(url, { headers, ...(init || {}) }, stepTimeout());
        body = await r2.text();
      } catch (err2) {
        return {
          status: r.status,
          ms: Date.now() - t0,
          bytes: 0,
          challenge: false,
          error: 'ler corpo falhou: ' + (err2 && err2.message ? err2.message : err2),
          cookies,
          finalUrl: r.url || url,
        };
      }
    }
    const m = {
      status: r.status,
      ms: Date.now() - t0,
      bytes: body.length,
      challenge: looksLikeChallenge(body),
      contentType: r.headers.get('content-type') || null,
      cookies,
      finalUrl: r.url || url,
    };
    if (needBody) m.body = body;
    return m;
  }

  // Encerramento parcial: preenche os passos que faltam como skipped
  // e responde (a probe diz o que conseguiu medir, sem estourar o
  // teto do proxy).
  const finish = (step, reason) => {
    if (step === 'search') {
      out.search = { skipped: true, reason };
      out.title = { skipped: true, reason: 'sem busca' };
      out.player = { skipped: true, reason: 'sem ficha' };
      out.video = { skipped: true, reason: 'sem embed' };
    } else if (step === 'title') {
      out.title = { skipped: true, reason };
      out.player = { skipped: true, reason: 'sem ficha' };
      out.video = { skipped: true, reason: 'sem embed' };
    } else if (step === 'player') {
      out.player = { skipped: true, reason };
      out.video = { skipped: true, reason: 'sem embed' };
    } else if (step === 'video') {
      out.video = { skipped: true, reason };
    }
    out.totalMs = Date.now() - started;
    return res.json(out);
  };

  try {
    // 1. Homepage — da VM dá 403 challenge (5.051–5.610 bytes) em
    // tudo; do BeamUp é o passo que diz se o bloqueio caiu. Registra
    // também se o HTML (quando 200) tem marcadores DooPlay.
    const home = await measure(BASE + '/', { 'User-Agent': UA }, true);
    out.homepage = {
      url: BASE + '/',
      status: home.status,
      ms: home.ms,
      bytes: home.bytes,
      challenge: home.challenge,
      hasDooplay: /dooplay|wp-content/i.test(home.body || ''),
    };
    if (home.timeout) out.homepage.timeout = true;
    if (home.error) out.homepage.error = home.error;
    if (home.timeout || home.error) {
      fail('homepage');
      return finish('search', 'homepage sem corpo (' + (home.timeout ? 'timeout' : 'erro') + ')');
    }
    if (home.status !== 200) {
      // 403 é resultado medido, não falha: registra e para (não há
      // HTML real para buscar a ficha).
      return finish('search', 'homepage HTTP ' + home.status + (home.challenge ? ' (challenge)' : ''));
    }

    // 2. Busca — GET /?s=cidade+de+deus com os cookies da homepage;
    // extrai o link da ficha do CdD (primeira âncora p/ a ficha).
    const searchHeaders = { 'User-Agent': UA, Referer: BASE + '/' };
    const searchCookie = cookieHeaderValue(home.cookies || []);
    if (searchCookie) searchHeaders.Cookie = searchCookie;
    const se = await measure(SEARCH_URL, searchHeaders, true);
    const titleUrl = se.status === 200 ? extractTitleLink(se.body || '') : null;
    {
      const hp = titleUrl ? hostAndPath(titleUrl) : { host: null, path: null };
      out.search = {
        url: SEARCH_URL,
        status: se.status,
        ms: se.ms,
        bytes: se.bytes,
        challenge: se.challenge,
        found: !!titleUrl,
        titleHost: hp.host,
        titlePath: hp.path,
      };
    }
    if (se.timeout) out.search.timeout = true;
    if (se.error) out.search.error = se.error;
    if (se.timeout || se.error) {
      fail('search');
      return finish('title', 'busca: ' + (se.timeout ? 'timeout' : 'erro'));
    }
    if (se.status !== 200) {
      return finish('title', 'busca HTTP ' + se.status + (se.challenge ? ' (challenge)' : ''));
    }
    if (!titleUrl) {
      return finish('title', 'busca sem link p/ a ficha do CdD');
    }

    // 3. Ficha do CdD — extrai o data-post e a 1ª opção do player
    // DooPlay (data-nume/data-type), + nonce se houver. Referer da
    // busca + cookies da homepage/busca.
    const titleHeaders = { 'User-Agent': UA, Referer: SEARCH_URL };
    const titleCookie = cookieHeaderValue([...(home.cookies || []), ...(se.cookies || [])]);
    if (titleCookie) titleHeaders.Cookie = titleCookie;
    const ti = await measure(titleUrl, titleHeaders, true);
    const dataPost = ti.status === 200 ? extractDataPost(ti.body || '') : null;
    const options = ti.status === 200 ? extractPlayerOptions(ti.body || '') : { count: 0, first: null };
    const nonce = ti.status === 200 ? extractNonce(ti.body || '') : null;
    out.title = {
      url: titleUrl,
      status: ti.status,
      ms: ti.ms,
      bytes: ti.bytes,
      challenge: ti.challenge,
      dataPost: dataPost || null,
      playerOptions: options.count,
      nonceFound: !!nonce,
    };
    if (ti.timeout) out.title.timeout = true;
    if (ti.error) out.title.error = ti.error;
    if (ti.timeout || ti.error) {
      fail('title');
      return finish('player', 'ficha: ' + (ti.timeout ? 'timeout' : 'erro'));
    }
    if (ti.status !== 200) {
      return finish('player', 'ficha HTTP ' + ti.status + (ti.challenge ? ' (challenge)' : ''));
    }
    if (!options.first) {
      return finish('player', 'ficha sem opção do player DooPlay');
    }

    // 4. Player — POST admin-ajax.php (doo_player_ajax) com a opção
    // da ficha (+ nonce, se houver). Devolve JSON com embed_url.
    const opt = options.first;
    const ajaxHeaders = {
      'User-Agent': UA,
      Referer: titleUrl,
      'X-Requested-With': 'XMLHttpRequest',
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    };
    if (titleCookie) ajaxHeaders.Cookie = titleCookie;
    const ajaxBody = new URLSearchParams({
      action: 'doo_player_ajax',
      post: String(opt.post),
      nume: String(opt.nume),
      type: String(opt.type || 'movie'),
      ...(nonce ? { nonce } : {}),
    }).toString();
    const aj = await measure(AJAX_URL, ajaxHeaders, true, { method: 'POST', body: ajaxBody });
    let embedUrl = null;
    let ajaxJsonInvalid = false;
    if (aj.status === 200 && !aj.timeout && !aj.error) {
      try {
        const data = JSON.parse(aj.body || '');
        if (data && typeof data.embed_url === 'string' && data.embed_url) embedUrl = fixEmbedUrl(data.embed_url);
      } catch (e) {
        ajaxJsonInvalid = true;
      }
    }
    {
      const hp = embedUrl ? hostAndPath(embedUrl) : { host: null, path: null };
      out.player = {
        status: aj.status,
        ms: aj.ms,
        bytes: aj.bytes,
        challenge: aj.challenge,
        hasEmbedUrl: !!embedUrl,
        embedHost: hp.host,
        embedPath: hp.path,
      };
    }
    if (aj.timeout) out.player.timeout = true;
    if (aj.error) out.player.error = aj.error;
    if (aj.timeout || aj.error) {
      fail('player');
      return finish('video', 'ajax: ' + (aj.timeout ? 'timeout' : 'erro'));
    }
    if (aj.status !== 200) {
      return finish('video', 'ajax HTTP ' + aj.status + (aj.challenge ? ' (challenge)' : ''));
    }
    if (ajaxJsonInvalid) {
      return finish('video', 'ajax: JSON inválido');
    }
    if (!embedUrl) {
      return finish('video', 'ajax sem embed_url');
    }
    // Embed de terceiro já barrado: registra o host e para.
    const embedHost = hostAndPath(embedUrl).host || '';
    if (BLOCKED_EMBED_HOSTS.some((h) => embedHost === h || embedHost.endsWith('.' + h))) {
      out.video = { skipped: true, reason: 'embed barrado (host ' + embedHost + ' já no NÃO PODE)' };
      out.totalMs = Date.now() - started;
      return res.json(out);
    }

    // 5. Vídeo — GET do embed (1 hop), Referer da ficha + cookies.
    // Se o embed for URL direta .m3u8/.mp4, mede a mídia: HLS ->
    // master #EXTM3U + segmento 0; MP4 -> GET com Range 0-1023
    // (206 video/mp4). Se for página HTML, registra só as flags
    // (hasM3u8/hasMp4 no corpo, challenge, parked) e para.
    const videoHeaders = { 'User-Agent': UA, Referer: titleUrl };
    if (titleCookie) videoHeaders.Cookie = titleCookie;
    const embedPath = (hostAndPath(embedUrl).path || '').toLowerCase();
    const isDirectMedia = embedPath.endsWith('.m3u8') || embedPath.endsWith('.mp4');
    // MP4 direto: GET com Range 0-1023 (206 + ftyp no 1º bloco).
    if (isDirectMedia && embedPath.endsWith('.mp4')) videoHeaders.Range = 'bytes=0-1023';
    const vi = await measure(embedUrl, videoHeaders, true);
    const finalHp = hostAndPath(vi.finalUrl || embedUrl);
    out.video = {
      url: finalHp.host + (finalHp.path || ''),
      status: vi.status,
      ms: vi.ms,
      bytes: vi.bytes,
      challenge: vi.challenge,
      isParked: looksParked(vi.body || ''),
      hasExtM3u: (vi.body || '').trimStart().startsWith('#EXTM3U'),
      hasMp4: false,
      kind: isDirectMedia ? (embedPath.endsWith('.m3u8') ? 'hls' : 'mp4') : 'page',
      segment: null,
    };
    if (vi.timeout) out.video.timeout = true;
    if (vi.error) out.video.error = vi.error;
    if (vi.timeout || vi.error) {
      fail('video');
      out.totalMs = Date.now() - started;
      return res.json(out);
    }
    // MP4 direto: o Range 0-1023 tem que voltar 206 video/mp4 com
    // ftyp no 1º bloco (o corpo lido aqui é só p/ medir — nunca vai
    // p/ a resposta).
    if (out.video.kind === 'mp4' && vi.status === 206) {
      out.video.hasMp4 = /video\/mp4/i.test(vi.contentType || '') && /ftyp/.test(vi.body || '');
    }
    // HLS direto: master #EXTM3U -> segmento 0 (1ª linha .ts/.m4s).
    if (out.video.kind === 'hls' && out.video.hasExtM3u) {
      const lines = (vi.body || '').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
      const firstSeg = lines.find((l) => /\.(ts|m4s)(\?|$)/i.test(l));
      if (firstSeg) {
        let segUrl = null;
        try { segUrl = new URL(firstSeg, vi.finalUrl || embedUrl).toString(); } catch (e) { segUrl = null; }
        if (segUrl) {
          const sg = await measure(segUrl, { 'User-Agent': UA, Referer: vi.finalUrl || embedUrl }, false);
          out.video.segment = { status: sg.status, ms: sg.ms, bytes: sg.bytes };
          if (sg.timeout) out.video.segment.timeout = true;
          if (sg.error) out.video.segment.error = sg.error;
        }
      }
    }
    // Página HTML (não é mídia direta): só as flags no corpo.
    if (out.video.kind === 'page') {
      out.video.hasM3u8InBody = /\.m3u8/i.test(vi.body || '');
      out.video.hasMp4InBody = /\.mp4/i.test(vi.body || '');
    }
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
