const { normalizeNumerals, titleVariants } = require('../lib/numerals');
// FilmeFlix (filmeflix.boats) — filmes em PT-BR via Abyss, sem login,
// sem WebView, sem credencial. Ver GUIREPO-PROVIDERS-ANALISE.md §5.5 e §8.
//
// Fluxo (provado ao vivo, Cidade de Deus, 2026-12-06):
//   GET /?s=<titulo> (busca WordPress) -> resultado /filmes/<slug>/ com
//     título + ano -> página do título -> `.dooplay_player_option`
//     (data-post/data-nume/data-type; "Opção N - Dublado") ->
//   POST /wp-admin/admin-ajax.php (action=doo_player_ajax) -> `embed_url`
//     -> Abyss (player.abyssplayer.com/<id>) ou VidMoly (IGNORADO: o
//     .m3u8 do VidMoly dá 403 nginx no master, sem saída) ->
//   página do Abyss -> blob `datas` -> decrypt (lib/abyss.js) -> MP4
//     480p/720p/1080p; o media traz `fristDatas` (.fd direto em
//     sssrr.org — 206 com Range, 1º bloco decifra p/ ftyp com o nome do
//     arquivo como seed).
//   O MP4 vai pelo proxy do addon (lib/proxy.js): legacy (MP4 puro)
//     primeiro, senão a direta (.fd) decifrando o 1º bloco em streaming.
//
// Cidade de Deus (post 185, Dublado): busca e página 200; ajax opt 1 ->
// VidMoly (ignorado); ajax opt 2 -> Abyss -> MP4 720p (legacy + .fd).
// Probe no BeamUp 2026-12-06 20:27 UTC: legacy 206 (ftyp cru) e
// fristDatas 206 (ftyp após decrypt). Breaking Bad 1x1 NÃO está no
// catálogo (a busca retorna lista genérica) — e séries existem
// estruturalmente mas SEM prova, então esta versão é FILMES SÓ.
//
// Host: `filmeflix.space` redireciona p/ `filmeflix.boats` (verificado
// 2026-12-06). Hosts efêmeros (sssrr.org) são extraídos em runtime,
// nunca hardcodados. Título sem fonte no FilmeFlix devolve [], sem
// quebrar o pedido.

const { resolveAbyssMedia, buildAbyssMediaUrls } = require('../lib/abyss');
const { proxyMp4Url } = require('../lib/proxy');

const BASE = 'https://filmeflix.digital';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const FETCH_TIMEOUT_MS = 10000;

function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs || FETCH_TIMEOUT_MS);
  return fetch(url, { signal: controller.signal, ...options })
    .finally(() => clearTimeout(timer));
}

async function fetchText(url, headers, timeoutMs) {
  const res = await fetchWithTimeout(url, { headers: { 'User-Agent': UA, ...headers } }, timeoutMs);
  const text = await res.text();
  return { status: res.status, text };
}

// POST form-urlencoded (doo_player_ajax) — devolve o JSON cru.
async function fetchAjax(post, nume, type, referer) {
  const body = new URLSearchParams({
    action: 'doo_player_ajax',
    post: String(post),
    nume: String(nume),
    type: String(type),
  }).toString();
  const res = await fetchWithTimeout(BASE + '/wp-admin/admin-ajax.php', {
    method: 'POST',
    headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded', Referer: referer },
    body,
  });
  const text = await res.text();
  if (res.status !== 200) throw new Error(`admin-ajax HTTP ${res.status}`);
  return JSON.parse(text);
}

// Normaliza título p/ comparar: minúsculas, sem acento, só [a-z0-9 ].
// "Cidade de Deus" == "cidade de deus"; "A Luta Não Para" não bate.
function normalizeTitle(s) { return normalizeNumerals(normalizeTitleRaw(s)); }
function normalizeTitleRaw(s) {
  return String(s || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// Extrai os resultados da busca: {url, title, year} por item (só
// /filmes/ — a busca também traz séries com o mesmo nome).
function parseSearchResults(html) {
  const out = [];
  const re = /<div class="title"><a href="([^"]+)">([^<]+)<\/a><\/div><div class="meta">[\s\S]{0,300}?<span class="year">(\d{4})<\/span>/g;
  let m;
  while ((m = re.exec(String(html || ''))) !== null) {
    const url = m[1];
    if (!url.startsWith(BASE + '/filmes/')) continue;
    out.push({ url, title: m[2].trim(), year: Number(m[3]) || null });
  }
  return out;
}

// Extrai as opções de player da página do título: {post, nume, type, audio}.
// Pula o trailer (data-nume='trailer'); o áudio vem do texto da opção
// ("Opção 1 - Dublado" / "Opção 2 - Legendado").
function parsePlayerOptions(html) {
  const out = [];
  const re = /<li[^>]*dooplay_player_option[^>]*>([\s\S]*?)<\/li>/g;
  let m;
  while ((m = re.exec(String(html || ''))) !== null) {
    const tag = m[0];
    const post = tag.match(/data-post='(\d+)'/)?.[1];
    const nume = tag.match(/data-nume='([^']+)'/)?.[1];
    const type = tag.match(/data-type='([^']+)'/)?.[1] || 'movie';
    if (!post || !nume || nume === 'trailer') continue;
    const label = m[1].replace(/<[^>]+>/g, ' ');
    const audio = /legendado/i.test(label) ? 'Legendado'
      : /dublado/i.test(label) ? 'Dublado' : '';
    out.push({ post: Number(post), nume, type, audio });
  }
  return out;
}

async function resolveAbyssPlayer(videoUrl, pageUrl) {
  // O ajax do FilmeFlix devolve o player Abyss DIRETO (embed_url já é
  // player.abyssplayer.com/<id>) — não há página intermediária com
  // redirect como no FSHD. Se um dia vier uma URL intermediária, segue
  // o redirect p/ o Abyss como antes.
  let playerUrl;
  let referer;
  let subFrom;
  if (/abyssplayer/i.test(videoUrl)) {
    playerUrl = videoUrl.split('?')[0];
    referer = pageUrl;
    subFrom = videoUrl;
  } else {
    const vpage = await fetchText(videoUrl, { Referer: pageUrl });
    if (vpage.status !== 200) throw new Error(`página do vídeo HTTP ${vpage.status}`);
    const redir = vpage.text.match(/window\.location\.href\s*=\s*["']([^"']+)["']/)?.[1] ||
      vpage.text.match(/location\.replace\(["']([^"']+)["']\)/)?.[1];
    if (!redir || !/abyssplayer/i.test(redir)) throw new Error('redirect p/ o Abyss não achado');
    playerUrl = redir.split('?')[0];
    referer = videoUrl;
    subFrom = redir;
  }
  const ab = await fetchText(playerUrl, { Referer: referer });
  if (ab.status !== 200 || ab.text.length < 1000) throw new Error(`página Abyss HTTP ${ab.status}`);
  const { data, media } = resolveAbyssMedia(ab.text);
  const urls = buildAbyssMediaUrls(media, data);
  // Legenda: a URL do player pode carregar o .srt (?sub=...&lang=...).
  let subtitles;
  try {
    const sub = new URL(subFrom).searchParams.get('sub');
    if (sub) subtitles = [{ url: sub, lang: 'pt' }];
  } catch (_) { /* sem legenda */ }
  return { urls, playerUrl, subtitles };
}

async function getMovieStreams(title, year) {
  const want = normalizeTitle(title);
  let hit = null;
  for (const q of titleVariants(title)) {
    const search = await fetchText(BASE + '/?s=' + encodeURIComponent(q), { Referer: BASE + '/' });
    if (search.status !== 200) throw new Error(`busca HTTP ${search.status}`);
    const results = parseSearchResults(search.text);
    // Título exato + ano primeiro; sem ano (ou sem bater), título exato.
    hit = results.find((r) => normalizeTitle(r.title) === want && year && r.year === Number(year)) ||
      results.find((r) => normalizeTitle(r.title) === want);
    if (hit) break;
  }
  if (!hit) return [];
  const page = await fetchText(hit.url, { Referer: BASE + '/' });
  if (page.status !== 200) throw new Error(`página do título HTTP ${page.status}`);
  const options = parsePlayerOptions(page.text);
  if (!options.length) return [];
  const streams = [];
  await Promise.all(options.map(async (option) => {
    try {
      const ajax = await fetchAjax(option.post, option.nume, option.type, hit.url);
      const embedUrl = ajax && typeof ajax.embed_url === 'string' ? ajax.embed_url : '';
      if (!/^https?:\/\//.test(embedUrl)) return;
      // VidMoly: o .m3u8 dá 403 nginx no master, sem saída — só Abyss.
      if (!/abyssplayer/i.test(embedUrl)) return;
      const { urls, playerUrl, subtitles } = await resolveAbyssPlayer(embedUrl, hit.url);
      const stream = {
        name: 'FilmeFlix',
        title: option.audio,
        // v0.7.0: o MP4 vai pelo proxy do addon (lib/proxy.js) — tenta
        // a legacy (MP4 puro) e, se falhar, a direta (.fd) decifrando
        // o 1º bloco em streaming. O seed do proxy é o nome do arquivo
        // da URL direta (urls.seed), não o `{user_id}:{slug}:{md5_id}`
        // do blob datas (ver lib/abyss.js).
        url: proxyMp4Url({ legacyUrl: urls.legacy, directUrl: urls.direct, seed: urls.seed, size: urls.size, referer: playerUrl }),
        quality: urls.quality || '720p',
        headers: { 'User-Agent': UA, Referer: playerUrl },
      };
      if (subtitles) stream.subtitles = subtitles;
      streams.push(stream);
    } catch (err) {
      console.error('[FilmeFlix] opção filme falhou:', err && err.message ? err.message : err);
    }
  }));
  return streams;
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  try {
    // FILMES SÓ nesta versão: séries existem no site mas sem prova.
    if (mediaType !== 'movie') return [];
    const title = info && typeof info.title === 'string' ? info.title.trim() : '';
    const year = info && info.year ? Number(info.year) : null;
    if (!title) return [];
    return await getMovieStreams(title, year);
  } catch (error) {
    console.error('[FilmeFlix] Erro:', error && error.message ? error.message : error);
    return [];
  }
}

module.exports = { getStreams };

// Exportado só para testes em Node (não usado pelo addon).
module.exports._test = { normalizeTitle, parseSearchResults, parsePlayerOptions };
