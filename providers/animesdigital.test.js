'use strict';
// Regressao AnimesDigital: parse busca/episodios + casamento
// temporada/dublado/arco (sem rede). Rodar:
// node providers/animesdigital.test.js
const assert = require('node:assert');
const { _test } = require('./animesdigital');
const { parseSearch, parseEpisodes, pickCandidates, titleVariants } = _test;

function card(slug, title) {
  return '<a href="https://animesdigital.org/anime/a/' + slug + '">' + title + '</a>';
}

const html =
  card('kimetsu-no-yaiba-hashira-geiko-hen', 'Kimetsu no Yaiba: Hashira Geiko-hen') +
  card('kimetsu-no-yaiba-yuukaku-hen-dublado', 'Kimetsu no Yaiba: Yuukaku-hen Dublado') +
  card('kimetsu-no-yaiba-198', 'Kimetsu no Yaiba') +
  card('kimetsu-no-yaiba-2', 'Kimetsu no Yaiba Dublado') +
  card('kimetsu-no-yaiba-movie-mugen-jou-hen-filme', 'Kimetsu no Yaiba Movie: Mugen Jou-hen – Filme');
const cards = parseSearch(html);
assert.strictEqual(cards.length, 5);

const variants = titleVariants(
  { title: 'Demon Slayer: Kimetsu no Yaiba', originalTitle: '鬼滅の刃' },
  ['Kimetsu no Yaiba']);
assert.ok(variants.includes('kimetsu no yaiba'));
const arcVariants = titleVariants(
  { title: 'Demon Slayer: Kimetsu no Yaiba' },
  ['Kimetsu no Yaiba', 'Kimetsu no Yaiba: Yuukaku-hen']);
assert.ok(!arcVariants.includes('kimetsu no yaiba yuukaku hen'));
const frierenVariants = titleVariants(
  { title: 'Frieren e a Jornada para o Além' },
  ['Sousou no Frieren', "Frieren: Beyond Journey's End"]);
assert.ok(frierenVariants.includes('sousou no frieren'));
assert.ok(!frierenVariants.includes('beyond journey s end'));

// S1: exata legendada + dublada, filme fora.
let p = pickCandidates(cards, variants, 1);
assert.deepStrictEqual(p.chosen.map((c) => c.audio + ':' + c.slug),
  ['Legendado:kimetsu-no-yaiba-198', 'Dublado:kimetsu-no-yaiba-2']);

// S3 sem marcador: arcos prefixo p/ ordenacao por ano.
p = pickCandidates(cards, variants, 3);
assert.strictEqual(p.chosen.length, 0);
assert.deepStrictEqual(p.arcs.map((c) => c.slug),
  ['kimetsu-no-yaiba-hashira-geiko-hen', 'kimetsu-no-yaiba-yuukaku-hen-dublado']);

// Marcador explicito vence arco (Jujutsu Kaisen 2).
const jjk = parseSearch(
  card('jujutsuk2t002rt', 'Jujutsu Kaisen 2') +
  card('jujutsuk2dub0109', 'Jujutsu Kaisen 2 Dublado') +
  card('jujutsu-k001r', 'Jujutsu Kaisen'));
p = pickCandidates(jjk, ['jujutsu kaisen'], 2);
assert.deepStrictEqual(p.chosen.map((c) => c.audio), ['Legendado', 'Dublado']);
p = pickCandidates(jjk, ['jujutsu kaisen'], 1);
assert.deepStrictEqual(p.chosen.map((c) => c.slug), ['jujutsu-k001r']);

// Episodios: numero explicito, sem numero fora.
const eps = parseEpisodes(
  '<a href="https://animesdigital.org/video/a/aaa">Sousou no Frieren Episódio 02</a>' +
  '<a href="https://animesdigital.org/video/a/bbb">Sousou no Frieren Episódio 01</a>' +
  '<a href="https://animesdigital.org/video/a/ccc">Sousou no Frieren Episódio</a>');
assert.strictEqual(eps.get(1), 'https://animesdigital.org/video/a/bbb');
assert.strictEqual(eps.size, 2);

console.log('animesdigital.test.js ok');
