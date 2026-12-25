const { normalizeNumerals } = require('../lib/numerals');
// providers/zapptv.js — provider ZappTV (v0.9.33, 2026-12-14)
//
// Davi autorizou o porte em 2026-12-14 (reversão do estacionamento
// do vtinv de 2026-12-10). Investigação provou da VM
// (ZAPPTV-PORTE-ANALISE.md): sessão guest impersonável em HTTP puro
// e URL de mídia direta SEM assinatura/IP-lock no CDN — o HMAC do
// cliente existe no desenho do app, mas o CDN não o exige nas URLs
// do playback. Cobertura 18/20 pelo título PT (20/20 com original),
// Dublado pt_BR + áudio original + legenda PT externa .vtt real,
// 1080p real por ffprobe (4K declarado em alguns).
//
// Cadeia (sem conta, sem captcha, sem relay — zero vídeo pelo
// servidor):
//   1. GET guest/login (headers do app) -> token guest em memória,
//      device/uuid gerados por processo. Erro de auth -> renova 1x.
//   2. GET search?keyword= (título PT e original) -> candidatos;
//      detalhe (video/detail) de até ~6 p/ casar tipo/ano/temporada.
//      Aceite solto só quando o candidato compatível em ano+tipo+
//      temporada é o 1º da busca pelo título original (caso
//      Breaking Bad = "Ruptura Total").
//   3. Série: video/episodes -> resId do episódio.
//   4. video/playback/v5 audioLang=pt_BR (Dublado) e, havendo
//      áudio original + legenda pt_BR externa, audioLang=original
//      (Legendado com .vtt em subtitles). previewduration>0 ou
//      code!=200 descarta. Playlist validada (#EXTM3U) antes de
//      entregar; segmento exige UA decente (headers).
//
// Protocolo: envelope protobuf, data = base64(AES-128-ECB(protobuf)).
// Parser protobuf genérico por wire-format, sem dependência nova.
// EXCEÇÃO aprovada pelo Davi em 2026-12-14 (precedente MovieBox/
// Carnaval/GoodVideos): constante de cifra embutida p/ impersonar o
// cliente oficial; revogável pela origem. Nenhum valor é logado.
// Sem credencial de usuário.
//
// Falha transitória (rede/timeout/HTTP/código de erro) LANÇA p/ não
// cachear como vazio; vazio legítimo (sem match, episódio
// inexistente, playlist morta) retorna []/descarta a trilha.

const crypto = require('node:crypto');

const BASES = ['http://api.myzapptv.com/api/v1/', 'http://api.zapptv.fun/api/v1/'];
const TIMEOUT_MS = 8000;
const UA = 'Mozilla/5.0 (Linux; Android 13; Pixel) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36';
// Constantes do protocolo do app (exceção aprovada — ver topo).
const AES_KEY = Buffer.from('Vk7_GSV5qrMlB^dC');
const APP_ID = 'f5a8c0603d1f4441a24f81bd1e62c0fa';

// Identidade guest do processo (não persiste, não é de usuário).
// v0.9.114: identidade/token renováveis — sessão guest velha no
// servidor degradou sem erro de auth (2026-12-24): VOD voltou
// preview>0 (descartado) e todo canal ao vivo voltou a MESMA
// URL de loop demo. Renovação por idade + detecção abaixo.
let DEVICE_ID = crypto.randomBytes(8).toString('hex');
let UUID = crypto.createHash('md5').update(crypto.randomUUID() + Date.now()).digest('hex');
let token = '';
let guestId = '';
let tokenAt = 0;
let loginPromise = null;
const TOKEN_TTL_MS = 6 * 60 * 60 * 1000;

// ---- protobuf genérico (wire-format) ----
function readVarint(buf, i) {
  let result = 0n; let shift = 0n;
  while (i < buf.length) {
    const b = buf[i++];
    result |= BigInt(b & 0x7f) << shift;
    if (!(b & 0x80)) return [result, i];
    shift += 7n;
  }
  throw new Error('ZappTV protobuf truncado');
}
function parseWire(buf) {
  const fields = new Map();
  let i = 0;
  while (i < buf.length) {
    let key; [key, i] = readVarint(buf, i);
    const field = Number(key >> 3n); const wire = Number(key & 7n);
    let value;
    if (wire === 0) { [value, i] = readVarint(buf, i); }
    else if (wire === 2) {
      let len; [len, i] = readVarint(buf, i);
      value = buf.subarray(i, i + Number(len)); i += Number(len);
    } else if (wire === 5) { value = buf.subarray(i, i + 4); i += 4; }
    else if (wire === 1) { value = buf.subarray(i, i + 8); i += 8; }
    else throw new Error('ZappTV wire ' + wire);
    if (!fields.has(field)) fields.set(field, []);
    fields.get(field).push(value);
  }
  return fields;
}
const str = (fields, n) => {
  const v = fields.get(n);
  return v && Buffer.isBuffer(v[0]) ? v[0].toString('utf8') : '';
};
const num = (fields, n) => {
  const v = fields.get(n);
  if (!v) return 0;
  if (typeof v[0] === 'bigint') return Number(v[0]);
  const parsed = parseInt(str(fields, n), 10);
  return Number.isFinite(parsed) ? parsed : 0;
};
const subs = (fields, n) => (fields.get(n) || []).filter(Buffer.isBuffer).map(parseWire);

function envelope(raw) {
  const fields = parseWire(raw);
  const code = num(fields, 1);
  const message = str(fields, 2);
  const data = (fields.get(3) || [])[0];
  let plain = null;
  if (Buffer.isBuffer(data) && data.length) {
    const decipher = crypto.createDecipheriv('aes-128-ecb', AES_KEY, null);
    plain = Buffer.concat([
      decipher.update(Buffer.from(data.toString('utf8'), 'base64')),
      decipher.final(),
    ]);
  }
  return { code, message, plain };
}

async function fetchTimeout(url, opts = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { ...opts, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function appHeaders() {
  const headers = {
    'Content-Encoding': 'gzip', serialId: 'unknown', appId: APP_ID,
    uuid: UUID, verCode: '1029', verName: '1.0.29', osVerCode: '33',
    osVerName: '13', hwBrand: 'google', hwModel: 'Pixel', umid: 'unknown',
    channel: 'S002', deviceId: DEVICE_ID, mac: 'DA:1F:2B:3C:4D:5E',
    wlanMac: 'DA:1F:2B:3C:4D:5E', lang: 'pt_BR', 'User-Agent': 'okhttp/3.12.13',
  };
  if (token) headers.token = token;
  if (guestId) headers.guestId = guestId;
  return headers;
}

async function apiRaw(path) {
  let lastError = null;
  for (const base of BASES) {
    try {
      const res = await fetchTimeout(base + path, { headers: appHeaders() });
      if (!res.ok) throw new Error('ZappTV ' + path.split('?')[0] + ' HTTP ' + res.status);
      return envelope(Buffer.from(await res.arrayBuffer()));
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError || new Error('ZappTV sem host');
}

async function ensureLogin(force = false) {
  if (token && !force && Date.now() - tokenAt < TOKEN_TTL_MS) return;
  if (!loginPromise) {
    loginPromise = (async () => {
      if (force || (token && Date.now() - tokenAt >= TOKEN_TTL_MS)) {
        // Sessão nova de verdade: identidade nova, não só token.
        DEVICE_ID = crypto.randomBytes(8).toString('hex');
        UUID = crypto.createHash('md5').update(crypto.randomUUID() + Date.now()).digest('hex');
        token = ''; guestId = '';
      }
      const env = await apiRaw('guest/login');
      if (env.code !== 200 || !env.plain) throw new Error('ZappTV guest/login code ' + env.code);
      const data = parseWire(env.plain);
      token = str(data, 1);
      const user = subs(data, 5)[0];
      guestId = user ? str(user, 10) : '';
      if (!token) throw new Error('ZappTV guest/login sem token');
      tokenAt = Date.now();
    })().finally(() => { loginPromise = null; });
  }
  await loginPromise;
}

// Chamada autenticada: erro de auth renova a sessão 1x; outro
// código != 200 é transitório (lança). Retorna campos do payload.
async function api(path) {
  await ensureLogin();
  let env = await apiRaw(path);
  if (env.code !== 200 && /token|login|auth|guest/i.test(env.message || '')) {
    await ensureLogin(true);
    env = await apiRaw(path);
  }
  if (env.code !== 200) throw new Error('ZappTV ' + path.split('?')[0] + ' code ' + env.code);
  return env.plain ? parseWire(env.plain) : new Map();
}

function normalize(s) { return normalizeNumerals(normalizeRaw(s)); }
function normalizeRaw(s) {
  return String(s || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/&/g, ' e ')
    .replace(/[^a-z0-9]+/g, ' ').trim()
    .replace(/^(the|a|an|o|os|as|um|uma)\s+/, '');
}
function baseTitle(t) {
  return String(t || '').replace(/\s*[-–]?\s*temporada\s*\d+\s*$/i, '').trim();
}

async function searchItems(keyword) {
  const path = 'search?keyword=' + encodeURIComponent(keyword) +
    '&queryType=1&index=0&count=20&category=all';
  const data = await api(path);
  return subs(data, 3).map((item) => ({ resid: str(item, 1), title: str(item, 2) }))
    .filter((item) => item.resid);
}

async function detailInfo(resid) {
  const data = await api('video/detail?id=' + encodeURIComponent(resid));
  const base = subs(data, 1)[0];
  if (!base) return null;
  const title = str(base, 2);
  if (!title) return null;
  return {
    resid: String(resid), title,
    year: num(base, 6),
    season: num(base, 25) || null,
    isSeries: num(base, 4) === 2 || num(base, 26) !== 0,
  };
}

// Casamento: título exato/prefixo (base sem "Temporada N") + tipo +
// ano ±2 (série: ano só na T1) + temporada. Aceite solto: 1º
// candidato da busca compatível em tipo/ano/temporada quando a
// busca foi pelo título original e nenhum exato apareceu.
async function findMatch(queries, year, mediaType, season) {
  const wantSeries = mediaType === 'tv';
  let loose = null;
  for (let qi = 0; qi < queries.length; qi++) {
    const items = (await searchItems(queries[qi])).slice(0, 6);
    const want = normalize(queries[qi]);
    const details = await Promise.all(items.map((item) =>
      detailInfo(item.resid).catch(() => null)));
    for (const detail of details) {
      if (!detail || detail.isSeries !== wantSeries) continue;
      if (wantSeries && (detail.season || 1) !== Number(season)) continue;
      if (year && detail.year && (!wantSeries || Number(season) === 1) &&
          Math.abs(detail.year - Number(year)) > 2) continue;
      const got = normalize(baseTitle(detail.title));
      if (got === want || got.startsWith(want + ' ') || want.startsWith(got + ' ')) {
        return detail;
      }
      if (!loose && (qi > 0 || queries.length === 1)) loose = detail;
    }
  }
  return loose;
}

async function episodeResId(resid, episode) {
  const data = await api('video/episodes?id=' + encodeURIComponent(resid));
  for (const ep of subs(data, 1)) {
    if (num(ep, 2) === Number(episode)) {
      const base = subs(ep, 1)[0];
      return base ? str(base, 1) : '';
    }
  }
  return '';
}

async function playback(resid, epId, audioLang, retried = false) {
  const path = 'video/playback/v5?id=' + encodeURIComponent(resid) +
    '&epId=' + encodeURIComponent(epId || '') +
    '&resume=false&audioLang=' + encodeURIComponent(audioLang || '');
  const data = await api(path);
  // v0.9.114: preview>0 pode ser sessão guest degradada, não
  // título pago — renova a sessão e tenta 1x antes de descartar.
  if (num(data, 9) > 0 && !retried) {
    await ensureLogin(true);
    return playback(resid, epId, audioLang, true);
  }
  return {
    preview: num(data, 9),
    streams: subs(data, 6).map((s) => ({
      url: str(s, 1), quality: str(s, 3), label: str(s, 4),
    })).filter((s) => s.url),
    audios: subs(data, 3).map((a) => str(a, 1)).filter(Boolean),
    subtitles: subs(data, 2).map((s) => ({
      language: str(s, 1), url: str(s, 4),
    })).filter((s) => s.url),
  };
}

function qualityOf(stream) {
  const text = (stream.quality + ' ' + stream.label).toUpperCase();
  if (/4K|2160/.test(text)) return '4K';
  if (/1080|FHD/.test(text)) return '1080p';
  if (/720|HD/.test(text)) return '720p';
  if (/480|SD/.test(text)) return '480p';
  return '';
}

function encodePath(url) {
  try {
    const parsed = new URL(url);
    // v0.9.34: CDN responde igual em https (provado VM) — http
    // puro fazia o player ignorar a legenda externa (cleartext).
    if (parsed.protocol === 'http:') parsed.protocol = 'https:';
    parsed.pathname = parsed.pathname.split('/').map((seg) => {
      try { return encodeURIComponent(decodeURIComponent(seg)); }
      catch { return encodeURIComponent(seg); }
    }).join('/');
    return parsed.toString();
  } catch {
    return url;
  }
}

// Playlist válida = 200 com #EXTM3U. 404/403 é trilha morta
// (descarta); outro erro é transitório (lança).
async function playlistAlive(url) {
  const res = await fetchTimeout(url, { headers: { 'User-Agent': UA, Range: 'bytes=0-4095' } });
  if (res.status === 404 || res.status === 403) return false;
  if (!res.ok && res.status !== 206) throw new Error('ZappTV playlist HTTP ' + res.status);
  const text = await res.text();
  return text.trimStart().startsWith('#EXTM3U');
}

async function streamsFor(detail, epId, audioLang, title, subtitles) {
  const play = await playback(detail.resid, epId, audioLang);
  if (play.preview > 0) return { streams: [], play };
  const out = [];
  const seen = new Set();
  const candidates = [];
  for (const stream of play.streams) {
    const url = encodePath(stream.url);
    if (seen.has(url)) continue;
    seen.add(url);
    candidates.push({ stream, url });
  }
  const alive = await Promise.all(candidates.map((c) =>
    playlistAlive(c.url).catch(() => false)));
  candidates.forEach(({ stream, url }, i) => {
    if (!alive[i]) return;
    out.push({
      name: 'ZappTV', title, url,
      quality: qualityOf(stream),
      headers: { 'User-Agent': UA },
      subtitles,
    });
  });
  return { streams: out, play };
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  const title = info && info.title;
  if (!title || (mediaType !== 'movie' && mediaType !== 'tv')) return [];
  if (mediaType === 'tv' && (!season || !episode)) return [];

  const queries = [...new Set([title, info.originalTitle].filter(Boolean))];
  const detail = await findMatch(queries, info.year, mediaType, season);
  if (!detail) return [];

  let epId = '';
  if (mediaType === 'tv') {
    epId = await episodeResId(detail.resid, episode);
    if (!epId) return [];
  }

  const dubbed = await streamsFor(detail, epId, 'pt_BR', 'Dublado', []);
  // v0.9.49 (bug Tanya T2E3): pedir audioLang=pt_BR não garante PT —
  // sem trilha PT no episódio, o servidor cai pro original e a
  // playlist vem ja_stream_0.m3u8, mas o cartão saía "Dublado".
  // Dublado só com evidência: pt em audios[] E playlist sem declarar
  // outro idioma no nome. Sem PT, o stream pode voltar como
  // Legendado abaixo (com .vtt), nunca como Dublado.
  const baseLang0 = (a) => String(a || '').toLowerCase().split(/[-_]/)[0];
  const hasPtAudio = dubbed.play.audios.some((a) => baseLang0(a) === 'pt');
  const declaredLang = (url) => {
    const file = decodeURIComponent(new URL(url).pathname.split('/').pop() || '');
    const m = file.match(/^([a-z]{2})_/i);
    return m ? m[1].toLowerCase() : null;
  };
  const streams = hasPtAudio
    ? dubbed.streams.filter((s) => {
        const d = declaredLang(s.url);
        return !d || d === 'pt';
      })
    : [];

  // Legendado: áudio ORIGINAL + legenda pt_BR externa .vtt.
  // v0.9.34 (bug do celular, BB Legendado em espanhol): a ordem de
  // audios[] NÃO é estável — [pt_BR,en,es] num título, [es,pt_BR]
  // noutro — e pegar o 1º ≠pt entregava a dublagem ES como
  // "Legendado". Agora: idioma original do meta (TMDB) manda;
  // sem ele, prefere en; espanhol nunca vira Legendado (é dub de
  // outro idioma, não áudio original) — sem original/en, sem
  // Legendado. Conteúdo originalmente PT: Dublado já é o original.
  const play = dubbed.play;
  const ptSub = play.subtitles.find((s) => /^pt/i.test(s.language));
  const baseLang = (a) => String(a || '').toLowerCase().split(/[-_]/)[0];
  const original = baseLang(info && info.originalLanguage);
  let originalAudio = null;
  if (original && original !== 'pt') {
    originalAudio = play.audios.find((a) => baseLang(a) === original) || null;
  } else if (!original) {
    originalAudio = play.audios.find((a) => baseLang(a) === 'en') ||
      play.audios.find((a) => !['pt', 'es'].includes(baseLang(a))) || null;
  }
  // v0.9.93 (go Davi): trilha original sem .vtt PT entra Original.
  if (originalAudio) {
    const subbed = await streamsFor(detail, epId, originalAudio,
      ptSub ? 'Legendado' : 'Original',
      ptSub ? [{ url: encodePath(ptSub.url), lang: 'pt' }] : []);
    const seen = new Set(streams.map((s) => s.url));
    for (const stream of subbed.streams) {
      if (seen.has(stream.url)) continue;
      // Trava final: se o nome da playlist declara idioma
      // (en_English.m3u8, es_Español.m3u8), tem que ser o escolhido.
      const file = decodeURIComponent(new URL(stream.url).pathname.split('/').pop() || '');
      const declared = file.match(/^([a-z]{2})_/i);
      if (declared && declared[1].toLowerCase() !== baseLang(originalAudio)) continue;
      streams.push(stream);
    }
  }
  return streams;
}

// ---- TV ao vivo (v0.9.41, go do Davi em 2026-12-14: todos os
// canais) ----
// live/channels: fileiras (categorias) com canais; live/playback:
// 1–2 linhas HLS diretas + programa atual; live/epg: grade do dia
// por canal. Mesma sessão guest do VOD, sem credencial nova, zero
// vídeo pelo servidor. Campos mapeados da VM em 2026-12-14 (ver
// ZAPPTV-CANAIS-ANALISE.md): canal = {1:"live:<n>", 2:nome,
// 3:logo, 4:número, 6:lookback}; playback = {1:id, 2:nome,
// 3:logo, 4:linhas[{1:url, 3:qualidade declarada, 4:rótulo}],
// 6:programa atual{2:título, 3:início epoch, 4:fim epoch},
// 8:número}; epg = {1:{1:data, 2:programas[{2:título, 3:início,
// 4:fim}]}}. O rótulo de qualidade nem sempre é honesto (Linha2
// "1080p" pode ser 720p real) — quem consome marca como declarado.

async function getLiveChannels() {
  const data = await api('live/channels');
  const categories = [];
  const byId = new Map();
  for (const row of subs(data, 1)) {
    const category = str(row, 2);
    if (!category) continue;
    if (!categories.includes(category)) categories.push(category);
    for (const c of subs(row, 6)) {
      const m = /^live:(\d+)$/.exec(str(c, 1));
      const name = str(c, 2);
      if (!m || !name) continue;
      const existing = byId.get(m[1]);
      if (existing) {
        // SBT e Red Bull TV vêm duplicados (Destaques + categoria).
        if (!existing.categories.includes(category)) existing.categories.push(category);
        continue;
      }
      byId.set(m[1], {
        id: m[1], name, logo: str(c, 3), number: num(c, 4),
        categories: [category],
      });
    }
  }
  return { categories, channels: [...byId.values()] };
}

function programOf(fields) {
  if (!fields) return null;
  const title = str(fields, 2);
  if (!title) return null;
  return { title, start: num(fields, 3), end: num(fields, 4) };
}

// Erro de código/rede LANÇA (api()); canal sem linhas volta com
// lines: [] — quem chama decide (lista vazia limpa, sem 500).
// v0.9.114: sessão guest degradada devolve a MESMA URL de loop
// demo p/ todo canal (provado 2026-12-24: Band/Globo/afiliadas
// com URL idêntica no addon; upstream direto, sessão nova,
// devolve URL distinta por canal). Mesma URL p/ canal diferente
// = suspeita: renova a sessão e tenta 1x; persistindo, a URL é
// marcada demo e descartada (multicanais cobre; loop rotulado
// como canal é cartão mentiroso).
const liveUrlOwner = new Map(); // url -> channelId
const demoLiveUrls = new Set();
async function getLivePlayback(channelId, retried = false) {
  const data = await api('live/playback?id=' + encodeURIComponent('live:' + channelId));
  const lines = subs(data, 4).map((l) => ({
    url: str(l, 1), quality: str(l, 3), label: str(l, 4),
  })).filter((l) => l.url);
  const collision = lines.find((l) => {
    const owner = liveUrlOwner.get(l.url);
    return owner && owner !== String(channelId);
  });
  if (collision && !retried) {
    await ensureLogin(true);
    return getLivePlayback(channelId, true);
  }
  if (collision) demoLiveUrls.add(collision.url);
  const usable = lines.filter((l) => !demoLiveUrls.has(l.url));
  for (const l of usable) {
    if (liveUrlOwner.size > 2000) liveUrlOwner.clear();
    liveUrlOwner.set(l.url, String(channelId));
  }
  return {
    id: String(channelId),
    name: str(data, 2),
    logo: str(data, 3),
    number: num(data, 8),
    lines: usable,
    now: programOf(subs(data, 6)[0]),
  };
}

async function getLiveEpg(channelId) {
  const data = await api('live/epg?id=' + encodeURIComponent('live:' + channelId));
  const day = subs(data, 1)[0];
  if (!day) return [];
  return subs(day, 2).map(programOf).filter(Boolean)
    .sort((a, b) => a.start - b.start);
}

module.exports = { getStreams, getLiveChannels, getLivePlayback, getLiveEpg };
module.exports._test = { findMatch, episodeResId, playback };
