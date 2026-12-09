# Leva lietbr #2 — 9 sites (c7filmes, filmesdanet, filmize, megatuga, 3 animes, auzaplayer, meteflix)

Data: 2026-12-09 (00:22–00:35 -03) · Origem: 2ª leva do Discord do lietbr (lawlietbr), continuação da 1ª leva.
Método: curl da VM com UA de navegador; títulos de controle Cidade de Deus (CdD) e Breaking Bad 1x1 (BB).
**Resultado: 1 portável, 1 precisa de prova, 4 não portáveis, 3 fora do escopo.**

| Site | Veredito |
|---|---|
| c7filmes.com.br | **PORTÁVEL p/ addon** — DooPlay + Abyss, cadeia completa provada até MP4 válido |
| megatuga.io | **PRECISA DE PROVA** — portal PT-PT, fora do ar (521); cadeia incompleta |
| filmesdanet.net | **NÃO PORTÁVEL** — domínio virou parking (redirect p/ afiliados) |
| filmize.pro | **NÃO PORTÁVEL** — domínio expirado, estacionado à venda |
| meteflix.pro | **NÃO PORTÁVEL** — domínio expirado, página "domain for sale" |
| auzaplayer.sbs (AuzaTV) | **NÃO PORTÁVEL** — blog Blogger de anime; só embute myembed + embedplayer2 (barrados) |
| animesonline.io | **FORA DO ESCOPO** — só anime |
| anikyuu.to | **FORA DO ESCOPO** — só anime |
| sushianimes.com.br | **FORA DO ESCOPO** — só anime (a seção "Filmes" é só filme de anime) |

## 1. c7filmes.com.br — PORTÁVEL p/ addon

**O que é:** WordPress + tema DooPlay 2.4.3, site brasileiro de filmes e séries dubladas
("Assistir Filmes e Séries Online Dublados | c7 Filmes", `lang="pt-BR"`). Evidência:
`wp-content/themes/dooplay/*?ver=2.4.3`, `dooplay_player` no HTML, `dtAjax` com
`play_method:"wp_json"` e `url_api` p/ `/wp-json/dooplayer/v1/post/`, LiteSpeed,
Cloudflare presente sem challenge. Homepage 200, 91.986 bytes, ~8,1 s. Sem paywall
(só página de doações). Login DooPlay existe mas NÃO é exigido (busca, ficha e player
funcionaram deslogados). Nenhum captcha/Turnstile em nenhuma etapa (só uma chave
pública reCAPTCHA v3 no `dtAjax`, p/ login/denúncia — o player não exigiu nada).
Nenhuma credencial embutida.

**Catálogo:** filmes e séries PT-BR, foco em dublado ("dublados em 1080p").
**CdD: SIM** — busca `?s=cidade+de+deus` 200, 76.364 bytes → `/filmes/cidade-de-deus/`
("dublado 1080p"). **BB 1x1: SIM** — busca 200, 70.796 bytes →
`/series/breaking-bad-a-quimica-do-mal/` (200, 105.055 bytes, 5 temporadas) → S1E1
"Piloto" (200, 73.967 bytes, "...| Dublado").

**Cadeia (status/bytes exatos, VM):**
1. Busca `/?s=...` → 200, links diretos p/ ficha/série no HTML.
2. Ficha → 200 (CdD 81.525 bytes; BB S1E1 73.967 bytes). **Uma única opção de
   player por título:** CdD `data-type='movie' data-post='1143' data-nume='1'`;
   BB S1E1 `data-type='tv' data-post='6624' data-nume='1'`. O único `<iframe>` da
   ficha é o trailer do YouTube.
3. Resolve do player — `POST /wp-admin/admin-ajax.php`
   (`action=doo_player_ajax`, post/nume/type) → **200, 68 bytes**, JSON
   `{embed_url, type:"iframe"}` p/ o host **abyssplayer.com** (código curto). O
   caminho de navegador (`GET /wp-json/dooplayer/v1/post/1143?type=movie&source=1`)
   dá o mesmo 200/68 bytes; sem os parâmetros o endpoint devolve
   `{"embed_url":null,"type":false}`. `nume=2` → 200, 29 bytes, `embed_url` vazio —
   **só 1 fonte por título**.
4. Página do embed Abyss (`GET` com `Referer` da ficha) → CdD **200, 9.956 bytes**,
   título do arquivo "Cidade de Deus (2002)_Nacional_1080p.mp4"; BB **200,
   10.592 bytes**. Player JWPlayer via `iamcdn.net`, blob `datas` em base64 no HTML.
5. Fontes no `datas` (mesmo algoritmo do `lib/abyss.js` do King Cine): CdD **4
   fontes ativas** — 480p, 720p, 1080p, 1080p (~0,75 / 1,48 / 1,69 / 4,05 GB);
   BB S1E1 **7 fontes** — 360p×2, 720p×2, 1080p×3. Qualidades duplicadas sem
   rótulo de áudio no JSON — provável dublado/legendado, **não confirmado no
   payload** (o site só anuncia "dublado" na ficha).
6. Validação da URL final (rota direta): `Range 0-99` com `Referer` do embed →
   **206, 100 bytes, `application/octet-stream`, `Accept-Ranges: bytes`**; decrypt
   AES-256-CTR com seed = nome do arquivo devolve bytes 4–8 **`ftyp` (`isom`) —
   MP4 válido provado**. `HEAD` na mesma URL → 200, `Content-Length: 16777216`.
7. Rota legacy (MP4 puro, preferida): `Range 0-99` com `Referer` do embed → **302**
   p/ um host de túnel Cloudflare, que responde **403 "Your request was blocked."
   (25 bytes, `text/plain`)**, com e sem Range. Sem `Referer`, o host de mídia dá
   **403 Cloudflare "Attention Required!" (4.554 bytes)** — o `Referer` do embed é
   obrigatório; o 403 da legacy é só da VM (artefato de datacenter).

**Backend:** **Abyss** (`abyssplayer.com`) — o mesmo já decifrado e em produção no
King Cine (FSHD, FilmeFlix, Pomfy). Não é myembed, superflixapi, warezcdn, Xtream
nem embedplayer2. Há um script de ads de terceiro na página do embed
(`bancadeltempoidea.org`, fora do caminho do vídeo).

**Ressalvas p/ o porte:** (a) só 1 opção de player por título (só Abyss, sem
fallback de servidor); (b) a rota legacy (MP4 puro, preferida) deu 403 no túnel
só da VM — vale confirmar a partir do BeamUp/celular, mas não bloqueia o porte
porque a rota direta + decrypt já está provada e é o fallback vivo do proxy;
(c) as qualidades duplicadas não trazem rótulo de áudio no JSON, então dublado
vs. legendado não é distinguível no payload — o addon entregaria as duas entradas
da mesma qualidade ou precisaria testar qual é qual; (d) não é duplicata de
provider (catálogo próprio de um site DooPlay), embora o backend Abyss seja o
mesmo de FSHD/FilmeFlix/Pomfy — o ganho é de catálogo, não de backend novo.

## 2. megatuga.io — PRECISA DE PROVA

**O que é:** portal generalista português (PT-PT) de filmes, séries, livros,
revistas, jornais, jogos, software e música ("megatuga.io • assistir online HD &
downloads grátis"). **Kit: aplicação própria (Laravel + Vite), NÃO é
WordPress/DooPlay/IPS.** Evidência: `build/assets/app-*.js` (Vite),
`MT.ajaxUrl = …/api`, endpoints `/api/search`, `/api/matrix`,
`/articles/:id/like-toggle`, slugs próprios (`/ruptura-total/`,
`/lua-vermelha-nova-geracao`, `/cidade-de-deus/`), imagens em `/imagens/`,
legendas em `/legendas/*.srt`, posters do TMDB. Cloudflare na frente. Sem Xtream,
sem myembed/superflixapi/warezcdn/embedplayer2.

**Estado ao vivo (VM):** `GET https://megatuga.io/` → **HTTP 521, 16 bytes**
("error code: 521"), repetido 5 vezes com 3 UAs (desktop, Android mobile), mais
`www.` e `http://` — sempre 521. É o edge da Cloudflare a dizer que **a origem
está fora do ar** (521 é falha de origem, não 403 de bloqueio). O site estava vivo
recentemente (comentários de 14/02/2026 nas fichas; snapshot Wayback de
18/05/2026; crawls há ~200 dias) — tratar como **fora do ar no momento,
possivelmente transitório**, não como site morto.

**Catálogo (via snapshots do Wayback, única forma de ver a estrutura):** filmes e
séries, catálogo grande (447 páginas de arquivo). **CdD: PRESENTE** — ficha
`/cidade-de-deus/` (snapshot 2025-12-17, 95.911 bytes). **BB: PRESENTE como
"Ruptura Total"** (título PT-PT) — ficha `/ruptura-total/` (snapshot 2025-11-19,
89.659 bytes): série, 2008, ★ 8.9, Crime/Drama, AMC, "Título original Breaking Bad".

**Idioma: PT-PT, não PT-BR.** Títulos traduzidos p/ português de Portugal
("Ruptura Total", "A Idade do Gelo", "O Rei Leão", "Diz-me ao Ouvido"), sinopses
em PT-PT ("secundário", "cancro", "rapariga", "Tens de iniciar sessão"), séries
portuguesas no catálogo ("Lua Vermelha: Nova Geração", "Hell's Kitchen Portugal"),
livros marcados "PTPT". Legendas hospedadas no próprio site (`/legendas/*.srt`).
**Não há qualquer marcador de PT-BR, "Dublado" ou "Legendado" no sentido
brasileiro.** O áudio é, pelo padrão destes portais PT, original legendado com
legendas PT-PT (e dobragem PT-PT nas animações infantis) — mas **o idioma do
áudio/legenda de cada stream não pôde ser confirmado**, porque depende da resposta
da API do player, que está fora do ar.

**Cadeia (via Wayback; o vivo não pôde validar nada):**
1. Ficha CdD (Wayback 200, 95.911 bytes): botão **"ASSISTIR ONLINE"** →
   `?player_movie=69395&auto=true`; botões **Download / Download 2** com links
   ofuscados (`decryptAndRedirect(...)`); botão **Legendas** (.srt no próprio
   site); trailer é embed do YouTube.
2. Séries — `/lua-vermelha-nova-geracao` (Wayback 200, 187.784 bytes): o player é
   carregado por JS: `fetch(/api/matrix?post_id=16088&s=1&e=1)` devolve `servers[]`
   (cada um com `label`/`sub`/`url`) e `downloads[]`; o utilizador escolhe o
   servidor num picker e o URL vai p/ um `<iframe class="mt-player-iframe">`.
   Rota alternativa: `?player_tv=<post_id>&season=<s>&episode=<e>`.
3. Links de download (CdD, decodificados localmente com o algoritmo do próprio JS
   da página — só o host, sem reproduzir URLs): os 2 botões apontam p/
   **filemoon.to** (host de vídeo/embed) e **1fichier.com** (file host, só
   download). O "Download" é embed/file host, não MP4 direto do site.
4. Player (`?player_movie=`) — **não arquivado no Wayback (404)** e **site vivo
   em 521**: o host real do embed de streaming (provavelmente o filemoon.to, mas
   não provado) e a URL final **não foram vistos**.
5. API `/api/matrix` — via Wayback **404 (não arquivada)**; ao vivo, impossível (521).
6. **Validação da URL final — NÃO FEITA**: sem URL de vídeo, não houve HEAD/Range
   206 nem GET 200 `#EXTM3U`. Cadeia **incompleta a partir do passo do player**.

**Bloqueios:** login NÃO exigido p/ assistir (`MT.isLoggedIn = false` nas páginas
arquivadas; o modal "Tem de iniciar sessão ou registar" só aparece p/ favoritos,
"marcar como visto" e comentários). Captcha/Turnstile: nenhum observado. Credencial
embutida: nenhuma (sem Xtream, sem token). Há uma chave de ofuscação embutida no JS
que só decodifica os links de download (cifra de substituição + base64, do mesmo
tipo da chave de decode do BRFlix) — tipo e presença apenas, valor não reproduzido.
Paywall: nenhum. Geo/IP: nada observado (o 521 é origem fora do ar).

**Idioma — resposta direta:** o conteúdo é **PT-PT**. Dobragem PT-PT e legendas
PT-PT **não servem ao addon King Cine como fonte PT-BR** (outra dobragem — vozes,
vocabulário e títulos diferentes; legendas PT-PT não são legendas PT-BR). No
máximo, e só se o Davi aceitar PT-PT no repo de plugins, seria um candidato a
plugin com ressalva explícita de idioma — nunca fonte do addon.

**Prova exata (quando o site voltar ao ar) — no Termux, no celular do Davi
(um comando de cada vez):**
1. `curl -s -o ~/mt_home.html -w "%{http_code} %{size_download}\n" -A "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36" "https://megatuga.io/"` — tem de dar **200** (se continuar 521, o site segue fora do ar e nada mais há a fazer).
2. `curl -s "https://megatuga.io/cidade-de-deus/" -A "Mozilla/5.0" -o ~/mt_cdd.html -w "%{http_code} %{size_download}\n"` e abrir o link `?player_movie=` que lá estiver; no DevTools do navegador do celular, ver o `src` do iframe do player (o host do embed) e se o vídeo toca.
3. P/ séries: abrir `https://megatuga.io/ruptura-total/`, tocar S01E01 e anotar os nomes dos servidores no picker + o host que carrega no iframe.
**Alternativa via probe no BeamUp** (mesma prova, sem o celular):
`GET https://megatuga.io/` (esperar 200, não 521) e depois
`GET https://megatuga.io/api/matrix?post_id=16088&s=1&e=1` com
`Referer: https://megatuga.io/lua-vermelha-nova-geracao` — a resposta traz os
`servers[].url`; validar a URL final (MP4: HEAD/Range 206 `video/mp4`; HLS: GET
no master 200 `#EXTM3U`) e anotar o idioma/legenda do servidor.

## 3. filmesdanet.net — NÃO PORTÁVEL

**O que é hoje: domínio estacionado (parking), não um site de streaming.** Toda URL
do domínio devolve a mesma página de redirecionamento:
`https://filmesdanet.net/` → **HTTP 200, 2.370 bytes**, título `Redirecting`,
`lang="en"`, meta-refresh + JS p/ um caminho `/tim…`, com Google Analytics e
`referrer: no-referrer`. Mesmo resultado (2.369–2.428 bytes, mesmo HTML) p/: UA
desktop, UA mobile Android, sem UA, com referer do Google, `www.filmesdanet.net`,
`http://` (sem TLS), URL profunda do índice de busca
(`/filmes-online-gratis-hd/1198-os-estranhos-capitulo-1.html`), `/estreia-em-breve/`,
`/filmes/`, `/series/`, `/?s=cidade+de+deus`, `/wp-json/`, `/sitemap.xml`. O caminho
`/tim…` responde **HTTP 302** p/ ofertas de afiliados **rotativas** (hosts
observados em requisições seguidas: go.cm-trk6.com, ad.lantrk.com, swipey.ai).
O `http://` revelou o caminho do lander:
`/lander/redirect_domains_visitor_ga4/index.php` — literalmente um script de
"redirect_domains" (parking de domínios com GA4). `robots.txt` = `User-agent: *` +
`Disallow: /` (25 bytes). Atrás de Cloudflare (`Server: cloudflare`, CF-RAY SJC),
mas **não é challenge/bloqueio**: o servidor responde 200 com o lander, não 403.

**O que era** (snapshot Wayback 2026-05-07, 148 KB, último disponível): "Filmes e
Séries Online Grátis em HD | Filmesdanet" — catálogo PT-BR, dublado e legendado,
Full HD, grátis, com login/registro (`?do=register`), URLs `/filmes-online-gratis-hd/NNNN-slug.html`.
Kit: CMS próprio (sem marcador de WordPress/DooPlay). O domínio expirou em
01/09/2026 segundo o Gridinsoft (registrado 01/09/2025, REG.RU) e foi reaproveitado
como parking. Catálogo ao vivo **não verificável**; cadeia **não existe** (passo 0).

**Ressalva / confirmação barata (10 segundos, só por desencargo):** parking
normalmente é incondicional, mas se o celular do Davi (IP residencial BR) mostrar
o catálogo real em vez do redirect, o veredito cai — basta abrir
`https://filmesdanet.net/` no navegador do celular e ver se aparece a lista de
filmes ou um redirecionamento p/ oferta. Se aparecer o catálogo, re-triar do zero;
se redirecionar, o caso está fechado. Não vale probe no BeamUp: o lander já foi
provado idêntico sob todos os UAs/referers, e probe não ressuscita um domínio
estacionado.

## 4. filmize.pro — NÃO PORTÁVEL

**O domínio expirou e está estacionado à venda.** `GET https://filmize.pro/` →
**301** p/ `https://expireddomains.com/domain/filmize.pro` (página "Get filmize.pro
— Afternic / GoDaddy", anúncio de venda por **US$ 100**, escrow em 24 h). Com `-L`,
a página final tem 41.167 bytes, título "Get filmize.pro — Afternic / GoDaddy |
ExpiredDomains.com". `www.filmize.pro` e `http://filmize.pro/` → mesmo 301.
Headers do redirect: `Server: openresty`, `X-Powered-By: RedirHub` (serviço de
redirecionamento de domínio estacionado). DNS: `filmize.pro` resolve p/
`198.18.178.240` (faixa CGNAT de parking), nameservers `ns1/ns2.dns-redirect.com`
(nameservers de estacionamento). Wayback Machine: **zero snapshots**. Busca web:
"Filmize – Filmes e Séries" existiu como **app Android** (`tv.filmize.app`, Filmize
LLC, listado no APKPure como similar a Vizer etc.) — mas o domínio web morreu e não
há espelho/migração conhecida. Não confundir com "Filmzie" (filmzie.com), plataforma
legal de cinema independente. **Prova pendente: nenhuma** — probe no BeamUp ou
Termux bateriam no mesmo redirect (é DNS/registro, não IP de origem).

## 5. meteflix.pro — NÃO PORTÁVEL

**O domínio expirou e hoje é uma página de estacionamento ("domain for sale").**
`GET https://meteflix.pro/` → **HTTP 200, 6.990 bytes**, `Server: Angie`,
`Allow: GET, OPTIONS`. Corpo: `<h1>This domain is for sale</h1>` + formulário
"Contact the Owner" + script ofuscado de parking (`domain_sal`, cookie `Max-Age`).
Zero ocorrências de "filme", "série", "player" ou "video" no HTML. `www.meteflix.pro`
→ HTTP 200, mesmos 6.990 bytes. `http://meteflix.pro/` → HTTP 200 (sem redirect).
URL profunda ainda indexada no Yandex (`/serie/invencivel-416`) → **HTTP 200,
mesmos 6.990 bytes**, 2 ocorrências de "domain is for sale", nenhuma de
"Invencível"/"dublado" — **todas as rotas devolvem o parking**. DNS resolve p/
`198.18.178.239` (faixa de parking). Wayback: último snapshot `20251215000052`
(2025-12-15) — o site existia nessa data; hoje não.

O que o site **era** (só p/ registro, via cache do Yandex): site PT-BR de
filmes/séries com URLs `/serie/<slug>-<id>` (ex.: `/serie/invencivel-416`,
"Assistir Invencível Todas as Temporadas Online — Dublado… HD 1080p, dublado e
legendado grátis"). Kit antigo não determinável — não há mais HTML do site p/
inspecionar, e não vale reconstituir via Wayback porque o domínio atual não serve
mais nada. **Prova pendente: nenhuma** — é HTTP 200 com parking, determinístico
em qualquer origem; celular ou BeamUp só repetiriam o mesmo resultado. Se um dia
o domínio voltar ao ar (ou surgir um sucessor), a triagem teria de ser refeita do
zero.

## 6. auzaplayer.sbs (AuzaTV) — NÃO PORTÁVEL

**Não é um player nem um site de catálogo próprio: é um blog Blogger chamado
"AuzaTV — Assistir Anime Online Grátis em HD".** A URL
`https://www.auzaplayer.sbs/?m=1` é a raiz do blog; o `?m=1` é só o parâmetro
mobile do Blogger. O blog é focado em **anime** (dublado/legendado), com alguns
filmes e poucas séries live-action. O domínio próprio não respondeu da VM, mas o
blog está vivo: o feed oficial do Blogger mostra última atualização em
**2026-11-20** e os posts recentes já apontam p/ `auzatv.blogspot.com` (o blog
migrou/voltou a usar o subdomínio blogspot).

**Resposta da URL (VM):** `GET /?m=1` (UA desktop Chrome) → **HTTP 000, 0 bytes**
— TLS 1.3 completa, depois "Empty reply from server" (servidor fecha a conexão
sem resposta HTTP). Idem: `/` sem query, UA mobile Android + headers completos,
`http://`, TLS 1.2 apenas, HTTP/2, `/robots.txt`, `/sitemap.xml`, `/api`,
`/embed`, 3 retentativas da raiz, domínio sem `www`. `HEAD /?m=1` → só o `200
Connection Established` do proxy de egresso; depois exit 52 (empty reply).
`browser.open` falhou (sem status HTTP da origem). Não houve 403, captcha, login
nem página de Cloudflare — nenhuma resposta HTTP chegou a existir. Tem cara de
artefato de datacenter/egresso (o DNS resolve p/ um IP da faixa do proxy de
egresso da sandbox), **não** de bloqueio observável do site.

**Índice título→vídeo: existe, mas é o feed do Blogger — e aponta p/ embeds de
terceiros.** Via Wayback Machine + feed oficial do Blogger (blog id
`8269908730676938158`, extraído do HTML da homepage arquivada):
- Sitemap arquivado (2025-10-14, HTTP 200, 51.112 bytes): **381 URLs** no padrão
  Blogger `/AAAA/MM/slug.html` — quase tudo anime, alguns filmes
  (`missao-impossivel-o-acerto-final`, `mufasa-o-rei-leao`, `aquaman-2`,
  `anatomia-de-uma-queda`, `madame-teia`) e pouquíssimas séries (`rick-and-morty`,
  `avatar-o-ultimo-mestre-do-ar`). Distribuição: 2022: 40, 2023: 211, 2024: 92,
  2025: 38.
- Feed Blogger JSON (via `blogger.com`, HTTP 200, 1,36 MB, 150 posts/página,
  total 410 posts): busca por título funciona. `q=cidade de deus` → **0
  resultados**; `q=breaking bad` → **0 resultados**. Nenhum dos dois títulos de
  teste existe no catálogo.
- **O blog não hospeda vídeo.** O template tem `#embed_holder`/`#pembed` que
  carrega o player a partir de atributos `data-embed` do post. Hosts de vídeo
  nos 150 posts mais recentes do feed: `embed.embedplayer.site` — 22 ocorrências
  → **embedplayer2, backend já barrado (sem índice)**; `myembed.biz` — 14
  ocorrências → **myembed, backend já barrado**; `watch.brplayer.site` — 6
  ocorrências (outro host de embed, não investigado); `animefhd.com/playerhls`
  — player de anime (também HTTP 000 da VM); um host de arquivos (2 ocorrências)
  e `youtube.com` (2) — download/trailer.
- Exemplo concreto (filme): o post "Blackout (2026)" (filme, dublado) tem um único
  servidor: `data-embed` apontando p/ `myembed.biz/filme/1624183` — o "vídeo" do
  post é um iframe do myembed. Não há `.m3u8`/`.mp4` direto em nenhum conteúdo do
  feed.

**Cadeia:** título → post do blog → iframe de myembed/embedplayer2/brplayer/
animefhd. Os dois backends dominantes (myembed e embedplayer2) já estão barrados
e não foram re-investigados; o animefhd também não respondeu da VM (HTTP 000).
**Prova pendente: nenhuma** — a não-resposta do domínio da VM é provavelmente
artefato de datacenter, mas isso não muda o veredito: mesmo com acesso total o
destino final seriam os embeds barrados. Não é duplicata de um provider existente
do King Cine; é duplicata de *backend* (myembed + embedplayer2). O
`watch.brplayer.site` (6 posts) não foi investigado a fundo porque é minoritário
e o site como fonte já está fechado pelos dois backends principais; se um dia
alguém quiser, seria uma investigação separada do brplayer, não do AuzaTV.

## 7. Animes — FORA DO ESCOPO (animesonline.io, anikyuu.to, sushianimes.com.br)

Anime está fora do escopo do King Cine (filmes/séries), mesmo caso do Tomato.
Verificação rápida de escopo (curl na homepage + índice de busca):

| Site | Homepage (VM) | Catálogo | Veredito |
|---|---|---|---|
| animesonline.io | 403 Cloudflare, 5.674 bytes, "Attention Required!" (artefato de datacenter) | Só páginas `/anime/` — Monogatari, 3-gatsu no Lion, Azumanga, Record of Ragnarok, Mushoku Tensei etc., "TV/ONA · Legendado/Dublado"; seções "Popular Hoje", "Lançamentos", "Dublados Recentes", "Legendados Recentes" — tudo anime. Nenhuma seção de filmes/séries live-action. | **FORA DO ESCOPO** |
| anikyuu.to | 000 (timeout, 0 bytes) — artefato de rede/datacenter | "Anikyuu — Assista Animes Online Grátis em HD", listas de anime, temporadas por estação, episódios legendados/dublados. Os "filmes" são filmes de anime (Demon Slayer: Castelo Infinito, Bleach Movie 1, Dragon Ball Super: Broly, 5-toubun no Hanayome Movie). Nenhum filme/série live-action, nenhum dorama. | **FORA DO ESCOPO** |
| sushianimes.com.br | 403 Cloudflare, 5.515 bytes, "Attention Required!" (artefato de datacenter) | O menu TEM uma seção "Filmes", mas todos os títulos são filmes de anime — Kimi no na wa, Suzume no Tojimari, Koe no Katachi, Demon Slayer: Castelo Infinito, Chainsaw Man: Reze-hen, Made in Abyss Movie 3, Bubble, Chainsaw Man Movie. Tagline: "Assista Animes Dublados e Legendados em FHD". Nenhum título live-action em nenhuma seção. | **FORA DO ESCOPO** |

Não foi feita busca por Cidade de Deus nem cadeia de vídeo em nenhum deles (só
anime → parar por aí, conforme o brief). Nenhuma prova adicional é necessária — o
veredito é de escopo, baseado no catálogo dos próprios sites, e não depende de
furar o Cloudflare da VM.

## 8. O que precisa de prova (e qual prova)

1. **megatuga.io** — primeiro confirmar que voltou ao ar (Termux: homepage tem de
   dar 200, não 521); depois a cadeia do player (`?player_movie=` / `/api/matrix`)
   no celular ou probe no BeamUp, conforme §2. Mesmo provado, PT-PT não entra no
   addon — no máximo plugin com ressalva de idioma, se o Davi aceitar.
2. **filmesdanet.net** — confirmação barata opcional (10 s): abrir no navegador
   do celular; se aparecer o catálogo, re-triar do zero; se redirecionar p/
   oferta, fechado.
3. **c7filmes** — nenhuma prova de triagem pendente (cadeia provada da VM); falta
   só o "vai" do Davi p/ portar. O teste no celular/BeamUp da rota legacy (403 só
   da VM) é opcional — a rota direta + decrypt já está provada.
4. **filmize.pro, meteflix.pro, auzaplayer.sbs, animes** — nenhuma prova muda o
   veredito. Não criar probe, não pedir teste no celular p/ esses.
