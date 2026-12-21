// lib/usuarios.js — contador de usuarios unicos/dia (v0.9.95,
// go Davi 2026-12-21).
//
// Conta IPs distintos que pedem /stream/ por dia (America/
// Sao_Paulo), so pelo bucket ja hasheado do clientIpBucket,
// re-hasheado com o dia (rotacao diaria: hash de hoje nao casa
// com o de amanha). Nenhum IP cru em memoria alem do request,
// nenhum hash em log — so a contagem, 1x/10 min:
//   [usuarios] dia=AAAA-MM-DD unicos=N
// O agregado diario de demanda le o maior N do dia.
//
// Persistencia: arquivo JSON (USUARIOS_FILE ou
// /opt/kingcine/usuarios.json) com {dia, hashes[]} p/ restart/
// deploy nao zerar a contagem; dia novo zera. Sem arquivo
// gravavel, segue so em memoria. Checker/bots contam como 1 IP
// cada — a contagem e teto aproximado de usuarios, nao censo.

const fs = require('node:fs');
const crypto = require('node:crypto');

const FILE = process.env.USUARIOS_FILE || '/opt/kingcine/usuarios.json';
let dia = null;
let hashes = new Set();
let dirty = false;
let lastLogAt = 0;

function hojeBrt() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
}

function load() {
  try {
    const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (data && data.dia === hojeBrt() && Array.isArray(data.hashes)) {
      dia = data.dia;
      hashes = new Set(data.hashes);
    }
  } catch { /* sem arquivo: comeca do zero */ }
}
load();

function save() {
  if (!dirty) return;
  dirty = false;
  try {
    fs.writeFileSync(FILE, JSON.stringify({ dia, hashes: [...hashes] }), { mode: 0o600 });
  } catch { /* memoria basta */ }
}
setInterval(save, 60 * 1000).unref();

function contar(ipBucket) {
  if (!ipBucket) return;
  const hoje = hojeBrt();
  if (hoje !== dia) { dia = hoje; hashes = new Set(); dirty = true; }
  const h = crypto.createHash('sha256').update(dia + ':' + ipBucket).digest('hex').slice(0, 16);
  if (!hashes.has(h)) { hashes.add(h); dirty = true; }
  const now = Date.now();
  if (now - lastLogAt > 10 * 60 * 1000) {
    lastLogAt = now;
    console.log(`[usuarios] dia=${dia} unicos=${hashes.size}`);
    save();
  }
}

module.exports = { contar };
