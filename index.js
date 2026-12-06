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

// TEMPORÁRIO — probe Netcine, remover após o teste (2026-12-06).
// Rota GET /_probe-netcine: testa se o IP do servidor (BeamUp) passa no gate
// de IP do player do Netcine. O teste do Davi no Termux (curl com o cookie
// XCRF=XCRF, do IP do celular dele) voltou HTTP 200 com 3302 bytes — a página
// real do player, com o link "Assistir Online" para hls/hls.php (token `apr`
// dentro da página). Da VM, a mesma página volta 200 com 0 bytes: o gate é
// o IP, não o JS do navegador. Sem nenhum parâmetro do usuário — a lista de
// URLs é fixa no código (allowlist); o token `apr` é extraído da página que
// o próprio probe buscou, nunca aceito de fora nem reutilizado de outra
// sessão. Será removida logo após lermos o resultado.
const PROBE_NETCINE_URLS = [
  'https://netcine.bid/media-player/hlsarchive.php?n=COGOD2002DUB&p=zorel',
  'https://netcine.bid/media-player/hlsarchive.php?n=BAPCAGOTHAM2023LEG&p=zorel',
];
const PROBE_NETCINE_TIMEOUT_MS = 8000;
const PROBE_NETCINE_HEADERS = {
  'User-Agent': BROWSER_UA,
  Referer: 'https://netcine.bid/',
  Cookie: 'XCRF=XCRF',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
};

async function probeNetcineFetch(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_NETCINE_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal, headers: PROBE_NETCINE_HEADERS });
    const text = await res.text();
    return { status: res.status, text };
  } catch (err) {
    return {
      status: 0,
      text: '',
      error: err && err.name === 'AbortError'
        ? 'timeout de ' + PROBE_NETCINE_TIMEOUT_MS + 'ms'
        : (err && err.message ? err.message : String(err)),
    };
  } finally {
    clearTimeout(timer);
  }
}

async function probeNetcineOne(url) {
  const page = await probeNetcineFetch(url);
  const text = page.text || '';
  const bytes = Buffer.byteLength(text);
  const hasPlayerLink = text.includes('hls/hls.php') && text.includes('Assistir Online');
  let hls = null;
  if (hasPlayerLink) {
    // Extrai o href do hls.php da página que o próprio probe buscou.
    const m = text.match(/href="([^"]*hls\/hls\.php[^"]*)"/i);
    if (m) {
      let hlsUrl = m[1].replace(/&amp;/g, '&');
      if (hlsUrl.startsWith('/')) hlsUrl = 'https://netcine.bid' + hlsUrl;
      const hlsRes = await probeNetcineFetch(hlsUrl);
      const hlsText = hlsRes.text || '';
      hls = {
        url: hlsUrl,
        status: hlsRes.status,
        bytes: Buffer.byteLength(hlsText),
        isPlaylist: hlsText.startsWith('#EXTM3U') || hlsText.includes('m3u8'),
      };
      if (hlsRes.error) hls.error = hlsRes.error;
    }
  }
  const result = { url, status: page.status, bytes, hasPlayerLink, hls };
  if (page.error) result.error = page.error;
  return result;
}

async function serveProbeNetcine(req, res) {
  // Em paralelo: o probe sequencial anterior estourava o timeout do proxy na
  // frente do BeamUp (~13 s — 504 antes de terminar). Com 2 x 8 s em
  // paralelo o pior caso é ~8 s (+ o fetch do hls, se houver link).
  const results = await Promise.all(PROBE_NETCINE_URLS.map((url) => probeNetcineOne(url)));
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
  app.get('/_probe-netcine', serveProbeNetcine);
  app.use(getRouter(builder.getInterface()));
  app.listen(port, () => {
    console.log('[king-cine] rodando em http://localhost:' + port + '/manifest.json');
    console.log('[king-cine] TMDB_API_KEY: ' + (process.env.TMDB_API_KEY ? 'definida (env)' : 'ausente — usando só Cinemeta'));
  });
}
