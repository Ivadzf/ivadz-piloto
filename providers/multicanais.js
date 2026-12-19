// Multicanais (multicanais.dk) — TV ao vivo complementar ao
// ZappTV (go do Davi em 2026-12-16; probe na Render 4/4, cross-IP
// provado — APPS-LEVA-2026-12-16-ANALISE.md).
//
// Lista: /canais (HTML, 145 canais, sem categorias na origem —
// categoria interna mapeada por slug pras fileiras PT-BR do
// catálogo). Play: e.ebtv2.lat/<slug> (página ~66 KB) -> playlist
// HLS error.txt sem Referer, segmento TS sem Referer. O hash da
// playlist rotaciona por fetch -> resolve na hora do play, cache
// curto por slug. Breaker: falhas seguidas no e.ebtv2.lat pausam
// a fonte (ZappTV continua sozinho).
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';
const LIST_URL = 'https://multicanais.dk/tvonline/';
const CHANNEL_BASE = 'https://multicanais.dk/canal/';
const PLAYER_BASE = 'https://e.ebtv2.lat/';
const RESOLVE_CACHE_MS = 2 * 60 * 1000;
const BREAKER_FAILS = 5;
const BREAKER_PAUSE_MS = 10 * 60 * 1000;

let fails = 0;
let pausedUntil = 0;
const resolveCache = new Map();
const playerSlugCache = new Map();

function categoriaInterna(rawSlug) {
  const slug = String(rawSlug).replace(/-ao-vivo$/, '').replace(/-/g, '');
  if (/portugal$/.test(slug)) return ['Sports'];
  if (/^afazenda/.test(slug)) return ['A Fazenda'];
  if (/^24h/.test(slug)) {
    return /naruto|dragonball|picapau/.test(slug)
      ? ['24 Horas', 'Cartoons'] : ['24 Horas'];
  }
  if (/^pt-/.test(slug)) return ['Sports']; // bloco Portugal é esporte
  if (/^(espn|premiere|sportv|combate|bandsports|caze|xsports|sportynet|ufcfightpass)/.test(slug)) return ['Sports'];
  if (/^(bandnews|cnnbrasil|globonews)/.test(slug)) return ['News'];
  if (/^(cartoonnetwork|cartoonito|gloob|discoverykids)/.test(slug)) return ['Infantil'];
  if (/^(hbo|telecine|cinemax|megapix|tcm|max\d|disneyplus|primevideo|paramountplus)/.test(slug)) return ['Movies'];
  if (/^(discoverychannel|discoveryscience|discoverytheather|discoveryturbo|discoveryworld|history|animalplanet)/.test(slug)) return ['Documentary'];
  if (/^(foodnetwork|hgtv|masterchef)/.test(slug)) return ['Cooking'];
  if (/^(cultura|aparecida|cancaonova|redevida|tvpaieterno)/.test(slug)) return ['Public'];
  if (/^(globonovelas|tntnovelas|tntseries)/.test(slug)) return ['Series'];
  if (/^mtv/.test(slug)) return ['Music'];
  if (/^(globo|record|band|sbt)/.test(slug)) return ['TV Aberta', 'Regionais'];
  return ['Entertainment'];
}

const decodeEntities = (s) => String(s || '')
  .replace(/&amp;/g, '&').replace(/&#8211;/g, '–')
  .replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").trim();

async function getChannels() {
  const res = await fetch(LIST_URL, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error('multicanais lista HTTP ' + res.status);
  const html = await res.text();
  const channels = [];
  const seen = new Set();
  const re = /<a class="mtv-channel-card" href="https:\/\/multicanais\.dk\/canal\/([a-z0-9-]+)\/"[^>]*><img[^>]*src="([^"]+)"[^>]*alt="Assistir (.*?) ao vivo"/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    const slug = m[1];
    if (seen.has(slug)) continue;
    seen.add(slug);
    channels.push({
      slug,
      name: decodeEntities(m[3]),
      logo: m[2],
      categories: categoriaInterna(slug),
    });
  }
  if (!channels.length) throw new Error('multicanais lista vazia');
  return channels;
}

// Resolve a playlist do canal na hora do play. Devolve URL HLS
// (error.txt) validada ou null. Breaker protege a fila se o
// e.ebtv2.lat cair: 5 falhas seguidas -> pausa de 10 min.
async function resolveStream(slug) {
  const hit = resolveCache.get(slug);
  if (hit && Date.now() - hit.at < RESOLVE_CACHE_MS) return hit.url;
  if (Date.now() < pausedUntil) return null;
  try {
    let playerSlug = playerSlugCache.get(slug);
    if (!playerSlug) {
      const ch = await fetch(CHANNEL_BASE + slug + '/', { headers: { 'User-Agent': UA } });
      if (!ch.ok) throw new Error('canal HTTP ' + ch.status);
      const pm = /(?:[a-z0-9-]+\.)?ebtv2\.lat\/([a-z0-9_]+)/i.exec(await ch.text());
      if (!pm) throw new Error('player slug nao encontrado');
      playerSlug = pm[1];
      if (playerSlugCache.size > 300) playerSlugCache.clear();
      playerSlugCache.set(slug, playerSlug);
    }
    const page = await fetch(PLAYER_BASE + playerSlug, { headers: { 'User-Agent': UA } });
    if (!page.ok) throw new Error('player HTTP ' + page.status);
    const html = await page.text();
    const m = /https?:\/\/[^\s"'<>]+\/error\.txt[^\s"'<>]*/.exec(html);
    if (!m) throw new Error('playlist nao encontrada');
    const url = m[0];
    const check = await fetch(url, {
      headers: { 'User-Agent': UA, Range: 'bytes=0-4095' },
    });
    const text = await check.text().catch(() => '');
    if (!(check.status === 200 || check.status === 206) ||
        !text.trimStart().startsWith('#EXTM3U')) {
      throw new Error('playlist invalida HTTP ' + check.status);
    }
    fails = 0;
    resolveCache.set(slug, { at: Date.now(), url });
    if (resolveCache.size > 300) resolveCache.clear();
    return url;
  } catch (err) {
    fails += 1;
    if (fails >= BREAKER_FAILS) {
      pausedUntil = Date.now() + BREAKER_PAUSE_MS;
      fails = 0;
      console.error('[multicanais] breaker aberto por 10 min: ' +
        (err && err.message ? err.message : err));
    }
    return null;
  }
}

module.exports = { getChannels, resolveStream };
module.exports._test = { categoriaInterna };
