const { normalizeNumerals } = require('../lib/numerals');
// providers/carnaval.js — provider Carnaval (film-api do CarnavalFlicks)
// (v0.9.24, 2026-12-12)
//
// Fonte descoberta pelo Davi: a "Carnaval" do Kydra Web vem do app
// CarnavalFlicks. Cadeia provada ao vivo da VM e da Render em
// 2026-12-12 (CARNAVAL-ZAPPTV-KYDRA-ANALISE.md): HTTP puro, sem login,
// sem captcha, sem relay pelo servidor — a videoUrl HLS volta direta,
// trilha Português (dublado), qualidades declaradas SD 480P / HD 720P /
// FHD 1080P.
//
//   1. getSecurityKey num dos hosts rotativos da API (lista encolhendo:
//      só 1 vivo em 2026-12-12 — tenta em ordem, chave de sessão em
//      memória com TTL curto, renova em falha/401).
//   2. Busca por título (searchByKeyword) + casamento nome normalizado
//      e ano; a ficha pode voltar com título em inglês ("Cidade de
//      Deus" -> "City of God"), então o 1º hit do tipo certo com ano
//      compatível e trilha PT também casa. Sem casamento confiante
//      -> [] (nunca chute título errado).
//   3. Detalhe (movie) -> episodes[] com tracks (idiomas) e videos
//      (resoluções). Série: cada temporada tem movieId próprio em
//      seasons[]; episódio pelo campo number.
//   4. getVideo2 por resolução -> videoUrl HLS direto, com Referer/
//      Origin do host da API em headers (proxyHeaders).
//
// EXCEÇÃO aprovada pelo Davi em 2026-12-12 (precedente MovieBox): o
// protocolo público do app exige constantes de assinatura embutidas
// p/ impersonar o cliente oficial. São revogáveis pela origem (se
// rodarem, o provider retorna [] e desativa). Nenhum valor é logado.
// Sem credencial de usuário, sem conta, sem captcha, sem headless.
// Qualquer falha -> [] (fail-closed).

const crypto = require('node:crypto');

const HOSTS = [
  'https://api.hcxoc.com', 'https://api.blxoc.com', 'https://api.fbzow.com',
  'https://api.hlufk.com', 'https://api.fklou.com', 'https://api.tkwow.com',
];
const PACKAGE = 'com.extremelyexcited.carnavalflicks';
const CHANNEL = 'BRGoogle9';
// Constantes do protocolo público do app (exceção aprovada — ver topo).
const KEY_SUFFIX = Buffer.from('T!BgJB');
const APK_SIGN_KEY = 'EF065B5FAE726B732BD8FEF18DDEBCEAB865583F';
const TIMEOUT_MS = 8000;
const SESSION_TTL_MS = 5 * 60 * 1000;
const QUALITY = { 1: '480p', 2: '720p', 3: '1080p' };

let session = null; // { host, key, expires }

async function fetchTimeout(url, opts = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { ...opts, signal: controller.signal, redirect: 'manual' });
  } finally {
    clearTimeout(timer);
  }
}

function decode(data, key) {
  const text = String(data || '').trim();
  if (text.startsWith('{') || text.startsWith('[')) return JSON.parse(text);
  const decipher = crypto.createDecipheriv('aes-128-cbc', key, key);
  const plain = Buffer.concat([
    decipher.update(Buffer.from(text, 'base64')),
    decipher.final(),
  ]);
  return JSON.parse(plain.toString('utf8'));
}

async function initialize(force = false) {
  if (!force && session && Date.now() < session.expires) return session;
  for (const host of HOSTS) {
    try {
      const res = await fetchTimeout(host + '/v0.1/system/getSecurityKey/1', {
        headers: { 'User-Agent': 'okhttp/4.12.0', Accept: 'application/json' },
      });
      if (!res.ok) continue;
      const data = await res.json().catch(() => null);
      if (!data || data.code !== 200) continue;
      const key = Buffer.concat([Buffer.from(data.data, 'base64'), KEY_SUFFIX]);
      if (key.length !== 16) continue;
      session = { host, key, expires: Date.now() + SESSION_TTL_MS };
      return session;
    } catch { /* tenta o próximo host */ }
  }
  session = null;
  throw new Error('getSecurityKey falhou em todos os hosts');
}

async function call(path, query = {}, body = null) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const s = await initialize(attempt > 0);
    const params = new URLSearchParams({
      clientType: '1', packageName: PACKAGE, channel: CHANNEL, lang: 'en-US', ...query,
    });
    const headers = {
      'User-Agent': 'okhttp/4.12.0', clientType: '1', version: '2.1.3', channel: CHANNEL,
    };
    const opts = { headers };
    if (body) {
      opts.method = 'POST';
      opts.body = JSON.stringify(body);
      headers['Content-Type'] = 'application/json';
      headers.timestamp = String(Date.now());
      headers.nonce = crypto.randomBytes(16).toString('hex');
    }
    try {
      const res = await fetchTimeout(`${s.host}/${path}?${params}`, opts);
      const result = decode(await res.text(), s.key);
      if (result && result.code === 401 && attempt === 0) continue;
      return result;
    } catch (e) {
      if (attempt === 1) throw e;
      session = null;
    }
  }
  throw new Error('falha na origem');
}

function normalize(s) { return normalizeNumerals(normalizeRaw(s)); }
function normalizeRaw(s) {
  return String(s || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/&/g, ' e ')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

function similarity(a, b) {
  const ta = new Set(a.split(' ').filter(Boolean));
  const tb = new Set(b.split(' ').filter(Boolean));
  if (!ta.size || !tb.size) return 0;
  let hit = 0;
  for (const t of ta) if (tb.has(t)) hit++;
  return hit / Math.max(ta.size, tb.size);
}

function publishYear(row) {
  return row && row.publishTime ? new Date(row.publishTime).getUTCFullYear() : null;
}

function yearOk(row, year, mediaType) {
  if (!year) return true;
  const py = publishYear(row);
  if (!py) return false;
  // Filme: publishTime pode diferir do ano de estreia (CdD 2002 -> 2004).
  // Série: publishTime é da temporada mais recente da ficha.
  return mediaType === 'tv' ? py >= year - 1 : Math.abs(py - year) <= 2;
}

function hasPt(row) {
  return (row.languages || []).some((l) => /portugu/i.test(String(l)));
}

// Casa o hit: tipo certo (movieType 2=filme, 1=série) e, em ordem,
// nome exato, similaridade alta, ou 1º hit com ano compatível + PT
// (ficha com título em inglês). Sem casamento confiante -> null.
function matchRow(rows, title, year, mediaType) {
  const wantType = mediaType === 'tv' ? 1 : 2;
  const want = normalize(title);
  if (!want) return null;
  const typed = rows.filter((r) => Number(r.movieType) === wantType);
  for (const r of typed) {
    if (normalize(r.title) === want && yearOk(r, year, mediaType)) return r;
  }
  for (const r of typed) {
    if (similarity(normalize(r.title), want) >= 0.6 && yearOk(r, year, mediaType)) return r;
  }
  const first = rows[0];
  if (first && Number(first.movieType) === wantType && year && yearOk(first, year, mediaType) && hasPt(first)) {
    return first;
  }
  return null;
}

async function fetchDetail(movieId) {
  const result = await call('film-api/v2.1.2/movie', {
    movieId: String(movieId), mode: '0', secure: '0',
    contentLang: 'en-US', appMarket: 'Google',
  });
  return result && result.code === 200 ? result.data : null;
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  const title = info && info.title;
  if (!title || (mediaType !== 'movie' && mediaType !== 'tv')) return [];
  if (mediaType === 'tv' && (!season || !episode)) return [];

  try {
    const search = await call('film-api/v2.1.2/movie/searchByKeyword', {
      keyword: title, page: '1', size: '20', mode: '0', secure: '0',
      contentLang: 'en-US', appMarket: 'Google',
    });
    const data = search && search.code === 200 ? search.data : null;
    const rows = Array.isArray(data) ? data : (data && data.rows) || [];
    const row = matchRow(rows, title, info.year, mediaType);
    if (!row) return [];

    let detail = await fetchDetail(row.id);
    if (!detail) return [];

    if (mediaType === 'tv') {
      const seasons = Array.isArray(detail.seasons) ? detail.seasons : [];
      const wanted = seasons.find((s) => Number(s.number) === Number(season));
      if (wanted && String(wanted.movieId) !== String(detail.id)) {
        detail = await fetchDetail(wanted.movieId);
        if (!detail) return [];
      } else if (!wanted && Number(detail.seasonNumber) !== Number(season)) {
        return [];
      }
    }

    const episodes = Array.isArray(detail.episodes) ? detail.episodes : [];
    const ep = mediaType === 'tv'
      ? episodes.find((e) => Number(e.number) === Number(episode))
      : episodes[0];
    if (!ep) return [];

    const tracks = Array.isArray(ep.tracks) ? ep.tracks : [];
    // v0.9.92 (go Davi): sem trilha PT nao descarta — usa a 1a trilha
    // como Original (cartao honesto, Dublado so com Portugues provado).
    const ptTrack = tracks.find((t) => /portugu/i.test(String(t.languageName || '')));
    const lang = ptTrack || tracks[0];
    if (!lang) return [];
    const titleAudio = ptTrack ? 'Dublado' : 'Original';

    const videos = Array.isArray(ep.videos) && ep.videos.length
      ? ep.videos
      : [{ resolution: 2 }];
    const host = session ? session.host : HOSTS[0];

    const streams = [];
    const seenUrls = new Set();
    for (const v of videos) {
      const resolution = String(v.resolution);
      const play = await call('film-api/v2.0.7/movie/getVideo2', {}, {
        clientType: '1', episodeId: String(ep.id), movieId: String(detail.id),
        resolution, languageId: String(lang.languageId), mode: '0',
        appMarket: 'Google', woolUser: 'false', isNewUser: 'false',
        useVipCdn: 'false', androidVersion: '13', networkType: 'WIFI',
        packageName: PACKAGE, apkSignKey: APK_SIGN_KEY,
      }).catch(() => null);
      const url = play && play.code === 200 && play.data && play.data.videoUrl;
      if (!url || seenUrls.has(url)) continue;
      seenUrls.add(url);
      streams.push({
        name: 'Carnaval',
        title: titleAudio,
        url,
        quality: QUALITY[resolution] || '',
        headers: {
          'User-Agent': 'Mozilla/5.0',
          Referer: host + '/',
          Origin: host,
        },
      });
    }
    return streams;
  } catch {
    return [];
  }
}

module.exports = { getStreams };
