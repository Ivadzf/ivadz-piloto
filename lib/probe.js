// Probe temporário — Peachify: os backends eat-peach.sbs respondem do BeamUp?
// Aprovado pelo Davi em 2026-12-09 ("Pode criar a probe do Peachify no BeamUp").
// Rota de diagnóstico, TEMPORÁRIA: testar se o IP do BeamUp passa onde a VM
// não passa. Os 5 backends dão 000 da VM (conferido 15:49, 20:44, 20:45 e
// ~21:00 de 2026-12-09), mas o Davi tocou Deadpool & Wolverine no celular
// ~21:00 — ou é bloqueio de IP de datacenter (celular passa, VM não), ou
// os backends voltaram só p/ IP móvel. Remover depois que o Davi deployar
// e a probe for lida no vivo — a remoção vem numa etapa posterior, não
// neste commit.
// NÃO é proxy aberto: URLs fixas, sem parâmetro livre; a rota devolve só
// status/bytes, nunca corpos de resposta nem valores de chave.
// O fetch da chave (txt público no GitHub) NÃO é testado aqui: ele já dá
// 200 da VM, não é o bloqueio — o que decide é só a resposta dos backends.
//
// Cadeia fixa: 5 endpoints /movie/598 (Cidade de Deus, TMDB 598) + raiz uwu
// + peachify.net/ como controle (deve dar 200).

const express = require('express');

const TIMEOUT_MS = 12000;
const UA =
  'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Mobile Safari/537.36';

const ENDPOINTS = [
  { name: 'uwu/moviebox', url: 'https://uwu.eat-peach.sbs/moviebox/movie/598' },
  { name: 'uwu/net', url: 'https://uwu.eat-peach.sbs/net/movie/598' },
  { name: 'usa/holly', url: 'https://usa.eat-peach.sbs/holly/movie/598' },
  { name: 'usa/air', url: 'https://usa.eat-peach.sbs/air/movie/598' },
  { name: 'usa/multi', url: 'https://usa.eat-peach.sbs/multi/movie/598' },
  { name: 'uwu/root', url: 'https://uwu.eat-peach.sbs/' },
];

async function checkOne(ep) {
  const t0 = Date.now();
  try {
    const res = await fetch(ep.url, {
      headers: { 'User-Agent': UA, Referer: 'https://peachify.net/' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body = await res.text();
    return { name: ep.name, status: res.status, bytes: body.length, ms: Date.now() - t0 };
  } catch (err) {
    return { name: ep.name, status: 0, bytes: 0, ms: Date.now() - t0 };
  }
}

const probeRouter = express.Router();

probeRouter.get('/_probe-peachify', async (req, res) => {
  const started = Date.now();
  const endpoints = await Promise.all(ENDPOINTS.map(checkOne));
  const control = await checkOne({ name: 'peachify.net', url: 'https://peachify.net/' });
  const up = endpoints.filter((e) => e.status === 200).length;
  res.json({
    probe: 'peachify-backends',
    title: 'Cidade de Deus',
    tmdbId: 598,
    verdict: up > 0 ? 'backends-up' : 'backends-down',
    up,
    total: endpoints.length,
    endpoints,
    control,
    ms: Date.now() - started,
  });
});

module.exports = { probeRouter };
