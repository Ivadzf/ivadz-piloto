'use strict';
// Regressao RedeFlix/Nefrita (v0.9.131): parse do rf-data,
// rotulo honesto do cartao e idioma mdhd (sem rede). Rodar:
// node providers/redeflix.test.js
const assert = require('node:assert');
const { _test } = require('./redeflix');
const { parseRfData, labelFor, langFromMdhd } = _test;

// rf-data presente (filme com dub+leg declarados).
const html = '<script id="rf-data" type="application/json">'
  + JSON.stringify({ props: {
    sources: { default: true, legendado: true },
    fast: { default: 'x', legendado: 'y' },
    ticket: 'z', quality: 'HD',
  } })
  + '</script>';
const props = parseRfData(html);
assert.deepStrictEqual(props.sources, { default: true, legendado: true });

// Titulo ausente: sources vazio (lista) = zero limpo.
const absent = '<script id="rf-data" type="application/json">'
  + JSON.stringify({ props: { sources: [] } }) + '</script>';
assert.deepStrictEqual(parseRfData(absent).sources, []);
assert.strictEqual(parseRfData('<html>sem dados</html>'), null);
assert.strictEqual(parseRfData(''), null);

// Cartao: faixa por medida manda.
assert.strictEqual(labelFor('default', { audio: ['por'], text: [] }, false), 'Dublado');
assert.strictEqual(labelFor('default', { audio: ['por', 'eng'], text: [] }, false), 'Dual Áudio');
assert.strictEqual(labelFor('legendado', { audio: ['por'], text: [] }, false), 'Dublado');
// Audio nao-PT medido: Legendado so com legenda PT provada.
assert.strictEqual(labelFor('legendado', { audio: ['eng'], text: ['por'] }, false), 'Legendado');
assert.strictEqual(labelFor('legendado', { audio: ['eng'], text: [] }, true), 'Legendado');
assert.strictEqual(labelFor('legendado', { audio: ['eng'], text: ['und'] }, false), 'Original');
assert.strictEqual(labelFor('default', { audio: ['eng'], text: [] }, false), 'Original');
// Sem faixa legivel: default vale declaracao+sonda; legendado
// sem prova nao ganha rotulo.
assert.strictEqual(labelFor('default', { audio: [], text: [] }, false), 'Dublado');
assert.strictEqual(labelFor('legendado', { audio: [], text: [] }, false), '');
assert.strictEqual(labelFor('legendado', { audio: [], text: [] }, true), 'Legendado');

// mdhd v0: language packed (por = 0x55c4? calculado: p=16,o=15,r=18
// -> (16<<10)|(15<<5)|18). v1 desloca 12 bytes.
function mdhd(ver, langValue) {
  const buf = Buffer.alloc(36);
  buf[0] = ver;
  buf.writeUInt16BE(langValue, ver === 1 ? 32 : 20);
  return buf;
}
const por = (16 << 10) | (15 << 5) | 18;
const eng = (5 << 10) | (14 << 5) | 7;
assert.strictEqual(langFromMdhd(mdhd(0, por)), 'por');
assert.strictEqual(langFromMdhd(mdhd(1, eng)), 'eng');
assert.strictEqual(langFromMdhd(mdhd(0, 0)), 'und');

console.log('redeflix.test.js OK');
