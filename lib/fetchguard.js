// lib/fetchguard.js — teto de memória dos fetches dos providers (v0.9.29).
//
// Problema (OOM na Render mesmo após a v0.9.27): o timeout do job era
// só Promise.race — ele NÃO cancela o provider. Quem estourava os 12 s
// continuava rodando como zumbi (fetch pendurado, corpo baixando,
// DOM/JSON na mão) enquanto o semáforo já tinha liberado a vaga p/ a
// próxima lista. Sob uso real os zumbis empilham sem limite: o
// semáforo limita listas, não zumbis. PrimeFlix/CineAgora/EmbedMovies/
// WatchPlay nem AbortController tinham; os outros têm timeout POR
// FETCH (8–10 s), mas a cadeia (busca -> ficha -> player -> master)
// pode passar dos 12 s do job e seguir viva depois dele.
//
// Correção sem tocar nos providers (todos usam o fetch global):
// 1. Deadline real por job: o handler roda cada provider dentro de um
//    contexto (AsyncLocalStorage) com um AbortSignal que dispara no
//    teto do job. Este guard combina esse sinal com o sinal que o
//    provider já passa (AbortSignal.any) — no deadline, TODOS os
//    fetches do job morrem, inclusive os de retry/fallback que o
//    provider tentaria depois (nascem já abortados). O handler também
//    aborta ao fim do job: corpo não lido (ex.: probe que só olha
//    status/url) não fica segurando socket/buffer.
// 2. Teto de corpo lido: text()/json()/arrayBuffer()/blob() leem no
//    máximo MAX_BODY_BYTES e cancelam o resto. Nenhuma ficha/JSON/
//    playlist legítima chega perto disso; o que passa é acidente —
//    ex.: probe com Range de 64 KB num servidor que ignora o Range e
//    devolve o segmento/MP4 inteiro p/ o arrayBuffer() (RedeCanais-
//    Builders aceita 200 e lia tudo: um filme inteiro na memória e
//    na banda). Com Range no pedido, o teto é o fim do Range pedido:
//    o probe recebe exatamente os bytes que pediu.
// Fora de contexto (landing, /proxy se um dia remontar) o fetch passa
// intacto: vídeo pelo proxy não pode ter teto de corpo nem deadline
// de job.

const { AsyncLocalStorage } = require('node:async_hooks');

const MAX_BODY_BYTES = 4 * 1024 * 1024; // ficha/JSON/playlist legítima << isso
const als = new AsyncLocalStorage();
let installed = false;

function runWithSignal(signal, fn) {
  return als.run({ signal }, fn);
}

function headerValue(headers, name) {
  if (!headers) return null;
  try {
    if (typeof headers.get === 'function') return headers.get(name);
    if (Array.isArray(headers)) {
      for (const [k, v] of headers) if (String(k).toLowerCase() === name) return v;
      return null;
    }
    for (const k of Object.keys(headers)) {
      if (k.toLowerCase() === name) return headers[k];
    }
  } catch (_) { /* header exótico: sem teto de Range */ }
  return null;
}

// Teto de leitura deste pedido: o menor entre MAX_BODY_BYTES e o fim
// do Range pedido (bytes=0-65535 -> 65536). Sem Range, MAX_BODY_BYTES.
function bodyCap(input, init) {
  const range = headerValue(init && init.headers, 'range') ||
    (input && typeof input === 'object' ? headerValue(input.headers, 'range') : null);
  const m = /bytes=(\d+)-(\d+)/i.exec(String(range || ''));
  if (m) {
    const wanted = Number(m[2]) - Number(m[1]) + 1;
    if (wanted > 0) return Math.min(MAX_BODY_BYTES, wanted);
  }
  return MAX_BODY_BYTES;
}

async function readCapped(res, cap) {
  if (!res.body) return Buffer.alloc(0);
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || !value.length) continue;
      if (total + value.length > cap) {
        const keep = cap - total;
        if (keep > 0) chunks.push(Buffer.from(value.subarray(0, keep)));
        total = cap;
        try { await reader.cancel(); } catch (_) { /* já abortado */ }
        break;
      }
      chunks.push(Buffer.from(value));
      total += value.length;
    }
  } finally {
    try { reader.releaseLock(); } catch (_) { /* noop */ }
  }
  return Buffer.concat(chunks, total);
}

function wrapResponse(res, cap) {
  let used = false;
  const take = async () => {
    if (used) throw new TypeError('Body already used');
    used = true;
    return readCapped(res, cap);
  };
  const overrides = {
    text: async () => {
      const buf = await take();
      const ct = (res.headers && res.headers.get('content-type')) || '';
      const charset = (/charset=([^;]+)/i.exec(ct) || [])[1];
      try {
        return new TextDecoder(charset ? charset.trim() : 'utf-8').decode(buf);
      } catch (_) {
        return buf.toString('utf8');
      }
    },
    json: async () => JSON.parse(await overrides.text()),
    arrayBuffer: async () => {
      const buf = await take();
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    },
    blob: async () => new Blob([await take()], {
      type: (res.headers && res.headers.get('content-type')) || '',
    }),
  };
  return new Proxy(res, {
    get(target, prop) {
      if (Object.prototype.hasOwnProperty.call(overrides, prop)) return overrides[prop];
      const value = Reflect.get(target, prop, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

function installFetchGuard() {
  if (installed || typeof globalThis.fetch !== 'function') return;
  installed = true;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async function guardedFetch(input, init) {
    const ctx = als.getStore();
    if (!ctx || !ctx.signal) return originalFetch(input, init);
    const opts = Object.assign({}, init);
    const own = opts.signal ||
      (input && typeof input === 'object' ? input.signal : null);
    if (own && own !== ctx.signal && typeof AbortSignal.any === 'function') {
      opts.signal = AbortSignal.any([ctx.signal, own]);
    } else {
      opts.signal = ctx.signal;
    }
    const cap = bodyCap(input, init);
    const res = await originalFetch(input, opts);
    return wrapResponse(res, cap);
  };
}

module.exports = { installFetchGuard, runWithSignal, MAX_BODY_BYTES };
