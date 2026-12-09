# URLs copiadas do Nuvio — análise (2026-12-09)

## Veredito: 0 portáveis — 3 Xtream (credencial embutida), 1 embedplayer2 (sem índice), 1 Vimeos (sem índice + entrega bloqueada), 1 Kydra (privada), 2 WatchPlay (já no addon)

Ideia do Davi: no Nuvio dá p/ copiar as URLs dos conteúdos; com a URL,
analisar o site e ver se vira provider. Ele mandou 8 URLs em 2026-12-09
~17:17. A origem (de qual addon/título veio cada URL) não foi informada
— exceto a URL 8, que é da biblioteca do Kydra já analisada. Todas as
probes abaixo são da VM, 2026-12-09 20:18–20:20 UTC, salvo nota.

## O método — o que a URL entrega e o que não entrega

- **Entrega:** host final, player, padrões, qualidade e áudio reais.
- **Não entrega:** o mapa título→URL. Quem emite a URL é o addon/site de
  origem; a URL final é o **fim** da cadeia, não o começo. Sem o emissor,
  só dá p/ identificar o host — e a portabilidade depende de existir um
  índice público (busca/catálogo/API) que resolva título→URL.
- **Resultado do teste do método:** 8 URLs → 6 hosts identificados; 2 já
  conhecidos e fechados, 1 já no addon, 3 Xtream, 1 novo fechado. O método
  funciona p/ identificar (foi assim que o Fênix apareceu no Kydra e o
  Xtream aparece aqui); a portabilidade é que depende do índice.

## Tabela-resumo

| # | Host | O que é | Da VM | Veredito |
|---|---|---|---|---|
| 1 | `novomundo.live` → `cdn.jucabala.lat` | Painel Xtream/XUI.one | HEAD 200 → 302 → 206 MP4, HEVC 3832×1600, AAC `por` | NÃO PORTÁVEL — credencial Xtream embutida |
| 2 | `embedplayer2.xyz` | File host FirePlayer | master 200, variantes 360p + 720p | NÃO PORTÁVEL — sem índice (confirmação) |
| 3 e 6 | `vid7102402.hclod.qzz.io` | Host de vídeo do WatchPlay | 410 Gone (tokens expirados) | JÁ NO ADDON (WatchPlay) |
| 4 | `afg154.life` | Painel Xtream (mesmo padrão) | 403 Cloudflare | NÃO PORTÁVEL — credencial Xtream embutida |
| 5 | `sitiomacaco.com` | Painel Xtream (mesmo padrão) | 403 nginx (404 com Referer, 1x) | NÃO PORTÁVEL — credencial Xtream embutida |
| 7 | `p7.vimeos.zip` / `vimeos.net` | File host Vimeos | 403 nginx mesmo com Referer + UA | NÃO PORTÁVEL — sem índice + entrega bloqueada |
| 8 | `gb.aiphotoalbum1.com` | Biblioteca privada do Kydra | master 200, 3840×1604, áudio `pt`; variante 200 | NÃO PORTÁVEL — privada, IDs opacos (confirmação) |

## 1. Família Xtream `/movie/` (URLs 1, 4, 5) — NÃO PORTÁVEL

- **Padrão:** `http://<host>/movie/<user>/<pass>/<id>.mp4` — o formato
  direto do Xtream Codes (usuário e senha no path). Os valores NÃO são
  reproduzidos aqui: são credenciais de terceiros.
- **URL 1 — `novomundo.live`:** HEAD 200 `video/mp4`; Range → 302 →
  `cdn.jucabala.lat/movie/play/<uuid>/<id>.mp4` → 206, `ftyp isom`,
  `moov` no início; ffprobe no arquivo final: **HEVC 3832×1600**, AAC
  `language=por` + faixa de dados `eng` (legenda provável). O 302 é
  determinístico (mesmo destino em 2 requests). A homepage do domínio é
  só a página padrão do nginx — não há site.
- **Prova de que é Xtream:** o `BXSTREAM-BINGEBANG-ANALISE.md` já tinha
  o `novomundo.live` como painel Xtream/XUI.one — `player_api.php` com a
  credencial observada respondeu `auth:1`, `status:Active`,
  `max_connections:3` — e a mesma rota final `cdn.jucabala.lat`. As URLs
  4 e 5 têm o padrão idêntico (dois segmentos + id numérico `.mp4`):
  painéis Xtream pelo padrão.
- **URL 4 — `afg154.life`:** 403 Cloudflare (4.555 bytes, página de
  bloqueio) com e sem UA de navegador + Referer.
- **URL 5 — `sitiomacaco.com`:** 403 nginx (146 bytes) sem Referer; com
  Referer devolveu 404 uma vez e 403 nas demais — anomalia registrada,
  irrelevante p/ o veredito.
- **O 403 da VM não é o motivo do fechamento:** as duas tocavam no
  celular do Davi — o bloqueio é artefato de datacenter. O motivo é a
  regra dura: usar essas URLs no addon seria embutir credencial Xtream
  de terceiros no repo público (mesmo caso do meuvod, Fidalgo TV,
  BxStream). Não há "site público raspável" por trás: o catálogo é o
  interno do painel e só é consultável com a credencial.

## 2. `embedplayer2.xyz` (URL 2) — NÃO PORTÁVEL (confirmação)

- Master 200 (1.147 bytes), FirePlayer, **2 variantes: 360p (276 kbps)
  e 720p (2 Mbps)**, áudio muxado (sem faixa `TYPE=AUDIO` separada desta
  vez; no BB 1x1 era 1 variante 720p + faixa de áudio). O hash é novo,
  diferente do hash conhecido do BB 1x1 — o host segue servindo títulos
  novos.
- Veredito mantido do `EMBEDPLAYER2-INVESTIGACAO.md`: a entrega funciona,
  mas **não há índice público título→hash** e o hash não é derivável de
  TMDB/IMDb/título. A URL copiada confirma o host vivo; não abre
  portabilidade.

## 3. `hclod.qzz.io` (URLs 3 e 6) — JÁ NO ADDON (WatchPlay)

- Mesmo vídeo, mesmo host
  (`vid7102402.hclod.qzz.io/st/_s3_/v12/<id>/playlist.m3u8`), dois tokens
  diferentes → **410 Gone nos dois, corpo idêntico**. Os `expires` já
  estavam no passado na hora da probe — assinatura nginx `secure_link`
  (md5 + expires, 10 min, segredo do servidor), documentada em
  `providers/watchplay.js`.
- O host é o host de vídeo do provider **WatchPlay, já portado no King
  Cine**: o `WATCHPLAY-INVESTIGACAO.md` e o `ADDONS-ANALISE.md` mostram
  o mesmo `vid7102402.hclod.qzz.io/st/_s3_/v01/598/playlist.m3u8` (CdD)
  e `/t10/1396/s1e1/` (BB 1x1). A página do WatchPlay entrega a URL
  fresca a cada request (com cookie de sessão); o provider re-resolve
  sem cache.
- **Nada a portar:** as URLs copiadas SÃO streams do WatchPlay com
  tokens expirados. Uma URL fresca copiada do WatchPlay toca — mas já é
  o provider que existe.

## 4. Vimeos (URL 7) — NÃO PORTÁVEL

- URL: HLS assinado
  `p7.vimeos.zip/hls2/pg/.../.urlset/master.m3u8` com params de
  assinatura — o mesmo padrão do `hls_direct` da API pública do Vimeos
  (`vimeos.net/api.html`, lida 2026-12-09).
- Da VM: **403 nginx (146 bytes)** sem nada, com UA de navegador +
  Referer `vimeos.net/` e com UA — igual. Assinatura ligada à sessão/IP
  de quem gerou (o celular do Davi); o FAQ do Vimeos diz que hotlinking
  não é permitido.
- O que é o Vimeos: file host (família XStreamVideo/xvs) com API
  pública, mas **tudo exige chave de conta** (`key`): subir, listar
  (com filtro por título — mas só nos arquivos DA CONTA), info e
  `direct_link`. Não há busca pública título→file_code sem conta; o
  file_code é opaco. Embed: `vimeos.net/embed-<code>.html`.
- Por que não porta: (1) sem índice público; (2) a entrega bloqueia o
  servidor (403); (3) a API exige chave de conta. Uma probe no BeamUp
  só testaria a entrega, não a portabilidade — e a entrega provavelmente
  também falharia (assinatura por IP). Listas VIP de terceiros que
  mapeiam TMDB→embed Vimeos existem, mas são curadoria de terceiros,
  não índice público — não é caminho de port.

## 5. Biblioteca do Kydra (URL 8) — NÃO PORTÁVEL (confirmação)

- Master 200 (287 bytes): 1 variante **3840×1604** + áudio
  `LANGUAGE="pt"`; variante 200 (71.888 bytes, segmentos de 4 s).
  Mesmo padrão `/pirate/<md5>/2160p/pt_audio_1.m3u8` do
  `KYDRA-ANALISE.md`, com md5 diferente do Shawshank — outro título,
  mesma biblioteca.
- Veredito mantido: IDs opacos, não deriváveis de TMDB/IMDb; o mapa
  título→URL só existe no backend fechado do Kydra. A URL copiada
  confirma a biblioteca viva e aberta; não abre portabilidade.

## Melhor candidata a port: nenhuma

0 de 8. O lote confirma o método (identificar a fonte pela URL funciona
— vide o Fênix no Kydra e o Xtream aqui), mas nenhuma das 6 fontes vira
provider: 3 por credencial embutida, 2 sem índice, 1 já no addon.

## O que falta provar

- Nada muda os vereditos acima. P/ referência futura, ajuda o Davi
  dizer de qual addon/título veio cada URL copiada — a origem identifica
  o site que emite a URL (o começo da cadeia), e um dia pode revelar um
  emissor portável que a URL final sozinha não mostra.
- Se o Davi copiar uma URL fresca do hclod (WatchPlay), ela vai tocar —
  mas já é o provider WatchPlay.

## Desenho do port

- Nenhum — nada portável. Não implementado, nada a desenhar.
