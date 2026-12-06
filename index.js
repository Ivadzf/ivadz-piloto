// Ivadz Piloto — addon Stremio/Nuvio (stream-only), protótipo local.
//
// Manifest: resources ["stream"], types ["movie","series"], idPrefixes ["tt"],
// sem catálogo. O Stremio/Nuvio pede /stream/<movie|series>/<tt-id>[:S:E].json
// e o addon resolve o título no Cinemeta (sem chave), roda os 3 providers em
// paralelo e devolve as streams no formato do protocolo Stremio.
//
// Providers (ordem de prioridade na resposta): VenoPlay, MovieBox, PrimeFlix.
// Cada um roda com timeout de 30s; quem falha ou estoura o tempo devolve [] e
// não derruba os outros. Cache em memória de 10 minutos por id.
// 30s (era 8s): 8s cortava o VenoPlay (~11s só p/ falhar) e o MovieBox
// (60-86s na VM); 30s dá chance real aos providers sem esperar para sempre.
// É também o motivo de o deploy ser BeamUp e não Vercel Hobby (~10s).
//
// Sem nenhuma chave embutida: TMDB_API_KEY só é lida de variável de ambiente
// (ver lib/meta.js) e, se existir, é repassada a globalThis.TMDB_API_KEY para
// o caminho original dos providers — nunca há chave no código.
//
// Uso:  node index.js   (ou: PORT=7000 node index.js)
//       curl http://localhost:7000/manifest.json

const { addonBuilder, serveHTTP, getRouter } = require('stremio-addon-sdk');
const { resolveInfo } = require('./lib/meta');
const { toStremioStream } = require('./lib/streams');
const venoplay = require('./providers/venoplay');
const moviebox = require('./providers/moviebox');
const primeflix = require('./providers/primeflix');

// Caminho original dos providers (TMDB via globalThis) continua valendo
// quando a chave vem de variável de ambiente — nunca embutida no código.
if (process.env.TMDB_API_KEY) globalThis.TMDB_API_KEY = process.env.TMDB_API_KEY;

const MANIFEST = {
  id: 'org.ivadz.nuvio-pilot',
  version: '0.1.0',
  name: 'Ivadz Piloto',
  description: 'Piloto stream-only: VenoPlay, MovieBox e PrimeFlix (PT-BR) via addon Stremio/Nuvio.',
  resources: ['stream'],
  types: ['movie', 'series'],
  idPrefixes: ['tt'],
  catalogs: [], // stream-only: sem catálogo (o linter do SDK exige o array)
};

const PROVIDER_TIMEOUT_MS = 30000;
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutos, igual ao cache do MovieBox
const cache = new Map(); // "<type>:<id>" -> { at, streams }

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

    const cached = cache.get(cacheKey);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
      console.log('[stream] ' + cacheKey + ': cache (' + cached.streams.length + ' streams)');
      return { streams: cached.streams };
    }

    const started = Date.now();
    let info;
    try {
      info = await resolveInfo(imdbId, type);
    } catch (err) {
      console.error('[stream] ' + cacheKey + ': meta falhou: ' + (err && err.message ? err.message : err));
      return { streams: [] };
    }
    const tmdbId = info.tmdbId;
    console.log('[stream] ' + cacheKey + ': tmdb=' + tmdbId + ' titulo="' + info.title +
      '" ano=' + info.year + ' fonte=' + info.source);

    const jobs = [
      { name: 'VenoPlay', run: () => venoplay.getStreams(tmdbId, mediaType, season, episode) },
      { name: 'MovieBox', run: () => moviebox.getStreams(tmdbId, mediaType, season, episode, info) },
      { name: 'PrimeFlix', run: () => primeflix.getStreams(tmdbId, mediaType, season, episode, info) },
    ];

    const results = await Promise.all(jobs.map(async (job) => {
      const t0 = Date.now();
      try {
        const list = await withTimeout(Promise.resolve().then(job.run), PROVIDER_TIMEOUT_MS, job.name);
        const arr = Array.isArray(list) ? list : [];
        console.log('[stream] ' + cacheKey + ' ' + job.name + ': ' + arr.length +
          ' streams em ' + (Date.now() - t0) + 'ms');
        return arr.map((s) => toStremioStream(s, job.name, imdbId)).filter(Boolean);
      } catch (err) {
        console.error('[stream] ' + cacheKey + ' ' + job.name + ' falhou em ' + (Date.now() - t0) +
          'ms: ' + (err && err.message ? err.message : err));
        return [];
      }
    }));

    const streams = results.flat();
    cache.set(cacheKey, { at: Date.now(), streams });
    console.log('[stream] ' + cacheKey + ': total ' + streams.length +
      ' streams em ' + (Date.now() - started) + 'ms');
    return { streams };
  });

  return builder;
}

module.exports = { buildAddon, MANIFEST };

if (require.main === module) {
  const port = Number(process.env.PORT) || 7000;
  const builder = buildAddon();
  serveHTTP(builder.getInterface(), { port });
  console.log('[ivadz-piloto] rodando em http://localhost:' + port + '/manifest.json');
  console.log('[ivadz-piloto] TMDB_API_KEY: ' + (process.env.TMDB_API_KEY ? 'definida (env)' : 'ausente — usando só Cinemeta'));
}
