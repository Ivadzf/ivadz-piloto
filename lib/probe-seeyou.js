// Probe temporário SeeYou (2026-12-14) — REMOVER após veredito.
// Rota fixa, títulos fixos, só status/contagens (sem URL/token).
const API = 'https://api.seeyou.tube';
const H = { Origin: 'https://seeyou.tube', 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0' };
const TITLES = [
  ['filme CdD', '02880cdd-53e6-43dc-8455-83a9156e8108'],
  ['serie BB', '1d5a2dc0-07c6-4140-8cad-cb0350dd979e'],
  ['anime DemonSlayer', '62dad9b8-8dec-4e30-bc96-f90a3b995d5a'],
];
async function post(path, body) {
  const r = await fetch(API + path, { method: 'POST', headers: H, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  const text = await r.text();
  let json = null; try { json = JSON.parse(text); } catch {}
  return { status: r.status, json, bytes: text.length };
}
async function rangeCheck(url) {
  if (!url || !/^https?:\/\//.test(url)) return null;
  try {
    const r = await fetch(url, { headers: { Range: 'bytes=0-0', 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(15000) });
    const host = new URL(r.url).host;
    const ct = r.headers.get('content-type');
    try { await r.body.cancel(); } catch {}
    return { status: r.status, host, ct };
  } catch (e) { return { error: String(e && e.message || e).slice(0, 80) }; }
}
function mediaUrls(playerIds) {
  const urls = [];
  for (const [k, v] of Object.entries(playerIds || {})) {
    if (typeof v === 'string' && /^https?:\/\//.test(v)) urls.push([k, v]);
    else if (v && typeof v === 'object') {
      for (const u of Object.values(v)) if (typeof u === 'string' && /^https?:\/\//.test(u)) urls.push([k, u]);
    }
  }
  return urls;
}
async function probeTitle([label, id]) {
  const out = { label };
  try {
    const { status, json } = await post('/v2/services/content-media', { id, tz: 'America/Sao_Paulo', locale: 'pt-BR' });
    out.contentMedia = status;
    if (json) {
      out.locked = json.locked; out.region = json.region || null;
      const urls = mediaUrls(json.player_ids);
      if (json.video_url) urls.push(['video_url', json.video_url]);
      out.servers = urls.map(([k]) => k);
      const eps = Object.values(json.episodes || {});
      out.episodes = eps.length;
      out.episodesWithMedia = eps.filter((e) => mediaUrls(e.player_ids).length || e.video_url).length;
      if (urls.length) out.mediaRange = await rangeCheck(urls[0][1]);
      else if (out.episodesWithMedia) {
        const ep = eps.find((e) => mediaUrls(e.player_ids).length || e.video_url);
        const us = mediaUrls(ep.player_ids);
        out.episodeServers = us.map(([k]) => k);
        out.mediaRange = await rangeCheck(us[0] ? us[0][1] : ep.video_url);
        if (us[1]) out.mediaRange2 = await rangeCheck(us[1][1]);
      }
    }
  } catch (e) { out.error = String(e && e.message || e).slice(0, 120); }
  return out;
}
async function probeTv() {
  const out = { label: 'tv' };
  try {
    const list = await post('/v2/data', { kind: 'table', name: 'live_events', method: 'GET', params: [['select', 'id,title,category,status'], ['limit', '5']], prefer: '' });
    out.list = list.status;
    const rows = (list.json && list.json.data) || [];
    out.channelsSample = rows.length;
    if (rows.length) {
      out.channel = rows[0].title;
      const play = await post('/v2/services/nixrelay', { action: 'play', id: rows[0].id });
      out.play = play.status;
      const j = play.json || {};
      out.playKeys = Object.keys(j).slice(0, 12);
      out.playError = (j.error && (j.error.message || j.error.code)) || j.code || null;
      const url = j.url || j.stream_url || j.play_url || (j.data && j.data.url);
      if (url) out.mediaRange = await rangeCheck(url);
    }
  } catch (e) { out.error = String(e && e.message || e).slice(0, 120); }
  return out;
}
async function serveProbe(req, res) {
  const results = [];
  for (const t of TITLES) results.push(await probeTitle(t));
  results.push(await probeTv());
  res.json({ probe: 'seeyou', at: new Date().toISOString(), results });
}
module.exports = { serveProbe };
