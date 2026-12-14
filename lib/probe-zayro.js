// Probe temporário ZAYRO (2026-12-14) — remover após veredito.
const B = 'https://zayro.zayroapp.site';
const H = { 'User-Agent': 'Mozilla/5.0' };
async function chain(page) {
  const p = await fetch(page, { headers: H });
  const html = await p.text();
  const m = html.match(/token\\":\\"([^\\"]+)\\"/);
  if (!m) return { page: p.status, token: false };
  const r = await fetch(B + '/api/play?t=' + encodeURIComponent(m[1]),
    { headers: { ...H, Referer: page } });
  const j = await r.json().catch(() => ({}));
  const src = j.sources || [];
  let range = null;
  if (src[0] && src[0].url) {
    const rr = await fetch(src[0].url, { headers: { ...H, Range: 'bytes=0-0' } });
    range = rr.status; await rr.arrayBuffer();
  }
  return { page: p.status, play: r.status, fontes: src.length,
    qualidades: src.map(s => (s.audio || '') + ' ' + (s.quality || '')), range };
}
exports.serveProbeZayro = async (req, res) => {
  const out = {};
  try { out.cdd = await chain(B + '/filmes/cidade-de-deus/assistir'); }
  catch (e) { out.cdd = { erro: e.message }; }
  try { out.bb = await chain(B + '/series/breaking-bad/temporada/1/episodio/1'); }
  catch (e) { out.bb = { erro: e.message }; }
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(out));
};
