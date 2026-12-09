# URLs copiadas do Nuvio — análise 2 (2026-12-09)

## Veredito: 0 portáveis — 1 My Embed (sem índice), 1 WatchPlay (já no addon), 1 Xtream (credencial embutida, confirmação)

Segunda leva do método do Davi (copiar URL do Nuvio + origem). Desta vez
a origem veio junto: Iracema Flix (players "My Embed" e "Player Flix") e
BsCine. Ele mandou 3 URLs em 2026-12-09 ~17:41. Todas as probes abaixo
são da VM, 2026-12-09 20:42–20:45 UTC, salvo nota. Nenhuma URL completa
com token/assinatura é reproduzida aqui — só host + padrão do path.

## O que a origem revelou

A origem muda o jogo: a URL 2 ("Player Flix" do Iracema) é o **mesmo
backend do WatchPlay, já portado** — provado pela página fresca do
WatchPlay, que devolve o caminho idêntico. E a URL 3 (BsCine) é um
painel Xtream já fechado no BxStream. Só a URL 1 ("My Embed") é um host
novo — e também fecha, por falta de índice.

## Tabela-resumo

| # | Host | O que é | Da VM | Veredito |
|---|---|---|---|---|
| 1 | `112234152.xyz` ("My Embed", Iracema Flix) | File host HLS | master 200, variante 1080p 200, segmento 200 com Referer | NÃO PORTÁVEL — sem índice |
| 2 | `vid7102402.hclod.qzz.io` ("Player Flix", Iracema Flix) | WatchPlay | 410 Gone (token expirado); página fresca do WatchPlay devolve o mesmo caminho | JÁ NO ADDON (WatchPlay) |
| 3 | `rfc-infinite.top` (BsCine) | Painel Xtream | HEAD 200 (0 B); GET e Range 404 | NÃO PORTÁVEL — credencial Xtream embutida (confirmação) |

## 1. "My Embed" — `112234152.xyz` (URL 1) — NÃO PORTÁVEL

- **Entrega funciona da VM:** `GET /player/hls/<hash>/master.txt` →
  200 (880 B, `text/plain`) — o "master.txt" **é** um master HLS de
  verdade: 1 variante 1080p (`avc1.42001e,mp4a.40.2`) + playlist de
  I-frames. A variante (`/m3/<token>`) → 200 (50.652 B, media playlist
  VOD, 448 segmentos de 8 s ≈ 60 min, sem faixa de áudio separada).
  Os segmentos ficam noutro host, sob
  `/cdn/down/<mesmo-hash>/index.json/seg-N-v1-a1.jpg` — **403 sem
  Referer, 200 com Referer + UA de navegador** (1.558.520 B,
  `video/MP2T`, sync `0x47`). ffprobe no segmento: **H.264 1920×1080
  + AAC** (a faixa de áudio não traz tag de idioma — o áudio PT-BR
  não foi provado pelo arquivo, só pelo contexto do Iracema).
- **Por que não porta:** o hash da URL (32 hex) é opaco e não há
  índice público título→hash — a homepage do domínio devolve 200 com
  0 bytes (não há site, busca, catálogo ou API); o token do variant é
  base64 duplo, também opaco. É a mesma classe do embedplayer2: a
  entrega funciona, mas sem índice não há como resolver um TMDB em
  URL. **Não é o `myembed.biz`** (outro host, outro esquema — "My
  Embed" é só o rótulo do player no Iracema; o `myembed.biz` segue
  estacionado/gate de IP, ver `LEVA-5-SITES.md`).
- Veredito: **NÃO PORTÁVEL — sem índice**. Nenhuma prova muda isso,
  salvo aparecer um site/busca/API público do host.

## 2. "Player Flix" do Iracema = WatchPlay (URL 2) — JÁ NO ADDON

- A URL copiada (`/st/_s3_/t02/93405/s1e1/playlist.m3u8`, assinada)
  devolveu **410 Gone** (538 B) — o token `secure_link` de 10 min já
  tinha expirado na hora da probe (o `expires` estava ~4 min no
  passado). O header `Access-Control-Allow-Origin:
  https://v2.watchplay.shop` já denunciava a origem.
- **Prova de que é o mesmo backend:** a página fresca do WatchPlay
  para o mesmo título/episódio (`/tvshow/93405/1/1/`, 200, 2.654 B,
  título "Round 6 (2021) - T1:E1 - Batatinha frita 1, 2, 3",
  `MyPlayerAudio="Dublado"`) embute a URL com o **caminho idêntico**
  (`/st/_s3_/t02/93405/s1e1/playlist.m3u8`, token fresco com
  `expires` ~10 min à frente). O bucket `t02` é o mesmo nos dois.
  Ou seja: o "Player Flix" do Iracema resolve pelo **próprio
  WatchPlay** — mesmo backend, não só um CDN compartilhado.
- **Nada a portar:** o provider WatchPlay do King Cine
  (`providers/watchplay.js`) já resolve Round 6 S1E1 fresco a cada
  request, pelo mesmo caminho. Uma URL fresca copiada do Iracema
  tocaria — mas já é o provider que existe.
- Resposta à pergunta da leva anterior: o `hclod.qzz.io` é o host de
  vídeo do WatchPlay; outros emissores (aqui, o Iracema) podem
  resolver por ele, mas a fonte continua sendo o WatchPlay.

## 3. BsCine — `rfc-infinite.top` (URL 3) — NÃO PORTÁVEL (confirmação)

- `HEAD /movie/<a>/<b>/<id>.mp4` → 200 com `Content-Length: 0`;
  GET sem Range e Range → **404** (546 B, página nginx). O arquivo
  não existe mais (ou a credencial rotacionou) — irrelevante p/ o
  veredito.
- O padrão `/movie/<user>/<pass>/<id>.mp4` é o formato direto do
  Xtream Codes, e o `rfc-infinite.top` **já estava confirmado como
  painel Xtream** no `BXSTREAM-BINGEBANG-ANALISE.md` (linha 49:
  Xtream `/series|movie/<user>/<pass>/<id>.mp4`, PT-BR dublado) e na
  LISTA §3 (um dos 10 painéis do BxStream). O BsCine é só mais um
  emissor que agrega painéis Xtream — como o BxStream.
- Veredito: **NÃO PORTÁVEL — credencial Xtream embutida (regra
  dura)**. Confirmação via URL copiada; nada muda na LISTA (o painel
  já estava lá).

## Emissores

- **Iracema Flix:** agrega o WatchPlay ("Player Flix") e o file host
  "My Embed" — nenhuma fonte própria portável. Não é um site com
  índice próprio a portar; é um agregador dos dois hosts acima.
- **BsCine:** agrega painéis Xtream — nenhuma fonte própria portável.

## Melhor candidata a port: nenhuma

0 de 3 (0 de 11 no total das duas levas). A origem ajudou: sem ela, a
URL 2 pareceria só "mais um 410 do WatchPlay"; com ela, ficou provado
que o Iracema resolve pelo WatchPlay.

## O que falta provar

- Nada muda os vereditos acima. P/ referência futura, o áudio da URL 1
  ("My Embed") não foi provado pelo arquivo (sem tag de idioma) — só
  o contexto do Iracema sugere PT-BR; irrelevante, pois o host fecha
  por falta de índice.

## Desenho do port

- Nenhum — nada portável. Não implementado, nada a desenhar.
