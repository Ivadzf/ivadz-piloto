// lib/probe.js — probe TEMPORÁRIA de diagnóstico do TopFilmes
// (2026-12-08, aprovada pelo Davi; REMOVER depois que rodar do BeamUp).
//
// GET /_probe-topfilmes — roda a cadeia do provider passo a passo a
// partir do servidor (BeamUp) e diz onde ela quebra.
//
// O problema: o TopFilmes dá 0 streams p/ CdD no vivo (lista de
// streams do CdD: 18 no total, TopFilmes ausente em 2 fetches seguidos),
// mas funciona da VM (1 stream Dublado 720p em ~7 s; o /direct dá 302
// p/ o MediaFire e o HEAD com Range volta 206 video/mp4). O site está
// atrás de Cloudflare — a suspeita é o IP do BeamUp ser barrado na
// busca (challenge) ou o MediaFire barrar o probe (403 → o provider
// descarta a stream). A probe isola o passo que quebra.
//
// Tempo: o front-proxy do BeamUp mata a resposta com ~13 s sem
// primeiro byte. Por isso cada passo tem timeout de 5 s, a cadeia
// aborta no primeiro passo que falhar, e a chamada REAL ao provider
// (que refaz a cadeia inteira, ~7 s da VM) roda EM PARALELO com os
// passos — o tempo total fica no máximo dos dois, não na soma.
//
// NÃO é proxy aberto: URLs fixas (só CdD, título PT-BR), sem parâmetro
// de URL livre; a rota devolve só status/bytes/flags, nunca corpo de
// vídeo nem URL assinada (só o host final do probe e o slug).

const express = require('express');
const topfilmes = require('../providers/topfilmes');
const { normalizeTitle, parseSearchResults, parsePlayerLinks, parseSources } = topfilmes._test;

const BASE = 'https://topfilmes.biz';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const STEP_TIMEOUT_MS = 5000;
const PROVIDER_TIMEOUT_MS = 10000;

async function fetchTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs || STEP_TIMEOUT_MS);
  try {
    return await fetch(url, { signal: controller.signal, ...options });
  } finally {
    clearTimeout(timer);
  }
}

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve({ timeout: true }), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// Cheiro de página de challenge do Cloudflare no corpo da busca.
function looksLikeChallenge(html) {
  const s = String(html || '');
  return /just a moment|checking your browser|attention required|cf-challenge|cf-turnstile/i.test(s);
}

const probeRouter = express.Router();

probeRouter.get('/_probe-topfilmes', async (req, res) => {
  const started = Date.now();
  const title = 'Cidade de Deus';
  const year = 2002;
  const out = {
    site: 'topfilmes.biz',
    title,
    year,
    tmdbId: 598,
    search: null,
    ficha: null,
    player: null,
    probe: null,
    provider: null,
    failedAt: null,
  };
  const fail = (step, error) => {
    out.failedAt = step;
    out.error = error;
  };

  // A chamada REAL ao provider roda em paralelo com os passos (ver
  // o comentário do cabeçalho): ela refaz a cadeia inteira sozinha.
  const providerPromise = (async () => {
    const t0 = Date.now();
    try {
      const streams = await withTimeout(
        topfilmes.getStreams(598, 'movie', null, null, { title, year }),
        PROVIDER_TIMEOUT_MS
      );
      if (streams && streams.timeout) return { streams: null, ms: Date.now() - t0, timeout: true };
      return { streams: Array.isArray(streams) ? streams.length : 0, ms: Date.now() - t0 };
    } catch (err) {
      return { streams: 0, ms: Date.now() - t0, error: err && err.message ? err.message : String(err) };
    }
  })();

  try {
    // 1. Busca por título.
    let t0 = Date.now();
    let sres;
    try {
      sres = await fetchTimeout(BASE + '/busca?q=' + encodeURIComponent(title), {
        headers: { 'User-Agent': UA, Referer: BASE + '/' },
      });
    } catch (err) {
      fail('search', 'fetch falhou: ' + (err && err.message ? err.message : err));
      out.provider = await providerPromise;
      return res.json(out);
    }
    const searchHtml = await sres.text();
    const results = parseSearchResults(searchHtml);
    out.search = {
      status: sres.status,
      bytes: searchHtml.length,
      cards: results.length,
      isChallenge: looksLikeChallenge(searchHtml),
      ms: Date.now() - t0,
    };
    if (!sres.ok) {
      fail('search', 'busca HTTP ' + sres.status);
      out.provider = await providerPromise;
      return res.json(out);
    }
    if (!results.length) {
      fail('search', '0 cartões na busca (título não achado ou challenge)');
      out.provider = await providerPromise;
      return res.json(out);
    }
    const want = normalizeTitle(title);
    const hit = results.find((r) => normalizeTitle(r.title) === want && year && r.year === year) ||
      results.find((r) => normalizeTitle(r.title) === want);
    if (!hit) {
      fail('search', 'nenhum cartão bate com "' + title + '" (' + year + ')');
      out.provider = await providerPromise;
      return res.json(out);
    }
    out.search.hit = hit.slug;

    // 2. Ficha -> links de player das abas Dublado e Legendado.
    t0 = Date.now();
    const pageUrl = BASE + '/assistir/' + hit.slug;
    let pres;
    try {
      pres = await fetchTimeout(pageUrl, {
        headers: { 'User-Agent': UA, Referer: BASE + '/' },
      });
    } catch (err) {
      fail('ficha', 'fetch falhou: ' + (err && err.message ? err.message : err));
      out.provider = await providerPromise;
      return res.json(out);
    }
    const pageHtml = await pres.text();
    const dubLinks = parsePlayerLinks(pageHtml, 'links_dub');
    const legLinks = parsePlayerLinks(pageHtml, 'links_leg');
    out.ficha = {
      status: pres.status,
      bytes: pageHtml.length,
      dubLinks: dubLinks.length,
      legLinks: legLinks.length,
      ms: Date.now() - t0,
    };
    if (!pres.ok) {
      fail('ficha', 'ficha HTTP ' + pres.status);
      out.provider = await providerPromise;
      return res.json(out);
    }
    if (!dubLinks.length && !legLinks.length) {
      fail('ficha', '0 links de player nas abas dub/leg');
      out.provider = await providerPromise;
      return res.json(out);
    }

    // 3. Player (primeiro link dub) -> <source> MP4.
    t0 = Date.now();
    const firstLink = (dubLinks[0] || legLinks[0]).path;
    let playerRes;
    try {
      playerRes = await fetchTimeout(BASE + firstLink, {
        headers: { 'User-Agent': UA, Referer: pageUrl },
      });
    } catch (err) {
      fail('player', 'fetch falhou: ' + (err && err.message ? err.message : err));
      out.provider = await providerPromise;
      return res.json(out);
    }
    const playerHtml = await playerRes.text();
    const sources = parseSources(playerHtml);
    out.player = {
      status: playerRes.status,
      bytes: playerHtml.length,
      sources: sources.length,
      quality: sources.length ? sources[0].quality : null,
      ms: Date.now() - t0,
    };
    if (!playerRes.ok) {
      fail('player', 'player HTTP ' + playerRes.status);
      out.provider = await providerPromise;
      return res.json(out);
    }
    if (!sources.length) {
      fail('player', '0 <source> MP4 na página do player');
      out.provider = await providerPromise;
      return res.json(out);
    }

    // 4. Validação HEAD com Range no /direct (segue o 302 p/ o
    // MediaFire): 200/206 + video/* mantém; 4xx/5xx ou content-type
    // não-vídeo é o que descarta a stream no provider.
    t0 = Date.now();
    let probeRes;
    try {
      probeRes = await fetchTimeout(sources[0].url, {
        method: 'HEAD',
        headers: { 'User-Agent': UA, Referer: pageUrl, Range: 'bytes=0-1023' },
      });
    } catch (err) {
      // Erro de rede/timeout NÃO descarta no provider — reporta e segue.
      out.probe = { status: null, error: 'fetch falhou: ' + (err && err.message ? err.message : err), ms: Date.now() - t0 };
    }
    if (probeRes) {
      let finalHost = null;
      try { finalHost = new URL(probeRes.url).hostname; } catch (e) { /* sem host */ }
      out.probe = {
        status: probeRes.status,
        contentType: probeRes.headers.get('content-type') || null,
        finalHost,
        ms: Date.now() - t0,
      };
      if (probeRes.status >= 400) {
        fail('probe', 'HEAD ' + probeRes.status + ' no /direct (MediaFire barra o IP?)');
      } else if (probeRes.status !== 200 && probeRes.status !== 206) {
        fail('probe', 'HEAD status ' + probeRes.status + ' (esperado 200/206)');
      } else {
        const ct = probeRes.headers.get('content-type') || '';
        if (ct && !/^video\//i.test(ct)) {
          fail('probe', 'content-type não-vídeo: ' + ct);
        }
      }
    }
  } catch (err) {
    if (!out.failedAt) fail('probe', 'erro inesperado: ' + (err && err.message ? err.message : err));
  }

  out.provider = await providerPromise;
  out.totalMs = Date.now() - started;
  return res.json(out);
});

module.exports = { probeRouter };
