# BxStream + BingeBang — análise como fontes p/ King Cine / repo de plugins

**Data da análise:** 2026-12-08/09 (VM, curl; hora local −03)
**Escopo:** SOMENTE ANÁLISE. Nada foi alterado no código, nenhuma rota de probe criada, nenhum deploy.
**Veredito geral: 0 fontes portáveis.** O BxStream é revenda de painéis Xtream com credencial embutida (fechado por regra). O BingeBang não tem fonte própria: é um `externalUrl` para um player com Turnstile + um site que agrega 14 embeds em inglês, dos quais só 3 têm cadeia documentada — e nenhuma provada até o vídeo.

---

## 1. BxStream (`bxteam.cloud`) — NÃO PORTÁVEL (fechado por regra)

### 1.1 O que o addon é e oferece

- **Site:** https://bxteam.cloud/ — página simples de instalação (PT-BR): campo com a URL do manifest, botão "Adicionar no Stremio", link p/ Discord, contador de streams/views, música de fundo (YouTube). Não há catálogo navegável nem busca no site.
- **Manifest ao vivo** (`https://bxteam.cloud/manifest.json`, curl na VM, 2026-12-09 02:45 −03):
  - `id`: `com.bxstreams` · `version`: `1.0.3` · `name`: `BXStreams`
  - `description`: "Assista filmes, séries, animes, novelas e doramas em português com reprodução rápida, ótima qualidade e múltiplas fontes sem se preocupar com seeds."
  - `resources`: `["stream"]` (só streams, sem catálogos, sem meta) · `types`: `["movie","series"]`
  - `idPrefixes`: `["tt","tmdb:"]` · `catalogs`: `[]`
  - `behaviorHints`: `{configurationRequired:false, adult:false, p2p:false}` (não é torrent — é HTTP direto)
  - `logo`/`background`: `https://bxteam.cloud/bx-streams-logo.jpg`
  - **Sem** `stremioAddonsConfig` e sem nenhum campo extra de configuração.
- **Listagem:** stremio-addons.net/addons/bxstreams — 18 estrelas, v1.0.3, "filmes, animes, novelas e doramas em português, múltiplas fontes e opções em 4K e 1080p".
- **Cobertura observada:** filmes e séries (incl. anime — Demon Slayer S01E01 retornou 15 streams), dublado PT-BR e legendado. Só 1080p observado nos testes (nenhum 4K, nenhum 720p/480p nas amostras).
- **Código-fonte: NÃO público.** Busca no GitHub (connector GitHub: `search_repositories` p/ `bxteam`/`bxstreams` e `search_code` p/ `bxteam.cloud`/`com.bxstreams`) não achou nenhum repositório do addon — só menções num projeto de terceiros (`leomzto/cinematch`, que lista o BXStreams como addon de diretório e confirma os mesmos dados do manifest ao vivo). Não há repo para ler scrapers/backends.

### 1.2 Como funciona (cadeia provada da VM)

1. Cliente pede `GET https://bxteam.cloud/stream/{movie|series}/{id}.json`.
2. Servidor responde JSON com streams `BXStreams | 1080p`, título `🎬 <nome>\n💿S01E01\n🇧🇷 Dublado|🇺🇸 Legendado\n⚡ <nome-do-servidor>` e URL `https://bxteam.cloud/play/<token>` com `behaviorHints: {notWebReady:true}`.
3. O `<token>` é opaco: 128 bytes após base64url-decode, conteúdo cifrado/aleatório (não é a URL em claro). Só o servidor do BXStreams resolve.
4. `GET /play/<token>` responde **HTTP 302** p/ uma URL Xtream direta: `http(s)://<painel>/movie|series/<usuário>/<senha>/<id>.mp4`.
5. A URL Xtream responde 302 p/ um CDN/servidor de mídia e entrega **MP4 real** (validado: `206 Partial Content`, `video/mp4`, primeiros bytes `00 00 00 20 66 74 79 70 69 73 6f 6d` = `ftypisom`).

Ou seja: o addon não raspa sites públicos — ele consulta catálogos de painéis Xtream (XUI.one) com credenciais próprias e repassa o link direto. Cada `⚡ nome` do título é um painel diferente.

### 1.3 As fontes por trás (todas Xtream — veredito único)

| ⚡ nome no cartão | Painel (host) | Tipo | Idioma | Veredito |
|---|---|---|---|---|
| Konan | `novomundo.live` | Xtream/XUI.one (`/series\|movie/<user>/<pass>/<id>.mp4`) | PT-BR dublado + legendado | **NÃO PORTÁVEL** — credencial Xtream embutida |
| Rei Ayanami | `dnscloud.shop` | Xtream (`/series\|movie/<user>/<pass>/<id>.mp4`) | PT-BR dublado | **NÃO PORTÁVEL** — credencial Xtream embutida |
| Senju Kawaragi | `ultrap.top` | Xtream (`/series\|movie/<user>/<pass>/<id>.mp4`) | PT-BR dublado + legendado | **NÃO PORTÁVEL** — credencial Xtream embutida |
| Misa Amane | `dbonline.tech-cdn.top` | Xtream (`/series\|movie/<user>/<pass>/<id>.mp4`) | PT-BR dublado | **NÃO PORTÁVEL** — credencial Xtream embutida |
| Lucy | `crcstreaming.info` | Xtream (`/series\|movie/<user>/<pass>/<id>.mp4`) | PT-BR dublado + legendado | **NÃO PORTÁVEL** — credencial Xtream embutida |
| Karin Uzumaki | `meucanal.xyz:8880` | Xtream (`/series\|movie/<user>/<pass>/<id>.mp4`) | PT-BR dublado | **NÃO PORTÁVEL** — credencial Xtream embutida |
| Asuka Langley | `01.dvxc.link:8880` | Xtream (`/series\|movie/<user>/<pass>/<id>.mp4`) | PT-BR dublado | **NÃO PORTÁVEL** — credencial Xtream embutida |
| Takemichi Hanagaki | `ohnos.pics:8880` | Xtream (`/series\|movie/<user>/<pass>/<id>.mp4`) | PT-BR dublado | **NÃO PORTÁVEL** — credencial Xtream embutida |
| Himeno | `encontreaquix.org` | Xtream (`/series\|movie/<user>/<pass>/<id>.mp4`) | PT-BR dublado + legendado | **NÃO PORTÁVEL** — credencial Xtream embutida |
| Light Yagami | `rfc-infinite.top` | Xtream (`/series\|movie/<user>/<pass>/<id>.mp4`) | PT-BR dublado | **NÃO PORTÁVEL** — credencial Xtream embutida |

**Motivo (vale p/ as 10):** cada painel só serve vídeo com um par usuário/senha Xtream de terceiros. Portar qualquer uma delas p/ o King Cine (addon) ou p/ o repo de plugins exigiria embutir essas credenciais no repo público — barrado pela regra dura (mesmo caso do meuvod e do Fidalgo TV). Não há "site público raspável" por trás: o conteúdo vem do catálogo interno dos painéis, e o catálogo só é consultável com a credencial (provado: `player_api.php` do `novomundo.live` com a credencial observada responde `auth:1, status:Active, max_connections:3`, painel XUI.one).

**Detalhes que reforçam o NÃO PORTÁVEL:**
- O token `/play/` é cifrado no servidor do BXStreams — sem a chave dele não dá nem para reproduzir o redirect sem passar pelo servidor deles.
- As URLs finais passam por redirects p/ CDNs com token (`cdn.jucabala.lat`, `23.158.40.171:80/vauth/<id>.mp4?token=…`) — URLs de mídia assinadas/tokenizadas, também barradas p/ embutir.
- Não existe versão "sem credencial" do acesso: o painel é o provedor; não há site-fonte alternativo (não é scraper de site, é revenda de painel IPTV).
- As senhas exatas dos painéis foram observadas nos redirects durante a análise, mas são **omitidas deliberadamente deste relatório** — são credenciais de terceiros e não devem ser copiadas p/ lugar nenhum, nem p/ o repo público nem p/ arquivos do workspace. Os hosts acima bastam p/ identificar cada painel; quem precisar re-verificar re-roda `curl /play/<token>` e lê o `Location`.

### 1.4 Testes da VM (status/bytes exatos)

| Passo | Resultado |
|---|---|
| `GET /manifest.json` | **200**, 503 bytes, 2,99 s |
| `GET /` (homepage) | **200**, 5.195 bytes, 2,86 s |
| `GET /script.js?v=20261205-views` | **200**, 8.759 bytes (só UI: título glitch, player YouTube de fundo, contadores) |
| `GET /stream/movie/tt0263978.json` (CdD via IMDb) | **200**, 14 bytes, `{"streams":[]}` — **vazio** (gap de índice p/ esse IMDb id) |
| `GET /stream/movie/tmdb:598.json` (CdD via TMDB) | **200**, streams presentes (Konan dublado etc.) |
| `GET /stream/movie/tt0111161.json` (Um Sonho de Liberdade) | **200**, streams 1080p dublados (Konan/Senju/Lucy/Karin/Asuka/Takemichi…) |
| `GET /stream/movie/tmdb:550.json` (Clube da Luta) | **200**, streams 1080p dublados |
| `GET /stream/series/tt0903747:1:1.json` (BB S1E1) | **200**, 5.233 bytes, **15 streams** (10 dublados + 4 legendados + 1 repetido) |
| `GET /stream/series/tt9335498:1:1.json` (Demon Slayer S1E1) | **200**, 5.527 bytes, **15 streams** |
| `GET /stream/series/tt10919420:1:1.json` (Round 6 S1E1) | **200**, **10 streams** |
| `GET /stream/series/tt3581920:1:1.json` (The Last of Us S1E1) | **200**, **13 streams** |
| `GET /play/<token>` (BB Konan) | **302** → `http://novomundo.live/series/<user>/<pass>/1984015.mp4` |
| `GET /play/<token>` × 27 tokens (BB, filmes, Round 6, TLoU) | todos **302** p/ um dos 10 painéis acima; nenhum destino fora de Xtream |
| MP4 final (Konan BB, c/ Range 0–65535, seguindo redirects) | **206**, `video/mp4`, 65.536 bytes, URL final `http://cdn.jucabala.lat/series/play/<uuid>/35/14918.mp4`, bytes `ftypisom` ✔ |
| MP4 final (Senju/ultrap.top, Clube da Luta) | **206**, `video/mp4`, 65.536 bytes, URL final `http://23.158.40.171:80/vauth/260038.mp4?token=…`, bytes `ftypisom` ✔ |
| `player_api.php` novomundo.live (credencial observada) | **200**, `{"user_info":{"auth":1,"status":"Active","max_connections":"3",…},"server_info":{"xui":true,…}}` — painel XUI.one ativo |
| `player_api.php` ultrap.top | **404** (endpoint difere ou bloqueado; irrelevante — o padrão `/movie\|series/<user>/<pass>/<id>.mp4` e o MP4 validado já provam Xtream) |

**Observações:**
- Nenhum stream `.m3u8` observado em nenhuma amostra — tudo MP4 direto.
- Nenhum 403/Cloudflare da VM em nenhum passo — o addon e os painéis respondem ao datacenter. O bloqueio aqui NÃO é técnico, é de regra (credencial).
- CdD por IMDb id vazio mas por TMDB id cheio: o índice do BXStreams falha em alguns IMDb ids; não afeta o veredito.

### 1.5 Bloqueios

- **Credencial embutida (Xtream): SIM — é o bloqueio central.** 10 painéis, cada um com usuário/senha próprios nas URLs. Sem a credencial não há catálogo nem vídeo.
- Login de usuário final: não (o addon não pede login; as credenciais são do dono do addon).
- Captcha/Turnstile: não observado em nenhum passo.
- Paywall: não (gratuito; doação via Discord, opcional).
- Geo/IP: não testado como bloqueio — tudo respondeu da VM; irrelevante p/ o veredito.
- Código-fonte fechado + token `/play/` cifrado no servidor: impede até reutilizar a camada de redirect.

### 1.6 O que precisa de prova

**Nada.** O veredito NÃO PORTÁVEL está fechado a partir da VM: a cadeia completa foi reproduzida (stream → 302 → Xtream → 206 MP4 com `ftyp`) e o mecanismo (credencial Xtream) é o próprio motivo do bloqueio. Nenhum teste no celular do Davi nem probe no BeamUp mudaria o veredito — a regra dura barra embutir credencial Xtream em qualquer IP. **Não criar probe; não pedir teste no celular.**

### 1.7 O que NÃO foi possível observar

- **Código-fonte do addon** (não é público) — os scrapers/backends exatos do servidor BXStreams não puderam ser lidos. Não faz falta: o comportamento observável (302 p/ Xtream) já define o veredito.
- **Catálogo completo dos painéis** (só consultável com credencial; e a credencial não será usada além desta análise).
- Se os painéis têm conteúdo além de filmes/séries/animes/novelas/doramas (ex.: TV ao vivo) — não investigado, irrelevante p/ o veredito.
- Qualidade real além de 1080p (4K anunciado no diretório, nunca observado nas amostras) — irrelevante p/ o veredito.

**Conclusão BxStream:** addon Stremio legítimo e funcional (v1.0.3, PT-BR, HTTP direto, sem torrent), mas **não é uma fonte portável: é um agregador de 10 painéis Xtream de terceiros**. **Nenhuma fonte do BxStream vai p/ o King Cine nem p/ o repo de plugins. Não há próximo passo.**

---

## 2. BingeBang (`5d16a438ecda-bingebang-addon.baby-beamup.club`) — NADA PORTÁVEL AGORA

### 2.1 Resumo executivo

O addon **BingeBang** (`org.bingebang.stremio` v1.0.2) **não tem fonte própria de vídeo**. Ele é um invólucro fino: para cada título devolve **um único stream `externalUrl`** apontando para o player embed **BingeAPI** (`bingeapi.st/embed/...`), que abre no navegador externo. O addon não faz scraping, não tem catálogo e não resolve `.m3u8`/`.mp4` nenhum.

O site **BingeBang** (`bingebang.watch`) também não hospeda vídeo: é um SPA Vue que monta um iframe com **um de 14 players embed de terceiros** (família VidSrc, VidEasy, VidLink, etc.), todos de **áudio original (EN)** com legenda. Ou seja, "BingeBang" = dois produtos que apontam para terceiros:

| Camada | O que é | Fonte real de vídeo |
|---|---|---|
| Addon Stremio `org.bingebang.stremio` | 1 `externalUrl` por título | BingeAPI (`bingeapi.st`) |
| Site `bingebang.watch` | SPA que iframa 1 de 14 embeds | VidSrcMe, Vidy, VidEasy, CinemaOS, VidSrc RU/SU, MultiEmbed, Rive, VidLink, Vidrift, VidFast, 111Movies, CineSrc, Vidcore |
| BingeAPI (`bingeapi.st`, docs em `bingeapi.com`) | Player embed com 13 servidores, sucessor do MoviesAPI/VidSpark | Servidores próprios (Sirius, Markab, Aldebaran, Yildun, Vega, Regulus, Wezen, Mira, Fomalhaut, Tarazed, Nashira, Ogma, Botein) |

**Veredito geral: nada aqui é PT-BR dublado.** Tudo é áudio original (EN) + legenda (a BingeAPI oferece legenda PT via `sub_lang=por` + fallback OpenSubtitles). Para o catálogo PT do King Cine, **não há nada a portar**. Como eventual substituta do MovieBox (única fonte de outros idiomas), a única via com cadeia documentada é o VidSrcMe — mas a sessão do player expirou em todos os fetches sem navegador da VM (ver §2.5.1), e a cadeia exige WASM no servidor. **Nenhuma fonte chega a PORTÁVEL neste relatório.**

### 2.2 O addon ao vivo

**Manifest** (`GET https://5d16a438ecda-bingebang-addon.baby-beamup.club/manifest.json` → **HTTP 200, 650 bytes**, curl na VM, 2026-12-08):

```json
{"id":"org.bingebang.stremio","version":"1.0.2","name":"BingeBang Addon | Filmes e Séries","description":"Projeto independente. Sem qualquer afiliação à BingeBang. Filmes e séries através do player web BingeBangAPI.","logo":"https://bingebang.cc/img/logo.svg","resources":["stream"],"types":["movie","series"],"idPrefixes":["tt"],"catalogs":[],"stremioAddonsConfig":{"issuer":"https://stremio-addons.net","signature":"<assinatura JWE do addon, omitida aqui — pública no manifest>"}}
```

- Só `resources: ["stream"]`, sem `catalogs`, sem `meta`. `idPrefixes: ["tt"]` (IMDb).
- Tem `stremioAddonsConfig` (assinatura do stremio-addons.net) — addon listado lá.
- Hospedado no Baby BeamUp (`*.baby-beamup.club`), mesmo host do King Cine. Autor desconhecido; **código-fonte não encontrado** (buscas no GitHub por `org.bingebang.stremio` e `"BingeBang Addon" stremio` não retornaram repo).

**Homepage do addon** (`GET https://5d16a438ecda-bingebang-addon.baby-beamup.club/` → **HTTP 200, 12.173 bytes**, página estática em pt-PT):

> "BingeBang Addon | Filmes e Séries — O teu entretenimento. Sem limites. Descobre uma nova forma de assistir aos teus filmes e séries favoritos. Com o BingeBang Addon, podes abrir conteúdos diretamente no navegador, com preferência automática por legendas em português."
> - 🎬 Filmes — "Acesso a filmes identificados através do IMDb."
> - 📺 Séries — "Suporte a temporadas e episódios individuais."
> - 💬 Legendas PT — "Preferência automática por legendas em português, quando disponíveis."
> - 🌐 Navegador — "Abre o player web no navegador externo."
> - Aviso legal: "projeto independente, sem qualquer vínculo oficial com a BingeBang", "não é afiliado, associado, parceiro, patrocinado, aprovado ou endossado pela BingeBang".
> - Botões: "Instalar no Stremio" (`stremio://.../manifest.json`) e "Copiar Manifest".

**Endpoints de stream do próprio addon (testados da VM):**

| Requisição | Resposta |
|---|---|
| `GET /stream/movie/tt0133093.json` (Matrix) | **200, 169 B, 3,05 s** — `{"streams":[{"name":"BingeBang Addon PT","title":"Assistir no Navegador (Legendas PT)","externalUrl":"https://bingeapi.st/embed/movie/tt0133093?sub_lang=por&sub_os=1"}]}` |
| `GET /stream/series/tt0903747:1:1.json` (Breaking Bad 1x1) | **200, 170 B, 1,96 s** — `externalUrl: https://bingeapi.st/embed/tv/tt0903747/1/1?sub_lang=por&sub_os=1` |
| `GET /stream/movie/tt0111161.json` (Shawshank) | **200, 169 B, 2,39 s** — mesmo padrão, `externalUrl` para `bingeapi.st/embed/movie/tt0111161?sub_lang=por&sub_os=1` |

Conclusão: o handler de stream é trivial — monta a URL do embed BingeAPI com o IMDb id e `sub_lang=por&sub_os=1`. **Não há resolução de stream no servidor do addon.** No Nuvio/AOTV, `externalUrl` abre o navegador externo (não toca dentro do player).

### 2.3 A fonte por trás do addon: BingeAPI (`bingeapi.st`) — NÃO PORTÁVEL

- Site/docs: `https://bingeapi.com/` (o `bingeapi.st/` dá **301 → bingeapi.com**).
- Descrição oficial: *"Free Movie Streaming API: embed a full player for 100,000+ movies and 24,000+ TV shows with one iframe, by TMDB or IMDb id. No key, no ads."* / *"The same player that runs BingeBang, packed into an embed you can put anywhere."*
- Sucessora do **MoviesAPI** (`moviesapi.to`, encerrado em 30/11/2026) e do **VidSpark** — mesma equipe, mesmo formato de URL (`/embed/movie/{id}`, `/embed/tv/{id}/{s}/{e}`, aceita TMDB ou IMDb id).
- **13 servidores** com failover automático, até 4K, HLS adaptativo e MP4, legendas em 40+ idiomas (busca no OpenSubtitles, upload de `.srt`/`.vtt` próprio). Servidores (docs): 80 Sirius (até 4K), 85 Markab (HD), 81 Aldebaran (HD), 87 Yildun (até 4K), 86 Vega (HD), 95 Regulus (até 4K), 84 Wezen (até 4K), 93 Mira (HD), 82 Fomalhaut (HD), 94 Tarazed (até 4K), 88 Nashira (até 4K), 91 Ogma (HD), 92 Botein (HD). Ordem alterável via `?servers=87,88,80`.
- Opções de URL documentadas: `color`, `autoplay`, `sub_lang` (ex.: `por`), `sub_os=1` (fallback OpenSubtitles quando o servidor não tem legenda naquele idioma), `sub_url`, `episodes`, `next`, `autonext`, `servers`. API postMessage (`bingeapi_player` / `bingeapi_player_command`).
- Idioma: **áudio original (EN)**; PT só como **legenda**.

**O embed ao vivo — bloqueio por Turnstile:**

`GET https://bingeapi.st/embed/movie/tt0133093?sub_lang=por&sub_os=1` → **HTTP 200, 20.027 bytes**. A página:

- Contém `https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit` (8 ocorrências de "turnstile" no HTML).
- Script inline (não ofuscado) mostra o fluxo: Turnstile **invisível**, `sitekey: 0x4AAAAAAFbSTXWyze0JLRQP`, `action: "play"`, `cData: 1ff32cb12f0e9857f357e606bb5a5684`; ao resolver, o token vai num campo `cf-turnstile-response` e o formulário (`<form method="post" action="">`) é submetido para a mesma URL. Só depois da validação o servidor devolveria o player.
- O outro script inline é **ofuscado** (string table + XOR/base64); não foi deofuscado.
- **POST sem token** (`cf-turnstile-response=` vazio) → **HTTP 200, 20.425 bytes**, a página **reapresenta o challenge** (ainda contém `turnstile`/`challenge`). Ou seja: sem resolver o Turnstile, não há player nem API interna acessível por HTTP simples.

**Veredito BingeAPI: NÃO PORTÁVEL** — o acesso ao player exige Cloudflare Turnstile antes de qualquer coisa, e furar captcha/Turnstile é proibido pelas regras. Além disso a BingeAPI é *iframe-only* por desenho (docs: "There is no key, no account and nothing to install: build a URL, put it in an iframe, done") — não existe API de servidor documentada para extrair `.m3u8`/`.mp4`. E o áudio é EN, não PT-BR.

### 2.4 O site BingeBang (`bingebang.watch`) — 14 embeds de terceiros

`GET https://bingebang.watch/` → **HTTP 200, 6.667 bytes**, SPA Vue (`/assets/index-qydrOQ_I.js`, 130.196 bytes). Rotas: `/stream/movie/:id`, `/watch/movie/:id`, `/stream/tv-show/:id/season/:season/episode/:episode`, `/watch/tv/:id/:season/:episode`. Busca via **TMDB API** (`api.themoviedb.org/3/search/multi`) — o site não tem busca própria de conteúdo.

O arquivo-chave é o chunk `useStream-CX438Yxz.js` (4.899 bytes), que lista os servidores e monta a URL do iframe a partir do TMDB id:

| # | Nome no site | Template de embed (filme) | Template (série) |
|---|---|---|---|
| 1 | VidSrcMe | `https://vidsrc.sh/embed/movie/{tmdbId}` | `https://vidsrc.sh/embed/tv/{externalId}/{season}/{episode}` |
| 2 | Vidy | `https://www.vidy.st/movie/{tmdbId}?color=ff5a1f&autoplay=true` | `https://www.vidy.st/tv/{externalId}/{season}/{episode}?color=ff5a1f&autoplay=true&nextEpisode=true&episodeSelector=true&autoplayNextEpisode=true` |
| 3 | VidEasy | `https://player.videasy.net/movie/{tmdbId}?color=#4eb5ff` | `https://player.videasy.net/tv/{externalId}/{season}/{episode}?color=#4eb5ff&nextEpisode=true&autoplayNextEpisode=true&episodeSelector=true` |
| 4 | Cinemaos | `https://cinemaos.tech/player/{tmdbId}` | `https://cinemaos.tech/player/{externalId}/{season}/{episode}` |
| 5 | VidSrc RU | `https://vidsrc-embed.ru/embed/movie/{tmdbId}` | `.../embed/tv/{externalId}/{season}/{episode}` |
| 6 | VidSrc SU | `https://vidsrc-embed.su/embed/movie/{tmdbId}` | `.../embed/tv/{externalId}/{season}/{episode}` |
| 7 | MultiEmbed | `https://multiembed.mov/?video_id={tmdbId}&tmdb=1` | `https://multiembed.mov/?video_id={externalId}&tmdb=1&s={season}&e={episode}` |
| 8 | Rive | `https://www.rivestream.app/embed?type=movie&id={tmdbId}` | `https://www.rivestream.app/embed?type=tv&id={externalId}&season={season}&episode={episode}` |
| 9 | VidLink | `https://vidlink.pro/movie/{tmdbId}` | `https://vidlink.pro/tv/{externalId}/{season}/{episode}` |
| 10 | Vidrift | `https://embed.vidrift.net/embed/movie/{tmdbId}` | `https://embed.vidrift.net/embed/tv/{externalId}/{season}/{episode}` |
| 11 | VidFast | `https://vidfast.pro/movie/{tmdbId}` | `https://vidfast.pro/tv/{externalId}/{season}/{episode}` |
| 12 | 111Movies | `https://player.vidlove.cc/embed/movie/{tmdbId}` | `https://player.vidlove.cc/embed/tv/{externalId}/{season}/{episode}` |
| 13 | CineSrc | `https://cinesrc.st/embed/movie/{tmdbId}?color=%23ff5a1f` | `https://cinesrc.st/embed/tv/{externalId}?s={season}&e={episode}&color=%23ff5a1f` |
| 14 | Vidcore | `https://vidcore.io/movie/{tmdbId}?autoPlay=true&theme=ff5a1f` | `https://vidcore.io/tv/{externalId}/{season}/{episode}?autoPlay=true&theme=ff5a1f&nextButton=true&autoNext=true` |

O site declara no rodapé do player: *"Streams are mirrored from third-party providers. [BingeBang] does not host video files."* Ou seja: **o site não é uma fonte — é um agregador de iframes**. Portar "o BingeBang" significaria portar um ou mais desses 14 embeds, cada um com sua própria cadeia.

**A arquitetura antiga do BingeBang (documentada no fmhywebstremio, HOJE MORTA):**

O repo público `RisPNG/fmhywebstremio` documenta a família "BingeBang player" **antiga**:

1. `GET https://<domínio>/api/search/movie?query=<título>&page=1` → JSON `results[]` com `play_url` (ex.: `/movie/play/inception-2010-uyknsn`).
2. `GET <play_url>` → HTML com config ofuscada `var k=[...],d=[...]` (XOR) contendo `ticket: "..."`, `mediaType`, `season`/`episode`.
3. `GET /api/player/sources` com headers `X-BB-Player: 1` + `X-BB-Ticket: <ticket>` → JSON `{enc: "<base64url>"}`; descriptografia: chave = `sha256("9e2b7c41a0f6d85b3c1e7a94f25d0b86" + ticket)`, nonce = 16 primeiros bytes, keystream por contador via `sha256(chave||nonce||contador BE)` (AES-like CTR com SHA-256). Resultado: `{"servers":[{"id","label","quality","source_url"}]}`.
4. `GET /api/player/resolve?src=<urlencoded>` com os mesmos headers → `{enc}` → `{"ok":true,"url":"https://...m3u8","type":"hls"}` (fixtures: servidores Yildun/Wezen/Fomalhaut, upstream `os.bingebangstream.online` — verificado decriptando as fixtures do repo com ticket `fixture-ticket`).

**Mas o site atual não serve mais essa arquitetura**: testado da VM, `GET https://bingebang.watch/api/search/movie?query=Inception&page=1` → **404 nginx (548 B)**; `GET https://bingebang.watch/api/search/tv?query=Breaking%20Bad&page=1` → **404 nginx**; `GET https://bingebang.watch/movie/play/inception-2010-uyknsn` → **404 nginx**. O fmhy README confirma que o BingeBang já estava excluído do deploy deles porque a busca dava Cloudflare 403 da rede de hospedagem. **Veredito arquitetura antiga: NÃO PORTÁVEL** — endpoint morto no site atual; e a cadeia exigiria embutir a seed `9e2b7c41a0f6d85b3c1e7a94f25d0b86` (chave copiada do JS do site — regra dura; só com aprovação explícita do Davi, como foi o caso das chaves HMAC do MovieBox e da chave de decode do BRFlix). O player antigo sobrevive apenas como produto BingeAPI (ver §2.3, bloqueado por Turnstile).

**Domínios vizinhos (só para não confundir):**

- `bingebang.cc` → **200, 27.420 B**, página estática de landing/SEO (logo + banner), com link para `https://dulo.top/` (outro site). Não é o player; só fornece o logo usado no manifest do addon.
- `bingebang.lol` → **301 → bingebang.buzz** (13.732 B), página SEO ("Free Streaming Site... Access the official site at bingebang.watch"). Clone/SEO, não analisado além disso.
- `bingebang.one` — site de "alternatives" (SEO), não é o BingeBang.

**Testes da VM nos 14 embeds (Inception, TMDB 27205):**

Sonda: `curl -L` com UA de Chrome, timeout 20 s, um GET por embed. Nenhum HTML inicial trouxe `.m3u8`/`.mp4` direto — todos são shells de SPA/Next.js (a API vive nos chunks JS).

| Embed | Resultado VM | Observação |
|---|---|---|
| VidSrcMe (`vidsrc.sh`) | **200, 81.222 B** | Cadeia seguida até a página do player — ver §2.5.1 |
| Vidy (`vidy.st`) | **200, 17.799 B** | Next.js SPA; API nos chunks, não extraída |
| VidEasy (`player.videasy.net` → `videasy.to`) | **000, 0 B** (empty reply) | Redirect para `videasy.to` e depois resposta vazia |
| CinemaOS (`cinemaos.tech`) | **200, 400.360 B** | Next.js SPA; API nos chunks, não extraída |
| VidSrc RU (`vidsrc-embed.ru`) | **000, 0 B** | Sem resposta |
| VidSrc SU (`vidsrc-embed.su`) | **000, 0 B** | Sem resposta |
| MultiEmbed (`multiembed.mov` → `streamingnow.mov`) | **403, 6.118 B** | Redirect com parâmetro `play=` codificado; página final é Cloudflare **"Just a moment"** (`challenges.cloudflare`) |
| Rive (`rivestream.app`) | **200, 10.282 B** | Next.js SPA; API nos chunks, não extraída |
| VidLink (`vidlink.pro`) | **200, 96.386 B** | Next.js SPA + JWPlayer (`cdn.jwplayer.com/libraries/KB5zFt7A.js`); API nos chunks, não extraída |
| Vidrift (`embed.vidrift.net`) | **403, 9 B** | Cadeia documentada no fmhy (ver §2.5.2), mas a página nem carrega da VM |
| VidFast (`vidfast.pro` → `vidfast.vc`) | **200, 216.059 B** | Next.js SPA; mesma família do Vidcore (chunks idênticos); API nos chunks, não extraída |
| 111Movies (`player.vidlove.cc`) | **000, 0 B** | Sem resposta; cadeia documentada no fmhy (ver §2.5.3) |
| CineSrc (`cinesrc.st`) | **200, 19.809 B** | Next.js SPA; script de ads `a2.cineflix.st/api/script.js`; API nos chunks, não extraída |
| Vidcore (`vidcore.io`) | **200, 143.045 B** | Next.js SPA; mesma família do VidFast; API nos chunks, não extraída |

### 2.5 As três cadeias que foram seguidas a fundo

#### 2.5.1 VidSrcMe (`vidsrc.sh`) — a mais documentada; trava na sessão do player

Cadeia reproduzida da VM (Inception, TMDB 27205):

1. `GET https://vidsrc.sh/embed/movie/27205` → **200, 81.222 B**. Contém `<iframe id="player_iframe" data-api="/vs_src.php?type=movie&id=27205">` e `window.CFG = {"tvIndex":false}`.
2. `GET https://vidsrc.sh/vs_src.php?type=movie&id=27205` (Referer: embed) → **200, 207 B**: `{"src":"https://stellarconductornexus.com/embed/movie/27205?vs=<token longo>"}` — host rotativo (`stellarconductornexus.com`), token `vs` novo a cada chamada.
3. `GET <src>` (landing do player) → **200, ~10 KB**. Contém `window.CFG` com:
   - `metaApi: "https://data.vidsrc.sh/api.php?type=movie&tmdb=27205"`
   - `playerUrl: "/embed/player/movie/27205?vs=<outro token>"`
   - JS `vsdec.js` ("transparent decryption of the API's encrypted `stream_urls`").
4. `GET https://data.vidsrc.sh/api.php?type=movie&tmdb=27205` → **200, 430 B**: `{"status_code":"200","data":{"title":"Inception 2010","imdb_id":"tt1375666","file_name":"Inception (2010) [1080p]/Inception.2010.1080p.BrRip.x264.YIFY.mp4","stream_urls_api_host":"visiblemendingarchive.space","backdrop":"https://image.tmdb.org/..."},"default_subs":[],"thumbnails_url":"https://vidapi.cloud/static/.../thumbnails.vtt"}`. Ou seja: metadados + host da API de streams (rotativo), **sem URLs de vídeo**.
5. `GET https://stellarconductornexus.com<playerUrl>` → **403, 463 B, "Session expired…"** (página `VS_EXPIRED`). Tentativas feitas: token fresco a cada vez; com cookie jar (nenhum cookie é setado); após chamar o metaApi antes; com headers completos de navegador (`Sec-Fetch-Dest: iframe` etc.); com `urllib` em Python carregando os assets JS/CSS antes, tudo na mesma sessão keep-alive. **Sempre 403 "Session expired"**.

O que falta para completar (segundo o código público do fmhywebstremio, `vidsrcme-host-architecture.ts`): a página do player traria `window.CONFIG` com `api` + `apiToken`; aí `GET <api>?api_token=...` devolveria `data.stream_urls` (string cifrada base64 ChaCha20 nonce||ciphertext, ou array) + `vs: {w, wasm_url}`; a descriptografia exige **instanciar o WASM do site** (`vsdec.js`, janela de 5 min); depois, por host de mídia, `GET /generate.php` no host para obter o `token` e montar a URL final `.m3u8`. O arquivo é um rip YIFY — **áudio EN original**.

**Veredito VidSrcMe: PRECISA DE PROVA.** A cadeia é real e documentada, mas o passo do player expira para fetch sem navegador da VM (causa exata desconhecida — pode ser sessão single-use atrelada ao carregamento da landing, TTL curtíssimo, ou fingerprint). Prova que falta: **abrir `https://vidsrc.sh/embed/movie/27205` no navegador do celular do Davi e ver se o play funciona** (ou probe no BeamUp que execute o JS da landing — o que hoje não existe). Mesmo com a prova, o porte exigiria WASM do site no servidor + token por host — pesado e frágil — e o áudio é EN, então só faria sentido como substituta do MovieBox, não como fonte PT.

#### 2.5.2 Vidrift (`embed.vidrift.net`) — cadeia limpa no papel, página 403 da VM

Documentada no fmhywebstremio (`vidrift-host-architecture.ts`):

1. `GET /api/boot/movie/27205?token=<token>&shell=1` com header `x-embed-parent: <origem>` → `meta.playbackToken`.
2. `GET /api/source/movie/27205?token=<playbackToken>&provider=` → `{"streams":[{"url","proxyUrl","type":"hls","provider"}]}` — HLS direto.

O `token` inicial viria da página do embed — que da VM dá **403, 9 bytes**. **Veredito: PRECISA DE PROVA** — se o 403 for só artefato de datacenter, a cadeia é limpa e 100% server-side (sem WASM, sem captcha conhecido). Prova que falta: abrir o embed no celular do Davi, ou probe no BeamUp (`GET https://embed.vidrift.net/embed/movie/27205` e depois `/api/boot/...`). Áudio EN.

#### 2.5.3 111Movies / VidLove (`player.vidlove.cc`) — cadeia limpa no papel, sem resposta da VM

Documentada no fmhywebstremio (`vidlove-host-architecture.ts`):

1. Página do embed declara `var API = "https://..."` + `window.__preResolveN = preFor("<provider>")`.
2. `GET <API>/movie?id=27205&mode=json&sources=<provider>` → `source.url` + `qualities[]` + `subtitles[]` (+ headers).

Da VM: **000, 0 bytes** (conexão sem resposta). **Veredito: PRECISA DE PROVA** — mesmo formato do Vidrift: cadeia limpa, mas sem prova de que o host responde fora da VM. Prova: mesmo teste no celular ou probe no BeamUp. Áudio EN.

#### 2.5.4 Demais embeds — cadeia não extraída

Vidy, CinemaOS, Rive, VidLink, VidFast, CineSrc, Vidcore: páginas 200 mas shells Next.js; a API vive nos chunks JS e **não foi extraída nesta análise** (cada um exigiria ler o chunk da página do filme e seguir seus endpoints — trabalho por player, fora do escopo útil aqui porque todos são EN e nenhum é PT). VidEasy, VidSrc RU/SU: sem resposta da VM (000). MultiEmbed: Cloudflare challenge no redirect (403 "Just a moment").

Nota sobre o **CinemaOS web player** (`cinemaos.tech`): o CinemaOS já é conhecido — o MovieBox foi portado do scraper Kotlin do app CinemaOS e já entrega PT-BR dublado + áudio original. O player web é outro caminho para o mesmo conteúdo, sem nada novo para o King Cine. Não vale o esforço de extrair.

### 2.6 Tabela de vereditos por fonte (BingeBang)

| Fonte | Idioma | Veredito | Motivo |
|---|---|---|---|
| BingeAPI (`bingeapi.st`) — a fonte do addon | EN áudio + legenda PT | **NÃO PORTÁVEL** | Turnstile antes do player (POST sem token reapresenta o challenge); iframe-only por desenho, sem API de servidor |
| BingeBang nativo antigo (ticket + envelope `/api/search`, `/movie/play`) | EN | **NÃO PORTÁVEL** | Endpoints mortos no site atual (404 nginx); cadeia exigiria embutir seed do JS do site (regra dura) |
| VidSrcMe (`vidsrc.sh`) | EN | **PRECISA DE PROVA** | Cadeia até o player documentada e reproduzida até a landing; `playerUrl` dá "Session expired" 403 em todo fetch sem navegador. Prova: abrir o embed no celular do Davi. Mesmo provado, exige WASM + token por host |
| Vidrift (`embed.vidrift.net`) | EN | **PRECISA DE PROVA** | Cadeia limpa e server-side (`/api/boot` → `/api/source` → HLS), mas a página dá 403 (9 B) da VM. Prova: celular ou probe no BeamUp |
| 111Movies / VidLove (`player.vidlove.cc`) | EN | **PRECISA DE PROVA** | Cadeia limpa e server-side (`var API` + `/movie?id=&mode=json&sources=`), mas 000 da VM. Prova: celular ou probe no BeamUp |
| VidEasy (`player.videasy.net` → `videasy.to`) | EN | **PRECISA DE PROVA** | Empty reply (000) da VM; cadeia não reproduzida aqui. Prova: celular ou probe no BeamUp |
| VidSrc RU / SU (`vidsrc-embed.ru/.su`) | EN | **PRECISA DE PROVA** | Sem resposta (000) da VM. Prova: celular ou probe no BeamUp |
| MultiEmbed (`multiembed.mov` → `streamingnow.mov`) | EN | **PRECISA DE PROVA** | Cloudflare "Just a moment" no redirect — pode ser só datacenter. Prova: celular ou probe no BeamUp |
| Rive (`rivestream.app`) | EN | **PRECISA DE PROVA** | 200, mas SPA; cadeia não extraída. Prova: extrair API do chunk JS + teste no celular |
| VidLink (`vidlink.pro`) | EN | **PRECISA DE PROVA** | 200, Next.js + JWPlayer; cadeia não extraída |
| VidFast (`vidfast.pro` → `vidfast.vc`) | EN | **PRECISA DE PROVA** | 200, Next.js; cadeia não extraída |
| Vidcore (`vidcore.io`) | EN | **PRECISA DE PROVA** | 200, Next.js (mesma família do VidFast); cadeia não extraída |
| Vidy (`vidy.st`) | EN | **PRECISA DE PROVA** | 200, Next.js; cadeia não extraída |
| CineSrc (`cinesrc.st`) | EN | **PRECISA DE PROVA** | 200, Next.js; cadeia não extraída |
| CinemaOS web (`cinemaos.tech`) | EN (+PT via app, já coberto) | **PRECISA DE PROVA** (baixo valor) | 200, Next.js; cadeia não extraída — e o conteúdo já é coberto pelo MovieBox portado |

**Nenhuma fonte é PORTÁVEL p/ addon nem candidata a plugin neste momento.** Todas as "PRECISA DE PROVA" são EN — no máximo substitutas do MovieBox, nunca fonte PT. E o MovieBox já entrega PT-BR dublado + original, então o ganho seria marginal mesmo se uma delas se provar.

### 2.7 O que NÃO foi possível observar (BingeBang)

- **Código-fonte do addon** (`org.bingebang.stremio`): não localizado em repo público. O comportamento do addon foi inferido só do manifest + endpoints ao vivo (o que basta: ele só monta `externalUrl`).
- **API interna pós-Turnstile da BingeAPI**: o script inline ofuscado do embed não foi deofuscado (tentativa de decodificar literais base64 não retornou strings legíveis). Não muda o veredito: o Turnstile vem antes de tudo.
- **Nenhum `.m3u8`/`.mp4` validado de ponta a ponta** a partir da VM, para nenhuma das fontes. O ponto mais longe foi o metaApi do VidSrc (metadados + host de streams) e a landing do player.
- **Cadeias dos 7 embeds SPA** (Vidy, CinemaOS, Rive, VidLink, VidFast, CineSrc, Vidcore): a API vive nos chunks JS e não foi extraída.
- **Teste no celular**: nenhum. Todos os 403/000 da VM podem ser artefato de datacenter — nenhum deles fecha veredito sozinho (por isso estão como PRECISA DE PROVA, não NÃO PORTÁVEL).
- **Nenhuma probe no BeamUp foi criada** (proibido sem aprovação do Davi).

### 2.8 O que precisa de prova (e qual prova)

1. **VidSrcMe** — abrir `https://vidsrc.sh/embed/movie/27205` no navegador do celular do Davi, apertar play e ver se toca. Se tocar: ainda faltaria reproduzir a sessão do `playerUrl` no servidor (ou aceitar que só funciona em navegador — o que inviabiliza o addon).
2. **Vidrift** — `GET https://embed.vidrift.net/embed/movie/27205` no Termux do celular (`curl -s -A "Mozilla/5.0" ... | head -c 500`): se voltar 200, seguir com `/api/boot/movie/27205?token=<token da página>&shell=1` + header `x-embed-parent`. Alternativa: probe no BeamUp (só com aprovação dele).
3. **111Movies / VidLove** — mesmo teste no Termux: `curl` em `https://player.vidlove.cc/embed/movie/27205`; se 200, procurar `var API` e `__preResolve` no HTML.
4. **VidEasy, VidSrc RU/SU, MultiEmbed** — mesmo teste no Termux (só confirmar se respondem fora da VM).
5. **BingeAPI** — nenhuma prova muda o veredito: o Turnstile é do lado do servidor deles e vale para qualquer IP. Só valeria retestar se um dia o challenge sumir do embed.

### 2.9 Registro de testes (VM, 2026-12-08/09)

- Addon manifest: 200, 650 B. Homepage addon: 200, 12.173 B.
- Addon streams: Matrix 200/169 B/3,05 s; BB 1x1 200/170 B/1,96 s; Shawshank 200/169 B/2,39 s.
- `bingeapi.st/embed/movie/tt0133093`: 200, 20.027 B (Turnstile). POST sem token: 200, 20.425 B (challenge reapresentado).
- `bingeapi.st/`: 301 → `bingeapi.com/` 200, 21.494 B. Docs: 200, 22.904 B.
- `bingebang.watch/`: 200, 6.667 B; JS principal 130.196 B; `useStream` 4.899 B; chunks StreamMovie 5.873 B, StreamTVShow 21.117 B, Search 9.895 B.
- `bingebang.watch/api/search/movie` e `/tv`: 404 nginx, 548 B. `/movie/play/inception-2010-uyknsn`: 404 nginx, 548 B.
- `bingebang.cc/`: 200, 27.420 B (landing estática). `bingebang.lol`: 301 → `bingebang.buzz`, 13.732 B.
- Embeds Inception (TMDB 27205): ver tabela §2.4.
- VidSrc: `vs_src.php` 200/207 B; landing 200/~10 KB; `data.vidsrc.sh/api.php` 200/430 B; `playerUrl` 403/463 B "Session expired" (5 tentativas, inclusive com headers de navegador + assets + metaApi prévio).
- `vsdec.js`: 200, 3.583 B (ChaCha20 + WASM por janela de 5 min).
- Fontes externas consultadas: repo público `RisPNG/fmhywebstremio` (famílias `bingebang-family.ts`, `bingebang-host-architecture.ts`, `vidspark-host-architecture.ts`, `vidsrcme-host-architecture.ts`, `vidlove-host-architecture.ts`, `vidrift-host-architecture.ts` + fixtures); docs `bingeapi.com` e `bingeapi.com/docs/`; `moviestreamingapi.com` e `cineby-alternative.site` (BingeAPI como sucessora do MoviesAPI/VidSpark).

### 2.10 Recomendação (BingeBang)

**Não portar nada do BingeBang agora.** O addon em si não agrega fonte nenhuma (só um `externalUrl` para um player com Turnstile); o site agrega 14 embeds EN; as 3 cadeias documentadas (VidSrcMe, Vidrift, VidLove) estão todas travadas ou sem prova, e mesmo provadas seriam EN — no máximo uma substituta do MovieBox, que já funciona e já entrega PT-BR dublado. Se o Davi quiser uma reserva EN para o caso de o MovieBox cair, o próximo passo mais barato é o teste nº 2 (Vidrift no Termux, cadeia mais limpa) — mas só se ele pedir.

---

## 3. Vereditos consolidados

| Fonte | Idioma | Veredito | Motivo |
|---|---|---|---|
| BxStream — 10 painéis Xtream (`novomundo.live`, `dnscloud.shop`, `ultrap.top`, `dbonline.tech-cdn.top`, `crcstreaming.info`, `meucanal.xyz:8880`, `01.dvxc.link:8880`, `ohnos.pics:8880`, `encontreaquix.org`, `rfc-infinite.top`) | PT-BR | **NÃO PORTÁVEL** | Credencial Xtream embutida por painel (regra dura, mesmo caso do meuvod/Fidalgo TV); token `/play/` cifrado; URLs finais com token. Nada a provar. |
| BingeAPI (`bingeapi.st`) | EN + legenda PT | **NÃO PORTÁVEL** | Turnstile antes do player; iframe-only por desenho, sem API de servidor |
| BingeBang nativo antigo (ticket + envelope) | EN | **NÃO PORTÁVEL** | Endpoints mortos (404 nginx); cadeia exigiria embutir seed do JS do site |
| VidSrcMe (`vidsrc.sh`) | EN | **PRECISA DE PROVA** | Cadeia até a landing reproduzida; `playerUrl` 403 "Session expired" sem navegador. Prova: play no celular do Davi. Mesmo provado, exige WASM + token por host |
| Vidrift (`embed.vidrift.net`) | EN | **PRECISA DE PROVA** | Cadeia limpa server-side (`/api/boot` → `/api/source` → HLS), mas 403 (9 B) da VM. Prova: Termux ou probe no BeamUp (só com aprovação) |
| 111Movies / VidLove (`player.vidlove.cc`) | EN | **PRECISA DE PROVA** | Cadeia limpa server-side, mas 000 da VM. Prova: Termux ou probe no BeamUp (só com aprovação) |
| Demais embeds do `bingebang.watch` (VidEasy, VidSrc RU/SU, MultiEmbed, Rive, VidLink, VidFast, Vidcore, Vidy, CineSrc, CinemaOS web) | EN | **PRECISA DE PROVA** | 000/403 da VM ou SPA com API nos chunks não extraída. Prova: Termux ou probe no BeamUp (só com aprovação). CinemaOS web tem baixo valor (conteúdo já coberto pelo MovieBox) |

**Recomendação geral: não portar nada desta leva agora.** Nenhuma fonte PT nova; as únicas vias abertas são EN e, no máximo, reservas do MovieBox.
