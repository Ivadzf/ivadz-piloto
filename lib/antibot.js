// lib/antibot.js — protecao anti-bot por IP (v0.9.68).
//
// Contexto: varredura sequencial de episodios (E1->E306 a cada
// ~8 s) ocupando a fila do addon (logs 2026-12-15). A v0.9.66
// ja corta serie com zero total repetido (cache negativo) e da
// fairness por IP na fila; esta camada corta o padrao ANTES de
// computar, inclusive serie positiva sendo enumerada.
//
// Principios:
// - IP so hasheado (bucket), nunca cru em log/memoria alem do
//   hash — mesmo bucket da fairness da fila.
// - Nenhuma allowlist de IP hardcoded: checker do
//   stremio-addons, Nuvio, Stremio e AOTV passam pelos mesmos
//   limites, calibrados generosos p/ eles (burst do checker =
//   manifest + catalogo + ~6 stream + meta + legendas).
// - UA vazio/de script (curl, python-requests, headless...) e
//   SINAL, nao bloqueio: aperta os limites pela metade, mas
//   sozinho nunca bloqueia — cliente legitimo com UA estranho
//   continua passando no uso normal.
// - Cooldown progressivo por IP reincidente (v0.9.68, go Davi
//   2026-12-15 22:33; bots ate 4 IPs, meta:429 ate 129/min):
//   1a vez 5 min, reincidencia em 24 h 30 min, depois 2 h
//   (decai apos 24 h sem ofensa). Insistencia pesada durante
//   o bloqueio tambem escala. Vale p/ cooldown-ids,
//   serie-sequencial e rajada de meta. Primeiro tropeco leve.
// - Resposta por rota: stream bloqueado devolve 200 com CARD
//   explicativo (motivo generico em PT + tempo restante +
//   Discord p/ suporte, cacheMaxAge 60) em vez de vazio —
//   usuario legitimo entende a pausa; motivo generico, sem
//   IP nem limites exatos que ensinem a burlar. Player nao
//   mostra erro nem
//   entra em retry storm, e o checker so ve "sem streams" se
//   abusar; manifest/catalog/meta/legenda/logo limitados
//   devolvem 429 + Retry-After (cliente HTTP entende e espera).
// - Maratona legitima nao e punida: proximo episodio a cada
//   ~20-45 min nunca encosta nos tetos; o corte de episodios
//   sequenciais so arma com >12 episodios distintos da mesma
//   serie em 10 min (varredura), e so bloqueia AQUELA serie
//   por 10 min — o resto do catalogo segue normal p/ o IP.
//
// Limites (por IP, token bucket com refill continuo):
//   stream:    burst 30, refill 12/min (1 a cada 5 s)
//   manifest:  burst 120, refill 60/min
//   catalog:   burst 120, refill 60/min (paginacao TV/generos)
//   meta:      burst 60, refill 30/min
//   subtitles: burst 60, refill 30/min
//   logo/landing/subtitle/generico: burst 60, refill 30/min
//   go (v0.9.136, redirecionador assinado): burst 300, refill
//     300/min — play + sondagem do cliente (lista com ~25
//     streams sondadas) + reconexao, NAT domestico folgado;
//     token valido ja e pre-requisito, limite e so anti-abuso
//   ids distintos de stream: >30 em 5 min COM >35 pedidos de
//     stream na janela -> cooldown de stream de 5 min p/ o IP
//     (navegar 25 titulos em 5 min numa casa com NAT nao arma)
//   episodios sequenciais: >12 distintos da mesma serie em
//     10 min (span compativel com sequencia) -> serie bloqueada
//     10 min p/ o IP (insistencia >=20x durante o bloqueio
//     estende +10 min); UA suspeito aperta p/ >8.
// Metricas: linha agregada [bot] 1x/min se houve corte, sem IP.

const crypto = require('node:crypto');

const MIN = 60 * 1000;

const ROUTE_LIMITS = {
  stream: { capacity: 30, refillPerMin: 12 },
  manifest: { capacity: 120, refillPerMin: 60 },
  catalog: { capacity: 120, refillPerMin: 60 },
  meta: { capacity: 60, refillPerMin: 30 },
  subtitles: { capacity: 60, refillPerMin: 30 },
  static: { capacity: 60, refillPerMin: 30 },
  generic: { capacity: 60, refillPerMin: 30 },
  go: { capacity: 300, refillPerMin: 300 },
};

const DISTINCT_WINDOW_MS = 5 * MIN;
const DISTINCT_MAX_IDS = 30;
const DISTINCT_MAX_REQUESTS = 35;
const OFFENSE_DURATIONS_MS = [5 * MIN, 30 * MIN, 120 * MIN];
const OFFENSE_WINDOW_MS = 24 * 60 * MIN; // reincidencia decai
const META_DENIED_WINDOW_MS = 5 * MIN;
const META_DENIED_MAX = 20; // 429s de meta na janela -> cooldown
const INSISTENCE_ESCALATE = 50; // tentativas durante bloqueio
const SEQUENTIAL_WINDOW_MS = 10 * MIN;
const SEQUENTIAL_MAX_EPISODES = 12;
const MAX_IP_STATES = 5000;
const IP_STATE_IDLE_MS = 15 * MIN;

// UA de script/automacao conhecido ou vazio: sinal p/ apertar
// limites, nunca bloqueio sozinho. okhttp/Dart/ExoPlayer e
// navegadores NAO entram (clientes legitimos usam).
const SUSPICIOUS_UA = /^(?:\s*$|curl\/|wget\/|python-requests|python-urllib|aiohttp|httpx|go-http-client|libwww-perl|scrapy|headlesschrome|phantomjs|puppeteer|playwright|selenium|node-fetch|axios\/|okhttp\/3\.|java\/|apache-httpclient)/i;

function ipBucketFromReq(req) {
  const xff = String((req && req.get && req.get('x-forwarded-for')) || '');
  const raw = (xff.split(',')[0] || '').trim() ||
    String((req && (req.ip || (req.socket && req.socket.remoteAddress))) || '');
  if (!raw || raw.length > 64 || !/^[0-9a-fA-F.:]+$/.test(raw)) return null;
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16);
}

function classifyRoute(pathname) {
  if (pathname === '/manifest.json') return { route: 'manifest' };
  if (pathname === '/' || pathname === '/configure' ||
      pathname === '/logo.png' || pathname === '/logo.jpg' ||
      pathname === '/subtitle/pt.vtt') return { route: 'static' };
  let m = /^\/stream\/(movie|series|tv)\/(.+)\.json$/.exec(pathname);
  if (m) {
    let id = m[2];
    try { id = decodeURIComponent(id); } catch { /* id cru */ }
    const ep = /^(tt\d+):(\d+):(\d+)$/.exec(id);
    return {
      route: 'stream', type: m[1], id,
      imdbId: ep ? ep[1] : (/^tt\d+$/.test(id) ? id : null),
      season: ep ? parseInt(ep[2], 10) : null,
      episode: ep ? parseInt(ep[3], 10) : null,
    };
  }
  if (/^\/go\//.test(pathname)) return { route: 'go' };
  if (/^\/catalog\//.test(pathname)) return { route: 'catalog' };
  if (/^\/meta\//.test(pathname)) return { route: 'meta' };
  if (/^\/subtitles\//.test(pathname)) return { route: 'subtitles' };
  return { route: 'generic' };
}

function createAntiBot(opts) {
  const nowFn = (opts && opts.now) || Date.now;
  const states = new Map(); // bucket -> estado por IP
  // Historico de ofensas separado do estado (que expira por
  // ociosidade): nivel progressivo sobrevive ao fim do bloqueio
  // e decai apos 24 h sem nova ofensa.
  const offenses = new Map(); // bucket -> { level, lastAt }
  const metrics = new Map(); // "rota:motivo" -> cortes no minuto
  const metricIps = new Set(); // buckets cortados no minuto
  let metricsTimer = null;

  function countMetric(route, reason, bucket) {
    const key = route + ':' + reason;
    metrics.set(key, (metrics.get(key) || 0) + 1);
    if (bucket) metricIps.add(bucket);
  }

  function flushMetrics() {
    if (!metrics.size) return;
    const parts = [...metrics.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => k + '=' + v);
    console.log('[bot] ultimo minuto: ' + parts.join(' ') +
      ' ips=' + metricIps.size);
    metrics.clear();
    metricIps.clear();
  }

  if (!(opts && opts.noTimer)) {
    metricsTimer = setInterval(flushMetrics, MIN);
    if (metricsTimer.unref) metricsTimer.unref();
  }

  // Registra ofensa e devolve a duracao do bloqueio pelo nivel:
  // 1a 5 min, reincidencia (24 h) 30 min, depois 2 h.
  function registerOffense(bucket, now) {
    let o = offenses.get(bucket);
    if (!o || now - o.lastAt >= OFFENSE_WINDOW_MS) {
      o = { level: 0, lastAt: now };
      if (offenses.size >= MAX_IP_STATES) {
        const target = Math.floor(MAX_IP_STATES * 0.9);
        for (const k of offenses.keys()) {
          if (offenses.size <= target) break;
          offenses.delete(k);
        }
      }
      offenses.set(bucket, o);
    }
    o.level = Math.min(o.level + 1, OFFENSE_DURATIONS_MS.length);
    o.lastAt = now;
    return OFFENSE_DURATIONS_MS[o.level - 1];
  }

  function hasActiveBlock(st, now) {
    if (st.streamCooldownUntil > now || st.metaCooldownUntil > now) return true;
    for (const s of st.series.values()) {
      if (s.blockedUntil > now) return true;
    }
    return false;
  }

  function stateFor(bucket, now) {
    let st = states.get(bucket);
    // Nao expira estado com bloqueio ativo (2 h > janela idle):
    // sem isso, bot que espera 15 min escapava do bloqueio.
    if (st && now - st.lastSeen >= IP_STATE_IDLE_MS &&
        !hasActiveBlock(st, now)) {
      states.delete(bucket);
      st = null;
    }
    if (!st) {
      if (states.size >= MAX_IP_STATES) {
        // Poda os mais antigos (ordem de insercao) — varredura
        // distribuida nao vaza memoria.
        const target = Math.floor(MAX_IP_STATES * 0.9);
        for (const k of states.keys()) {
          if (states.size <= target) break;
          states.delete(k);
        }
      }
      st = {
        lastSeen: now,
        buckets: {}, // rota -> { tokens, last }
        streamIds: new Map(), // id -> ultimo pedido (janela 5 min)
        streamReqAt: [], // timestamps janela 5 min
        series: new Map(), // imdbId -> { eps:Set, firstAt, blockedUntil }
        streamCooldownUntil: 0,
        streamCooldownAttempts: 0,
        metaCooldownUntil: 0,
        metaCooldownAttempts: 0,
        metaDeniedAt: [], // 429s de meta na janela de 5 min
      };
      states.set(bucket, st);
    }
    st.lastSeen = now;
    return st;
  }

  // Token bucket: devolve { ok, retryAfterSec }.
  function takeToken(st, route, factor, now) {
    const limit = ROUTE_LIMITS[route] || ROUTE_LIMITS.generic;
    const capacity = Math.max(1, Math.floor(limit.capacity * factor));
    const refillPerMs = (limit.refillPerMin * factor) / MIN;
    let b = st.buckets[route];
    if (!b) {
      b = { tokens: capacity, last: now };
      st.buckets[route] = b;
    }
    b.tokens = Math.min(capacity, b.tokens + (now - b.last) * refillPerMs);
    b.last = now;
    if (b.tokens >= 1) {
      b.tokens -= 1;
      return { ok: true, retryAfterSec: 0 };
    }
    return {
      ok: false,
      retryAfterSec: Math.max(1, Math.ceil((1 - b.tokens) / refillPerMs / 1000)),
    };
  }

  function pruneStreamWindow(st, now) {
    const cutoff = now - DISTINCT_WINDOW_MS;
    while (st.streamReqAt.length && st.streamReqAt[0] < cutoff) {
      st.streamReqAt.shift();
    }
    for (const [id, at] of st.streamIds) {
      if (at < cutoff) st.streamIds.delete(id);
    }
  }

  // Episodios sequenciais da mesma serie: devolve o fim do
  // bloqueio (epoch ms) se este pedido deve ser cortado, 0 se nao.
  function sequentialCut(st, bucket, info, factor, now) {
    if (!info.imdbId || info.season == null || info.episode == null) {
      return 0;
    }
    let s = st.series.get(info.imdbId);
    if (s && s.blockedUntil > now) {
      // Insistencia durante o bloqueio (>=20 pedidos) escala o
      // nivel progressivo: varredura persistente nao rearma a
      // cada janela; usuario legitimo que tenta poucas vezes
      // nao estende nada.
      s.blockedAttempts = (s.blockedAttempts || 0) + 1;
      if (s.blockedAttempts >= 20) {
        s.blockedUntil = now + registerOffense(bucket, now);
        s.blockedAttempts = 0;
      }
      return s.blockedUntil;
    }
    if (!s || now - s.firstAt >= SEQUENTIAL_WINDOW_MS) {
      s = { eps: new Set(), firstAt: now, blockedUntil: 0 };
      if (st.series.size > 200) st.series.clear();
      st.series.set(info.imdbId, s);
    }
    // Temporada diferente reinicia a contagem da janela.
    if (s.season != null && s.season !== info.season) {
      s.eps.clear();
      s.firstAt = now;
    }
    s.season = info.season;
    s.eps.add(info.episode);
    const allowedEps = factor === 1
      ? SEQUENTIAL_MAX_EPISODES
      : Math.round(SEQUENTIAL_MAX_EPISODES * 2 / 3); // UA suspeito: 8
    if (s.eps.size <= allowedEps) return 0;
    // Sequencial de verdade: span compativel com a contagem
    // (varredura pula alguns, mas nao salta centenas) ou
    // enumeracao massiva de qualquer jeito.
    const eps = [...s.eps];
    const span = Math.max(...eps) - Math.min(...eps) + 1;
    if (span > s.eps.size * 2 && s.eps.size < 20) return 0;
    s.blockedUntil = now + registerOffense(bucket, now);
    s.blockedAttempts = 0;
    return s.blockedUntil;
  }

  function seriesBlocked(st, info, now) {
    if (!info.imdbId) return false;
    const s = st.series.get(info.imdbId);
    return !!(s && s.blockedUntil > now);
  }

  // Tempo restante arredondado p/ cima, legivel: ~28 min, ~1 h 30.
  function formatRemaining(until, now) {
    const mins = Math.max(1, Math.ceil((until - now) / MIN));
    if (mins < 60) return '~' + mins + ' min';
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m ? '~' + h + ' h ' + m + ' min' : '~' + h + ' h';
  }

  // Card explicativo (ideia Davi): motivo generico + tempo
  // restante + Discord. cacheMaxAge curto p/ o tempo nao ficar
  // velho no cliente. Sem IP/limites que ensinem a burlar.
  function blockedStream(res, reason, until, now) {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=60');
    const card = {
      name: '👑 King Cine | Pausa temporária',
      title: '⏸️ Pausa temporária de segurança\n' +
        'Motivo: ' + reason + '\n' +
        '⏳ Tente de novo em ' + formatRemaining(until, now) + '\n' +
        '💬 Achou que foi engano? Fale com a gente no Discord\n' +
        'https://discord.gg/MSRnMBA6Cr',
      externalUrl: 'https://discord.gg/MSRnMBA6Cr',
    };
    return res.status(200).end(JSON.stringify({
      streams: [card], cacheMaxAge: 60,
    }));
  }

  function tooMany(res, retryAfterSec) {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Retry-After', String(retryAfterSec));
    return res.status(429).end(JSON.stringify({
      error: 'rate limited', retryAfter: retryAfterSec,
    }));
  }

  function middleware(req, res, next) {
    const bucket = ipBucketFromReq(req);
    if (!bucket) return next(); // sem IP identificavel: nao pune
    const now = nowFn();
    const pathname = String(req.path || req.url || '').split('?')[0];
    const info = classifyRoute(pathname);
    const ua = String((req.get && req.get('user-agent')) || '');
    const factor = SUSPICIOUS_UA.test(ua) ? 0.5 : 1;
    const st = stateFor(bucket, now);

    if (info.route === 'stream') {
      // Serie bloqueada nao consome token nem conta p/ cooldown
      // global: outro titulo do mesmo IP segue normal.
      if (seriesBlocked(st, info, now)) {
        const until = sequentialCut(st, bucket, info, factor, now);
        countMetric('stream', 'serie-sequencial', bucket);
        return blockedStream(res,
          'muitos episódios da mesma série pedidos em sequência',
          until, now);
      }
      if (st.streamCooldownUntil > now) {
        // Insistencia pesada durante o cooldown escala o nivel.
        st.streamCooldownAttempts += 1;
        if (st.streamCooldownAttempts >= INSISTENCE_ESCALATE) {
          st.streamCooldownUntil = now + registerOffense(bucket, now);
          st.streamCooldownAttempts = 0;
        }
        countMetric('stream', 'cooldown-ids', bucket);
        return blockedStream(res,
          'muitos títulos pedidos em pouco tempo',
          st.streamCooldownUntil, now);
      }
      const token = takeToken(st, 'stream', factor, now);
      if (!token.ok) {
        countMetric('stream', 'token-bucket', bucket);
        return blockedStream(res,
          'muitos pedidos em pouco tempo',
          now + token.retryAfterSec * 1000, now);
      }
      const seqUntil = sequentialCut(st, bucket, info, factor, now);
      if (seqUntil) {
        countMetric('stream', 'serie-sequencial', bucket);
        return blockedStream(res,
          'muitos episódios da mesma série pedidos em sequência',
          seqUntil, now);
      }
      // Rajada de ids distintos: so arma junto com volume alto
      // de pedidos (casa com NAT navegando nao encosta).
      pruneStreamWindow(st, now);
      st.streamReqAt.push(now);
      if (info.id) st.streamIds.set(info.id, now);
      const maxIds = Math.floor(DISTINCT_MAX_IDS * factor);
      const maxReqs = Math.floor(DISTINCT_MAX_REQUESTS * factor);
      if (st.streamIds.size > maxIds && st.streamReqAt.length > maxReqs) {
        st.streamCooldownUntil = now + registerOffense(bucket, now);
        st.streamCooldownAttempts = 0;
        countMetric('stream', 'cooldown-ids', bucket);
        return blockedStream(res,
          'muitos títulos pedidos em pouco tempo',
          st.streamCooldownUntil, now);
      }
      return next();
    }

    // Rajada de meta (129/min nos logs): 429 repetido vira
    // cooldown progressivo de meta p/ o IP, com Retry-After
    // igual ao tempo restante. Outras rotas seguem no bucket.
    if (info.route === 'meta' && st.metaCooldownUntil > now) {
      st.metaCooldownAttempts += 1;
      if (st.metaCooldownAttempts >= INSISTENCE_ESCALATE) {
        st.metaCooldownUntil = now + registerOffense(bucket, now);
        st.metaCooldownAttempts = 0;
      }
      countMetric('meta', 'cooldown', bucket);
      return tooMany(res,
        Math.max(1, Math.ceil((st.metaCooldownUntil - now) / 1000)));
    }
    const token = takeToken(st, info.route, factor, now);
    if (!token.ok) {
      countMetric(info.route, '429', bucket);
      if (info.route === 'meta') {
        const cutoff = now - META_DENIED_WINDOW_MS;
        st.metaDeniedAt = st.metaDeniedAt.filter((t) => t >= cutoff);
        st.metaDeniedAt.push(now);
        if (st.metaDeniedAt.length >= META_DENIED_MAX) {
          st.metaDeniedAt = [];
          st.metaCooldownUntil = now + registerOffense(bucket, now);
          st.metaCooldownAttempts = 0;
          countMetric('meta', 'cooldown', bucket);
          return tooMany(res,
            Math.max(1, Math.ceil((st.metaCooldownUntil - now) / 1000)));
        }
      }
      return tooMany(res, token.retryAfterSec);
    }
    return next();
  }

  return {
    middleware,
    flushMetrics,
    _test: {
      states, offenses, metrics, classifyRoute, formatRemaining,
      ROUTE_LIMITS, DISTINCT_MAX_IDS, SEQUENTIAL_MAX_EPISODES,
    },
  };
}

module.exports = { createAntiBot, classifyRoute, SUSPICIOUS_UA };
