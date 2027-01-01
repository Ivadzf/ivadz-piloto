'use strict';
// Deadline parcial da lista (v0.9.127): decisao completa x
// parcial x teto sem stream, sem rede. Rodar:
// node lib/listdeadline.test.js
const assert = require('node:assert');
const { _test } = require('../index.js');
const { waitJobsWithDeadline } = _test;

const delay = (ms, value) => new Promise((r) => setTimeout(() => r(value), ms));
const ok = (n) => ({ streams: Array.from({ length: n }, () => ({})), provenEmpty: n === 0 });

(async () => {
  // Constantes do desenho fechado (2027-01-01).
  assert.strictEqual(_test.LIST_DEADLINE_MS, 9000);
  assert.strictEqual(_test.LIST_HARD_DEADLINE_MS, 20000);
  assert.strictEqual(_test.PROVIDER_TIMEOUT_OVERRIDES_MS.Kairou, 15000);
  assert.strictEqual(_test.PROVIDER_TTL_MS.Kairou, 4 * 60 * 1000);

  // Todos terminam antes do deadline: caminho completo.
  let out = await waitJobsWithDeadline(
    [delay(5, ok(2)), delay(15, ok(0))], 100, 200);
  assert.strictEqual(out.kind, 'complete');
  assert.strictEqual(out.complete, true);
  assert.strictEqual(out.readyCount, 2);
  assert.strictEqual(out.pendingCount, 0);
  assert.strictEqual(out.streamCount, 2);
  assert.strictEqual(out.results.length, 2);

  // Com stream pronta no deadline: parcial, pendente segue
  // em background (a promise original nao e cancelada).
  let backgroundDone = false;
  const slow = delay(120, ok(3)).then((r) => { backgroundDone = true; return r; });
  const t0 = Date.now();
  out = await waitJobsWithDeadline([delay(5, ok(1)), slow], 40, 300);
  assert.strictEqual(out.kind, 'deadline');
  assert.strictEqual(out.complete, false);
  assert.strictEqual(out.readyCount, 1);
  assert.strictEqual(out.pendingCount, 1);
  assert.strictEqual(out.streamCount, 1);
  assert.ok(Date.now() - t0 < 100, 'parcial nao espera o lento');
  assert.strictEqual(backgroundDone, false);
  await slow;
  assert.strictEqual(backgroundDone, true);

  // Zero no deadline: nao devolve vazia rapida; espera a
  // primeira stream pronta e decide parcial nela.
  out = await waitJobsWithDeadline(
    [delay(5, ok(0)), delay(90, ok(1)), delay(200, ok(1))], 40, 300);
  assert.strictEqual(out.kind, 'deadline');
  assert.strictEqual(out.readyCount, 2);
  assert.strictEqual(out.pendingCount, 1);
  assert.strictEqual(out.streamCount, 1);

  // Zero ate o teto absoluto: hard-deadline sem stream.
  out = await waitJobsWithDeadline(
    [delay(5, ok(0)), delay(200, ok(1))], 40, 90);
  assert.strictEqual(out.kind, 'hard-deadline');
  assert.strictEqual(out.complete, false);
  assert.strictEqual(out.streamCount, 0);
  assert.strictEqual(out.pendingCount, 1);

  // Job que rejeita conta vazio nao provado, sem unhandled.
  out = await waitJobsWithDeadline(
    [Promise.reject(new Error('boom')), delay(5, ok(1))], 100, 200);
  assert.strictEqual(out.kind, 'complete');
  assert.strictEqual(out.results[0].streams.length, 0);
  assert.strictEqual(out.results[0].provenEmpty, false);

  // Sem jobs: completo imediato.
  out = await waitJobsWithDeadline([], 40, 90);
  assert.strictEqual(out.kind, 'complete');
  assert.strictEqual(out.results.length, 0);

  console.log('listdeadline.test.js OK');
})().catch((err) => { console.error(err); process.exit(1); });
