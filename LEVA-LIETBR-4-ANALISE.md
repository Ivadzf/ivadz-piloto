# Leva lietbr #4 — Rei dos Canais, TelaFlix, StreamFlix, OneFlix, Dattebane, SeuFilme, Assistir HD

**Data da análise:** 2026-12-09 (VM, curl + DoH + Wayback; hora local −03)
**Escopo:** SOMENTE ANÁLISE. Nada foi alterado no código, nenhuma rota de probe criada, nenhum deploy.
**Veredito geral: 0 fontes portáveis.** Nenhum dos 8 sites traz uma fonte VOD PT-BR portável: 2 domínios mortos/estacionados, 1 morto, 1 fechado por Turnstile por desenho, 1 fora do escopo (só anime), 1 fora do escopo (só TV ao vivo) e 1 que não responde da VM (precisa de prova no celular).

| Site | O que é | Veredito |
|---|---|---|
| **Rei dos Canais** (`reidoscanais.io` → hoje `reidoscanais.si`) | TV ao vivo linear + esportes; SPA Vite + API REST própria; player = iframe de `embeds[].embed_url` | **FORA DO ESCOPO (TV ao vivo, não VOD) + PRECISA DE PROVA** (só p/ AOTV/IPTV) |
| **Assistir HD** (`assistirhd.site` / `assistirhd.com`) | `.site` nunca existiu; `.com` era VOD PT-BR real, morto desde fev/2026 | **NÃO PORTÁVEL (domínio morto)** |
| **TelaFlix** (`telaflix1.store` + `telaflix.org`) | Catálogo PT-BR (Next.js) que iframa o player **VidCell** (`vidcell.com`) | **NÃO PORTÁVEL (Turnstile por desenho)** |
| **StreamFlix** (`streamflix.live`) | Domínio estacionado/à venda | **NÃO PORTÁVEL (morto)** |
| **OneFlix** (`oneflix.us`) | Domínio estacionado (Above.com) | **NÃO PORTÁVEL (morto)** |
| **Dattebane** (`dattebane.com`) | Só anime (universo Naruto + Elfen Lied), PT-BR dublado | **FORA DO ESCOPO (anime)** |
| **SeuFilme** (`seufilme.mom`) | Serviço PT-BR alegado, mas nenhum endereço conhecido responde da VM | **PRECISA DE PROVA** |

## 0. Nota de método — DNS da VM vs DNS público

A VM resolve domínios pelo resolver local (`198.19.0.1`), que **não devolve NXDOMAIN**: domínios inexistentes voltam como IPs `198.18.179.x` (sinkhole do gateway) e o `curl` depois falha com `HTTP 000 / Empty reply from server` após o handshake TLS. Isso NÃO é o site bloqueando — é o gateway da VM.

Por isso, toda afirmação de "domínio morto" abaixo foi verificada por **DNS-over-HTTPS direto contra 1.1.1.1 e 8.8.8.8** (IP literal, sem passar pelo resolver da VM), e cruzada com o Wayback Machine (CDX + availability API) e busca web. `Status 3` no DoH = NXDOMAIN confirmado por dois resolvedores independentes.

---

## 1. Rei dos Canais (`reidoscanais.io` → hoje `reidoscanais.si`) — FORA DO ESCOPO (TV ao vivo) + PRECISA DE PROVA

### 1.1 Não é o RedeCanais; o `.io` morreu e o site vivo é o `.si`

| Domínio | DoH (1.1.1.1 / 8.8.8.8) | Comportamento da VM |
|---|---|---|
| `reidoscanais.io` | **NXDOMAIN** (Status 3, nos dois) | Resolver local → `198.18.179.2` (sinkhole); `curl` → HTTP 000, 0 bytes |
| `reidoscanais.st` | Cloudflare (`104.21.4.193`, `172.67.154.45`) | **HTTP 301 → `https://reidoscanais.si/`** (167 bytes) |
| `reidoscanais.si` | `45.3.63.154` | HTTP 000, 0 bytes — handshake TLS começa e a conexão é resetada (`write:errno=104`, sem certificado) |
| `reidoscanais.tv` / `.life` | `162.4.84.239` | HTTP 000, 0 bytes / redirect p/ `.st` → `.si` |
| `api.reidoscanais.si` | `45.3.63.154` (mesmo IP do site) | HTTP 000, 0 bytes |

Histórico (Wayback CDX): o `.io` foi capturado de 2025-09-19 a 2026-04-03; a partir de 2026-04-03 passou a responder **301** (migração p/ `.st`/`.si` em abril/2026). Domínio criado em 2025-09-04. Ou seja: **o `.io` expirou e o site mudou de domínio, não morreu** — o endereço atual é o `.si`.

### 1.2 O que o site é — TV ao vivo linear, sem VOD

- **Kit: SPA customizada em Vite** (não WordPress, não DooPlay, não IPS/videobox). Prova no HTML do snapshot do `.io` (Wayback, 2026-03-03, HTTP 200, 11.384 bytes): shell que exige JavaScript + bundles `/assets/index-CCpGuYzi.js` (298.132 bytes), `/assets/vendor-BeXh97Qa.js`, `/assets/ui-JeUvnKEU.js`.
- **Backend: API REST própria** — `https://api.reidoscanais.io` no bundle (12 ocorrências), hoje `api.reidoscanais.si`. Endpoints vistos no bundle: `/channels`, `/channels/categories`, `/search`, `/sports`, `/sports/categories`. **Nenhum endpoint de filmes, séries ou VOD.**
- **Rotas do app:** `/canais`, `/assistir/:id`, `/agenda`, `/disneyplus`, `/pesquisa`, `/sports`. **Não existe `/filmes`, `/series` nem nenhuma rota de catálogo VOD.**
- **Conteúdo: TV ao vivo linear + eventos esportivos.** Grade "Ao vivo" com o que está passando agora em cada canal — Telecine Cult, Telecine Action, Telecine Fun, Canal Brasil, Premiere — botão "Assistir ao vivo" por canal. As 16 menções a "filme"/"série" no bundle são **só texto de SEO** ("canais filmes grátis, canais séries grátis") — referem-se ao que passa nos canais lineares, não a títulos on-demand. Não há `vod`, `catalog`, `episod` ou `temporada` em lugar nenhum do bundle (0 ocorrências cada).
- **Não é duplicata do RedeCanais:** site, stack e API próprios. O RedeCanais tem VOD (o `RedeCanaisBuilders` já portado no King Cine v0.9.5 serve MP4 no R2); o Rei dos Canais é outro serviço, de outro dono.

### 1.3 Cadeia até o vídeo (modelo provado no código; URL real NÃO observada)

1. App chama a API (`GET https://api.reidoscanais.si/channels`, `/sports`, `/search?q=...`).
2. A API devolve canais/eventos com um array `embeds[]`: `{provider, quality, embed_url}`.
3. O player é um `<iframe src={embed_url}>` em tela cheia, com botões "Assistir" e "Copiar Embed".
4. Os exemplos de `embed_url` **dentro do bundle são placeholders** (`https://youtube.com/embed/abc123`, `https://dailymotion.com/embed/xyz456`) — não são embeds reais.
5. Único embed real hardcodado: a rota `/disneyplus` abre iframe p/ `https://disneyembed.wtf/` (agregador de embeds de terceiros).
6. **Zero ocorrências de `.m3u8` ou `.mp4` no bundle.** Não há host de mídia próprio.

Ou seja: a cadeia real é `API → embeds[].embed_url → iframe de terceiro`. O host final do vídeo só aparece quando a API responde — e ela não responde da VM.

### 1.4 Bloqueios

Site E API dão HTTP 000, 0 bytes em todas as variações (desktop/mobile, HTTP/1.1, TLS 1.2, `--resolve`): o handshake TLS inicia e a conexão é resetada. Não há login, captcha/Turnstile ou paywall observáveis (a homepage diz "Sem cadastro"). O padrão é compatível com **filtro por IP de datacenter / fingerprint TLS** no host `45.3.63.154`, mas isso é hipótese: **da VM é artefato inconclusivo, não veredito**. O buscador conseguiu rastrear a homepage do `.si` em 2026-10-22, então o site serve conteúdo p/ outros clientes.

Caveat de reputação (não verificado, só registrado): o Gridinsoft classificou o `.io` como phishing (trust 1/100, fev/2026) e o Scam Detector deu 14,2/100. Sinal de alerta p/ o usuário final, não um bloqueador técnico.

### 1.5 Catálogo — Cidade de Deus / Breaking Bad

**Não aplicável.** Não existe catálogo VOD nem busca por título on-demand: a busca (`/search`) é por canal/evento ao vivo. CdD (TMDB 598) e BB 1x1 (TMDB 1396) só existiriam como "o que está passando agora" num canal linear — o que não serve ao King Cine.

### 1.6 Veredito — Rei dos Canais

**FORA DO ESCOPO p/ o King Cine (addon) e p/ o repo de plugins — e PRECISA DE PROVA p/ qualquer uso futuro.**

- **Fora do escopo:** é TV ao vivo linear (canais + esportes), não VOD de filmes/séries. TV ao vivo pertence ao escopo do AOTV/IPTV, não a este projeto. Mesmo com a cadeia provada, não haveria o que portar p/ o addon.
- **Precisa de prova** (só faria sentido p/ AOTV/IPTV): `curl` no Termux em `https://api.reidoscanais.si/channels` (+ um `/assistir/<id>`) ou probe no BeamUp na mesma API, devolvendo status/bytes e os `embed_url` reais. Se a API responder, o próximo passo seria triar o(s) host(s) de embed que ela devolver.

---

## 2. Assistir HD (`assistirhd.site` e `assistirhd.com`) — NÃO PORTÁVEL (domínio morto)

### 2.1 O `.site` nunca existiu como site vivo

| Checagem | Resultado |
|---|---|
| DoH 1.1.1.1 e 8.8.8.8 `assistirhd.site` A | **Status 3 = NXDOMAIN** (nos dois) |
| `www.assistirhd.site` (DoH) | NXDOMAIN |
| Wayback availability API / CDX `assistirhd.site` | **zero capturas, nunca** |
| Busca web `"assistirhd.site"` | zero resultados |
| `browser.open https://assistirhd.site/` | recusado: URL irresolúvel |

Conclusão: o `assistirhd.site` **não é um site no ar em outro domínio — é um domínio que não existe no DNS público**, sem nenhuma captura, índice ou menção. Provável erro de digitação/variante de TLD na origem da indicação, ou domínio registrado e nunca colocado no ar.

### 2.2 O `.com` — o site real — também morreu

| Checagem | Resultado |
|---|---|
| DoH 1.1.1.1 e 8.8.8.8 `assistirhd.com` A | **Status 3 = NXDOMAIN** (nos dois) |
| Variantes DoH: `.net`, `.org`, `.app`, `.com.br`, `.lat`, `.top`, `.io`, `.xyz`, `.me` | **todas NXDOMAIN** |
| Wayback CDX `assistirhd.com` | Capturas de 2012 a **2026-02-03** (última: `20260203205139`, homepage HTTP 200). Nada depois de fev/2026 |
| Busca pelo título exato do site | Nenhum domínio sucessor encontrado |

### 2.3 O que o `.com` era (snapshot da homepage, 2026-02-03, HTTP 200, 138.591 bytes)

- **Título:** *"Assistir HD - Filmes e Séries Online, Animes e Desenhos Grátis"*. Descrição: *"Assista séries, filmes, animes e desenhos online em HD. Conteúdo gratuito e atualizado diariamente."*
- **Kit: site customizado em PHP** (não WordPress, não DooPlay): endpoints próprios `/comentarios.php` e `/notifications.php`, helper JS `api(action, data)` com `fetch()` + `FormData`, Tailwind via CDN, Swiper 11. Sem `wp-content`, sem `api.php`, sem GraphQL.
- **Catálogo (VOD, PT-BR):** Filmes, Séries, Animes, Desenhos, Canais TV. Rotas: `/filmes/`, `/series/`, `/animes/`, `/desenhos/`, `/filme/<slug>/`, `/serie/<slug>/`, `/todos/?tipo=all&order=links`, `/pedidos/`. Títulos na homepage: A Sombra do Perigo, IT: Bem-Vindos a Derry, Stranger Things, Anaconda 2025, Round 6, Jujutsu Kaisen.
- **Metadados via TMDB** (único host externo além do próprio domínio e do schema.org).
- **Áudio:** a homepage **não traz nenhum marcador de dublado/legendado** (0 ocorrências) — os rótulos, se existiam, estavam nas páginas de título, que não foram arquivadas.
- **Login/conta:** existe Login / Criar Conta / Editar Perfil — mas o "captcha" é **um captcha de texto caseiro, gerado no cliente** (6 caracteres, resposta num `input hidden`), que só protege os modais de login/registro — **não bloqueia a navegação no catálogo**. Não há Turnstile, hCaptcha ou reCAPTCHA (0 ocorrências).
- **Player: não provado.** Nenhum `.m3u8`, `.mp4`, host de embed ou host de vídeo na homepage; o player e os servidores só existiriam nas páginas `/filme/<slug>/` e `/serie/<slug>/`, que nunca foram arquivadas e hoje não têm host vivo p/ buscar.

### 2.4 Veredito — Assistir HD

**NÃO PORTÁVEL — domínio morto.**

- `assistirhd.site`: nunca existiu (NXDOMAIN em dois resolvedores, zero capturas no Wayback, zero menções indexadas). **Não é "o mesmo site em outro domínio" — é um domínio sem site.**
- `assistirhd.com`: existiu como site VOD PT-BR, mas **morreu depois de 2026-02-03** (NXDOMAIN hoje; nenhuma variante de TLD viva; nenhum sucessor encontrado). A cadeia até o vídeo **nunca foi provada** (nenhuma página interna arquivada) e não há host vivo p/ provar.
- **Se um sucessor aparecer** (novo domínio com o mesmo título/kit), ele precisa de triagem nova do zero: o que se sabe do `.com` morto não transfere automaticamente p/ outro domínio.
- Nota: a leva 1 (paralela) analisa o `assistirhd.com` — o achado aqui (NXDOMAIN + última captura fev/2026) deve bater com o dela; se a leva 1 achar um sucessor vivo, este veredito muda p/ ele.

---

## 3. TelaFlix (`telaflix1.store` + `telaflix.org`) — NÃO PORTÁVEL (Turnstile por desenho)

### 3.1 Os dois domínios — mesma marca, mesma fonte por trás

| Domínio | Estado da VM (2026-12-09 ~00:30 −03) |
|---|---|
| `telaflix1.store` | **000, 0 bytes** — handshake TLS completa e depois *empty reply* (curl 52/56) em `/` e `/episodes/one-punch-man-1x5/`, 4 tentativas, 2 UAs |
| `telaflix.org` | **522 Cloudflare, 16 bytes** (`error code: 522`, ~20–25 s) em `/`, `/episodes/one-punch-man-1x5/` e `/filmes` — origem não responde ao edge |
| `telaflix.lat` (domínio-irmão, referência) | Responde via Cloudflare, mas `/`, `/filmes`, `/series`, `/buscar` e `/episodes/one-punch-man-1x5` todos dão **404 "Não encontrado"** (~6–7 KB), catálogo vazio |

**Evidências de mesma marca/família:** `telaflix1.store` indexado com páginas de episódio (`/episodes/one-punch-man-1x5/`, crawl há 326 dias, marcadores `DUB`/`LEG`, banner CineSocial R$ 7,99 via PIX); `telaflix.lat` indexado como "TelaFlix" (crawl há 16 dias, "Top 10 hoje", `DUB`/`LEG`); `telaflix.org` no Gridinsoft (09/02/2026, "Tela Flix - Filmes e Séries Para Assistir", hosts `image.tmdb.org` + Cloudflare). **Kit (provado no `.lat`):** Next.js App Router + Turbopack, `pt_BR`, tema escuro — **não** é WordPress/DooPlay, não é IPS/videobox, não é Xtream. Catálogo servido por server components (RSC), sem endpoint `/api` de catálogo nos chunks JS.

**Ressalva honesta:** como `.store` e `.org` não respondem da VM, não foi possível comparar HTML/título/catálogo ao vivo entre eles. O que fecha o veredito único não é a comparação dos dois frontends — é que **os dois usam o mesmo player (VidCell)**, provado pelo código do frontend `.lat`.

### 3.2 Catálogo (o que dá para afirmar)

- **Filmes e séries, PT-BR, dublado e legendado** — provado pelo índice do buscador e, principalmente, pela **ficha do VidCell** (§3.3).
- **Cidade de Deus (TMDB 598):** presente. `GET /api/ficha?tipo=filme&id=598` → 200, 474 B: "Cidade de Deus", 2002, 130 min, Drama/Crime, nota 8.4, sinopse PT-BR, **versões: `[{id: "dub", rotulo: "Dublado"}]`** (só dublado).
- **Breaking Bad 1x1 (TMDB 1396):** presente. `GET /api/ficha?tipo=serie&id=1396&t=1&e=1` → 200, 831 B: "Breaking Bad", 2008, 59 min, episódio 1x1 "Piloto", **versões: `[{dub, "Dublado"}, {leg, "Legendado"}]`**.

### 3.3 A fonte por trás: VidCell (`vidcell.com`) — cadeia provada até o portão

No chunk `2vgmkl3bptwhf.js` (10.718 B) do `telaflix.lat`:

```js
let x = s.default.env.NEXT_PUBLIC_PLAYER_URL ?? "https://vidcell.com";
// filme → `/embed/filme/${tmdbId}`; série → `/embed/serie/${tmdbId}/${temporada}/${episodio}`
// iframe: src = `${x}${f}?abrir=1&voltar=1`, postMessage só aceita origin == vidcell
```

Ou seja: o TelaFlix **não tem fonte própria** — é um catálogo (TMDB) que iframa o player VidCell.

| Passo (VM) | Resultado |
|---|---|
| `GET https://vidcell.com/` | **200, 5.945 B** — "vidcell — Serviço de reprodução de vídeo." (landing mínima, sem catálogo próprio) |
| `GET /embed/filme/598` (CdD) | **200, 8.684 B** — shell Next.js, sem `.m3u8`/`.mp4` no HTML inicial |
| `GET /embed/serie/1396/1/1` (BB 1x1) | **200, 10.229 B** — shell Next.js, idem |
| `GET /api/ficha?tipo=filme&id=598` | **200, 474 B** — CdD, só dublado |
| `GET /api/ficha?tipo=serie&id=1396&t=1&e=1` | **200, 831 B** — BB 1x1 "Piloto", dub + leg |

O chunk do player `0-ux1-z4wnp1m.js` (314.710 B) contém o portão:

- **Tela de portão:** `h2 "Confirme que você é humano"` + `p "O vídeo começa assim que a verificação terminar."` + Turnstile (`theme: "dark"`, `language: "pt-br"`, `size: "flexible"`), script `https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit`.
- **Fluxo:** Turnstile resolvido → `POST /api/sessao` com `{turnstile: <token>, origem: <origem>}` → `{sessao, expira_em}` → `GET /api/fonte?...` com header **`X-Sessao: <sessao>`** → `{nome: "tocando", fonte: …}`; se `401` + `verificacao`, volta ao portão. Player video.js (hls.js implícito) — o formato final (HLS ou MP4) vive dentro do `fonte` que nunca foi obtido.

### 3.4 Tentativas de obter a fonte sem Turnstile (todas recusadas)

| Tentativa | Resultado |
|---|---|
| `GET /api/fonte?tipo=filme&id=598` (sem sessão) | **403, 55 B, `{"error":"origem_recusada"}`** |
| + `Origin: https://vidcell.com` + `Referer: .../embed/filme/598` | **403, 55 B, `origem_recusada`** |
| + `Origin: https://telaflix.lat` + `Referer: https://telaflix.lat/assistir/filme/cidade-de-deus` | **403, 55 B, `origem_recusada`** |
| + `X-Sessao: teste-falso-123` | **403, 55 B, `origem_recusada`** |
| `GET /api/fonte?tipo=serie&id=1396&t=1&e=1` (sem sessão) | **403, 55 B, `origem_recusada`** |
| `POST /api/sessao` com `turnstile: ""` | **403, 55 B, `origem_recusada`** (10,9 s) |

**Nenhum `.m3u8` ou `.mp4` foi obtido em nenhum passo.** O formato do objeto `fonte` é desconhecido porque a sessão que o destrava só existe após um Turnstile válido — e o token é validado no servidor da VidCell contra a Cloudflare.

### 3.5 Veredito — TelaFlix / VidCell

**NÃO PORTÁVEL (por desenho).** A única fonte é o player VidCell, que exige Turnstile humano antes de servir qualquer fonte (`/api/sessao` → `/api/fonte` com `X-Sessao`); iframe-only por desenho; sem API pública de streams. Vale para os 3 domínios — um veredito cobre todos. **Não criar probe; não pedir teste no celular para este veredito** — o teste confirmaria só que os domínios estão no ar e que o player toca no navegador; o Turnstile continuaria lá para qualquer IP, inclusive residencial. A única coisa que reabriria o caso seria o Turnstile sumir do embed da VidCell (reteste futuro).

**Duplicata?** Não é duplicata de nenhuma fonte já portada ou analisada. O VidCell é um player novo no mapa (não confundir com Vidy, VidSrc, MegaEmbed ou VidCellar). Se outro site aparecer usando `vidcell.com` como player, o veredito é o mesmo. **Fora do escopo?** Não — é PT-BR, filmes/séries, dublado + legendado, exatamente o perfil do King Cine. Só não é portável.

---

## 4. StreamFlix (`streamflix.live`) — NÃO PORTÁVEL (morto: domínio à venda)

### 4.1 O que responde hoje

- `GET http://streamflix.live/` (UA Chrome 131, 2026-12-09 00:27 −03): **HTTP 200, 6.989 B**, sem redirect, 1,74 s.
- `GET https://streamflix.live/`: **HTTP 200, 6.990 B**, sem redirect, 5,71 s. O http **não** redireciona p/ https.
- Corpo: página de parking, `lang="en"`, `robots: noindex,noarchive,nofollow`, título visível **"This domain is for sale"** + formulário "Contact the Owner" (`POST /saleform`). Zero menção a filmes, séries, player ou catálogo.
- DNS: A `198.18.179.21`; NS `ns1.park-my-domain.net.` / `ns2.park-my-domain.net.` — **nameservers de parking explícitos**. O bloqueio é no DNS do domínio, não gate de IP: nenhum IP (celular, BeamUp ou VM) veria outro site aqui.

### 4.2 O que o domínio já foi (Wayback)

- **2023-03-04** (15.634 B, `<title>Stream Flix</title>`): vendedor de **IPTV pago** em inglês — trial 24 h, "13,200 to 20,000 TV Channels and Over 50,000 VODs", M3U/MAG. Nada de streaming grátis; nada de PT-BR.
- **2024-08/09** (1.177–1.306 B): páginas mínimas — quase certamente já parking/erro.
- **2026-05-06** (64.815 B, `<title>StreamFlix - Assista Filmes e Séries Online | Lançamentos e Clássicos</title>`, `lang="pt-BR"`): site **PT-BR de filmes/séries grátis** — menu Filmes/Séries/Favoritos, 50 links "Assistir", player modal, player Plyr (`cdn.plyr.io`), pôsteres `image.tmdb.org`. Nenhum host de embed visível na homepage. CdD e BB **não aparecem** na homepage arquivada.

O NÃO PODE antigo (`PROXIMOS-PROVIDERS.md`: "MendigoFlix/StreamFlix/Vizer (fora do ar)") não registra domínio nem data — não dá p/ saber se se referia ao vendedor de IPTV (2023) ou ao site PT-BR (2026-05). **Não importa p/ o veredito:** as duas encarnações neste domínio morreram, e hoje o domínio está à venda.

### 4.3 Veredito — StreamFlix

**NÃO PORTÁVEL — MORTO.** Não há homepage de streaming, busca, ficha nem player no ar — nada a seguir. Nenhuma prova pendente: o parking é no DNS. O veredito só mudaria se o domínio voltasse a servir um site de streaming — aí seria uma re-triagem do zero. Nota: o nome "StreamFlix" é usado por outros serviços sem relação (`streamflix.app` na Play Store, `streamflix.web.app`) — nenhum investigado, fora do escopo.

---

## 5. OneFlix (`oneflix.us`) — NÃO PORTÁVEL (morto: domínio estacionado)

### 5.1 O que responde hoje

- `GET https://oneflix.us/` (UA Chrome 131, 2026-12-09 00:27 −03): **HTTP 302 → `https://ww17.oneflix.us/`, 0 B**. O http faz o mesmo 302.
- `GET https://ww17.oneflix.us/` (com `-L`): **HTTP 000, 0 B** — o host resolve (`198.18.179.6`), o handshake TLS 1.3 completa, e o servidor fecha a conexão com **"Empty reply from server"**.
- DNS: A `198.18.179.4`; `www` → `.5`; `ww17` → `.6`; NS `ns15.abovedomains.com.` / `ns16.abovedomains.com.` — **Above.com, parking**. O subdomínio `ww17` + esse padrão de NS/IPs é o fluxo padrão de domínio estacionado da Above.com. Não é gate de IP nem bloqueio de bot: é o domínio estacionado no DNS.

### 5.2 O que o domínio já foi (Wayback)

- **2025-12-06** (16.558 B, último snapshot antes do parking): `<title>OneFlix HD - Filmes e Séries Online Grátis 720p Full HD 1080p 4K</title>` — site **PT-BR de filmes/séries grátis**, vivo há 3 dias antes desta análise (o site morreu entre 2025-12-06 e 2026-12-09).
- Estrutura: `/filmes`, `/series`, `/animes`, `/novelas`, `/doramas`, `/favoritos`, `/streaming/<netflix|disney-plus|globoplay|...>`; fichas `/filme/<slug>-<ano>` e `/serie/<slug>-<ano>`; pôsteres TMDB; Cloudflare. O player/embed **não aparece** na homepage arquivada — o backend de vídeo só apareceria na ficha do título, que não foi arquivada. CdD e BB: sem snapshots arquivados (CDX vazio — não prova ausência no catálogo).
- O NÃO PODE antigo (`PROXIMOS-PROVIDERS.md`: "OneFlix/StartFlix/Donflix/RoboxFilme4k") é o **mesmo serviço**: mesmo domínio `oneflix.us`, mesmo título "OneFlix HD". A entrada antiga já o dava como descartado; a re-verificação ao vivo confirma que ele morreu de vez. **Confirmação, não reversão.**

### 5.3 Veredito — OneFlix

**NÃO PORTÁVEL — MORTO.** Não há busca, ficha nem player no ar. Nenhuma prova pendente (parking é no DNS). Nota: a busca aponta `oneflix.site` e `oneflix.pro` com o mesmo título "OneFlix HD" — outros domínios, **não investigados**; se o Davi mandar um deles, triar do zero como site novo.

---

## 6. Dattebane (`dattebane.com`) — FORA DO ESCOPO (só anime)

### 6.1 Catálogo — só anime do universo Naruto

- **Site:** https://www.dattebane.com/ — site próprio antigo (HTML customizado, `jquery.min.js`, JWPlayer via `content.jwplatform.com`). Título da homepage: `Naruttebane - Naruto - Principal`.
- Naruto Clássico (dublado e legendado), Naruto Dublado / Naruto Dublado HBO, Boruto — 293 episódios, Rock Lee (spin-off), Filmes do Naruto, Elfen Lied (subdomínio próprio `elfenlied.dattebane.com`), leitor de mangá (`leitor.dattebane.com`).
- **Idioma:** PT-BR dublado (1.041 ocorrências de "Dublado" na homepage; "Episódio" 2.070x) + opção legendada em parte do catálogo. **Zero filmes/séries live-action.** CdD e BB não existem no catálogo — nem se aplica testar.
- **Veredito de escopo:** **FORA DO ESCOPO**, mesmo caso do Tomato. Não é questão de bloqueio técnico — o conteúdo não entra no King Cine nem como fonte PT (anime) nem como substituta do MovieBox (anime dublado não substitui filmes/séries).

### 6.2 A fonte de vídeo (documentada, NÃO validada até o `ftyp`)

- **Player:** JWPlayer, com "Player 1 Padrão" e "Player 2 Experimental".
- **Host de mídia próprio:** `s01.dattebane.com`, URLs `/stream/<token>/<expiry>/...mp4` e `/download/<token>/<expiry>/...mp4` (HD MQ e FHD). URLs assinadas/tokenizadas — os valores exatos foram observados e são **omitidos deliberadamente** deste relatório.
- **Validação do MP4: não concluída.** O fetch direto do `.mp4` (UA de navegador, `Referer` da página do episódio, `Range: bytes=0-1023`) retornou **302 em loop** sem cookie, e com o cookie de sessão da homepage retornou **302 → `.../conteudo/Erro%20401`** (145 bytes). A homepage oferece "Corrigir Erro 401 (Lento)" — o stream é amarrado à sessão do site. Nenhum byte `ftyp` foi observado.
- Quirk: a homepage é servida com status **302 p/ ela mesma** (217.626 bytes de corpo); com `-L` entra em loop até o timeout.

**Nada a provar.** O veredito FORA DO ESCOPO está fechado a partir do catálogo. **Não criar probe; não pedir teste no celular.** Se um dia o King Cine ganhar uma seção de anime, o Dattebane voltaria à mesa — e aí o ponto a resolver seria o gate de sessão do MP4.

---

## 7. SeuFilme (`seufilme.mom`) — PRECISA DE PROVA (nenhum endereço responde da VM)

### 7.1 O domínio passado não responde HTTP

| Teste (VM, curl) | Resultado |
|---|---|
| `GET https://seufilme.mom/` (UA mobile Chrome) | **000, 0 bytes** — `curl: (52) Empty reply from server` (10+ tentativas: www/bare, http/https, HEAD, HTTP/1.0/1.1/2, UA mobile/desktop, headers completos de navegador) |
| `GET https://www.seufilme.mom/` / `http://seufilme.mom/` / `HEAD` / `/robots.txt` | **000, 0 bytes** em todos |
| `openssl s_client` (TLS) | Handshake **TLS 1.3 completo**, certificado ok — e logo depois `Empty reply from server` ao enviar o `GET` |

Ou seja: o servidor aceita a conexão TCP e o TLS, e **fecha sem responder HTTP**. Não é DNS (resolve), não é TLS (handshake ok), não é 403/Cloudflare (não há status nem challenge — há zero bytes). Padrões compatíveis: (a) servidor que derruba IPs de datacenter após o handshake; (b) backend morto/mal configurado; (c) domínio expirado. O registro externo aponta p/ (c) como hipótese forte (ver §7.2) — mas **só o teste no celular resolve entre (a) e (b/c)**.

### 7.2 O que se sabe do serviço por fora

- **Frente oficial de SEO: `seufilme.info`** (Cloudflare, 200, 19.445 bytes na home). Blog/portal que aponta p/ o player. Afirma: filmes e séries gratuitos em HD, dublados em PT-BR, sem cadastro e sem mensalidade; "o endereço do SeuFilme pode mudar periodicamente por questões técnicas" e a página `seufilme.info/novo-endereco/` "mantém sempre o link mais atualizado".
- **Página `seufilme.info/novo-endereco/`** (200, `last-modified: Fri, 04 Dec 2026 05:08:34 GMT`): o único link de saída p/ o player é **`https://riverlanes.site/seufilme/`**; a página lista como endereços antigos **`seufilme.mom`, `seufilme.pro`, `seufilme.net`**.
- **Catálogo alegado (texto da própria frente, NÃO verificado no player):** filmes por gênero + séries com temporadas completas, incluindo **Breaking Bad — 5 temporadas**, Peaky Blinders (6), The Office (9), Vikings (6), Narcos (3), The Crown (6), Dark (3), Seinfeld (9), True Detective (4), Succession (4), Brooklyn Nine-Nine (8), Sintonia (5). **Isso é copy de marketing, não prova de catálogo.** CdD não foi mencionada nas páginas lidas.
- **Registro do domínio `.mom`:** listado como **pending delete em 28/11/2026** (pendingdelete.net), registrado em 2025 — ou seja: **o domínio expirou/foi para deleção em 28/11/2026**, 11 dias antes desta análise. Consistente com o servidor não responder mais.
- **Busca web:** nenhuma outra fonte aponta um endereço de player funcional atual.

### 7.3 Os outros endereços — mesmo sintoma, e o "atual" dá 404

| Endereço | Resultado VM |
|---|---|
| `https://seufilme.pro/` | **000, 0 bytes** — empty reply (idêntico ao `.mom`) |
| `https://seufilme.net/` | **000, 0 bytes** — empty reply (idêntico ao `.mom`) |
| `https://riverlanes.site/seufilme/` ("atual" segundo a frente, 04/12) | **404, 58.296 bytes** — página padrão do **aaPanel** ("Sorry, the page you visited does not exist..."). A resposta veio com `Server: cloudflare` e `CF-RAY` — o request chegou à origem e o caminho não existe lá |
| `https://riverlanes.site/` (raiz) | **200, 2.028 bytes** — página "Hostname.one" (vhost padrão/estacionado) |

Leitura mais provável: **o endereço rotacionou após 04/12 e a frente de SEO está desatualizada** — ou o player nem está mais nesse host.

### 7.4 O que NÃO foi possível observar

- **Kit do player:** desconhecido (nenhum HTML do site). **Catálogo real:** não verificado. **Cadeia até o vídeo:** nenhuma. **Bloqueios:** nenhum observável — e também não há evidência de que não existam.
- **Wayback Machine:** o CDX lista snapshots de `seufilme.mom` com status 200 (19–30 KB; o mais recente em 14/08/2026) — mas o fetch do snapshot devolveu **HTTP 429 Too Many Requests** do `web.archive.org`. **429 é hard stop: não houve retry.** O conteúdo arquivado (kit/player da época) ficou sem leitura.

### 7.5 Veredito — SeuFilme

**PRECISA DE PROVA.** Prova exata:

1. **Abrir `https://seufilme.mom/` no navegador do celular do Davi** (ou `curl` no Termux dele, com UA de navegador). Se carregar: o bloqueio é só de datacenter e a análise recomeça do zero no endereço vivo (kit → busca → ficha → player → embed → vídeo, com CdD e BB 1x1 como títulos de teste). Se der o mesmo vazio/erro no celular: o domínio está morto e o veredito vira **NÃO PORTÁVEL (site morto)** até aparecer um endereço novo.
2. **Mesmo teste p/ `https://riverlanes.site/seufilme/` no celular** — se abrir lá, o 404 era artefato de IP/região e a análise segue por esse endereço.
3. **Se o `.mom` abrir no celular mas o player exigir login/captcha:** o veredito vira NÃO PORTÁVEL com o bloqueio nomeado.
4. **Não criar probe no BeamUp sem aprovação do Davi.** Se ele aprovar, a probe é `GET /` + `GET /seufilme/` (só status/bytes) nos dois hosts.

**Recomendação:** não portar nada agora; pedir o teste nº 1 ao Davi quando houver uma janela. O SeuFilme *alega* o catálogo certo (filmes + séries, PT-BR dublado, BB com 5 temporadas, grátis e sem cadastro), mas **nenhum endereço conhecido responde a partir da VM** e o domínio `.mom` expirou em 28/11/2026. Se o celular abrir o site, vale a análise completa — o serviço, se vivo, é exatamente o perfil que o King Cine procura.

---

## 8. O que precisa de prova (resumo)

| Frente | Prova exata | Se passar | Se falhar |
|---|---|---|---|
| **SeuFilme** (`seufilme.mom`) | Abrir `https://seufilme.mom/` (ou `riverlanes.site/seufilme/`) no navegador do celular do Davi ou `curl` no Termux | Análise completa do player (kit → busca → ficha → vídeo, CdD + BB 1x1) | **NÃO PORTÁVEL (site morto)** |
| **Rei dos Canais** (`api.reidoscanais.si`) | `curl` no Termux em `https://api.reidoscanais.si/channels` + um `/assistir/<id>` (ou probe no BeamUp, só com aprovação dele) | Triar os hosts de embed que a API devolver — **só p/ AOTV/IPTV, não p/ o King Cine** | Segue fora do escopo (TV ao vivo) |

**Nada desta leva vai p/ o King Cine nem p/ o repo de plugins agora.** TelaFlix/VidCell, StreamFlix, OneFlix, Assistir HD e Dattebane não precisam de prova (vereditos fechados por desenho, morte do domínio ou escopo).

## 9. Atualizações no `LISTA-PORTAR.md`

- **§2 (precisa de prova):** +1 linha — SeuFilme.
- **§3 (não portar):** +6 linhas — Rei dos Canais (fora do escopo TV), Assistir HD (`.site` nunca existiu + `.com` morto desde fev/2026), TelaFlix/VidCell (Turnstile por desenho), StreamFlix (domínio à venda), OneFlix (estacionado), Dattebane (só anime).
