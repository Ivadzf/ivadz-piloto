'use strict';
// PROBE TEMPORÁRIA (2026-12-14) — bikiniflix.xyz source1. Autorizada
// pelo Davi só pra provar: IP da Render passa na regra Cloudflare+
// Referer, token não é preso a IP, e onde o Referer é exigido.
// NÃO é provider: remover esta rota (e este arquivo) depois da decisão.
// Ver SITES-EN-LEVA2-ANALISE.md.
const https = require('node:https');

const UA = 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';
const REFERER = 'https://bikiniflix.xyz/';
const BASE = 'https://media.bikiniflix.xyz';

const TITLES = [
  { key: 'duna2', label: 'Duna 2 (filme)', path: '/source1/movie/693134', title: 'Dune: Part Two', year: 2024 },
  { key: 'oppenheimer', label: 'Oppenheimer (filme)', path: '/source1/movie/872585', title: 'Oppenheimer', year: 2023 },
  { key: 'bb-s01e01', label: 'Breaking Bad T1E1', path: '/source1/tv/1396/1/1', title: 'Breaking Bad', year: 2008 },
];

function httpsGet(url, headers, timeoutMs = 60000) {
  return new Promise(resolve => {
    const t0 = Date.now();
    const req = https.get(url, { headers: { 'User-Agent': UA, ...headers }, timeout: timeoutMs }, res => {
      const chunks = [];
      let size = 0;
      res.on('data', c => { size += c.length; if (size <= 2 * 1024 * 1024) chunks.push(c); });
      res.on('end', () => resolve({
        status: res.statusCode, ms: Date.now() - t0,
        text: Buffer.concat(chunks).toString('utf8'),
        contentType: res.headers['content-type'] || null, bytes: size,
      }));
    });
    req.on('timeout', () => { req.destroy(); resolve({ status: 0, ms: Date.now() - t0, text: '', error: 'timeout' }); });
    req.on('error', e => resolve({ status: 0, ms: Date.now() - t0, text: '', error: e.message }));
  });
}

const abs = u => (u && u.startsWith('http') ? u : BASE + u);

async function probeTitle(t) {
  const out = { key: t.key, label: t.label };
  const url = BASE + t.path + '?format=png&title=' + encodeURIComponent(t.title) + '&year=' + t.year;
  const r = await httpsGet(url, { Referer: REFERER });
  out.resolve = { status: r.status, ms: r.ms, error: r.error || null };
  if (r.status !== 200) { out.resolve.bodyHead = r.text.slice(0, 200); return out; }
  let j;
  try { j = JSON.parse(r.text); } catch (e) { out.resolve.parseError = e.message; return out; }
  out.masterUrl = abs(j.url);
  out.captions = (j.captions || []).map(c => ({ label: c.label, language: c.language, url: abs(c.url) }));
  out.hasPtCaption = out.captions.some(c => /^(pt|por|pob)/i.test(c.language || c.label || ''));

  const master = await httpsGet(out.masterUrl, { Referer: REFERER }, 30000);
  out.masterComReferer = { status: master.status, ms: master.ms, error: master.error || null };
  const masterSem = await httpsGet(out.masterUrl, {}, 30000);
  out.masterSemReferer = { status: masterSem.status, ms: masterSem.ms };

  if (master.status === 200) {
    out.audios = master.text.split('\n')
      .filter(l => l.startsWith('#EXT-X-MEDIA:TYPE=AUDIO'))
      .map(l => ({
        name: (l.match(/NAME="([^"]+)"/) || [])[1] || null,
        language: (l.match(/LANGUAGE="([^"]+)"/) || [])[1] || null,
      }));
    out.hasPtAudio = out.audios.some(a => /portug/i.test(a.name) || /^(pt|por|pob)$/i.test(a.language || ''));
    const variants = [];
    const lines = master.text.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(/#EXT-X-STREAM-INF:.*RESOLUTION=(\d+)x(\d+)/);
      if (m) {
        const uri = (lines[i + 1] || '').trim();
        const codecs = (lines[i].match(/CODECS="([^"]+)"/) || [])[1] || null;
        variants.push({ width: +m[1], height: +m[2], codecs, url: abs(uri) });
      }
    }
    out.variants = variants.map(v => ({ resolution: v.width + 'x' + v.height, codecs: v.codecs }));
    const pick = variants.filter(v => v.height <= 1080).sort((a, b) => b.height - a.height)[0] || variants[0];
    if (pick) {
      out.variantTestada = pick.width + 'x' + pick.height;
      out.variantUrl = pick.url;
      const v = await httpsGet(pick.url, { Referer: REFERER }, 30000);
      out.variantComReferer = { status: v.status, ms: v.ms };
      const vSem = await httpsGet(pick.url, {}, 30000);
      out.variantSemReferer = { status: vSem.status, ms: vSem.ms };
      if (v.status === 200) {
        const segLine = v.text.split('\n').map(s => s.trim()).find(s => s && !s.startsWith('#'));
        const mapM = v.text.match(/#EXT-X-MAP:URI="([^"]+)"/);
        out.initSegment = mapM ? abs(mapM[1]) : null;
        if (segLine) {
          out.firstSegmentUrl = abs(segLine);
          const seg = await httpsGet(out.firstSegmentUrl, { Referer: REFERER, Range: 'bytes=0-1023' }, 30000);
          out.segmentComReferer = { status: seg.status, ms: seg.ms, contentType: seg.contentType, bytes: seg.bytes };
          const segSem = await httpsGet(out.firstSegmentUrl, { Range: 'bytes=0-1023' }, 30000);
          out.segmentSemReferer = { status: segSem.status, ms: segSem.ms };
        }
      }
    }
  }
  const cap = out.captions[0];
  if (cap) {
    const c = await httpsGet(cap.url, { Referer: REFERER }, 30000);
    out.captionComReferer = { status: c.status, ms: c.ms, head: c.text.slice(0, 60) };
    const cSem = await httpsGet(cap.url, {}, 30000);
    out.captionSemReferer = { status: cSem.status, ms: cSem.ms };
  }
  return out;
}

async function serveProbeBikini(req, res) {
  const t0 = Date.now();
  const results = await Promise.all(TITLES.map(t =>
    probeTitle(t).catch(e => ({ key: t.key, label: t.label, fatal: String(e && e.message || e) }))));
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify({
    probe: 'bikiniflix-source1', at: new Date().toISOString(),
    totalMs: Date.now() - t0, referer: REFERER, results,
  }, null, 2));
}

module.exports = { serveProbeBikini };
