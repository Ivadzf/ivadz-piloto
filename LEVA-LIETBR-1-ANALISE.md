# Leva lietbr #1 — 11 sites do Discord do lawlietbr (2026-12-09)

- **Origem:** Discord do lawlietbr (autor do liet Repo). O Davi disse que manda o resto depois — esta é a leva 1 (11 sites).
- **Método:** só `curl` na VM (nunca `browser.open` nos testes ao vivo — pode devolver crawl em cache). Títulos de controle: Cidade de Deus (TMDB 598, IMDb tt0317248) e Breaking Bad 1x1 (TMDB 1396, IMDb tt0903747).
- **Resultado: 0 portáveis p/ o addon.** 6 precisam de prova, 4 fechados, 1 já em porte (Streamberry, v0.9.8).
- **Em paralelo:** o porte v0.9.8 (PobreFlix Direct + Streamberry) commitou como `c978b5b9` e a leva lietbr #2 commitou como `5e5d8075` enquanto esta leva rodava — o LISTA desta leva foi aplicado sobre o head novo.

## Tabela de vereditos

| # | Site | Veredito | Motivo (uma linha) |
|---|---|---|---|
| 1 | `filmesrave.online` | **PRECISA DE PROVA** | Site com login (Supabase); a fonte é o mesmo índice Pobreflix do PobreFlix Direct (v0.9.8) — só a família majoritária `egecalu` (96,4%) precisa de prova |
| 2 | `pinguimcinema.space` | **PRECISA DE PROVA** | Zero bytes da VM (HTTP 000 em tudo) — nem dá para dizer se está no ar |
| 3 | `embedplayapi.top` | **PRECISA DE PROVA** | Cloudflare managed challenge 403 em tudo; é o EmbedPlay do VaqueiroFilmes (→ Byse) |
| 4 | `megafilmeseserieshd.xyz` | **NÃO PORTÁVEL — DUPLICATA** | Cadeia provada até MP4 real, mas o único backend que funciona é o StreamAPI/ClickHost — o mesmo do BRFlix, já no King Cine |
| 5 | `vizer.club` | **PRECISA DE PROVA** | Blacklist de IP na origem (`Host is blacklisted`) + reCAPTCHA de função desconhecida; indexador, não é o `vizer.courses` |
| 6 | `streamberry.com.br` | **EM PORTE (v0.9.8)** | Já analisado na leva PopPlay e portado — não re-analisado aqui (ver §7) |
| 7 | `www13.redecanais.in` | **PRECISA DE PROVA** | Cloudflare managed challenge 403 em tudo; outro espelho, não o `www18` fechado |
| 8 | `assistirhd.com` | **NÃO PORTÁVEL** | Sem fonte própria (agregador de file-hosts) e sem resposta da VM |
| 9 | `braflix.help` | **NÃO PORTÁVEL** | Site EN, outro site (não é o BRFlix); só agrega 7 embeds EN já triados |
| 10 | `cinevibehd.com` | **NÃO PORTÁVEL** | Conta suspensa pela hospedagem — fora do ar para todo mundo |
| 11 | `seucinema.org` | **PRECISA DE PROVA** | Zero bytes da VM + último snapshot jul/2025 — forte suspeita de site morto |

## 1. FilmesRave (`filmesrave.online`) — PRECISA DE PROVA (família `egecalu`)

- **O que é:** "PK FILMES", SPA própria (Vite, Vercel), não é WordPress/DooPlay. **Login obrigatório via Supabase Auth** — overlay bloqueia todo o conteúdo sem sessão; login por e-mail/Google. Metadados via TMDB. Player próprio (HLS/FLV/nativo) com proxy `/api/stream-video` e `/api/media-token` (exige access token). Extras no JS: Watch Party, amigos, "PK Academy", IPTV ao vivo.
- **A fonte real:** o site é um front-end com login sobre o **catálogo Pobreflix** — JSON público no GitHub `WaveLy2308/api_pobreflix_filmes` (`filmes.json`, referência literal no JS da homepage): **200, 26.540.367 bytes, 95.658 itens**, último commit 2026-12-07. Campos `player/id/nome/capa/categoria/idade`; id = TMDB id (`"598"`, `"1396_S1E1"`). **Zero `.m3u8`**; 95.602 `.mp4`.
- **Catálogo:** filmes + séries + animes/doramas (+ IPTV). Títulos PT-BR; o JSON não tem campo de áudio.
- **Títulos de controle:** **CdD (598) PRESENTE** e **BB 1x1 (`1396_S1E1`, "Piloto") PRESENTE**, série completa S1–S5 no JSON.
- **Cadeia (VM):** homepage **200, 335.228 bytes**; `/login` 200, 70.987 bytes; `/player?id=598` 200, 192.868 bytes; `/api/stream-video` e `/api/media-token` sem auth → **500, 96 bytes** (`FUNCTION_INVOCATION_FAILED`, Vercel).
- **MP4 direto — família direta (PROVADO):** `http://<host>/vod/<hash>_media.mp4`, sem token: CdD **206, 1.024 bytes, `video/mp4`, total 1.555.101.150 bytes**; BB 1x1 **206, total 594.580.389 bytes**. **ffprobe nos primeiros 15 MB de CdD: h264 + AAC `por` + AAC `spa` — áudio PT presente.**
- **MP4 — família majoritária `egecalu.online` (92.226 itens, 96,4%) (NÃO provado):** `GET -r 0-1023` → **302, 0 bytes** (BunnyCDN) → URL tokenizada com expiração → `GET -L` → **403 Cloudflare "Sorry, you have been blocked"**. Os dois segmentos numéricos do path são iguais em todos os itens e têm formato de credencial Xtream (valores omitidos — se forem credencial compartilhada, usar essas URLs seria embutir credencial, barrado).
- **Bloqueios:** login no site; chaves TMDB + token Bearer TMDB + projeto/chave Supabase embutidos no JS (presença, valores omitidos); Cloudflare 403 na família majoritária (artefato de datacenter até prova em contrário).
- **Veredito: PRECISA DE PROVA — com ressalva de duplicata.** O site não é portável (login). O JSON é o mesmo índice do PobreFlix Direct (portado na v0.9.8 — o provider lê os arquivos por título e mantém `http://`); a família direta (~2.684 itens, inclui CdD e BB completo) já está provada. O que falta é a família `egecalu` (96,4%): sem provar que ela toca fora de datacenter, o índice como um todo não pode ser dado como portável — e não está claro se os arquivos por título trazem URLs `egecalu` (o provider v0.9.8 testou a família direta).
- **Prova que falta:** (1) Termux no celular — `curl -r 0-1023` numa URL `egecalu` (seguir o 302 com `-L`) e numa URL direta, + ouvir o áudio do MP4 de CdD no celular; (2) probe no BeamUp `/_probe-pobreflix` (SÓ com aprovação do Davi) com Range nos dois tipos de URL.
- **Não observado:** conteúdo pós-login; dublado vs. legendado por título; estabilidade das URLs diretas (o JSON é atualizado quase todo dia); resolução dos vídeos.

## 2. Pinguim Cinema (`pinguimcinema.space`) — PRECISA DE PROVA

- **O que é:** plataforma **não identificada** — nenhum byte obtido. Fontes secundárias: filmes/séries/animes/doramas + canais ao vivo, PT-BR, listado como 🌟 recomendado no megathread pirata ("múltiplos servidores, dublado e legendado"); Instagram `@pinguimcine`; crawl de busca de 52 dias atrás mostra "Lançamentos 2026", "Séries", "Ao Vivo, Ver Canais".
- **Cadeia:** nenhuma provada — servidor não respondeu nada.
- **Testes da VM (curl):** `GET /` (Chrome UA, mobile UA, headers completos, HTTP/2, TLS 1.2, `www`, `http://`, `/robots.txt`, `/sitemap.xml`) → **todos HTTP 000, 0 bytes, "Empty reply from server"** (TLS completa e a conexão é fechada antes de qualquer HTTP); `openssl s_client` → cifra NONE. `browser.open` também falhou. Não houve página Cloudflare, captcha ou 403 — é fechamento de conexão no servidor/WAF, possivelmente IP de datacenter, ou site fora do ar; indistinguível só da VM.
- **Veredito: PRECISA DE PROVA.** Nada pode ser concluído sobre portabilidade. **Prova:** (1) Termux — `curl -s -o ~/pg.html -w '%{http_code} %{size_download}\n' -A '<UA mobile>' 'https://pinguimcinema.space/'` e, se 200, grep por `wp-content|dooplay|player|embed|api/` + procurar CdD/BB; (2) probe no BeamUp `/_probe-pinguim` (SÓ com aprovação do Davi).
- **Não observado:** tudo — plataforma, catálogo, títulos de controle, player, embeds, login/paywall/captcha, e se o site está no ar agora.

## 3. EmbedPlayAPI (`embedplayapi.top`) — PRECISA DE PROVA

- **O que é:** serviço de **embed por TMDB id** (`/embed/598` p/ filme, `/embed/1396/1/1` p/ série), sem catálogo observável. Não confundir com `embedyplayer.xyz` (outro serviço, funciona) nem `embedplayer2.xyz` (já fechado por falta de índice). É a opção EmbedPlay do VaqueiroFilmes (→ Byse) e já constava como "em challenge" no LISTA §3 (linha BluDVPlay2).
- **Cadeia:** nenhuma — tudo morre no challenge: `/` → **403, 3.288 bytes** (Cloudflare "Just a moment...", managed challenge); `/embed/598` → **403, 5.290 bytes** (móvel) e **403, 1.915 bytes** (desktop); `/embed/1396/1/1` e `/api` → **HTTP 000**; `www`, `?type=filme`, trailing slash → **403**. NS `corey/coraline.ns.cloudflare.com`, IP `198.18.178.219`. O sintoma mudou desde a análise anterior (curl 52 vazio → 403 challenge).
- **Bloqueios:** só o Cloudflare managed challenge (exige JS + cookies). Sem login/paywall/credencial observável.
- **Veredito: PRECISA DE PROVA.** **Prova:** Termux (`curl` em `https://embedplayapi.top/embed/598` com UA móvel, ou abrir no navegador e dar play) **ou** probe no BeamUp (só com aprovação do Davi) nas mesmas 2 URLs. Se passar, falta apurar o backend (é Byse?), áudio e o `.m3u8`/`.mp4` final. A prova destrava também o hop EmbedPlay+Byse do VaqueiroFilmes.
- **Não observado:** tudo além do challenge.

## 4. MegaFilmes Séries HD (`megafilmeseserieshd.xyz`) — NÃO PORTÁVEL, DUPLICATA do BRFlix

- **O que é:** cadeia de rotação de domínio do mesmo operador (mesmo NS `venus/eugene`, IPs sequenciais): `.xyz` → **301** → `.vip` → **301** → `.click` → **`megafilmeshd1.com`** (**200, 98.528 B**). Kit PHP próprio (não WordPress/DooPlay), com busca, sitemaps e player interno.
- **Catálogo:** ≈ **53.392 títulos** (filmes 37.576, séries 9.364, animes 3.834, doramas 2.052, novelas 554, canais 45). Busca funciona (`/search?q=Cidade+de+Deus` → **200, 340.491 B**, link exato presente). **CdD presente** (`/filme/cidade-de-deus`), **BB presente** (`/serie/breaking-bad-2008`). A ficha anuncia dublado+legendado, mas **não há seletor de áudio em nenhum ponto da cadeia**.
- **Cadeia (provada da VM, sem login/captcha/cookie):** ficha → `/player.php?type=filme&tmdb=598&layout=2` (**200, 3.646 B**) → `GET /generate_token.php?…` (**200, 81 B**, `{"ok":true,"mode":"iframe","url":"https://embedyplayer.xyz/embed/598?type=filme"}`) → EmbedyPlayer (7 botões) → Player 2 ClickHost → `?ad_played=1` destrava o pré-roll VAST sozinho (**200, 42.355 B**) → `POST /embed/stream/<id>/init` (**200, 203 B**, URL tokenizada por sessão) → **MP4 real provado**: servidor UniTV, **200, `video/mp4`, 1.550.824.773 bytes**, 27,3 MB baixados em 30 s; `ffprobe`: **H.264 1280×696, AAC `por` (trilha única), 7.767 s (~2h09)**.
- **Os 7 players do EmbedyPlayer (CdD):** só o ClickHost entrega vídeo. SuperflixAPI **403** (e está no NÃO PODE), StreamBetter e RedeFlixAPI **Turnstile**, myembed **estacionado (94.951 B)**, CompraReBom **404**, MegaEmbed **403 challenge**. Confiabilidade fraca: FlashTV **502**, SpeedNET timeout (CdD); **BB 1x1 não provado** — MegaVODS e SpeedNET, 3 timeouts, 0 byte.
- **Backends:** EmbedyPlayer é API pública documentada por TMDB/IMDb id (`/api`, **200, 476.493 B**); ClickHost/StreamAPI tem documentação completa (`/documentacao`, **200, 83.037 B**: `embed/filme/{tmdb}`, `api/list/filmes` com **24.275 TMDB ids** incluindo o 598, busca por título — sem chave mencionada).
- **Por que duplicata:** a única fonte que funciona é a StreamAPI/ClickHost — **o mesmo backend do provider BRFlix, já no King Cine** (`providers/brflix.js` via `zeus-resolve`; `GUIREPO-PROVIDERS-ANALISE.md` §6.7). Re-testei o `zeus-resolve` p/ CdD: **200, 5.005 B, `{ok, enc, payload}`**. O caminho do embed é só outra porta de entrada p/ a mesma plataforma, sem fonte nova, e pior que o BRFlix (não rotula áudio nem qualidade). **Nem addon, nem plugin.**
- **Não é o `megafilmeshdonline.art`:** outro kit (WordPress/DooPlay), outro NS (`anahi/rodrigo`), sitemap apontando p/ `megafilmehdtvonline.xyz`, e o filme CdD **ausente** do catálogo dele — confirma o `LEVA-5-SITES.md` §2; o `.art` segue **FECHADO** (myembed estacionado).
- **Não observado:** áudio dublado vs legendado por servidor; o vídeo de BB 1x1; se o `mode:"guard"` do `player.php` (imagem-link, só visto no código) aparece às vezes; TTL exato do token do `/init` (observado >25 min); a TV ao vivo (45 canais, fora do escopo).

## 5. Vizer.club (`vizer.club`) — PRECISA DE PROVA

- **O que é:** front web do Vizer, kit próprio (não WP/DooPlay, não `__siteplay`). PT-BR, filmes/séries/animes, dublado/legendado, e — ponto central — **indexador de players de terceiros** ("indexa links de players como mystream, fembed e outros"). Rotas: `/filmes/online`, `/series/online`, `/pesquisar/{termo}`, `/filme/online/<slug>`. Tem conta (watchlater) mas cadastro não exigido para a maioria dos conteúdos, segundo o próprio site. **reCAPTCHA (`render=explicit`) na homepage** — incógnita sobre o que ele protege.
- **Evidência fora da VM:** snapshot do Wayback da homepage de 2026-08-12 (**200, 38.165 bytes**). Capturas antigas (2018–2020) são OUTRO site no mesmo domínio (painel admin do app Vizer) — não descrevem o site atual.
- **Cadeia (VM):** nada provado — bloqueio no passo 0. `GET https://vizer.club/` (UA desktop, Android + headers completos, TLS 1.2, HTTP/2, HEAD): sempre **000, 0 bytes** ("Empty reply from server" após handshake TLS OK). `GET http://vizer.club/`: **400, 19 bytes**, corpo literal `Host is blacklisted`. Cert Let's Encrypt YR2, CN=`vizer.club`. **Bloqueio é blacklist de IP na origem, não Cloudflare** (cert real servido, sem headers CF).
- **Relações:** não é duplicata de nada — **diferente do `vizer.courses`** (CF 403 duro; player próprio `player/index.php` → `sources.php` → MP4) e do `vizer.love`/FSHD (já no addon) e do `vizer.makeup` (white-label, warezcdn/superflixapi). O `.club` usa modelo de indexador, os outros não.
- **Catálogo:** CdD e BB 1x1 **não verificáveis** — nenhuma ficha/busca abre ao vivo e nenhum snapshot de ficha foi localizado no Wayback.
- **Veredito: PRECISA DE PROVA.** **Prova:** (1) **Termux no celular** — `curl` na home e em `/pesquisar/cidade-de-deus` com UA Android; se abrir, anotar **qual host de player** aparece na ficha do CdD e se há captcha no caminho. (2) **Probe no BeamUp** (só com aprovação do Davi, rota temporária `/_probe-vizer-club`, remover depois): home → busca → ficha → player → URL final. Celular passa + BeamUp 403 → só plugin; os dois passam → addon e plugin (se o host final for aberto); os dois no blacklist → NÃO PORTÁVEL. **Se o reCAPTCHA proteger busca/player no celular → NÃO PORTÁVEL por desenho.**
- **Não observado:** nenhuma página ao vivo; presença de CdD/BB; host de player real; o que o reCAPTCHA protege.

## 6. Streamberry (`streamberry.com.br`) — EM PORTE (v0.9.8), não re-analisado

- Já analisado na leva PopPlay (`POPPLAY-ANALISE.md` §2.2) e **portado na v0.9.8** (commit `c978b5b9`, deploy pendente): API `/api/v1` → `players[]` (BYSE/LULU/VIDARA/LOADVID × DUB/LEG) → Byse (PoW 12, <1 s) → master 200 `#EXTM3U` → segmento 0 200, 262 KB `video/MP2T` (filme + série provados da VM). Ressalvas: CdD e BB fora do catálogo; mesmo risco de PoW 16 do Pomfy.
- **Adendo desta leva: nenhum.** Nada aqui contradiz ou acrescenta à análise do PopPlay; o porte usou só o Byse. Registro apenas como "em porte" para não contar duas vezes.

## 7. RedeCanais www13 (`www13.redecanais.in`) — PRECISA DE PROVA

- **O que é:** espelho numerado da família RedeCanais `.in` — **não é o `www18`** (fechado pela probe no BeamUp em 2026-12-08, homepage 403 challenge, 5.271 bytes). Kit provável WP/DooPlay **só via snapshot do `www9` de 2025-09-07** (173.251 bytes, `dooplay-activated`, `?s=`); não confirmado para o `www13`. A família serve VOD + TV ao vivo (`/ao-vivo/`) + tags de torrent; challenge ligado desde pelo menos fev/2026. **Não é duplicata do RedeCanaisBuilders** (já portado, v0.9.5; outro host, abre da VM).
- **Cadeia (VM):** Cloudflare **managed challenge 403 em tudo**: home **403, 3.275 bytes**; `/?s=cidade+de+deus` **403, 3.263 bytes** (1ª tentativa deu 000 — flake); `/ao-vivo/` **403, 5.306 bytes**; `http://` **403, 3.265 bytes**; apex `redecanais.in` **403, 4.993 bytes**. Página `cType: 'managed'`, `Cf-Mitigated: challenge`, mesmo template do `www18`. Cert wildcard `*.redecanais.in` (Google Trust WE1, 2026-11-22 → 2027-02-20) — **o mesmo certificado do `www18`**. DNS contíguo: www13 `.229`, www18 `.230`, apex `.231`.
- **Wayback:** nenhum snapshot do `www13` em si; o fetch redirecionou para a captura mais próxima, `www17.redecanais.in` (2026-10-10), que **é ela própria uma página de challenge 403** — o muro é da família inteira, inclusive para o crawler do Archive.
- **Catálogo:** CdD e BB 1x1 **não verificáveis** neste espelho (nada abre).
- **Veredito: PRECISA DE PROVA.** **Prova:** (1) **Termux no celular** — `curl` na home e em `/?s=cidade+de+deus` com UA Android; se abrir, confirmar marcadores `dooplay`/`wp-content` e anotar **o host do embed** na ficha do CdD. (2) **Probe no BeamUp** (só com aprovação do Davi, rota temporária `/_probe-rc13`, mesmo desenho da probe do `www18`): home → busca → ficha → `doo_player_ajax` → `embed_url` → mídia. **Se a homepage seguir 403 challenge no BeamUp → NÃO PORTÁVEL (§3)**, igual ao `www18`. Se passar, o port depende do host do embed (myembed/superflixapi/vaiquecol = duplicata do NÃO PODE).
- **Não observado:** nenhuma página ao vivo; kit real do `www13`; presença de CdD/BB; host do embed; formato final do vídeo.

## 8. AssistirHD (`assistirhd.com`) — NÃO PORTÁVEL

- **O que é:** site próprio em PHP (custom, **não** WordPress/DooPlay) — rotas `/filme/<slug>/`, `/serie/<slug>/`, `/anime/`, `/desenho/`, `/todos/`, endpoints `/notifications.php`, `/comentarios.php`, `/watch.php`; front Tailwind + Swiper, imagens TMDB. Login/cadastro com captcha existe, mas o player aparece sem login na versão arquivada.
- **Catálogo:** Filmes, Séries, Animes, Desenhos e Canais TV; PT-BR com abas **Dublado / Legendado**; busca `GET /todos/`.
- **Cadeia (provada só via Wayback — ficha de filme 2025-11-25, 63.132 bytes):** ficha → botões `data-link` para embeds de terceiros: **Mixdrop, Filemoon, Streamtape, Doodstream, Streamtape 2, Listeamed, Hglink** + botões **Watch** (`/watch.php?txt=m3u8/10/<hash>/master.txt?s=1&id=…&cache=1` — a base que resolve esse caminho não consta no HTML), **WarezCDN** (`embed.warezcdn.link/filme/<tmdb>/`) e **VidSrc** (`vidsrc.net/embed/movie?tmdb=<id>`). Testes ao vivo dos embeds: Streamtape **HTTP 404, 21.289 bytes** (vídeo removido); Mixdrop **HTTP 302, 143 bytes** (Cloudflare); Filemoon **curl 52, HTTP 000**. **Nenhum `.m3u8`/`.mp4` final foi alcançado.**
- **Bloqueios:** site **sem resposta na VM** — `curl 52 Empty reply`, HTTP 000, 0 bytes, em todos os caminhos (home, robots, sitemap, wp-json, busca), http e https, com e sem www, nos 2 IPs (147.15.17.217 e 168.75.71.20), com headers completos de navegador e `--resolve`. O TLS completa e o servidor fecha a conexão sem enviar um byte HTTP. `www.assistirhd.com` nem existe no DNS. Última captura Wayback da home: 2026-02-03. Os dois domínios resolvem para os **mesmos 2 IPs do cinevibehd** (cluster X2/NovaNAX).
- **Títulos de controle:** Cidade de Deus — **não encontrada** (CDX `filme/cidade*` → vazio). Breaking Bad 1x1 — **não confirmada** (o archive.org devolveu "Temporarily Offline" na consulta).
- **Veredito: NÃO PORTÁVEL.** Motivo principal, independente da liveness: **não tem fonte própria** — é um agregador de embeds genéricos de file-hosts (os mesmos de dezenas de sites DooPlay), mais WarezCDN/VidSrc (já encerrados/removidos no mapa). Portar seria raspar `data-link` e extrair vídeo de cada file-host, sem infra própria. Não é duplicata de provider do King Cine.
- **O que NÃO foi possível observar:** se o site abre no celular do Davi (prova que falta para afirmar "fora do ar para todo mundo": **abrir `https://assistirhd.com/` no navegador do celular dele**); a cadeia até `.m3u8`/`.mp4`; presença de CdD/BB; qual host resolve o `m3u8/...` do botão Watch.

## 9. BraFlix.help (`braflix.help`) — NÃO PORTÁVEL como provider novo

- **O que é:** site EN ("Braflix - Watch Free Movies & TV Shows Online in HD | No Sign Up"), Astro v5.15.9, que agrega filmes/séries via TMDB e toca tudo por iframe de 7 embeds EN de terceiros. Domínio canônico `braflix.bz` serve o mesmo conteúdo (200, 89.232 B nos dois).
- **Relação com o BRFlix do addon: site distinto, não espelho nem domínio novo.** O provider existente está atual e **não precisa de mudança de BASE**: `brflix.lat` home 200 (589.207 B), resolver CdD 200 (5.005 B) e BB 1x1 200 (6.857 B), ambos `{ok, enc, payload}`; a chave de decode do `/app.js` ao vivo coincide com a do provider (comparação por hash, valor nunca reproduzido); o `/app.js` cita ainda o espelho `brflix.lol`, conferido vivo (home 200, 589.222 B; resolver CdD 200, 5.005 B). Já o `.help` não tem resolver: `/zeus-resolve` dá 404 com a página 404 do site (124.260 B).
- **Catálogo:** filmes + séries via TMDB; busca `/explore?q=` 200; CdD presente (`/watch/movie-city-of-god-e8xor`, 200, 246.976 B) e BB presente (`/watch/tv-breaking-bad-3mk8u`, 200, 461.731 B). **Áudio EN original** — zero ocorrências de "português/dublado/legendado" na home e na ficha.
- **Cadeia:** a ficha do CdD traz nas props `mediaId: 598`, `currentSourceId: "moviesapi.club"`, `iframeUrl: "https://moviesapi.to/movie/598"`. Os 7 servidores (extraídos do chunk `sources.CJqY8I4W.js`): MoviesAPI/Upcloud, VidLink, VidFast, 111Movies, VidEasy/Vidcloud, VidSpark, VidFlix/Micloud. Testes da VM (CdD 598): VidLink 200 (60.100 B), VidFast 200 → `vidfast.vc` (216.096 B), VidPrime (ex-VidFlix) 200 → `vidprime.top` (35.936 B) — os 3 são SPAs Next.js sem `m3u8`/`mp4` no HTML inicial; MoviesAPI, 111Movies, VidEasy e VidSpark dão **000, 0 B** (empty reply após TLS). **Nenhum `.m3u8`/`.mp4` provado.**
- **Veredito: NÃO PORTÁVEL como provider novo — e não é duplicata do BRFlix.** Os 7 embeds são a mesma família EN já triada na leva BxStream/BingeBang como PRECISA DE PROVA (só como eventual substituta do MovieBox). Detalhe novo: o MoviesAPI, servidor padrão do site, consta como encerrado em 30/11/2026 naquela leva — o default do `.help` pode estar morto. Prova só faria sentido para os embeds em si, nos termos já definidos lá (Termux no celular ou probe no BeamUp com aprovação).
- **Não observado:** o vídeo final de nenhum embed; se o MoviesAPI ainda funciona no navegador; se algum embed oferece legenda PT-BR.

## 10. CineVibeHD (`cinevibehd.com`) — NÃO PORTÁVEL (conta suspensa)

- **O que é:** **WordPress 6.9.4 + DooPlay** (generator, 232× `wp-content`, `wp-json`, LiteSpeed Cache). Rotas `/filmes/<slug>-<ano>/`, `/series/<slug>-<ano>/`, `/episodios/<slug>-<temporada>x<episodio>/`. Player DooPlay com AJAX: a ficha de episódio traz só o shell (`#playeroptions`, `data-post`, `data-nume`) — o iframe/embed **só vem via AJAX ao clicar**, nunca apareceu em HTML estático.
- **Catálogo:** Filmes e Séries, PT-BR, filtros Dublado/Legendado, metadados TMDB; "Novas Temporadas 254"; grupo Telegram `t.me/cinevibehd`.
- **Cadeia (via Wayback 2026-05-21):** ficha BB → `/episodios/breaking-bad-1x1/` … `1x7/`; episódio arquivado ((Des)encanto 1x10, post 16617) lista **Player 1 Dublado — `cinevibehd.com.br`** e **Player 2 Dublado — `cinevibe.pro`** (domínios próprios do operador), mas **sem iframe/URL de embed no HTML**. **Nenhum `.m3u8`/`.mp4` provado.** Os dois domínios de player também estão mortos: sem resposta DNS no @8.8.8.8 e **curl 52, HTTP 000** na VM.
- **Bloqueios:** **conta suspensa pela hospedagem** — `GET /` → **HTTP 302, 771 bytes** → `/suspenso` → **HTTP 403, 82.481 bytes**, com o texto "Esta conta foi suspensa", código **SUSPENDED**, host X2 Network/NovaNAX (`X-Powered-By: NovaNAX`, `Server: X2 Network Enterprise Hosting`). **Não é artefato da VM**: a página de suspensão é servida pelo próprio host a qualquer visitante. Nenhuma credencial/token no HTML arquivado.
- **Títulos de controle:** Cidade de Deus — **não encontrada** (CDX `filmes/cidade*` → vazio). Breaking Bad 1x1 — **série presente** (ficha `/series/breaking-bad-2008/` arquivada, 200; S1 com 1x01 "Piloto" a 1x07), mas a **ficha do episódio 1x1 não foi arquivada** e o site está suspenso — player do 1x1 não observado.
- **Veredito: NÃO PORTÁVEL.** Motivo: **site suspenso e fora do ar para todo mundo**; e mesmo quando estava no ar, a cadeia nunca foi provada (embed só via AJAX, domínios de player hoje mortos). Não é duplicata de provider do King Cine. Se a suspensão for revertida um dia, volta a ser candidato a re-triagem completa (ficha de episódio ao vivo + resposta do AJAX + embed até `.m3u8`/`.mp4`), por prova no celular ou probe no BeamUp — **nenhuma probe criada** (só com aprovação do Davi).
- **Não observado:** a resposta do AJAX do player (URL do embed); a cadeia até `.m3u8`/`.mp4`; presença de CdD; player do BB 1x1.

## 11. SeuCinema (`seucinema.org`) — PRECISA DE PROVA (celular), com forte suspeita de site morto

- **O que é:** "Seu Cinema - Filmes e Séries Online Grátis", WordPress PT-BR (tema `toronites`), filmes/séries dubladas, catálogo via TMDB, grupo no Telegram. Player é um único iframe de terceiro: `https://playerflixapi.com/serie/<id>` (provado na ficha de série arquivada, Brooklyn Nine-Nine → `/serie/48891`). O PlayerFlix é um player white-label ("Melhor player para exibir seus videos", com Login/Registrar na home de dez/2024).
- **Catálogo (só do arquivo):** PT-BR dublado; CdD **não** estava no `movies-sitemap.xml` de jul/2025 (1.001 URLs); BB não verificado. Cobertura dos títulos de controle no catálogo atual não foi observável.
- **Cadeia:** morre no player de terceiro — `playerflixapi.com` dá **000, 0 B** da VM (homepage e `/serie/48891`); o Wayback não tem nenhum snapshot de URL de player (`/serie/*`, `/filme/*`), só da homepage (dez/2024). **Nenhum `.m3u8`/`.mp4` provado.**
- **Bloqueios / estado atual:** o site ao vivo não devolve HTTP nenhum da VM — 000 em apex, www, http, https, desktop, mobile e HTTP/1.0. O TLSv1.3 completa (certificado válido) e o servidor fecha com "Empty reply from server". Sem Cloudflare, sem 403, sem challenge. Agravante: última captura no Wayback é de **2025-07-19** (nada a partir de ago/2025) e a busca na web não retorna nenhuma referência atual ao site — nenhum domínio novo.
- **Veredito: PRECISA DE PROVA — teste no celular do Davi.** Comando no Termux: `curl -s -o ~/sc.html -w "%{http_code} %{size_download}\n" https://seucinema.org/` (ou abrir no navegador e buscar CdD, anotando o iframe do player). Probe no BeamUp só faria sentido depois, com aprovação dele, e só se o celular provar que o site vive. **Se o celular também der 000/empty reply: NÃO PORTÁVEL — site fora do ar.** Se abrir, vira candidato a plugin repo (não ao addon), pois a fonte seria o PlayerFlix, cuja extração de vídeo nunca foi provada.
- **Não observado:** o site ao vivo (nenhum byte); CdD/BB no catálogo atual; o player por dentro (formato, hosts, dublado/legendado); eventual mudança de domínio.

## O que precisa de prova (resumo)

| Frente | Prova exata |
|---|---|
| **FilmesRave — família `egecalu`** | Termux: `curl -r 0-1023` numa URL `egecalu` (seguir o 302 com `-L`) + ouvir o áudio do MP4 de CdD; ou probe no BeamUp `/_probe-pobreflix` (só com aprovação do Davi) com Range nos dois tipos de URL |
| **Pinguim Cinema** | Termux: `curl` na homepage com UA móvel (+ grep `wp-content\|dooplay\|player\|embed\|api/` se 200); ou probe no BeamUp `/_probe-pinguim` (só com aprovação) |
| **EmbedPlayAPI** | Termux: `curl` em `https://embedplayapi.top/embed/598` com UA móvel (ou abrir no navegador e dar play); ou probe no BeamUp nas 2 URLs (só com aprovação). Destrava também o hop do VaqueiroFilmes |
| **Vizer.club** | Termux: `curl` na home e em `/pesquisar/cidade-de-deus` + anotar o host de player na ficha do CdD; ou probe no BeamUp `/_probe-vizer-club` (só com aprovação) |
| **RedeCanais www13** | Termux: `curl` na home e em `/?s=cidade+de+deus` + anotar o host do embed; ou probe no BeamUp `/_probe-rc13` (só com aprovação). Se a home seguir 403 no BeamUp → §3 |
| **SeuCinema** | Termux: `curl` na homepage (ou abrir no navegador e buscar CdD). Só depois, se viver: probe no BeamUp (só com aprovação). Se o celular der 000 também → site morto, §3 |

Nenhuma probe foi criada nesta leva. Nenhum valor de credencial/token foi reproduzido neste relatório (só tipo e presença, conforme a regra).

## LISTA-PORTAR.md — o que mudou

- **§2 +6 linhas:** FilmesRave (família `egecalu`), Pinguim Cinema, EmbedPlayAPI, Vizer.club, RedeCanais www13, SeuCinema.
- **§3 +4 linhas:** MegaFilmes Séries HD (duplicata BRFlix), AssistirHD, BraFlix.help, CineVibeHD.
- **§1:** nada (0 portáveis; Streamberry já estava como portado na v0.9.8).
- **§4:** nada (nenhum port novo para ordenar).

## Recomendação

**Não portar nada desta leva agora.** O único item com valor imediato é a prova da família `egecalu` — ela decide se o índice Pobreflix (que o provider v0.9.8 já usa por arquivos) cobre 96,4% do catálogo ou só a minoria direta. As outras 5 provas são baratas (1 comando no Termux cada, exceto Vizer.club e www13 que pedem a ficha do CdD), mas nenhuma delas promete fonte nova de alto valor: Pinguim e SeuCinema podem estar mortos; EmbedPlayAPI e www13 provavelmente repetem muros já conhecidos; Vizer.club depende do host final e do reCAPTCHA.
