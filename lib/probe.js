// lib/probe.js — probe TEMPORÁRIA de diagnóstico do RedeCanais
// (2026-12-08, aprovada pelo Davi; REMOVER depois que rodar do BeamUp).
//
// GET /_probe-redecanais — testa, a partir do servidor (BeamUp), se o
// novo domínio do RedeCanais (https://www.redecanais.is/) passa no
// Cloudflare, onde os espelhos antigos não passavam.
//
// Contexto: o RedeCanais já foi dado como NÃO PORTÁVEL (ver
// GUIREPO-REDECANAIS-ANALISE.md): os espelhos antigos
// (www10.redecanaistv.in e redecanais.ga) devolvem challenge do
// Cloudflare (403) e a probe no BeamUp em 2026-12-06 provou que o IP
// do servidor não passa; os dois .by da rota Vulgata deram timeout.
// O site MUDOU DE DOMÍNIO (agora www.redecanais.is) e a hipótese é
// que, com a mudança, o bloqueio de IP tenha caído. A probe é o teste
// disso. O RedeCanais é TV ao vivo (canais), não filmes/séries —
// a probe é SÓ diagnóstico de alcançabilidade; não é para portar nada.
//
// ADAPTAÇÃO (achado do teste local, 2026-12-08): o domínio novo NÃO é
// o mesmo site WordPress/DooPlayer dos espelhos antigos. A homepage
// responde 200 da VM (sem challenge), mas é um catálogo VOD (filmes/
// séries/animes, links `..._hash.html`, sem `wp-content`, sem
// `dtAjax`/`player_api` e sem nenhum link `/ao-vivo/`); a lista de
// canais vive em `/canais-de-tv/` (mesmo caminho do espelho .ga) e,
// da VM, essa página cai no challenge ("Attention Required!"). O
// player do site novo usa iframe `live.php`/`player3` (há um script
// na homepage que procura `iframe[src*="live.php"]` / `player3`) —
// o mesmo estilo do player da rota Vulgata, não o DooPlayer. Por
// isso a probe mede a cadeia REAL do domínio novo:
//   homepage -> /canais-de-tv/ (lista) -> 1 página de canal ->
//   1 salto no player (iframe live.php/server.php/player3, ou a API
//   DooPlayer caso a página traga dtAjax.player_api — ramo mantido
//   por precaução, mas improvável neste domínio).
// Em paralelo com a homepage rodam os controles dos domínios antigos
// (www10.redecanaistv.in e redecanais.ga), para saber se mudou o
// domínio ou o bloqueio.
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
// devolve só status/bytes/flags (e host+caminho do player, sem query),
// nunca corpo de vídeo nem URL assinada.

const express = require('express');

const NEW_BASE = 'https://www.redecanais.is';
const LIST_PATH = '/canais-de-tv/';
const OLD_WWW10 = 'https://www10.redecanaistv.in';
const OLD_GA = 'https://redecanais.ga';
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

// Só host+caminho (sem query) — a URL do player pode carregar token;
// o que interessa é PARA ONDE ela aponta.
function hostAndPath(url) {
  try {
    const u = new URL(url);
    return { host: u.hostname, path: u.pathname };
  } catch (e) {
    return { host: null, path: null };
  }
}

// Resolve um src de iframe (absoluto, //host/... ou /caminho) contra
// a base do site novo.
function resolveSrc(src, base) {
  if (!src) return null;
  if (/^https?:\/\//i.test(src)) return src;
  if (src.startsWith('//')) return 'https:' + src;
  if (src.startsWith('/')) return base + src;
  return base + '/' + src;
}

// Extrai os links de canal da página /canais-de-tv/: primeiro os
// /ao-vivo/... (formato do espelho www10, caso a lista use), senão
// os links internos de conteúdo (..._hash.html), excluindo navegação
// (/browse-*, a própria lista, âncoras) e links externos.
function extractChannelLinks(html) {
  const s = String(html || '');
  const out = [];
  const seen = new Set();
  const push = (path) => {
    if (!path || seen.has(path)) return;
    seen.add(path);
    out.push(path);
  };
  let m;
  const aoVivo = /href=["'](\/ao-vivo\/[^"'?#\s]+)["']/gi;
  while ((m = aoVivo.exec(s)) !== null) push(m[1]);
  if (out.length) return out.slice(0, 2);
  const href = /href=["'](\/[^"'#\s]+)["']/gi;
  while ((m = href.exec(s)) !== null) {
    const p = m[1];
    if (p === '/' || p === LIST_PATH || p.startsWith('/browse-')) continue;
    if (!/\.html?$/i.test(p)) continue;
    push(p);
    if (out.length >= 2) break;
  }
  return out;
}

// Extrai a primeira opção <li data-post data-type data-nume> da página
// do canal (os servidores do canal, no formato DooPlayer).
function extractFirstOption(html) {
  const s = String(html || '');
  const re = /<li[^>]*\bdata-post=["']([^"']+)["'][^>]*\bdata-type=["']([^"']+)["'][^>]*\bdata-nume=["']([^"']+)["']/i;
  const m = re.exec(s);
  if (m) return { post: m[1], type: m[2], nume: m[3] };
  const re2 = /<li[^>]*\bdata-nume=["']([^"']+)["'][^>]*\bdata-type=["']([^"']+)["'][^>]*\bdata-post=["']([^"']+)["']/i;
  const m2 = re2.exec(s);
  if (m2) return { post: m2[3], type: m2[2], nume: m2[1] };
  return null;
}

// Extrai o src do iframe do player (live.php / server.php / player3)
// da página do canal.
function extractPlayerIframe(html) {
  const s = String(html || '');
  const re = /<iframe[^>]*\bsrc=["']([^"']*(?:live\.php|server\.php|player3)[^"']*)["']/i;
  const m = re.exec(s);
  return m ? m[1] : null;
}

const probeRouter = express.Router();

probeRouter.get('/_probe-redecanais', async (req, res) => {
  const started = Date.now();
  const out = {
    site: 'redecanais.is',
    homepage: null,
    controls: null,
    list: null,
    channel: null,
    api: null,
    embed: null,
    failedAt: null,
  };
  // Tempo que resta do teto global; o passo usa o menor entre 4 s e
  // o que resta (mínimo 500 ms para não abortar um passo já começado).
  const remainingMs = () => Math.max(0, TOTAL_BUDGET_MS - (Date.now() - started));
  const stepTimeout = () => Math.max(500, Math.min(STEP_TIMEOUT_MS, remainingMs()));
  const fail = (step) => {
    if (!out.failedAt) out.failedAt = step;
  };

  // Mede um GET e devolve { status, ms, bytes, challenge, timeout,
  // error, body? } — o corpo só volta quando o chamador pedir
  // (needBody), para extrair links/opções; nunca vai para a resposta.
  async function measure(url, headers, needBody) {
    const t0 = Date.now();
    if (remainingMs() <= 0) return { status: null, ms: 0, bytes: 0, challenge: false, timeout: true, skipped: true };
    let r;
    try {
      r = await fetchTimeout(url, { headers }, stepTimeout());
    } catch (err) {
      const aborted = err && err.name === 'AbortError';
      return {
        status: null,
        ms: Date.now() - t0,
        bytes: 0,
        challenge: false,
        timeout: !!aborted,
        error: aborted ? 'timeout de ' + STEP_TIMEOUT_MS + 'ms' : 'fetch falhou: ' + (err && err.message ? err.message : err),
      };
    }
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
      };
    }
    const m = {
      status: r.status,
      ms: Date.now() - t0,
      bytes: body.length,
      challenge: looksLikeChallenge(body),
    };
    if (needBody) m.body = body;
    return m;
  }

  // Encerramento parcial: preenche os passos que faltam como skipped
  // e responde (a probe diz o que conseguiu medir, sem estourar o
  // teto do proxy).
  const finish = (step, reason) => {
    if (step === 'list') {
      out.list = { skipped: true, reason };
      out.channel = { skipped: true, reason: 'sem lista de canais' };
      out.api = { skipped: true, reason: 'sem página de canal' };
      out.embed = { skipped: true, reason: 'sem player' };
    } else if (step === 'channel') {
      out.channel = { skipped: true, reason };
      out.api = { skipped: true, reason: 'sem página de canal' };
      out.embed = { skipped: true, reason: 'sem player' };
    } else if (step === 'api') {
      out.api = { skipped: true, reason };
      out.embed = { skipped: true, reason: 'sem player' };
    } else if (step === 'embed') {
      out.embed = { skipped: true, reason };
    }
    out.totalMs = Date.now() - started;
    return res.json(out);
  };

  try {
    // 1. Homepage do novo domínio + controles dos antigos, em paralelo
    // (são independentes; o tempo da fase é o máximo, não a soma).
    const [home, www10, ga] = await Promise.all([
      measure(NEW_BASE + '/', { 'User-Agent': UA }, true),
      measure(OLD_WWW10 + '/', { 'User-Agent': UA }),
      measure(OLD_GA + '/', { 'User-Agent': UA }),
    ]);
    out.homepage = {
      url: NEW_BASE + '/',
      status: home.status,
      ms: home.ms,
      bytes: home.bytes,
      challenge: home.challenge,
      hasCanaisLink: /href=["']\/canais-de-tv\/["']/.test(home.body || ''),
    };
    if (home.timeout) out.homepage.timeout = true;
    if (home.error) out.homepage.error = home.error;
    out.controls = {
      www10: { url: OLD_WWW10 + '/', status: www10.status, ms: www10.ms, bytes: www10.bytes, challenge: www10.challenge },
      ga: { url: OLD_GA + '/', status: ga.status, ms: ga.ms, bytes: ga.bytes, challenge: ga.challenge },
    };
    if (www10.timeout) out.controls.www10.timeout = true;
    if (www10.error) out.controls.www10.error = www10.error;
    if (ga.timeout) out.controls.ga.timeout = true;
    if (ga.error) out.controls.ga.error = ga.error;

    if (home.timeout || home.error) {
      // Sem homepage não há como seguir: a cadeia para aqui, mas os
      // controles já foram medidos (é o que a probe consegue dizer).
      fail('homepage');
      return finish('list', 'homepage sem corpo (' + (home.timeout ? 'timeout' : 'erro') + ')');
    }
    if (home.status !== 200) {
      // 403/challenge é resultado medido, não falha: registra e para
      // (não há HTML real para extrair links).
      return finish('list', 'homepage HTTP ' + home.status + (home.challenge ? ' (challenge)' : ''));
    }

    // 2. Lista de canais (/canais-de-tv/) — da VM cai no challenge;
    // do BeamUp é o passo que diz se o bloqueio caiu de verdade.
    const listUrl = NEW_BASE + LIST_PATH;
    const li = await measure(listUrl, { 'User-Agent': UA, Referer: NEW_BASE + '/' }, true);
    out.list = {
      url: listUrl,
      status: li.status,
      ms: li.ms,
      bytes: li.bytes,
      challenge: li.challenge,
    };
    if (li.timeout) out.list.timeout = true;
    if (li.error) out.list.error = li.error;
    if (li.timeout || li.error) {
      fail('list');
      return finish('channel', 'lista de canais: ' + (li.timeout ? 'timeout' : 'erro'));
    }
    if (li.status !== 200) {
      return finish('channel', 'lista de canais HTTP ' + li.status + (li.challenge ? ' (challenge)' : ''));
    }
    const links = extractChannelLinks(li.body || '');
    out.list.links = links.length;
    out.list.sample = links.length ? links[0] : null;
    if (!links.length) {
      return finish('channel', '0 links de canal na lista');
    }

    // 3. Página de canal (1º link da lista).
    const channelUrl = NEW_BASE + links[0];
    const ch = await measure(channelUrl, { 'User-Agent': UA, Referer: listUrl }, true);
    out.channel = {
      url: channelUrl,
      status: ch.status,
      ms: ch.ms,
      bytes: ch.bytes,
      challenge: ch.challenge,
    };
    if (ch.timeout) out.channel.timeout = true;
    if (ch.error) out.channel.error = ch.error;
    if (ch.timeout || ch.error || ch.status !== 200) {
      if (ch.timeout || ch.error) fail('channel');
      return finish('api', ch.timeout ? 'página do canal: timeout' : ch.error ? 'página do canal: erro' : 'página do canal HTTP ' + ch.status);
    }
    const playerApiMatch = /player_api"\s*:\s*"([^"]+)"/.exec(ch.body || '');
    const playerApi = playerApiMatch ? playerApiMatch[1] : null;
    const option = extractFirstOption(ch.body || '');
    const iframeSrc = extractPlayerIframe(ch.body || '');
    out.channel.hasPlayerApi = !!playerApi;
    out.channel.playerApi = playerApi || null;
    out.channel.option = option || null;
    out.channel.playerKind = playerApi ? 'dooplayer' : iframeSrc ? 'livephp' : 'none';
    if (iframeSrc) {
      const hp = hostAndPath(resolveSrc(iframeSrc, NEW_BASE));
      out.channel.playerHost = hp.host;
      out.channel.playerPath = hp.path;
    }
    out.channel.hasM3u8 = /\.m3u8/i.test(ch.body || '');
    out.channel.hasSrcVar = /var\s+SRC\s*=/.test(ch.body || '');

    // 4a. Ramo DooPlayer (improvável neste domínio, mantido por
    // precaução): API -> JSON {embed_url} -> 1 salto no embed.
    if (playerApi && option) {
      const apiUrl = playerApi.replace(/\/?$/, '/') + option.post + '/' + option.type + '/' + option.nume;
      const api = await measure(apiUrl, { 'User-Agent': UA, Referer: channelUrl }, true);
      out.api = {
        url: apiUrl,
        status: api.status,
        ms: api.ms,
        bytes: api.bytes,
        challenge: api.challenge,
      };
      if (api.timeout) out.api.timeout = true;
      if (api.error) out.api.error = api.error;
      if (api.timeout || api.error || api.status !== 200) {
        if (api.timeout || api.error) fail('api');
        return finish('embed', api.timeout ? 'API DooPlayer: timeout' : api.error ? 'API DooPlayer: erro' : 'API DooPlayer HTTP ' + api.status);
      }
      let embedUrl = null;
      try {
        const data = JSON.parse(api.body || '');
        if (data && typeof data.embed_url === 'string' && data.embed_url) embedUrl = data.embed_url;
      } catch (e) {
        out.api.error = 'JSON inválido na resposta da API DooPlayer';
      }
      if (embedUrl) {
        const hp = hostAndPath(embedUrl);
        out.api.embedHost = hp.host;
        out.api.embedPath = hp.path;
      }
      if (!embedUrl) {
        return finish('embed', 'API DooPlayer sem embed_url');
      }
      // 4b. Um salto no embed: só anota se devolve .m3u8 ou challenge.
      const em = await measure(embedUrl, { 'User-Agent': UA, Referer: channelUrl }, true);
      const hp = hostAndPath(embedUrl);
      out.embed = {
        url: hp.host + (hp.path || ''),
        kind: 'dooplayer',
        status: em.status,
        ms: em.ms,
        bytes: em.bytes,
        challenge: em.challenge,
        hasM3u8: /\.m3u8/i.test(em.body || ''),
      };
      if (em.timeout) out.embed.timeout = true;
      if (em.error) out.embed.error = em.error;
      if (em.timeout || em.error) fail('embed');
      out.totalMs = Date.now() - started;
      return res.json(out);
    }

    // 4c. Ramo live.php/player3 (o do domínio novo): 1 salto no iframe
    // do player — anota se devolve `var SRC`, .m3u8 ou challenge.
    if (iframeSrc) {
      out.api = { skipped: true, reason: 'player live.php, sem API DooPlayer' };
      const playerUrl = resolveSrc(iframeSrc, NEW_BASE);
      const em = await measure(playerUrl, { 'User-Agent': UA, Referer: channelUrl }, true);
      const hp = hostAndPath(playerUrl);
      out.embed = {
        url: hp.host + (hp.path || ''),
        kind: 'livephp',
        status: em.status,
        ms: em.ms,
        bytes: em.bytes,
        challenge: em.challenge,
        hasSrcVar: /var\s+SRC\s*=/.test(em.body || ''),
        hasM3u8: /\.m3u8/i.test(em.body || ''),
      };
      if (em.timeout) out.embed.timeout = true;
      if (em.error) out.embed.error = em.error;
      if (em.timeout || em.error) fail('embed');
      out.totalMs = Date.now() - started;
      return res.json(out);
    }

    // Página de canal sem nenhum marcador de player conhecido.
    return finish('api', 'página do canal sem player_api nem iframe live.php/player3');
  } catch (err) {
    if (!out.failedAt) fail('probe');
    out.error = 'erro inesperado: ' + (err && err.message ? err.message : err);
  }

  out.totalMs = Date.now() - started;
  return res.json(out);
});

module.exports = { probeRouter };
