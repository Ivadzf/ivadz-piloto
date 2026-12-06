# TESTE.md — resultado dos testes do piloto (VM, 2026-12-06)

## Correção 2026-12-06 — BeamUp antigo morreu, deploy é na Baby BeamUp

- `beamup.stremio.com` não resolve DNS (confirmado no navegador em nuvem,
  `DNS_PROBE_STARTED`) e `*.beamup.dev` também não. As URLs antigas do
  README foram corrigidas.
- Baby BeamUp confirmada: painel https://baby-beamup.club (HTTP 200, "BeamUp
  Dev Panel - Log In", login com GitHub), deployer SSH `a.baby-beamup.club`
  (porta 22 responde, `ssh-keyscan` OK), addons vivos em
  `<hash12>-<nome>.baby-beamup.club` (ex.: WebStreamr, Orion). Fluxo de
  deploy verificado no workflow do WebStreamr: remote
  `dokku@a.baby-beamup.club:<hash12>/<app>`, `git push beamup main`,
  `beamup-host.json` com o domínio público, env vars via
  `ssh dokku@<host> config:set <hash>/<app> VAR=...`.
- Hash do Davi confirmado: `echo ivadzf | shasum -a 256 | cut -c1-12` =
  `cf2d369ae40b`. **Correção 2026-12-06:** o hash usado antes era o sha256
  de `Ivadzf` (com maiúscula), errado — o script beamup (`cli/beamup`,
  linha 114) faz `tolower` no username antes de calcular o hash, então o
  certo é o sha256 de `ivadzf` (minúsculo). Foi por isso que o primeiro
  `git push beamup main` falhou com "Could not read from remote
  repository": o remote apontava para um app que não existe. URL esperada:
  `https://cf2d369ae40b-ivadz-piloto.baby-beamup.club/manifest.json`
  — curl em 2026-12-06 devolveu 000 (ainda não deployado, esperado).
- **Bloqueio do deploy: o Davi tinha ZERO chaves SSH públicas no GitHub**
  (`api.github.com/users/Ivadzf/keys` vazio em 2026-12-06). O push ao
  Dokku só autentica com uma chave cuja pública esteja no GitHub dele —
  sem ela, nem o sync nem o push funcionam. O passo a passo para ele criar
  a chave no Termux está no README. O deploy NÃO foi feito a partir da VM
  (não há chave privada dele aqui, e não deve haver).

Ambiente: Node v24.22.1, sem `TMDB_API_KEY` (só Cinemeta), servidor local na
porta 7000. Nenhum teste foi feito no celular — reteste no celular pendente.

## Reteste 2026-12-06 — timeout 30s (preparação do deploy BeamUp)

`PROVIDER_TIMEOUT_MS` subiu de 8000 p/ 30000 em `index.js`. Motivo: 8s
cortava o VenoPlay (~11s) e o MovieBox (60–86s na VM); 30s dá chance real
sem esperar para sempre. O pedido total passa a levar até ~31s no pior caso
— mais um motivo de o deploy ser BeamUp (processo longo) e não Vercel Hobby
(~10s por função).

- **Manifest:** HTTP **200**, 0,046 s.
- **Breaking Bad 1x1** (`/stream/series/tt0903747:1:1.json`): HTTP **200** ·
  tempo total **30,98 s** · **1 stream — PrimeFlix, 720p · Dublado**
  (mesmo `v_id` 2797 de antes).
  - PrimeFlix: 1 stream em 4,89 s.
  - VenoPlay: 0 streams em 11,31 s — agora **completa** em vez de estourar
    o timeout: o embed `mgeb.lat` continua inalcançável da VM (HTTP 000).
  - MovieBox: falhou em 30,00 s — timeout de 30000ms (na VM o fluxo
    completo leva 61–86 s por 403 de região; reteste no celular pendente).
- Cache não retestado nesta rodada (nada mudou no cache de 10 min).

## Teste 0 — manifest

```bash
curl http://localhost:7000/manifest.json
```

- HTTP **200**, instantâneo.
- Devolve `{"id":"org.ivadz.nuvio-pilot","version":"0.1.0","name":"Ivadz Piloto",
  "resources":["stream"],"types":["movie","series"],"idPrefixes":["tt"],"catalogs":[]}`.

## Teste 1 — filme: Cidade de Deus

```bash
curl http://localhost:7000/stream/movie/tt0317248.json
```

- HTTP **200** · tempo total **8,69 s** · **0 streams**.
- Meta resolvida: `tmdb=598, titulo="City of God", ano=2004, fonte=cinemeta`.
- Por provider (log do servidor):
  - **PrimeFlix: 0 streams em 7,72 s** (completou, não foi timeout).
  - **VenoPlay: falhou em 8,00 s — timeout de 8000ms.**
  - **MovieBox: falhou em 8,00 s — timeout de 8000ms.**

## Teste 2 — série: Breaking Bad 1x1

```bash
curl http://localhost:7000/stream/series/tt0903747:1:1.json
```

- HTTP **200** · tempo total **8,73 s** · **1 stream**.
- Meta resolvida: `tmdb=1396, titulo="Breaking Bad", ano=2008, fonte=cinemeta`.
- Stream: **PrimeFlix — 720p · Dublado** — URL `https://primeflix.sh/vvv?id=2797&season=1&episode=1&mobile=1&get=video…`
  (URL `/vvv` do próprio site, sem token), com `proxyHeaders.request: Referer`.
  É o mesmo `v_id` 2797 validado no plugin em 2026-11-09.
- Por provider:
  - **PrimeFlix: 1 stream em 4,34 s.**
  - **VenoPlay: falhou em 8,00 s — timeout de 8000ms.**
  - **MovieBox: falhou em 8,00 s — timeout de 8000ms.**

## Teste 3 — cache (repetir o Teste 2)

- HTTP **200** · tempo total **0,003 s** · **1 stream** (PrimeFlix, 720p Dublado).
- Log: `[stream] series:tt0903747:1:1: cache (1 streams)`. Cache de 10 min OK.

## Diagnóstico (chamadas diretas aos providers, fora do timeout de 8s)

Para separar "lento" de "bloqueado", cada provider foi chamado direto em Node:

| Provider | Direto na VM | Causa |
|---|---|---|
| PrimeFlix, busca "City of God" | 1,3 s — devolve títulos sem relação (Motor City, Murder in Music City, Is God Is); nenhum passa no score ≥ 60 | **Limitação do modo Cinemeta-only**: o título vem em inglês e o site é PT-BR. A busca por "Cidade de Deus" (1,3 s) devolve o título certo em 1º lugar — com `TMDB_API_KEY`, o PrimeFlix acharia o filme |
| PrimeFlix, busca "Breaking Bad" | 0,5 s — 1º resultado correto | OK — por isso o Teste 2 funcionou |
| VenoPlay filme 598 | 10,6 s → `[]` | `mgeb.lat/embed/598`: **HTTP 000 em 11,2 s** (conexão falha/timeout da VM). O embed nem carrega — falha de rede da VM, não "sem fontes". Na validação de 2026-11-09 o mesmo embed funcionou no navegador |
| VenoPlay série 1396 1x1 | 10,9 s → `[]` | Idem: `mgeb.lat/embed/1396/1/1` → HTTP 000 em 11,2 s |
| MovieBox filme 598 | **86,0 s → `[]`** (completou, sem timeout) | **Falha esperada da VM, 403 de região**: o fluxo inteiro roda (token, busca nos 2 títulos, detalhe, H5, play-info) e volta vazio — igual ao teste Node do plugin (0 fontes na VM, tocou no celular do Davi). Reteste no celular pendente |
| MovieBox série 1396 1x1 | **61,5 s → `[]`** | Idem, falha esperada da VM |

## O que funciona

- Manifest, roteamento `/stream`, resolução via Cinemeta (`moviedb_id`,
  título, ano, runtime) e cache de 10 min.
- PrimeFlix de ponta a ponta no addon, com Referer em
  `behaviorHints.proxyHeaders.request` — 1 stream real em BB 1x1.
- Isolamento de falhas: cada provider que falha/timeout devolve `[]` sem
  derrubar os outros nem o handler (os 3 testes deram HTTP 200).

## O que falhou e por quê (nada mascarado)

1. **MovieBox: 0 fontes nos 2 testes — falha esperada da VM (403 de região).**
   Não é bug do addon: a chamada direta, com 90 s de orçamento, completa em
   61–86 s e volta vazia. No celular do Davi o mesmo provider tocou.
2. **VenoPlay: 0 fontes nos 2 testes — `mgeb.lat` inalcançável da VM**
   (HTTP 000, ~11 s). Também é falha de rede da VM; reteste no celular
   pendente.
3. **PrimeFlix em Cidade de Deus: 0 fontes — título em inglês.**
   Sem `TMDB_API_KEY`, o addon busca "City of God" e o site PT-BR não acha.
   Com a chave, buscaria "Cidade de Deus".

## Achado principal: o timeout de 8s é curto demais

- VenoPlay precisa de ~11 s **só para falhar** (o embed demora e cai).
- MovieBox precisa de 60–90 s por pedido no fluxo completo (mesmo quando
  funciona, são muitas chamadas em sequência: token, busca, detalhe, H5 por
  dublagem, play-info, duração dos MP4).
- Ou seja: com 8 s, VenoPlay e MovieBox quase nunca vão aparecer na resposta,
  mesmo quando o servidor deles está acessível. O timeout é uma constante só
  (`PROVIDER_TIMEOUT_MS`, em `index.js`) — subir p/ 30–60 s por provider é
  trivial, mas o total por pedido passa de 15 s.
- Consequência p/ deploy: o plano Hobby da Vercel (~10 s por função) **não
  serve** p/ esse piloto com esses timeouts — o pedido morreria antes de
  responder. BeamUp (processo longo, sem teto de 10 s) é o deploy que faz
  sentido; ver README.
