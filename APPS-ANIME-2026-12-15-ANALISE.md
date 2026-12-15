# Apps/site de anime — análise 2026-12-15

Itens: Super Animes 1.0.90, Play Animes TV 1.0.1055, Homura Animes 1.0.1092,
Homura Play 1.0.1090, HakaiAnimes 1.2.3, tomato 1.6.1, betteranime.lol.
Método: skill de triagem; cadeia título→mídia provada da VM sem login quando
possível, títulos-controle Demon Slayer T1E1 / Jujutsu Kaisen T1E1 / One Piece.
Sem conta criada, sem credencial reproduzida, sem commit, sem probe na Render.
Contexto: ativos AnimesOnline/Otakulogia/Animy/AnimeZeY; AniZone/AnimeFire
403 datacenter estacionados.

## Placar

**1 base nova forte (Homura, via 4 itens), 1 geo-BR (Super Animes),
1 pendente probe/celular (BetterAnime), 1 fechado (Tomato).**

| Item | Veredito |
|---|---|
| Homura Play / Homura Animes / Play Animes TV | Mesma API/base; cadeia provada, condicional a exceção do Bearer embutido + probe Render/cross-IP |
| HakaiAnimes | Mesma base Homura por API própria cifrada; condicional a exceção da chave AES embutida + probe |
| Super Animes | Não portável na Render (geo-BR no detalhe/episódios); gaveta host BR, mídia 1080p |
| betteranime.lol | Pendente probe Render + play celular (mídia Blogger/googlevideo assinada c/ IP) |
| tomato | Fechado: conta obrigatória, sem guest; JWT legacy do plugin em extinção |

## A base Homura (4 dos 7 itens são a mesma fonte)

Homura Animes (`com.homuraanimes.clientapp` 1.0.1092), Homura Play
(`com.goyabu.appclient` 1.0.1090, mesmo codebase Dart `homura_animes`) e
Play Animes TV (`com.play_animes_tv.appclient` 1.0.1055, Homura
Entertainment) falam com a mesma API `animes-api-v6.homura.online`.
HakaiAnimes (`com.hakai.hakai_animes` 1.2.3) tem API própria em IP puro
http, mas os IDs de catálogo, o CDN de mídia
(`cdn-hmr-stream.hmr-cdn-768920.com/s2/{id}.mp4?expires=&signature=`) e os
arquivos são os mesmos da base Homura/Goyabu — front próprio sobre a base
que o plugin não alcança (403 datacenter). **Um provider só, não quatro.**

### Catálogo (provado)

- ~8,5 mil títulos (Homura: 8.528; Hakai: 9.747 entradas dub/leg separadas,
  8.534 títulos por nome+ano), anime/donghua + **dorama (820)** no Homura;
  Hakai também tem mangá (fora de escopo).
- Dub/leg explícito: `has_dubbed`, listas `subbed`/`dubbed` separadas
  (Hakai: campo `dubbed` 0/1, 1.353 dub / 8.394 leg; par dub↔leg via
  `/anime/alternative/{id}`).
- Temporada/arco = entrada separada; One Piece numeração absoluta
  (leg até ~1180, dub até ~891). Risco arco×TMDB igual aos providers atuais.
- Busca: Homura baixa lista inteira e filtra local (3,30 MB cru / 597 KB
  gzip — índice singleton TTL longo estilo LikePlay). Hakai busca server-side
  só por nome romanizado (`Demon Slayer` → `[]`, `Kimetsu` acha), teto 30.

### Cadeia provada da VM, sem conta

Demon Slayer T1, Jujutsu Kaisen T1 e One Piece, dub+leg, nos dois fronts:
busca/lista → episódios → stream assinado → **MP4 direto Range 206 sem
Referer/Origin**, assinatura ~4 h (resolver fresco, cache bem abaixo).
**Qualidade real 1280×720 H.264 + AAC** (ffprobe/moov nos arquivos dos dois
fronts); legendado hardsub presumido (sem faixa de legenda), áudio `und` —
rótulo dub/leg pelo campo explícito. Dorama amostrado (Mouse) também 206.
UA `python-urllib` toma Cloudflare 403/1010 no CDN; UA de player passa.

### O gate — reconciliado entre os itens

- Sem header: rotas de conteúdo da API Homura = 403; `/country-check` da VM
  (US) = `{"available":false}` e o app diz gratuito "somente no Brasil".
- **Com o Bearer estático embutido no Dart, API e mídia respondem 200/206 da
  VM US** — o geo é gate do app, não da API neste IP. Não há endpoint que
  emita esse token; ele nasce no app. (As análises isoladas de Homura Animes
  e Play Animes TV, sem usar o token, pararam no 403 e levantaram geo×chave;
  o Homura Play resolve: é a chave.)
- Hakai não pede header de auth, mas **toda resposta vem cifrada
  AES-256-CBC com chave compartilhada embutida no APK**; API em IP puro
  http, servidor único lento (~1–3 s).
- Ou seja: **as duas portas exigem material embutido** — Bearer (Homura) ou
  chave AES (Hakai). Portar = exceção explícita do Davi, modelo
  Carnaval/GoodVideos (assina como o app oficial, revogável por rotação).
  Rota Homura é a melhor: lista gzip menor, dorama junto, sem depender de
  IP puro; Hakai fica como reserva se o Bearer rotacionar.

### Riscos restantes

1. Assinatura da mídia × IP: não provado cross-IP (VM resolveu e baixou).
   Se for IP-bound ao Render, sem proxy fecha.
2. Render pode tomar 403 na API (IP AWS ≠ VM) — só probe decide.
3. Ganho é cobertura (8,5 mil títulos, 1.234 com dublado, One Piece dub
   891, dorama 820), não qualidade: teto 720p igual a
   AnimesOnline/Otakulogia/Animy, abaixo do AnimeZeY. Dorama pediria gate
   de idioma próprio (hoje anime só roda p/ original japonês).

### Teste que decide

Com go do Davi na exceção do Bearer: probe temporário na Render resolvendo
Demon Slayer T1E1 dub+leg e One Piece E1 dub; Range da VM (IP ≠ resolvedor)
+ play no celular; remover rota, 404. Cross-IP + celular OK → portar
provider anime/dorama 720p dub+leg. IP-bound → fecha; 403 só na Render →
gaveta host futuro. Sem exceção → fechado por credencial embutida.

## Super Animes 1.0.90 — geo-BR, gaveta host BR

`com.kami.flix.animes`, Flutter, fonte `animestvs.org` (mesma do plugin
SuperAnimes; não duplica os ativos). Catálogo aberto da VM sem login:
1.291 dublados + 7.313 legendados, dub/leg explícito, busca por título
japonês exato (Kimetsu/Jujutsu/One Piece dub+leg achados). Mídia de
recentes: MP4 direto `cdn.animestvs.org` sem token, Range 206 sem Referer,
**1920×1080 real** nas amostras dubladas.
Bloqueio observado na cadeia: detalhe/episódios no worker
`bitter-grass-8236.denilsonfernandes21999.workers.dev` e em
`api.animestvs.org` = **403 "Acesso restrito ao Brasil"** — geo-BR no host
real, não bot check genérico (catálogo/mídia do mesmo domínio abrem).
Render US cai igual. Mapa episódio→mídia dos controles não provado ponta a
ponta (só via recentes). Teste: Termux IP BR sem login nos endpoints de
temporadas/episódios do Kimetsu (id 530); JSON sem conta → entra na lista
"host BR destrava" (com Supercine/SeeYou); pedir Bearer/login → fecha.

## betteranime.lol — pendente probe + celular

WordPress tema `animesdigital` (família do provider do plugin, hosts
próprios), sem login. Anime dub/leg separados, filmes, dorama, tokusatsu;
busca só romaji ("Kimetsu" 14 entradas, "Demon Slayer" vazio).
Cadeia provada na VM pelo "Player 2": busca → episódio → segmento base64 =
post Blogspot → `blogger.com/video.g` → googlevideo itag 22 → **206 MP4
720p real sem Referer** (Kimetsu Dub E1, Jujutsu Leg E1, OP 1180).
"Player FHD" (`api.anivideo.net`) quebrado: 403 DOMAIN_NOT_ALLOWED p/ o
próprio site — ignorar. Kimetsu legendado usa segmento opaco não-base64.
Riscos: mídia googlevideo assinada com `ip` nos parâmetros (expire ~8 h) —
mesmo motivo do servidor Blogger do AnimesOnline fora; cross-IP não
provado. Cloudflare sensível a bot (UA/Referer errados = challenge; ritmo
lento + UA Chrome passa) — IP Render desconhecido. Duplicata parcial de
família de mídia (Blogger) do AnimesOnline; ganho seria entradas dubladas
próprias 720p.
Teste: probe Render só Player 2 (Kimetsu Dub E1, Jujutsu Leg E1) + Davi
tocar no Nuvio. Toca cross-IP e busca passa → portável 720p dub+leg;
403 googlevideo no celular → mídia presa a IP, fecha; challenge na Render
→ estaciona com AniZone/AnimeFire.

## tomato 1.6.1 — fechado (conta obrigatória)

`com.tomatos.clientapp`, oficial TomatoAnimes, mesmos hosts do plugin
(`prod-api.tomatoanimes.com`, `edge.betomato.com`), mas auth nova: ponte
nativa injeta Bearer de sessão, estados sem guest/anônimo, refresh com
assinatura nativa por sessão, challenge no stream. Da VM sem credencial:
busca/detalhe/episódios/stream dos 3 controles = 403 `authentication
failed` nos dois hosts; categoria pública 200 (não é gate datacenter).
JWT embutido do plugin é "legacy" em extinção (`legacy_token_disabled` +
migrate) — o 0/15 antigo virou 0/3 por motivo pior; AniList segue 403 da VM
e é irrelevante. Só entraria com conta embutida/compartilhada — fora da
regra e nem como exceção (assinatura por sessão, não chave estática).
Reabre só se: app tocar deslogado no celular, surgir endpoint guest, ou API
abrir busca/stream sem Authorization.

## Probes na Render (2026-12-15, exceção Homura aprovada pelo Davi)

Rota temporária `/_probe-anime` (commits 25c42d9/b374b92), removida
(e7357a5 + delete lib/probe-anime.js 0fabc49), 404 verificado,
manifest 0.9.59 saudável, /proxy 404. Bearer não reproduzido.

**Homura: PASSOU TUDO.** Do IP da Render: episódios Kimetsu
(sub 26/dub 26), Jujutsu (24/24) e Mouse dorama (sub 20) 200 em
~100–500 ms; stream assinado 200; Range 206 sem Referer nos 5
(dub+leg+dorama). **Cross-IP provado**: URL gerada na Render
Range 206 da VM (IP diferente) nos 5 — assinatura não é IP-bound.
Desenho do porte: índice `/v3/anime/list` singleton lazy TTL longo
(597 KB gzip, estilo LikePlay), casamento nome romaji+alternativo/
ano, episódios subbed/dubbed explícitos, `/episode/stream/{id}`
fresco, cache resultado curto (assinatura ~4 h), 720p dub+leg,
gate anime (original ja) + dorama (ko/zh/ja/th) — dorama junto
sem provider novo. Risco: rotação do Bearer (reserva Hakai AES),
arco×TMDB, One Piece absoluto.

**betteranime: PASSOU com ressalva.** Busca/anime/episódio 200 sem
challenge do IP da Render (1,7–3,4 s busca; páginas 65–72 KB).
Kimetsu dub E1 ponta a ponta: player2 base64 → post Blogspot →
video.g → googlevideo itag 22 → Range 206 na Render **e cross-IP
da VM 206** (parâmetro ip não prende na prática). Ressalva:
**Blogspot 429 intermitente do IP da Render** (rodada 1: 2/2;
rodada 2: 1/2 — Jujutsu leg quebrou aí nas duas). Desenho se
portar: busca romaji, slug dub/leg separados, episódio por texto
"Episódio N", player2 base64→Blogspot (índice = episódio-1),
tokens do post em cache longo (post é estático), video.g fresco,
itag 22 720p; breaker/cache p/ 429 do Blogspot; custo ~150 KB/
título frio. Ganho vs Homura é marginal (mesmo teto 720p, cadeia
mais frágil e lenta) — portar só se Davi quiser redundância anime.

## Porte v0.9.60 (2026-12-15, go Davi)

Homura + BetterAnime portados. Homura: índice singleton TTL 6h
ETag/304, UA Dart é gate junto do Bearer (exceção aprovada),
casamento frase completa + marcadores de temporada/arco,
episódios cache 1h, stream fresco, host pinado, TTL resultado
60min. BetterAnime: busca romaji, dub pelo sufixo do título,
Player2→Blogspot tokens cache 24h→video.g fresco itag22;
**URL googlevideo presa ao UA do video.g** (headers próprios
na stream; AOTV não toca até fix proxyHeaders), breaker 429
Blogspot, caches busca/episódios 6h. Gates: Homura ja/ko/zh/th,
BetterAnime ja.

## Correção qualidade Homura v0.9.61 (2026-12-15, Davi no celular)

Davi: tudo marcava 720p, maioria é 1080p (ex. Gachiakuta T1E1
dublado). Conferido: a API Homura **não declara qualidade** em
nenhuma rota (lista/episódios/stream, campo a campo). O teto
720p da análise veio das amostras antigas — Kimetsu, Jujutsu e
Round 6 E1 dub+leg são mesmo 1280×720 (ffprobe). Títulos
recentes são majoritariamente 1920×1080 e mistura por faixa:
Gachiakuta E1 dub 1080p/leg 720p; amostra de 10 recentes
(2025/2026, mais vistos) + dorama: 17/21 faixas 1080p, resto
720p (incl. BLEACH TYBW dub 720p/leg 1080p).

Correção: qualidade **medida por episódio** via probe MP4
barato — Range 0–4095 acha o moov (faststart ou fim do mdat),
percorre filhos do moov pelos tamanhos de header pulando o
trak de áudio (~140 KB+ de tabelas) e lê 2 KB do trak de vídeo
p/ o stsd (avc1 width/height; tkhd fallback, zerado nos
arquivos antigos). Custo medido: 2 requests, 6–8 KB/episódio,
cache probecache 24h por episodeId. Falha do probe = cartão
sem qualidade (nunca chutar). Rótulo fixo 720p removido.
