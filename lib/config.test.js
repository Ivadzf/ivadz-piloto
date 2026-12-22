const assert = require('node:assert');
const c = require('./config');
const slugs = ['esportes', 'noticias'];

// padrao / invalido
assert.strictEqual(c.parseConfig('', slugs).key, '');
assert.strictEqual(c.parseConfig('lixo', slugs).key, '');
assert.strictEqual(c.parseConfig('qualities=9999p', slugs).key, '');
assert.strictEqual(c.parseConfig('qualities=4k|qualities=720p', slugs).key, '');
assert.strictEqual(c.parseConfig('x'.repeat(600), slugs).key, '');
assert.strictEqual(c.parseConfig('catalogs=naoexiste', slugs).key, '');
// todas selecionadas = padrao
assert.strictEqual(
  c.parseConfig('qualities=4k,1080p,720p,480p,sem|audio=dublado,dual,legendado,original|fallback=1', slugs).key, '');
// valida normaliza chave
const cfg = c.parseConfig(
  encodeURIComponent('qualities=1080p,4k|audio=dublado|fallback=0|catalogs=esportes'), slugs);
assert.strictEqual(cfg.key, 'q=1080p,4k|a=dublado|fb=0|tv=esportes');
assert.deepStrictEqual(cfg.tv, ['esportes']);
assert.strictEqual(c.parseConfig('tv=0', slugs).tv.length, 0);

const streams = [
  { name: '👑 King Cine 4K', title: '🎞️ Filme · 🇧🇷 Dublado' },
  { name: '👑 King Cine 1080p', title: '🎞️ Filme · 🇺🇸 Legendado' },
  { name: '👑 King Cine 720p', title: '🎞️ Filme · 🇧🇷🇺🇸 Dual Áudio' },
  { name: '👑 King Cine', title: '🎞️ Filme · 🇺🇸 Original' },
  { name: '👑 King Cine 480p', title: '🎞️ Filme · 🇮🇳 Hindi Dub' },
];
assert.strictEqual(c.filterStreamsByConfig(streams, c.DEFAULT_CONFIG), streams);
let f = c.filterStreamsByConfig(streams,
  c.parseConfig('qualities=4k,1080p', slugs));
assert.strictEqual(f.length, 2);
f = c.filterStreamsByConfig(streams, c.parseConfig('audio=dual', slugs));
assert.strictEqual(f.length, 1);
f = c.filterStreamsByConfig(streams, c.parseConfig('audio=original', slugs));
assert.strictEqual(f.length, 2); // Original + Hindi Dub
// fallback zera -> alternativas; sem fallback -> vazio
f = c.filterStreamsByConfig(streams,
  c.parseConfig('qualities=sem|audio=dublado', slugs));
assert.strictEqual(f.length, streams.length);
f = c.filterStreamsByConfig(streams,
  c.parseConfig('qualities=sem|audio=dublado|fallback=0', slugs));
assert.strictEqual(f.length, 0);

const catalogs = [
  { type: 'tv', id: 'kingcine-tv' },
  { type: 'tv', id: 'kingcine-tv-esportes' },
  { type: 'tv', id: 'kingcine-tv-noticias' },
];
assert.strictEqual(c.filterCatalogs(catalogs, c.DEFAULT_CONFIG).length, 3);
assert.strictEqual(c.filterCatalogs(catalogs, c.parseConfig('tv=0', slugs)).length, 0);
assert.deepStrictEqual(
  c.filterCatalogs(catalogs, c.parseConfig('catalogs=esportes', slugs))
    .map((x) => x.id),
  ['kingcine-tv', 'kingcine-tv-esportes']);
console.log('config.test ok');
