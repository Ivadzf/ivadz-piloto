# 504 nos títulos frios — investigação

Data: 2026-12-08 (medições entre 17:13 e 17:30 GMT, 14:13–14:30 -03).
Método: `curl` contra o endpoint vivo
`https://cf2d369ae40b-ivadz-piloto.baby-beamup.club/stream/...` (com `-w`
para `time_total`/`time_starttransfer` e `-D` para os headers), servidor
local na porta 7105 (log do handler com os tempos por provider) e chamadas
diretas aos `getStreams` com os mesmos argumentos do handler.
Nada foi mudado no código, nenhum commit, nenhuma probe nova.

## Resumo

- **O 504 é real e é do caminho frio**: a 1ª abertura de um título nunca
  pedido leva ~13,5–14,2 s e o cliente recebe `HTTP 504` com corpo
  `error code: 504` (página de erro do Cloudflare, `Server: cloudflare`).
- **Causa raiz**: o handler frio é sequencial em 3 fases
  (`resolveInfo` → 6 jobs de cache em paralelo → 9 `freshJobs` em paralelo)
  e o tempo total é `resolveInfo + max(fase cache) + max(fase fresh)`.
  Medido no vivo: frio ~13–20 s; o corte do proxy é ~13,5 s. Título
  frio quase sempre estoura; título quente (~4,5–5 s) passa.
- **O handler continua rodando depois do 504** e popula o cache em memória
  de 10 min quando termina — por isso a 2ª tentativa (alguns segundos
  depois) funciona. Mas se a 2ª tentativa chegar antes do 1º handler
  terminar, ela também dá 504 (medido: O Auto da Compadecida 2ª vez 504).
- **Efeito colateral que confundiu o TopFilmes**: a lista do CdD é servida
  de um cache HTTP (ver §3) — a cópia velha de 18 streams (sem TopFilmes,
  formato velho) continuava sendo servida às 17:21, mais de 3 h depois de
  gerada. O TopFilmes funciona; o que o Davi viu era a cópia velha.

## 1. Tempos medidos no endpoint vivo

Comandos: `curl -s -D <headers> -o <body> -m 40 -w "HTTP %{http_code}
total=%{time_total}s TTFB=%{time_starttransfer}s"` com UA de Chrome 131.
Contagem de streams por `Servidor:` no `title` de cada card.

| Título | Tentativa | HTTP | Total | TTFB | Streams | Observação |
|---|---|---|---|---|---|---|
| Tropa de Elite `tt0861739` (filme) | 1ª | 504 | 14,23 s | 14,23 s | — | corpo `error code: 504` (medido pela Mica, 2026-12-08) |
| Tropa de Elite | 2ª | 200 | 4,54 s | 4,49 s | 10 | TopFilmes presente |
| CdD `tt0317248` `?nocache=1` | — | 200 | 9,43 s | 9,42 s | 21 | TopFilmes presente, formato novo (medido pela Mica) |
| CdD (sem nada) | — | 200 | 1,10–1,40 s | 1,10–1,40 s | 18 | cópia em cache (ver §3), sem TopFilmes, formato velho |
| O Auto da Compadecida `tt0271383` (filme) | 1ª | 504 | 14,15 s | 14,15 s | — | corpo `error code: 504` |
| O Auto da Compadecida | 2ª | 504 | 13,62 s | 13,62 s | — | 1º handler ainda não tinha populado o cache |
| O Auto da Compadecida `?nocache=1` | 3ª | 200 | 4,85 s | 4,84 s | 16 | BRFlix 5, EmbedMovies 2, WatchPlay 1, FSHD 1, TopFlix 1, TopFilmes 1, Kairou 5 |
| Central do Brasil `tt0140888` (filme) | 1ª | 200 | 12,61 s | 12,61 s | 3 | só Kairou 3 — passou raspando no limite |
| Central do Brasil | 2ª | 200 | 1,78 s | 1,78 s | 3 | `X-Cache-Status: HIT`, mesma lista |
| Wednesday S1E1 `tt13443470:1:1` (série) | 1ª | 504 | 13,53 s | 13,53 s | — | corpo `error code: 504` |
| Wednesday S1E1 | 2ª | 200 | 4,74 s | 4,57 s | 27 | MovieBox 15, Kairou 3, CineAgora 3, PrimeFlix 1, EmbedMovies 1, WatchPlay 1, FSHD 1, Pomfy 1, Seudorama 1 |

Padrão confirmado em 3 títulos frios (2 filmes + 1 série): a 1ª vez dá 504
(13,5–14,2 s); a 2ª vez funciona se o 1º handler já terminou (4,5–4,9 s),
senão dá 504 de novo. Central do Brasil passou na 1ª vez por pouco
(12,6 s) porque quase nenhum provider tinha match para o título — o
tempo frio depende de quantos providers têm o que fazer e de quão lentos
eles são naquele título.

## 2. Causa raiz — a conta

Estrutura do handler (`index.js`, `defineStreamHandler`, `PROVIDER_TIMEOUT_MS = 30000`, `CACHE_TTL_MS = 10 min`):

```
frio:  resolveInfo (Cinemeta + TMDB, sequencial)
    + max(6 jobs de cache em paralelo, cada um até 30 s)
    + max(9 freshJobs em paralelo, cada um até 30 s)
quente: max(9 freshJobs em paralelo)
```

- **Frio medido no vivo: ~13–20 s** (Tropa 1ª >14,2 s; Auto 1ª >14,2 s;
  Wednesday 1ª >13,5 s; Central 12,6 s). O corte do proxy é ~13,5 s
  (504s medidos: 13,53 / 13,62 / 14,15 / 14,23 s).
- **Quente medido no vivo: 4,5–4,9 s** (Tropa 2ª, Auto `?nocache=1`,
  Wednesday 2ª) — só a fase fresh, que passa folgada.
- **CdD `?nocache=1`: 9,4 s** — quente, mas com mais providers lentos
  com match (TopFilmes 4,6 s sozinho, Pomfy, FSHD, FilmeFlix na conta).
- O timeout de 30 s por provider NÃO é o problema: nenhum provider
  precisa de 30 s; o problema é a SOMA das fases (as fases são
  sequenciais) contra o corte de ~13,5 s do proxy. O `PROVIDER_TIMEOUT_MS`
  de 30 s, na prática, nunca deveria ser alcançado num pedido frio que
  precisa responder em 13,5 s — ele só protege contra provider travado.

Decomposição local (servidor local porta 7105, Bacurau `tt2762506`, SEM
TMDB key — títulos em inglês, ver ressalva abaixo; log do handler):

```
[stream] movie:tt2762506: tmdb=446159 titulo="Bacurau" ano=2020 fonte=cinemeta
[stream] ... CineAgora: 0 streams em 5919ms
[stream] ... RedeFlix: 0 streams em 10603ms
[stream] ... EmbedMovies: 1 streams em 13908ms
[stream] ... BRFlix: 9 streams em 14223ms
[stream] ... PrimeFlix: 0 streams em 14542ms
[stream] ... MovieBox falhou em 30000ms: timeout de 30000ms
[stream] ... Seudorama (fresco): 0 streams em 11ms
[stream] ... DoramaOnline (fresco): 0 streams em 11ms
[stream] ... WatchPlay (fresco): 1 streams em 4582ms
[stream] ... TopFilmes (fresco): 0 streams em 4752ms
[stream] ... Pomfy (fresco): 0 streams em 5466ms
[stream] ... FilmeFlix (fresco): 0 streams em 8824ms
[stream] ... FSHD (fresco): 1 streams em 9254ms
[stream] ... TopFlix (fresco): 0 streams em 11167ms
[stream] ... Kairou (fresco): 4 streams em 13796ms
[stream] ... total 16 streams em 44521ms
```

Total local frio: **44,5 s** = resolveInfo + 30 s (fase cache, dominada
pelo timeout do MovieBox) + 13,8 s (fase fresh, dominada pelo Kairou).
A VM é bem mais lenta que o BeamUp (TopFilmes: 7,0 s na VM contra 4,6 s
no BeamUp, medido na probe), então os números absolutos locais são um
teto, não a medida do vivo — mas a ESTRUTURA é a mesma: a fase de cache
é dominada pelo provider mais lento (ou pelo timeout de 30 s) e a fase
fresh pelo mais lento dela; as duas se somam.

Ressalva do teste local: sem `TMDB_API_KEY` o título chega em inglês
pelo Cinemeta, e os providers que buscam por título PT-BR (PrimeFlix,
FilmeFlix, TopFlix, TopFilmes, DoramaOnline) abortam cedo ou devolvem 0.
Por isso a decomposição local subestima esses providers — os tempos
diretos com título PT-BR estão na tabela abaixo.

### Tempos por provider (chamada direta, título PT-BR, da VM)

Script `/tmp/time-providers.js`, chamadas sequenciais, mesmos argumentos
do handler, títulos PT-BR (CdD 598, Tropa `tmdbId` 7347 via `resolveInfo`,
Auto 40096). A VM é mais lenta que o BeamUp (TopFilmes: 6,5 s na VM
contra 4,6 s no BeamUp, medido na probe) — estes números são um TETO,
não a medida do vivo. Total do script: 358 s.

| Provider | Título | Streams | Tempo (VM) |
|---|---|---|---|
| `resolveInfo` (Cinemeta, sem TMDB) | CdD / Tropa / Auto | — | 896 ms / 121 ms / 109 ms (1ª chamada inclui aquecimento; no BeamUp soma o TMDB, ~+0,3–1 s) |
| MovieBox | CdD | 0 | **278,8 s** (chamada direta, sem o teto de 30 s do handler!) |
| PrimeFlix | CdD | 1 | 4,8 s |
| BRFlix | CdD | 5 | 2,2 s |
| CineAgora | CdD | 3 | 7,1 s |
| EmbedMovies | CdD | 1 | 10,1 s (um master VIP deu 404 e foi descartado) |
| RedeFlix | CdD | 0 | 6,0 s |
| WatchPlay | CdD | 1 | 1,9 s |
| FSHD | CdD | 0 | 1,5 s (sem match, falha rápida) |
| FilmeFlix | CdD | 0 | 3,7 s (BASE velha → 301, ver §5) |
| Pomfy | CdD | 1 | 6,8 s (PoW 12 resolvido em 69 ms) |
| TopFlix | CdD | 1 | 9,0 s (777 segmentos) |
| TopFilmes | CdD | 1 | 6,5 s (4,6 s no BeamUp, probe) |
| Kairou | CdD | 3 | 9,3 s |
| FSHD | Tropa | 0 | 0,9 s (sem match) |
| FilmeFlix | Tropa | 0 | 3,4 s (BASE velha → 301) |
| FSHD | Auto | 1 | 2,5 s |
| FilmeFlix | Auto | 0 | 2,3 s (BASE velha → 301) |

O dado mais importante da tabela é o **MovieBox: 278,8 s** numa chamada
direta (sem o `withTimeout` de 30 s do handler). No handler ele é cortado
aos 30 s (log local: `MovieBox falhou em 30000ms: timeout de 30000ms`),
ou seja: **na VM, a fase de cache custa 30 s sozinha por causa do
MovieBox**. No BeamUp ele é mais rápido (a fase de cache do Tropa
terminou em <13 s — a 2ª tentativa achou o cache quente —, a do Auto em
>13 s — a 2ª tentativa deu 504), mas ele é o candidato nº 1 a provider
mais lento da fase de cache. Isso importa para o fix (ver §6): mesmo
juntando as fases, um único provider lento pode continuar estourando o
corte — por isso o teto por provider (opção b) faz parte da recomendação.

## 3. O cache da lista (por que o CdD mostrava 18 streams sem TopFilmes)

Dois caches HTTP no caminho, além do cache em memória do addon (10 min):

1. **Camada `X-Cache-Status`** (atrás do Cloudflare — aparece até com
   `--noproxy`, ou seja, não é o proxy de saída da VM): valores
   `HIT`/`MISS`/`BYPASS`, que são exatamente os valores de
   `$upstream_cache_status` do nginx — quase certamente o front-proxy
   nginx do host BeamUp (dokku) com `proxy_cache`.
2. **Cloudflare** (`cf-cache-status`, `Age`, `CF-RAY`): também guarda a
   resposta; observado `HIT` com `Age: 45` e depois `Age: 744`.

O header `Cache-Control: max-age=14400` (4 h) **não vem do addon**:
o `MANIFEST` não tem `cacheMaxAge`, o handler devolve só `{ streams }`,
e o SDK (`getRouter.js`) só emite `Cache-Control` se a resposta trouxer
`cacheMaxAge` inteiro — não traz. O `max-age=14400` é posto pela
infraestrutura (nginx do BeamUp e/ou regra do Cloudflare). Consequência:
a cópia da lista pode viver **até 4 h** nesses caches.

Evidências (todas com UA de Chrome 131):

| Requisição | `X-Cache-Status` | `cf-cache-status` | `Age` | Tempo | Streams |
|---|---|---|---|---|---|
| CdD, sem nada (17:13:21) | HIT | MISS | — | 1,10 s | 18 (velha) |
| CdD, sem nada, `--noproxy` (17:14:05) | HIT | MISS | — | 7,70 s | 18 (velha) |
| CdD, com `Cache-Control: no-cache` no request (17:14) | HIT | HIT | 45 | 1,48 s | 18 (velha) |
| CdD, `?nocache=1` (17:13:27) | BYPASS | MISS | — | 9,43 s | 21 (fresca) |
| CdD, sem nada (17:21:08) | HIT | HIT | 744 | 1,40 s | 18 (velha) |

Leitura:

- A cópia velha de 18 streams (formato velho, sem TopFilmes) foi gerada
  ANTES do deploy do formatador (~14:05) e **continuava sendo servida
  às 17:21 — mais de 3 h depois**. O `Age: 744` é a idade da cópia no
  Cloudflare (12 min); a camada de trás re-entrega a mesma cópia velha
  quando o Cloudflare revalida, então a cópia sobrevive além de um ciclo
  de cache do Cloudflare.
- `?nocache=1` muda a chave do cache (a query faz parte da chave) →
  `BYPASS` → resposta fresca do handler (21 streams, formato novo).
- Um request com `Cache-Control: no-cache` **não** furar o cache: o
  Cloudflare devolveu `HIT` mesmo assim.
- O app no celular do Davi viu a cópia velha pelo mesmo motivo (o cache
  HTTP vale para qualquer cliente) — somado ao cache de streams do
  próprio Nuvio, já conhecido. Quando a cópia de 4 h expirar, a próxima
  lista vem fresca (21 streams, TopFilmes, formato novo).

## 4. O 504 — quem gera e onde corta

- Corpo da resposta de erro: `error code: 504` (só isso), headers
  `Server: cloudflare` e `Cache-Control: private, max-age=0, no-store,
  no-cache, must-revalidate, post-check=0, pre-check=0`. É a página de
  erro do Cloudflare.
- Corte medido: **13,53 / 13,62 / 14,15 / 14,23 s** (5 casos) — sempre
  ~13,5–14,2 s, nunca 30 s (timeout do provider) e nunca 100 s (timeout
  padrão do Cloudflare). O limite que manda é o do front-proxy do BeamUp
  (~13 s de TTFB, fato já estabelecido); o Cloudflare só renderiza a
  página do 504. Da VM não dá para provar qual hop impõe os ~13,5 s —
  para confirmar seria preciso ler a config do proxy no BeamUp.
- O 504 **não** significa que o servidor caiu nem que o título não tem
  streams: o handler continua rodando no servidor e, quando termina,
  popula o cache em memória (10 min). A 2ª tentativa usa esse cache.
  Efeito prático no celular: abrir um filme/série novo pode vir vazio
  (ou com erro) na 1ª vez e funcionar na 2ª — exatamente o que o Davi
  veria com Tropa de Elite, O Auto da Compadecida e Wednesday.

## 5. FSHD e FilmeFlix nas listas frescas

| Título (fresco) | FSHD | FilmeFlix |
|---|---|---|
| CdD `?nocache=1` (21 streams) | 0 | 0 |
| Tropa 2ª vez (10 streams) | 0 | 0 |
| O Auto `?nocache=1` (16 streams) | 1 | 0 |
| Wednesday S1E1 2ª vez (27 streams) | 1 | — (filmes só) |

- **FSHD — NÃO está quebrado.** CdD e Tropa dão 0 em 0,9–1,5 s
  (falha rápida = sem match no catálogo de filmes dele), mas O Auto dá
  1 stream (2,5 s, direto) e Wednesday S1E1 dá 1 stream — e ele aparece
  nas listas frescas do vivo para esses títulos. Veredito: sem match
  para CdD/Tropa, funcionando normal.
- **FilmeFlix — QUEBRADO, e a causa é o domínio: o site mudou de
  `filmeflix.boats` para `filmeflix.digital`.** O `BASE` do provider
  ainda aponta para `.boats`, que devolve **HTTP 301** para tudo
  (busca e home, 0 bytes) — o provider exige status 200 e joga tudo
  fora → 0 streams em todos os títulos, no vivo e na VM. Prova:
  `filmeflix.boats/?s=Cidade+de+Deus` → 301 para
  `https://filmeflix.digital/?s=Cidade+de+Deus` → 200 (54.684 bytes,
  CdD presente); a ficha `/filmes/cidade-de-deus/` → 200 com
  `dooplay_player_option` (Dublado + Legendado); o ajax
  `doo_player_ajax` (post 185, nume 1 e 2) → 200 com `embed_url`
  (nume 1 = VidMoly, ignorado; nume 2 = Abyss
  `player.abyssplayer.com/JYTM48Ak04`); a página Abyss → 200, 9.073
  bytes, com o blob `datas`. Com o `BASE` trocado numa cópia em `/tmp`
  (sem tocar no repo), o provider devolve **1 stream Dublado 720p para
  CdD em 4,7 s** via proxy (a 1ª tentativa falhou com timeout — erro
  transitório; o retry passou). Em v0.7.0 (2026-12-06) o CdD dava
  1 stream FilmeFlix — o site mudou de domínio depois disso.
  **Fix: uma linha — `BASE` para `https://filmeflix.digital` — e
  re-testar.** Não é causa do 504, mas é um provider zerado em todas
  as listas até arrumar.

## 6. Opções de fix

Nenhuma implementada — só avaliação, com os números medidos.

### (a) Uma única leva em paralelo: jobs de cache + freshJobs juntos

- **O que muda**: em vez de `await` na fase de cache e depois `await`
  na fase fresh, disparar os 15 providers de uma vez e esperar o
  `max()` de todos. O `toStremioStream` e a ordenação continuam iguais;
  o cache em memória continua guardando só os `baseStreams`.
- **Quanto economiza**: o tempo frio passa de
  `resolveInfo + max(cache) + max(fresh)` para
  `resolveInfo + max(todos)`. No vivo, `max(fresh)` ≈ 4,6–9,4 s e
  `max(cache)` é o que hoje empurra o total para 13–20 s — na prática,
  economiza a fase de cache inteira no caminho frio (no caso local de
  Bacurau, o total cairia de 44,5 s para ~14 s).
  Título quente não muda (já é só a fase fresh).
- **Risco**: baixo. Mais concorrência de saída no servidor (15 fetches
  em paralelo em vez de 6+9 em sequência — o pico de conexões sobe, mas
  o total de fetches é o mesmo). O cache em memória continua válido
  (só os base entram nele). Não muda nenhuma URL nem provider.
- **Ressalva medida**: (a) sozinho resolve o caso típico, mas NÃO dá
  garantia total — o frio viraria `resolveInfo + max(um provider)`, e
  o provider mais lento no BeamUp varia com o título: a fase de cache
  do Tropa terminou em <13 s, a do Auto em >13 s. Se um único provider
  (o MovieBox é o suspeito nº 1 — 278 s numa chamada direta na VM,
  cortado aos 30 s no handler) levar >12 s no BeamUp num título, o
  frio ainda pode estourar mesmo com as fases juntas. Por isso (a)
  precisa de (b) como rede de segurança — e de uma medição depois,
  com os logs do servidor vivo, para ver quem é o mais lento lá.
- **Recomendação**: **é o fix principal**. Ataca a causa raiz (fases
  sequenciais) sem tocar em timeouts nem em comportamento de cache.

### (b) Encurtar os timeouts internos dos providers lentos

- **O que muda**: baixar os timeouts de fetch dentro dos providers
  (ex.: TopFilmes 10 s por passo, MovieBox — ver quanto ele leva no
  vivo; Pomfy PoW) e/ou baixar o `PROVIDER_TIMEOUT_MS` de 30 s para
  algo como 12 s.
- **Quanto economiza**: corta a cauda: um provider que hoje levaria
  14–30 s passa a falhar em 12 s. Mas NÃO resolve o problema de fundo:
  mesmo com todos os providers em 12 s, `resolveInfo + 12 + 12`
  continuaria >13,5 s no frio — por isso (b) só funciona COMO
  COMPLEMENTO de (a): com as fases juntas, o pior caso frio vira
  `resolveInfo + 12 s` ≈ 12,5–14 s (ainda no limite); com teto de
  10 s, ≈ 10,5–12 s (com folga, mas arrisca cortar providers
  legítimos de ~9 s — Kairou 9,3 s e TopFlix 9,0 s na VM, mais rápidos
  no BeamUp, mas sem medida exata lá).
- **Risco**: médio — trocar 504 por lista incompleta (providers lentos
  somem da lista em vez de atrasarem a resposta). Útil como proteção
  secundária, não como fix principal.
- **Recomendação**: junto com (a), como rede de segurança: teto de
  ~12 s por provider. Depois de (a), medir de novo no vivo — se o frio
  ainda der 504 às vezes, o culpado restante é um único provider lento
  (MovieBox é o suspeito nº 1) e o fix passa a ser cirúrgico nele
  (teto interno menor ou isolá-lo do caminho crítico), não global.

### (c) Responder com os streams base primeiro e os frescos depois

- **O que muda**: seria preciso streaming/SSE ou duas respostas — o
  protocolo Stremio é uma única resposta JSON por request.
- **Veredito**: **não é viável** no SDK/Express como está. O
  `defineStreamHandler` devolve um único `{ streams }`; não há suporte
  a resposta parcial nem a "segunda leva" no protocolo. Descartar.
  (O que existe de parecido é o cache em memória, que já faz o papel
  de "responder rápido na 2ª vez".)

### (d) Cache de meta (`resolveInfo`)

- **O que muda**: guardar `tmdbId/display` por IMDb id num cache
  separado (em memória, com TTL maior que os 10 min dos streams, ex.:
  24 h), para o pedido frio não pagar Cinemeta + TMDB de novo.
- **Quanto economiza**: o `resolveInfo` é 1 fetch ao Cinemeta
  (~0,3–1 s) + 1 ao TMDB (~0,3–1 s) quando há chave — da ordem de
  **0,5–2 s** por pedido frio. Ajuda, mas sozinho não tira o frio dos
  13–20 s para baixo de 13,5 s.
- **Risco**: baixo. Meta muda raramente; um TTL de 24 h é seguro.
  (Na prática, o cache de streams de 10 min já guarda o `display`
  junto — o ganho só aparece para títulos fora dos 10 min.)
- **Recomendação**: complemento barato de (a), não substituto.

### (e) Pré-aquecer o cache

- **O que muda**: um job que pede os títulos populares de tempos em
  tempos para manter o cache em memória quente.
- **Quanto economiza**: nada para títulos que o Davi nunca abriu — o
  problema é justamente o título frio, que por definição não está no
  cache. E o catálogo de títulos possíveis é infinito (qualquer IMDb id).
- **Risco**: carga inútil no servidor e nos sites-fonte; não resolve.
- **Recomendação**: **não fazer**.

### Recomendação (ordem)

1. **(a) uma única leva em paralelo** — o fix que resolve o 504 no
   frio. Estimativa com os números medidos: frio cai de ~13–20 s para
   `resolveInfo + max(todos)` ≈ 1 + 5–9 s ≈ **6–10 s** no caso típico,
   abaixo do corte de ~13,5 s com folga. Título quente não muda.
2. **(b) `PROVIDER_TIMEOUT_MS` de 30 s → ~12 s** — junto com (a),
   como rede de segurança, para nenhum provider sozinho estourar o
   corte. Depois de (a), medir de novo no vivo: se o frio ainda der
   504 às vezes, o culpado é um único provider lento (MovieBox é o
   suspeito nº 1) e o fix passa a ser cirúrgico nele.
3. **(d) cache de meta com TTL maior** — complemento barato (~1 s a
   menos no frio).
4. **Não fazer**: (c) inviável no protocolo; (e) inútil para título frio.

### Achado à parte (não é o 504, mas zera um provider)

- **FilmeFlix: trocar o `BASE` de `https://filmeflix.boats` para
  `https://filmeflix.digital`** (uma linha, em
  `providers/filmeflix.js`) e re-testar. O site mudou de domínio; o
  provider atual devolve 0 streams em todos os títulos. Com o `BASE`
  corrigido (testado numa cópia em `/tmp`), CdD dá 1 stream Dublado
  720p em 4,7 s.
- **MovieBox lento**: numa chamada direta na VM ele levou 278,8 s para
  devolver 0 streams (no handler é cortado aos 30 s). No BeamUp ele é
  mais rápido, mas é o principal suspeito de provider mais lento — vale
  olhar os logs do servidor vivo (`[stream] ... MovieBox ... em NNNms`)
  antes de decidir se ele precisa de teto interno próprio.

## 7. O que não deu para medir da VM

- **Os logs do servidor vivo**: os tempos por provider no BeamUp
  (`[stream] ... X streams em NNNms`) só existem no console do
  servidor. Sem acesso a eles, a decomposição do frio no vivo é
  inferida (probe do TopFilmes + tempos de resposta + teste local).
  Os números do vivo que importam (TTFB/total/504) foram medidos
  diretamente.
- **Qual hop impõe os ~13,5 s**: o 504 é a página do Cloudflare, mas o
  corte de ~13,5 s é do front-proxy do BeamUp (fato estabelecido) —
  confirmar exigiria ler a config do proxy no host.
- **A idade exata da cópia velha do CdD**: sabe-se que foi gerada antes
  do deploy do formatador (~14:05) e servida até 17:21; a hora exata da
  geração não aparece nos headers (`Age` é a idade no Cloudflare, não
  a idade da cópia na camada de trás).
