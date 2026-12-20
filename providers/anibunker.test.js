'use strict';
// Regressão AniBunker: parse de cards + casamento temporada/
// remake/arco (sem rede). Rodar: node providers/anibunker.test.js
const assert = require('node:assert');
const { _test } = require('./anibunker');
const { parseCards, pickCandidates, seasonMarker, slugSeason } = _test;

function card(slug, title, format) {
  return '<a href="/anime/' + slug + '">\n<div class="perfil--content" title="' +
    title + '">\n<div class="content-format">' + (format || 'Anime') + '</div></div></a>';
}
const slugs = (r) => r.marked.map((e) => e.slug);
const arcSlugs = (r) => r.arcs.map((e) => e.slug);

// Parse: slug/título/formato, dedupe.
const html = card('naruto', 'Naruto') + card('naruto', 'Naruto') +
  card('boruto-naruto-next-generations', 'Boruto: Naruto Next Generations');
assert.deepStrictEqual(parseCards(html).map((c) => c.slug),
  ['naruto', 'boruto-naruto-next-generations']);

// T1 exato; derivado com palavra extra nunca casa.
let cards = parseCards(html);
let info = { originalTitle: 'Naruto', title: 'Naruto', year: 2002 };
assert.deepStrictEqual(slugs(pickCandidates(cards, 1, info)), ['naruto']);

// Remake: ano no título vence homônimo sem ano (escolha única).
cards = parseCards(card('hunter-x-hunter', 'Hunter x Hunter') +
  card('hunter-x-hunter-2011', 'Hunter x Hunter (2011)'));
info = { originalTitle: 'Hunter x Hunter', title: 'Hunter x Hunter', year: 2011 };
assert.deepStrictEqual(slugs(pickCandidates(cards, 1, info)),
  ['hunter-x-hunter-2011']);
info = { originalTitle: 'Hunter x Hunter', title: 'Hunter x Hunter', year: 1999 };
assert.deepStrictEqual(slugs(pickCandidates(cards, 1, info)), ['hunter-x-hunter']);

// Temporada >1 por marcador de título e de slug.
cards = parseCards(
  card('boku-no-hero-academia', 'Boku no Hero Academia') +
  card('my-hero-academia-season-2', 'Boku no Hero Academia 2nd Season') +
  card('my-hero-academia-8', 'Boku no Hero Academia: Final Season'));
info = { originalTitle: 'Boku no Hero Academia', title: 'My Hero Academia', year: 2016 };
assert.deepStrictEqual(slugs(pickCandidates(cards, 2, info)),
  ['my-hero-academia-season-2']);
assert.deepStrictEqual(slugs(pickCandidates(cards, 8, info)),
  ['my-hero-academia-8']); // marcador só no slug -8
assert.deepStrictEqual(slugs(pickCandidates(cards, 1, info)),
  ['boku-no-hero-academia']);

// Kimetsu: arco sem marcador vai p/ ordenação por ano;
// marcador -3- no slug casa a T3 direto; filme fora.
cards = parseCards(
  card('kimetsu-no-yaiba', 'Kimetsu no Yaiba') +
  card('kimetsu-no-yaiba-akaza-sairai',
    'Kimetsu no Yaiba Movie 1: Mugenjou-hen - Akaza Sairai', 'Filme') +
  card('kimetsu-no-yaiba-hashira-geiko-hen', 'Kimetsu no Yaiba: Hashira Geiko-hen') +
  card('kimetsu-no-yaiba-3-katanakaji-no-sato-hen',
    'Kimetsu no Yaiba: Katanakaji no Sato-hen') +
  card('kimetsu-no-yaiba-mugen-ressha-hen', 'Kimetsu no Yaiba: Mugen Ressha-hen') +
  card('kimetsu-no-yaiba-yuukaku-hen', 'Kimetsu no Yaiba: Yuukaku-hen'));
info = { originalTitle: 'Kimetsu no Yaiba', title: 'Demon Slayer', year: 2019 };
let r = pickCandidates(cards, 2, info);
assert.deepStrictEqual(slugs(r), []);
assert.deepStrictEqual(arcSlugs(r).sort(), [
  'kimetsu-no-yaiba-3-katanakaji-no-sato-hen',
  'kimetsu-no-yaiba-hashira-geiko-hen',
  'kimetsu-no-yaiba-mugen-ressha-hen',
  'kimetsu-no-yaiba-yuukaku-hen',
].sort());
assert.deepStrictEqual(slugs(pickCandidates(cards, 3, info)),
  ['kimetsu-no-yaiba-3-katanakaji-no-sato-hen']);
// T4: marcador T3 já consumido sai do pool de arcos.
r = pickCandidates(cards, 4, info);
assert.ok(!arcSlugs(r).includes('kimetsu-no-yaiba-3-katanakaji-no-sato-hen'));

// One Piece absoluto: T1 exato; T>1 arco único não mapeia
// (pickArc exige >= 2) e a base exata não vira arco.
cards = parseCards(card('one-piece', 'One Piece') +
  card('one-piece-gyojin-tou-hen', 'One Piece: Gyojin Tou-hen') +
  card('one-piece-heroines', 'One Piece: Heroines', 'Especial'));
info = { originalTitle: 'One Piece', title: 'One Piece', year: 1999 };
assert.deepStrictEqual(slugs(pickCandidates(cards, 1, info)), ['one-piece']);
r = pickCandidates(cards, 2, info);
assert.deepStrictEqual(slugs(r), []);
assert.deepStrictEqual(arcSlugs(r), ['one-piece-gyojin-tou-hen']);

// OVA/formato != Anime fora mesmo com prefixo do título.
cards = parseCards(card('shingeki-no-kyojin', 'Shingeki no Kyojin') +
  card('shingeki-no-kyojin-ilse-no-techou', 'Shingeki no Kyojin OVA') +
  card('shingeki-no-kyojin-season-2', 'Shingeki no Kyojin Season 2'));
info = { originalTitle: 'Shingeki no Kyojin', title: 'Attack on Titan', year: 2013 };
assert.deepStrictEqual(slugs(pickCandidates(cards, 2, info)),
  ['shingeki-no-kyojin-season-2']);

// Marcadores isolados.
assert.strictEqual(seasonMarker('Jujutsu Kaisen 2').season, 2);
assert.strictEqual(seasonMarker('Sousou no Frieren 2').season, 2);
assert.strictEqual(seasonMarker('Naruto'), null);
assert.strictEqual(slugSeason('sousou-no-frieren-2nd-season', []), 2);
assert.strictEqual(slugSeason('mob-psycho-100', []), null);

console.log('anibunker.test.js OK');
