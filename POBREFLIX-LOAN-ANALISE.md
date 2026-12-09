# PobreFlix (.loan) — Análise como fonte de vídeo

**Veredito: NÃO PORTÁVEL** — o site não tem fonte de vídeo do lado do servidor: o vídeo vem da extensão do navegador do usuário ou da API Xtream RedeMuvi, que exige login; o embed ainda é barrado pelo Cloudflare no datacenter.

**Data:** 2026-12-08. **Títulos de controle:** Cidade de Deus (TMDB 598 / tt0317248), Breaking Bad 1x1 (TMDB 1396 / tt0903747 — não chegou a ser usado: a cadeia morre antes do player).
**Site:** `https://pobreflix.loan/`. **Relacionados:** `https://redemuvi.com/` (landing da API), `https://api.redemuvi.lat/` (API Xtream), `https://embed.redemuvi.lat/` (player embed), `https://t.me/redemuviapi`.

## O que é o site

Frontend **p-stream v5.4.0** (fork do movie-web, `github.com/p-stream/p-stream`) — SPA React. O catálogo é o TMDB (metadados PT-BR, filmes e séries, com busca). O título do site é "PobreFlix - Ver e Assistir Filmes e Séries Online Grátis em HD". Não é WordPress/DooPlay, não é a rede Superflix/WarezCDN (nada de `warezcdn`, `superflixapi` ou `__siteplay` no bundle) — é outro animal.

O ponto decisivo: **a p-stream não tem nenhum scraper/fonte de vídeo embutido**. O vídeo vem de um destes dois lugares, ambos fora do alcance do addon:

1. **A extensão do navegador p-stream**, instalada pelo usuário (é ela que injeta os scrapers). Sem ela, o app não tem fontes. O próprio bundle diz: *"IMDb scraping requires either the browser extension or a custom proxy to be set up. Please install the extension or set up a proxy"*.
2. **Um backend próprio** (`VITE_BACKEND_URL`), que neste deploy está `null` no `/config.js` — ou seja, não há backend configurado.

O backend do operador é a **RedeMuvi API** (`api.redemuvi.lat`), um serviço estilo **Xtream Codes** — e o player embed é `embed.redemuvi.lat`.

## Cadeia passo a passo (da VM)

| Passo | Requisição | Resultado |
|---|---|---|
| 1. Homepage | `GET pobreflix.loan/` | **200, 26.574 bytes**, `Server: cloudflare`, `cf-cache-status: DYNAMIC`. Shell SPA ("You need to enable JavaScript to run this app"), cards em `/media/tmdb-movie-<id>-<slug>`, busca via TMDB. |
| 2. Config | `GET pobreflix.loan/config.js` | **200, 867 bytes**. `VITE_BACKEND_URL: null`, `VITE_CORS_PROXY_URL: ""`, `VITE_NORMAL_ROUTER: true`. Chave TMDB read embutida (não reproduzida aqui — é credencial do site, barrada para reuso). |
| 3. Bundle | `GET /assets/index-DnErvsoM.js` | **200, 531.597 bytes**. p-stream `5.4.0`. Zero ocorrências de `warezcdn`, `superflix`, `myembed`, `vidsrc`, `vidcloud`, `upcloud`, `rido`, `primewire`, `1embed`, `smashy`; zero `getSources`/`DEFAULT_SOURCES`/scraper embutido; `m3u8` aparece 1x (flag de proxy local). |
| 4. Página do título | `GET /media/tmdb-movie-598-cidade-de-deus` | **200, 20.976 bytes** — o mesmo shell SPA (metadados vêm da API TMDB no navegador, não há player nem embed no HTML). |
| 5. Busca (API RedeMuvi) | `GET api.redemuvi.lat/api/tmdb-search?query=Cidade de Deus` | **200** — retorna o CdD (id 598, `original_language: pt`). Endpoint aberto (é um proxy do TMDB). |
| 6. Catálogo (API RedeMuvi) | `GET api.redemuvi.lat/api/catalog/tmdb-ids` | **401** `{"error":"Credenciais obrigatórias (username e password)."}` |
| 7. Player API | `GET api.redemuvi.lat/player_api.php` (sem credencial) | **200** `{"error":"Faltam credenciais"}` — Xtream clássico, exige `username` + `password`. |
| 8. Stream | `GET api.redemuvi.lat/movie/598.mp4` | **Express 404** `Cannot GET /movie/598.mp4` (a rota Xtream é `/movie/<username>/<password>/<id>.mp4`). |
| 9. Embed | `GET embed.redemuvi.lat/movie/598` e `/movie/19995` | **403, ~1.819 bytes** — página de challenge do Cloudflare (`cdn-cgi/content?id=...`). O embed não abre do datacenter. |

## Bloqueios

- **Login obrigatório (por desenho):** a API RedeMuvi exige `username` + `password` para catálogo, `player_api.php` e streams. É o caso meuvod/HypeTV/Fidalgo: Xtream + credencial = barrado pela regra dura. Não há credencial pública/demo — e mesmo havendo, embutir credencial Xtream no repo é proibido.
- **Cloudflare challenge no embed:** `embed.redemuvi.lat` devolve 403 com challenge a partir do IP do datacenter. (Um teste no celular poderia mostrar o embed abrindo em IP móvel — mas não mudaria o veredito: o embed é um iframe, não uma URL de vídeo; o addon precisa do `.m3u8`/`.mp4` direto, e extrair isso do embed exigiria rodar o player, o que é barrado — sem headless/WebView no servidor.)
- **Sem Turnstile no site principal** — a homepage abre limpa (200). O bloqueio não é captcha; é ausência de fonte + login no backend.
- **Febbox:** o app tem a configuração `febboxKey: null` / `febboxUseMp4: false` — o Febbox (FEM) exige a chave do próprio usuário (mesmo caso do CineJoy: token por usuário, login, barrado). Não é uma fonte do site.
- **Xtream configurável:** existe o chunk `assets/xtream-wvOR6p2m.js` (cliente Xtream para o usuário configurar seu próprio host/usuário/senha) — confirma o modelo: o vídeo é trazido pela conta do usuário, não pelo site.

## Backend — é a rede Superflix/WarezCDN?

Não. O bundle não tem nenhum vestígio da rede Superflix/WarezCDN (sem `warezcdn.sbs`, `superflixapi.boats`, `__siteplay`, `data-playbackhandle`). O backend é a **RedeMuvi**, API própria estilo Xtream Codes (`player_api.php`, `/movie/`, `/series/`, `/live/`, `/api/catalog/*`), com embed próprio (`embed.redemuvi.lat`). O "API" do rodapé do pobreflix.loan aponta para `redemuviapi.lat`, que redireciona (301) para `redemuvi.com`.

## Comparação com os vereditos antigos

- **PobreFlixTV** ("Tudo 403; resto é WebView", 2026-12-08): outro site da mesma marca, veredito antigo. Este `.loan` é tecnicamente diferente (p-stream SPA, não o mesmo frontend), mas cai no mesmo lugar: não portável.
- **pobreflixhd.sbs** (leva Telegram 0/6): frontend white-label da rede Superflix/WarezCDN. O `.loan` **não** é dessa rede — o NÃO PODE da leva Telegram não cobre este domínio, mas o veredito é o mesmo por motivos diferentes (falta de fonte do lado do servidor + Xtream com login).
- **pobreflix-nixplay** (fork brunosoares9): morto com o nixplay virando Xtream. Sem relação direta com este domínio, além da marca.
- **Caso análogo mais próximo:** HypeTV BR (cliente Xtream, Turnstile obrigatório) e meuvod (credenciais Xtream embutidas) — o RedeMuvi é o mesmo padrão: Xtream com login.

## Por que nem o repo de plugins salva

Os providers do plugin rodam no celular (fetch com IP residencial), o que derruba gates de IP — mas aqui o bloqueador não é IP:

- **Addon (King Cine):** sem URL de vídeo alcançável do servidor. O site não serve vídeo; a extensão do navegador não existe no servidor; a API Xtream exige login.
- **Plugin repo:** um provider precisaria ou (a) falar com a API RedeMuvi — exige `username`/`password` do usuário, que o repo não coleta e não embute (regra dura); ou (b) replicar os scrapers da extensão p-stream — que são outro código (a extensão do p-stream), não estão neste site, e seriam uma análise separada, não deste domínio. O embed (iframe) não vira provider de plugin, que devolve URL de vídeo.

Um teste no celular **não** destrava: o login da RedeMuvi é exigido em qualquer IP, e a extensão p-stream é de navegador desktop (não roda no fluxo do Nuvio). Por isso o veredito é **NÃO PORTÁVEL**, não "PRECISA PROVA".

## Caminho do port

Não há. Nenhum dos dois destinos (addon / plugin repo) tem como alcançar o vídeo sem login do usuário ou sem a extensão do navegador.

## Linhas propostas para o LISTA-PORTAR.md (§3)

```md
| **PobreFlix (.loan)** (`pobreflix.loan`, 2026-12-08) | Frontend p-stream v5.4.0 (SPA, catálogo TMDB PT-BR) **sem nenhuma fonte de vídeo embutida**: o vídeo vem da extensão do navegador do usuário ou de backend próprio; o backend do operador é a API Xtream RedeMuvi (`api.redemuvi.lat`, `player_api.php` exige username+password, catálogo 401 sem credencial) e o embed (`embed.redemuvi.lat`) dá 403 com challenge do Cloudflare na VM. Sem URL direta de vídeo no servidor; credencial Xtream barrada pela regra dura. Ver `POBREFLIX-LOAN-ANALISE.md`. |
| **RedeMuvi API** (`api.redemuvi.lat`, `embed.redemuvi.lat`) | API Xtream Codes: catálogo e player exigem username+password (401 / `Faltam credenciais` sem eles); embed 403 Cloudflare na VM. Mesmo caso do meuvod/HypeTV (Xtream + credencial). Ver `POBREFLIX-LOAN-ANALISE.md`. |
```
