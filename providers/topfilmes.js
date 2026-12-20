const { normalizeNumerals, titleVariants } = require('../lib/numerals');
// TopFilmes (topfilmes.biz) — filmes em PT-BR (Dublado + Legendado),
// MP4 direto, sem login, sem captcha, sem credencial.
// Ver BRUNOSOARES-FORK-ANALISE.md §1 (prova ponta a ponta, CdD).
//
// Cadeia (provada ao vivo, Cidade de Deus):
//   1. Busca: GET /busca?q=<título> -> cartão <div class="filme"> com
//      /assistir/<slug>, título e ano.
//   2. Ficha: GET /assistir/<slug> -> <div class="links_dub"> e
//      <div class="links_leg"> com <a href="/player/<slug>?player=N">
//      (a aba Legendado pode não existir — CdD só tem Dublado; a aba
//      Legendado comentada no HTML é descartada antes do parse).
//   3. Player: GET /player/<slug>?player=<n> -> <source src="//topfilmes.biz/direct/...?expires=..."
//      type="video/mp4" size="720"> — a qualidade vem do size.
//   4. A URL /direct/... responde 302 p/ o MediaFire; seguindo o
//      redirect, o HEAD com Range volta 206 video/mp4 (o player segue
//      o 302 sozinho — ExoPlayer/libmpv seguem redirect).
//   5. Validação: HEAD com Range (fetch segue o redirect) tem que
//      voltar 200/206 com content-type video/* — senão a stream é
//      descartada. Erro de rede no probe NÃO descarta (o link vem da
//      página do player do próprio site).
//
// Fresco por request (fora do cache de 10 min, como WatchPlay/FSHD/
// FilmeFlix/Pomfy/TopFlix): a URL direta tem ?expires= e expira.
// Por isso o provider precisa entrar no freshJobs do index.js.
// NÃO é o topflix2.cyou encerrado nem a rede SuperflixAPI/WarezCDN —
// outro site, MP4 direto, sem __siteplay.
//
// Limitação conhecida (igual ao TopFlix/FilmeFlix): a busca é por
// título PT-BR — sem TMDB_API_KEY o título chega em inglês pelo
// Cinemeta ("City of God") e a busca não acha; com a chave, funciona.

const BASE = 'https://topfilmes.biz';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const FETCH_TIMEOUT_MS = 10000;
const PROBE_TIMEOUT_MS = 8000;

async function fetchTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs || FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { signal: controller.signal, ...options });
  } finally {
    clearTimeout(timer);
  }
}

// Normaliza título p/ comparar: minúsculas, sem acento, só [a-z0-9 ].
// "Cidade de Deus" == "cidade de deus".
function normalizeTitle(s) { return normalizeNumerals(normalizeTitleRaw(s)); }
function normalizeTitleRaw(s) {
  return String(s || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// Extrai os cartões da busca: {slug, title, year} por filme.
// <div class="filme"><a href="/assistir/<slug>">...<div class="title">
// <título></div><div class="year">2002</div>
function parseSearchResults(html) {
  const out = [];
  const re = /<div class="filme">\s*<a href="(\/assistir\/[^"]+)"[^>]*>[\s\S]*?<div class="title">([^<]+)<\/div>\s*<div class="year">(\d{4})<\/div>/g;
  let m;
  while ((m = re.exec(String(html || ''))) !== null) {
    out.push({ slug: m[1].replace(/^\/assistir\//, ''), title: m[2].trim(), year: Number(m[3]) || null });
  }
  return out;
}

// Links de player de uma aba (<div class="links_dub"> ou links_leg).
// O HTML comentado (<!-- ... -->) é removido antes: a aba Legendado
// comentada traz um embed do YouTube, não um /player — sem remover,
// o parse pegaria o link errado.
function parsePlayerLinks(html, cls) {
  const clean = String(html || '').replace(/<!--[\s\S]*?-->/g, '');
  const divRe = new RegExp('<div class="' + cls + '">([\\s\\S]*?)<\\/div>', 'i');
  const m = divRe.exec(clean);
  if (!m) return [];
  const links = [];
  const aRe = /<a\s+href="(\/player\/[^"?]+\?player=\d+)"[^>]*>([^<]*)<\/a>/gi;
  let a;
  while ((a = aRe.exec(m[1])) !== null) {
    links.push({ path: a[1], label: (a[2] || '').trim() });
  }
  return links;
}

// <source> MP4 da página do player: {url, quality}.
// <source src="//topfilmes.biz/direct/...?expires=..." type="video/mp4" size="720" />
function parseSources(html) {
  const out = [];
  const tagRe = /<source\b[^>]*>/gi;
  let t;
  while ((t = tagRe.exec(String(html || ''))) !== null) {
    const tag = t[0];
    if (!/type="video\/mp4"/i.test(tag)) continue;
    const src = tag.match(/src="([^"]+)"/i);
    if (!src || !src[1]) continue;
    let url = src[1].trim();
    if (url.startsWith('//')) url = 'https:' + url;
    if (!/^https?:\/\//i.test(url)) continue;
    const size = tag.match(/size="(\d+)"/i);
    out.push({ url, quality: size ? size[1] + 'p' : 'Auto' });
  }
  return out;
}

// HEAD com Range (o fetch segue o 302 p/ o MediaFire): 200/206 com
// content-type video/* = URL viva. Falha definitiva (4xx/5xx ou
// content-type não-vídeo) descarta a stream; erro de rede/timeout
// NÃO descarta (o link veio do player do próprio site).
async function probeMp4(url, referer) {
  try {
    const res = await fetchTimeout(url, {
      method: 'HEAD',
      headers: { 'User-Agent': UA, Referer: referer, Range: 'bytes=0-1023' },
    }, PROBE_TIMEOUT_MS);
    if (res.status >= 400) return false;
    if (res.status !== 200 && res.status !== 206) return false;
    const ct = res.headers.get('content-type') || '';
    if (ct && !/^video\//i.test(ct)) return false;
    return true;
  } catch (err) {
    console.error('[TopFilmes] probe falhou (mantendo stream):', err && err.message ? err.message : err);
    return true;
  }
}

// Resolve UM player (uma opção dub ou leg): {url, quality} ou null.
async function resolvePlayer(playerPath, pageUrl) {
  const res = await fetchTimeout(BASE + playerPath, {
    headers: { 'User-Agent': UA, Referer: pageUrl },
  });
  const html = await res.text();
  if (!res.ok) throw new Error(`player HTTP ${res.status}`);
  const sources = parseSources(html);
  if (!sources.length) return null;
  return sources[0];
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  // Filmes só: o site é catálogo de filmes, sem séries.
  if (mediaType === 'tv') return [];
  try {
    const title = info && typeof info.title === 'string' ? info.title.trim() : '';
    const year = info && info.year ? Number(info.year) : null;
    if (!title) return [];
    const t0 = Date.now();
    // 1. Busca por título.
    const want = normalizeTitle(title);
    let hit = null;
    for (const q of titleVariants(title)) {
      const sres = await fetchTimeout(BASE + '/busca?q=' + encodeURIComponent(q), {
        headers: { 'User-Agent': UA, Referer: BASE + '/' },
      });
      const searchHtml = await sres.text();
      if (!sres.ok) throw new Error(`busca HTTP ${sres.status}`);
      const results = parseSearchResults(searchHtml);
      hit = results.find((r) => normalizeTitle(r.title) === want && year && r.year === Number(year)) ||
        results.find((r) => normalizeTitle(r.title) === want);
      if (hit) break;
    }
    if (!hit) return [];
    // 2. Ficha -> links de player das abas Dublado e Legendado.
    const pageUrl = BASE + '/assistir/' + hit.slug;
    const pres = await fetchTimeout(pageUrl, {
      headers: { 'User-Agent': UA, Referer: BASE + '/' },
    });
    const pageHtml = await pres.text();
    if (!pres.ok) throw new Error(`ficha HTTP ${pres.status}`);
    const tabs = [
      { audio: 'Dublado', links: parsePlayerLinks(pageHtml, 'links_dub') },
      { audio: 'Legendado', links: parsePlayerLinks(pageHtml, 'links_leg') },
    ];
    // 3. Cada player -> <source> MP4 (em paralelo, dub primeiro).
    const resolved = [];
    for (const tab of tabs) {
      for (const link of tab.links) {
        try {
          const src = await resolvePlayer(link.path, pageUrl);
          if (src) resolved.push({ ...src, audio: tab.audio });
        } catch (err) {
          console.error(`[TopFilmes] player ${link.path} falhou:`, err && err.message ? err.message : err);
        }
      }
    }
    if (!resolved.length) return [];
    // Dedupe: se dub e leg devolverem a MESMA URL, fica só o Dublado.
    const seen = new Set();
    const uniq = resolved.filter((r) => {
      if (seen.has(r.url)) return false;
      seen.add(r.url);
      return true;
    });
    // 4. Valida cada MP4 com HEAD Range (em paralelo).
    const probed = await Promise.all(uniq.map(async (r) => {
      const ok = await probeMp4(r.url, pageUrl);
      if (!ok) return null;
      const stream = {
        name: 'TopFilmes',
        title: r.audio,
        url: r.url,
        quality: r.quality,
        headers: { 'User-Agent': UA, Referer: pageUrl },
      };
      console.log(`[TopFilmes] filme ${hit.slug} ${r.audio} ${r.quality} em ${Date.now() - t0}ms`);
      return stream;
    }));
    return probed.filter(Boolean);
  } catch (error) {
    console.error('[TopFilmes] Erro:', error && error.message ? error.message : error);
    return [];
  }
}

module.exports = { getStreams };

// Exportado só para testes em Node (não usado pelo addon).
module.exports._test = { normalizeTitle, parseSearchResults, parsePlayerLinks, parseSources };
