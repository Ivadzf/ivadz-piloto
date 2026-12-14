// providers/zayro.js — provider ZAYRO (v0.9.47, 2026-12-14)
//
// Fonte: zayro.zayroapp.site (catálogo Next.js do app ZAYRO,
// sem login). Cobertura 18/23 e probe na Render aprovados em
// 2026-12-14 (ZAYRO-VIDIWAVE-ANALISE.md): filmes 1080p dublado
// (+legendado quando há), séries/anime/dorama 720p, MP4 direto
// Wasabi S3 pré-assinado (1 h), Range 206 sem Referer.
//
//   1. GET /busca?q=<título> — casamento por slug EXATO do título
//      (PT, original como fallback) na seção do tipo: filmes p/
//      filme; series/animes/doramas/novelas p/ série. Busca traz
//      homônimos (Matrix Reloaded, Dexter Pecado Original), por
//      isso slug exato, nunca prefixo.
//   2. Página /filmes/<slug>/assistir ou
//      /<seção>/<slug>/temporada/<S>/episodio/<E> traz token
//      assinado de curta duração no SSR.
//   3. GET /api/play?t=<token> com Referer da página (403 sem)
//      -> sources[] {quality, audio dub/sub, url MP4 1 h}.
//
// Turnstile: o site prevê 412 -> challenge Cloudflare. NUNCA
// resolver: 412 lança transitório (não cacheia vazio) e o
// provider volta sozinho quando o IP sair da mira. TTL 30 min
// (URL expira em 1 h). Sem casamento/404 = [] legítimo.

const BASE = 'https://zayro.zayroapp.site';
const TIMEOUT_MS = 8000;
const UA = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';

async function fetchText(url, referer) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const headers = { 'User-Agent': UA };
    if (referer) headers.Referer = referer;
    const res = await fetch(url, { headers, signal: controller.signal });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error('ZAYRO HTTP ' + res.status);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

function slugify(s) {
  return String(s || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function slugVariants(info) {
  const out = new Set();
  for (const t of [info.title, info.originalTitle]) {
    const s = String(t || '').trim();
    if (!s) continue;
    out.add(slugify(s));
    if (s.includes(':')) out.add(slugify(s.split(':')[0]));
    // "Demon Slayer: Kimetsu no Yaiba" também casa slug completo;
    // título com subtítulo às vezes indexa só a 1ª parte e vice-versa.
  }
  return [...out].filter(Boolean);
}

async function findSlug(info, sections) {
  const slugs = slugVariants(info);
  if (!slugs.length) return null;
  const queries = [...new Set([info.title, info.originalTitle]
    .map((t) => String(t || '').trim()).filter(Boolean))];
  for (const query of queries) {
    const html = await fetchText(BASE + '/busca?q=' + encodeURIComponent(query));
    if (!html) continue;
    const found = new Set();
    const re = /href="\/(filmes|series|animes|doramas|novelas)\/([^"/]+)"/g;
    let m;
    while ((m = re.exec(html))) {
      if (sections.includes(m[1])) found.add(m[1] + '/' + m[2]);
    }
    for (const slug of slugs) {
      for (const section of sections) {
        if (found.has(section + '/' + slug)) return { section, slug };
      }
    }
  }
  return null;
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  if (!info || !info.title) return [];
  let pagePath;
  if (mediaType === 'movie') {
    const hit = await findSlug(info, ['filmes']);
    if (!hit) return [];
    pagePath = '/filmes/' + hit.slug + '/assistir';
  } else if (mediaType === 'tv' && season && episode) {
    const hit = await findSlug(info, ['series', 'animes', 'doramas', 'novelas']);
    if (!hit) return [];
    pagePath = '/' + hit.section + '/' + hit.slug +
      '/temporada/' + season + '/episodio/' + episode;
  } else {
    return [];
  }

  const pageUrl = BASE + pagePath;
  const html = await fetchText(pageUrl);
  if (!html) return [];
  const tm = /token\\":\\"([A-Za-z0-9._-]+)/.exec(html) ||
    /"token":"([A-Za-z0-9._-]+)"/.exec(html);
  if (!tm) return [];

  const body = await fetchText(
    BASE + '/api/play?t=' + encodeURIComponent(tm[1]), pageUrl);
  if (!body) return [];
  let json;
  try { json = JSON.parse(body); } catch { return []; }

  const seen = new Set();
  const out = [];
  for (const s of (json && json.sources) || []) {
    if (!s || !s.url || !/^https?:\/\//.test(s.url)) continue;
    if (seen.has(s.url)) continue;
    const audio = s.audio === 'dub' ? 'Dublado'
      : s.audio === 'sub' ? 'Legendado' : null;
    if (!audio) continue;
    seen.add(s.url);
    const q = String(s.quality || '').match(/(\d{3,4}p)/i);
    out.push({
      title: audio,
      url: s.url,
      quality: q ? q[1] : (mediaType === 'movie' ? '1080p' : '720p'),
    });
  }
  return out;
}

module.exports = { getStreams };
