// providers/pomfy.js — provider Pomfy (v0.8.0, 2026-12-06)
//
// Fonte: pomfy.my, catálogo PT-BR (1.047 filmes + 258 séries, TMDB ids,
// sem login/Turnstile no fluxo testado) — investigação completa em
// POMFY-INVESTIGACAO.md. Fluxo provado em Node (CdD e BB 1x1):
//
//   1. GET pomfy.my/api/watch-sources?id=<tmdb>&tipo=filme|serie
//      [&temporada&episodio]
//      -> {mode:"direct"|"choose", sources:[{kind:"byse", label,
//        embedUrl:"https://pomfy-cdn.shop/e/<code>", token}]}
//      - mode "choose" = 2 fontes (byse + flyfile `flyf.lat/embed/<code>`).
//        FLYFILE FORA DO ESCOPO: usar SÓ kind:"byse".
//      - título sem fonte -> 404 {"error":"não encontrado"} -> [].
//   2. Fluxo Byse (lib/byse.js — challenge -> attest -> captcha -> PoW
//      -> verify -> playback -> decrypt) -> master .m3u8 do CDN
//      (edge<N>-<região>-sprintcdn.<id>.com/hls2/...).
//   3. O master é validado (#EXTM3U) e lido p/ áudio/qualidade/legenda:
//      #EXT-X-MEDIA TYPE=AUDIO (pt + outra língua = Dublado; só pt numa
//      série = Dublado; só pt num filme BR = Original) e `lang/por` na URL
//      = Dublado; legenda PT (SUBTITLES, lang pt) vai p/ stream.subtitles.
//   4. O HLS passa pelo proxy do addon (lib/proxy.js, rotas
//      /proxy/pomfy/hls/*): os segmentos do CDN exigem UA de navegador +
//      Referer, e o player do celular não manda nenhum dos dois (lição do
//      FSHD — sem proxy o episódio entra em loop).
//
// O master expira em 15 min (expires_at do playback) — por isso o
// provider roda fresco a cada request (freshJobs), fora do cache de
// 10 min. Nenhuma credencial: a chave ECDSA do attest é gerada por
// request e descartada (lib/byse.js).
//
// RISCOS (server-side, não do código): a dificuldade do PoW hoje é 12
// (<1 s), mas era 16 em 2026-11-10 — a 16 o PoW leva 18–87 s e o
// provider estoura o timeout de 30 s. A dificuldade é lida do captcha
// (nunca hardcodada) e logada; se for >12, lib/byse.js avisa no log.

const { resolveByse } = require('../lib/byse');
const { proxyHlsMasterUrl, proxyHlsFileUrl, isProxiableHlsUrl } = require('../lib/proxy');

const BASE = 'https://pomfy.my';
const POMFY_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const FETCH_TIMEOUT_MS = 10000;

async function fetchTimeout(url, { headers = {}, method = 'GET' } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { headers, method, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// GET JSON; 404 -> null (sem fonte); outro status -> lança.
async function fetchJson(url) {
  const res = await fetchTimeout(url, { headers: { 'User-Agent': POMFY_UA, Accept: 'application/json' } });
  if (res.status === 404) return null;
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} em ${url}: ${text.slice(0, 120)}`);
  let json = null;
  try { json = JSON.parse(text); } catch (_) { /* não-JSON */ }
  if (!json || typeof json !== 'object') throw new Error(`JSON inválido em ${url}`);
  return json;
}

function parseAttrs(s) {
  const out = {};
  const re = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`,]+))/g;
  let m;
  while ((m = re.exec(String(s || '')))) {
    out[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
  }
  return out;
}

// Lê o master: áudios, legendas e alturas das variantes.
function parseMaster(text) {
  const audio = [];
  const subtitles = [];
  const heights = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith('#EXT-X-STREAM-INF:')) {
      const a = parseAttrs(line.slice(18));
      const h = String(a.resolution || '').match(/^(\d+)x(\d+)$/);
      if (h) heights.push(Number(h[2]));
    } else if (line.startsWith('#EXT-X-MEDIA:')) {
      const a = parseAttrs(line.slice(13));
      const entry = {
        type: String(a.type || '').toUpperCase(),
        language: String(a.language || '').toLowerCase(),
        name: a.name || '',
        isDefault: String(a.default || '').toUpperCase() === 'YES',
        uri: a.uri || '',
      };
      if (entry.type === 'AUDIO') audio.push(entry);
      else if (entry.type === 'SUBTITLES') subtitles.push(entry);
    }
  }
  return { audio, subtitles, heights };
}

function normLang(l) {
  const s = String(l || '').toLowerCase().replace(/_/g, '-');
  if (s === 'por' || s === 'pt-br' || s === 'pt') return 'pt';
  if (s === 'eng' || s === 'en-us' || s === 'en') return 'en';
  return s.split('-')[0];
}

// Áudio: pt + outra língua = Dublado; só pt numa série = Dublado;
// só pt num filme BR = Original; `lang/por` na URL do master =
// Dublado; só legenda pt = Legendado; sem trilha declarada (áudio
// muxado, sem lang/por) = Original (o áudio é o original do título —
// é o caso do CdD, filme BR com áudio original PT).
function audioLabel(parsed, masterUrl, mediaType) {
  const langs = [...new Set(parsed.audio.map((a) => normLang(a.language)).filter(Boolean))];
  const hasPt = langs.includes('pt');
  if (hasPt && langs.length > 1) return 'Dublado';
  if (hasPt) return mediaType === 'tv' ? 'Dublado' : 'Original';
  if (/\/lang\/por(?:\/|,)/i.test(masterUrl)) return 'Dublado';
  const subPt = parsed.subtitles.some((s) => normLang(s.language) === 'pt');
  if (subPt) return 'Legendado';
  return 'Original';
}

// Qualidade: o label da fonte ("1080p") primeiro — o height do master
// pode ser 1040 (1920x1040, caso do CdD) e viraria "1040p" sem motivo.
// Depois a maior altura do master, depois o height da fonte.
function qualityLabel(parsed, source) {
  const m = String(source.label || '').match(/(2160|1440|1080|720|480|360|240)p?/i);
  if (m) return m[1] + 'p';
  const maxH = parsed.heights.length ? Math.max(...parsed.heights) : 0;
  if (maxH > 0) return maxH + 'p';
  if (Number(source.height) > 0) return Math.round(Number(source.height)) + 'p';
  return 'Auto';
}

// Legenda PT do master: .vtt/.srt/.ass via proxy (mesmo host do CDN —
// serviável); .m3u8 é playlist de legenda (vai reescrita na variante
// do proxy) e não entra aqui. Se a URL for de outro host, devolve
// direta (a rota /proxy/pomfy/hls/file só aceita o host do CDN).
// `userAgent` é o UA do cliente Android do Byse — o proxy usa ele no
// upstream (o CDN dá 404 com o UA de Windows).
function subtitleEntries(parsed, masterUrl, playerUrl, userAgent) {
  const out = [];
  const seen = new Set();
  const pts = parsed.subtitles.filter((s) => normLang(s.language) === 'pt');
  pts.sort((a, b) => (b.isDefault ? 1 : 0) - (a.isDefault ? 1 : 0));
  for (const s of pts) {
    if (!s.uri) continue;
    let abs;
    try { abs = new URL(s.uri, masterUrl).toString(); } catch (_) { continue; }
    if (seen.has(abs)) continue;
    seen.add(abs);
    let path = '';
    try { path = new URL(abs).pathname.toLowerCase(); } catch (_) { continue; }
    if (path.endsWith('.m3u8')) continue; // playlist — vai na variante do proxy
    if (/\.(vtt|srt|ass)$/.test(path)) {
      // O UA do cliente Android vai junto: o CDN do Pomfy exige esse UA
      // (o de Windows dá 404 no master — provado 2026-12-06).
      out.push({ url: isProxiableHlsUrl(abs, 'pomfy') ? proxyHlsFileUrl(abs, playerUrl, 'pomfy', userAgent) : abs, lang: 'pt' });
    }
  }
  return out;
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  try {
    if (!/^\d+$/.test(String(tmdbId || ''))) return [];
    const isTv = mediaType === 'tv';
    const s = Number(season) || 1;
    const e = Number(episode) || 1;
    const t0 = Date.now();
    const qs = isTv ? `id=${tmdbId}&tipo=serie&temporada=${s}&episodio=${e}` : `id=${tmdbId}&tipo=filme`;
    const ws = await fetchJson(`${BASE}/api/watch-sources?${qs}`);
    if (!ws) return []; // 404 — título sem fonte no Pomfy
    const sources = Array.isArray(ws.sources) ? ws.sources : [];
    // SÓ kind:"byse" — flyfile está fora do escopo (não testado).
    const byse = sources.find((x) => x && x.kind === 'byse' && typeof x.embedUrl === 'string');
    if (!byse) return [];
    const parentPage = `${BASE}/watch/${isTv ? 'serie' : 'filme'}/${tmdbId}`;
    const resolved = await resolveByse(byse.embedUrl, { parentPage, parentOrigin: 'api.pomfy.stream' });
    const candidates = (resolved.sources || []).filter((x) => x && typeof x.url === 'string' && x.url.startsWith('https://'));
    if (!candidates.length) return [];
    candidates.sort((a, b) => (Number(b.height) || 0) - (Number(a.height) || 0));
    const best = candidates[0];
    // Valida o master (com UA do cliente + Referer = embedUrl, os
    // headers que o CDN exige) antes de devolver a stream.
    const masterRes = await fetchTimeout(best.url, { headers: { 'User-Agent': resolved.userAgent, Referer: byse.embedUrl } });
    if (masterRes.status !== 200) return [];
    const masterText = await masterRes.text();
    if (!masterText.startsWith('#EXTM3U')) return [];
    if (!isProxiableHlsUrl(best.url, 'pomfy')) {
      console.warn(`[Pomfy] master fora da allowlist do proxy, descartado: ${best.url.split('?')[0]}`);
      return [];
    }
    const parsed = parseMaster(masterText);
    const audio = audioLabel(parsed, best.url, isTv ? 'tv' : 'movie');
    const quality = qualityLabel(parsed, best);
    let subtitles = subtitleEntries(parsed, best.url, byse.embedUrl, resolved.userAgent);
    if (!subtitles.length && Array.isArray(resolved.tracks)) {
      // Fallback: legendas vindas do playback (raro — o master já
      // traz as #EXT-X-MEDIA de legendas).
      for (const t of resolved.tracks) {
        const kind = String(t.kind || t.type || '').toLowerCase();
        if (!['subtitle', 'subtitles', 'captions', 'caption'].includes(kind)) continue;
        const u = t.file || t.url || t.src;
        if (typeof u !== 'string' || !u) continue;
        const label = String(t.label || t.name || t.language || '').toLowerCase();
        if (!/por|pt/.test(label) && !/pt/.test(String(t.srclang || t.lang || ''))) continue;
        const path = u.split('?')[0].toLowerCase();
        if (path.endsWith('.m3u8') || !/\.(vtt|srt|ass)$/.test(path)) continue;
        subtitles.push({ url: isProxiableHlsUrl(u, 'pomfy') ? proxyHlsFileUrl(u, byse.embedUrl, 'pomfy', resolved.userAgent) : u, lang: 'pt' });
      }
    }
    console.log(`[Pomfy] ${isTv ? 'S' + s + 'E' + e : 'filme'} tmdb=${tmdbId} ${quality} ${audio || 'sem áudio'} ${subtitles.length ? '+ legenda PT' : 'sem legenda'} em ${Date.now() - t0}ms`);
    return [{
      name: 'Pomfy',
      title: audio,
      // O UA do cliente Android vai na URL do proxy: o CDN do Pomfy
      // exige esse UA no master/variante/segmentos (o de Windows dá 404
      // — provado 2026-12-06). O proxy usa ele no upstream.
      url: proxyHlsMasterUrl(best.url, byse.embedUrl, 'pomfy', resolved.userAgent),
      quality,
      headers: { 'User-Agent': resolved.userAgent, Referer: byse.embedUrl },
      ...(subtitles.length ? { subtitles } : {}),
    }];
  } catch (err) {
    console.warn('[Pomfy] erro:', err && err.message ? err.message : err);
    return [];
  }
}

module.exports = { getStreams };
