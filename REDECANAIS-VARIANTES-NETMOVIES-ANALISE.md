# RedeCanais (3 variantes) + NetMovies — análise de portabilidade

Data: 2026-12-08. Quatro agentes em paralelo (um por site), a partir da VM. Só análise — nada de código, commit, probe ou deploy.

**Contexto do Davi (2026-12-08 18:19):** "Esses RedeCanais não são espelhos do principal, são outros com o mesmo nome." Confirmado: os três são sites diferentes entre si e diferentes do principal — kits, backends e bloqueios distintos. O principal (`www.redecanais.is`), já fechado antes, **nem existe mais como site**: hoje dá 301 para outro domínio (ver §5).

**Títulos de controle:** Cidade de Deus (filme, TMDB 598, IMDb tt0317248) e Breaking Bad (série, TMDB 1396).

## Resumo

| Site | Veredito | Motivo em uma linha |
|---|---|---|
| `www18.redecanais.in` | **PRECISA DE PROVA** | Cloudflare managed challenge 403 em tudo da VM; kit provável WordPress/DooPlay (via Wayback); falta probe no BeamUp ou curl no Termux |
| `redecanaisbr.com` | **NÃO PORTÁVEL** | VOD com CdD e BB, mas os 3 servidores do player são backends já barrados: RedeMuvi/Xtream (credencial embutida), SuperflixAPI e myembed |
| `www.netmovies.com.br` | **NÃO PORTÁVEL** | Serviço legal AVOD (licenciado, ~4.004 títulos), conta obrigatória + DRM Widevine/PlayReady/FairPlay; CdD e BB fora do catálogo |
| `redecanais.builders` | **PORTÁVEL (VOD)** | Melody CMS + player3; cadeia provada da VM até MP4 206 no R2 (CdD e BB 1x1); sem login, sem Turnstile, sem credencial; backend é o mesmo R2 do CineVeo/Vizer — porta nova para o mesmo acervo |

## 1. `www18.redecanais.in` — PRECISA DE PROVA

**Veredito em uma linha:** da VM tudo devolve o challenge gerenciado da Cloudflare — nenhuma cadeia provada, nenhum HTML obtido; falta a probe no BeamUp (ou curl no Termux) para decidir se o muro cai fora do IP de datacenter.

### 1.1 Homepage e bloqueio (VM, 2026-12-08 ~21:20 UTC)

| Caminho | Resultado |
|---|---|
| `GET /` (UA desktop Chrome 120) | **403, 5.217 bytes** — `Just a moment...`, `Cf-Mitigated: challenge`, CSP apontando `challenges.cloudflare.com` |
| Homepage (UA móvel Pixel 7 + Sec-Fetch) | **403, 5.610 bytes** |
| `GET /filmes/` | **403, 5.052 bytes** |
| `GET /?s=cidade+de+deus` | **403, 5.110 bytes** |
| `GET /sitemap.xml` | **403, 1.902 bytes** |
| `GET /robots.txt` | **200, 3.259 bytes** — robots gerado pela Cloudflare, não o do site |
| `http://` | **301 → `https://`** |
| `https://redecanais.in/` (sem www) | **000** (falha de conexão) |

Re-checagem minha (2026-12-08 21:21 UTC): home **403, 5.051 bytes** — o challenge persiste. Zero ocorrências de "turnstile" no HTML do challenge: é o challenge gerenciado JS da Cloudflare, não widget Turnstile. Não é 403 duro "Sorry, you have been blocked" (como a família Pobreflix) nem Turnstile por desenho (como RedeFlix/watched) — é o interstitial JS, que navegador real e IPs não-datacenter costumam passar.

- **DNS/NS:** `drew.ns.cloudflare.com` + `olga.ns.cloudflare.com` — par diferente dos outros dois (`.br`: penny/cesar; `.builders`: lorna/tate) → contas Cloudflare distintas.
- **Certificado TLS:** CN `redecanais.in`, SAN `*.redecanais.in`, Google Trust Services WE1, emitido 2026-11-22, expira 2027-02-20 — wildcard cobre a família de subdomínios numerados.

### 1.2 Kit — identificação via arquivo (o ao vivo está bloqueado)

- **Wayback não tem nenhum snapshot do `www18`** (CDX vazio). O mais próximo: snapshot do `www9.redecanais.in` de **2025-09-07, 200, 173.251 bytes** — **WordPress + tema DooPlay** (`/themes/dooplay-activated/`, 17× "dooplay", 30× "wp-content", `front.ajax.min.js`, `front.livesearch.min.js`), título *"RedeCanais - Assistir Filmes, Séries Online Dublado HD Grátis"*, busca padrão WP (`?s=`). Nenhum host de player visível na homepage arquivada.
- **CDX `*.redecanais.in` em 2026:** a família roda subdomínios numerados (www13, www14, www15, www17…) e as capturas são quase todas **403 challenge**. O que a família serve (pelo CDX): VOD (páginas `busca-tag/<filme>-...`), **TV ao vivo (`/ao-vivo/<canal>/`)** e tags de torrent (`download-...-torrent`). O challenge está ligado na família desde pelo menos fev/2026.
- Ressalva: o kit DooPlay é do `www9` em set/2025; o kit **atual** do `www18` não foi confirmado ao vivo. É a melhor identificação disponível, não uma prova. **CdD e BB no `www18` especificamente não foram verificáveis** (toda busca devolve challenge).

### 1.3 Cadeia até o vídeo — não provada

Nenhum passo além do challenge foi alcançável da VM. Se o kit DooPlay se confirmar no `www18`, a cadeia esperada é: ficha → `doo_player_ajax` → `embed_url` (embed de terceiro). **O host do embed é desconhecido** para a família `.in` — e é ele que decide o port: se for myembed/superflixapi/vaiquecol, vira duplicata de backend do NÃO PODE; se for algo aberto, pode virar provider novo.

### 1.4 Bloqueadores

- **Cloudflare managed challenge em 100% dos paths da VM.** Sem evidência de login obrigatório, pagamento ou credencial Xtream — simplesmente nada é visível atrás do challenge.
- **Gate por IP? Inconclusivo:** o IP da VM é datacenter; o comportamento no IP do BeamUp e no IP móvel é exatamente o que falta medir. Precedente desfavorável: a probe do principal no BeamUp também deu 403 challenge — mas era outro site/kit, não transfere o veredito.

### 1.5 Teste exato que falta

**Opção A — probe no BeamUp (preferida, mesmo padrão da probe do principal):** rota temporária que busca e devolve só status/bytes/flags de:
1. `https://www18.redecanais.in/` — se 200 + HTML com marcadores `dooplay`/`wp-content`, o muro caiu;
2. `https://www18.redecanais.in/?s=cidade+de+deus` — se 200, anotar o link da ficha;
3. a ficha do CdD — extrair o player (`doo_player_ajax` → `embed_url`) e buscar o embed;
4. a URL final de mídia — flags `hasExtM3u` / `hasMp4` + segmento 0.

Se a homepage seguir 403 challenge no BeamUp → **NÃO PORTÁVEL** (mesmo muro do principal, fechar no §3). Se passar, o port depende do host do embed achado no passo 3.

**Opção B — curl no Termux do Davi (IP móvel), um comando por vez:**

```
curl -s -o ~/rc18.html -w "HTTP:%{http_code} SIZE:%{size_download}\n" -A "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36" "https://www18.redecanais.in/"
```

Se 200: `grep -o -i "dooplay\|wp-content" ~/rc18.html`; depois repetir para `/?s=cidade+de+deus` e para a ficha, com `grep -o -i "embed_url\|iframe"` na ficha. Se 403 challenge também no celular → **NÃO PORTÁVEL** nem p/ addon nem p/ plugin (fetch-only não resolve challenge JS; sem headless/WebView no servidor, por regra dura).

## 2. `redecanaisbr.com` — NÃO PORTÁVEL

**Veredito em uma linha:** VOD com CdD e BB, mas os 3 servidores do player são backends já barrados — RedeMuvi/Xtream (credencial embutida), SuperflixAPI e myembed; nada de novo a portar.

### 2.1 O que o site é

- **VOD apenas (filmes + séries), sem TV ao vivo.** Zero ocorrências de "ao vivo" na home; navegação: `/filmes/`, `/episodios/`, `/explorar/`, `/em-breve/`, `/genero/<slug>/`.
- **WordPress + tema próprio `redecanaisbr`** (Yoast SEO v29.0) — **não** é DooPlay, não tem `adgate`, não tem Turnstile/captcha, sem login, sem paywall. Abre da VM sem bloqueio.
- Padrão de URL: filme `/filme/<slug>/`, série `/serie/<slug>/`, episódio `/episodio/<slug>-<t>a-temporada-episodio-<e>/`.

### 2.2 Cadeia medida da VM (curl, UA Chrome desktop)

| Passo | Resultado |
|---|---|
| `GET /` | **200, 32.079 bytes**, Cloudflare, sem challenge |
| `GET /?s=cidade+de+deus` | **200, 18.441 bytes** — acha `/filme/cidade-de-deus/` e `/serie/cidade-de-deus-a-luta-nao-para/` |
| `GET /?s=breaking+bad` | **200, 18.402 bytes** — acha `/serie/breaking-bad/` e `/filme/el-camino-a-breaking-bad-film/` |
| `GET /filme/cidade-de-deus/` | **200, 30.039 bytes** |
| `GET /serie/breaking-bad/` | **200, 31.204 bytes** — grade de episódios completa, ex. `/episodio/breaking-bad-1a-temporada-episodio-1/` |
| `GET /episodio/breaking-bad-1a-temporada-episodio-1/` | **200, 32.521 bytes** |
| `GET /wp-json/` | **200, 242.769 bytes** (não usado — a busca `?s=` já resolve) |

**Catálogo: CdD e BB 1x1 presentes.** Áudio dublado/legendado não verificável no HTML — os rótulos ficam no player (atrás dos backends abaixo).

### 2.3 Os 3 servidores do player (botões `data-url` + `data-tipo="iframe"`)

O `app.js` do tema (`/wp-content/themes/redecanaisbr/assets/js/app.js`, **200, 4.653 bytes**) só injeta o `data-url` num `<iframe>` — o vídeo vem 100% do backend escolhido. Em CdD e BB 1x1 são os mesmos 3:

| # | Nome no site | URL | Resultado |
|---|---|---|---|
| 1 | Servidor Principal | `https://redecanaisbr.com/movie/598` (filme) / `/tv/1396/1/1` (série) | **200, 15.869 bytes** — embed **RedeMuvi** (ver §2.4) |
| 2 | Servidor 2 | `https://superflixapi.boats/filme/tt0317248` / `/serie/1396/1/1` | **403, 25 bytes** "Your request was blocked." (Cloudflare) |
| 3 | Servidor 3 | `https://myembed.biz/filme/598` / `/serie/1396/1/1` | **200, 94.951 bytes** — página estacionada "Investidor.blog" |

Nenhum `.m3u8`/`.mp4` direto alcançado; a cadeia morre nos 3 backends.

### 2.4 Servidor Principal = RedeMuvi (o muro principal)

- A página `/movie/598` é um embed RedeMuvi white-label servido no próprio domínio: comentário `REDEMUVI IDIOMAS V24`, `window.__redemuviDirect = {"bases":["https://api.redemuvi.lat","https://api.redemuviapi.lat"], "s":"zn9jFsOWXOesmglLnH6laQ==", "i":"…", "d":"…"}` e player em `/assets/player.js?v=v46` (**200, 61.337 bytes**).
- O `player.js` (lido): descriptografa as credenciais embutidas no navegador (WebCrypto **AES-GCM**, `atob` + `crypto.subtle.decrypt`) e chama `player_api.php` com `username`/`password`. Comentário no código: *"V40: modo navegador. O player consulta a RedeMuvi direto daqui; nada passa pelo servidor do site."*
- Prova do auth Xtream: `GET https://api.redemuvi.lat/player_api.php?username=x&password=x&action=get_vod_streams&vod_id=598` → **200, 24 bytes, `{"user_info":{"auth":0}}`**.
- **Bloqueador: credencial Xtream embutida (cifrada) — barrado pela regra dura**, mesmo caso do meuvod/HypeTV. A API RedeMuvi (`api.redemuvi.lat` / `embed.redemuvi.lat`) **já está no NÃO PODE** (`LISTA-PORTAR.md` §3, via `POBREFLIX-LOAN-ANALISE.md`). A credencial não foi descriptografada nem extraída — só o mecanismo foi constatado.
- Detalhe: `/tv/598` (id de filme sem temporada/episódio) dá **301 → `/filme/tv-pirada/598/`** — irrelevante para o veredito.

### 2.5 Servidor 2 e 3 — backends já fechados

- **SuperflixAPI** (`superflixapi.boats`): 403 Cloudflare da VM; o backend **já está no NÃO PODE** ("só iframe, sem endpoint de vídeo"). Note que o CdD usa id IMDb (`/filme/tt0317248`) e o BB usa id TMDB (`/serie/1396/1/1`) — inconsistência do site, irrelevante.
- **myembed.biz**: da VM devolve **200, 94.951 bytes, a página estacionada "Investidor.blog"** — byte a byte o mesmo precedente do Mega Filmes (LEVA-5-SITES §2), que a probe no BeamUp já confirmou estacionado (`isParked: true`, 94.951 bytes). **myembed já está no NÃO PODE** (SeuSeriaDoTV, Mega Filmes, HypeFlix VIP).

### 2.6 Relação com os outros "RedeCanais"

- **Principal (`www.redecanais.is`): nenhuma relação de kit.** O principal era catálogo VOD com player `live.php`/`player3`, sem WordPress/DooPlayer. O `.br` é WordPress + tema próprio + RedeMuvi/myembed/superflixapi. Nomes iguais, tecnologias e backends diferentes.
- **`.builders`:** home **200, 172.579 bytes**, título *"RedeCanais✔️ - Assistir Animes, Séries, Novelas, Filmes, Doramas e Desenhos Online!"* — kit **player3** (mesma família do principal), sem WordPress, sem myembed/superflixapi/redemuvi na home. **Kit diferente do `.br`.**
- **`.in`:** não conecta da VM na checagem deste agente (HTTP 000); a checagem dedicada (§1) mediu 403 challenge consistente.
- **DNS (resolver da VM):** `redecanaisbr.com` 198.18.38.67, `www.redecanaisbr.com` .70, `redecanais.builders` .68, `www18.redecanais.in` .66, `www.redecanais.is` .69 — todos no mesmo bloco 198.18.38.66–70 atrás de Cloudflare (mesma infra/CDN, o que não prova mesmo operador, só mesmo front de borda). A home do `.br` não tem **nenhum** link externo — só o próprio domínio.

### 2.7 Duplicata? / O que falta

Como **site**, não é duplicata de provider do King Cine. Mas como **fonte de vídeo**, não traz nada de novo: os 3 backends já estão no NÃO PODE. **Nada que mude o veredito:** o muro não é gate de IP (Servidor 1 barrado por desenho — credencial Xtream; Servidor 2 backend fechado por desenho; Servidor 3 já provado estacionado do BeamUp). Teste no celular provaria apenas que o site toca para um humano — não ajuda nem o addon nem o plugin repo (que precisaria da credencial Xtream embutida, barrada). **O caso só reabriria se o site trocasse o Servidor Principal por um backend aberto.**

## 3. `www.netmovies.com.br` — NÃO PORTÁVEL

**Veredito em uma linha:** serviço legal de VOD (AVOD), com conta obrigatória e DRM; não é fonte aberta — CdD e BB nem estão no catálogo.

### 3.1 O que o site é (natureza do serviço)

- **Serviço brasileiro legal e licenciado de vídeo sob demanda, gratuito e mantido por anúncios (modelo AVOD, como Pluto TV)** — ex-locadora de DVDs que migrou p/ streaming. Não é site pirata, não há cadeia de embed de terceiro nem URL aberta de vídeo para portar.
- Evidência no próprio site:
  - Termos de uso (`/privacy-policy`, 200, 60.045 bytes, "São Paulo, 01 de Janeiro de 2015"): *"conteúdo digital comercializado pela LICENCIANTE"*, *"MATERIAL PROTEGIDO… de titularidade da NETMOVIES, seus afiliados, fornecedores, e eventuais terceiros detentores dos direitos e/ou da licença… protegidos pela legislação nacional e internacional relativa à propriedade intelectual"*, *"mediante pagamento pelo usuário"*, *"compra ou locação de conteúdo digital"*, *"cancelar a assinatura do NetMovies"* (FAQ 11).
  - FAQ (`/faq`, 200, 41.443 bytes): *"Você já registrou 3 dispositivos"* — limite de **3 dispositivos simultâneos por conta**.
  - Corroboração externa: Meupositivo ("mais de 2 mil filmes de graça online e de forma legal"), Canaltech (AVOD, ~2,5 mil títulos, anúncios a cada 10–12 min), Zigg ("2.500 títulos licenciados, a maioria dublada", cadastro por e-mail obrigatório). Slogan do site: *"Assista a Séries de TV e Filmes Online Grátis"*.
- **Tecnologia:** Next.js (SSR, `X-Powered-By: Next.js`, `x-nextjs-cache: HIT`) sobre a plataforma white-label **OTTVS** (`netmovies-service.ottvs.com.br`). **DRM por desenho:** servidores de licença Widevine + PlayReady + FairPlay em `license.ottvs.com.br` (`/widevine/api/LicenseProxy`, `/PlayReady/get.asmx`, `/fairplay/.../getCKCMessage`) + certificado FairPlay em `s3-ottvsmisc-01.ottvs.com.br`. Anúncios via Google Ad Manager (`pubads.g.doubleclick.net/gampad/live/ads?cmsid=2559115`, `timeInMinutesToNextAds: 10`).
- **Sem bloqueio de borda:** homepage abre da VM sem Cloudflare/Turnstile/captcha (0 ocorrências de `turnstile|hcaptcha|recaptcha|challenge` na home).

### 3.2 Homepage e acesso

| Passo | Resultado |
|---|---|
| `GET https://www.netmovies.com.br/` | **200, 23.693 bytes**, 2,35 s (Next.js, catálogo via API no cliente) |
| `GET /faq` | **200, 41.443 bytes** |
| `GET /privacy-policy` | **200, 60.045 bytes** |
| `GET /account/register` | **200, 14.680 bytes** (shell JS; cadastro pede e-mail + nome + senha) |
| `GET /search?query=cidade de deus` | **404, 26.376 bytes** ("Fora de cartaz" — a rota de busca é `/search/<termo>`, não `?query=`) |
| `GET /search/cidade-de-deus` | **200, 23.980 bytes** (shell; resultados via API) |
| `GET https://netmovies-service.ottvs.com.br/v1/browser` (base da API) | **500, 0 bytes** (precisa de path) |

### 3.3 Catálogo (via API oficial `POST /v1/browser/FindMedia`)

- **Catálogo grande e real: `TotalRecords: 4004`** (busca vazia — títulos licenciados de catálogo: clássicos, faroeste, terror, cinema nacional).
- **Cidade de Deus: AUSENTE.** Busca `"Cidade de Deus"` → **200, 2.870 bytes, `TotalRecords: 5`** — os 5 são outros filmes que contêm "de Deus" no título (`Em Defesa do Paraíso` id 150726, `Milagres do Amor`, `No Tempo de Deus`, `O Escolhido`, `Uma Jornada de Fé`). O filtro é por substring; se CdD existisse, seria o 1º hit.
- **Breaking Bad: AUSENTE.** Busca `"Breaking Bad"` → **200, 118 bytes, `TotalRecords: 0`, `Movies: []`**.
- Padrão de URL do site: ficha `/media/<slug>`; player `/player/<slug>/<id>`; busca `/search/<termo>`; catálogo `/catalog/<id>/<slug>`.

### 3.4 Cadeia até o vídeo — NÃO EXISTE caminho aberto

| Passo | Resultado |
|---|---|
| `GET /player/em-defesa-do-paraiso/150726` (sem login) | **200, 7.529 bytes** — shell "Loading..." com o prompt **"Faça o seu login"**; **zero `.m3u8`/`.mp4` no HTML** |
| Player real | Atrás de login + DRM (Widevine/PlayReady/FairPlay) + licença por sessão; os campos da API são `RentPrice`/`SVODPrice`/`FreePrice` (aluguel/compra/assinatura por título), não URL de vídeo |
| Embed de terceiro (myembed, vaiquecol, superflix, warezcdn, vidsrc etc.) | **Nenhum** — player próprio OTTVS, sem iframe externo |

### 3.5 Bloqueadores (todos por desenho do serviço, não por IP)

1. **Conta obrigatória (login por e-mail)** p/ assistir — criar/usar conta = credencial, barrado pela regra dura; e o player nem carrega sem ela.
2. **DRM (Widevine + PlayReady + FairPlay)** — mesmo com conta, não há `.m3u8`/`.mp4` aberto para o addon servir; furar DRM está fora de questão.
3. **Conteúdo licenciado pago por anúncios** — portar seria republicar catálogo de serviço legal, fora do escopo do King Cine e do repo.
4. **Catálogo não cobre os títulos de controle** — CdD e BB nem existem lá.

### 3.6 Duplicata? / O que falta

Não se aplica: nada do catálogo dele está no addon (CdD e BB ausentes), e o modelo (conta + DRM + licença) não duplica nenhum provider existente — é outra categoria de serviço (AVOD legal, mesma prateleira de Pluto TV / Mercado Play / Runtime). **Nada que mude o veredito:** nem probe no BeamUp nem teste no celular mudam nada — o bloqueio não é IP (o site abre da VM, 200) e sim a natureza do serviço. A única coisa que reabriria o caso seria o NetMovies expor vídeo aberto sem login/DRM, o que contradiz o modelo de negócio dele.

## 4. `redecanais.builders` — PORTÁVEL (VOD)

**Veredito em uma linha:** Melody CMS + player3; cadeia provada da VM até MP4 206 no R2 (CdD e BB 1x1); sem login, sem Turnstile, sem credencial. O backend é o mesmo R2 do CineVeo/Vizer — porta nova para o mesmo acervo, não arquivos novos.

### 4.1 Homepage

| Passo | Resultado |
|---|---|
| `GET https://redecanais.builders/` | **200, 174.371 bytes, 2,1 s** — Cloudflare (`Server: cloudflare`) mas **sem challenge, sem Turnstile, sem 403** |
| Kit | **Melody CMS** (`MELODYURL`, `/templates/echo/`, `/player3/query.js`, `/js/home-core.v1.js`) — PT-BR. Título: *"RedeCanais✔️ - Assistir Animes, Séries, Novelas, Filmes, Doramas e Desenhos Online!"* |
| Login/captcha | Sem login para navegar (`/login.php` existe, não é exigido); 0 ocorrências de `turnstile\|hcaptcha\|recaptcha` na home |
| Busca | `GET /search.php?keywords=…` (Melody, param `keywords`) |

O header `content-security-policy: frame-ancestors` lista a família inteira de espelhos do operador: `redecanais.builders`, `redecanaisby.icu/.me/.deals/.dog/.cv/.my`, `*.redecanais.study/.wtf/.bid/.solutions/.courses/.gay`, `redecanaiseu.baby`, `*.redecanais.diy`. A home linka os parceiros da mesma família já conhecida: `cineveo.cfd`, `cineveo.online`, `futemaxxx.vip`, `pipocacine.art`, `pobreflixpb.lol`, `redeflixapi.bar`, `vizer.courses`, `pobreflixfree.homes`, `pobreflixtv.li`, `pobreflixtvfree.best/.cfd` — os mesmos que a home do RedeFlix lista.

### 4.2 Catálogo — os dois títulos de controle existem

| Passo | Resultado |
|---|---|
| `GET /search.php?keywords=cidade+de+deus` | **200, 33.197 B** → `/cidade-de-deus-2002-1080p_000002f10.html?audio=dub` (+ `cidade-de-deus-10-anos-depois`, `cidade-de-deus-a-luta-nao-para` série) |
| `GET /search.php?keywords=breaking+bad` | **200, 33.136 B** → `/breaking-bad-lista-de-episodios_000007c2d.html?audio=dub` (e `breaking-bad-film-2019-1080p`) |
| Padrão de URL | `/<slug>-<ano>-1080p_<hex>.html?audio=dub\|leg` (filmes); `/<slug>-lista-de-episodios_<hex>.html` (séries); episódios `/breaking-bad-1a-temporada-episodio-01_03b9b1316.html?audio=dub` |

### 4.3 Cadeia até o vídeo — VOD (provada)

**Cidade de Deus (filme, dublado):**

| Passo | Resultado |
|---|---|
| `GET /cidade-de-deus-2002-1080p_000002f10.html?audio=dub` | **200, 74.590 B** — iframe `Player` src=`/player3/server.php?categoria=vod&server=XT&subfolder=movie&vid=m598.mp4&audio=dub` (também há `/embed.php?vid=000002f10`, não usado) |
| `GET /player3/server.php?categoria=vod&server=XT&subfolder=movie&vid=m598.mp4&audio=dub` | **200, 22.490 B** — player hls.js; `SOURCE_URL = "/player3/server.php?action=resolve&vid=m598.mp4&audio=dub"` |
| `GET /player3/server.php?action=resolve&vid=m598.mp4&audio=dub` | **200, 633 B, `application/json`** → `{"ok":true,"src":"https://0d3ee512ddb2064db8c1eafc41b678e9.r2.cloudflarestorage.com/cinevods/filmes/598.mp4?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Expires=18000&…","download":"/download.php?vid=m598.mp4&audio=dub&exp=…&sig=…"}` |
| `GET Range 0-1023` na URL assinada | **206, 1.024 B, `video/mp4`** — `ftyp isom/iso2/avc1/mp41` confirmado por `od` (bytes reais). `HEAD` na mesma URL → **403** (a assinatura quebra no HEAD — mesmo comportamento do Vizer; usar GET com Range) |
| Resolve sem `Referer` e sem cookies | **200, 633 B, mesmo JSON** — não exige nada |

Re-checagem minha (2026-12-08 21:21 UTC): o `resolve` do CdD devolve **200 com `ok:true` + `src` R2** (`cinevods/filmes/598.mp4`, `X-Amz-Expires=18000`, `Cidade de Deus.mp4`) — a porta está aberta agora.

**Breaking Bad 1x1 (série, dublado):**

| Passo | Resultado |
|---|---|
| `GET /breaking-bad-1a-temporada-episodio-01_03b9b1316.html?audio=dub` | **200, 73.997 B** — iframe `server.php?categoria=vod&server=XT&subfolder=series&vid=e1396-1-1.mp4&audio=dub` |
| `GET …/server.php?action=resolve&vid=e1396-1-1.mp4&audio=dub` | **200, 641 B** → `…r2.cloudflarestorage.com/cinevods/series/1396/t1/e1.mp4?X-Amz-…Expires=18000…` |
| `GET Range 0-1023` | **206, 1.024 B, `video/mp4`, `ftyp isom` confirmado** |

**Áudio:** `audio=leg` resolve para **o mesmo arquivo** nos dois títulos (`cinevods/filmes/598.mp4` e `cinevods/series/1396/t1/e1.mp4` idênticos ao `dub`) — o parâmetro não muda a URL; o arquivo único provavelmente carrega as duas faixas (ou a distinção dub/leg é só rótulo na ficha). O provider deve tratar como 1 stream por título/episódio, não 2.

**Padrão do `vid` (construtível por TMDB id):** filme `m<tmdb>.mp4` (`m598.mp4`); série `e<tmdb>-<temporada>-<episódio>.mp4` (`e1396-1-1.mp4`). URL assinada expira em 5 h (`X-Amz-Expires=18000`) — **fresco por request**, com proxy + sufixo `.mp4` (mesmo padrão FSHD/FilmeFlix).

### 4.4 Cadeia até o vídeo — TV ao vivo (provada, mas ver ressalva §4.6)

| Passo | Resultado |
|---|---|
| `GET /canais-de-tv/` | **200, 153.220 B** — título *"Canais de TV ao Vivo"*, **127 canais** (`window.tvChannels`), inclui Globo (RJ), SBT, Record, Band, ESPN, Premiere, SporTV, HBO. **Diferença para o principal: no `www.redecanais.is` este path dava 403 challenge; aqui abre da VM.** |
| `GET https://redeflixapi.my/canal/globo-rj` | **200, 3.299 B** — iframe `/playerkys/index.php?channel=globo-rj&v=1796764245` |
| `GET /playerkys/index.php?channel=globo-rj` | **200, 3.250 B** — `window.__RF_INITIAL_CONFIG` com `liveTicket` + `viewerToken`, player Clappr + p2p-media-loader-hlsjs |
| `GET /canal-source.php?vt=<viewerToken>&channel=globo-rj` + headers `X-RF-Live-Ticket` / `X-RF-Viewer-Token` | **200, 273 B** → `{"url":"https://hls.redecanaisby.cv:8443/live/<epoch>/<token>/globo-rj/live.m3u8","mode":"restream","restream_mode":"edge_redecanaisby","ready":true,…}` (sem tokens válidos → **403 `{"error":"Abra o player para carregar o canal."}`**) |
| `GET` master HLS | **200, 953 B, `application/vnd.apple.mpegurl`, `#EXTM3U`** |
| `GET` segmento `seg1796737288.ts` | **200, 3.094.292 B, `video/mp2t`**, byte de sync TS `0x47`, `FFmpeg` no header |

### 4.5 Bloqueadores — nenhum no caminho do vídeo

- **Sem login, sem pagamento, sem Turnstile/captcha** em nenhum hop testado (home, busca, ficha, `server.php`, `resolve`, `/canais-de-tv/`, `canal-source.php`, R2, HLS).
- **Sem Cloudflare challenge no `.builders`** — tudo 200 da VM, incluindo o `resolve` e o R2.
- **Ad-gate de popunder — NÃO é bloqueio de playback:** `/js/rc-popunder.js?v=gate-20261207-sequence` (**200, 7.771 B**, lido na íntegra) abre 2 abas de anúncio no primeiro clique fora do player (`/ad-gate.php?etapa=1/2`, progresso em `localStorage` `rc.ad-gate.v1`, 12 h/24 h) + upsell VIP (`redecanaisvip.top`). Ele **não roda em iframes nem nos paths `/player3|/player|/embed`**, nunca esconde/bloqueia o player, e o `resolve` não verifica nenhum token de gate — o vídeo sai por `curl` sem cookie nenhum. É monetização, irrelevante para o addon. (Bem diferente do ad-gate do `hypeflix.club`, que trava o DooPlayer com 403.)
- **Anti-devtools cosmético:** o `server.php` tem trap que redireciona para `cineveo.cfd` ao abrir DevTools (F12/Ctrl+Shift+I) — não afeta fetch.
- **Nenhuma credencial Xtream embutida:** `server=XT` é só um rótulo; o `resolve` devolve R2 direto, sem usuário/senha em nenhuma URL. A URL assinada do R2 é presigned por request (não é credencial para embutir no repo — o provider chamaria o `resolve` fresco, como FSHD/FilmeFlix fazem com o Abyss).

### 4.6 O que falta (antes de portar)

Nada que mude o veredito de VOD — a cadeia já está provada da VM. Só estas confirmações, na ordem:

1. **Sanity check no IP do BeamUp (opcional, rápido):** `GET https://redecanais.builders/player3/server.php?action=resolve&vid=m598.mp4&audio=dub` → precisa dar 200 com `ok:true` + `src` R2; depois `GET Range 0-1023` na URL → 206 `video/mp4`. Se o BeamUp passar, o port é direto (provider: busca `search.php?keywords=` → ficha → iframe `server.php` → `resolve` → R2 pelo proxy com `.mp4`).
2. **Decisão de escopo:** VOD é o port limpo. A **TV ao vivo depende do serviço RedeFlix** (`redeflixapi.my`, o mesmo serviço pago/com Turnstile do NÃO PODE §3) — o caminho ao vivo funcionou da VM sem gate, mas os tokens (`liveTicket`/`viewerToken`) são de vida curta e o upstream é o serviço pago; portar os 127 canais é uma decisão separada do Davi, não um corolário do VOD.
3. **Decisão de duplicata de backend:** como o acervo é o mesmo do CineVeo/Vizer (ver §5), o ganho real do port é só a porta que abre do servidor — vale portar este **em vez de** (ou antes de) destravar o CineVeo, não junto.

## 5. Relações entre os 4 sites e com o principal

**O Davi tinha razão: mesmo nome, sites diferentes.** Os três "RedeCanais" desta leva usam kits diferentes, backends diferentes e bloqueios diferentes:

| Site | Kit | Ao vivo da VM | Backends de vídeo |
|---|---|---|---|
| `www18.redecanais.in` | WordPress/DooPlay (via snapshot www9, 2025-09) | 403 challenge em tudo | Desconhecido (nenhum HTML) |
| `redecanaisbr.com` | WordPress, tema próprio `redecanaisbr`, Yoast SEO v29.0 | 200, 32.079 B; busca funciona | RedeMuvi/Xtream + superflixapi + myembed (todos NÃO PODE) |
| `redecanais.builders` | Melody CMS (`player3`) | 200, 174.371 B | R2 `cinevods` próprio (mesmo do CineVeo/Vizer) |
| `www.redecanais.is` (principal, análise anterior) | Catálogo VOD, player `live.php`/`player3` | Homepage 200, `/canais-de-tv/` 403 challenge | Desconhecido (nunca chegou ao vídeo) |

- **DNS (mesmo bloco, IPs contíguos — mesmo hospedeiro):** `redecanais.builders` 198.18.38.68 · `www18.redecanais.in` 198.18.38.66 · `redecanaisbr.com` 198.18.38.67 · `www.redecanais.is` 198.18.38.69. Mesmo front de borda (Cloudflare) — não prova mesmo operador, só mesma infra.
- **O principal morreu:** `www.redecanais.is` hoje dá **301** (minha checagem: com `-L` cai em `ww1.redecanais.is`, 200, 215.883 bytes; o agente do `.in` mediu 301 → `agenda-cultural-sul.pages.dev`). O domínio foi reaproveitado — a análise anterior dele (§3 do LISTA-PORTAR) descreve um site que não existe mais. O `.builders` é o mesmo kit do principal (Melody/`player3`), com regras de borda mais frouxas (o `/canais-de-tv/` que era 403 no `.is` abre aqui), e os IPs contíguos + a lista de espelhos do CSP amarram os dois ao **mesmo operador**.
- **Backend de vídeo do `.builders` — DUPLICATA do CineVeo/Vizer:** o R2 é byte a byte o mesmo — mesmo bucket `0d3ee512ddb2064db8c1eafc41b678e9.r2.cloudflarestorage.com`, mesmos paths `cinevods/filmes/598.mp4` e `cinevods/series/1396/t1/e1.mp4`, mesmo prefixo de credencial `b02f9905…`, mesma expiração de 5 h. É o **mesmo backend do CineVeo** (`cineveo.cfd`, LISTA §2 — 403 duro da VM) e do **Vizer** (`vizer.courses`, cadeia provada no celular 2026-12-08). **Não é duplicata de nenhum provider que o King Cine já tem** (nem CineVeo nem Vizer estão no addon) — mas portar o `.builders` **não traz nenhum arquivo novo**: traz só uma porta de entrada que funciona a partir de IP de datacenter para o mesmo acervo.
- **Família de links:** a home do `.builders` linka os mesmos parceiros que a home do RedeFlix (`cineveo.cfd`, `vizer.courses`, `pobreflixfree.homes`, `pobreflixtv.li`, `redeflixapi.bar`, etc.) — o ecossistema é o mesmo, os sites são frontends diferentes.
- "Rede Canais" é um ecossistema de domínios homônimos sem domínio oficial único (redecanais.ee/.sh, redecanaistv.ee/.sh, redecanais.uno…), o que bate com os 3 sites diferentes desta leva.

## 6. Próximos testes exatos

| # | Teste | Decide |
|---|---|---|
| 1 | **Probe no BeamUp p/ `www18.redecanais.in`** (rota temporária, só status/bytes/flags): `GET /` → `GET /?s=cidade+de+deus` → ficha do CdD → player (`doo_player_ajax` → `embed_url`) → URL final de mídia (`hasExtM3u`/`hasMp4` + segmento 0). Se a homepage seguir 403 challenge → NÃO PORTÁVEL (§3). Se passar, o port depende do host do embed. Alternativa: curl no Termux (comando em §1.5). | `.in`: portável ou fechado |
| 2 | **Sanity check no BeamUp p/ `.builders`** (opcional, rápido): `GET https://redecanais.builders/player3/server.php?action=resolve&vid=m598.mp4&audio=dub` → 200 `ok:true` + `src` R2; `GET Range 0-1023` na URL → 206 `video/mp4`. | Confirma o port do `.builders` no IP de deploy |
| 3 | **Decisão do Davi — escopo do `.builders`:** VOD só, ou VOD + TV ao vivo (127 canais via RedeFlix, serviço pago/Turnstile)? E: portar o `.builders` em vez de destravar o CineVeo (mesmo acervo)? | Escopo do port |
| — | `redecanaisbr.com` e NetMovies: **nenhum teste** — os vereditos não mudam com probe nem com celular (ver §2.7 e §3.6). | — |
