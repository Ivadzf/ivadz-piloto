const { normalizeNumerals } = require('../lib/numerals');
// providers/seekee.js — provider Seekee (buscador → espelhos Cuevana) (v0.9.22, 2026-12-12)
//
// O Seekee não é uma fonte, é um buscador: a busca dele já devolve o slug
// da ficha nos espelhos Cuevana, e a ficha já traz o HLS final. Cadeia
// provada ao vivo da VM em 2026-12-12 (SEEKEE-REVERIFICACAO.md; o 403
// Akamai de 2026-12-06/08 sumiu com a troca do host do CDN — playlist 200
// e segmento 206 nos 3 títulos testados):
//
//   1. Busca assinada em h5-api.otv.cc/quan/h5/search/search
//      (enterType=user&keyWord=<título>), assinatura do protocolo público
//      do app (RSA-2048 + AES-128-ECB + MD5, chave aleatória por request;
//      sem login/captcha). Hits rotulados por idioma
//      ([Áudio Português-BR], [Português Dublado], [Português Legendas])
//      com resourceUrl = caminho da ficha. Casamento por nome normalizado
//      + ano (filme) / nome + temporada (série); sem casamento confiante
//      -> [] (nunca chute título errado).
//   2. Ficha nos espelhos (cascata), /pt/detail/movie|drama/<slug>[/<ep>]:
//      __NEXT_DATA__ -> mediaInfoList (HLS por qualidade), dubbingList
//      (variantes de áudio), episodeVo.subtitlingList (legendas).
//   3. Emite o M3U8 direto com Referer do espelho (proxyHeaders), sem
//      proxy. Qualidade pelo código da ficha: GROOT_HD=1080, SD=720,
//      LD=540, FD=360 (teto PT observado: 720p).
//
// SÓ variantes PT: Dublado = rótulo [Áudio Português-BR]/[Português
// Dublado] na ficha; Legendado = rótulo [Português Legendas] com legenda
// pt na lista (vai em subtitles). O audioLanguageCode sozinho não
// distingue (a ficha legendada do CdD declara 'pt') — quem manda é o
// rótulo do nome da ficha. Nada de es/en/tr sem legenda pt.
// Dedupe por URL e só a maior qualidade por variante (os rótulos podem
// repetir a mesma playlist em 720/540/360).
//
// Sem credencial de usuário, sem login, sem captcha, sem headless.
// Qualquer falha -> [] (fail-closed).

const crypto = require('node:crypto');

const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const MIRRORS = ['es.cuevana4br.com', 'play.cuevana19.com', 'flixlat.com', 'latino.solo-latino.com', 'video.playspelis.com', 'www3.dramasfree.com', 'ww20.321moviesfree.com', 'peliculaplay.com', 'ver.123pelicula.com'];
const SEARCH_URL = 'https://h5-api.otv.cc/quan/h5/search/search';
const TIMEOUT_MS = 8000;
// Módulo RSA público do protocolo do app (fonte pública do provider).
const MODULUS_HEX = '9357f7accb8f828305dad172835fe87efaf9658b693eba029367109bfc29bfa4c8548ffad30d962f3166924772a3a22d51fc4e6e404781b2538537246e49de185dab87653ed9f40b9a2d6f167784ce732fef329a912fdd6ab1d0ec35b948ccadd1d5eab0be6f3e6fb1bf9a3118cf03c5a5c37003d64b552df7f955f612f70fe3';
const QUALITY = { GROOT_HD: 1080, GROOT_SD: 720, GROOT_LD: 540, GROOT_FD: 360 };

const randHex = (n) => Array.from({ length: n }, () => '0123456789abcdef'[crypto.randomInt(16)]).join('');

async function fetchTimeout(url, headers) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { headers, signal: controller.signal, redirect: 'follow' });
  } finally {
    clearTimeout(timer);
  }
}

function protocolHeaders(params) {
  const time = String(Date.now());
  const key = randHex(16);
  const values = Object.entries(params).map(([k, v]) => `${k}=${v}`).sort().reverse()
    .map((s) => s.slice(s.indexOf('=') + 1)).join('');
  const payload = (time + Buffer.from(values, 'utf8').toString('base64')).replace(/\+/g, '-').replace(/\//g, '_');
  const cipher = crypto.createCipheriv('aes-128-ecb', Buffer.from(key, 'utf8'), null);
  const encrypted = Buffer.concat([cipher.update(payload, 'utf8'), cipher.final()]).toString('base64');
  const sign = crypto.createHash('md5').update(encrypted, 'utf8').digest('hex');
  const pub = crypto.createPublicKey({
    key: { kty: 'RSA', n: Buffer.from(MODULUS_HEX, 'hex').toString('base64url'), e: 'AQAB' },
    format: 'jwk',
  });
  const aeskey = crypto.publicEncrypt({ key: pub, padding: crypto.constants.RSA_PKCS1_PADDING }, Buffer.from(key, 'utf8')).toString('base64');
  return { lang: 'pt', versionCode: '182', clientType: 'android_buscari', deviceId: randHex(32), currentTime: time, aeskey, sign };
}

function normalize(s) { return normalizeNumerals(normalizeRaw(s)); }
function normalizeRaw(s) {
  return String(s || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/&/g, ' e ')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

// "[Português Dublado]Breaking Bad Temporada 1" -> { label, name }
function splitLabel(resourceTitle) {
  const m = /^\[([^\]]+)\]\s*(.*)$/.exec(String(resourceTitle || ''));
  return m ? { label: m[1], name: m[2] } : { label: '', name: String(resourceTitle || '') };
}

async function search(query) {
  const params = { enterType: 'user', keyWord: query };
  const qs = Object.entries(params).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
  const r = await fetchTimeout(`${SEARCH_URL}?${qs}`, {
    'User-Agent': UA, Referer: `https://${MIRRORS[0]}/`, 'Accept-Language': 'pt-BR,pt;q=0.9',
    ...protocolHeaders(params),
  });
  if (!r.ok) return [];
  const body = await r.json().catch(() => null);
  return (body && Array.isArray(body.data)) ? body.data : [];
}

async function fetchFicha(path) {
  for (const host of MIRRORS) {
    try {
      const r = await fetchTimeout(`https://${host}${path}`, {
        'User-Agent': UA, Referer: `https://${host}/`, 'Accept-Language': 'pt-BR,pt;q=0.9',
      });
      if (!r.ok) continue;
      const html = await r.text();
      const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
      if (!m) continue;
      const pp = JSON.parse(m[1]).props.pageProps;
      if (!pp || !pp.websiteParam) continue;
      return { host, page: pp };
    } catch { /* próximo espelho */ }
  }
  return null;
}

// Casa o hit com o título pedido. Filme: nome normalizado igual + ano
// igual. Série: nome base igual + temporada no nome ("Temporada N") ou
// no slug ("-Season-N"). Sem casamento confiante -> null.
function matchHit(hits, title, year, mediaType, season) {
  const wantType = mediaType === 'tv' ? 'drama' : 'movie';
  const wantName = normalize(title);
  if (!wantName) return null;
  const candidates = hits.filter((h) => h.typeCode === wantType && h.resourceUrl);
  for (const h of candidates) {
    const { name } = splitLabel(h.resourceTitle);
    const norm = normalize(name);
    if (mediaType === 'movie') {
      if (norm !== wantName) continue;
      if (year && h.endYear && Number(h.endYear) !== Number(year)) continue;
      if (year && !h.endYear) continue;
      return h;
    }
    const seasonInName = new RegExp(`^${wantName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} temporada ${season}$`);
    const slug = (() => { try { return new URL(h.resourceUrl).pathname; } catch { return ''; } })();
    if (seasonInName.test(norm) || (norm === wantName && slug.includes(`-Season-${season}`))) return h;
  }
  return null;
}

function classifyFicha(pp) {
  const { label } = splitLabel(pp.name);
  if (/legendas/i.test(label)) return 'Legendado';
  if (/dublado|áudio português/i.test(label)) return 'Dublado';
  return null;
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  const title = info && info.title;
  if (!title || (mediaType !== 'movie' && mediaType !== 'tv')) return [];
  if (mediaType === 'tv' && (!season || !episode)) return [];

  const hits = await search(title);
  const hit = matchHit(hits, title, info.year, mediaType, season);
  if (!hit) return [];

  const type = mediaType === 'tv' ? 'drama' : 'movie';
  const basePath = new URL(hit.resourceUrl).pathname.replace(/\/\d+\/?$/, '');
  const epSuffix = mediaType === 'tv' ? `/${episode}` : '';

  const first = await fetchFicha(basePath + epSuffix);
  if (!first) return [];

  // Variantes candidatas: a própria ficha + dubbingList com áudio pt ou
  // subtitlesType 2 (legendada). Cada variante é confirmada na ficha
  // dela pelo rótulo do nome.
  const params = new Set([first.page.websiteParam]);
  for (const v of first.page.dubbingList || []) {
    if (v.websiteParam && (v.audioLanguageCode === 'pt' || v.subtitlesType === 2)) {
      params.add(v.websiteParam);
    }
  }

  const streams = [];
  const seenUrls = new Set();
  for (const wp of params) {
    const got = wp === first.page.websiteParam
      ? first
      : await fetchFicha(`/pt/detail/${type}/${wp}${epSuffix}`);
    if (!got) continue;
    const pp = got.page;
    const audio = classifyFicha(pp);
    if (!audio) continue;

    const ep0 = (pp.episodeVo || [])[0] || {};
    const ptSub = (ep0.subtitlingList || []).find((s) => (s.languageAbbr || s.language) === 'pt' && s.subtitlingUrl);
    // v0.9.92 (go Davi): sem legenda PT nao descarta — entra Original.
    const titleAudio = audio === 'Legendado' && !ptSub ? 'Original' : audio;

    // Só a maior qualidade da variante.
    let best = null;
    for (const mi of pp.mediaInfoList || []) {
      const q = QUALITY[mi.currentDefinition] || 0;
      if (mi.mediaUrl && (!best || q > best.q)) best = { q, url: mi.mediaUrl };
    }
    if (!best || seenUrls.has(best.url)) continue;
    seenUrls.add(best.url);

    streams.push({
      name: 'Seekee',
      title: titleAudio,
      url: best.url,
      quality: best.q ? `${best.q}p` : '',
      headers: { Referer: `https://${got.host}/`, 'User-Agent': UA },
      subtitles: ptSub ? [{ url: ptSub.subtitlingUrl, lang: 'pt' }] : [],
    });
  }
  return streams;
}

module.exports = { getStreams };
