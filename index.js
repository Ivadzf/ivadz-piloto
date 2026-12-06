// King Cine — addon Stremio/Nuvio (stream-only).
//
// Manifest: resources ["stream"], types ["movie","series"], idPrefixes ["tt"],
// sem catálogo. O Stremio/Nuvio pede /stream/<movie|series>/<tt-id>[:S:E].json
// e o addon resolve o título no Cinemeta (sem chave), roda os 7 providers em
// paralelo e devolve as streams no formato do protocolo Stremio.
//
// Providers (ordem de prioridade na resposta): MovieBox, PrimeFlix, BRFlix,
// Kairou, CineAgora, EmbedMovies, RedeFlix, WatchPlay (por último, fallback).
// O VenoPlay saiu na v0.3.0 (nunca devolveu nada do servidor — mgeb.lat
// inalcançável). O WatchPlay entrou na v0.4.0, aprovado pelo Davi: 1 stream
// 720p Dublado por título, do site público watchplay.shop. Cada um roda com
// timeout de 30s; quem falha ou estoura o tempo devolve [] e não derruba os
// outros. Cache em memória de 10 minutos por id — EXCETO o WatchPlay: a URL
// assinada dele expira em 10 min, então ele é re-resolvido fresco a cada
// request, fora do cache compartilhado (ver defineStreamHandler).
// 30s (era 8s): 8s cortava o VenoPlay (~11s só p/ falhar) e o MovieBox
// (60-86s na VM); 30s dá chance real aos providers sem esperar para sempre.
// É também o motivo de o deploy ser BeamUp e não Vercel Hobby (~10s).
//
// Sem nenhuma chave embutida: TMDB_API_KEY só é lida de variável de ambiente
// (ver lib/meta.js) e, se existir, é repassada a globalThis.TMDB_API_KEY para
// o caminho original dos providers — nunca há chave no código.
//
// O id do manifest MUDOU na v0.2.0 ('org.ivadz.nuvio-pilot' ->
// 'org.ivadz.kingcine'), a pedido do Davi em 2026-12-06 — o protótipo
// nunca foi publicado e só ele tinha instalado, então não há quem
// quebrar. Quem instalou o piloto precisa REINSTALAR o addon no
// Nuvio/Stremio pela URL do manifest. Nome, descrição e logo mudam
// junto; o resto (providers, timeout, cache) continua igual.
//
// Uso:  node index.js   (ou: PORT=7000 node index.js)
//       curl http://localhost:7000/manifest.json

const express = require('express');
const crypto = require('node:crypto');
const { addonBuilder, getRouter } = require('stremio-addon-sdk');
const { resolveInfo } = require('./lib/meta');
const { toStremioStream, sortStreamsByAudio, BROWSER_UA } = require('./lib/streams');
const moviebox = require('./providers/moviebox');
const primeflix = require('./providers/primeflix');
const brflix = require('./providers/brflix');
const kairou = require('./providers/kairou');
const cineagora = require('./providers/cineagora');
const embedmovies = require('./providers/embedmovies');
const redeflix = require('./providers/redeflix');
const watchplay = require('./providers/watchplay');

// Caminho original dos providers (TMDB via globalThis) continua valendo
// quando a chave vem de variável de ambiente — nunca embutida no código.
if (process.env.TMDB_API_KEY) globalThis.TMDB_API_KEY = process.env.TMDB_API_KEY;

const MANIFEST = {
  id: 'org.ivadz.kingcine',
  version: '0.4.1',
  name: 'King Cine',
  description: 'King Cine — filmes e séries em PT-BR, dublado e legendado, com fontes de qualidade, direto no Nuvio e no Stremio.',
  logo: 'https://raw.githubusercontent.com/Ivadzf/ivadz-piloto/main/logo.png',
  resources: ['stream'],
  types: ['movie', 'series'],
  idPrefixes: ['tt'],
  catalogs: [], // stream-only: sem catálogo (o linter do SDK exige o array)
};

const PROVIDER_TIMEOUT_MS = 30000;
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutos, igual ao cache do MovieBox
// "<type>:<id>" -> { at, streams }
const cache = new Map();

function withTimeout(promise, ms, name) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout de ' + ms + 'ms')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function buildAddon() {
  const builder = new addonBuilder(MANIFEST);

  builder.defineStreamHandler(async ({ type, id }) => {
    const m = /^(tt\d+)(?::(\d+):(\d+))?$/.exec(String(id || ''));
    if (!m || (type !== 'movie' && type !== 'series')) return { streams: [] };
    const imdbId = m[1];
    const season = m[2] ? parseInt(m[2], 10) : undefined;
    const episode = m[3] ? parseInt(m[3], 10) : undefined;
    const mediaType = type === 'series' ? 'tv' : 'movie';
    const cacheKey = type + ':' + id;

    const started = Date.now();

    // Cache compartilhado (10 min) guarda SÓ os providers de URL estável.
    // O WatchPlay fica fora: a URL assinada dele expira em 10 min, então
    // uma URL guardada no cache pode expirar antes do uso (403 no play).
    // Por isso o cache guarda também tmdbId/display — no acerto de cache
    // o WatchPlay roda fresco sem precisar resolver o meta de novo.
    const cached = cache.get(cacheKey);
    let baseStreams;
    let tmdbId;
    let display;
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
      baseStreams = cached.streams;
      tmdbId = cached.tmdbId;
      display = cached.display;
      console.log('[stream] ' + cacheKey + ': cache (' + baseStreams.length + ' streams)');
    } else {
      let info;
      try {
        info = await resolveInfo(imdbId, type);
      } catch (err) {
        console.error('[stream] ' + cacheKey + ': meta falhou: ' + (err && err.message ? err.message : err));
        return { streams: [] };
      }
      tmdbId = info.tmdbId;
      console.log('[stream] ' + cacheKey + ': tmdb=' + tmdbId + ' titulo="' + info.title +
        '" ano=' + info.year + ' fonte=' + info.source);

      // O que o formatador de streams precisa para montar o título em 3 linhas
      // (ver lib/streams.js): título, ano, tipo e, p/ séries, temporada/episódio.
      display = {
        title: info.title,
        year: info.year,
        type: type,
        season: season,
        episode: episode,
      };

      const jobs = [
        { name: 'MovieBox', run: () => moviebox.getStreams(tmdbId, mediaType, season, episode, info) },
        { name: 'PrimeFlix', run: () => primeflix.getStreams(tmdbId, mediaType, season, episode, info) },
        { name: 'BRFlix', run: () => brflix.getStreams(tmdbId, mediaType, season, episode, info) },
        { name: 'Kairou', run: () => kairou.getStreams(tmdbId, mediaType, season, episode, info) },
        { name: 'CineAgora', run: () => cineagora.getStreams(tmdbId, mediaType, season, episode, info) },
        { name: 'EmbedMovies', run: () => embedmovies.getStreams(tmdbId, mediaType, season, episode, info) },
        { name: 'RedeFlix', run: () => redeflix.getStreams(tmdbId, mediaType, season, episode, info) },
      ];

      const results = await Promise.all(jobs.map(async (job) => {
        const t0 = Date.now();
        try {
          const list = await withTimeout(Promise.resolve().then(job.run), PROVIDER_TIMEOUT_MS, job.name);
          const arr = Array.isArray(list) ? list : [];
          console.log('[stream] ' + cacheKey + ' ' + job.name + ': ' + arr.length +
            ' streams em ' + (Date.now() - t0) + 'ms');
          return arr.map((s) => toStremioStream(s, job.name, imdbId, display)).filter(Boolean);
        } catch (err) {
          console.error('[stream] ' + cacheKey + ' ' + job.name + ' falhou em ' + (Date.now() - t0) +
            'ms: ' + (err && err.message ? err.message : err));
          return [];
        }
      }));

      baseStreams = results.flat();
      cache.set(cacheKey, { at: Date.now(), streams: baseStreams, tmdbId, display });
    }

    // WatchPlay: sempre fresco, fora do cache (URL assinada de 10 min).
    // Roda a cada request e entra por último, como fallback.
    let freshStreams = [];
    try {
      const t0 = Date.now();
      const list = await withTimeout(
        Promise.resolve().then(() => watchplay.getStreams(tmdbId, mediaType, season, episode)),
        PROVIDER_TIMEOUT_MS, 'WatchPlay');
      const arr = Array.isArray(list) ? list : [];
      console.log('[stream] ' + cacheKey + ' WatchPlay (fresco): ' + arr.length +
        ' streams em ' + (Date.now() - t0) + 'ms');
      freshStreams = arr.map((s) => toStremioStream(s, 'WatchPlay', imdbId, display)).filter(Boolean);
    } catch (err) {
      console.error('[stream] ' + cacheKey + ' WatchPlay falhou: ' +
        (err && err.message ? err.message : err));
    }

    // v0.4.1 (ideia do Davi): Dublado primeiro, depois Legendado, depois
    // Original, por último outros idiomas — sem tocar no cache nem no
    // formato do cartão (a ordenação acontece na saída, a cada request).
    const streams = sortStreamsByAudio(baseStreams.concat(freshStreams));
    console.log('[stream] ' + cacheKey + ': total ' + streams.length +
      ' streams em ' + (Date.now() - started) + 'ms');
    return { streams };
  });

  return builder;
}

module.exports = { buildAddon, MANIFEST };

// URL pública do manifest (a mesma do deploy na Baby BeamUp). É o link
// que a landing mostra para copiar e o que o botão "Instalar no Stremio"
// usa — não é a URL local: instalar pelo localhost não funciona fora da VM.
const PUBLIC_MANIFEST_URL = 'https://cf2d369ae40b-ivadz-piloto.baby-beamup.club/manifest.json';

// Landing / página de configuração (rotas "/" e "/configure"), no estilo
// da página do King VOD: logo, nome, descrição, caixa com o link do
// manifest para copiar, botão "Instalar no Stremio" e os marcadores.
// O SDK já serviria uma landing padrão em "/", mas ela é genérica demais;
// por isso o servidor é montado aqui com Express + getRouter do SDK,
// e a landing é servida antes do router (o manifest e as streams
// continuam no router, sem mudança).
function landingHTML() {
  const m = MANIFEST;
  return '<!DOCTYPE html>\n' +
    '<html lang="pt-BR">\n' +
    '<head>\n' +
    '<meta charset="utf-8">\n' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    '<title>King Cine — Filmes e Séries Dublados para Stremio</title>\n' +
    '<style>\n' +
    '  * { box-sizing: border-box; }\n' +
    '  body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; ' +
    'background: #141414; color: #f5f5f5; ' +
    'font-family: -apple-system, "Segoe UI", Roboto, Arial, sans-serif; padding: 24px; }\n' +
    '  .card { width: 100%; max-width: 520px; background: #1f1f1f; border: 1px solid #333; ' +
    'border-radius: 24px; padding: 36px 28px; text-align: center; ' +
    'box-shadow: 0 12px 48px rgba(0,0,0,.6); }\n' +
    '  .logo { width: 120px; height: 120px; border-radius: 24px; }\n' +
    '  h1 { margin: 18px 0 8px; font-size: 34px; letter-spacing: .5px; color: #f5c518; }\n' +
    '  p.desc { margin: 0 0 24px; color: #ccc; font-size: 16px; line-height: 1.5; }\n' +
    '  .box { background: #141414; border: 1px solid #333; border-radius: 14px; padding: 16px; text-align: left; }\n' +
    '  .box label { display: block; font-size: 12px; font-weight: 700; letter-spacing: 1px; ' +
    'color: #f5c518; margin-bottom: 8px; }\n' +
    '  .row { display: flex; gap: 8px; }\n' +
    '  .row input { flex: 1; min-width: 0; background: #262626; color: #eee; border: 1px solid #444; ' +
    'border-radius: 8px; padding: 10px; font-size: 13px; }\n' +
    '  .row button { background: #f5c518; color: #111; border: 0; border-radius: 8px; ' +
    'padding: 10px 14px; font-weight: 700; cursor: pointer; white-space: nowrap; }\n' +
    '  .copied { display: none; margin-top: 8px; font-size: 13px; color: #7ee081; }\n' +
    '  .install { display: block; margin-top: 20px; background: #f5a623; color: #111; ' +
    'text-decoration: none; font-weight: 800; font-size: 18px; padding: 16px; border-radius: 999px; }\n' +
    '  .badges { margin-top: 22px; display: flex; flex-wrap: wrap; gap: 12px; justify-content: center; ' +
    'color: #ccc; font-size: 14px; }\n' +
    '  .badges span::before { content: "✓ "; color: #f5c518; font-weight: 700; }\n' +
    '</style>\n' +
    '</head>\n' +
    '<body>\n' +
    '  <div class="card">\n' +
    '    <img class="logo" src="' + m.logo + '" alt="King Cine">\n' +
    '    <h1>' + m.name + '</h1>\n' +
    '    <p class="desc">' + m.description + '</p>\n' +
    '    <div class="box">\n' +
    '      <label>📦 LINK DO MANIFEST</label>\n' +
    '      <div class="row">\n' +
    '        <input id="manifestUrl" type="text" readonly value="' + PUBLIC_MANIFEST_URL + '">\n' +
    '        <button type="button" onclick="copyManifest()">Copiar</button>\n' +
    '      </div>\n' +
    '      <div class="copied" id="copied">Link copiado!</div>\n' +
    '    </div>\n' +
    '    <a class="install" href="stremio://' + PUBLIC_MANIFEST_URL.replace(/^https?:\/\//, '') + '">👑 Instalar no Stremio</a>\n' +
    '    <div class="badges"><span>Filmes Dublados</span><span>Séries Dubladas</span><span>Alta Qualidade</span></div>\n' +
    '  </div>\n' +
    '  <script>\n' +
    '    function copyManifest() {\n' +
    '      var input = document.getElementById("manifestUrl");\n' +
    '      var done = function () { document.getElementById("copied").style.display = "block"; };\n' +
    '      if (navigator.clipboard && navigator.clipboard.writeText) {\n' +
    '        navigator.clipboard.writeText(input.value).then(done, function () { input.select(); document.execCommand("copy"); done(); });\n' +
    '      } else { input.select(); document.execCommand("copy"); done(); }\n' +
    '    }\n' +
    '  </script>\n' +
    '</body>\n' +
    '</html>\n';
}

// TEMPORÁRIO — probe Abyss, remover após o teste (2026-12-06).
// Rota GET /_probe-abyss: testa se o IP do servidor (BeamUp) consegue baixar
// a mídia do Abyss (o que destravaria os filmes do FSHD + FilmeFlix +
// UltraCineTV de uma vez). A cifra já está resolvida (AES-256-CTR, chave =
// MD5-hex de `{user_id}:{slug}:{md5_id}` — ver GUIREPO-PROVIDERS-ANALISE.md
// §8 e o `AbyssResolver`/`AbyssProtocol` do GuiRepo): o que falta provar é
// SÓ o fetch da mídia a partir de IP de datacenter. Sem nenhum parâmetro do
// usuário — os casos de teste são fixos no código; as URLs de mídia são
// resolvidas frescas a cada request (nunca embutidas) e o JSON de resposta
// NÃO inclui nenhuma URL de mídia (só host + tipo + qualidade), para não
// vazar token. Usa só `node:crypto` — nada de dependência nova, nada de
// executar JS de terceiros. Será removida logo após lermos o resultado.
const PROBE_ABYSS_FETCH_TIMEOUT_MS = 6000;
const PROBE_ABYSS_CASE_TIMEOUT_MS = 12000;

async function probeAbyssFetch(url, headers, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs || PROBE_ABYSS_FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal, headers: { 'User-Agent': BROWSER_UA, ...headers } });
    const buf = Buffer.from(await res.arrayBuffer());
    return { status: res.status, contentType: res.headers.get('content-type') || '', buf };
  } finally {
    clearTimeout(timer);
  }
}

async function probeAbyssFetchText(url, headers, timeoutMs) {
  const r = await probeAbyssFetch(url, headers, timeoutMs);
  return { status: r.status, contentType: r.contentType, text: r.buf.toString('utf8') };
}

// Decrypt do AbyssProtocol.decrypt: chave = MD5(seed) em hex ASCII (32 bytes),
// AES-256-CTR, IV = primeiros 16 bytes da chave.
function probeAbyssDecrypt(bytes, seed) {
  const keyHex = crypto.createHash('md5').update(seed, 'utf8').digest('hex');
  const key = Buffer.from(keyHex, 'ascii');
  const d = crypto.createDecipheriv('aes-256-ctr', key, key.subarray(0, 16));
  return Buffer.concat([d.update(bytes), d.final()]);
}

// LegacyToken do AbyssProtocol.legacyToken: chave = MD5 dos dígitos do tamanho.
function probeAbyssLegacyToken(path, size) {
  const digits = Buffer.from(String(size).split('').map((c) => Number(c)));
  const keyHex = crypto.createHash('md5').update(digits).digest('hex');
  const key = Buffer.from(keyHex, 'ascii');
  const c = crypto.createCipheriv('aes-256-ctr', key, key.subarray(0, 16));
  const first = Buffer.concat([c.update(Buffer.from(path, 'utf8')), c.final()]).toString('base64').replace(/=+$/, '');
  return Buffer.from(first, 'ascii').toString('base64').replace(/=+$/, '');
}

// Extrai o blob `datas` da página do player Abyss e decifra o `media`.
function probeAbyssResolveMedia(html) {
  const m = html.match(/(?:const|var|let)\s+datas\s*=\s*["']([^"']+)/);
  if (!m) throw new Error('datas não encontrado na página do player');
  const data = JSON.parse(Buffer.from(m[1], 'base64').toString('latin1'));
  const seed = `${data.user_id}:${data.slug}:${data.md5_id}`;
  let media = data.media;
  if (typeof media === 'string') {
    media = JSON.parse(probeAbyssDecrypt(Buffer.from(media, 'latin1'), seed).toString('utf8'));
  }
  return { data, media, seed };
}

// Escolhe a fonte 720p ativa (ou a melhor disponível) e monta a URL da mídia.
function probeAbyssBuildMediaUrl(media, data) {
  const sources = (media.mp4 && Array.isArray(media.mp4.sources) ? media.mp4.sources : [])
    .filter((s) => s && s.status === true);
  if (!sources.length) throw new Error('nenhuma fonte ativa no media');
  const pick = sources.find((s) => /^720p?$/i.test(String(s.label || ''))) ||
    sources.slice().sort((a, b) => (Number(b.size) || 0) - (Number(a.size) || 0))[0];
  const label = String(pick.label || 'MP4');
  if (pick.path && pick.url) {
    const base = String(pick.url).replace(/\/$/, '');
    const path = String(pick.path).replace(/^\//, '');
    return { kind: 'direct', quality: label, size: Number(pick.size) || 0, url: `${base}/${path}`, seedName: path.split('/').pop() };
  }
  // Sem path/url: rota nativa (legacy) — /mp4/<md5_id>/<res_id>/<size>?v=<slug>
  const domains = Array.isArray(media.mp4.domains) ? media.mp4.domains : [];
  const domain = domains.find((d) => typeof d === 'string' && String(pick.sub || '') && d.includes(String(pick.sub))) || domains[0];
  if (!domain) throw new Error('nenhum domínio para a rota nativa');
  const route = `/mp4/${data.md5_id}/${pick.res_id}/${pick.size}?v=${data.slug}`;
  const token = probeAbyssLegacyToken(route, Number(pick.size));
  return { kind: 'legacy-sora', quality: label, size: Number(pick.size) || 0, url: `https://${domain}/sora/${pick.size}/${token}`, seedName: token };
}

// Busca os primeiros 64 KB da mídia (Range) e diz se é MP4 válido — cru, ou
// após o initialBlock (decrypt do 1º bloco com seed = nome do arquivo).
async function probeAbyssFetchMedia(mediaUrl, referer, seedName) {
  const r = await probeAbyssFetch(mediaUrl.url, { Referer: referer, Range: 'bytes=0-65535' });
  let isMp4 = false;
  let isMp4Decrypted = false;
  if (r.buf.length >= 8 && r.buf.toString('ascii', 4, 8) === 'ftyp') {
    isMp4 = true;
  } else if (r.buf.length >= 12 && seedName) {
    try {
      const dec = probeAbyssDecrypt(r.buf.subarray(0, Math.min(65536, r.buf.length)), seedName);
      if (dec.toString('ascii', 4, 8) === 'ftyp') isMp4Decrypted = true;
    } catch (_) { /* não decifrou — fica false */ }
  }
  return {
    mediaStatus: r.status,
    mediaBytes: r.buf.length,
    mediaContentType: r.contentType,
    isMp4: isMp4 || isMp4Decrypted,
    isMp4Decrypted,
  };
}

function probeAbyssMediaReport(mediaUrl) {
  let host = '';
  try { host = new URL(mediaUrl.url).hostname; } catch (_) { host = ''; }
  return { mediaKind: mediaUrl.kind, quality: mediaUrl.quality, size: mediaUrl.size, mediaHost: host };
}

// Caso 1+3: FilmeFlix CdD — busca → página → ajax (doo_player_ajax) →
// embed Abyss → decrypt. Devolve o decrypt + URL legacy 720p e .fd 720p.
async function probeAbyssResolveFilmeFlix() {
  const search = await probeAbyssFetchText('https://filmeflix.boats/?s=Cidade+de+Deus');
  if (search.status !== 200) throw new Error(`busca FilmeFlix HTTP ${search.status}`);
  const link = search.text.match(/href="(https:\/\/filmeflix\.boats\/filmes\/cidade-de-deus\/?)"/i)?.[1];
  if (!link) throw new Error('página do filme não achada na busca');
  const page = await probeAbyssFetchText(link);
  if (page.status !== 200) throw new Error(`página do filme HTTP ${page.status}`);
  const origin = new URL(link).origin;
  const tags = [...page.text.matchAll(/dooplay_player_option[^>]*>/g)].map((m) => m[0]);
  const attr = (tag, name) => tag.match(new RegExp(name + `=['"]([^'"]+)`))?.[1] || '';
  let playerUrl = '';
  for (const tag of tags) {
    const nume = attr(tag, 'data-nume');
    if (!nume || /^trailer$/i.test(nume)) continue;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PROBE_ABYSS_FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(`${origin}/wp-admin/admin-ajax.php`, {
        method: 'POST', signal: controller.signal,
        headers: { 'User-Agent': BROWSER_UA, 'Content-Type': 'application/x-www-form-urlencoded', 'X-Requested-With': 'XMLHttpRequest', Referer: link },
        body: new URLSearchParams({ action: 'doo_player_ajax', post: attr(tag, 'data-post'), nume, type: attr(tag, 'data-type') }).toString(),
      });
      const text = await res.text();
      let embed = '';
      try { embed = (JSON.parse(text).embed_url || '').replace(/\\\//g, '/'); } catch (_) { /* ignora */ }
      if (/abyssplayer/i.test(embed)) { playerUrl = embed; break; }
    } finally { clearTimeout(timer); }
  }
  if (!playerUrl) throw new Error('nenhum embed Abyss nas opções do FilmeFlix');
  const ab = await probeAbyssFetchText(playerUrl, { Referer: link });
  if (ab.status !== 200 || ab.text.length < 1000) throw new Error(`página Abyss HTTP ${ab.status}`);
  const { data, media } = probeAbyssResolveMedia(ab.text);
  const legacy = probeAbyssBuildMediaUrl(media, data);
  let frist = null;
  const fdList = Array.isArray(media.mp4 && media.mp4.fristDatas) ? media.mp4.fristDatas : [];
  const fd720 = fdList.find((f) => Number(f.res_id) === 4) || fdList[0];
  if (fd720 && fd720.url) {
    frist = { kind: 'fristdatas-fd', quality: '720p', size: Number(fd720.size) || 0, url: String(fd720.url), seedName: String(fd720.url).split('/').pop() };
  }
  return { playerUrl, data, media, legacy, frist };
}

// Caso 2: FSHD — A Odisseia (tt33764258; CdD dá 404 no FSHD, não usar).
async function probeAbyssResolveFshd() {
  const pageUrl = 'https://fshd.link/filme/tt33764258';
  const page = await probeAbyssFetchText(pageUrl);
  if (page.status !== 200) throw new Error(`página FSHD HTTP ${page.status}`);
  const ci = page.text.match(/CONTENT_INFO\s*=\s*['"]?(\d+)/)?.[1];
  const ct = page.text.match(/CONTENT_TYPE\s*=\s*['"]?(\d+)/)?.[1] || '1';
  if (!ci) throw new Error('CONTENT_INFO não achado na página FSHD');
  const opts = [...page.text.matchAll(/server-selector[^>]*data-id="(\d+)"[^>]*data-lang="(\d+)"/g)];
  const dub = opts.find((o) => o[2] === '1') || opts[0];
  if (!dub) throw new Error('nenhuma opção de servidor na página FSHD');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_ABYSS_FETCH_TIMEOUT_MS);
  let plText = '';
  try {
    const res = await fetch('https://fshd.link/api/players', {
      method: 'POST', signal: controller.signal,
      headers: { 'User-Agent': BROWSER_UA, 'Content-Type': 'application/json', Referer: pageUrl },
      body: JSON.stringify({ content_info: Number(ci), content_type: Number(ct), video_id: Number(dub[1]) }),
    });
    plText = await res.text();
    if (res.status !== 200) throw new Error(`api/players HTTP ${res.status}`);
  } finally { clearTimeout(timer); }
  let videoUrl = '';
  try { videoUrl = JSON.parse(plText).video_url || ''; } catch (_) { /* ignora */ }
  if (typeof videoUrl !== 'string' || !/^https?:\/\//.test(videoUrl)) throw new Error('video_url inválido no /api/players');
  const vpage = await probeAbyssFetchText(videoUrl, { Referer: pageUrl });
  if (vpage.status !== 200) throw new Error(`página do vídeo HTTP ${vpage.status}`);
  const redir = vpage.text.match(/window\.location\.href\s*=\s*["']([^"']+)["']/)?.[1]
    || vpage.text.match(/location\.replace\(["']([^"']+)["']\)/)?.[1];
  if (!redir || !/abyssplayer/i.test(redir)) throw new Error('redirect para o Abyss não achado');
  const ab = await probeAbyssFetchText(redir.split('?')[0], { Referer: videoUrl });
  if (ab.status !== 200 || ab.text.length < 1000) throw new Error(`página Abyss HTTP ${ab.status}`);
  const { data, media } = probeAbyssResolveMedia(ab.text);
  const direct = probeAbyssBuildMediaUrl(media, data);
  return { playerUrl: redir.split('?')[0], data, media, direct };
}

async function probeAbyssRunCase(caseName, fn) {
  try {
    const result = await Promise.race([
      fn(),
      new Promise((_, reject) => setTimeout(() => reject(new Error(`timeout de ${PROBE_ABYSS_CASE_TIMEOUT_MS}ms no caso`)), PROBE_ABYSS_CASE_TIMEOUT_MS)),
    ]);
    return { case: caseName, decryptOk: true, ...result };
  } catch (err) {
    return { case: caseName, decryptOk: false, error: err && err.message ? err.message : String(err) };
  }
}

async function serveProbeAbyss(req, res) {
  // Casos em paralelo (o sequencial estourava o 504 do proxy, ~13 s).
  const results = await Promise.all([
    probeAbyssRunCase('filmeflix-cdd-abyss-legacy', async () => {
      const r = await probeAbyssResolveFilmeFlix();
      const media = await probeAbyssFetchMedia(r.legacy, r.playerUrl, r.legacy.seedName);
      return { ...probeAbyssMediaReport(r.legacy), ...media };
    }),
    probeAbyssRunCase('fshd-odisseia-abyss-direct', async () => {
      const r = await probeAbyssResolveFshd();
      const media = await probeAbyssFetchMedia(r.direct, r.playerUrl, r.direct.seedName);
      return { ...probeAbyssMediaReport(r.direct), ...media };
    }),
    probeAbyssRunCase('filmeflix-cdd-fristdatas', async () => {
      const r = await probeAbyssResolveFilmeFlix();
      if (!r.frist) throw new Error('fristDatas 720p não achado no media');
      const media = await probeAbyssFetchMedia(r.frist, r.playerUrl, r.frist.seedName);
      return { ...probeAbyssMediaReport(r.frist), ...media };
    }),
  ]);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify({ probedAt: new Date().toISOString(), results }, null, 2));
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 7000;
  const builder = buildAddon();
  const app = express();
  // Landing antes do router do SDK: "/" e "/configure" servem a página;
  // o manifest e as streams continuam no router, sem mudança.
  const serveLanding = (req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end(landingHTML());
  };
  app.get('/', serveLanding);
  app.get('/configure', serveLanding);
  app.get('/_probe-abyss', serveProbeAbyss);
  app.use(getRouter(builder.getInterface()));
  app.listen(port, () => {
    console.log('[king-cine] rodando em http://localhost:' + port + '/manifest.json');
    console.log('[king-cine] TMDB_API_KEY: ' + (process.env.TMDB_API_KEY ? 'definida (env)' : 'ausente — usando só Cinemeta'));
  });
}
