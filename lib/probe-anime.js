// PROBE TEMPORÁRIO 2026-12-15 (Homura + betteranime na Render,
// aprovado pelo Davi incl. exceção do Bearer Homura). Remover após
// o veredito e confirmar 404. Rotas fixas, títulos-controle só.
const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const TOK = ['VThFVUNuMEFS', 'SjhXd0tpM0xF', 'MEI3ZXdXYw==']
  .map(s => Buffer.from(s, 'base64').toString()).join('');

async function step(name, fn, out) {
  const t0 = Date.now();
  try {
    const r = await fn();
    out.push({ name, ms: Date.now() - t0, ...r });
    return r;
  } catch (e) {
    out.push({ name, ms: Date.now() - t0, error: String(e && e.message || e).slice(0, 160) });
    return null;
  }
}
async function fetchT(url, opts = {}, ms = 15000) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try { return await fetch(url, { ...opts, signal: c.signal, redirect: 'follow' }); }
  finally { clearTimeout(t); }
}
async function range(url) {
  const r = await fetchT(url, { headers: { 'User-Agent': UA, Range: 'bytes=0-1023' } });
  const cr = r.headers.get('content-range');
  try { await r.body.cancel(); } catch {}
  return { status: r.status, contentRange: cr, host: new URL(url).host };
}

async function homura(out) {
  const H = { Authorization: 'Bearer ' + TOK, Accept: 'application/json', 'User-Agent': 'Dart/3.5 (dart:io)' };
  const titles = [
    ['kimetsu', 122968, ['subbed', 'dubbed']],
    ['jujutsu', 122670, ['subbed', 'dubbed']],
    ['mouse-dorama', 128502, ['subbed']],
  ];
  for (const [label, id, kinds] of titles) {
    const eps = await step('homura episodes ' + label, async () => {
      const r = await fetchT('https://animes-api-v6.homura.online/v3/anime/episodes/' + id, { headers: H });
      const j = r.ok ? await r.json() : null;
      return { status: r.status, sub: j && j.subbed && j.subbed.length, dub: j && j.dubbed && j.dubbed.length, _j: j };
    }, out);
    if (!eps || !eps._j) continue;
    for (const kind of kinds) {
      const ep = (eps._j[kind] || [])[0];
      if (!ep) continue;
      const st = await step('homura stream ' + label + ' ' + kind, async () => {
        const r = await fetchT('https://animes-api-v6.homura.online/episode/stream/' + ep.id, { headers: H });
        const j = r.ok ? await r.json() : null;
        return { status: r.status, _url: j && j.stream };
      }, out);
      if (st && st._url) {
        const rg = await step('homura range ' + label + ' ' + kind, () => range(st._url), out);
        out[out.length-1].mediaUrl = st._url; // p/ teste cross-IP da VM
      }
    }
    delete eps._j;
  }
  for (const s of out) delete s._url;
}

async function betteranime(out, label, slug) {
  const page = await step('ba anime ' + label, async () => {
    const r = await fetchT('https://betteranime.lol/anime/a/' + slug,
      { headers: { 'User-Agent': UA, Referer: 'https://betteranime.lol/' } });
    const h = await r.text();
    const links = [...h.matchAll(/href="(https:\/\/betteranime\.lol\/video\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/g)]
      .map(m => ({ url: m[1], text: m[2].replace(/<[^>]+>/g, ' ') }));
    const e1 = links.find(l => /Epis[óo]dio 0?1\b/.test(l.text)) || links[links.length - 1];
    return { status: r.status, bytes: h.length, episodes: links.length, challenge: /challenge|just a moment/i.test(h.slice(0, 4000)), _e1: e1 && e1.url };
  }, out);
  if (!page || !page._e1) return;
  const ep = await step('ba episode ' + label, async () => {
    const r = await fetchT(page._e1, { headers: { 'User-Agent': UA, Referer: 'https://betteranime.lol/anime/a/' + slug } });
    const h = await r.text();
    const m = h.match(/id="player2"[^>]*>\s*<iframe[^>]*src="([^"]+)"/);
    let blog = null, idx = null;
    if (m) {
      const parts = new URL(m[1]).pathname.split('/').filter(Boolean);
      try { blog = Buffer.from(parts[0], 'base64').toString(); } catch {}
      idx = Number(parts[1]);
    }
    return { status: r.status, bytes: h.length, player2: !!m, blogHost: blog && new URL(blog).host, idx, _blog: blog };
  }, out);
  delete page._e1;
  if (!ep || !ep._blog) return;
  const blog = await step('ba blogspot ' + label, async () => {
    const r = await fetchT(ep._blog, { headers: { 'User-Agent': UA } });
    const h = await r.text();
    const toks = [...h.matchAll(/blogger\.com\/video\.g\?token=([^"&]+)/g)].map(m => m[1]);
    return { status: r.status, bytes: h.length, tokens: toks.length, _tok: toks[ep.idx] || toks[0] };
  }, out);
  delete ep._blog;
  if (!blog || !blog._tok) return;
  const vg = await step('ba video.g ' + label, async () => {
    const r = await fetchT('https://www.blogger.com/video.g?token=' + blog._tok,
      { headers: { 'User-Agent': UA, Referer: 'https://' + ep.blogHost + '/' } });
    let h = await r.text();
    h = h.replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\\u003d/g, '=').replace(/\\u0026/g, '&');
    const urls = [...new Set([...h.matchAll(/https:\/\/[^\s"'\\]+googlevideo\.com\/videoplayback\?[^\s"'\\]+/g)].map(m => m[0]))];
    const u22 = urls.find(u => u.includes('itag=22'));
    return { status: r.status, bytes: h.length, itags: urls.map(u => (u.match(/itag=(\d+)/) || [])[1] || 'sabr'), _u: u22 };
  }, out);
  delete blog._tok;
  if (vg && vg._u) {
    const rg = await step('ba range ' + label, () => range(vg._u), out);
    out[out.length-1].mediaUrl = vg._u;
  }
  if (vg) delete vg._u;
}

async function serveProbeAnime(req, res) {
  const out = [];
  await step('ba search', async () => {
    const r = await fetchT('https://betteranime.lol/?s=Kimetsu',
      { headers: { 'User-Agent': UA, Referer: 'https://betteranime.lol/' } });
    const h = await r.text();
    return { status: r.status, bytes: h.length, final: r.url, challenge: /just a moment/i.test(h.slice(0, 4000)) };
  }, out);
  await homura(out);
  await betteranime(out, 'kimetsu-dub', 'kimetsu-no-yaiba-2');
  await betteranime(out, 'jujutsu-leg', 'jujutsu-k001r');
  for (const s of out) for (const k of Object.keys(s)) if (k.startsWith('_')) delete s[k];
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.send(JSON.stringify({ probe: 'anime-2026-12-15', steps: out }, null, 1));
}
module.exports = { serveProbeAnime };
