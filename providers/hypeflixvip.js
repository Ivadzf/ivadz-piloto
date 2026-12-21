const { normalizeNumerals, titleVariants } = require('../lib/numerals');
// HypeFlix VIP (hypeflixtube.com; era hypeflixvip.com, que hoje redireciona p/ ca — v0.9.74) — filmes em PT-BR, HLS com áudio PT
// via FirePlayer/vaiquecol. Ver HYPEFLIX-REDEFLIX-LEVA.md §2 e TESTE.md
// (probe rodada 4, 2026-12-08).
//
// Cadeia (provada no celular do Davi e na probe rodada 4 do BeamUp,
// 2026-12-08 17:49, 1.482 ms, tudo 200):
//   1. Busca: GET /?s=<título PT-BR> -> cartão do filme
//      (/filmes/<slug>/) com título + ano.
//   2. Página do título -> iframe estático vaiquecol.com/embed2/<imdb>
//      (ex.: CdD -> vaiquecol.com/embed2/tt0317248).
//   3. GET do embed (UA navegador + Referer da página do título +
//      cookies da sessão) -> HTML empacotado (Dean Edwards packer);
//      o ID do FirePlayer é o PRIMEIRO hash de 32 hex no HTML cru
//      (ex.: CdD -> 900245b439fc98341ca28d3323241e7d). Mesma extração
//      da probe (lib/probe.js, rodada 4).
//   4. POST /player/index.php?data=<ID>&do=getVideo (corpo
//      form-urlencoded hash=<ID> + r=<URL do título>, headers UA +
//      Referer do embed + X-Requested-With: XMLHttpRequest) ->
//      JSON {hls:true, securedLink} (master .m3u8 assinado).
//   5. GET do master (UA + Referer do embed) -> #EXTM3U com faixa de
//      áudio LANGUAGE="por" (CdD: 1.257 bytes).
//   6. HLS pelo proxy do addon (lib/proxy.js, provider
//      'hypeflixvip', host vaiquecol.com, paths /cdn/hls/ e /hls/),
//      como o FSHD/Pomfy — o player do celular não manda Referer/UA
//      nos segmentos.
// NÃO é torrent (HLS; os trackers WebTorrent da config do player são
// fallback).
//
// Fresco por request (fora do cache de 10 min, como WatchPlay/FSHD/
// FilmeFlix/Pomfy/TopFlix): o securedLink é uma URL assinada
// (vaiquecol.com/cdn/hls/<hash>/master.m3u8?md5=...&expires=...)
// que expira em ~2 h. A URL assinada NUNCA vai p/ log nem p/ cache —
// só o host e o expires aparecem no log, como na probe.
//
// SÉRIES (v0.9.88, go do Davi 2026-12-21): embed direto por TMDB
// vaiquecol.com/embed2/<tmdb>-<temporada>-<episódio> com Referer
// plenoflu.com/tvshow/<tmdb>/<t>/<e> (cadeia provada da VPS BR no
// recheck pobreflix.vin; da VM o embed dá 403 WAF mesmo com
// Referer). Sem busca no site. Cobertura parcial: BB S1E1, Round 6
// S1E1 e Ruptura S1E1 OK (dual por+eng, 480p); Dexter: Ressurreição
// T2E1, GoT, Stranger Things e The Boys S1E1 = "Vídeo indisponível
// neste canal" no getVideo -> []. Master/variante/segmento plain
// 200/206 sem Referer (segmento .html disfarçado, magic TS 0x47).
//
// RESOLUÇÃO DO TÍTULO — O QUE É PROVADO E O QUE NÃO É:
//   - PROVADO: a página do título existe em /filmes/<slug>/ e traz o
//     iframe vaiquecol (probe rodada 4: /filmes/cidade-de-deus/ 200,
//     iframe achado; rodada 1: data-post 78935).
//   - NÃO PROVADO: o HTML da BUSCA do vip — da VM o site dá
//     Cloudflare 403 total, então a página de resultados nunca foi
//     vista. O padrão `/?s=` é o da busca padrão do WordPress e foi
//     provado na instalação irmã hypeflix.club (mesmo tema DooPlay:
//     /?s=cidade+de+deus acha /filmes/cidade-de-deus/ — ver
//     HYPEFLIX-REDEFLIX-LEVA.md §1), e o parser abaixo é tolerante
//     (qualquer âncora p/ /filmes/<slug>/, com o título dentro da
//     âncora ou num <h3> logo depois). Se a busca não devolver
//     cartão usável, cai no FALLBACK DE SLUG: slugify do título
//     PT-BR -> GET /filmes/<slug>/ direto, validado pelo iframe
//     (página 404 do WordPress sem iframe -> []).
//   - Mesma limitação do TopFlix/FilmeFlix/DoramaOnline: a busca é
//     por título PT-BR — sem TMDB_API_KEY o título chega em inglês
//     pelo Cinemeta ("City of God") e a busca não acha; com a chave,
//     funciona.

const { qualityFromMaster } = require('../lib/mp4probe');

const BASE = 'https://www.hypeflixtube.com';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const FETCH_TIMEOUT_MS = 10000;

async function fetchTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs || FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { signal: controller.signal, ...options });
  } finally {
    clearTimeout(timer);
  }
}

// O fetch do Node não tem jar de cookies: coleta manual (mesmo padrão
// da probe). Devolve só os pares nome=valor dos Set-Cookie (sem
// atributos), prontos p/ o header Cookie da próxima chamada. Valores
// nunca vão p/ log.
function parseSetCookie(response) {
  try {
    const raw = typeof response.headers.getSetCookie === 'function'
      ? response.headers.getSetCookie()
      : [];
    return (raw || []).map((c) => String(c).split(';')[0].trim()).filter(Boolean);
  } catch (_) {
    return [];
  }
}

function cookieHeaderValue(cookies) {
  return (cookies || []).filter(Boolean).join('; ');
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

// Slug do título PT-BR p/ o fallback: "Cidade de Deus" ->
// "cidade-de-deus"; "O Auto da Compadecida" ->
// "o-auto-da-compadecida".
function slugifyTitle(s) {
  return String(s || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// Extrai os resultados da busca: {url, title, year, slug} por cartão.
// Tolerante de propósito: o HTML da busca do vip NUNCA foi visto
// (VM 403) — o parser aceita qualquer âncora p/ /filmes/<slug>/:
// o título é o texto dentro da âncora (caso DooPlay clássico:
// <h3><a href=".../filmes/<slug>/">Título</a></h3>) ou, se a âncora
// só embrulhar a imagem do pôster, o <h3> nos ~800 caracteres
// seguintes; o ano é o primeiro (19|20)NN no texto da âncora ou no
// trecho seguinte. Links sem slug (menu "/filmes/", paginação
// "/filmes/page/2/") caem no match por título e não passam.
function parseSearchResults(html) {
  const out = [];
  const seen = new Set();
  const src = String(html || '');
  const re = /<a\b[^>]*href=(["'])((?:https?:\/\/[^"']+)?\/filmes\/[a-z0-9-]+\/?)\1[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(src)) !== null) {
    let url;
    try {
      url = new URL(m[2], BASE).toString();
    } catch (_) {
      continue;
    }
    const slug = url.match(/\/filmes\/([a-z0-9-]+)\/?$/i)?.[1];
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    const inner = m[3].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    let title = inner;
    // O ano quase sempre vem DEPOIS do </a> (<span>2002</span> no
    // cartão), então o trecho seguinte é lido nos dois casos —
    // título dentro da âncora ou no <h3> depois dela.
    const after = src.slice(re.lastIndex, re.lastIndex + 800);
    if (!title) {
      const h3 = /<h3[^>]*>([^<]+)<\/h3>/i.exec(after);
      if (h3) title = h3[1].trim();
    }
    const yearSrc = inner + ' ' + after;
    const y = yearSrc.match(/\b((?:19|20)\d{2})\b/);
    out.push({ url, title: title || slug.replace(/-/g, ' '), year: y ? Number(y[1]) : null, slug });
  }
  return out;
}

// Extrai o src do iframe estático do vaiquecol do HTML da página do
// título (ex.: vaiquecol.com/embed2/tt0317248). Mesma regex da probe
// (lib/probe.js). Devolve a URL absoluta ou null. O src pode vir
// protocol-relative (//...) ou relativo — o `new URL(src, BASE)`
// normaliza os dois casos.
function extractEmbedIframe(html) {
  const s = String(html || '');
  const m = /<iframe[^>]+src=["']([^"']*vaiquecol\.com\/embed2\/[A-Za-z0-9]+)["']/i.exec(s);
  if (!m) return null;
  try {
    return new URL(m[1], BASE).toString();
  } catch (_) {
    return null;
  }
}

// Extrai o ID do FirePlayer do HTML do embed — o HTML vem empacotado
// (Dean Edwards packer), então o nome `FirePlayer` só aparece depois
// de desempacotar; no HTML cru o ID está na tabela do packer. Por
// isso a extração busca o primeiro hash de 32 hex no HTML cru, e não
// `FirePlayer("<32 hex>", ...)`. Mesma lógica da probe (rodada 4):
// validado no celular do Davi em 2026-12-08 — o HTML cru do embed
// (16.659 bytes) contém exatamente UM hash de 32 hex —
// `900245b439fc98341ca28d3323241e7d` — que é o ID. Devolve
// { id, hex32Count } (nº de hashes distintos de 32 hex achados).
function extractFireplayerId(html) {
  const s = String(html || '');
  const all = s.match(/[0-9a-f]{32}/g) || [];
  const distinct = [...new Set(all)];
  return { id: distinct[0] || null, hex32Count: distinct.length };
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
  return { audio, subtitles, heights, raw: String(text || '') };
}

function normLang(l) {
  const s = String(l || '').toLowerCase().replace(/_/g, '-');
  if (s === 'por' || s === 'pt-br' || s === 'pt') return 'pt';
  if (s === 'eng' || s === 'en-us' || s === 'en') return 'en';
  return s.split('-')[0];
}

// Áudio: faixa LANGUAGE="por" no master -> Dublado (o site é
// dublado-first; o master do CdD provado na probe traz só a faixa
// por). Sem faixa por: legenda PT no master -> Legendado; sem
// nenhuma das duas -> Original (nunca inventar idioma).
function audioLabel(parsed, originalLanguage) {
  const langs = [...new Set(parsed.audio.map((a) => normLang(a.language)).filter(Boolean))];
  if (langs.includes('pt') && langs.length > 1) return 'dual';
  if (langs.includes('pt')) return originalLanguage === 'pt' ? 'Original' : 'Dublado';
  if (parsed.subtitles.some((s) => normLang(s.language) === 'pt')) return 'Legendado';
  return 'Original';
}

// Qualidade: maior variante do master (classe 1280x536 = 720p;
// controles VPS 2026-12-19: 854x480). Sem RESOLUTION -> ''.
function qualityLabel(parsed) {
  return qualityFromMaster(parsed.raw || '');
}

// Legenda PT do master: .vtt/.srt/.ass DIRETA (v0.9.74 — /proxy
// desmontado). .m3u8 e playlist de legenda, nao entra aqui.
function subtitleEntries(parsed, masterUrl) {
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
    if (/\.(vtt|srt|ass)$/.test(path)) out.push({ url: abs, lang: 'pt' });
  }
  return out;
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  try {
    const isSeries = mediaType === 'tv';
    if (isSeries && (!tmdbId || !season || !episode)) return [];
    const title = info && typeof info.title === 'string' ? info.title.trim() : '';
    const year = info && info.year ? Number(info.year) : null;
    if (!isSeries && !title) return [];
    const t0 = Date.now();
    // Cookie jar POR HOST (v0.9.74): o cookie starstruck_* do
    // hypeflixtube NAO pode vazar p/ o vaiquecol (cross-domain),
    // nem o fireplayer_player do embed p/ o site. Cada host so
    // recebe os cookies que ele mesmo setou (res.url final).
    const jar = new Map(); // host -> [pares nome=valor]
    const storeCookies = (res) => {
      let host = '';
      try { host = new URL(res.url).host; } catch (_) { return; }
      const pairs = parseSetCookie(res);
      if (!host || !pairs.length) return;
      const arr = jar.get(host) || [];
      for (const pair of pairs) {
        const name = pair.split('=')[0];
        const i = arr.findIndex((x) => x.split('=')[0] === name);
        if (i >= 0) arr[i] = pair; else arr.push(pair);
      }
      jar.set(host, arr);
    };
    const headers = (url, extra) => {
      const h = { 'User-Agent': UA, ...(extra || {}) };
      let host = '';
      try { host = new URL(url).host; } catch (_) { /* sem cookie */ }
      const c = cookieHeaderValue(jar.get(host) || []);
      if (c) h.Cookie = c;
      return h;
    };

    // Série: embed direto por TMDB, sem busca/página do título.
    let seriesEmbedUrl = null;
    let seriesReferer = null;
    if (isSeries) {
      seriesEmbedUrl = 'https://vaiquecol.com/embed2/' + tmdbId + '-' + season + '-' + episode;
      seriesReferer = 'https://plenoflu.com/tvshow/' + tmdbId + '/' + season + '/' + episode;
    }
    // 1. Busca por título PT-BR (/?s= do WordPress — padrão provado
    // na instalação irmã hypeflix.club; o HTML da busca do vip
    // nunca foi visto ao vivo).
    let titleUrl = seriesReferer;
    if (!isSeries) try {
      const want = normalizeTitle(title);
      for (const q of titleVariants(title)) {
        const sres = await fetchTimeout(BASE + '/?s=' + encodeURIComponent(q), {
          headers: { 'User-Agent': UA, Referer: BASE + '/' },
        });
        const searchHtml = await sres.text();
        storeCookies(sres);
        if (!sres.ok) continue;
        const results = parseSearchResults(searchHtml);
        const hit = results.find((r) => normalizeTitle(r.title) === want && year && r.year === Number(year)) ||
          results.find((r) => normalizeTitle(r.title) === want);
        if (hit) { titleUrl = hit.url; break; }
      }
    } catch (err) {
      console.error('[HypeFlixVIP] busca falhou:', err && err.message ? err.message : err);
    }

    // 1b. Fallback de slug: /filmes/<slug-do-título>/ direto. A
    // validação é o iframe (passo 2) — página 404 do WordPress
    // sem iframe -> [].
    if (!isSeries && !titleUrl) {
      const slug = slugifyTitle(title);
      if (!slug) return [];
      titleUrl = BASE + '/filmes/' + slug + '/';
    }

    // 2. Página do título -> iframe do vaiquecol (filme); série usa
    // o embed direto.
    let embedUrl = seriesEmbedUrl;
    if (!isSeries) {
      const page = await fetchTimeout(titleUrl, { headers: headers(titleUrl, { Referer: BASE + '/' }) });
      const pageHtml = await page.text();
      storeCookies(page);
      if (!page.ok) return [];
      embedUrl = extractEmbedIframe(pageHtml);
      if (!embedUrl) return [];
    }

    // 3. Embed -> ID do FirePlayer (primeiro 32-hex no HTML cru).
    const em = await fetchTimeout(embedUrl, { headers: headers(embedUrl, { Referer: titleUrl }) });
    const embedHtml = await em.text();
    storeCookies(em);
    if (!em.ok) return [];
    const { id: fireplayerId, hex32Count } = extractFireplayerId(embedHtml);
    if (!fireplayerId) {
      console.error(`[HypeFlixVIP] embed sem ID do FirePlayer (hex32Count=${hex32Count})`);
      return [];
    }

    // 4. getVideo -> JSON com securedLink (master .m3u8 assinado).
    let getVideoUrl;
    try {
      getVideoUrl = new URL('/player/index.php?data=' + fireplayerId + '&do=getVideo', embedUrl).toString();
    } catch (_) {
      return [];
    }
    const gv = await fetchTimeout(getVideoUrl, {
      method: 'POST',
      headers: headers(getVideoUrl, {
        Referer: embedUrl,
        'X-Requested-With': 'XMLHttpRequest',
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      }),
      body: 'hash=' + encodeURIComponent(fireplayerId) + '&r=' + encodeURIComponent(titleUrl),
    });
    const gvText = await gv.text();
    if (!gv.ok) return [];
    let securedLink = null;
    let gvHls = null;
    try {
      const data = JSON.parse(gvText);
      if (data && typeof data.securedLink === 'string' && data.securedLink) securedLink = data.securedLink;
      if (data && typeof data.hls === 'boolean') gvHls = data.hls;
    } catch (_) {
      return [];
    }
    if (!securedLink || gvHls === false) return [];

    // 5. Valida o master (#EXTM3U) antes de devolver a stream.
    const mres = await fetchTimeout(securedLink, { headers: headers(securedLink, { Referer: embedUrl }) });
    const masterText = await mres.text();
    if (!mres.ok || !masterText.startsWith('#EXTM3U')) return [];
    const parsed = parseMaster(masterText);
    const audio = audioLabel(parsed, info && info.originalLanguage);
    const quality = qualityLabel(parsed);
    const subtitles = subtitleEntries(parsed, securedLink);
    // Log sem a URL assinada: só host + expires (número), como na probe.
    let expires = null;
    try {
      const exp = new URL(securedLink).searchParams.get('expires');
      if (exp && /^\d+$/.test(exp)) expires = exp;
    } catch (_) { /* sem expires */ }
    console.log(`[HypeFlixVIP] ${isSeries ? 'serie' : 'filme'} tmdb=${tmdbId} ${quality} ${audio}${subtitles.length ? ' + legenda PT' : ''} hls=${gvHls} expires=${expires || '?'} em ${Date.now() - t0}ms`);
    return [{
      name: 'HypeFlixVIP',
      title: audio,
      // Master DIRETO (v0.9.14, corte do proxy): Referer do embed +
      // UA vão em proxyHeaders p/ o player enviar nos segmentos.
      url: securedLink,
      quality,
      headers: { 'User-Agent': UA, Referer: embedUrl },
      ...(subtitles.length ? { subtitles } : {}),
    }];
  } catch (err) {
    console.error('[HypeFlixVIP] Erro:', err && err.message ? err.message : err);
    return [];
  }
}

module.exports = { getStreams };

// Exportado só para testes em Node (não usado pelo addon).
module.exports._test = { normalizeTitle, slugifyTitle, parseSearchResults, extractEmbedIframe, extractFireplayerId, parseMaster, audioLabel, qualityLabel };
