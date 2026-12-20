const { normalizeNumerals } = require('../lib/numerals');
// providers/cinegratis.js — provider CineGratis (.co) (v0.9.8, 2026-12-09)
//
// Fonte: cinegratis.co, DataLife Engine (DLE), PT-BR, dublado e legendado,
// sem login/captcha/Turnstile/paywall — investigação completa em
// LEVA-LIETBR-3-ANALISE.md §4 (e /tmp/leva3/cinegratis.md). Cadeia provada
// ponta a ponta da VM (CdD e BB 1x1, até o segmento .ts):
//
//   1. Busca DLE por título (GET /?do=search&subaction=search&story=<título>;
//      fallback POST /?do=search com o mesmo corpo — a busca DLE é instável:
//      o POST falhou p/ "breaking bad" e o GET achou) -> cartão da ficha:
//      <a class="tt" href="https://cinegratis.co/filmes-hd-gratis/<id>-<slug>.html">
//      (filmes) ou .../series-hd-online/<id>-<slug>.html (séries).
//      Sem TMDB id nas URLs — a resolução é por título (mesma limitação do
//      TopFlix/FilmeFlix: sem TMDB_API_KEY o título chega em inglês pelo
//      Cinemeta e a busca PT-BR não acha).
//   2. Ficha -> espelhos do player:
//      <span class="mirror" data-link="https://watch.brstream.cc/...">DUBLADO</span>
//      O texto do espelho É o rótulo de áudio do site. Só 1 espelho por
//      ficha nos títulos provados; se houver vários, usa o DUBLADO (o
//      Legendado por 2º espelho não foi provado — ver ressalva abaixo).
//   3. Filme: data-link = https://watch.brstream.cc/watch?v=<slug> (embed
//      direto). Série: data-link = https://watch.brstream.cc/tv/<serie-slug>
//      -> GET fetch_series_data.php?seriesSlug=<slug> (JSON aberto, sem auth)
//      -> seasons["<s>"] -> episode_number == <e> -> video_slug
//      -> embed https://watch.brstream.cc/watch?v=<video_slug>.
//      (O hub /tv/<slug> em si não precisa ser buscado: o JSON já traz tudo.)
//   4. Embed -> var video = {"id","uid","md5","status",...} (JWPlayer 8)
//      -> master:
//      https://watch.brstream.cc/m3u8/<uid>/<md5>/master.txt?s=1&id=<id>&cache=<status>
//      -> variantes /stream/<base64>.m3u8?id=<id> (720p/480p/240p — máx.
//      observado 720p nos 3 títulos testados; o arquivo-fonte é 1080p, mas
//      o master só lista até 720p).
//   5. A melhor variante é validada (#EXTM3U) antes de devolver a stream.
//      Segmentos em s1.brsosiskablack.site (o host pode rotacionar s1... —
//      o provider sempre lê o master/variante, nunca fixa o host).
//
// HLS VIA PROXY DO ADDON (lib/proxy.js, rotas /proxy/cinegratis/hls/*):
// o master/variante/segmentos passam pelo proxy com Referer = página do
// embed (a investigação usou Referer em todos os fetches do brstream; o
// proxy manda o Referer resolvido no servidor, como FSHD/Pomfy — o player
// do celular não manda Referer nos segmentos). O provider NÃO devolve a
// URL direta: sem a entrada no proxy ele devolve [] (gate fail-closed,
// mesmo padrão do DoramaOnline).
//
// FRESCO POR REQUEST (fora do cache de 10 min): o master é determinístico
// (uid+md5+id+status, sem expires na URL), mas as URLs de segmento dentro
// da variante carregam um token opaco gerado por request — a investigação
// nunca provou que ele sobrevive 10 min. Até provar estabilidade, fresco
// (mesmo raciocínio do TopFlix/HypeFlixVIP, cujos segmentos são assinados).
//
// Sem credencial embutida: só a jwplayer.key pública de licença do player
// existe no embed — ela NÃO é usada aqui (não rodamos o JWPlayer, só
// lemos o objeto `video`). Sem rota de probe, sem login, sem captcha.
// O caminho alternativo /alternative_stream/.../master.m3u8 está morto
// (503) e NÃO é usado. Domínio-base configurável (BASE): o .tv morreu
// (parking) e o .co é o atual em 2026-12-09.

const BASE = 'https://cinegratis.co';
const EMBED_BASE = 'https://watch.brstream.cc';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const FETCH_TIMEOUT_MS = 8000; // cadeia longa (até 6 fetches) e teto de 12 s do job

async function fetchTimeout(url, { headers = {}, method = 'GET', body } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { headers, method, body, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchText(url, headers) {
  const res = await fetchTimeout(url, { headers: { 'User-Agent': UA, Accept: 'text/html,application/json,*/*', ...(headers || {}) } });
  if (!res.ok) return null;
  return await res.text();
}

// --- normalização de título (mesmo padrão dos outros providers) -----------

function normalizeTitle(s) { return normalizeNumerals(normalizeTitleRaw(s)); }
function normalizeTitleRaw(s) {
  return String(s || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' e ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// --- busca DLE -------------------------------------------------------------
// Cartão de resultado: <a class="tt" href=".../filmes-hd-gratis/<id>-<slug>.html">Título</a>
// (o mesmo markup aparece nas listagens). Casa por título exato normalizado
// e pelo tipo (filmes-hd-gratis p/ filme, series-hd-online p/ série).

function parseSearchResults(html, mediaType, title) {
  const want = normalizeTitle(title);
  const wantPath = mediaType === 'tv' ? '/series-hd-online/' : '/filmes-hd-gratis/';
  const out = [];
  const re = /<a[^>]+class="tt"[^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/gi;
  let m;
  while ((m = re.exec(String(html || '')))) {
    let href = m[1];
    const text = (m[2] || '').trim();
    if (!href || !text) continue;
    if (!href.includes(wantPath)) continue;
    if (normalizeTitle(text) !== want) continue;
    try { href = new URL(href, BASE).toString(); } catch (_) { continue; }
    if (!out.includes(href)) out.push(href);
    if (out.length >= 3) break;
  }
  return out;
}

async function searchFicha(title, mediaType) {
  const q = encodeURIComponent(title);
  // 1) GET — foi o que achou o BB na investigação (o POST falhou p/ ele).
  let html = await fetchText(`${BASE}/?do=search&subaction=search&story=${q}`);
  let hits = html ? parseSearchResults(html, mediaType, title) : [];
  if (hits.length) return hits;
  // 2) POST clássico do DLE (achou o CdD na investigação).
  const body = `do=search&subaction=search&story=${q}`;
  const res = await fetchTimeout(`${BASE}/?do=search`, {
    method: 'POST',
    headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'text/html,*/*' },
    body,
  });
  if (res.ok) {
    html = await res.text();
    hits = parseSearchResults(html, mediaType, title);
  }
  if (hits.length) return hits;
  // 3) Título com subtítulo ("Homem-Aranha: Através do...") — tenta sem ele.
  const base = String(title || '').split(':')[0].trim();
  if (base && normalizeTitle(base) !== wantNormalized(title)) {
    html = await fetchText(`${BASE}/?do=search&subaction=search&story=${encodeURIComponent(base)}`);
    hits = html ? parseSearchResults(html, mediaType, base) : [];
  }
  return hits;
}

function wantNormalized(title) {
  return normalizeTitle(title);
}

// Ano no <title> da ficha ("Cidade de Deus (2002) assistir online...").
function fichaYear(html) {
  const m = String(html || '').match(/<title>[^<]*\((\d{4})\)[^<]*<\/title>/i);
  return m ? Number(m[1]) : null;
}

// --- ficha: espelhos + idioma ----------------------------------------------
// <span class="mirror" data-link="https://watch.brstream.cc/...">DUBLADO</span>
// O texto do espelho é o rótulo de áudio do site. O bloco de metadados
// também traz o idioma (<a href="/xfsearch/dub/Portugues/">Dublado</a>).

function parseMirrors(html) {
  const out = [];
  const re = /<span[^>]+class="mirror"[^>]*data-link="([^"]+)"[^>]*>([^<]*)<\/span>/gi;
  let m;
  while ((m = re.exec(String(html || '')))) {
    const url = (m[1] || '').trim();
    const label = (m[2] || '').trim();
    if (!/^https:\/\/watch\.brstream\.cc\//.test(url)) continue;
    out.push({ url, label });
  }
  return out;
}

function parseIdiomaMeta(html) {
  // Só o campo de metadados da ficha ("Idioma: Dublado") — o regex solto
  // casaria links de categoria do cabeçalho ("Filmes Dublados").
  const m = String(html || '').match(/Idioma<\/span>[\s\S]{0,400}?<a[^>]+href="\/xfsearch\/dub\/[^"]*"[^>]*>([^<]+)<\/a>/i);
  return m ? m[1].trim() : '';
}

function audioFromLabel(label) {
  const l = String(label || '').toLowerCase();
  if (/dub/.test(l)) return 'Dublado';
  if (/leg/.test(l)) return 'Legendado';
  return '';
}

// Prefere o espelho DUBLADO; senão o primeiro. (Se um dia houver 2 espelhos
// — Dublado + Legendado — só o Dublado vira stream: o 2º espelho nunca foi
// provado e o provider não inventa stream duplicada do mesmo vídeo.)
function pickMirror(mirrors) {
  if (!mirrors.length) return null;
  return mirrors.find((x) => audioFromLabel(x.label) === 'Dublado') || mirrors[0];
}

// --- séries: JSON de episódios ----------------------------------------------

async function resolveSeriesVideoSlug(seriesSlug, season, episode) {
  const url = `${EMBED_BASE}/fetch_series_data.php?seriesSlug=${encodeURIComponent(seriesSlug)}`;
  const text = await fetchText(url, { Referer: `${EMBED_BASE}/tv/${seriesSlug}` });
  if (!text) return null;
  let json = null;
  try { json = JSON.parse(text); } catch (_) { return null; }
  const seasons = json && json.seasons;
  if (!seasons || typeof seasons !== 'object') return null;
  const eps = seasons[String(Number(season) || 1)] || seasons[Number(season) || 1];
  if (!Array.isArray(eps)) return null;
  const ep = eps.find((x) => x && Number(x.episode_number) === (Number(episode || 1)));
  return ep && typeof ep.video_slug === 'string' && ep.video_slug ? ep.video_slug : null;
}

// --- embed: objeto video ----------------------------------------------------
// var video = {"id":"29341","uid":"26","md5":"1b3b...","status":"1",...};
// Extração por campo (o objeto tem strings com escapes — regex do objeto
// inteiro quebraria no primeiro `}` de uma string).

function parseVideoObject(html) {
  const s = String(html || '');
  const id = /"id"\s*:\s*"(\d+)"/.exec(s);
  const uid = /"uid"\s*:\s*"(\d+)"/.exec(s);
  const md5 = /"md5"\s*:\s*"([0-9a-f]{32})"/i.exec(s);
  const status = /"status"\s*:\s*"(\d+)"/.exec(s);
  if (!id || !uid || !md5) return null;
  return { id: id[1], uid: uid[1], md5: md5[1].toLowerCase(), status: status ? status[1] : '1' };
}

function masterUrl(v) {
  return `${EMBED_BASE}/m3u8/${v.uid}/${v.md5}/master.txt?s=1&id=${v.id}&cache=${v.status}`;
}

// --- master HLS --------------------------------------------------------------

function parseAttrs(s) {
  const out = {};
  const re = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`,]+))/g;
  let m;
  while ((m = re.exec(String(s || '')))) {
    out[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
  }
  return out;
}

// Lê o master: alturas das variantes, faixa de áudio e URL da melhor variante.
function parseMaster(text, master) {
  const heights = [];
  let audioPor = false;
  let bestVariant = null;
  let bestH = 0;
  const lines = String(text || '').split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.startsWith('#EXT-X-MEDIA:')) {
      const a = parseAttrs(line.slice(13));
      if (String(a.type || '').toUpperCase() === 'AUDIO') {
        const lang = String(a.language || '').toLowerCase();
        if (lang === 'por' || lang === 'pt-br' || lang === 'pt') audioPor = true;
      }
    } else if (line.startsWith('#EXT-X-STREAM-INF:')) {
      const a = parseAttrs(line.slice(18));
      const hm = String(a.resolution || '').match(/^(\d+)x(\d+)$/);
      const h = hm ? Number(hm[2]) : 0;
      if (h > 0) heights.push(h);
      const next = (lines[i + 1] || '').trim();
      if (next && !next.startsWith('#') && h > bestH) {
        try { bestVariant = new URL(next, master).toString(); } catch (_) { /* relativa inválida */ }
        bestH = h;
      }
    }
  }
  return { heights, audioPor, bestVariant, bestH };
}

// Áudio: o rótulo do espelho na ficha manda (é o que o site diz — DUBLADO
// p/ CdD e BB 1x1). Sem rótulo: faixa por no master -> Dublado (série) /
// Original (filme — o áudio muxado sem outra língua é o original, mesma
// regra do Pomfy p/ filme BR); sem faixa por -> Original.
function audioLabel(mirrorLabel, metaLabel, parsed, mediaType) {
  const fromSite = audioFromLabel(mirrorLabel) || audioFromLabel(metaLabel);
  if (fromSite) return fromSite;
  if (parsed.audioPor) return mediaType === 'tv' ? 'Dublado' : 'Original';
  return 'Original';
}

function qualityLabel(parsed) {
  const maxH = parsed.heights.length ? Math.max(...parsed.heights) : 0;
  if (maxH > 0) return maxH + 'p';
  return 'Auto';
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  try {
    const title = info && typeof info.title === 'string' ? info.title.trim() : '';
    if (!title) return [];
    const isTv = mediaType === 'tv';
    const s = Number(season) || 1;
    const e = Number(episode) || 1;
    const t0 = Date.now();

    // 1) Busca DLE -> ficha.
    const fichas = await searchFicha(title, mediaType);
    if (!fichas.length) return [];
    let fichaUrl = fichas[0];
    let fichaHtml = null;
    // Ano desempata quando a busca devolveu mais de um cartão exato.
    if (fichas.length > 1 && info && Number(info.year) > 0) {
      for (const f of fichas) {
        const h = await fetchText(f, { Referer: BASE + '/' });
        if (!h) continue;
        if (fichaYear(h) === Number(info.year)) { fichaUrl = f; fichaHtml = h; break; }
      }
    }
    if (!fichaHtml) fichaHtml = await fetchText(fichaUrl, { Referer: BASE + '/' });
    if (!fichaHtml) return [];

    // 2) Espelho do player (com o rótulo de áudio do site).
    const mirrors = parseMirrors(fichaHtml);
    const mirror = pickMirror(mirrors);
    if (!mirror) return [];
    const metaLabel = parseIdiomaMeta(fichaHtml);

    // 3) Embed: filme direto; série via JSON de episódios.
    let embedUrl = mirror.url;
    if (/\/tv\/[^/?#]+$/.test(mirror.url)) {
      const slug = mirror.url.split('/tv/')[1].split(/[?#]/)[0];
      const videoSlug = await resolveSeriesVideoSlug(slug, s, e);
      if (!videoSlug) return [];
      embedUrl = `${EMBED_BASE}/watch?v=${videoSlug}`;
    } else if (!/\/watch\?v=[^&]+/.test(mirror.url)) {
      return []; // data-link num formato desconhecido — não inventar caminho
    }
    const embedHtml = await fetchText(embedUrl, { Referer: fichaUrl });
    if (!embedHtml) return [];
    const video = parseVideoObject(embedHtml);
    if (!video) return [];

    // 4) Master HLS + validação da melhor variante.
    const master = masterUrl(video);
    const masterText = await fetchText(master, { Referer: embedUrl });
    if (!masterText || !masterText.startsWith('#EXTM3U')) return [];
    const parsed = parseMaster(masterText, master);
    if (!parsed.bestVariant) return [];
    // Range: validacao so precisa do #EXTM3U inicial; a lista de
    // segmentos inteira custava ~52 KB gzip (v0.9.57 banda).
    const variantRes = await fetchTimeout(parsed.bestVariant, { headers: { 'User-Agent': UA, Referer: master, Range: 'bytes=0-4095' } });
    if (variantRes.status !== 200 && variantRes.status !== 206) return [];
    const variantText = await variantRes.text();
    if (!variantText.startsWith('#EXTM3U')) return [];

    const audio = audioLabel(mirror.label, metaLabel, parsed, isTv ? 'tv' : 'movie');
    const quality = qualityLabel(parsed);
    console.log(`[Cinegratis] ${isTv ? 'S' + s + 'E' + e : 'filme'} "${title}" ${quality} ${audio} em ${Date.now() - t0}ms`);
    return [{
      name: 'Cinegratis',
      title: audio,
      // Master DIRETO (v0.9.14, corte do proxy): UA + Referer do
      // embed vão em proxyHeaders p/ o player enviar nos segmentos.
      url: master,
      quality,
      headers: { 'User-Agent': UA, Referer: embedUrl },
    }];
  } catch (err) {
    console.warn('[Cinegratis] erro:', err && err.message ? err.message : err);
    return [];
  }
}

module.exports = { getStreams };
module.exports._test = { normalizeTitle, parseSearchResults, parseMirrors, parseIdiomaMeta, pickMirror, parseVideoObject, masterUrl, parseMaster, audioLabel, qualityLabel };
