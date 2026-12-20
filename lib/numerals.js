'use strict';
// Numerais extenso/romano <-> dígito p/ matching de título (2026-12-20).
// Caso: TMDB "Duna: Parte Dois" vs catálogo "Duna Parte 2" — busca do
// site não achava e a similaridade caía abaixo do corte.
// Regras seguras:
// - PT/EN extenso de 2..20 vira dígito (dois/duas/two -> 2 ...).
//   "um/uma/one" NÃO: são artigos ("Um Novo Dia"); só viram 1 depois de
//   parte/part/capítulo/chapter/temporada/season/volume/livro/book.
// - Romano II..XX só depois desses marcadores ou como último token do
//   título ("Rocky II"); "i/v/x" soltos no meio nunca (podem ser letra/
//   nome). Romano após marcador inclui I.
// - normalizeNumerals espera texto já normalizado (minúsculo, sem acento,
//   só [a-z0-9 ]); aplicado dos dois lados (query e candidato), a frase
//   completa continua exigida — derivado com palavra extra não casa.
// - titleVariants gera consultas de busca: original, extenso->dígito e
//   dígito->extenso PT (catálogo pode indexar qualquer forma).

const WORDS = {
  dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7,
  oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13,
  quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17,
  dezoito: 18, dezenove: 19, vinte: 20,
  two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
  nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14,
  fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20,
};
const PT_WORD = {
  1: 'Um', 2: 'Dois', 3: 'Três', 4: 'Quatro', 5: 'Cinco', 6: 'Seis',
  7: 'Sete', 8: 'Oito', 9: 'Nove', 10: 'Dez', 11: 'Onze', 12: 'Doze',
  13: 'Treze', 14: 'Quatorze', 15: 'Quinze', 16: 'Dezesseis',
  17: 'Dezessete', 18: 'Dezoito', 19: 'Dezenove', 20: 'Vinte',
};
const ROMAN = {
  i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9,
  x: 10, xi: 11, xii: 12, xiii: 13, xiv: 14, xv: 15, xvi: 16,
  xvii: 17, xviii: 18, xix: 19, xx: 20,
};
const MARKERS = new Set([
  'parte', 'part', 'capitulo', 'chapter', 'temporada', 'season',
  'volume', 'livro', 'book', 'episodio', 'episode',
]);
const ONE_WORDS = new Set(['um', 'uma', 'one', 'primeiro', 'primeira', 'first']);

function normalizeNumerals(normalized) {
  const tokens = String(normalized || '').split(' ').filter(Boolean);
  const out = tokens.map((token, i) => {
    const prev = tokens[i - 1];
    const afterMarker = MARKERS.has(prev);
    if (WORDS[token] !== undefined) return String(WORDS[token]);
    if (afterMarker && ONE_WORDS.has(token)) return '1';
    if (ROMAN[token] !== undefined && (afterMarker || (i === tokens.length - 1 && token !== 'i'))) {
      return String(ROMAN[token]);
    }
    return token;
  });
  return out.join(' ');
}

// Variantes de consulta a partir do título cru (com acento/caixa).
function titleVariants(title) {
  const raw = String(title || '').trim();
  if (!raw) return [];
  const variants = [raw];
  // extenso/romano -> dígito (preserva o resto do título cru por token)
  const digitForm = raw.replace(/[A-Za-zÀ-ÿ]+/g, (word) => {
    const w = word.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    return WORDS[w] !== undefined ? String(WORDS[w]) : word;
  });
  if (digitForm !== raw) variants.push(digitForm);
  // "Parte Dois/Um/II" -> "Parte 2/1" e dígito -> extenso PT
  const markerDigit = raw.replace(
    /\b(Parte|Part|Cap[ií]tulo|Chapter|Temporada|Season|Volume|Livro|Book)\s+(Um|Uma|One|Primeiro|Primeira|First|[IVX]{1,4})\b/gi,
    (m, marker, num) => {
      const n = num.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const value = ONE_WORDS.has(n) ? 1 : ROMAN[n];
      return value ? `${marker} ${value}` : m;
    });
  if (markerDigit !== raw && !variants.includes(markerDigit)) variants.push(markerDigit);
  const wordForm = raw.replace(/\b(Parte|Part|Cap[ií]tulo|Chapter)\s+(\d{1,2})\b/gi,
    (m, marker, num) => (PT_WORD[Number(num)] ? `${marker} ${PT_WORD[Number(num)]}` : m));
  if (wordForm !== raw && !variants.includes(wordForm)) variants.push(wordForm);
  return variants;
}

module.exports = { normalizeNumerals, titleVariants };
