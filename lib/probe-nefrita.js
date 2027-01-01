// lib/probe-nefrita.js — PROBE TEMPORARIO da Nefrita (go Davi
// 2027-01-01 14:25 BRT: "Probe filmes e series, excecao
// consciente"). Serve SO 3 titulos fixos p/ play no celular dele:
// Cidade de Deus (filme), Demon Slayer S1E1 e Round 6 S1E1.
// Qualquer outro id -> lista vazia. Manifest temporario proprio
// em /_probe-nefrita/manifest.json; o manifest publico, os
// providers ativos, a ordenacao, o configure, a TV e as legendas
// NAO sao tocados. A Nefrita continua DESATIVADA no addon
// principal; porte/reativacao exige go separado depois do play.
//
// Cadeia (sonda REDEFLIXAPI-SONDA-2027-01-01.md, resolvida da VPS
// BR em 0,8-1,8 s; da VM o resolve da 403 verificacao humana por
// reputacao de IP): GET embed publico -> JSON rf-data
// (sources.default + fast.default = launchTicket de uso unico)
// -> POST /playerkys/source.php {ticket} -> MP4 direto. Sem
// fast, fallback do proprio player: POST /playback-resolve.php
// {ticket, server:'default'} -> url ou launchTicket. Sem conta,
// sem pagamento, sem credencial embutida: ticket nasce em
// runtime do embed publico e nunca e logado/commitado; a URL
// final (serie expira ~3 h) idem — resolve fresco por pedido,
// sem cache de URL. Qualidade medida no MP4 (lib/mp4probe,
// Range pequeno; cache so da qualidade): sem dimensao legivel,
// cartao sem qualidade. Audio Dublado: faixa `por` provada na
// sonda nos 3 titulos fixos.
//
// REMOCAO (etapa posterior ao retorno do Davi): apagar este
// arquivo + lib/probe-nefrita.test.js, retirar o mount e a
// isencao do rewrite de config no index.js, e verificar 404 em
// /_probe-nefrita/manifest.json.

const express = require('express');
const crypto = require('node:crypto');
const { toStremioStream, BROWSER_UA } = require('./streams');
const { probeMp4 } = require('./mp4probe');

const BASE = 'https://redeflixapi.autos';
const EMBED_TIMEOUT_MS = 8000;
const RESOLVE_TIMEOUT_MS = 8000;
const MAX_BODY_BYTES = 512 * 1024;

// Titulos fixos do probe (chave = rota Stremio type/id). Nada
// fora desta tabela resolve: o probe nao e um provider.
const TITULOS = {
  'movie/tt0317248': {
    slug: 'cidade-de-deus',
    embed: '/filme/598',
    imdbId: 'tt0317248',
    display: { title: 'Cidade de Deus', year: 2002, type: 'movie', originalLanguage: 'pt' },
  },
  'series/tt9335498:1:1': {
    slug: 'demon-slayer-s1e1',
    embed: '/serie/85937/1/1',
    imdbId: 'tt9335498',
    display: {
      title: 'Demon Slayer', year: 2019, type: 'series',
      season: 1, episode: 1, originalLanguage: 'ja',
    },
  },
  'series/tt10919420:1:1': {
    slug: 'round-6-s1e1',
    embed: '/serie/93405/1/1',
    imdbId: 'tt10919420',
    display: {
      title: 'Round 6', year: 2021, type: 'series',
      season: 1, episode: 1, originalLanguage: 'ko',
    },
  },
};

function tituloFixo(type, id) {
  return TITULOS[String(type) + '/' + String(id)] || null;
}

// Extrai o JSON rf-data da pagina do embed. Devolve so os campos
// usados (flags + tickets de runtime); titulo/qualidade
// declarados nao viram rotulo.
function parseRfData(html) {
  const m = /<script id="rf-data"[^>]*>([\s\S]*?)<\/script>/.exec(String(html || ''));
  if (!m) return null;
  let data;
  try { data = JSON.parse(m[1]); } catch { return null; }
  const props = data && data.props;
  if (!props || typeof props !== 'object') return null;
  const sources = props.sources || {};
  const fast = props.fast || {};
  return {
    defaultDisponivel: sources.default === true,
    launchTicket: typeof fast.default === 'string' ? fast.default : '',
    ticket: typeof props.ticket === 'string' ? props.ticket : '',
  };
}

async function fetchComTimeout(url, opts, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...(opts || {}), signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function lerTextoLimitado(res) {
  const text = await res.text();
  return text.length > MAX_BODY_BYTES ? '' : text;
}

// Cookies que o embed definir voltam no POST, como o navegador
// faz (credentials same-origin no player). Nunca logados.
function cookieHeader(res) {
  try {
    const cookies = typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie() : [];
    const pares = cookies.map((c) => String(c).split(';')[0].trim()).filter(Boolean);
    return pares.length ? pares.join('; ') : '';
  } catch {
    return '';
  }
}

async function postJson(path, body, cookie) {
  const headers = {
    'User-Agent': BROWSER_UA,
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'X-Requested-With': 'RedeFlixPlayer',
    Origin: BASE,
    Referer: BASE + '/playerkys/player-shell.html',
  };
  if (cookie) headers.Cookie = cookie;
  const res = await fetchComTimeout(BASE + path, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  }, RESOLVE_TIMEOUT_MS);
  const text = await lerTextoLimitado(res);
  let json = null;
  try { json = JSON.parse(text); } catch { /* corpo nao-JSON: trata como falha */ }
  return { status: res.status, json };
}

function urlValida(u) {
  return typeof u === 'string' && /^https:\/\//.test(u) ? u : '';
}

// Resolve fresco de um titulo fixo. Devolve { url, etapa } ou
// { url: '', etapa } com a etapa onde parou (so p/ log agregado,
// sem ticket/URL). Nunca lanca.
async function resolver(titulo) {
  try {
    const embedRes = await fetchComTimeout(BASE + titulo.embed, {
      headers: { 'User-Agent': BROWSER_UA, Accept: 'text/html' },
    }, EMBED_TIMEOUT_MS);
    if (embedRes.status !== 200) return { url: '', etapa: 'embed-' + embedRes.status };
    const cookie = cookieHeader(embedRes);
    const rf = parseRfData(await lerTextoLimitado(embedRes));
    if (!rf || !rf.defaultDisponivel) return { url: '', etapa: 'sem-default' };

    let launchTicket = rf.launchTicket;
    if (!launchTicket) {
      // Fallback do proprio player quando nao ha fast.
      if (!rf.ticket) return { url: '', etapa: 'sem-ticket' };
      const r = await postJson('/playback-resolve.php',
        { ticket: rf.ticket, server: 'default' }, cookie);
      if (r.status !== 200 || !r.json) return { url: '', etapa: 'resolve-' + r.status };
      const direta = urlValida(r.json.url);
      if (direta) return { url: direta, etapa: 'ok' };
      launchTicket = typeof r.json.launchTicket === 'string' ? r.json.launchTicket : '';
      if (!launchTicket) return { url: '', etapa: 'resolve-sem-url' };
    }

    const s = await postJson('/playerkys/source.php', { ticket: launchTicket }, cookie);
    if (s.status !== 200 || !s.json) return { url: '', etapa: 'source-' + s.status };
    const url = urlValida(s.json.url);
    return url ? { url, etapa: 'ok' } : { url: '', etapa: 'source-sem-url' };
  } catch (err) {
    const nome = err && err.name === 'AbortError' ? 'timeout' : 'rede';
    return { url: '', etapa: nome };
  }
}

// Teto simples do probe (rota publica que resolve upstream a
// cada pedido): por IP hasheado e concorrencia global. Excedeu
// -> lista vazia, sem erro p/ o player.
const JANELA_MS = 60 * 1000;
const MAX_POR_IP_JANELA = 30;
const MAX_CONCORRENTES = 4;
const pedidosPorIp = new Map();
let resolvendo = 0;

function ipBucket(req) {
  const xff = String(req.get('x-forwarded-for') || '').split(',')[0].trim();
  const ip = xff || req.ip || '';
  return crypto.createHash('sha1').update(ip).digest('hex').slice(0, 12);
}

function dentroDoTeto(req) {
  const agora = Date.now();
  const bucket = ipBucket(req);
  const lista = (pedidosPorIp.get(bucket) || []).filter((t) => agora - t < JANELA_MS);
  if (lista.length >= MAX_POR_IP_JANELA) {
    pedidosPorIp.set(bucket, lista);
    return false;
  }
  lista.push(agora);
  pedidosPorIp.set(bucket, lista);
  if (pedidosPorIp.size > 1000) {
    for (const [k, v] of pedidosPorIp) {
      if (!v.length || agora - v[v.length - 1] >= JANELA_MS) pedidosPorIp.delete(k);
    }
  }
  return resolvendo < MAX_CONCORRENTES;
}

const router = express.Router();

router.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
  next();
});

router.get('/manifest.json', (req, res) => {
  const host = req.get('host') || '';
  const proto = /^(localhost|127\.)/.test(host) ? 'http' : 'https';
  return res.json({
    id: 'org.ivadz.kingcine.probe-nefrita',
    version: '0.1.0',
    name: 'King Cine — Probe Nefrita (temporário)',
    description: 'Probe temporário: só Cidade de Deus, Demon Slayer S1E1 e Round 6 S1E1 (720p Dublado). Sai depois do teste.',
    logo: proto + '://' + host + '/logo.jpg',
    resources: [{ name: 'stream', types: ['movie', 'series'], idPrefixes: ['tt'] }],
    types: ['movie', 'series'],
    idPrefixes: ['tt'],
    catalogs: [],
    behaviorHints: { configurable: false, configurationRequired: false },
  });
});

router.get('/', (req, res) => res.json({
  probe: 'nefrita',
  manifest: '/_probe-nefrita/manifest.json',
  titulos: Object.keys(TITULOS),
}));

router.get('/stream/:type/:id.json', async (req, res) => {
  const inicio = Date.now();
  const titulo = tituloFixo(req.params.type, req.params.id);
  if (!titulo) return res.json({ streams: [], cacheMaxAge: 0 });
  if (!dentroDoTeto(req)) {
    console.log('[probe-nefrita] ' + titulo.slug + ' etapa=teto streams=0');
    return res.json({ streams: [], cacheMaxAge: 0 });
  }
  resolvendo += 1;
  try {
    const { url, etapa } = await resolver(titulo);
    if (!url) {
      console.log('[probe-nefrita] ' + titulo.slug + ' etapa=' + etapa +
        ' ms=' + (Date.now() - inicio) + ' streams=0');
      return res.json({ streams: [], cacheMaxAge: 0 });
    }
    // Qualidade medida no arquivo (Range pequeno), nao o "HD"
    // declarado. Falha de medicao = cartao sem qualidade, a
    // stream continua (cross-IP provado na sonda).
    let quality = '';
    try {
      const medida = await probeMp4(url, {
        cacheKey: 'probe-nefrita|' + titulo.slug,
        timeoutMs: 4000,
        headers: { 'User-Agent': BROWSER_UA },
      });
      if (medida && medida.ok) quality = medida.quality || '';
    } catch { /* medicao e opcional */ }
    const stream = toStremioStream(
      { title: 'Dublado', quality, url, headers: { 'User-Agent': BROWSER_UA } },
      'RedeFlix', titulo.imdbId, titulo.display);
    console.log('[probe-nefrita] ' + titulo.slug + ' etapa=ok' +
      ' ms=' + (Date.now() - inicio) +
      ' qualidade=' + (quality || 'sem-rotulo') +
      ' streams=' + (stream ? 1 : 0));
    return res.json({ streams: stream ? [stream] : [], cacheMaxAge: 0 });
  } catch {
    console.log('[probe-nefrita] ' + titulo.slug + ' etapa=erro' +
      ' ms=' + (Date.now() - inicio) + ' streams=0');
    return res.json({ streams: [], cacheMaxAge: 0 });
  } finally {
    resolvendo -= 1;
  }
});

router.use((req, res) => res.status(404).json({ error: 'not found' }));

module.exports = router;
module.exports._test = { TITULOS, tituloFixo, parseRfData };
