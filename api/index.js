// api/index.js — entrypoint p/ deploy na Vercel (serverless).
// NÃO deployado no piloto: só existe para o deploy futuro documentado no README.
// A Vercel trata todo arquivo em api/ como função serverless; o vercel.json
// reescreve todas as rotas p/ cá. O index.js não sobe servidor ao ser
// importado (o serveHTTP só roda com `node index.js`).
const { getRouter } = require('stremio-addon-sdk');
const { buildAddon } = require('../index');

module.exports = getRouter(buildAddon().getInterface());
