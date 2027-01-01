// Testes do redirecionador assinado (v0.9.136, lote 0+1):
// token roundtrip/expiracao/adulteracao/rotacao, allowlist da
// emissao, deteccao navegador x player e handler /go.
// Segredo de teste gerado na hora — nenhum valor real aqui.
const assert = require('node:assert');
const crypto = require('node:crypto');
const {
  createGoRedirect, isBrowserRequest, parseBaseUrl,
} = require('./goredirect');
const { BROWSER_UA } = require('./streams');
const { createAntiBot } = require('./antibot');

const secret = crypto.randomBytes(48).toString('base64url');
const otherSecret = crypto.randomBytes(48).toString('base64url');
let now = 1700000000000;
const envOn = {
  GO_REDIRECT: 'allowlist',
  GO_TOKEN_SECRET: secret,
  PUBLIC_BASE_URL: 'https://addon.exemplo/',
};
const go = createGoRedirect({ env: envOn, now: () => now, noTimer: true });
assert.strictEqual(go.status.emissionOn, true);
assert.strictEqual(go.status.reason, 'allowlist');

// Roundtrip: URL volta igual, token nao carrega host em claro.
const mediaUrl = 'https://midia.exemplo/filme/video.mp4?x=1';
const token = go._test.encodeToken(mediaUrl, 'Ágata', 'mp4');
assert.ok(token.startsWith('v1.'));
assert.ok(!token.includes('midia.exemplo'));
assert.ok(!token.includes('video.mp4'));
const decoded = go._test.decodeToken(token);
assert.strictEqual(decoded.ok, true);
assert.strictEqual(decoded.url, mediaUrl);
assert.strictEqual(decoded.codinome, 'Ágata');
assert.strictEqual(decoded.tipo, 'mp4');

// Adulteracao e segredo errado: invalido, sem vazar URL.
const tampered = token.slice(0, -2) +
  (token.endsWith('A') ? 'B' : 'A') + token.slice(-1);
assert.strictEqual(go._test.decodeToken(tampered).ok, false);
assert.strictEqual(go._test.decodeToken('lixo').ok, false);
assert.strictEqual(go._test.decodeToken('').ok, false);
const goOther = createGoRedirect({
  env: { ...envOn, GO_TOKEN_SECRET: otherSecret },
  now: () => now, noTimer: true,
});
assert.strictEqual(goOther._test.decodeToken(token).ok, false);

// Rotacao: chave anterior aceita token velho (kid), emissao
// nova usa a chave atual.
const goRotated = createGoRedirect({
  env: {
    ...envOn,
    GO_TOKEN_SECRET: otherSecret,
    GO_TOKEN_SECRET_PREV: secret,
  },
  now: () => now, noTimer: true,
});
assert.strictEqual(goRotated._test.decodeToken(token).ok, true);
const newToken = goRotated._test.encodeToken(mediaUrl, 'Ágata', 'mp4');
assert.notStrictEqual(newToken.split('.')[1], token.split('.')[1]);

// Expiracao: TTL 6 h; depois, expirado (distinto so interno).
now += go._test.TOKEN_TTL_MS + 1000;
const expired = go._test.decodeToken(token);
assert.strictEqual(expired.ok, false);
assert.strictEqual(expired.expired, true);
now -= go._test.TOKEN_TTL_MS + 1000;

// Emissao: allowlist MP4 sem headers proprios tokeniza com
// sufixo .mp4 e nao muta o cartao do cache.
const card = {
  name: '👑 King Cine',
  title: '🎞️ Filme · 🇧🇷 Dublado\n⚡ Servidor: Ágata',
  url: mediaUrl,
  headers: { 'User-Agent': BROWSER_UA },
  behaviorHints: {
    bingeGroup: 'ivadz-oneplayer|tt0000000',
    proxyHeaders: { request: { 'User-Agent': BROWSER_UA } },
  },
};
const wrapped = go.maybeWrap(card, 'OnePlayer');
assert.ok(wrapped.url.startsWith('https://addon.exemplo/go/v1.'));
assert.ok(wrapped.url.endsWith('.mp4'));
assert.ok(!wrapped.url.includes('midia.exemplo'));
assert.strictEqual(card.url, mediaUrl); // cache intacto
assert.strictEqual(wrapped.title, card.title); // cartao intacto
assert.strictEqual(wrapped.headers, card.headers);
// LikePlay: URL sem extensao ganha sufixo .mp4 p/ o player.
const like = go.maybeWrap(
  { ...card, url: 'https://midia.exemplo/r/abc/def' }, 'LikePlay');
assert.ok(like.url.endsWith('.mp4'));
// Fora da allowlist / Referer / legenda / HLS: URL direta.
assert.strictEqual(go.maybeWrap(card, 'PrimeFlix'), card);
assert.strictEqual(go.maybeWrap(
  { ...card, headers: { 'User-Agent': BROWSER_UA, Referer: 'https://x/' } },
  'OnePlayer').url, mediaUrl);
assert.strictEqual(go.maybeWrap(
  { ...card, subtitles: [{ id: 'a', url: 'https://x/a.vtt', lang: 'pob' }] },
  'AniBunker').url, mediaUrl);
assert.strictEqual(go.maybeWrap(
  { ...card, url: 'https://midia.exemplo/master.m3u8' },
  'SuperAnimes').url, 'https://midia.exemplo/master.m3u8');

// Fail-closed: flag off, sem segredo ou sem base = URL direta.
for (const env of [
  { ...envOn, GO_REDIRECT: 'off' },
  { ...envOn, GO_TOKEN_SECRET: '' },
  { ...envOn, GO_TOKEN_SECRET: 'curto' },
  { ...envOn, PUBLIC_BASE_URL: '' },
  { ...envOn, PUBLIC_BASE_URL: 'http://addon.exemplo' },
]) {
  const g = createGoRedirect({ env, now: () => now, noTimer: true });
  assert.strictEqual(g.status.emissionOn, false);
  assert.strictEqual(g.maybeWrap(card, 'OnePlayer'), card);
}
// Rota segue decodificando com emissao off (rollback).
const goOff = createGoRedirect({
  env: { ...envOn, GO_REDIRECT: 'off' }, now: () => now, noTimer: true,
});
assert.strictEqual(goOff._test.decodeToken(token).ok, true);

// Base publica: so https fixa valida (http so localhost).
assert.strictEqual(parseBaseUrl('https://a.exemplo/').base,
  'https://a.exemplo');
assert.strictEqual(parseBaseUrl('http://a.exemplo'), null);
assert.strictEqual(parseBaseUrl('https://a.exemplo/?x=1'), null);
assert.strictEqual(parseBaseUrl('lixo'), null);
assert.ok(parseBaseUrl('http://localhost:7000'));

// Deteccao navegador x player (na duvida, 302).
const chrome = 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/154.0.0.0 Mobile Safari/537.36';
const req = (headers, method) => ({ headers, method: method || 'GET' });
assert.strictEqual(isBrowserRequest(req({
  accept: 'text/html,application/xhtml+xml', 'user-agent': chrome,
})), true);
assert.strictEqual(isBrowserRequest(req({
  accept: 'text/html', 'user-agent': chrome, range: 'bytes=0-',
})), false); // sondagem/seek: sempre 302
assert.strictEqual(isBrowserRequest(req({
  accept: '*/*', 'user-agent': chrome,
})), false);
assert.strictEqual(isBrowserRequest(req({
  accept: 'text/html',
  'user-agent': 'Mozilla/5.0 (Linux; Android 15; wv) AppleWebKit/537.36 Chrome/154.0.0.0 Mobile Safari/537.36',
})), false); // WebView de app
assert.strictEqual(isBrowserRequest(req({
  accept: 'text/html', 'user-agent': chrome,
  'sec-fetch-mode': 'no-cors',
})), false);
assert.strictEqual(isBrowserRequest(req({
  accept: 'text/html',
  'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
})), true);
assert.strictEqual(isBrowserRequest(req({
  accept: '*/*', 'user-agent': 'ExoPlayerLib/2.19.1',
})), false);
assert.strictEqual(isBrowserRequest(req({
  accept: 'text/html', 'user-agent': chrome,
}, 'HEAD')), false);

// Handler /go: player 302, navegador pagina, invalido 410
// p/ player e pagina p/ navegador (indistinguivel).
function mockRes() {
  return {
    headers: {}, statusCode: 0, body: '',
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    status(c) { this.statusCode = c; return this; },
    end(b) { this.body = b || ''; return this; },
  };
}
const handler = go.createHandler(() => '<html>Transmissão Protegida</html>');
let res = mockRes();
handler({ method: 'GET', path: '/go/' + token + '.mp4', headers: {
  accept: '*/*', 'user-agent': 'ExoPlayerLib/2.19.1',
} }, res);
assert.strictEqual(res.statusCode, 302);
assert.strictEqual(res.headers.location, mediaUrl);
assert.strictEqual(res.headers['cache-control'], 'no-store');

res = mockRes();
handler({ method: 'GET', path: '/go/' + token + '.mp4', headers: {
  accept: 'text/html', 'user-agent': chrome,
} }, res);
assert.strictEqual(res.statusCode, 200);
assert.ok(res.body.includes('Transmissão Protegida'));
assert.strictEqual(res.headers.location, undefined);

res = mockRes();
handler({ method: 'GET', path: '/go/invalido.mp4', headers: {
  accept: '*/*', 'user-agent': 'okhttp/4.12.0',
} }, res);
assert.strictEqual(res.statusCode, 410);
assert.ok(!res.body.includes('midia'));

res = mockRes();
handler({ method: 'GET', path: '/go/invalido.mp4', headers: {
  accept: 'text/html', 'user-agent': chrome,
} }, res);
assert.strictEqual(res.statusCode, 200);
assert.ok(res.body.includes('Transmissão Protegida'));

// ---- Lote 2 (v0.9.138): HLS sem Referer + so-UA generico ----
const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) ' +
  'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const APP_UA = 'com.exemplo.app/70 (Linux; U; Android 15; pt_BR; ' +
  'Build/X; Cronet/159.0.8154.33)';
const hlsCard = (url, ua) => ({
  name: '👑 King Cine',
  title: '🎞️ Filme · 🇧🇷 Dublado\n⚡ Servidor: X',
  url,
  headers: { 'User-Agent': ua || BROWSER_UA },
  behaviorHints: {
    bingeGroup: 'ivadz-x|tt0000000',
    proxyHeaders: { request: { 'User-Agent': ua || BROWSER_UA } },
  },
});
const tokenOf = (wrapped) =>
  wrapped.url.split('/go/')[1].replace(/\.(mp4|m3u8)$/, '');

// HLS tokeniza com sufixo .m3u8, sem UA generico no cartao
// (headers/proxyHeaders fora da copia, cache intacto).
for (const [provider, url, ua] of [
  ['Lemovie', 'https://midia.exemplo/filme/master?x=1', BROWSER_UA],
  ['PowerSinema', 'https://midia.exemplo/vs/tt1/#video.m3u8', DESKTOP_UA],
  ['ZappTV', 'https://midia.exemplo/vod/ja_stream_0.m3u8', DESKTOP_UA],
]) {
  const c = hlsCard(url, ua);
  const w = go.maybeWrap(c, provider);
  assert.ok(w.url.startsWith('https://addon.exemplo/go/v1.'), provider);
  assert.ok(w.url.endsWith('.m3u8'), provider);
  assert.ok(!w.url.includes('midia.exemplo'), provider);
  assert.strictEqual(w.headers, undefined, provider);
  assert.strictEqual(w.behaviorHints.proxyHeaders, undefined, provider);
  assert.strictEqual(w.behaviorHints.bingeGroup, 'ivadz-x|tt0000000');
  assert.strictEqual(c.url, url, provider); // cache intacto
  assert.ok(c.headers['User-Agent'], provider);
  assert.ok(c.behaviorHints.proxyHeaders, provider);
  const d = go._test.decodeToken(tokenOf(w));
  assert.strictEqual(d.ok, true, provider);
  assert.strictEqual(d.url, url, provider);
  assert.strictEqual(d.tipo, 'hls', provider);
}
// v0.9.139: AnimeFire fora da allowlist — cartao direto
// intacto (mesmo objeto, UA generico fica), mesmo com URL
// HLS e headers so-UA generico.
const animefireCard = hlsCard('https://midia.exemplo/ep/master.jpg');
assert.strictEqual(go.maybeWrap(animefireCard, 'AnimeFire'), animefireCard);
assert.ok(animefireCard.headers['User-Agent']);
assert.ok(animefireCard.behaviorHints.proxyHeaders);
// MP4 so-UA do lote 2 (CNVS desktop, RedeFlix generico).
for (const [provider, ua] of [['CNVS', DESKTOP_UA], ['RedeFlix', BROWSER_UA]]) {
  const c = hlsCard('https://midia.exemplo/filme/video.mp4?tok=1', ua);
  const w = go.maybeWrap(c, provider);
  assert.ok(w.url.endsWith('.mp4'), provider);
  assert.strictEqual(w.headers, undefined, provider);
  assert.strictEqual(go._test.decodeToken(tokenOf(w)).tipo, 'mp4');
}
// Lote 1 mantem o cartao como testado (UA generico fica).
assert.strictEqual(wrapped.headers, card.headers);
assert.ok(wrapped.behaviorHints.proxyHeaders);

// Defesa lote 2: Referer proprio, UA de app, legenda
// embutida e tipo contraditorio ficam em URL direta.
assert.strictEqual(go.maybeWrap(
  { ...hlsCard('https://midia.exemplo/m.m3u8'),
    headers: { 'User-Agent': BROWSER_UA, Referer: 'https://x/' } },
  'Lemovie').url, 'https://midia.exemplo/m.m3u8');
assert.strictEqual(go.maybeWrap(
  hlsCard('https://midia.exemplo/m.m3u8', APP_UA), 'ZappTV').url,
  'https://midia.exemplo/m.m3u8'); // UA de app nao e generico
assert.strictEqual(go.maybeWrap(
  hlsCard('https://midia.exemplo/720/hls/index.m3u8', APP_UA),
  'GoodVideos').url,
  'https://midia.exemplo/720/hls/index.m3u8'); // fora da allowlist
for (const provider of ['Lemovie', 'CNVS', 'RedeFlix', 'ZappTV']) {
  const c = {
    ...hlsCard(provider === 'CNVS' || provider === 'RedeFlix'
      ? 'https://midia.exemplo/v.mp4' : 'https://midia.exemplo/m.m3u8'),
    subtitles: [{ id: 'a', url: 'https://x/a.vtt', lang: 'pob' }],
  };
  assert.strictEqual(go.maybeWrap(c, provider), c, provider);
}
assert.strictEqual(go.maybeWrap(
  hlsCard('https://midia.exemplo/v.mp4'), 'Lemovie').url,
  'https://midia.exemplo/v.mp4'); // HLS esperado, MP4 nao entra
assert.strictEqual(go.maybeWrap(
  hlsCard('https://midia.exemplo/m.mpd'), 'PowerSinema').url,
  'https://midia.exemplo/m.mpd'); // DASH fora
assert.strictEqual(go.maybeWrap(
  hlsCard('https://midia.exemplo/m.m3u8'), 'CNVS').url,
  'https://midia.exemplo/m.m3u8'); // MP4 esperado, HLS nao entra

// TTL RedeFlix: token vale 2 h (fonte de serie expira ~3 h),
// nao as 6 h padrao; os demais seguem 6 h.
const nefrita = go.maybeWrap(
  hlsCard('https://midia.exemplo/serie/v.mp4'), 'RedeFlix');
const nefritaToken = tokenOf(nefrita);
now += 2 * 60 * 60 * 1000 - 1000;
assert.strictEqual(go._test.decodeToken(nefritaToken).ok, true);
now += 2000;
const nefritaExpired = go._test.decodeToken(nefritaToken);
assert.strictEqual(nefritaExpired.ok, false);
assert.strictEqual(nefritaExpired.expired, true);
assert.strictEqual(go._test.decodeToken(token).ok, true); // 6 h segue
now -= 2 * 60 * 60 * 1000 + 1000;

// Handler HLS: 302 p/ master, pagina p/ navegador e contador
// agregado por codinome+tipo (sem token/URL/host).
const cornalina = go.maybeWrap(
  hlsCard('https://midia.exemplo/ep/master.m3u8'), 'PowerSinema');
go._test.counters.clear();
res = mockRes();
handler({ method: 'GET', path: new URL(cornalina.url).pathname, headers: {
  accept: '*/*', 'user-agent': 'ExoPlayerLib/2.19.1',
} }, res);
assert.strictEqual(res.statusCode, 302);
assert.strictEqual(res.headers.location,
  'https://midia.exemplo/ep/master.m3u8');
res = mockRes();
handler({ method: 'GET', path: new URL(cornalina.url).pathname, headers: {
  accept: 'text/html', 'user-agent': chrome,
} }, res);
assert.strictEqual(res.statusCode, 200);
assert.strictEqual(res.headers.location, undefined);
res = mockRes();
handler({ method: 'GET', path: '/go/invalido.m3u8', headers: {
  accept: '*/*', 'user-agent': 'okhttp/4.12.0',
} }, res);
assert.strictEqual(res.statusCode, 410);
assert.strictEqual(go._test.counters.get('ok:Cornalina:hls'), 1);
assert.strictEqual(go._test.counters.get('pagina:Cornalina:hls'), 1);
assert.strictEqual(go._test.counters.get('invalido'), 1);
for (const k of go._test.counters.keys()) {
  assert.ok(!k.includes('midia') && !k.includes('v1.'), k);
}

// ---- Lote 3 TESTE (v0.9.140): 1 provider Referer HLS ----
// Anikoto tokeniza mantendo Referer+UA no cartao (headers e
// proxyHeaders espelhados); o resto do grupo Referer segue
// direto. Referer de teste e raiz generica, sem host real.
const apatitaCard = (over) => ({
  name: '👑 King Cine 1080p',
  title: '🎞️ Série · 🇯🇵 Original\n⚡ Servidor: Apatita',
  url: 'https://midia.exemplo/ep/master.m3u8#video.m3u8',
  headers: { 'User-Agent': DESKTOP_UA, Referer: 'https://embed.exemplo/' },
  behaviorHints: {
    bingeGroup: 'ivadz-anikoto|tt0000000',
    proxyHeaders: { request: {
      'User-Agent': DESKTOP_UA, Referer: 'https://embed.exemplo/',
    } },
  },
  ...(over || {}),
});
const apatita = apatitaCard();
const apatitaWrapped = go.maybeWrap(apatita, 'Anikoto');
assert.ok(apatitaWrapped.url.startsWith('https://addon.exemplo/go/v1.'));
assert.ok(apatitaWrapped.url.endsWith('.m3u8'));
assert.ok(!apatitaWrapped.url.includes('midia.exemplo'));
assert.strictEqual(apatita.url,
  'https://midia.exemplo/ep/master.m3u8#video.m3u8'); // cache intacto
// Headers ficam: e o objeto do teste (reaplicacao pos-302).
assert.strictEqual(apatitaWrapped.headers, apatita.headers);
assert.strictEqual(
  apatitaWrapped.behaviorHints.proxyHeaders.request.Referer,
  'https://embed.exemplo/');
assert.strictEqual(
  apatitaWrapped.behaviorHints.proxyHeaders.request['User-Agent'],
  DESKTOP_UA);
const apatitaDecoded = go._test.decodeToken(tokenOf(apatitaWrapped));
assert.strictEqual(apatitaDecoded.ok, true);
assert.strictEqual(apatitaDecoded.url, apatita.url);
assert.strictEqual(apatitaDecoded.codinome, 'Apatita');
assert.strictEqual(apatitaDecoded.tipo, 'hls');
// TTL padrao 6 h (sem teto proprio).
now += go._test.TOKEN_TTL_MS - 1000;
assert.strictEqual(go._test.decodeToken(tokenOf(apatitaWrapped)).ok, true);
now += 2000;
assert.strictEqual(
  go._test.decodeToken(tokenOf(apatitaWrapped)).expired, true);
now -= go._test.TOKEN_TTL_MS + 1000;
// Legenda embutida: direto (lote 4), igual lote 2.
const apatitaSub = apatitaCard({
  subtitles: [{ id: 'a', url: 'https://x/a.vtt', lang: 'pob' }],
});
assert.strictEqual(go.maybeWrap(apatitaSub, 'Anikoto'), apatitaSub);
// Defesa Referer: path/query/http, Origin/Cookie extra, UA
// de app, sem Referer, proxyHeaders sem espelho = direto.
for (const over of [
  { headers: { 'User-Agent': DESKTOP_UA,
      Referer: 'https://embed.exemplo/embed/123' } },
  { headers: { 'User-Agent': DESKTOP_UA,
      Referer: 'https://embed.exemplo/?x=1' } },
  { headers: { 'User-Agent': DESKTOP_UA,
      Referer: 'http://embed.exemplo/' } },
  { headers: { 'User-Agent': DESKTOP_UA,
      Referer: 'https://embed.exemplo/', Origin: 'https://embed.exemplo' } },
  { headers: { 'User-Agent': DESKTOP_UA,
      Referer: 'https://embed.exemplo/', Cookie: 'a=b' } },
  { headers: { 'User-Agent': APP_UA,
      Referer: 'https://embed.exemplo/' } },
  { headers: { 'User-Agent': DESKTOP_UA } },
  { behaviorHints: { bingeGroup: 'ivadz-anikoto|tt0000000' } },
  { behaviorHints: { proxyHeaders: { request: {
      'User-Agent': DESKTOP_UA } } } },
]) {
  const c = apatitaCard(over);
  assert.strictEqual(go.maybeWrap(c, 'Anikoto'), c, JSON.stringify(over));
}
// Tipo contraditorio nao entra (MP4/DASH no lugar do HLS).
for (const url of ['https://midia.exemplo/ep/v.mp4',
    'https://midia.exemplo/ep/m.mpd']) {
  const c = apatitaCard({ url });
  assert.strictEqual(go.maybeWrap(c, 'Anikoto'), c, url);
}
// Resto do grupo Referer segue direto, mesmo com o mesmo
// formato de cartao (so 1 provider entra no teste).
for (const provider of ['PrimeFlix', 'VidBolt', 'WatchPlay', 'Punkflix',
    'Netcine', 'AnimesDigital']) {
  const c = apatitaCard();
  assert.strictEqual(go.maybeWrap(c, provider), c, provider);
}
// Kill-switch so do teste: GO_REDIRECT_REFERER=off volta
// Apatita p/ direto sem desligar os lotes 1/2.
const goNoReferer = createGoRedirect({
  env: { ...envOn, GO_REDIRECT_REFERER: 'off' },
  now: () => now, noTimer: true,
});
assert.strictEqual(goNoReferer.status.emissionOn, true);
assert.strictEqual(goNoReferer.status.refererOn, false);
assert.strictEqual(
  goNoReferer.maybeWrap(apatitaCard(), 'Anikoto').url, apatita.url);
assert.ok(goNoReferer.maybeWrap(card, 'OnePlayer').url.includes('/go/'));
assert.ok(goNoReferer.maybeWrap(
  hlsCard('https://midia.exemplo/m.m3u8'), 'Lemovie').url.includes('/go/'));
// Handler + contador do teste: ok:Apatita:hls.
go._test.counters.clear();
res = mockRes();
handler({ method: 'GET', path: new URL(apatitaWrapped.url).pathname,
  headers: { accept: '*/*', 'user-agent': 'ExoPlayerLib/2.19.1' } }, res);
assert.strictEqual(res.statusCode, 302);
assert.strictEqual(res.headers.location, apatita.url);
assert.strictEqual(go._test.counters.get('ok:Apatita:hls'), 1);

// Anti-bot: /go tem bucket proprio generoso (sondagem).
const bot = createAntiBot({ noTimer: true });
assert.strictEqual(bot._test.classifyRoute('/go/v1.x.y.mp4').route, 'go');
assert.strictEqual(bot._test.ROUTE_LIMITS.go.capacity, 300);
assert.strictEqual(bot._test.ROUTE_LIMITS.go.refillPerMin, 300);

console.log('goredirect.test ok');
