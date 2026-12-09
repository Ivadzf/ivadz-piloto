# Iracema Flix (`community.m3u.catalog.v140`) — análise (2026-12-09)

## Veredito: NADA PORTÁVEL — o catálogo inteiro é Xtream e o resto é resolução no backend do dono; o único acesso direto (R2) é a mesma coleção do RedeCanaisBuilders

Resposta curta à pergunta do Davi: **sim, o Iracema usa Xtream — e também usa o backend do dono**. O catálogo VOD+TV inteiro (12.358 itens) é Xtream, e o mapa `tt` → stream (R2, PobreFlix TV, embedplayer2, redecanais-deals) é resolvido no servidor dele. O que parecia independente (o bucket R2 com URL direta por TMDB) é a mesma coleção que o King Cine já tem via RedeCanaisBuilders — provado byte a byte. Não é a exceção que parecia ser.

Todas as probes abaixo são da VM, 2026-12-09 ~20:50–21:15 UTC, salvo nota. Nenhuma URL completa com token/assinatura, nenhum valor de credencial/chave/assinatura é reproduzido aqui — só host + padrão do path.

## Os 3 domínios: o mesmo addon, 2 versões

| Domínio | Manifest | Versão | Obs |
|---|---|---|---|
| `iracemaflix-addon.eu.cc` | 200, 6.125 B, 1,4 s | 1.2.0 | + catálogos GuiRepo |
| `iracemaaddon-gwh4ev3d.manus.space` | 200, 5.658 B, 1,7 s | 1.2.0 | sem GuiRepo |
| `6880ee460bc3-iracemaflix.baby-beamup.club` | 200, 4.931 B, 18,8 s (1º fetch 504) | 1.1.1 | mais antiga, sem GuiRepo |

- **id** `community.m3u.catalog.v140`, nome Iracemaflix, resources catalog+meta+stream, types movie+series+tv, `behaviorHints` sem config. Logo no Catbox.
- **idPrefixes** (iguais nos 3, exceto GuiRepo só no eu.cc): `m3u-`, `m3u-series-`, `xtream-`, `tt`, `iracematv_channel_`, `iracematv_event_`, `iracematv_embedtv_channel_`, `iracematv_embedtv_event_`, e só no eu.cc `iracematv_guirepo_channel_`, `iracematv_guirepo_event_`.
- **Diff eu.cc vs manus.space:** só os prefixos e os 2 catálogos GuiRepo (`iracematv_guirepo`, `iracematv_guirepo_events`). **Diff BeamUp v1.1.1 vs manus v1.2.0:** só versão, descrição ("sem categorias ou conteúdo adulto" na 1.1.1) e rótulos dos gêneros. Mesmos catálogos, mesmos prefixos.
- Catálogos (v1.2.0 eu.cc): `m3u-movies`, `m3u-series`, `m3u-tv`, `iracematv`, `iracematv_events`, `iracematv_upcoming`, `iracematv_all_events`, `iracematv_embedtv`, `iracematv_agenda`, `iracematv_guirepo`, `iracematv_guirepo_events` (só eu.cc), + 8 de ranking (TMDB: mais bem avaliados, populares, em alta — usam ids `tt`).

## O site (`iracemaflix.eu.cc`)

- Home 200, 76.114 B, PT-BR, Alpine.js + Tailwind. É um **frontend**: busca e catálogo via **TMDB direto do navegador** (chave embutida no JS — valor não reproduzido), posters em `image.tmdb.org`.
- TV ao vivo no site via **Rei dos Embeds** (`/api-proxy/reidosembeds/...`, canais e eventos) e **Multicanais** (`multicanais.red/api/real-games.php`). Mesmos upstreams já conhecidos: Rei dos Embeds fechado (segmentos 403), Multicanais fora do escopo de fonte.
- Mesmo host do addon 1 (eu.cc). O VOD do site vem do backend do addon — não é uma fonte separada a portar.

## Os catálogos: 100% Xtream

| Catálogo | Metas | Ids |
|---|---|---|
| `m3u-movies` | 5.000 | 100% `xtream-movie-source-clbtw-<n>` |
| `m3u-series` | 5.000 | 100% `xtream-series-source-clbtw-<n>` |
| `m3u-tv` | 2.358 | 100% `xtream-tv-source-clbtw-<n>` |
| `iracematv` | 268 | `iracematv_channel_*` (24H, abertos, etc.) |
| `iracematv_embedtv` | 100 | `iracematv_embedtv_channel_*` (A Fazenda 18, etc.) |
| `iracematv_guirepo` | **0** | `{"metas":[]}` — catálogo vazio no momento |
| `iracematv_events` | 7 | `iracematv_event_*` (jogos de futebol) |

Total "m3u": **12.358 itens, todos Xtream `source-clbtw`**. O "m3u" do id do addon é só o nome — por baixo é um catálogo Xtream.

## Streams provados

Pedidos nos endpoints dos próprios addons (o eu.cc é lento: ~25 s por stream de filme; o manus.space responde no mesmo tempo):

| Rota | Espelho | Resultado | Providers |
|---|---|---|---|
| Filme CdD `tt0317248` | eu.cc | 200, 2.368 B, 25,7 s — 4 streams | streamberry (R2), Myembed, PobreFlix TV, playerflix |
| Filme Matrix `tt0133093` | eu.cc | 200, 4.044 B, 22,4 s — 6 streams | streamberry (R2), Myembed, PobreFlix TV ×2, Embedmovies, playerflix |
| Filme CdD `tt0317248` | manus | 200, 1.231 B, 26,6 s — 2 streams | redecanais-deals, playerflix |
| Série BB 1x1 `tt0903747:1:1` | eu.cc | **502** "Application failed to respond" | — |
| Série BB 1x1 `tt0903747:1:1` | manus | 200, 3.095 B, 27,5 s — 4 streams | FSHD (→ My Embed), playerflix, redecanais-deals dub + leg |
| Filme `xtream-movie-source-clbtw-409480` | eu.cc | **502** | — |
| Filme `xtream-movie-source-clbtw-409480` | manus | 200, 14 B — **0 streams** | — |
| Canal `iracematv_channel_24h_chaves` | eu.cc | **502** | — |
| Canal `iracematv_channel_24h_chaves` | manus | 200, 587 B — 1 stream `error.txt` | (host `*.sv-nl-02-cloudfront-net.lat`) |
| Canal `iracematv_embedtv_channel_afazenda` | manus | 200, 314 B — 1 stream `error.txt` | (host `*.sv-nl-07-cloudfront-net.lat`) |
| Evento `iracematv_event_arsenal-x-real-madrid` | manus | 200, 14 B — **0 streams** | — |

- O eu.cc dá **502 nas rotas de série, xtream e TV** ("Application failed to respond") — o deploy eu.cc está instável; o manus.space resolve as mesmas rotas. Não é bloqueio de IP, é o servidor dele.
- **Os conjuntos de providers são estáveis por espelho** (re-pedido do CdD: eu.cc sempre os 4, manus sempre os 2) — não é flakiness, são **configurações de providers diferentes por deploy**. O mesmo addon em 3 lugares não resolve as mesmas fontes.

## As fontes

### 1. Xtream `source-clbtw` — NÃO PORTÁVEL (regra dura)

- É o catálogo inteiro: 12.358 itens `xtream-{movie,series,tv}-source-clbtw-<n>`. O prefixo `xtream-` está no manifest dos 3 domínios.
- **Atualmente resolve 0 streams**: o filme xtream pedido no manus voltou lista vazia. O upstream Xtream (`clbtw`) está morto/vazio no momento — irrelevante p/ o veredito, que é pela regra dura: catálogo e playback Xtream exigem credencial embutida, mesmo caso do meuvod. Ver `URLS-NUVIO-ANALISE.md` §1 e `BXSTREAM-BINGEBANG-ANALISE.md`.

### 2. "Streamberry" — bucket R2 público (`pub-85b...r2.dev`) — NÃO PORTÁVEL como fonte nova (duplicata do RedeCanaisBuilders)

- O provider chamado "streamberry" no Iracema resolve filmes por URL direta: `/filmes/<tmdb>.mp4` — e séries por `/series/<tmdb>/t<s>/e<e>.mp4` (com variante `-leg`). Testado da VM: **200 em 603, 278, 155, 13; 404 em 9999999** (id inexistente) — o bucket tem catálogo real por TMDB. HEAD 200, Range 206, MP4 válido.
- **Qualidade real é 720p, não 1080p**: ffprobe no CdD → H.264 1280×720 + AAC `por` + AAC `spa`; no Matrix → H.264 1280×544 + AAC `por` + `eng`. O rótulo "1080p" do addon mente. Série BB 1x1 → H.264 1280×720, AAC sem tag de idioma.
- **Por que não é fonte nova — provado byte a byte:** o 1º MB do `/filmes/598.mp4` do bucket público tem o **mesmo sha256** do 1º MB do arquivo assinado do redecanais-deals (`/cinevods/filmes/598.mp4`), e o mesmo p/ `/series/1396/t1/e1.mp4`. É **a mesma coleção** que o King Cine já tem via **RedeCanaisBuilders** (o provider `redecanaisbuilders.js` documenta o resolve p/ `...r2.cloudflarestorage.com/cinevods/...mp4` com assinatura). O bucket público é só um acesso sem assinatura aos mesmos arquivos.
- **Dono desconhecido:** busca na web pelo host do bucket não devolve nenhuma referência — não dá p/ atribuir a quem pertence. Pode ser espelho do próprio dono do Iracema (o caso "proxy do dono") ou da coleção Builders. Como duplicata, não importa: não traz nenhum título novo.
- Atenção p/ não confundir: este "streamberry" do Iracema **não é** a cadeia do Streamberry do King Cine (`streamberry.com.br` API + Byse, `providers/streamberry.js`) — é outro acesso, com o mesmo nome, aos arquivos da coleção Builders.
- Veredito: **NÃO PORTÁVEL como provider novo**. Nota, não pendência: se um dia o Davi quiser acesso sem assinatura à coleção Builders, o padrão de URL existe — mas isso seria um atalho de implementação, não um provider novo, e dependeria de um bucket anônimo.

### 3. RedeCanais-deals (R2 `cinevods` assinado) — JÁ NO ADDON

- BB 1x1 dub + leg e CdD 1080p (rótulo) via `0d3ee512ddb2064db8c1eafc41b678e9.r2.cloudflarestorage.com/cinevods/...` com presigned S3 (5 h de validade, assinado no servidor). Range 206 da VM (1 MB, MP4 válido; HEAD dá 403, GET funciona).
- É a mesma coleção do item 2, servida com assinatura — exatamente o que o RedeCanaisBuilders já faz. A assinatura é feita no servidor do Iracema (ou do upstream dele); sem o assinador não há como gerar URLs frescas. **Nada a portar: a coleção já está no King Cine.**

### 4. PobreFlix TV (`mxcontent.net`) — NÃO PORTÁVEL

- CdD e Matrix (dub; Matrix também leg) via MP4 assinado (`/v2/<id>.mp4?s=...&e=...&_t=...`, ~4 h). **HEAD 403 e Range 403 da VM, mesmo com UA de navegador + Referer** — o token parece ligado à sessão/IP. O mapa TMDB → URL assinada vive no backend do Iracema.
- Não é o PobreFlix Direct do King Cine (índice público no GitHub → MP4 direto): outro host, outro serviço, outra forma de acesso. Veredito: **NÃO PORTÁVEL — depende do assinador do dono e a entrega é bloqueada da VM**.

### 5. embedplayer2.xyz ("Myembed" / "playerflix" / "Embedmovies") — NÃO PORTÁVEL (já fechado)

- Os 3 rótulos são o **mesmo arquivo por título** (mesmo hash: CdD `432a8c...`, Matrix `a5e1bc...`), servido como `master.txt` ou `master.m3u8` com tokens md5 diferentes. O Iracema resolve `tt` → hash no backend dele — o índice é dele, não público.
- O host em si já está fechado (`EMBEDPLAYER2-INVESTIGACAO.md`, `URLS-NUVIO-ANALISE.md`): entrega funciona, sem índice título → hash. Nada muda aqui.

### 6. "My Embed" (`112234152.xyz`, via "FSHD") — NÃO PORTÁVEL (já fechado)

- BB 1x1 via o file host da leva 2 (`/player/hls/<hash>/master.txt`). Mesmo veredito de `URLS-NUVIO-ANALISE-2.md` §1: entrega funciona, **sem índice**. O rótulo "FSHD" no Iracema não é o FSHD do King Cine (Abyss) — é só o nome que o Iracema dá a esse file host.

### 7. TV ao vivo (`iracematv`, `embedtv`, eventos, GuiRepo) — NÃO PORTÁVEL (morto + upstreams já fechados)

- Canais devolvem **1 stream `error.txt`** (hosts `*.sv-nl-*-cloudfront-net.lat`) — morto no momento. Evento devolve **0 streams**. Catálogo GuiRepo **vazio** (`{"metas":[]}`).
- Os upstreams de TV por trás (Rei dos Embeds, Multicanais, EmbedTV) já estão fechados ou sem prova no projeto (`TV-AO-VIVO-ANALISE.md`). Nada a portar; a TV do Iracema não funciona nem no próprio addon agora.

### Observação: "Player Flix" ≠ WatchPlay desta vez

- Na leva 2, a URL copiada do "Player Flix" do Iracema era o host do WatchPlay (`vid7102402.hclod.qzz.io`, mesmo backend, provado pela página fresca). Nos endpoints do addon agora, o `playerflix` devolve **embedplayer2**. O provider "playerflix" parece ter fallback que varia por pedido/espelho — sem conclusão fechada; irrelevante p/ o veredito, porque o WatchPlay **já está no King Cine** de qualquer forma.

## Resposta à pergunta do Davi

**O Iracema usa Xtream sim — e usa o backend do dono também.** O catálogo inteiro (12.358 itens) é Xtream `source-clbtw`, e todo o resto (`tt` → R2, PobreFlix TV, embedplayer2, redecanais-deals, My Embed) é resolvido no servidor dele. A única coisa que parecia independente — o bucket R2 com URL direta por TMDB — é a coleção do RedeCanaisBuilders, já no King Cine. A hipótese de que o Iracema seria a exceção não se confirmou: ele é um agregador de Xtream + resolução do dono, como o resto.

## Melhor candidata a port: nenhuma

0 fontes novas. O R2 público é tecnicamente derivável, mas duplica o RedeCanaisBuilders — portá-lo não traria nenhum título a mais.

## Desenho do port

- Nenhum — nada portável. Não implementado, nada a desenhar.

## Prova que falta

- Nada muda os vereditos acima. O Xtream está morto no momento (0 streams), mas o fechamento é pela regra dura, não pela morte. A TV está morta (`error.txt` / vazio), mas os upstreams já estavam fechados. O bucket R2 é duplicata provada por hash, não por palpite.
