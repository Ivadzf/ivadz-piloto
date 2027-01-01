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

// v0.9.116: limite/prioridade/cartao/uf + compat links antigos
assert.strictEqual(c.parseConfig('limit=7', slugs).key, '');
assert.strictEqual(c.parseConfig('uf=xx', slugs).key, '');
assert.strictEqual(c.parseConfig('card=grande', slugs).key, '');
const cfg2 = c.parseConfig('limit=2'.replace('2','3') + '|priority=legendado|card=compacto|uf=ba', slugs);
assert.strictEqual(cfg2.key, 'lim=3|pri=legendado|card=compacto|uf=ba');
let f2 = c.filterStreamsByConfig(streams, cfg2);
assert.strictEqual(f2.length, 3);
assert.ok(f2[0].title.includes('Legendado') || f2[0].title.includes('Original'));
assert.ok(!f2[0].title.includes('🎬'));
const catsUf = c.filterCatalogs(catalogs, cfg2);
assert.ok(catsUf.some((x) => x.id === 'kingcine-tv-estado'));
console.log('config.test v0.9.116 ok');

// v0.9.137: desativar catalogos (rows= exato, geral incluso)
assert.strictEqual(c.parseConfig('rows=inexistente', slugs).key, '');
assert.strictEqual(c.parseConfig('rows=', slugs).key, '');
assert.strictEqual(c.parseConfig('rows=geral|tv=0', slugs).key, '');
assert.strictEqual(c.parseConfig('catalogs=esportes|rows=geral', slugs).key, '');
assert.strictEqual(c.parseConfig('rows=geral,esportes,noticias', slugs).key, ''); // todas = padrao
const semGeral = c.parseConfig('rows=esportes', slugs);
assert.strictEqual(semGeral.key, 'rows=esportes');
assert.deepStrictEqual(
  c.filterCatalogs(catalogs, semGeral).map((x) => x.id),
  ['kingcine-tv-esportes']); // geral fora: era o que faltava
assert.deepStrictEqual(
  c.filterCatalogs(catalogs, c.parseConfig('rows=geral', slugs)).map((x) => x.id),
  ['kingcine-tv']);
const nenhum = c.parseConfig('rows=0', slugs);
assert.strictEqual(nenhum.key, 'rows=0');
assert.strictEqual(c.filterCatalogs(catalogs, nenhum).length, 0);
assert.strictEqual(c.catalogEnabled(nenhum, 'kingcine-tv'), false);
assert.strictEqual(c.catalogEnabled(semGeral, 'kingcine-tv'), false);
assert.strictEqual(c.catalogEnabled(semGeral, 'kingcine-tv-esportes'), true);
assert.strictEqual(c.catalogEnabled(semGeral, 'kingcine-tv-noticias'), false);
// legado intacto: catalogs=esportes = geral + esportes; tv=0 nenhum
assert.strictEqual(c.catalogEnabled(c.parseConfig('catalogs=esportes', slugs), 'kingcine-tv'), true);
assert.strictEqual(c.catalogEnabled(c.parseConfig('tv=0', slugs), 'kingcine-tv-esportes'), false);
assert.strictEqual(c.catalogEnabled(c.DEFAULT_CONFIG, 'kingcine-tv'), true);
// estado (uf): entra com subset, sai com nenhum catalogo
assert.ok(c.filterCatalogs(catalogs, c.parseConfig('rows=esportes|uf=ba', slugs))
  .some((x) => x.id === 'kingcine-tv-estado'));
assert.strictEqual(c.filterCatalogs(catalogs, c.parseConfig('rows=0|uf=ba', slugs)).length, 0);
assert.strictEqual(c.catalogEnabled(c.parseConfig('rows=0|uf=ba', slugs), 'kingcine-tv-estado'), false);
assert.strictEqual(c.catalogEnabled(c.parseConfig('catalogs=esportes|uf=ba', slugs), 'kingcine-tv-estado'), true);
// resources: sem catalogo sai o resource catalog, resto fica
const resources = [{ name: 'catalog' }, { name: 'meta' }, { name: 'stream' }, { name: 'subtitles' }];
assert.deepStrictEqual(c.filterResources(resources, []).map((r) => r.name),
  ['meta', 'stream', 'subtitles']);
assert.strictEqual(c.filterResources(resources, catalogs), resources);
console.log('config.test v0.9.137 ok');
