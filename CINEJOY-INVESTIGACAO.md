# CineJoy (`cinejoy.pk`) — investigação de portabilidade

Data: 2026-12-08 · Veredito: **NÃO PORTÁVEL — as duas fontes de stream são fechadas por desenho (token por usuário + requisição selada por cripto), não por gate de IP; não há URL de vídeo alcançável pelo servidor.**

## O que o site é

- Streaming de filmes e séries **em inglês** (exceção explícita do Davi à regra
  PT-only, como o frameXTV). SvelteKit SPA + PWA (`manifest.json`,
  `theme-color #95FF50`); homepage é só um app shell (5774 bytes, sem conteúdo
  SSR); `robots.txt` permite tudo; sem login obrigatório para navegar.
- Catálogo/metadados: **TMDB** (API client-side, `https://api.themoviedb.org/3`),
  listas Top 10/temáticas do servidor próprio em `wing.st`, ratings no
  `imdb2.wing.st`.
- Rotas (do `app.*.js` + PreMiD/CleanWatch): `/movie/[slug]`, `/series/[slug]`,
  `/search`, `/search/[query]`, `/watch/movie/[id]`, `/watch/tv/[id]/[season]/[episode]`,
  `/provider/[id]`, `/dev/scrape`, `/dev/video`. O player recebe o **TMDB id
  direto** — não há problema de índice título → ID (o addon já tem o TMDB id).
- Áudio: original em inglês; legendas em vários idiomas (ver § legendas).
- "Cinejoy does not host, store, or distribute any media files. All content is
  sourced from third-party providers." (texto do próprio site, decodificado do bundle).

## A cadeia tentada (títulos de controle: CdD TMDB 598 / tt0317248, BB 1x1 tt0903747)

| Passo | Resultado |
|---|---|
| Homepage `cinejoy.pk/` | **200**, 5774 bytes (shell SPA) |
| `/search`, `/search/city-of-god`, `/sitemap.xml`, `/api/*` | Todos devolvem o mesmo shell 5774 bytes — não há API server-side no domínio |
| Download dos 126 chunks + 31 nodes do bundle (`/tmp/cj-all/`, 6,5 MB) | OK; JS **ofuscado** (obfuscator.io: tabela de strings base64 + RC4 + IIFE de rotação) |
| Deobfuscação (harness `/tmp/deob*.js`, `/tmp/decode_*.js`: avaliar tabela + decodificador + IIFE de rotação, decodificar os pares exatos dos call sites) | Funcionou: ~379 strings do chunk de navegação, 86 do nó do player, 473 do chunk de conta, 253 do chunk de crypto |
| Metadados `GET https://imdb2.wing.st/tt0317248` | **200**, 2990 bytes (CdD: título, ano, ratings TMDB/IMDb/RT/Metacritic, elenco, etc.) |
| Metadados `GET https://imdb2.wing.st/tt0903747` | **200**, 13367 bytes (BB: + episódios, temporadas, créditos) |
| `GET https://trailers.wing.st/` | **200** `{"ok":true,"service":"trailers"}` |
| Legendas `GET https://subs2.wing.st/subtitles?tmdb=598&type=movie` | **200**, 98144 bytes, **187 legendas** p/ CdD (base `VITE_SUBAPI_BASE`, fallback `https://subs2.wing.st`) |
| Lista de providers `GET https://api2.wing.st/servers` | **200**, 556 bytes: Light (4k), Nebula, Sirius (4k), Polaris, Altair — todos `status: "ok"`, bandeira US |
| Fonte primária FEM `GET https://feb2.wing.st/movie/598` (sem token) | **400** `{"error":"?ui=token is required"}` — rota viva, exige token |
| Fonte primária FEM `GET https://feb2.wing.st/movie/598?ui=test` | **HTTP 000, 0 bytes, 40 s de timeout** — o servidor trava a conexão (tarpit) com token inválido |
| Fonte primária FEM `GET https://feb2.wing.st/tv/1396/1/1` (sem token) | **400** `{"error":"?ui=token is required"}` |
| `GET https://feb2.wing.st/` | **200** `{"status":"removed"}` |
| `GET https://feb2.wing.st/quota` (sem token) | **400** `{"error":"Missing ui parameter"}` |
| Fallback `GET https://api2.wing.st/Light/movie?tmdb=598` (plano, sem selo) | **404** `Not Found` |
| Fallback `POST https://api2.wing.st/g` com `{}` ou corpo vazio | **HTTP 000, 0 bytes** — tarpit (o servidor nunca responde a requisição sem selo) |
| Fallback `GET https://api2.wing.st/g` | **404** `Not Found` (só POST é roteado) |
| **URL final do vídeo (master `.m3u8` / MP4 + 1 segmento 200)** | **NÃO PROVADA para nenhum dos dois títulos** — a cadeia morre no player (ver § fontes) |

## As duas fontes de stream (decodificadas do bundle)

### 1. FEM / Febbox (primária) — `https://feb2.wing.st`

- Código: `Od()` em `chunks/DpmHA467.js` (export `f as N`, chamado de
  `providers` via `Dm4BF6RC.js`); no player aparece como provider **"Febbox"**.
- URLs (decodificadas, pares exatos):
  - Filme: `https://feb2.wing.st/movie/{tmdbId}?ui={token}`
  - Série: `https://feb2.wing.st/tv/{tmdbId}/{season}/{episode}?ui={token}`
  - Quota: `https://feb2.wing.st/quota?ui={token}` → `{valid, quota}`
- **Token**: `localStorage["cinejoy_fem_token"]`, emitido pela sessão da conta
  do CineJoy (backend `/api/*` na origem, `Authorization` + `cinejoy_token`;
  `Z0()` grava o token vindo do objeto da sessão). `Cd() = !!T0()` decide se o
  FEM é tentado; sem token o player pula direto para os providers.
- **Por que não porta**: o addon não tem navegador, localStorage nem conta —
  não há como obter o token sem login, e login/credencial é barrado pela regra
  dura. O root responder `{"status":"removed"}` indica o serviço em
  desativação. Token inválido sofre tarpit (a conexão trava, não há 401 rápido).

### 2. Providers Light / Nebula / Sirius / Polaris / Altair (fallback) — `https://api2.wing.st`

- Código: `fc()` em `chunks/Zxga_Im1.js` (export `s as G`), chamado de
  `Dm4BF6RC.js` quando o FEM falha ou não há token. Lista em
  `GET https://api2.wing.st/servers` (pública, provada acima).
- Resolução por provider (`C0` filme / `O0` série, em `Zxga_Im1.js`):
  monta `URLSearchParams({tmdb, season, episode, ...})` e chama `W0(provider,
  "movie"|"series", params)`, que chama `y0(api2, "/{provider}/{movie|series}",
  params)`.
- **O gate ("lumen-gate-v2")**: `y0` → `t0` faz
  `POST https://api2.wing.st/g`, `Content-Type: text/plain;charset=UTF-8`,
  corpo = JSON do payload **selado com AES-GCM + chave efêmera ECDH**
  (`q0` sela; `N0` dessela a resposta, que volta como `ArrayBuffer` selado).
  Erro 404 no selo → tenta de novo com selo renovado (`Q0`). Os nomes dos
  embeds (`embedName`, `b.id`) e os hosts finais de vídeo **nunca aparecem no
  cliente** — a resolução é server-side, atrás do selo.
- **Por que não porta**: requisição sem selo não é só rejeitada — é
  **tarpitada** (HTTP 000, 0 bytes) ou 404. Portar exigiria reimplementar o
  protocolo de selo (ECDH + AES-GCM + envelope) a partir do código ofuscado,
  sem documentação, e depender de um gate feito para bloquear cliente
  não-navegador, que pode mudar a qualquer momento. Não é "portar a fonte" —
  é reescrever o anti-bot do site.

## O que funciona e é público (mas não faz um provider)

- **Metadados**: TMDB client-side, `imdb2.wing.st/{imdbId}` (200, provado p/
  CdD e BB), `trailers.wing.st` (200). O addon já tem `TMDB_API_KEY` no
  servidor; o imdb2 dá ratings/elenco/episódios sem chave.
- **Legendas**: `subs2.wing.st/subtitles?tmdb={id}&type=movie|tv&season=&episode=`
  (200, 187 legendas p/ CdD, provado). É o mesmo formato do `subapi` do
  `D2-L6GF0.js` (`{id, label, lang, url, format, source, isExternal, voteRef}`).
- Nada disso é stream — e o King Cine é stream-only. Não há o que portar
  como provider.

## Por que isto NÃO é o caso Netcine (gate de IP)

- Não há bloqueio por IP em nenhum passo: `cinejoy.pk`, `imdb2`, `trailers`,
  `subs2` e `api2/servers` respondem **200 da VM**; o `feb2` responde 400
  (validação de parâmetro, não de IP) e o `/g` responde 404 no GET. Os muros
  são **por desenho** (token de sessão + selo criptográfico), e valeriam
  iguais do celular, do BeamUp ou de qualquer IP — o telefone do Davi não
  destrava nada, porque o addon (servidor) nunca terá o `localStorage` nem o
  selo do navegador dele. Teste no celular **não** é o passo pendente aqui.

## Consequência para o King Cine

- **MovieBox FICA na próxima atualização**: a condição do Davi (2026-12-08)
  era remover o MovieBox **só se o CineJoy fosse portável** — não é. O
  MovieBox continua sendo a única fonte de outros idiomas do repo.
- Caminho teórico (não recomendado): reimplementar o `lumen-gate-v2` + os
  resolvers `C0`/`O0`/`P0` no addon e torcer para o selo não mudar — esforço
  grande, frágil, e os embeds finais continuam desconhecidos até o selo
  funcionar. Só valeria com um "vai" explícito do Davi ciente disso, e mesmo
  assim o FEM (fonte primária) continuaria fora.
- Se o Davi quiser aproveitar algo: as legendas do `subs2.wing.st` poderiam
  alimentar um provider futuro (mesmo padrão do TopFlix, que já devolve
  `.vtt`), e o `imdb2.wing.st` dá metadados sem chave TMDB — mas nenhum dos
  dois resolve o stream.

## Arquivos / provas

- Bundle completo em `/tmp/cj-all/` (126 chunks + 31 nodes, 6,5 MB);
  harnesses em `/tmp/deob*.js`, `/tmp/decode_*.js`, `/tmp/extract_pairs*.py`.
- Provas de rede em `/tmp/imdb2-tt0317248.json`, `/tmp/imdb2-tt0903747.json`,
  `/tmp/servers.json` (VM, 2026-12-08).
- Chunks-chave: player `nodes/29.*.js` (`streamUrl`, `Febbox`, `no-sources`,
  `Failed to fetch stream`); resolver `chunks/Dm4BF6RC.js` (`S`, `qx`, `Nx`);
  FEM `chunks/DpmHA467.js` (`Od`, `T0`, `Z0`, `Sd`, `feb2.wing.st`,
  `cinejoy_fem_token`); providers+gate `chunks/Zxga_Im1.js` (`fc`, `S0`,
  `C0`/`O0`/`P0`, `y0`/`t0`/`q0`, `lumen-gate-v2`, `api2.wing.st`); legendas
  `chunks/D2-L6GF0.js` (`subapi`, `subs2.wing.st`).
