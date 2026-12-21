// providers/anikoto.js — Anikoto (v0.9.96, go Davi 2026-12-21).
//
// Fonte da lista do PenguPlay (sem encadear o addon). Catalogo
// anime atual gigante (One Piece 1.180 eps), sub com legenda
// PT-BR real em parte dos titulos (Demon Slayer S1E1 provado;
// One Piece ep.1180 so English — Legendado so com track PT).
//
// Cadeia: busca anikototv.bz -> ficha (data-id) ->
// /ajax/episode/list/<id> -> /ajax/server/list?servers= ->
// /ajax/server?get= -> embed megaplay.buzz -> getSources
// {tracks, enc}. Decrypt AES-256-CBC com chave/IV do JS publico
// do player, BUSCADOS EM RUNTIME (cache 12 h, re-busca em
// falha) — nada embutido no repo; excecao de protocolo aprovada
// pelo Davi em 2026-12-21.
//
// MIDIA REFERER-GATED em todos os niveis (master/variante/
// segmento/legenda 403 sem Referer megaplay.buzz, VM e VPS
// iguais). Padrao NovelasFlix aceito pelo Davi: ligado mesmo
// com o Nuvio cortando nos segmentos; headers declarados p/
// quem propaga. Nunca re-proxiar video.
//
// Casamento conservador: titulo exato normalizado (original ou
// display); temporada >1 so com marcador de temporada no
// titulo da entrada (entradas sao por temporada/arco); serie
// longa de entrada unica casa na T1. Gate ja no index.

const crypto = require('node:crypto');

const BASE = 'https://anikototv.bz';
const EMBED_ORIGIN = 'https://megaplay.buzz';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

let breakerUntil = 0;
let keyCache = null; // {key, iv, at}

function norm(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/&(?:#0?39|apos|quot);/g, "'")
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

async function fetchText(url, referer, timeoutMs) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': UA,
      'X-Requested-With': 'XMLHttpRequest',
      ...(referer ? { Referer: referer } : {}),
    },
    signal: AbortSignal.timeout(timeoutMs || 9000),
  });
  if (res.status === 403 || res.status === 429) {
    breakerUntil = Date.now() + 30 * 60 * 1000;
    throw new Error('HTTP ' + res.status);
  }
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.text();
}

async function playerKey(scriptUrl, force) {
  if (!force && keyCache && Date.now() - keyCache.at < 12 * 60 * 60 * 1000) return keyCache;
  const js = await fetchText(scriptUrl || EMBED_ORIGIN + '/lib/e1-player.min.js', EMBED_ORIGIN + '/');
  const key = js.match(/SOURCE_ENC_KEY\s*=\s*"([^"]+)"/)?.[1];
  const iv = js.match(/SOURCE_ENC_IV\s*=\s*"([^"]+)"/)?.[1];
  if (!key || !iv) throw new Error('constantes do player nao achadas');
  keyCache = { key, iv, at: Date.now() };
  return keyCache;
}

function decryptEnc(enc, key, iv) {
  const pad = (s, n) => Buffer.concat([Buffer.from(s, 'utf8'), Buffer.alloc(n)]).subarray(0, n);
  const data = Buffer.from(String(enc).replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  const decipher = crypto.createDecipheriv('aes-256-cbc', pad(key, 32), pad(iv, 16));
  const out = Buffer.concat([decipher.update(data), decipher.final()]);
  const parsed = JSON.parse(out.toString('utf8'));
  if (!parsed || typeof parsed.file !== 'string') throw new Error('enc invalido');
  return parsed.file;
}

function seasonMarker(title) {
  const t = norm(title);
  const m = t.match(/\b(?:season|temporada)\s+(\d{1,2})\b/) ||
    t.match(/\b(\d{1,2})(?:st|nd|rd|th)\s+season\b/) ||
    t.match(/\bpart\s+(\d{1,2})\b/);
  return m ? Number(m[1]) : null;
}

async function searchCandidates(info, season) {
  const queries = [info && info.originalTitle, info && info.title].filter(Boolean);
  const wanted = new Set(queries.map(norm));
  const seen = new Map();
  for (const q of queries) {
    const html = await fetchText(BASE + '/search?keyword=' + encodeURIComponent(q), BASE + '/');
    for (const m of html.matchAll(/href="https:\/\/anikototv\.bz\/watch\/([^"]+?)\/ep-1"[^>]*>([\s\S]*?)<\/a>/g)) {
      const slug = m[1];
      const text = norm(m[2].replace(/<[^>]+>/g, ' '));
      if (!text || /^\d/.test(text)) continue; // card de contagem
      if (!seen.has(slug)) seen.set(slug, text);
    }
    if ([...seen.values()].some((t) => wanted.has(t))) break;
  }
  const exact = [...seen.entries()].filter(([, t]) => wanted.has(t));
  const withMarker = [...seen.entries()].filter(([, t]) =>
    [...wanted].some((w) => t.startsWith(w + ' ') && seasonMarker(t) !== null));
  if (season > 1) {
    const hit = withMarker.find(([, t]) => seasonMarker(t) === season);
    return hit ? [hit[0]] : [];
  }
  return exact.filter(([, t]) => !seasonMarker(t) || seasonMarker(t) === 1)
    .map(([slug]) => slug).slice(0, 2);
}

async function resolveType(serverHtml, type) {
  const parts = serverHtml.split(/data-type="(sub|dub)"/);
  // parts: [antes, 'sub', htmlSub, 'dub', htmlDub]
  let section = '';
  for (let i = 1; i < parts.length; i += 2) {
    if (parts[i] === type) section = parts[i + 1] || '';
  }
  const linkId = section.match(/data-link-id="([^"]+)"/)?.[1];
  if (!linkId) return null;
  const got = JSON.parse(await fetchText(
    BASE + '/ajax/server?get=' + encodeURIComponent(linkId), BASE + '/'));
  const embedUrl = got && got.result && got.result.url;
  if (!embedUrl || !embedUrl.startsWith(EMBED_ORIGIN)) return null;

  const embedHtml = await fetchText(embedUrl, BASE + '/');
  const dataId = embedHtml.match(/data-id="([^"]+)"/)?.[1];
  const scriptUrl = embedHtml.match(/src="([^"]*e1-player[^"]*)"/)?.[1];
  if (!dataId) return null;
  const sources = JSON.parse(await fetchText(
    EMBED_ORIGIN + '/stream/getSources?id=' + encodeURIComponent(dataId), embedUrl));
  if (!sources || !sources.enc) return null;

  let file;
  try {
    const k = await playerKey(scriptUrl, false);
    file = decryptEnc(sources.enc, k.key, k.iv);
  } catch {
    const k = await playerKey(scriptUrl, true); // rotacao: re-busca 1x
    file = decryptEnc(sources.enc, k.key, k.iv);
  }
  const tracks = Array.isArray(sources.tracks) ? sources.tracks : [];
  const ptTrack = tracks.find((t) => /portugu/i.test(t.label || '') && t.file);
  return { file, ptTrack: ptTrack ? ptTrack.file : null, embedUrl };
}

async function masterQuality(file, embedUrl) {
  try {
    const text = await fetchText(file, embedUrl, 7000);
    if (!text.trimStart().startsWith('#EXTM3U')) return '';
    let best = 0;
    for (const m of text.matchAll(/RESOLUTION=\d+x(\d+)/g)) best = Math.max(best, Number(m[1]));
    return best ? best + 'p' : '';
  } catch {
    return '';
  }
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  if (mediaType !== 'tv' || !season || !episode) return [];
  if (Date.now() < breakerUntil) return [];
  const slugs = await searchCandidates(info, season);
  if (!slugs.length) return [];

  for (const slug of slugs) {
    const watchUrl = `${BASE}/watch/${slug}/ep-${episode}`;
    const page = await fetchText(watchUrl, BASE + '/');
    const animeId = page.match(/data-id="(\d+)"/)?.[1];
    if (!animeId) continue;
    const epList = JSON.parse(await fetchText(
      `${BASE}/ajax/episode/list/${animeId}`, watchUrl));
    const epHtml = (epList && epList.result) || '';
    const epRe = new RegExp(`data-num="${episode}"[^>]*data-ids="([^"]+)"`);
    const ids = epHtml.match(epRe)?.[1];
    if (!ids) continue;
    const serverList = JSON.parse(await fetchText(
      BASE + '/ajax/server/list?servers=' + encodeURIComponent(ids), watchUrl));
    const serverHtml = (serverList && serverList.result) || '';

    const out = [];
    const settled = await Promise.allSettled(
      ['sub', 'dub'].map(async (type) => ({ type, resolved: await resolveType(serverHtml, type) })));
    for (const item of settled) {
      if (item.status === 'rejected') {
        console.log('[Anikoto] resolve falhou: ' + (item.reason && item.reason.message ? item.reason.message : item.reason));
        continue;
      }
      const { type, resolved } = item.value;
      try {
        if (!resolved) continue;
        const quality = await masterQuality(resolved.file, EMBED_ORIGIN + '/');
        const label = type === 'sub' && resolved.ptTrack ? 'Legendado' : 'Original';
        out.push({
          name: 'Anikoto',
          title: label,
          url: resolved.file + '#video.m3u8',
          quality,
          headers: { 'User-Agent': UA, Referer: EMBED_ORIGIN + '/' }, // Referer tem que ser a raiz (path do embed da 403)
          ...(resolved.ptTrack
            ? { subtitles: [{ url: resolved.ptTrack, lang: 'pt' }] }
            : {}),
        });
      } catch (err) {
        console.log('[Anikoto] ' + type + ' falhou: ' + (err && err.message ? err.message : err));
      }
    }
    if (out.length) {
      console.log('[Anikoto] ' + slug + ' ep' + episode + ' ' +
        out.map((s) => s.title + ' ' + (s.quality || '?')).join(', '));
      return out;
    }
  }
  return [];
}

module.exports = { getStreams };
