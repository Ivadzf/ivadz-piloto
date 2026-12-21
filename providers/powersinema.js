// providers/powersinema.js — PowerSinema (v0.9.94, go Davi 2026-12-21).
//
// Fonte achada na lista TR do CNCVerse Bridge (repo TurkSinema);
// nao encadeamos a ponte nem a lista: o padrao por tras e direto
// por IMDb — GET ha.vixolity.com/vs/<imdbId>/ devolve master HLS
// sem login/token/Referer (provado da VPS BR; a VM cai no
// Cloudflare, o IP BR passa). Catalogo de FILMES: serie e titulo
// fora do catalogo dao 404 (vazio legitimo, cache vazio contem).
//
// Audio dual declarado no master (tr + en; alguns titulos trazem
// faixa pt — CdD tem Portugues). Cartao honesto via
// lib/hlsmaster audioLabel: Dublado/Dual so com faixa PT provada,
// Legendado so com legenda PT provada, senao Original (excecao de
// idioma tipo Obsidiana/Labradorita/Aventurina, p/ compensar a
// perda da Safira). Qualidade pela RESOLUTION da maior variante.
// Variantes/segmentos disfarcados de .gif/.jpg: master servido
// com sufixo #video.m3u8 p/ o player decidir o tipo. 403/429 =
// breaker 30 min devolvendo [] (host unico, pode fechar).

const { parseMaster, audioLabel } = require('../lib/hlsmaster');

const BASE = 'https://ha.vixolity.com';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

let breakerUntil = 0;

async function getStreams(tmdbId, mediaType, season, episode, info) {
  if (mediaType !== 'movie') return [];
  const imdbId = info && info.imdbId;
  if (!imdbId || !/^tt\d+$/.test(imdbId)) return [];
  if (Date.now() < breakerUntil) return [];

  const url = `${BASE}/vs/${imdbId}/`;
  let res;
  try {
    res = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: '*/*' },
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    return [];
  }
  if (res.status === 404) return [];
  if (res.status === 403 || res.status === 429) {
    breakerUntil = Date.now() + 30 * 60 * 1000;
    console.log(`[PowerSinema] HTTP ${res.status}, breaker 30 min`);
    return [];
  }
  if (!res.ok) return [];
  const text = await res.text();
  if (!text.trimStart().startsWith('#EXTM3U')) return [];

  const parsed = parseMaster(text);
  if (!parsed.variants.length) return [];
  const label = audioLabel(parsed, false, info && info.originalLanguage);
  console.log(`[PowerSinema] ${imdbId} ${label} ${parsed.quality || '?'} audio=${parsed.audio.map((a) => a.language).join(',')}`);
  return [{
    name: 'PowerSinema',
    title: label,
    url: url + '#video.m3u8',
    quality: parsed.quality || '',
    headers: { 'User-Agent': UA },
  }];
}

module.exports = { getStreams };
