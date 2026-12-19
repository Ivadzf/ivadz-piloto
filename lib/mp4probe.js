// lib/mp4probe.js — qualidade REAL de MP4 direto pela estrutura de
// boxes (stsd VisualSampleEntry), sem ffprobe e sem baixar o moov
// inteiro. Extraído do probe do Homura (v0.9.61) p/ reuso no
// Streamberry DIRECT (v0.9.74): o label da fonte mente (1080p em
// arquivo 1280x720 / 1280x534), a dimensão do stsd não.
//
// Classe de qualidade por largura OU altura (crop scope conta pela
// largura: 1280x536 = 720p, 1920x1036 = 1080p, 960x720 4:3 = 720p).
// Sem dimensão legível -> quality '' (cartão sem qualidade, regra
// sem prova = sem rótulo). Range 4xx/5xx ou corpo não-MP4 -> ok:false
// (descartar); erro de rede/timeout -> ok:false também aqui, quem
// chama decide se mantém a stream sem qualidade.

const probeCache = require('./probecache');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function qualityFromDims(w, h) {
  if (!w || !h) return '';
  if (w >= 3840 || h >= 2160) return '2160p';
  if (w >= 2560 || h >= 1440) return '1440p';
  if (w >= 1920 || h >= 1040) return '1080p'; // 1920x1036 crop = 1080p
  if (w >= 1280 || h >= 700) return '720p'; // 1280x536 scope = 720p
  if (w >= 854 || h >= 460) return '480p';
  if (w >= 640 || h >= 340) return '360p';
  return '240p';
}

// Qualidade pela maior variante de um master HLS (RESOLUTION=w x h).
// Nunca pelo label da fonte. Sem RESOLUTION -> ''.
function qualityFromMaster(text) {
  let best = '';
  let bestScore = -1;
  for (const line of String(text || '').split(/\r?\n/)) {
    const m = /RESOLUTION=(\d+)x(\d+)/.exec(line.trim());
    if (!m) continue;
    const w = Number(m[1]);
    const h = Number(m[2]);
    const score = w * h;
    if (score > bestScore) {
      bestScore = score;
      best = qualityFromDims(w, h);
    }
  }
  return best;
}

async function fetchRange(url, start, end, headers, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs || 4000);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, ...(headers || {}), Range: 'bytes=' + start + '-' + end },
      signal: controller.signal,
    });
    const buf = Buffer.from(await res.arrayBuffer());
    const cr = res.headers.get('content-range') || '';
    const total = cr.includes('/') ? Number(cr.split('/')[1]) : null;
    return {
      status: res.status,
      contentType: res.headers.get('content-type') || '',
      buf,
      total: Number.isFinite(total) ? total : null,
    };
  } finally {
    clearTimeout(timer);
  }
}

function boxAt(buf, off) {
  if (off < 0 || off + 8 > buf.length) return null;
  let size = buf.readUInt32BE(off);
  const type = buf.toString('ascii', off + 4, off + 8);
  let hdr = 8;
  if (size === 1) {
    if (off + 16 > buf.length) return null;
    size = Number(buf.readBigUInt64BE(off + 8));
    hdr = 16;
  } else if (size === 0) {
    size = buf.length - off;
  }
  if (size < hdr) return null;
  return { type, size, hdr, start: off };
}

function dimsInTrakChunk(buf) {
  let i = -1;
  while ((i = buf.indexOf('stsd', i + 1)) >= 0) {
    const entryOff = i + 4 + 4 + 4;
    if (entryOff + 40 > buf.length) continue;
    const etype = buf.toString('ascii', entryOff + 4, entryOff + 8);
    if (['avc1', 'hvc1', 'hev1', 'mp4v', 'av01', 'vp09'].includes(etype)) {
      const w = buf.readUInt16BE(entryOff + 32);
      const h = buf.readUInt16BE(entryOff + 34);
      if (w > 0 && h > 0) return { w, h };
    }
  }
  i = -1;
  while ((i = buf.indexOf('tkhd', i + 1)) >= 0) {
    const start = i - 4;
    if (start < 0) continue;
    const size = buf.readUInt32BE(start);
    if (size >= 32 && start + size <= buf.length) {
      const w = buf.readUInt32BE(start + size - 8) / 65536;
      const h = buf.readUInt32BE(start + size - 4) / 65536;
      if (w > 0 && h > 0) return { w, h };
    }
  }
  return null;
}

// Valida MP4 direto (Range) e mede a qualidade. cacheKey opcional
// guarda a qualidade 24 h (probecache); validação barata continua.
// Devolve { ok, quality, width, height, status }.
async function probeMp4(url, opts) {
  const o = opts || {};
  const cached = o.cacheKey ? probeCache.get(o.cacheKey) : null;
  try {
    const head = await fetchRange(url, 0, 4095, o.headers, o.timeoutMs);
    if (head.status !== 206 && head.status !== 200) {
      return { ok: false, quality: '', status: head.status };
    }
    if (head.buf.length < 12 || head.buf.toString('latin1', 4, 8) !== 'ftyp') {
      return { ok: false, quality: '', status: head.status };
    }
    if (cached) return { ok: true, quality: cached, status: head.status };
    let moovStart = null;
    let off = 0;
    while (off + 8 <= head.buf.length) {
      const b = boxAt(head.buf, off);
      if (!b) break;
      if (b.type === 'moov') { moovStart = off; break; }
      off += b.size;
      if (off >= 4096) { moovStart = off; break; }
    }
    if (moovStart == null) return { ok: true, quality: '', status: head.status };
    let moovBuf = head.buf;
    let moovBase = 0;
    if (moovStart >= 4096) {
      const end = head.total ? Math.min(head.total - 1, moovStart + 4095)
        : moovStart + 4095;
      const m = await fetchRange(url, moovStart, end, o.headers, o.timeoutMs);
      if (m.status !== 206 && m.status !== 200) {
        return { ok: true, quality: '', status: head.status };
      }
      moovBuf = m.buf;
      moovBase = moovStart;
      if (moovBuf.toString('ascii', 4, 8) !== 'moov') {
        return { ok: true, quality: '', status: head.status };
      }
    }
    const moovBox = boxAt(moovBuf, moovStart - moovBase);
    if (!moovBox) return { ok: true, quality: '', status: head.status };
    const moovEnd = moovStart + moovBox.size;
    let childAbs = moovStart + moovBox.hdr;
    for (let guard = 0; guard < 8 && childAbs < moovEnd; guard++) {
      let chunk = moovBuf;
      let chunkBase = moovBase;
      const rel = childAbs - moovBase;
      if (rel < 0 || rel + 2048 > moovBuf.length) {
        const c = await fetchRange(url, childAbs, childAbs + 2047, o.headers, o.timeoutMs);
        if (c.status !== 206 && c.status !== 200) break;
        chunk = c.buf;
        chunkBase = childAbs;
      }
      const b = boxAt(chunk, childAbs - chunkBase);
      if (!b) break;
      if (b.type === 'trak') {
        const dims = dimsInTrakChunk(
          chunk.subarray(childAbs - chunkBase, childAbs - chunkBase + 2048));
        if (dims) {
          const quality = qualityFromDims(dims.w, dims.h);
          if (o.cacheKey && quality) probeCache.set(o.cacheKey, quality);
          return {
            ok: true, quality, width: dims.w, height: dims.h, status: head.status,
          };
        }
      }
      childAbs += b.size;
    }
    return { ok: true, quality: '', status: head.status };
  } catch (err) {
    return { ok: false, quality: '', error: err && err.message ? err.message : String(err) };
  }
}

module.exports = { qualityFromDims, qualityFromMaster, probeMp4 };
