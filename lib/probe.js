// Probe temporária — Rei dos Embeds (TV ao vivo, Premiere 1) — 2026-12-09.
//
// Aprovada pelo Davi em 2026-12-09 ("pode criar a probe"). Rota temporária
// de diagnóstico, p/ testar se o IP do BeamUp passa no player
// `penterosa.lat`, onde a VM dá 403 (25 B) — ver `TV-AO-VIVO-ANALISE.md`
// §2.2 e §8.1. A prova de celular da LISTAGEM já está feita (prints do
// Davi, 2026-12-09 10:33, Premiere 1 no GuiRepo TV: BRFlix TV 4 sinais,
// RedeCanais TV, TV a Cabo OP2 e Rei dos Embeds Premiere 1–8 listando) —
// falta a prova do IP do servidor, que é o que esta probe decide.
// REMOVER após o veredito (lib/probe.js apagado + mount retirado de
// index.js), mesmo padrão das remoções Doramogo/Mega Filmes, Rivo,
// TopFilmes, HypeFlixVIP e RedeCanais. A versão do manifest NÃO muda
// (continua 0.9.9) — a probe não toca em streams.
//
// Cadeia (URLs FIXAS, canal fixo `premiere`, sem parâmetro de URL livre):
//   1. embed  — GET https://v1.rdembed.online/premiere
//               -> iframe /__play/premiere?pt=<t>&pc=<t>&ib=<t>
//   2. play   — GET https://v1.rdembed.online/__play/premiere?... (tokens da etapa 1)
//               -> iframe https://penterosa.lat/?<token>=1
//   3. player — GET https://penterosa.lat/?<token>=1
//               -> 200 com o player HTML (e daí o .m3u8) ou 403 Challenge.
//               Medido na VM: o 403 vem rápido por HEAD sem Referer
//               (~1,5 s) e devagar por GET com Referer (~9 s, tarpit) —
//               por isso a probe faz HEAD primeiro e só busca o corpo
//               (GET com Referer) se o HEAD for 200.
//   4. m3u8   — só se o player for 200 e trouxer um .m3u8: GET com
//               Range 0-1023 na URL -> status, bytes, content-type,
//               hasExtM3u (começa com #EXTM3U?)
//   5. reuse  — só se o player for 200: repetir o GET na MESMA URL do
//               player -> o token é de uso único ou reutilizável?
//
// NÃO é proxy aberto: URLs fixas, sem parâmetro de URL livre; a rota
// devolve só status/bytes/flags, nunca o corpo das respostas, nunca
// valores de token e nunca a URL completa do .m3u8 (só host + se tem
// query). Um 403/Challenge NÃO é falha de rede — é resultado medido
// (`failedAt: null`, `blockedAt: "player"`).
//
// Orçamento de tempo: 4 s por passo + teto global de ~11 s (o
// front-proxy do BeamUp mata a resposta com ~13 s sem primeiro byte);
// passo que estoura o tempo fica com `timeout: true` e os dependentes
// com `skipped: true`.

const express = require('express');
const { BROWSER_UA } = require('./streams');

const CHANNEL_SLUG = 'premiere'; // Premiere 1 (mesmo canal do relatório e dos prints)
const EMBED_BASE = 'https://v1.rdembed.online';
const STEP_TIMEOUT_MS = 4000;
const GLOBAL_DEADLINE_MS = 12000;

async function fetchTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs || STEP_TIMEOUT_MS);
  try {
    return await fetch(url, { signal: controller.signal, ...options });
  } finally {
    clearTimeout(timer);
  }
}

function msSince(started) {
  return Date.now() - started;
}

function timedOut(err) {
  return err && (err.name === 'AbortError' || /aborted/i.test(String(err.message || '')));
}

// Extrai o primeiro match de um regex no HTML; devolve null se não achar.
// Nunca devolve o valor do token — só a existência dele (o chamador registra flags).
function firstMatch(html, re) {
  const m = re.exec(String(html || ''));
  return m ? m[0] : null;
}

const probeRouter = express.Router();

probeRouter.get('/_probe-rdembed', async (req, res) => {
  const started = Date.now();
  const out = {
    channel: CHANNEL_SLUG,
    failedAt: null,
    blockedAt: null,
    totalMs: 0,
    embed: null,
    play: null,
    playerHead: null,
    player: null,
    m3u8: null,
    reuse: null,
    verdict: null,
  };
  const deadlineLeft = () => GLOBAL_DEADLINE_MS - msSince(started);
  let playPath = null; // caminho /__play/... extraído na etapa 1 (sem guardar valores no JSON)

  try {
    // 1. embed — página do canal, iframe p/ __play (3 tokens por sessão).
    if (deadlineLeft() <= 500) {
      out.failedAt = 'embed';
      out.embed = { skipped: true, reason: 'deadline' };
    } else {
      const t0 = Date.now();
      try {
        const r = await fetchTimeout(EMBED_BASE + '/' + CHANNEL_SLUG, {
          headers: { 'User-Agent': BROWSER_UA, Accept: 'text/html,application/xhtml+xml' },
        }, Math.min(STEP_TIMEOUT_MS, deadlineLeft()));
        const html = await r.text();
        const playSrcRaw = firstMatch(html, /\/__play\/premiere\?[^"'\s]+/);
        // O src do iframe vem com &amp; (entidade HTML) — decodificar antes
        // de buscar, senão o servidor só vê o 1º parâmetro e dá 404.
        const playSrc = playSrcRaw ? playSrcRaw.replace(/&amp;/g, '&') : null;
        playPath = playSrc;
        const paramCount = playSrc ? (playSrc.split('?')[1] || '').split('&').filter(Boolean).length : 0;
        out.embed = {
          status: r.status,
          bytes: Buffer.byteLength(html),
          ms: msSince(t0),
          foundPlay: Boolean(playSrc),
          playParams: paramCount,
        };
        if (r.status !== 200 || !playSrc) out.blockedAt = 'embed';
      } catch (err) {
        out.failedAt = 'embed';
        out.embed = { status: 0, timeout: timedOut(err), error: timedOut(err) ? 'timeout' : 'network' };
      }
    }

    // 2. play — __play com os tokens da etapa 1, iframe p/ penterosa.lat.
    // O valor dos tokens nunca é registrado — só a existência do iframe.
    let playUrl = null;
    if (!out.failedAt && !out.blockedAt && deadlineLeft() > 500) {
      const t0 = Date.now();
      try {
        if (!playPath) {
          out.blockedAt = 'play';
          out.play = { status: out.embed && out.embed.status, bytes: 0, ms: msSince(t0), foundPlayer: false };
        } else {
          playUrl = EMBED_BASE + playPath;
          const r = await fetchTimeout(playUrl, {
            headers: {
              'User-Agent': BROWSER_UA,
              Accept: 'text/html,application/xhtml+xml',
              Referer: EMBED_BASE + '/' + CHANNEL_SLUG,
            },
          }, Math.min(STEP_TIMEOUT_MS, deadlineLeft()));
          const html = await r.text();
          const playerSrcRaw = firstMatch(html, /https:\/\/penterosa\.lat\/\?[^"'\s]+/);
          const playerSrc = playerSrcRaw ? playerSrcRaw.replace(/&amp;/g, '&') : null;
          out.play = {
            status: r.status,
            bytes: Buffer.byteLength(html),
            ms: msSince(t0),
            foundPlayer: Boolean(playerSrc),
            playerHost: playerSrc ? 'penterosa.lat' : null,
          };
          if (r.status !== 200 || !playerSrc) out.blockedAt = 'play';
          else out._playerUrl = playerSrc; // interno, NÃO vai p/ o JSON
        }
      } catch (err) {
        out.failedAt = 'play';
        out.play = { status: 0, timeout: timedOut(err), error: timedOut(err) ? 'timeout' : 'network' };
      }
    } else if (!out.play) {
      out.play = { skipped: true, reason: out.failedAt || out.blockedAt ? 'blocked-at-' + (out.failedAt || out.blockedAt) : 'deadline' };
    }

    // 3. player — penterosa.lat com o token da etapa 2, em dois tempos:
    //   3a. HEAD sem Referer: o 403 do penterosa.lat vem rápido por HEAD
    //       (~1,5 s na VM) e devagar por GET com Referer (~9 s — tarpit);
    //       se o HEAD já der 403, o bloqueio está provado e o GET nem roda.
    //   3b. GET com Referer (só se o HEAD for 200): baixa o player HTML
    //       p/ extrair o .m3u8 — é o comportamento de navegação real.
    let playerHtml = null;
    if (!out.failedAt && !out.blockedAt && out._playerUrl && deadlineLeft() > 500) {
      const t0 = Date.now();
      try {
        const rh = await fetchTimeout(out._playerUrl, {
          method: 'HEAD',
          headers: { 'User-Agent': BROWSER_UA },
        }, Math.min(STEP_TIMEOUT_MS, deadlineLeft()));
        out.playerHead = { status: rh.status, ms: msSince(t0) };
        if (rh.status !== 200) {
          out.blockedAt = 'player';
          out.player = { status: rh.status, bytes: 0, ms: msSince(t0), headOnly: true, isChallenge: rh.status === 403, hasM3u8: false, hasVideo: false };
        } else {
          const t1 = Date.now();
          const r = await fetchTimeout(out._playerUrl, {
            headers: {
              'User-Agent': BROWSER_UA,
              Accept: 'text/html,application/xhtml+xml',
              Referer: playUrl,
            },
          }, Math.min(8000, deadlineLeft()));
          const html = await r.text();
          playerHtml = html;
          const body = html.toLowerCase();
          out.player = {
            status: r.status,
            bytes: Buffer.byteLength(html),
            ms: msSince(t1),
            isChallenge: /attention required|cf-chl|__cf_chl|your request was blocked/i.test(html),
            hasM3u8: /\.m3u8/i.test(html),
            hasVideo: /<video|hls\.js|jwplayer|clappr|videojs/i.test(html),
          };
          if (r.status !== 200) out.blockedAt = 'player';
        }
      } catch (err) {
        out.failedAt = 'player';
        out.player = { status: 0, timeout: timedOut(err), error: timedOut(err) ? 'timeout' : 'network' };
      }
    } else if (!out.player) {
      out.player = { skipped: true, reason: out.failedAt || out.blockedAt ? 'blocked-at-' + (out.failedAt || out.blockedAt) : 'deadline' };
    }

    // 4. m3u8 — só se o player for 200 e trouxer um .m3u8: GET com Range.
    let m3u8Checked = false;
    if (!out.failedAt && !out.blockedAt && playerHtml && /\.m3u8/i.test(playerHtml) && deadlineLeft() > 500) {
      const t0 = Date.now();
      try {
        const raw = firstMatch(playerHtml, /https?:\/\/[^"'\s]+\.m3u8(?:\?[^"'\s]*)?/);
        if (!raw) {
          out.m3u8 = { skipped: true, reason: 'no-m3u8-url-extracted' };
        } else {
          let host = null;
          let hasQuery = false;
          try {
            const u = new URL(raw);
            host = u.hostname;
            hasQuery = Boolean(u.search);
          } catch (_) { /* url inválida: registra como falha de extração */ }
          if (!host) {
            out.m3u8 = { skipped: true, reason: 'invalid-m3u8-url' };
          } else {
            const r = await fetchTimeout(raw, {
              headers: {
                'User-Agent': BROWSER_UA,
                Accept: 'application/vnd.apple.mpegurl,application/x-mpegurl,*/*',
                Range: 'bytes=0-1023',
                Referer: out._playerUrl,
              },
            }, Math.min(STEP_TIMEOUT_MS, deadlineLeft()));
            const body = await r.text();
            out.m3u8 = {
              status: r.status,
              bytes: Buffer.byteLength(body),
              ms: msSince(t0),
              contentType: r.headers.get('content-type') || null,
              host,
              hasQuery,
              hasExtM3u: body.startsWith('#EXTM3U'),
            };
            m3u8Checked = true;
            if (r.status !== 200 && r.status !== 206) out.blockedAt = 'm3u8';
          }
        }
      } catch (err) {
        out.failedAt = 'm3u8';
        out.m3u8 = { status: 0, timeout: timedOut(err), error: timedOut(err) ? 'timeout' : 'network' };
      }
    } else if (!out.m3u8) {
      out.m3u8 = { skipped: true, reason: out.failedAt || out.blockedAt ? 'blocked-at-' + (out.failedAt || out.blockedAt) : 'no-m3u8-in-player' };
    }

    // 5. reuse — só se o player for 200: repetir o GET na MESMA URL do
    // player (mesmo token). 200 de novo = token reutilizável; 404/expirado
    // = uso único (o provider teria que regenerar por play — ainda viável,
    // mas anotado no veredito).
    if (!out.failedAt && !out.blockedAt && out._playerUrl && deadlineLeft() > 500) {
      const t0 = Date.now();
      try {
        const r = await fetchTimeout(out._playerUrl, {
          headers: {
            'User-Agent': BROWSER_UA,
            Accept: 'text/html,application/xhtml+xml',
            Referer: playUrl,
          },
        }, Math.min(STEP_TIMEOUT_MS, deadlineLeft()));
        const html = await r.text();
        out.reuse = {
          status: r.status,
          bytes: Buffer.byteLength(html),
          ms: msSince(t0),
          sameStatusAsPlayer: r.status === (out.player && out.player.status),
          hasM3u8: /\.m3u8/i.test(html),
        };
      } catch (err) {
        out.failedAt = 'reuse';
        out.reuse = { status: 0, timeout: timedOut(err), error: timedOut(err) ? 'timeout' : 'network' };
      }
    } else if (!out.reuse) {
      out.reuse = { skipped: true, reason: out.failedAt || out.blockedAt ? 'blocked-at-' + (out.failedAt || out.blockedAt) : 'deadline' };
    }
  } catch (err) {
    if (!out.failedAt) out.failedAt = 'probe';
  }

  // Veredito (o que cada resultado significa — ver TESTE.md).
  if (out.failedAt) {
    out.verdict = 'inconclusive-' + out.failedAt;
  } else if (out.blockedAt === 'player') {
    out.verdict = 'blocked-at-player';
  } else if (out.blockedAt === 'm3u8') {
    out.verdict = 'player-ok-m3u8-failed';
  } else if (out.blockedAt) {
    out.verdict = 'blocked-at-' + out.blockedAt;
  } else if (out.m3u8 && out.m3u8.hasExtM3u && out.reuse && out.reuse.sameStatusAsPlayer && out.reuse.status === 200) {
    out.verdict = 'portable-candidate';
  } else if (out.m3u8 && out.m3u8.hasExtM3u && out.reuse && !out.reuse.sameStatusAsPlayer) {
    out.verdict = 'single-use-token';
  } else if (out.player && out.player.status === 200 && !(out.m3u8 && out.m3u8.hasExtM3u)) {
    out.verdict = 'player-ok-no-m3u8';
  } else {
    out.verdict = 'inconclusive';
  }

  delete out._playerUrl; // interno: nunca sai no JSON
  out.totalMs = msSince(started);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(out));
});

module.exports = { probeRouter };
