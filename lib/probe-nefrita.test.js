'use strict';
// Probe temporario da Nefrita: so os 3 titulos fixos resolvem e o
// rf-data e lido sem vazar ticket p/ fora dos campos de runtime.
// Rodar: node lib/probe-nefrita.test.js
const assert = require('node:assert');
const { _test } = require('./probe-nefrita');
const { TITULOS, tituloFixo, parseRfData } = _test;

assert.deepStrictEqual(Object.keys(TITULOS).sort(), [
  'movie/tt0317248',
  'series/tt10919420:1:1',
  'series/tt9335498:1:1',
]);
assert.strictEqual(tituloFixo('movie', 'tt0317248').slug, 'cidade-de-deus');
assert.strictEqual(tituloFixo('series', 'tt9335498:1:1').slug, 'demon-slayer-s1e1');
assert.strictEqual(tituloFixo('series', 'tt10919420:1:1').slug, 'round-6-s1e1');
// Fora da lista fixa: nada resolve (nem outro episodio dos mesmos).
assert.strictEqual(tituloFixo('movie', 'tt0903747'), null);
assert.strictEqual(tituloFixo('series', 'tt9335498:1:2'), null);
assert.strictEqual(tituloFixo('series', 'tt10919420'), null);
assert.strictEqual(tituloFixo('tv', 'kc-tv:x'), null);

const html = '<script id="rf-data" type="application/json">' +
  JSON.stringify({
    page: 'embed',
    props: {
      title: 'Cidade de Deus', quality: 'HD',
      sources: { default: true, legendado: false },
      ticket: 'ticket-de-runtime',
      fast: { default: 'launch-de-runtime', legendado: '' },
    },
  }) + '</script>';
const rf = parseRfData(html);
assert.strictEqual(rf.defaultDisponivel, true);
assert.strictEqual(rf.launchTicket, 'launch-de-runtime');
assert.strictEqual(rf.ticket, 'ticket-de-runtime');

assert.strictEqual(parseRfData('<html>sem dados</html>'), null);
assert.strictEqual(parseRfData('<script id="rf-data">{quebrado</script>'), null);
const semDefault = parseRfData('<script id="rf-data">' +
  JSON.stringify({ props: { sources: { default: false }, fast: {} } }) +
  '</script>');
assert.strictEqual(semDefault.defaultDisponivel, false);
assert.strictEqual(semDefault.launchTicket, '');

console.log('probe-nefrita.test.js OK');
