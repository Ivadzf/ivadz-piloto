// Probe temporária — Rei dos Embeds v2 (TV ao vivo, Premiere 1) — 2026-12-09.
//
// Aprovada pelo Davi em 2026-12-09 ("Pode criar a probe v2 do Rei dos
// Embeds"). Rota temporária de diagnóstico. Substitui a v1 (commit
// `000b5a7b`) na MESMA rota `/_probe-rdembed` — uma só rota de probe no ar.
// REMOVER após o veredito (lib/probe.js apagado + mount retirado de
// index.js), mesmo padrão das remoções Doramogo/Mega Filmes, Rivo,
// TopFilmes, HypeFlixVIP e RedeCanais. A versão do manifest NÃO muda
// (continua 0.9.9) — a probe não toca em streams.
//
// O que a v1 provou (executada do BeamUp em 2026-12-09 10:46, ver TESTE.md):
// o caminho embed -> __play -> penterosa.lat PASSA do BeamUp (player 200,
// sem challenge, token reutilizável), mas o "player" devolve a homepage do
// site (214.495 B, sem .m3u8 e sem vídeo). Veredito v1: `player-ok-no-m3u8`.
// A v2 segue o OUTRO caminho — o que o worker do GuiRepo TV usa
// (reidosembeds.mjs, repo público guilhermehanti/guirepo, lido em
// 2026-12-09; análise de fonte, mesma regra de sempre — não se copia o
// addon, só a extração):
//   resolveReiDosEmbedsUrl: página do canal -> #play-inner-frame
//   resolvePlayerChain: até 3 saltos de iframe, em CADA salto procura
//     `var sources = [...]` (regex SOURCES_RE, igual à do worker); achou,
//     faz JSON.parse e p/ cada entrada pega `src` (com `\/` desescapado) ou,
//     se só houver `ref`, faz POST no ref e lê `{src}` do JSON.
//   O `src` é a playlist (.m3u8) no host de mídia; o Worker a re-serve em
//   /live.m3u8 (989 B, válida) e os segmentos em /seg.ts — e os SEGMENTOS
//   falham da VM e do Worker (502 "Upstream 403" via /seg.ts; 403 direto
//   no host de mídia .buzz). A v2 testa exatamente isso do IP do BeamUp:
//   a playlist existe? o 1º segmento toca?
//
// Cadeia (URLs FIXAS, canal fixo `premiere`, sem parâmetro de URL livre):
//   1. channel  — GET https://v1.rdembed.online/premiere
//                 -> iframe #play-inner-frame (src /__play/premiere?...).
//   2. chain    — até 3 saltos de iframe a partir do frame; em cada salto
//                 procura `var sources = [...]`; achou, extrai o 1º src
//                 (ou POST no ref p/ obter o src). Registra em qual salto
//                 achou, quantas fontes, e o host do src (nunca a URL).
//   3. playlist — GET (HEAD primeiro, Range 0-2047 depois) do src ->
//                 #EXTM3U? TARGETDURATION? URLs do 1º e 2º segmentos
//                 (só host + extensão, nunca a URL).
//   4. segment1 — HEAD primeiro, Range 0-1023 depois, com o Referer
//                 exato da playlist -> status, bytes, content-type,
//                 sync 0x47 (TS?).
//   5. segment2 — idem, só se o 1º passar.
//
// NÃO é proxy aberto: URLs fixas, sem parâmetro de URL livre; a rota
// devolve só status/bytes/flags, nunca o corpo das respostas, nunca
// valores de token e nunca a URL completa da playlist/segmento (só host +
// se tem query + extensão). Um 403/Challenge NÃO é falha de rede — é
// resultado medido (`failedAt: null`, `blockedAt` aponta o passo).
//
// Orçamento de tempo: 4 s por passo + teto global de ~12 s (o
// front-proxy do BeamUp mata a resposta com ~13 s sem primeiro byte);
// passo que estoura o tempo fica com `timeout: true` e os dependentes
// com `skipped: true`. Medido na v1 do BeamUp: embed 1,0 s, play 0,1 s,
// playerHead 0,6 s, player 0,5 s — a cadeia até o player cabe em ~2,2 s,
// sobrando ~9 s p/ playlist + 2 segmentos.

const express = require('express');
const { BROWSER_UA } = require('./streams');

const CHANNEL_SLUG = 'premiere'; // Premiere 1 (mesmo canal do relatório e dos prints)
const EMBED_BASE = 'https://v1.rdembed.online';
const STEP_TIMEOUT_MS = 4000;
const GLOBAL_DEADLINE_MS = 12000;

// Regex idêntica à do worker do GuiRepo (reidosembeds.mjs).
const SOURCES_RE = /var\s+sources\s*=\s*(\[[\s\S]*?\]);/;
const IFRAME_PREFERRED_RE = /<iframe[^>]*src=["']([^"']*(?:rde\.lat|play|embed)[^"']*)["']/i;
const IFRAME_ANY_RE = /<iframe[^>]*src=["']([^"']+)["']/i;
const FRAME_INNER_RE = /<iframe[^>]*id=["']play-inner-frame["'][^>]*src=["']([^"']+)["']/i;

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

function firstMatch(html, re) {
  const m = re.exec(String(html || ''));
  return m ? m[1] : null;
}

function hostOf(url) {
  try {
    return new URL(url).hostname;
  } catch (_) {
    return null;
  }
}

function hasQueryOf(url) {
  try {
    return Boolean(new URL(url).search);
  } catch (_) {
    return false;
  }
}

function extOf(url) {
  try {
    const p = new URL(url).pathname;
    const m = /\.([a-z0-9]{2,5})$/.exec(p);
    return m ? '.' + m[1].toLowerCase() : null;
  } catch (_) {
    return null;
  }
}

function resolveUrl(raw, baseUrl) {
  const trimmed = String(raw || '').trim().replace(/\\\//g, '/');
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('//')) return 'https:' + trimmed;
  try {
    return new URL(trimmed, baseUrl).href;
  } catch (_) {
    return '';
  }
}

function originOf(url) {
  try {
    const u = new URL(url);
    return u.protocol + '//' + u.host;
  } catch (_) {
    return '';
  }
}

// Extrai o `var sources` de um HTML: devolve { count, src, hasRef } ou null.
// `src` é a URL da 1ª entrada com src; se a 1ª entrada só tiver `ref`, o
// chamador faz o POST no ref. Valores nunca vão p/ o JSON (só flags/host).
function parseSources(html) {
  const m = SOURCES_RE.exec(String(html || ''));
  if (!m) return null;
  let arr;
  try {
    arr = JSON.parse(m[1]);
  } catch (_) {
    return { count: 0, parseError: true, src: null, hasRef: false };
  }
  if (!Array.isArray(arr)) return { count: 0, parseError: true, src: null, hasRef: false };
  const first = arr.find((s) => s && (s.src || s.ref)) || null;
  const src = first && first.src ? String(first.src).replace(/\\\//g, '/').trim() : null;
  const ref = first && first.ref ? String(first.ref).replace(/\\\//g, '/').trim() : null;
  return { count: arr.length, src, ref, hasRef: Boolean(ref) };
}

const probeRouter = express.Router();

probeRouter.get('/_probe-rdembed', async (req, res) => {
  const started = Date.now();
  const out = {
    channel: CHANNEL_SLUG,
    probe: 'v2',
    failedAt: null,
    blockedAt: null,
    totalMs: 0,
    channelPage: null,
    chain: null,
    playlist: null,
    segment1: null,
    segment2: null,
    verdict: null,
  };
  const deadlineLeft = () => GLOBAL_DEADLINE_MS - msSince(started);

  // Estado interno (NÃO vai p/ o JSON): URLs com tokens.
  let frameUrl = null;
  let sourcesPageUrl = null;
  let playlistUrl = null;
  let seg1Url = null;
  let seg2Url = null;

  try {
    // 1. channel — página do canal, iframe #play-inner-frame (como o
    // worker: id primeiro, depois qualquer iframe c/ play/embed).
    if (deadlineLeft() <= 500) {
      out.failedAt = 'channel';
      out.channelPage = { skipped: true, reason: 'deadline' };
    } else {
      const t0 = Date.now();
      try {
        const r = await fetchTimeout(EMBED_BASE + '/' + CHANNEL_SLUG, {
          headers: { 'User-Agent': BROWSER_UA, Accept: 'text/html,application/xhtml+xml' },
        }, Math.min(STEP_TIMEOUT_MS, deadlineLeft()));
        const html = await r.text();
        const raw = firstMatch(html, FRAME_INNER_RE)
          || firstMatch(html, IFRAME_PREFERRED_RE)
          || firstMatch(html, IFRAME_ANY_RE);
        const src = raw ? raw.replace(/&amp;/g, '&') : null;
        frameUrl = src ? resolveUrl(src, EMBED_BASE + '/' + CHANNEL_SLUG) : null;
        const foundSources = parseSources(html);
        out.channelPage = {
          status: r.status,
          bytes: Buffer.byteLength(html),
          ms: msSince(t0),
          foundFrame: Boolean(frameUrl),
          frameHost: frameUrl ? hostOf(frameUrl) : null,
          hasSourcesHere: Boolean(foundSources),
        };
        if (r.status !== 200 || !frameUrl) out.blockedAt = 'channel';
        else if (foundSources && foundSources.src) {
          // `var sources` já na página do canal (o worker também checa
          // em cada salto): a cadeia começa aqui.
          sourcesPageUrl = EMBED_BASE + '/' + CHANNEL_SLUG;
          out._sources = foundSources; // interno
        }
      } catch (err) {
        out.failedAt = 'channel';
        out.channelPage = { status: 0, timeout: timedOut(err), error: timedOut(err) ? 'timeout' : 'network' };
      }
    }

    // 2. chain — até 3 saltos de iframe a partir do frame, procurando
    // `var sources` em cada salto (igual ao resolvePlayerChain do worker).
    if (!out.failedAt && !out.blockedAt && !out._sources && frameUrl && deadlineLeft() > 500) {
      const t0 = Date.now();
      let currentUrl = frameUrl;
      let referer = EMBED_BASE + '/' + CHANNEL_SLUG;
      let foundAtHop = null;
      let hops = 0;
      let lastStatus = 0;
      let lastHost = null;
      let stopReason = null;
      for (let i = 0; i <= 2 && !foundAtHop && !stopReason && deadlineLeft() > 500; i++) {
        hops = i + 1;
        lastHost = hostOf(currentUrl);
        try {
          const r = await fetchTimeout(currentUrl, {
            headers: {
              'User-Agent': BROWSER_UA,
              Accept: 'text/html,application/xhtml+xml',
              Referer: referer,
            },
          }, Math.min(STEP_TIMEOUT_MS, deadlineLeft()));
          const html = await r.text();
          lastStatus = r.status;
          if (r.status !== 200) {
            stopReason = 'http-' + r.status;
            break;
          }
          const parsed = parseSources(html);
          if (parsed && parsed.src) {
            foundAtHop = i;
            sourcesPageUrl = currentUrl;
            out._sources = parsed; // interno
            break;
          }
          if (parsed && parsed.ref && !parsed.src) {
            // Entrada só com `ref`: o worker faz POST no ref p/ obter o
            // src. A probe faz o mesmo (1 tentativa, dentro do teto).
            const refUrl = resolveUrl(parsed.ref, currentUrl);
            try {
              const rr = await fetchTimeout(refUrl, {
                method: 'POST',
                headers: {
                  'User-Agent': BROWSER_UA,
                  Accept: 'application/json, text/plain, */*',
                  Referer: currentUrl,
                  Origin: originOf(currentUrl),
                },
              }, Math.min(STEP_TIMEOUT_MS, deadlineLeft()));
              const body = await rr.text();
              let src = null;
              try {
                src = String((JSON.parse(body) || {}).src || '').replace(/\\\//g, '/').trim() || null;
              } catch (_) { /* JSON inválido: sem src */ }
              if (src) {
                foundAtHop = i;
                sourcesPageUrl = currentUrl;
                out._sources = { count: parsed.count, src, ref: parsed.ref, hasRef: true, refPostStatus: rr.status };
                break;
              }
              out._refPostStatus = rr.status; // interno, p/ o diagnóstico
            } catch (err) {
              out._refPostStatus = 0; // interno
            }
          }
          const raw = firstMatch(html, IFRAME_PREFERRED_RE) || firstMatch(html, IFRAME_ANY_RE);
          if (!raw) {
            stopReason = 'no-iframe';
            break;
          }
          const next = resolveUrl(raw.replace(/&amp;/g, '&'), currentUrl);
          if (!next || next === currentUrl) {
            stopReason = 'no-iframe';
            break;
          }
          referer = currentUrl;
          currentUrl = next;
        } catch (err) {
          stopReason = timedOut(err) ? 'timeout' : 'network';
          out.failedAt = 'chain'; // timeout OU rede: inconclusivo, não "sem fontes"
          break;
        }
      }
      const s = out._sources;
      out.chain = {
        hops,
        foundAtHop,
        foundSources: Boolean(s),
        sourcesCount: s ? s.count : 0,
        hasSrc: Boolean(s && s.src),
        hasRef: Boolean(s && s.hasRef),
        refPostStatus: s && s.refPostStatus ? s.refPostStatus : undefined,
        lastHopHost: lastHost,
        lastHopStatus: lastStatus,
        stopReason,
        srcHost: s && s.src ? hostOf(s.src) : null,
        srcHasQuery: s && s.src ? hasQueryOf(s.src) : false,
        srcExt: s && s.src ? extOf(s.src) : null,
        ms: msSince(t0),
      };
      if (out.failedAt === 'chain') {
        // timeout/rede no meio da cadeia (failedAt já marcado)
      } else if (!s) {
        // Cadeia andou sem achar `var sources` — ou parou num 403.
        out.blockedAt = 'chain';
        if (lastHost === 'penterosa.lat' && lastStatus && lastStatus !== 200) {
          out.chain.playerBlocked = true; // o salto do player barrou (como a v1)
        }
      }
    } else if (!out.chain) {
      out.chain = { skipped: true, reason: out._sources ? 'sources-on-channel-page' : (out.failedAt || out.blockedAt ? 'blocked-at-' + (out.failedAt || out.blockedAt) : 'deadline') };
      if (out._sources) {
        out.chain = {
          hops: 0,
          foundAtHop: -1,
          foundSources: true,
          sourcesCount: out._sources.count,
          hasSrc: Boolean(out._sources.src),
          hasRef: Boolean(out._sources.hasRef),
          lastHopHost: hostOf(EMBED_BASE),
          lastHopStatus: 200,
          stopReason: null,
          srcHost: out._sources.src ? hostOf(out._sources.src) : null,
          srcHasQuery: out._sources.src ? hasQueryOf(out._sources.src) : false,
          srcExt: out._sources.src ? extOf(out._sources.src) : null,
          ms: 0,
        };
      }
    }

    // 3. playlist — GET do src (a playlist .m3u8 no host de mídia).
    // HEAD primeiro (cuidado de tarpit da v1); Range 0-2047 depois.
    if (!out.failedAt && !out.blockedAt && out._sources && out._sources.src && deadlineLeft() > 500) {
      playlistUrl = out._sources.src;
      const t0 = Date.now();
      try {
        const rh = await fetchTimeout(playlistUrl, {
          method: 'HEAD',
          headers: { 'User-Agent': BROWSER_UA },
        }, Math.min(STEP_TIMEOUT_MS, deadlineLeft()));
        const headStatus = rh.status;
        let body = null;
        let getStatus = null;
        if (headStatus === 200 || headStatus === 405 || headStatus === 501) {
          const r = await fetchTimeout(playlistUrl, {
            headers: {
              'User-Agent': BROWSER_UA,
              Accept: 'application/vnd.apple.mpegurl,application/x-mpegurl,*/*',
              Range: 'bytes=0-2047',
              Referer: sourcesPageUrl || (EMBED_BASE + '/' + CHANNEL_SLUG),
            },
          }, Math.min(STEP_TIMEOUT_MS, deadlineLeft()));
          getStatus = r.status;
          body = await r.text();
        }
        if (body === null) {
          out.playlist = {
            headStatus,
            status: headStatus,
            bytes: 0,
            ms: msSince(t0),
            contentType: null,
            host: hostOf(playlistUrl),
            hasQuery: hasQueryOf(playlistUrl),
            hasExtM3u: false,
            hasTargetDuration: false,
            segmentCount: 0,
          };
          out.blockedAt = 'playlist';
        } else {
          const lines = body.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
          const segUrls = lines.slice(0, 2).map((l) => resolveUrl(l, playlistUrl)).filter(Boolean);
          seg1Url = segUrls[0] || null;
          seg2Url = segUrls[1] || null;
          out.playlist = {
            headStatus,
            status: getStatus,
            bytes: Buffer.byteLength(body),
            ms: msSince(t0),
            contentType: null,
            host: hostOf(playlistUrl),
            hasQuery: hasQueryOf(playlistUrl),
            hasExtM3u: body.trimStart().startsWith('#EXTM3U'),
            hasTargetDuration: /#EXT-X-TARGETDURATION/i.test(body),
            segmentCount: lines.length,
            seg1Host: seg1Url ? hostOf(seg1Url) : null,
            seg1Ext: seg1Url ? extOf(seg1Url) : null,
            seg1HasQuery: seg1Url ? hasQueryOf(seg1Url) : false,
            seg2Host: seg2Url ? hostOf(seg2Url) : null,
            seg2Ext: seg2Url ? extOf(seg2Url) : null,
          };
          if (getStatus !== 200 && getStatus !== 206) out.blockedAt = 'playlist';
        }
      } catch (err) {
        out.failedAt = 'playlist';
        out.playlist = { status: 0, timeout: timedOut(err), error: timedOut(err) ? 'timeout' : 'network' };
      }
    } else if (!out.playlist) {
      out.playlist = { skipped: true, reason: out.failedAt || out.blockedAt ? 'blocked-at-' + (out.failedAt || out.blockedAt) : 'deadline' };
    }

    // 4/5. segmentos — HEAD primeiro, Range 0-1023 depois, com o Referer
    // exato da playlist (é o que o /seg.ts do Worker manda).
    async function checkSegment(url, key) {
      const t0 = Date.now();
      const slot = { headStatus: null, status: null, bytes: 0, ms: 0, contentType: null, host: hostOf(url), hasQuery: hasQueryOf(url), ext: extOf(url), isTs: null };
      try {
        const rh = await fetchTimeout(url, {
          method: 'HEAD',
          headers: { 'User-Agent': BROWSER_UA, Referer: playlistUrl },
        }, Math.min(STEP_TIMEOUT_MS, deadlineLeft()));
        slot.headStatus = rh.status;
        if (rh.status !== 200 && rh.status !== 405 && rh.status !== 501) {
          slot.status = rh.status;
          slot.ms = msSince(t0);
          return slot;
        }
        const r = await fetchTimeout(url, {
          headers: {
            'User-Agent': BROWSER_UA,
            Accept: '*/*',
            Range: 'bytes=0-1023',
            Referer: playlistUrl,
          },
        }, Math.min(STEP_TIMEOUT_MS, deadlineLeft()));
        const buf = Buffer.from(await r.arrayBuffer());
        slot.status = r.status;
        slot.bytes = buf.length;
        slot.ms = msSince(t0);
        slot.contentType = r.headers.get('content-type') || null;
        slot.isTs = buf.length > 0 ? buf[0] === 0x47 : false;
        return slot;
      } catch (err) {
        out.failedAt = key;
        return { status: 0, timeout: timedOut(err), error: timedOut(err) ? 'timeout' : 'network' };
      }
    }

    if (!out.failedAt && !out.blockedAt && seg1Url && out.playlist && out.playlist.hasExtM3u && deadlineLeft() > 500) {
      out.segment1 = await checkSegment(seg1Url, 'segment1');
      if (out.segment1 && out.segment1.status !== 200 && out.segment1.status !== 206) {
        if (out.failedAt !== 'segment1') out.blockedAt = 'segment1';
      }
    } else if (!out.segment1) {
      out.segment1 = { skipped: true, reason: out.failedAt || out.blockedAt ? 'blocked-at-' + (out.failedAt || out.blockedAt) : 'deadline' };
    }

    if (!out.failedAt && !out.blockedAt && seg2Url && out.segment1 && (out.segment1.status === 200 || out.segment1.status === 206) && deadlineLeft() > 500) {
      out.segment2 = await checkSegment(seg2Url, 'segment2');
      if (out.segment2 && out.segment2.status !== 200 && out.segment2.status !== 206) {
        if (out.failedAt !== 'segment2') out.blockedAt = 'segment2';
      }
    } else if (!out.segment2) {
      out.segment2 = { skipped: true, reason: out.failedAt || out.blockedAt ? 'blocked-at-' + (out.failedAt || out.blockedAt) : 'deadline' };
    }
  } catch (err) {
    if (!out.failedAt) out.failedAt = 'probe';
  }

  // Veredito (o que cada resultado significa — ver TESTE.md, seção v2).
  if (out.failedAt) {
    out.verdict = 'inconclusive-' + out.failedAt;
  } else if (out.blockedAt === 'segment1' || out.blockedAt === 'segment2') {
    out.verdict = 'segments-blocked';
  } else if (out.blockedAt === 'playlist') {
    out.verdict = 'playlist-blocked';
  } else if (out.blockedAt === 'chain') {
    out.verdict = (out.chain && out.chain.playerBlocked) ? 'blocked-at-player' : 'no-sources';
  } else if (out.blockedAt === 'channel') {
    out.verdict = 'blocked-at-channel';
  } else if (out.blockedAt) {
    out.verdict = 'blocked-at-' + out.blockedAt;
  } else if (out.playlist && out.playlist.hasExtM3u && out.segment1 && (out.segment1.status === 200 || out.segment1.status === 206) && (out.segment1.isTs || /video\//i.test(out.segment1.contentType || ''))) {
    out.verdict = 'portable-candidate';
  } else if (out.playlist && out.playlist.hasExtM3u && out.segment1 && (out.segment1.status === 200 || out.segment1.status === 206)) {
    out.verdict = 'portable-candidate';
  } else if (out.playlist && out.playlist.hasExtM3u) {
    out.verdict = 'playlist-ok-segments-unknown';
  } else {
    out.verdict = 'inconclusive';
  }

  delete out._sources; // interno: nunca sai no JSON
  delete out._refPostStatus;
  out.totalMs = msSince(started);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(out));
});

module.exports = { probeRouter };
