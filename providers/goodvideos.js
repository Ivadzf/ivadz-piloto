const { normalizeNumerals } = require('../lib/numerals');
// providers/goodvideos.js — provider GoodVideos/GIFaço (v0.9.32, 2026-12-13)
//
// Fonte descoberta pelo Davi: a "Poseidon" do Kydra vem do app
// GIFaço (goodvideos.tv é só vitrine de prévia; quem emite a mídia
// completa é o app). Catálogo grande e rápido, PT + EN — entra
// porque o addon tinha 1 fonte EN ativa (frameXTV) e perdeu 11
// fontes na troca de host (decisão do Davi em 2026-12-13, sabendo
// do teto 720p). Cobertura 19/20 e cadeia provada da VM em
// 2026-12-13 (GOODVIDEOS-PROTOCOLO.md): 19 com Dublado, 18 com
// Legendado (áudio original, legenda PT embutida no vídeo —
// vod_subtitle veio vazio em todas as amostras; se um dia trouxer
// legenda externa, ela é anexada em subtitles).
//
// Cadeia (HTTP puro, sem conta, sem captcha, sem relay):
//   1. POST /comm/init (token vazio) -> token guest (JWT ~30 dias),
//      guardado em memória; device-id/gaid gerados uma vez por
//      processo. Erro de token -> renova e tenta 1x.
//   2. POST /SearchV2 (kw, pn=1) -> movie_results[] (id, vod_name,
//      vod_year, type_pid 1=filme 2=série; cada temporada é item
//      "Nome - Temporada N"). Casamento nome normalizado exato
//      (sem artigo inicial) + tipo + ano ±2 no filme (meta pode vir 2004
//      p/ CdD 2002 — precedente PtFilmes/Carnaval) (ano do item
//      de série é o da temporada, não o da série — não filtra).
//      Sem casamento confiante -> [] (nunca chute título errado).
//   3. POST /Detail (vod_id, audio_type) por opção existente
//      (1=Legendado path o_ = áudio original, 2=Dublado) ->
//      vod_collection[] (episódio pelo campo collection).
//   4. Playlist HLS direta: host res.good-videos.net + caminho +
//      <resolução>/hls/index.m3u8, validada (#EXTM3U) antes de
//      entregar; segmento responde sem Referer/token (medido).
//
// EXCEÇÃO aprovada pelo Davi em 2026-12-13 (precedente MovieBox/
// Carnaval): o protocolo do app exige constantes de assinatura/
// cifra embutidas p/ impersonar o cliente oficial. São revogáveis
// pela origem (se rodarem, o provider lança/retorna vazio e
// desativa). Nenhum valor é logado. Sem credencial de usuário.
// Assinatura: chaves ordenadas k=v& + literal de segredo, SHA-256
// hex MAIÚSCULO (minúsculo é rejeitado — lição da captura).
// Resposta: base64 AES-256-CBC.
//
// Falha transitória (rede/timeout/HTTP/código de erro da API)
// LANÇA p/ não cachear como vazio (lição FSHD v0.9.25); vazio
// legítimo (busca sem match, episódio inexistente, playlist 404
// morta) retorna []/descarta a trilha.

const crypto = require('node:crypto');

const API = 'https://api.good-videos.click';
const MEDIA_HOST = 'https://res.good-videos.net';
const TIMEOUT_MS = 8000;
const UA = 'com.ootecprtect.gifaco/70 (Linux; U; Android 15; pt_BR; 2312DRA50G; Build/AQ3A.240829.003; Cronet/159.0.8154.33)';
// Constantes do protocolo do app (exceção aprovada — ver topo).
const AES_KEY = Buffer.from('8_)*jhe#rf$WNtb_IBAbfJ&avwaw%7#*');
const AES_IV = Buffer.from('(3fsdf^G!8_)*jh#');
const SIGN_SECRET = 'key=8_)*jhe#rf$WNtb_IBAbfj&avwaw%78yg23b4gB&HIUVA2h(3fsdf^G!ui3ubIB#*';

// Identidade guest do processo (não persiste, não é de usuário).
const DEVICE_ID = crypto.randomBytes(8).toString('hex');
const GAID = crypto.randomUUID();
let token = '';
let initPromise = null;

function signOf(map) {
  return crypto.createHash('sha256')
    .update(Object.keys(map).sort().map((k) => k + '=' + map[k]).join('&') + '&' + SIGN_SECRET)
    .digest('hex').toUpperCase();
}

function decrypt(text) {
  const d = crypto.createDecipheriv('aes-256-cbc', AES_KEY, AES_IV);
  return Buffer.concat([d.update(Buffer.from(String(text).trim(), 'base64')), d.final()]).toString();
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

async function apiCall(path, params) {
  const ct = String(Math.floor(Date.now() / 1000));
  const headers = {
    'app-id': '13', 'app-language': 'pt', 'channel-code': '110',
    'cur-time': ct, 'device-id': DEVICE_ID, 'en-al': '0', 'gaid': GAID,
    'is-display': 'GMT-03:00', 'is-language': 'pt', 'is-vvv': '0',
    'mob-mfr': 'Xiaomi', 'mobmodel': '2312DRA50G',
    'package-name': 'com.ootecprtect.gifaco', 'sys-platform': '2',
    'sysrelease': '11', 'token': token, 'version': '70',
  };
  const body = { ...params, 'cur-time': ct };
  body.sign = signOf(body);
  const res = await fetchTimeout(API + path, {
    method: 'POST',
    headers: {
      ...headers, sign: signOf(headers),
      'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': UA,
    },
    body: new URLSearchParams(body).toString(),
  });
  if (!res.ok) throw new Error('GoodVideos ' + path + ' HTTP ' + res.status);
  let data;
  try {
    data = JSON.parse(decrypt(await res.text()));
  } catch (e) {
    throw new Error('GoodVideos ' + path + ' resposta ilegível');
  }
  return data;
}

async function ensureToken() {
  if (token) return;
  if (!initPromise) {
    initPromise = (async () => {
      const data = await apiCall('/comm/init', {});
      const t = data && data.result && data.result.user_info && data.result.user_info.token;
      if (data.code !== 10000 || !t) throw new Error('GoodVideos init code ' + (data && data.code));
      token = t;
    })().finally(() => { initPromise = null; });
  }
  await initPromise;
}

// Chamada autenticada: garante token; erro de token renova 1x;
// qualquer outro código != 10000 é transitório (lança).
async function call(path, params) {
  await ensureToken();
  let data = await apiCall(path, params);
  if (data.code !== 10000 && /token|login|auth|过期|登录/i.test(String(data.message || ''))) {
    token = '';
    await ensureToken();
    data = await apiCall(path, params);
  }
  if (data.code !== 10000) throw new Error('GoodVideos ' + path + ' code ' + data.code);
  return data.result || {};
}

function normalize(s) { return normalizeNumerals(normalizeRaw(s)); }
function normalizeRaw(s) {
  return String(s || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/&/g, ' e ')
    .replace(/[^a-z0-9]+/g, ' ').trim()
    .replace(/^(the|a|an|o|os|as|um|uma)\s+/, '');
}

// "Breaking Bad  - Temporada 2" -> { base: 'Breaking Bad', season: 2 }
function parseSeasonName(name) {
  const m = String(name || '').match(/^(.*?)\s*[-–]\s*temporada\s*(\d+)\s*$/i);
  if (!m) return { base: String(name || ''), season: null };
  return { base: m[1], season: Number(m[2]) };
}

function matchItem(items, title, year, mediaType, season) {
  const want = normalize(title);
  if (!want) return null;
  const candidates = [];
  for (const item of items) {
    const { base, season: itemSeason } = parseSeasonName(item.vod_name);
    if (normalize(base) !== want) continue;
    if (mediaType === 'movie') {
      if (Number(item.type_pid) !== 1) continue;
      if (year && item.vod_year && Math.abs(Number(item.vod_year) - Number(year)) > 2) continue;
    } else {
      if (Number(item.type_pid) === 1) continue;
      if (itemSeason !== null && itemSeason !== Number(season)) continue;
      if (itemSeason === null && Number(season) !== 1) continue;
    }
    candidates.push(item);
  }
  return candidates[0] || null;
}

async function searchMatch(title, year, mediaType, season) {
  const queries = [...new Set([
    title,
    String(title).split(':')[0].trim(),
  ].filter(Boolean))];
  for (const q of queries) {
    const result = await call('/SearchV2', { kw: q, pn: '1' });
    const items = Array.isArray(result.movie_results) ? result.movie_results : [];
    const hit = matchItem(items, title, year, mediaType, season);
    if (hit) return hit;
  }
  return null;
}

function playlistUrl(entry) {
  const base = entry.down_url ||
    String(entry.vod_path || '').replace('https://uploaded.good-videos.org', MEDIA_HOST);
  if (!base) return null;
  const resolutions = (Array.isArray(entry.vod_resolution) ? entry.vod_resolution : [])
    .map(Number).filter((n) => n > 0);
  const res = resolutions.length ? Math.max(...resolutions) : 720;
  return { url: base.replace(/\/?$/, '/') + res + '/hls/index.m3u8', quality: res + 'p' };
}

function subtitlesOf(entry) {
  const subs = Array.isArray(entry.vod_subtitle) ? entry.vod_subtitle : [];
  const out = [];
  for (const s of subs) {
    const url = typeof s === 'string' ? s : (s && (s.url || s.path || s.file));
    if (url && /^https?:\/\//.test(url)) out.push({ url, lang: 'pt' });
  }
  return out;
}

// Playlist válida = 200 com #EXTM3U. 404 é entrada morta (descarta);
// outro erro é transitório (lança, não cacheia vazio).
async function playlistAlive(url) {
  const res = await fetchTimeout(url, { headers: { 'User-Agent': UA } });
  if (res.status === 404) return false;
  if (!res.ok) throw new Error('GoodVideos playlist HTTP ' + res.status);
  const text = await res.text();
  return text.trimStart().startsWith('#EXTM3U');
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  const title = info && info.title;
  if (!title || (mediaType !== 'movie' && mediaType !== 'tv')) return [];
  if (mediaType === 'tv' && (!season || !episode)) return [];

  const titles = [...new Set([title, info.originalTitle].filter(Boolean))];
  let item = null;
  for (const t of titles) {
    item = await searchMatch(t, info.year, mediaType, season);
    if (item) break;
  }
  if (!item) return [];

  // Dublado (2) primeiro; as opções da resposta dizem se há
  // Legendado (1) p/ buscar também. Sem opção 2, busca a 1.
  const streams = [];
  const seenUrls = new Set();
  let options = null;
  for (const audioType of [2, 1]) {
    if (options && !options.includes(audioType)) continue;
    const detail = await call('/Detail', {
      vod_id: String(item.id), audio_type: String(audioType), search_uuid: '',
    });
    if (!options) {
      options = (Array.isArray(detail.audio_type_option) ? detail.audio_type_option : [])
        .map((o) => Number(o && o.type));
      if (!options.length) options = [audioType];
    }
    const collection = Array.isArray(detail.vod_collection) ? detail.vod_collection : [];
    const entry = mediaType === 'tv'
      ? collection.find((c) => Number(c.collection) === Number(episode))
      : collection[0];
    if (!entry) continue;
    const built = playlistUrl(entry);
    if (!built || seenUrls.has(built.url)) continue;
    if (!(await playlistAlive(built.url))) continue;
    seenUrls.add(built.url);
    streams.push({
      name: 'GoodVideos',
      title: audioType === 2 ? 'Dublado' : 'Legendado',
      url: built.url,
      quality: built.quality,
      headers: { 'User-Agent': UA },
      subtitles: subtitlesOf(entry),
    });
  }
  return streams;
}

module.exports = { getStreams };
