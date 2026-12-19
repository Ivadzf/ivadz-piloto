// lib/jsonindex.js — índice JSON grande em streaming (v0.9.74).
//
// SeeYou catalogo.json: 44,8 MB decodificado / 10,6 MB gzip.
// Super Animes legendados: 4,7 MB / 1,47 MB gzip. O fetchguard
// corta corpo em 4 MB dentro do job (histórico de OOM) e o
// JSON.parse do catálogo inteiro seguraria centenas de MB
// transitórios. Mesmo padrão do LikePlay/Homura: https cru com
// tetos próprios, fora do deadline do job (a carga singleton
// termina sozinha e popula o cache mesmo se o job estourar).
//
// Aqui o corpo é varrido em streaming: cada objeto-linha é
// capturado pela profundidade de chaves (strings/escapes
// respeitados), parseado sozinho e entregue ao callback, que
// guarda só o mapa mínimo. Memória = 1 linha + mapa final.
//
// rowDepth: profundidade da chave da linha. Raiz array de objetos
// (Super Animes) = 1; {"rows":[{...}]} (SeeYou) = 2.

const https = require('node:https');
const zlib = require('node:zlib');
const { StringDecoder } = require('node:string_decoder');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// Scanner incremental: feed(texto) -> linhas parseadas via onRow.
// Devolve o nº de linhas; finish() valida que fechou tudo.
function createRowScanner(rowDepth, onRow) {
  let depth = 0;
  let inString = false;
  let escaped = false;
  let capture = null; // array de trechos da linha atual
  let rows = 0;
  return {
    feed(text) {
      let segStart = 0;
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (inString) {
          if (escaped) escaped = false;
          else if (ch === '\\') escaped = true;
          else if (ch === '"') inString = false;
          continue;
        }
        if (ch === '"') { inString = true; continue; }
        if (ch === '{') {
          if (depth === rowDepth - 1 && capture === null) {
            capture = [];
            segStart = i;
          }
          depth++;
        } else if (ch === '}') {
          depth--;
          if (capture !== null && depth === rowDepth - 1) {
            capture.push(text.slice(segStart, i + 1));
            const raw = capture.join('');
            capture = null;
            segStart = i + 1;
            let row = null;
            try { row = JSON.parse(raw); } catch (_) { row = null; }
            if (row && typeof row === 'object') {
              rows++;
              onRow(row);
            }
          }
        }
      }
      if (capture !== null) capture.push(text.slice(segStart));
    },
    finish() {
      if (capture !== null || depth !== 0 || inString) {
        throw new Error('índice JSON truncado (depth=' + depth + ')');
      }
      return rows;
    },
  };
}

// GET https com gzip/br, tetos de fio/decodificado e timeout
// próprio. onRow por linha; resolve { rows, etag } ou
// { notModified: true } no 304 (se etag passado). Erro HTTP
// carrega err.status (403 p/ breaker geo dos providers).
function fetchJsonIndex(url, opts) {
  const o = opts || {};
  const wireCap = o.wireCap || 16 * 1024 * 1024;
  const decodedCap = o.decodedCap || 64 * 1024 * 1024;
  const timeoutMs = o.timeoutMs || 20000;
  return new Promise((resolve, reject) => {
    const headers = {
      'User-Agent': UA,
      Accept: 'application/json',
      'Accept-Encoding': 'gzip, br',
      ...(o.headers || {}),
    };
    if (o.etag) headers['If-None-Match'] = o.etag;
    const req = https.get(url, { headers }, (res) => {
      if (res.statusCode === 304) {
        res.resume();
        return resolve({ notModified: true, rows: 0, etag: o.etag || null });
      }
      if (res.statusCode !== 200) {
        res.resume();
        const err = new Error('índice HTTP ' + res.statusCode + ' em ' + url.split('?')[0]);
        err.status = res.statusCode;
        return reject(err);
      }
      const enc = String(res.headers['content-encoding'] || '').toLowerCase();
      let stream = res;
      if (enc === 'gzip') stream = res.pipe(zlib.createGunzip());
      else if (enc === 'br') stream = res.pipe(zlib.createBrotliDecompress());
      let wire = 0;
      res.on('data', (chunk) => {
        wire += chunk.length;
        if (wire > wireCap) req.destroy(new Error('índice fio > teto'));
      });
      const scanner = createRowScanner(o.rowDepth || 1, o.onRow || (() => {}));
      const decoder = new StringDecoder('utf8');
      let decoded = 0;
      stream.on('data', (chunk) => {
        decoded += chunk.length;
        if (decoded > decodedCap) {
          req.destroy(new Error('índice decodificado > teto'));
          return;
        }
        try {
          scanner.feed(decoder.write(chunk));
        } catch (err) {
          req.destroy(err);
        }
      });
      stream.on('end', () => {
        try {
          scanner.feed(decoder.end());
          const rows = scanner.finish();
          resolve({ rows, etag: res.headers.etag || null });
        } catch (err) {
          reject(err);
        }
      });
      stream.on('error', reject);
      res.on('error', reject);
    });
    req.setTimeout(timeoutMs, () => req.destroy(new Error('índice timeout')));
    req.on('error', reject);
  });
}

module.exports = { fetchJsonIndex, createRowScanner };
