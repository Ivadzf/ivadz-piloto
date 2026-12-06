# O que dá para portar ao King Cine — e o que é preciso para portar

Data: 2026-12-06 · Síntese de todas as investigações em `~/workspace/nuvio-addon-pilot/`.
O King Cine hoje tem 11 providers (MovieBox, PrimeFlix, WatchPlay, BRFlix, Kairou,
CineAgora, EmbedMovies, RedeFlix, FSHD, FilmeFlix, Pomfy), v0.8.0 no ar. Regra do Davi: portar só poucos
providers bons, NÃO os 48 — portar só as fontes, não os addons.

## 1. Dá para portar (prova ponta a ponta, falta só o "vai" do Davi)

| Provider | O que traz de novo | Prova | O que falta para portar |
|---|---|---|
| **FSHD — séries e filmes** (via Vizer, `fshd.link`) | Séries 720p Dublado/Legendado + filmes via Abyss (MP4 720p), fonte nova | Séries: BB 1x1 provado (`master.txt` #EXTM3U 720p). Filmes: **probe no BeamUp 2026-12-06 20:27 UTC — 3 de 3 casos com 206 e MP4 válido** (A Odisseia rota direta, CdD via FilmeFlix legacy e `fristDatas`; decrypt AES-256-CTR confirmado no servidor) | **APROVADO pelo Davi 2026-12-06 — em implementação (v0.5.0)**. Séries pelo fluxo FSHD (fresco por request, fora do cache); filmes pelo decrypt Abyss nas rotas direta/`fristDatas` (a legacy também passou no BeamUp, mas a direta é a preferida). |
| **TopFlix** (`topflix.actor`, NÃO é o `topflix2.cyou` encerrado) | API JSON direta, CdD 720p, BB dublado 360p, DUB+LEG | CdD 720p provado (777 segmentos, filme completo); BB dub 360p provado | **Reversão explícita do Davi**: o NÃO PODE cita "SuperFlixAPI/TopFlix" — o site é outro, mas o nome é o mesmo. Depois: implementação (busca → `itemId` → JSON do CDN → `video_url`), fresco por request (URL assinada expira em ~3 h), retry nos 502 intermitentes. Qualidade varia por título (CdD 720p, BB 360p). |

## 2. Depende de um teste antes de decidir

| Provider / frente | Estado | O que falta |
|---|---|---|
| **Abyss — filmes do FSHD** (e FilmeFlix/UltraCineTV) | ~~Cifra resolvida, fetch pendente~~ → **DESTRAVADO 2026-12-06**: probe no BeamUp, 3 de 3 casos com 206 e MP4 válido. Ver §1 (FSHD). | — (resolvido; rota `/_probe-abyss` removida, commit `d5dabfd`) |
| **Seekee** (Cuevana/Onfilom) | Cadeia completa resolvida em Node (busca assinada reimplementada, espelhos 200), mas a mídia dá **403 Akamai da VM**. Fonte nova. | **Prova no celular do Davi ou no BeamUp**: se o 403 for gate de IP, morre; se tocar de lá, vira portável. |
| **UltraCineTV** (Abyss) | Parcial: BB 1x1 dublado 360p provado, mas só 1 de 6 fetches tocou da VM; Byse com PoW 16 resolvido em ~0,5 s em Node → 1080p HLS, mas o master deu 404 no CDN. Bug no plugin: episódios não resolvem como o código está. | Não portar como está — o trabalho do Abyss (§2, acima) cobre este provider; reavaliar depois do probe. |
| **FilmeFlix** (Abyss) | **PORTADO na v0.7.0** (2026-12-06): provider `providers/filmeflix.js` (filmes só; séries sem prova). CdD 720p Dublado provado (proxy mp4: HEAD 200, Range 0-99 com `ftyp` real; legacy 403 da VM -> fallback p/ `.fd` com decrypt). BB fora do catálogo. | — (portado; host `filmeflix.boats`, verificado ao vivo). Vale como redundância do FSHD e por títulos que o FSHD não tem. |
| **Pomfy** (`pomfy.my`, player Byse) | **PORTADO na v0.8.0** (2026-12-06): provider `providers/pomfy.js` + `lib/byse.js` (filmes + séries 1080p PT, áudio + legenda). CdD 1080p Original, BB 1x1/1x2 e Dexter T2E3 1080p Dublado provados; HLS pelo proxy do addon (`/proxy/pomfy/hls/*`); fresco por request (master com 15 min de vida). | — (portado; Davi liberou 2026-12-06 19:42, revertendo o "não porta agora"). Risco: se o PoW voltar a 16, estoura o timeout (18–87 s medidos). Playback no celular ainda por provar. |

## 3. Não portar (fechado, com o motivo)

| Site / provider | Motivo (uma linha) |
|---|---|
| **RedeCanais** (TV e VOD) | Espelhos com challenge do Cloudflare; **probe no BeamUp provou que o IP do servidor não passa** (403 challenge / timeout). As 2 rotas (DooPlayer e Vulgata/sessão) morrem no mesmo muro. |
| **Netcine** (`netcine.bid`, player `zorel`) | Player só serve vídeo para IP móvel/residencial; **probe no BeamUp: 200 com 0 bytes**. Gate de IP provado. |
| **SeuSeriaDoTV** (`myembed.biz` / `embedmovies.org`) | Único player é o `myembed.biz`, com **gate por IP** (serve o player para IP móvel, página estacionada para datacenter). Não é duplicata do provider EmbedMovies (backends diferentes), mas inalcançável do servidor. |
| **RedeToons** | **Login obrigatório** para assistir (confirmado pelo Davi no celular, 2026-11-10) — criar conta = embutir credencial, barrado. |
| **RedeMovies** | Playback exige login (401 "Faça login para assistir") — mesmo bloqueio. |
| **HypeTV BR** | Cliente Xtream com **Turnstile obrigatório** + listas/credenciais escondidas no servidor. |
| **SuperflixAPI / TopFlix antigo / WarezCDN** | SuperflixAPI é só iframe (sem endpoint de vídeo); TopFlix antigo trava em 419; WarezCDN 403 WAF + HLS `IP_LOCKED` + sem índice título → ID. Encerrado. |
| **Superstream** | Morto — upstream único `auth.dnskode.com` sumiu do DNS. Só o autor ressuscita. |
| **embedplayer2.xyz** | Entrega o vídeo (720p), mas **não há índice público título → hash**; backends recusam. |
| **Rivo** | Retorna stream (corrigido pelo teste do Davi), mas **todo o conteúdo é em inglês** — fora da regra PT-only. |
| **Streamverde** | Só lista os players que o repo já tem (nada de novo) e só abre disfarçado de robô do Google. |
| **Overflix** | Catálogo OK, mas Byse com PoW 16 (18–87 s, estoura os 30 s), MixDrop/DoodStream 403. |
| **NoveFlix** | Site mudou de tema, 0 episódios; só novelas. |
| **PobreFlixTV** | Plenoflu/VaiQueCol/SuperFlix/Warez todos 403; resto é WebView. |
| **BluDVPlay2** | Site 403 WAF, `mgeb.lat` morto, `embedplayapi.top` em challenge. |
| **ReiDosEmbeds** | JS ofuscado, só TV ao vivo. |
| **Vizer (plugin do GuiRepo)** | Usa `vizer.courses` (403 em tudo) — não é o `vizer.love`/FSHD investigado. |
| **ComandoPlay** | Funciona parcialmente (série 720p provada), mas é **duplicata** (BrStream = CineAgora, FirePlayer = EmbedMovies). |
| **BRFlix / CineAgora / Kairou (do GuiRepo)** | Duplicatas confirmadas do que o King Cine já tem. |

## 4. Ordem sugerida (quando o Davi liberar)

1. **Probe do Abyss no BeamUp** — 1 deploy temporário, decide de uma vez os filmes
   do FSHD + FilmeFlix + UltraCineTV.
2. **TopFlix** — se ele reverter o NÃO PODE (é outro site, mesmo nome).
3. **Pomfy** — PORTADO na v0.8.0 (2026-12-06); **FSHD-séries** — no ar desde a v0.5.0.
4. **Seekee** — só depois da prova no celular/BeamUp.

## 5. Pendências do Davi (fora desta lista)

- Decidir o caminho do fix do AOTV (texto para a outra IA ou proxy no addon) —
  o player do AOTV ignora os `proxyHeaders` dos streams de addon.
- Teste do WatchPlay no celular.
- `git pull` + `git push beamup main` para a remoção da rota `/_probe-netcine`
  chegar no ar (commit `7ae661e`).
