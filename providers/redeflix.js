// providers/redeflix.js — RedeFlix REATIVADO (v0.9.131, go Davi
// 2027-01-01 14:37 BRT: "Reativa a Nefrita filmes e séries,
// exceção consciente"; codinome Nefrita, ja no mapa de
// lib/streams.js).
//
// Historico: provider antigo (ofuscado, extrator defaultUrl do
// redeflixapi.store) morreu em 2026-12-08 (redirect + servico
// pago + Turnstile) e ficou desativado com codigo intacto. O
// servico mudou de casa p/ redeflixapi.autos (embed publico
// anunciado gratis, sem conta/pagamento/Turnstile visivel) e a
// sonda + probe de 2027-01-01 provaram a cadeia nova da VPS BR
// e o play inteiro no celular do Davi nos 3 controles (Cidade
// de Deus, Demon Slayer S1E1, Round 6 S1E1). Este arquivo
// substitui o extrator morto pela cadeia do embed atual:
//
//   GET /filme/{tmdb} | /serie/{tmdb}/{s}/{e}
//     -> JSON rf-data: sources.{default,legendado},
//        fast.{default,legendado} (launchTicket uso unico),
//        ticket (fallback)
//   POST /playerkys/source.php {ticket: launchTicket}
//     -> {url, subtitle, subtitleTicket} (MP4 direto)
//   fallback sem fast: POST /playback-resolve.php
//     {ticket, server: variante}
//
// Ticket fresco a cada resolve, nunca logado/commitado; sem
// credencial embutida. Titulo ausente = sources vazio no embed
// (Breaking Bad/Avenida Brasil ausentes na sonda: cobertura de
// serie irregular, filme recente forte) -> zero limpo.
//
// EXCECAO CONSCIENTE (decisao do Davi, nao generaliza): filme
// sai de CDN propria do servico; serie sai de Worker de
// terceiro (mesmo backend visto em outros addons, conta no
// path, URL expira ~3 h). Midia cross-IP sem Referer/cookie
// (provado na sonda + play no celular), zero video pelo nosso
// servidor. Riscos: resolve depende da reputacao do IP (da VM
// deu 403 verificacao humana; da VPS BR passa), servico pago
// com embed gratis pode fechar/gatear sem aviso, endpoint nao
// documentado. Breaker progressivo em 403/429 segura o estrago.
//
// Cartao honesto: qualidade MEDIDA no arquivo (stsd do MP4,
// Range pequeno) e audio pela faixa mdhd medida a cada resolve
// (cache de metadados 24 h por titulo+variante; validacao
// barata do cabecalho continua). Dublado so com faixa por
// medida (por+outra = Dual Audio); sem faixa legivel, vale a
// declaracao default=dublado da documentacao, provada por na
// sonda 3/3. Legendado so com legenda PT provada (faixa de
// texto por ou subtitle externo devolvido); legendado sem
// prova de legenda e audio nao-PT medido vira Original.
// Duracao medida < 180 s = video-aviso/promo, descarta.

const { qualityFromDims } = require('../lib/mp4probe');
const probeCache = require('../lib/probecache');

const BASE = 'https://redeflixapi.autos';
const UA = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Mobile Safari/537.36';
const EMBED_TIMEOUT_MS = 3500;
const RESOLVE_TIMEOUT_MS = 3500;
const PROBE_BUDGET_MS = 4500;
const RANGE_TIMEOUT_MS = 3000;
const MIN_DURATION_S = 180;

// Breaker progressivo 403/429 (verificacao humana por
// reputacao de IP / rate limit): 2 -> 5 -> 15 -> 45 min,
// nivel zera no sucesso fora do breaker. Trip repetido com
// breaker ja aberto (resolves paralelos do mesmo episodio)
// nao escala de novo — v0.9.131 escalou 5->15 em 1 s assim.
let breakerUntil = 0;
let breakerLevel = 0;
const BREAKER_MINS = [2, 5, 15, 45];

function tripBreaker(status, etapa) {
  if (Date.now() < breakerUntil) return;
  breakerLevel = Math.min(breakerLevel + 1, BREAKER_MINS.length);
  const mins = BREAKER_MINS[breakerLevel - 1];
  breakerUntil = Date.now() + mins * 60 * 1000;
  console.log('[RedeFlix] ' + etapa + ' HTTP ' + status +
    ', breaker ' + mins + ' min (nivel ' + breakerLevel + ')');
}

const inflight = new Map();

// Orcamento anti-429 (v0.9.132): na estreia da v0.9.131 o
// resolve tomou 429 apos ~27 sucessos em <1 min sob carga
// real (~50 listas/min) e o breaker trancou a fonte p/ todos.
// Teto de 20 jobs/min (inicio espacado 3 s) + 3 simultaneos,
// fila FIFO com espera maxima de 4,5 s (v0.9.133: 7 s +
// resolve estourava o deadline parcial de 9 s e o resultado
// se perdia no background sob saturacao); quem nao entra devolve
// [] rapido (cache vazio de 2 min no index) em vez de derrubar
// a fonte inteira no rate limit. Subconjunto bem servido >
// lockout global.
const MIN_START_INTERVAL_MS = 3000;
const MAX_CONCURRENT_JOBS = 3;
const QUEUE_WAIT_MS = 4500;
let activeJobs = 0;
let lastStartAt = 0;
const jobQueue = [];

function pumpQueue() {
  while (activeJobs < MAX_CONCURRENT_JOBS && jobQueue.length) {
    const waitMs = lastStartAt + MIN_START_INTERVAL_MS - Date.now();
    if (waitMs > 0) {
      const t = setTimeout(pumpQueue, waitMs);
      if (t.unref) t.unref();
      return;
    }
    const entry = jobQueue.shift();
    if (entry.settled) continue;
    entry.settled = true;
    clearTimeout(entry.timer);
    activeJobs++;
    lastStartAt = Date.now();
    entry.resolve(true);
  }
}

function acquireSlot() {
  return new Promise((resolve) => {
    const entry = { resolve, settled: false, timer: null };
    entry.timer = setTimeout(() => {
      if (entry.settled) return;
      entry.settled = true;
      const i = jobQueue.indexOf(entry);
      if (i >= 0) jobQueue.splice(i, 1);
      resolve(false);
    }, QUEUE_WAIT_MS);
    if (entry.timer.unref) entry.timer.unref();
    jobQueue.push(entry);
    pumpQueue();
  });
}

function releaseSlot() {
  activeJobs = Math.max(0, activeJobs - 1);
  pumpQueue();
}

function parseRfData(html) {
  const m = /id="rf-data"[^>]*>([\s\S]*?)<\/script>/.exec(String(html || ''));
  if (!m) return null;
  try {
    const data = JSON.parse(m[1]);
    return (data && data.props) || null;
  } catch (_) {
    return null;
  }
}

function isPtLang(lang) {
  return /^(por|pob|pt)/i.test(String(lang || ''));
}

// Rotulo do cartao a partir do medido + declaracao.
// meta: {quality, audio:[langs], text:[langs]} (medido, pode
// vir vazio se o probe nao leu). hasExternalSub: subtitle
// externo devolvido pelo resolve.
function labelFor(variant, meta, hasExternalSub) {
  const audio = (meta && meta.audio) || [];
  const text = (meta && meta.text) || [];
  const hasPtAudio = audio.some(isPtLang);
  const hasOtherAudio = audio.some((l) => l && !isPtLang(l) && l !== 'und');
  if (hasPtAudio) return hasOtherAudio ? 'Dual Áudio' : 'Dublado';
  if (audio.length) {
    // Audio medido sem PT: Legendado so com legenda PT provada.
    if (text.some(isPtLang) || hasExternalSub) return 'Legendado';
    return 'Original';
  }
  // Sem faixa legivel: declaracao + prova da sonda p/ o
  // default; legendado sem prova nao ganha rotulo.
  if (variant === 'default') return 'Dublado';
  if (hasExternalSub) return 'Legendado';
  return '';
}

// ---- Probe de metadados do MP4 (Range pequeno, sem baixar) ----
// Le so cabecalhos de box + mvhd/mdhd/hdlr/stsd: dims reais,
// idiomas das faixas de audio/texto e duracao. Chunks de
// 16-32 KB no inicio do moov e de cada trak; o resto e header
// de 16 B (cache de chunks evita repetir pedido).
class RangeReader {
  constructor(url, deadlineAt) {
    this.url = url;
    this.deadlineAt = deadlineAt;
    this.cache = [];
    this.total = null;
  }

  async fetch(start, length) {
    for (const [base, buf] of this.cache) {
      if (base <= start && start + length <= base + buf.length) {
        return buf.subarray(start - base, start - base + length);
      }
    }
    const remaining = this.deadlineAt - Date.now();
    if (remaining <= 0) throw new Error('probe sem orcamento');
    const res = await fetch(this.url, {
      headers: {
        'User-Agent': UA,
        Range: 'bytes=' + start + '-' + (start + length - 1),
      },
      signal: AbortSignal.timeout(Math.min(RANGE_TIMEOUT_MS, remaining)),
    });
    const cr = res.headers.get('content-range') || '';
    if (cr.includes('/')) {
      const total = Number(cr.split('/')[1]);
      if (Number.isFinite(total) && total > 0) this.total = total;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (res.status !== 200 && res.status !== 206) {
      const err = new Error('range HTTP ' + res.status);
      err.status = res.status;
      throw err;
    }
    if (res.status === 200 && start > 0) throw new Error('range ignorado');
    this.cache.push([start, buf]);
    return buf.subarray(0, length);
  }

  headerFrom(raw, off, end) {
    if (!raw || raw.length < 8) return null;
    let size = raw.readUInt32BE(0);
    const type = raw.toString('latin1', 4, 8);
    let hdr = 8;
    if (size === 1) {
      if (raw.length < 16) return null;
      size = Number(raw.readBigUInt64BE(8));
      hdr = 16;
    } else if (size === 0) {
      size = (this.total || end) - off;
    }
    if (!Number.isFinite(size) || size < hdr) return null;
    return { type, off, size, hdr };
  }

  async header(off, end) {
    return this.headerFrom(await this.fetch(off, 16), off, end);
  }

  async *children(start, end) {
    let off = start;
    while (off + 8 <= end) {
      const b = await this.header(off, end);
      if (!b) break;
      yield b;
      off += b.size;
    }
  }
}

function langFromMdhd(buf) {
  const lo = buf[0] === 1 ? 32 : 20;
  if (buf.length < lo + 2) return '';
  const v = buf.readUInt16BE(lo);
  if (!v) return 'und';
  return [0, 1, 2]
    .map((i) => String.fromCharCode(((v >> (10 - 5 * i)) & 31) + 0x60))
    .join('');
}

async function probeMp4Meta(url, cacheKey) {
  const deadlineAt = Date.now() + PROBE_BUDGET_MS;
  const reader = new RangeReader(url, deadlineAt);
  let head;
  try {
    head = await reader.fetch(0, 8192);
  } catch (err) {
    // Midia morta (4xx/5xx no cabecalho) descarta; erro de
    // rede/timeout mantem a stream sem rotulo medido.
    if (err && err.status) return { state: 'dead' };
    return { state: 'unknown', quality: '', audio: [], text: [] };
  }
  if (head.length < 12 || head.toString('latin1', 4, 8) !== 'ftyp') {
    return { state: 'dead' };
  }
  // Metadados cacheados (24 h): validacao barata acima basta.
  const cachedRaw = cacheKey ? probeCache.get(cacheKey) : null;
  if (cachedRaw) {
    try {
      const cached = JSON.parse(cachedRaw);
      if (cached && (cached.quality || (cached.audio || []).length)) {
        return { state: 'ok', ...cached };
      }
    } catch (_) { /* cache ilegivel: mede de novo */ }
  }
  try {
    let moov = null;
    for await (const b of reader.children(0, reader.total || Number.MAX_SAFE_INTEGER)) {
      if (b.type === 'moov') { moov = b; break; }
    }
    if (!moov) return { state: 'unknown', quality: '', audio: [], text: [] };
    await reader.fetch(moov.off, Math.min(moov.size, 32768));
    let duration = null;
    const traks = [];
    let off = moov.off + moov.hdr;
    const moovEnd = moov.off + moov.size;
    while (off + 8 <= moovEnd) {
      // Chunk no offset do filho: se for trak, ja serve p/ parsear.
      const raw = await reader.fetch(off, 16384);
      const b = reader.headerFrom(raw, off, moovEnd);
      if (!b) break;
      if (b.type === 'mvhd') {
        const buf = await reader.fetch(b.off + b.hdr, 32);
        const ver = buf[0];
        const ts = ver === 1 ? buf.readUInt32BE(20) : buf.readUInt32BE(12);
        const dur = ver === 1
          ? Number(buf.readBigUInt64BE(24)) : buf.readUInt32BE(16);
        if (ts > 0 && dur > 0) duration = Math.round((dur / ts) * 10) / 10;
      } else if (b.type === 'trak') {
        traks.push(b);
      }
      off += b.size;
    }
    let dims = null;
    const audio = [];
    const text = [];
    for (const trak of traks) {
      let handler = null;
      let lang = '';
      for await (const mdia of reader.children(trak.off + trak.hdr, trak.off + trak.size)) {
        if (mdia.type !== 'mdia') continue;
        for await (const b of reader.children(mdia.off + mdia.hdr, mdia.off + mdia.size)) {
          if (b.type === 'hdlr') {
            const buf = await reader.fetch(b.off + b.hdr, 12);
            handler = buf.toString('latin1', 8, 12);
          } else if (b.type === 'mdhd') {
            lang = langFromMdhd(await reader.fetch(b.off + b.hdr, 32));
          } else if (b.type === 'minf') {
            if (handler === 'vide' && !dims) {
              for await (const stbl of reader.children(b.off + b.hdr, b.off + b.size)) {
                if (stbl.type !== 'stbl') continue;
                for await (const stsd of reader.children(stbl.off + stbl.hdr, stbl.off + stbl.size)) {
                  if (stsd.type !== 'stsd') continue;
                  const buf = await reader.fetch(stsd.off + stsd.hdr, 64);
                  const etype = buf.toString('latin1', 12, 16);
                  if (['avc1', 'hvc1', 'hev1', 'mp4v', 'av01', 'vp09'].includes(etype)
                      && buf.length >= 44) {
                    const w = buf.readUInt16BE(40);
                    const h = buf.readUInt16BE(42);
                    if (w > 0 && h > 0) dims = { w, h };
                  }
                  break;
                }
                break;
              }
            }
            break;
          }
        }
        break;
      }
      if (handler === 'soun' && lang) audio.push(lang);
      else if (handler && handler !== 'vide' && lang) text.push(lang);
    }
    const meta = {
      quality: dims ? qualityFromDims(dims.w, dims.h) : '',
      audio,
      text,
      duration,
    };
    if (cacheKey && (meta.quality || audio.length)) {
      probeCache.set(cacheKey, JSON.stringify(meta));
    }
    return { state: 'ok', ...meta };
  } catch (_) {
    return { state: 'unknown', quality: '', audio: [], text: [] };
  }
}

// ---- Cadeia embed -> ticket -> resolve ----
async function fetchEmbed(embedUrl) {
  const res = await fetch(embedUrl, {
    headers: { 'User-Agent': UA, Accept: 'text/html' },
    signal: AbortSignal.timeout(EMBED_TIMEOUT_MS),
  });
  if (res.status === 403 || res.status === 429) {
    tripBreaker(res.status, 'embed');
    return null;
  }
  if (!res.ok) return null;
  const html = await res.text();
  const setCookies = typeof res.headers.getSetCookie === 'function'
    ? res.headers.getSetCookie() : [];
  const cookies = setCookies.map((c) => c.split(';')[0]).join('; ');
  return { props: parseRfData(html), cookies };
}

async function resolveVariant(embedUrl, props, variant, cookies) {
  const fast = props.fast && props.fast[variant];
  const headers = {
    'User-Agent': UA,
    Accept: '*/*',
    'Content-Type': 'application/json',
    'X-Requested-With': 'RedeFlixPlayer',
    Origin: BASE,
    Referer: embedUrl,
  };
  if (cookies) headers.Cookie = cookies;
  let url;
  let body;
  if (fast) {
    url = BASE + '/playerkys/source.php';
    body = { ticket: fast };
  } else if (props.ticket) {
    url = BASE + '/playback-resolve.php';
    body = { ticket: props.ticket, server: variant };
  } else {
    return null;
  }
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(RESOLVE_TIMEOUT_MS),
  });
  if (res.status === 403 || res.status === 429) {
    tripBreaker(res.status, 'resolve');
    return null;
  }
  if (!res.ok) return null;
  const data = await res.json().catch(() => null);
  if (!data || !/^https:\/\//.test(data.url || '')) return null;
  return data;
}

async function fetchStreams(tmdbId, mediaType, season, episode) {
  if (Date.now() < breakerUntil) return [];
  const isSeries = mediaType === 'tv' || mediaType === 'series';
  const path = isSeries
    ? '/serie/' + tmdbId + '/' + season + '/' + episode
    : '/filme/' + tmdbId;
  const embedUrl = BASE + path;
  const t0 = Date.now();
  let embed;
  try {
    embed = await fetchEmbed(embedUrl);
  } catch (_) {
    return [];
  }
  if (!embed || !embed.props) return [];
  const { props, cookies } = embed;
  const sources = (props.sources && typeof props.sources === 'object'
    && !Array.isArray(props.sources)) ? props.sources : {};
  const variants = ['default', 'legendado'].filter((v) => sources[v]);
  if (!variants.length) {
    if (Date.now() >= breakerUntil) breakerLevel = 0; // ausencia limpa
    return [];
  }
  const settled = await Promise.all(variants.map(async (variant) => {
    let data;
    try {
      data = await resolveVariant(embedUrl, props, variant, cookies);
    } catch (_) {
      return null;
    }
    if (!data) return null;
    const cacheKey = 'redeflix:' + (isSeries ? 'series' : 'movie') + ':'
      + tmdbId + ':' + (season || '') + ':' + (episode || '') + ':' + variant;
    const meta = await probeMp4Meta(data.url, cacheKey);
    if (meta.state === 'dead') return null;
    if (meta.duration && meta.duration < MIN_DURATION_S) return null;
    const subtitle = (typeof data.subtitle === 'string'
      && /^https:\/\//.test(data.subtitle)) ? data.subtitle : null;
    const label = labelFor(variant, meta, !!subtitle);
    const stream = {
      name: 'RedeFlix',
      title: label,
      url: data.url,
      quality: meta.quality || '',
      headers: { 'User-Agent': UA },
    };
    if (subtitle && label === 'Legendado') {
      stream.subtitles = [{ url: subtitle, language: 'pob' }];
    }
    return stream;
  }));
  // Variantes com mesmo rotulo+qualidade (ex.: default e
  // legendado ambos Original 720p medidos) viram um cartao so.
  const seen = new Set();
  const streams = settled.filter(Boolean).filter((s) => {
    const k = s.title + '|' + s.quality;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  if (streams.length) {
    if (Date.now() >= breakerUntil) breakerLevel = 0;
    console.log('[RedeFlix] ' + path + ' '
      + streams.map((s) => (s.title || 'sem rotulo') + ' ' + (s.quality || '?')).join(' | ')
      + ' (' + (Date.now() - t0) + 'ms)');
  }
  return streams;
}

async function getStreams(tmdbId, mediaType, season, episode) {
  if (!tmdbId || !/^\d+$/.test(String(tmdbId))) return [];
  const isSeries = mediaType === 'tv' || mediaType === 'series';
  if (isSeries && (!season || !episode)) return [];
  const key = (isSeries ? 'series' : 'movie') + ':' + tmdbId
    + ':' + (season || '') + ':' + (episode || '');
  if (inflight.has(key)) return inflight.get(key);
  const job = (async () => {
    if (Date.now() < breakerUntil) return [];
    const got = await acquireSlot();
    if (!got) return [];
    try {
      return await fetchStreams(tmdbId, mediaType, season, episode);
    } finally {
      releaseSlot();
    }
  })().catch(() => []);
  inflight.set(key, job);
  try {
    return await job;
  } finally {
    inflight.delete(key);
  }
}

module.exports = { getStreams };
module.exports._test = { parseRfData, labelFor, langFromMdhd };
