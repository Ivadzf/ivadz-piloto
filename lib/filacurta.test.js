'use strict';
// Fila curta + parcial de cache + background (v0.9.129):
// constantes do corte, escolha do proximo da fila (aging do
// background, fairness por IP, teto de 1 background) e
// timeout/teto da fila sem rede. v0.9.130: semaforo 5->7 e
// background 1->2 (teto de fila 24 e espera 90 s mantidos).
// Rodar:
// node lib/filacurta.test.js
const assert = require('node:assert');
const { _test } = require('../index.js');
const {
  adquirirVagaLista, liberarVagaLista, escolherIndiceFila, filaStats,
} = _test;

const item = (background, queuedAt, ipBucket) =>
  ({ background, queuedAt, ipBucket: ipBucket || null });

(async () => {
  // Constantes do desenho fechado (2027-01-01): usuario espera
  // no maximo 12 s na fila (12+9 deadline=21 s; pior caso
  // 12+20 teto duro=32 s), background 90 s com aging de 15 s,
  // parcial imediato com >=8 usuarios na fila. Deadline nao
  // muda; semaforo 7 e background 2 desde a v0.9.130.
  assert.strictEqual(_test.ESPERA_FILA_MS, 12000);
  assert.strictEqual(_test.ESPERA_FILA_BACKGROUND_MS, 90000);
  assert.strictEqual(_test.FILA_USUARIOS_PARCIAL_IMEDIATO, 8);
  assert.strictEqual(_test.BACKGROUND_AGING_MS, 15000);
  assert.strictEqual(_test.MAX_LISTAS_SIMULTANEAS, 7);
  assert.strictEqual(_test.MAX_BACKGROUND_SIMULTANEOS, 2);
  assert.strictEqual(_test.MAX_FILA_BACKGROUND, 24);
  assert.strictEqual(_test.LIST_DEADLINE_MS, 9000);

  const agora = 100000;
  const semIp = new Map();

  // Usuario antes de background jovem.
  let fila = [item(true, agora - 1000), item(false, agora - 500)];
  assert.strictEqual(escolherIndiceFila(fila, agora, 0, semIp), 1);

  // Background envelhecido (>=15 s) ganha de usuario: sem
  // isso ele passaria fome sob saturacao.
  fila = [item(false, agora - 1000), item(true, agora - 15000)];
  assert.strictEqual(escolherIndiceFila(fila, agora, 0, semIp), 1);

  // Entre backgrounds envelhecidos, o mais antigo primeiro.
  fila = [item(true, agora - 20000), item(true, agora - 30000),
    item(false, agora - 1000)];
  assert.strictEqual(escolherIndiceFila(fila, agora, 0, semIp), 1);

  // Teto de 2 backgrounds rodando (v0.9.130): com 1 rodando
  // o envelhecido ainda e elegivel e ganha do usuario; com 2
  // rodando ele e inelegivel e o usuario pega a vaga.
  fila = [item(true, agora - 60000), item(false, agora - 1000)];
  assert.strictEqual(escolherIndiceFila(fila, agora, 1, semIp), 0);
  assert.strictEqual(escolherIndiceFila(fila, agora, 2, semIp), 1);

  // So background inelegivel na fila: ninguem elegivel.
  fila = [item(true, agora - 60000)];
  assert.strictEqual(escolherIndiceFila(fila, agora, 2, semIp), -1);

  // Fairness por IP preservada: IP com menos listas rodando
  // fura quem espera ha mais tempo do IP que ja roda.
  fila = [item(false, agora - 5000, 'ip-a'), item(false, agora - 1000, 'ip-b')];
  assert.strictEqual(
    escolherIndiceFila(fila, agora, 0, new Map([['ip-a', 2]])), 1);
  // Empate de fairness: quem espera ha mais tempo.
  assert.strictEqual(escolherIndiceFila(fila, agora, 0, semIp), 0);

  // Integracao da fila (timers curtos via opts.esperaMs, so
  // teste): enche as 7 vagas, usuario enfileirado estoura a
  // espera e sai com motivo timeout; background enfileira
  // mesmo com a fila total acima do teto de background (o
  // teto conta itens de background, nao o total).
  const vagas = [];
  for (let i = 0; i < _test.MAX_LISTAS_SIMULTANEAS; i++) {
    vagas.push(await adquirirVagaLista('movie:tt000000' + i, {}));
    assert.strictEqual(vagas[i].ok, true);
  }
  const t0 = Date.now();
  const estourada = await adquirirVagaLista('movie:tt0000010',
    { esperaMs: 40 });
  assert.strictEqual(estourada.ok, false);
  assert.strictEqual(estourada.motivo, 'timeout');
  assert.ok(Date.now() - t0 >= 35, 'esperou o corte antes de sair');
  assert.strictEqual(filaStats().fila, 0);

  // 30 usuarios esperando (fila total > MAX_FILA_BACKGROUND)
  // nao podem bloquear o background de enfileirar.
  const usuarios = [];
  for (let i = 0; i < 30; i++) {
    usuarios.push(adquirirVagaLista('movie:tt00001' + String(i).padStart(2, '0'),
      { esperaMs: 60 }));
  }
  assert.strictEqual(filaStats().filaUsuarios, 30);
  const bg = adquirirVagaLista('movie:tt0000200',
    { background: true, esperaMs: 60 });
  assert.strictEqual(filaStats().filaBackground, 1,
    'background enfileira com fila de usuarios saturada');
  const resultados = await Promise.all([...usuarios, bg]);
  assert.ok(resultados.every((r) => !r.ok && r.motivo === 'timeout'));
  assert.strictEqual(filaStats().fila, 0);

  // Liberar vaga com fila vazia devolve o semaforo a zero.
  for (let i = 0; i < vagas.length; i++) liberarVagaLista({});
  assert.strictEqual(filaStats().rodando, 0);

  console.log('filacurta.test.js OK');
})().catch((err) => { console.error(err); process.exit(1); });
