'use strict';
// Regressão numeral extenso/romano <-> dígito. Rodar: node lib/numerals.test.js
const assert = require('node:assert');
const { normalizeNumerals, titleVariants } = require('./numerals');

const norm = (s) => normalizeNumerals(s.normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim());

// O caso: TMDB extenso casa catálogo dígito (e vice-versa).
assert.strictEqual(norm('Duna: Parte Dois'), norm('Duna Parte 2'));
assert.strictEqual(norm('Duna: Parte Um'), norm('Duna Parte 1'));
assert.strictEqual(norm('Dune: Part Two'), norm('Dune Part 2'));
assert.strictEqual(norm('Rocky II'), norm('Rocky 2'));
assert.strictEqual(norm('Capítulo I'), norm('Capitulo 1'));
assert.strictEqual(norm('As Duas Torres'), norm('As 2 Torres'));

// Artigo não vira número.
assert.strictEqual(norm('Homem-Aranha: Um Novo Dia'), 'homem aranha um novo dia');
assert.notStrictEqual(norm('Um Novo Dia'), norm('1 Novo Dia'));

// Letra solta no meio não vira romano.
assert.strictEqual(norm('X-Men'), 'x men');
assert.strictEqual(norm('V de Vingança'), 'v de vinganca');

// Derivativo/franquia: frase completa continua exigida.
assert.notStrictEqual(norm('Duna: Parte Dois'), norm('Duna Parte 2: O Retorno'));
assert.notStrictEqual(norm('Duna: Parte Dois'), norm('Duna'));
assert.notStrictEqual(norm('Dexter'), norm('Dexter: New Blood'));
assert.notStrictEqual(norm('Rocky II'), norm('Rocky III'));

// Variantes de busca nos dois sentidos, sem variante espúria.
assert.deepStrictEqual(titleVariants('Duna: Parte Dois'), ['Duna: Parte Dois', 'Duna: Parte 2']);
assert.deepStrictEqual(titleVariants('Duna Parte 2'), ['Duna Parte 2', 'Duna Parte Dois']);
assert.deepStrictEqual(titleVariants('Homem-Aranha: Um Novo Dia'), ['Homem-Aranha: Um Novo Dia']);
assert.deepStrictEqual(titleVariants('Cidade de Deus'), ['Cidade de Deus']);
assert.deepStrictEqual(titleVariants(''), []);

console.log('numerals.test.js OK');
