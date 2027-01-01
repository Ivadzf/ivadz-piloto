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

// Anti-bot: /go tem bucket proprio generoso (sondagem).
const bot = createAntiBot({ noTimer: true });
assert.strictEqual(bot._test.classifyRoute('/go/v1.x.y.mp4').route, 'go');
assert.strictEqual(bot._test.ROUTE_LIMITS.go.capacity, 300);
assert.strictEqual(bot._test.ROUTE_LIMITS.go.refillPerMin, 300);

console.log('goredirect.test ok');
