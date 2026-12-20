const { normalizeNumerals, titleVariants } = require('../lib/numerals');
// RedeCanais Builders (redecanais.builders) — filmes e séries PT-BR,
// MP4 direto do R2 (mesmo acervo do CineVeo/Vizer), sem login, sem
// Turnstile, sem credencial.
// Ver REDECANAIS-VARIANTES-NETMOVIES-ANALISE.md §4 (cadeia provada da VM).
//
// Cadeia (provada, CdD e BB 1x1):
//   1. Resolve direto: GET /player3/server.php?action=resolve&vid=<vid>&audio=dub
//      -> 200 JSON {ok:true, src:"https://<bucket>.r2.cloudflarestorage.com/cinevods/...mp4?X-Amz-..."}.
//      O vid é construtível pelo TMDB id: filme m<tmdb>.mp4, série
//      e<tmdb>-<temporada>-<episódio>.mp4 (CdD = m598.mp4, BB 1x1 = e1396-1-1.mp4).
//   2. Validação: GET com Range 0-65535 na URL assinada -> 206 video/mp4,
//      ftyp confirmado; o SPS do avcC (moov no início, faststart) dá a
//      resolução real (mesmo parser de lib/h264.js do TopFlix).
//      HEAD NÃO serve: a assinatura quebra no HEAD (403) — usar GET com Range.
//   3. Fallback (se o vid direto não resolver): busca
//      /search.php?keywords=<título PT-BR> -> ficha -> iframe
//      /player3/server.php?...vid=<vid> -> resolve (mesmo passo 1).
//   Áudio dub/leg resolve p/ o MESMO arquivo: 1 stream por título/episódio.
//   Resolve dub primeiro; só tenta leg se o dub falhar — resolver o leg
//   depois de um dub OK só devolveria a mesma URL (provado nos 2 títulos).
//   Fresco por request (fora do cache de 10 min, como TopFilmes): a URL do
//   R2 é assinada e expira em 5 h. MP4 direto, sem proxy (o R2 serve o
//   arquivo direto, sem Referer — igual ao MediaFire do TopFilmes).
//   TV ao vivo FORA — decisão do Davi (2026-12-08): os 127 canais passam
//   pelo RedeFlix (redeflixapi.my, pago/Turnstile) e ficam p/ atualização
//   futura. Nem rota, nem provider de canais, nem menção no código.
//
// Limitação conhecida (igual ao TopFlix/FilmeFlix): a busca de fallback é
// por título PT-BR — sem TMDB_API_KEY o título chega em inglês pelo
// Cinemeta ("City of God") e a busca não acha; com a chave, funciona.
// O caminho direto (vid por TMDB id) não tem essa limitação.

const { parseSps, removeEmulationPrevention } = require('../lib/h264');
const probeCache = require('../lib/probecache');
const { qualityFromDims } = require('../lib/mp4probe');

// v0.9.34: domínio novo (Davi, 2026-12-14) — o antigo
// redecanais.builders redireciona 301 p/ cá.
const BASE = 'https://redecanaisby.cfd';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const FETCH_TIMEOUT_MS = 10000;
const PROBE_TIMEOUT_MS = 8000;
const PROBE_RANGE_BYTES = 65535; // 1ºs 64 KB: validam o MP4 e trazem o avcC (SPS)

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

// vid construtível pelo TMDB id (padrão provado §4.3).
function buildVid(tmdbId, mediaType, season, episode) {
  const id = Number(tmdbId);
  if (!id) return null;
  if (mediaType === 'tv') {
    if (season === undefined || episode === undefined) return null;
    return 'e' + id + '-' + Number(season) + '-' + Number(episode) + '.mp4';
  }
  return 'm' + id + '.mp4';
}

// Qualidade pela dimensao do SPS (classe por largura OU altura:
// 1280x536 = 720p). Sem SPS legivel -> 'Auto' interno, que vira
// cartao SEM qualidade na saida (v0.9.74).
function qualityFromHeight(h, w) {
  return qualityFromDims(w || 0, h || 0) || 'Auto';
}

// Resolução do SPS dentro do box avcC do MP4 (moov faststart no início
// do arquivo — o avcC do CdD está no offset 547). Devolve {width, height}
// ou null (o chamador cai p/ 'Auto' — nunca quebra o provider).
// Layout do avcC depois do tipo (4 bytes): version, profile, compat,
// level, lengthSizeMinusOne, numSPS, spsLength (2 bytes BE), SPS.
function resolutionFromAvcc(buf) {
  try {
    const p = buf.indexOf(Buffer.from('avcC'));
    if (p < 0 || p + 12 > buf.length) return null;
    const spsLen = buf.readUInt16BE(p + 10);
    if (spsLen <= 0 || p + 12 + spsLen > buf.length) return null;
    const sps = buf.subarray(p + 12, p + 12 + spsLen);
    // parseSps espera o SPS SEM o byte de header do NAL (0x67) —
    // mesmo corte que o resolutionFromTs faz (nalStart + 1).
    const res = parseSps(removeEmulationPrevention(sps.subarray(1)));
    if (res.width > 0 && res.height > 0 && res.width <= 8192 && res.height <= 8192) return res;
  } catch (_) { /* sem resolução — o chamador usa 'Auto' */ }
  return null;
}

// GET com Range nos 1ºs 64 KB da URL assinada: 206 + content-type
// video/* + 'ftyp' no início = MP4 vivo. Falha definitiva (4xx/5xx ou
// content-type não-vídeo ou sem ftyp) descarta a stream; erro de rede/
// timeout NÃO descarta (o resolve já devolveu ok:true com src — mesmo
// padrão do TopFilmes).
async function probeMp4(url, cacheKey) {
  // v0.9.23: qualidade já conhecida deste vid/áudio — valida com
  // Range de 1 byte em vez de baixar 64 KB (banda da Render).
  const cachedQuality = cacheKey ? probeCache.get(cacheKey) : null;
  if (cachedQuality) {
    try {
      const res = await fetchTimeout(url, {
        method: 'GET',
        headers: { 'User-Agent': UA, Range: 'bytes=0-0' },
      }, PROBE_TIMEOUT_MS);
      try { if (res.body) await res.body.cancel(); } catch (_) {}
      if (res.status >= 400) return { ok: false };
      return { ok: true, quality: cachedQuality };
    } catch (_) {
      return { ok: true, quality: cachedQuality };
    }
  }
  try {
    const res = await fetchTimeout(url, {
      method: 'GET',
      headers: { 'User-Agent': UA, Range: 'bytes=0-' + PROBE_RANGE_BYTES },
    }, PROBE_TIMEOUT_MS);
    if (res.status >= 400) return { ok: false };
    if (res.status !== 200 && res.status !== 206) return { ok: false };
    const ct = res.headers.get('content-type') || '';
    if (ct && !/^video\//i.test(ct)) return { ok: false };
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 12 || buf.toString('latin1', 4, 8) !== 'ftyp') return { ok: false };
    const res2 = resolutionFromAvcc(buf);
    const quality = qualityFromHeight(res2 && res2.height, res2 && res2.width);
    if (cacheKey) probeCache.set(cacheKey, quality);
    return { ok: true, quality };
  } catch (err) {
    console.error('[RedeCanaisBuilders] probe falhou (mantendo stream):', err && err.message ? err.message : err);
    return { ok: true, quality: 'Auto' };
  }
}

// Resolve UM vid num áudio: {url, quality} ou null.
async function resolveVid(vid, audio) {
  const url = BASE + '/player3/server.php?action=resolve&vid=' + encodeURIComponent(vid) +
    '&audio=' + audio;
  const res = await fetchTimeout(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) return null;
  let json;
  try {
    json = await res.json();
  } catch (_) {
    return null;
  }
  if (!json || json.ok !== true || typeof json.src !== 'string' || !json.src) return null;
  const probe = await probeMp4(json.src, 'builders:' + vid + ':' + audio);
  if (!probe.ok) return null;
  return { url: json.src, quality: probe.quality };
}

// --- Fallback: busca no site -> ficha -> vid do iframe do player ---

// Cartões da busca: {href, title, year}.
// Markup real (search.php, conferido ao vivo):
// <div><span style="color:#fff;">Cidade de Deus - 2002 - 1080p (Dublado)</span>
//   - <a href="/cidade-de-deus-2002-1080p_000002f10.html?audio=dub">Acessar</a></div>
// O texto da âncora é só "Acessar" — o título está no <span> anterior.
// Filme: /<slug>-<ano>-1080p_<hex>.html?audio=dub
// Série: /<slug>-lista-de-episodios_<hex>.html?audio=dub
function parseSearchResults(html) {
  const out = [];
  const re = /<span[^>]*>([^<]+)<\/span>\s*-\s*<a\s+[^>]*href="(\/[^"]+\.html[^"]*)"[^>]*>/gi;
  let m;
  while ((m = re.exec(String(html || ''))) !== null) {
    const label = m[1].trim();
    const href = m[2];
    if (!/(_[0-9a-f]{6,}\.html)/i.test(href)) continue;
    // "Cidade de Deus - 2002 - 1080p (Dublado)" -> título + ano.
    // "Breaking Bad (Dublado)" -> título, sem ano (série: o ano não vem no rótulo).
    const clean = label.replace(/\s*\((Dublado|Legendado)\)\s*$/i, '').trim();
    const ym = clean.match(/^(.+?)\s*-\s*(\d{4})\s*-/);
    const title = ym ? ym[1].trim() : clean;
    const year = ym ? Number(ym[2]) : null;
    if (!title) continue;
    out.push({ href, title, year });
  }
  return out;
}

// vid do iframe do player numa página de ficha/episódio:
// /player3/server.php?categoria=vod&server=XT&subfolder=movie&vid=m598.mp4&audio=dub
function extractVid(html) {
  const m = String(html || '').match(/player3\/server\.php\?[^"'\s]*?vid=([A-Za-z0-9\-]+\.mp4)/i);
  return m ? m[1] : null;
}

// Links de episódios na página de lista: {href, season, episode}.
// /breaking-bad-1a-temporada-episodio-01_03b9b1316.html?audio=dub
function parseEpisodeLinks(html) {
  const out = [];
  const aRe = /<a\s+[^>]*href="(\/[^"]+)"[^>]*>/gi;
  let m;
  while ((m = aRe.exec(String(html || ''))) !== null) {
    const href = m[1];
    const em = href.match(/-(\d+)a-temporada-episodio-0?(\d+)_/i);
    if (!em) continue;
    out.push({ href, season: Number(em[1]), episode: Number(em[2]) });
  }
  return out;
}

// Fallback por busca: devolve o vid ou null. Filmes: ficha direta.
// Séries: lista de episódios -> página do episódio.
async function searchVid(title, year, mediaType, season, episode) {
  const want = normalizeTitle(title);
  const isSeries = mediaType === 'tv';
  let hit = null;
  for (const q of titleVariants(title)) {
    const sres = await fetchTimeout(BASE + '/search.php?keywords=' + encodeURIComponent(q), {
      headers: { 'User-Agent': UA, Referer: BASE + '/' },
    });
    if (!sres.ok) continue;
    const results = parseSearchResults(await sres.text());
    hit = results.find((r) => normalizeTitle(r.title) === want && year && r.year === Number(year) &&
        (isSeries ? /lista-de-episodios/i.test(r.href) : !/lista-de-episodios/i.test(r.href))) ||
      results.find((r) => normalizeTitle(r.title) === want &&
        (isSeries ? /lista-de-episodios/i.test(r.href) : !/lista-de-episodios/i.test(r.href)));
    if (hit) break;
  }
  if (!hit) return null;
  const pageUrl = BASE + hit.href;
  const pres = await fetchTimeout(pageUrl, {
    headers: { 'User-Agent': UA, Referer: BASE + '/' },
  });
  if (!pres.ok) return null;
  const pageHtml = await pres.text();
  if (!isSeries) return extractVid(pageHtml);
  const eps = parseEpisodeLinks(pageHtml);
  const ep = eps.find((e) => e.season === Number(season) && e.episode === Number(episode));
  if (!ep) return null;
  const eres = await fetchTimeout(BASE + ep.href, {
    headers: { 'User-Agent': UA, Referer: pageUrl },
  });
  if (!eres.ok) return null;
  return extractVid(await eres.text());
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  if (!tmdbId) return [];
  if (mediaType === 'tv' && (season === undefined || episode === undefined)) return [];
  try {
    const t0 = Date.now();
    // 1. Caminho principal: vid direto pelo TMDB id.
    const vid = buildVid(tmdbId, mediaType, season, episode);
    let resolved = null;
    let audio = null;
    if (vid) {
      // Dub primeiro; leg só se o dub não resolver (mesmo arquivo).
      const dub = await resolveVid(vid, 'dub');
      if (dub) {
        resolved = dub;
        audio = 'Dublado';
      } else {
        const leg = await resolveVid(vid, 'leg');
        if (leg) {
          resolved = leg;
          audio = 'Legendado';
        }
      }
    }
    // 2. Fallback: busca no site (precisa do título PT-BR).
    if (!resolved) {
      const title = info && typeof info.title === 'string' ? info.title.trim() : '';
      const year = info && info.year ? Number(info.year) : null;
      if (title) {
        const fvid = await searchVid(title, year, mediaType, season, episode);
        if (fvid) {
          const dub = await resolveVid(fvid, 'dub');
          if (dub) {
            resolved = dub;
            audio = 'Dublado';
          } else {
            const leg = await resolveVid(fvid, 'leg');
            if (leg) {
              resolved = leg;
              audio = 'Legendado';
            }
          }
        }
      }
    }
    if (!resolved) return [];
    const stream = {
      name: 'RedeCanaisBuilders',
      title: audio === 'Dublado' && info && info.originalLanguage === 'pt'
        ? 'Original' : audio,
      url: resolved.url,
      quality: resolved.quality === 'Auto' ? '' : resolved.quality,
      headers: { 'User-Agent': UA },
    };
    console.log(`[RedeCanaisBuilders] ${mediaType === 'tv' ? 'S' + season + 'E' + episode : 'filme'} tmdb=${tmdbId} ${audio} ${resolved.quality} em ${Date.now() - t0}ms`);
    return [stream];
  } catch (error) {
    console.error('[RedeCanaisBuilders] Erro:', error && error.message ? error.message : error);
    return [];
  }
}

module.exports = { getStreams };

// Exportado só para testes em Node (não usado pelo addon).
module.exports._test = { normalizeTitle, buildVid, qualityFromHeight, resolutionFromAvcc, parseSearchResults, extractVid, parseEpisodeLinks, searchVid };
