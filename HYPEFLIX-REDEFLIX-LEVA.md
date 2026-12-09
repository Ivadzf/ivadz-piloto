# Leva de 3 sites — hypeflix.club, hypeflixvip.com, redeflixapi.my

Data: 2026-12-08 · Testes feitos da VM (curl + Node, sem navegador, sem login).
Títulos de controle: Cidade de Deus (TMDB 598 / `tt0317248`) e Breaking Bad 1x1
(`tt0903747`). O Davi mandou os 3 em 2026-12-08; o `redeflixapi.my` veio com
a dúvida se é o mesmo RedeFlix que já está no addon — e com o aviso de que o
provider do addon não está retornando stream.

**Resultado: 0 de 3 portáveis.**

## Vereditos

| Site | Veredito | Motivo em uma linha |
|---|---|---|
| `hypeflix.club` | **NÃO PORTÁVEL** | Player atrás de ad-gate próprio (jornada humana de anúncios num hub de terceiros, com detecção de bloqueador) — sem navegador nem humano no servidor, não há caminho. |
| `hypeflixvip.com` | **NÃO PORTÁVEL** (da VM; pendente probe no BeamUp) | Cloudflare 403 total p/ IP de datacenter (o site nem abre do servidor); e o player da rede é o `myembed.biz`, já no NÃO PODE. |
| `redeflixapi.my` (+ provider RedeFlix do addon) | **NÃO PORTÁVEL** | É o mesmo RedeFlix (redirect oficial `.store` → `.cfd` → `.my`), mas virou serviço pago por iframe com Turnstile no player; o host do provider morreu, e o fix de trocar o host é necessário mas não suficiente. |

## 1. hypeflix.club — NÃO PORTÁVEL

- O que é: **WordPress + tema DooPlay**, em PT-BR: "Hypeflix — Assistir
  Filmes e Séries Online Grátis Em HD". Filmes, séries, realities e animes.
  **Abre da VM sem bloqueio**: home `GET /` → **200, 113.592 bytes**, sem
  Cloudflare challenge na borda (LiteSpeed + Cloudflare,
  `cf-cache-status: DYNAMIC`).
- **Sem login para navegar; sem captcha/Turnstile no site**: 0 ocorrências
  de `turnstile|hcaptcha|recaptcha` na home, no filme e no episódio.
- **Busca funciona e filtra de verdade** (`?s=` do WordPress):
  `/?s=cidade+de+deus` → 200, 59.979 bytes, acha
  `/filmes/cidade-de-deus/`; `/?s=breaking+bad` → 200, 51.910 bytes, acha
  `/series/breaking-bad-a-quimica-do-mal/`. Ambos os títulos de controle
  **existem no catálogo**. BB tem grade completa de episódios (ex.:
  `/episodios/breaking-bad-a-quimica-do-mal-1x1/`).
- **Áudio dublado/legendado não verificável**: 0 ocorrências de
  "dublado"/"legendado" na home e na página do CdD — os rótulos de áudio
  ficam nas opções do player, que estão atrás do gate (abaixo).

### A cadeia — onde ela morre (o Ad-Gate)

O player de **toda** página de título/episódio é substituído por uma tela de
liberação do plugin próprio `adgate-cliente`
(`wp-content/plugins/adgate-cliente/assets/gate.js`, 200, 13.160 bytes, 287
linhas, lido na íntegra — o fluxo é explícito no código, sem nada escondido):

| Passo | Resultado |
|---|---|
| `GET /filmes/cidade-de-deus/` | **200, 67.663 bytes** — mas no lugar do player só a tela do gate: "Um passo para assistir. Visite o link abaixo para liberar o player deste episódio." (`data-post="2024"`, config inline: `tokenUrl: /gate/token`, `probeUrl: /ads.js`, `hubOrigem: https://bolsofeliz.online`) |
| `GET /episodios/breaking-bad-a-quimica-do-mal-1x1/` | **200, 63.691 bytes** — mesmo gate (`data-post="1904"`, mesmo hub) |
| `GET /gate/token?post=2024` | **200, 246 bytes**: `{"ok":true,"token":"…","url":"https://bolsofeliz.online/jump/7433f5c19ee33e520be2b3b3?a=<token>&u=/filmes/cidade-de-deus/","idade_min":8,"retorno":"/filmes/cidade-de-deus/"}` — o token em si é emitido livremente, sem captcha |
| `GET /gate/token?post=1904` (BB 1x1) | **200**, mesmo formato, mesmo hub — gate em séries também |
| `GET bolsofeliz.online/jump/…?a=<token>&u=…` | **200, 1.449 bytes** — página "Como funciona?": "Você vai para um dos sites parceiros. Aguarde a página carregar por completo. Toque em **Continuar** para voltar." Botão leva ao parceiro `garimpou.top/r/c28688788d3e454e?...` |
| `GET /gate/callback` (sem parâmetros) | **307, 0 bytes** — o retorno do parceiro valida o token no servidor e solta o cookie; só então a página recarrega com o player |
| `GET /wp-json/dooplayer/v2/2024/movie/1` (sem cookie do gate) | **403, 87 bytes**: `{"code":"adgate_bloqueado","message":"Acesso não liberado."}` |
| `POST /wp-admin/admin-ajax.php` (`action=doo_player_ajax&post=2024&type=movie&nume=1`) | **403, 56 bytes**: `{"error":"adgate","message":"Acesso não liberado."}` |
| URL real de vídeo (`.m3u8`/`.mp4`, master 200 + `#EXTM3U` ou MP4 206) | **Nunca alcançada — o `embed_url` do DooPlayer só existe depois do gate** |

**Por que o gate não é automatizável pelo addon** (lido no `gate.js` + nas
mensagens do servidor):

1. **Humano-no-loop por desenho**: o visitante precisa clicar no botão, ir
   ao hub `bolsofeliz.online`, seguir para o site parceiro (`garimpou.top`),
   aguardar a página carregar por completo e tocar em "Continuar" para
   voltar. O callback valida o token no servidor com: **uso único**
   (`already_used`), **tempo mínimo de permanência** (`too_fast` — "Você
   voltou antes de o parceiro terminar"), **expiração** (`expired`) e
   **amarração ao navegador que gerou o token** (`outro_navegador` —
   "gerado em outro navegador ou dispositivo").
2. **Detecção de bloqueador de anúncios**: o gate sonda o visitante antes
   de armar o botão — elemento-isca com classes de anúncio +
   `GET /ads.js` (200, 79 bytes, "sonda inofensiva… para detectar bloqueio
   de anuncios") + `favicon.ico` do hub. Com bloqueador, a tela trava em
   "Bloqueador de anúncios detectado" e não há botão.
3. **O "passe" (sorteio) não salva**: o código prevê que o servidor sorteie
   visitantes livres do percurso (`d.livre`), mas **nenhuma** das 3 emissões
   de token feitas (CdD 2x, BB 1x1 1x) veio com `livre` — e um sorteio
   aleatório não é um caminho de port de qualquer forma.
4. **Não é gate por IP**: o token é emitido 200 para qualquer IP; o muro é
   a jornada humana, não o endereço. Um probe no BeamUp receberia
   exatamente o mesmo gate — **não vale gastar probe nisso**.

### O que NÃO foi possível determinar (e por quê)

- **Qual é o player/embed por trás do gate** (próprio? myembed?
  superflixapi? warezcdn? vidsrc? Xtream? outro?) — **desconhecido**: o
  `embed_url` nunca aparece fora do cookie liberado. Portanto **não dá para
  dizer se duplicaria um provider que o addon já tem** (precedente:
  `hypeflixhit.com`, de 2026-11-09, só duplicava plenoflu/vaiquecol — mas
  este é outro domínio e o embed aqui está escondido).
- **Nenhuma credencial embutida foi vista** em HTML/JS — não há nada para
  embutir, e o que haveria estaria atrás do gate.
- A rota do DooPlayer em si é padrão e sem auth
  (`/wp-json/dooplayer/v2/<post>/<type>/<nume>`, confirmada no índice do
  WP REST) — o bloqueio é 100% o plugin do gate, não o DooPlayer.

### Relação com o HypeTV BR — NENHUMA

- **Sites diferentes, tecnologias diferentes, gates diferentes.** HypeTV BR
  (`hypetvbr.com`, ver `HYPETV-INVESTIGACAO.md`, 2026-12-06) é um **SPA
  Vite/React cliente Xtream Codes**, com o vídeo atrás de **Cloudflare
  Turnstile** (`api/humano` + proxy `api/x/` 403). O HypeFlix
  (`hypeflix.club`) é **WordPress/DooPlay**, com o vídeo atrás de um
  **ad-gate próprio** (plugin `adgate-cliente` + hub `bolsofeliz.online`).
  Zero ocorrências de "hypetv" na home do HypeFlix; nenhum link cruzado,
  nenhum backend compartilhado, nenhum endpoint em comum.
- A única semelhança é o prefixo de marca "Hype". O outro domínio
  referenciado nas páginas do HypeFlix é `hypeflix.net` (espelho — `curl`
  000 da VM, não conecta, sem utilidade como rota alternativa).
- Conclusão: **não é a mesma rede nem o mesmo backend** — são dois
  bloqueios independentes, cada um suficiente sozinho para o NÃO PODE do
  seu lado.

### O que falta

**Nada que mude o veredito.** Teste no celular do Davi provaria apenas que
o player funciona para um humano depois da jornada de anúncios — o que não
ajuda o addon, que roda no BeamUp sem navegador, sem clique e sem espera
(e WebView/headless no servidor é proibido pelas regras). Probe no BeamUp é
inútil (o gate não é por IP). **A única coisa que reabriria o caso seria o
site remover o ad-gate** (ou expor o player sem ele) — aí valeria
re-investigar a cadeia DooPlayer até o embed, checar duplicata com os
providers atuais e provar o vídeo final. Hoje, não há caminho de port —
nem para o addon, nem para o repo de plugins.

## 2. hypeflixvip.com — NÃO PORTÁVEL (da VM; pendente probe no BeamUp)

- O que é: WordPress + tema **DooPlay**, título *"Hypeflix – Assistir
  Filmes e Séries Online Grátis Em HD"* (mesmo título do `hypeflix.club`).
  Filmes, séries, realities e animes, em **PT-BR**.
- **Não é pago**, apesar do "VIP" no domínio: a página do CdD diz
  *"totalmente gratuita"* e *"Dublado e Legendado"*; nenhum plano,
  assinatura ou preço aparece em nenhuma página lida (home, busca, título,
  wp-json). "VIP" é só marca — a organização se chama *"HypeFlix
  Oficial"* (Yoast schema).
- **Catálogo confirmado (via crawler, pois a VM é bloqueada):** Cidade de
  Deus (filme, 2002) e Breaking Bad estão no catálogo. Busca `?s=`
  funciona: `?s=cidade+de+deus` retorna o filme (IMDb 8.6, sinopse do
  Buscapé) em 2º; `?s=breaking+bad` retorna BB (IMDb 8.3), El Camino e
  Better Call Saul.
- Sem login para navegar; **sem Turnstile/captcha** em nenhuma página lida;
  **sem paywall**.

### A cadeia (passo a passo, com status/bytes)

| Passo | Resultado |
|---|---|
| `GET /` (VM, UA mobile/desktop/Googlebot, www/sem www, http/https) | **403, 25 bytes, `Your request was blocked.`** — Cloudflare, `CF-RAY …-DFW`, em todas as tentativas (3 rodadas) |
| `GET /robots.txt` (VM) | **200, 838 bytes** — única rota que passa; confirma WP, bloqueia bots de IA, `Sitemap: /sitemap_index.xml` |
| `GET /sitemap.xml`, `/wp-json/`, `/filmes/`, `/series/`, `/?s=…` (VM) | **403, 25 bytes** (todos) |
| `GET /` (via crawler, outro egresso) | **200** — home renderiza: Destaques, Filmes, TOP TVShows, posters TMDB |
| `GET /?s=cidade+de+deus` (crawler) | **200** — CdD filme presente |
| `GET /filmes/cidade-de-deus/` (crawler) | **200** — sinopse + *"Assistir Cidade de Deus (2002) Online Dublado e Legendado"* + FAQ ("selecione um dos players… Dublado e Legendado") — **mas nenhum botão de player no texto**: o player carrega via JS/AJAX |
| `GET /wp-json/` (crawler) | **200** — WP REST ativo; namespaces incluem `dooplay` e **`dooplayer/v2`**, rota `\/dooplayer\/v2\/(?P<id>\d+)\/(?P<type>[a-zA-Z0-9-]+)\/(?P<source>[a-zA-Z0-9-]+)` (GET) — o mesmo padrão do Mega Filmes |
| `GET /wp-json/wp/v2/posts?search=…`, `?slug=cidade-de-deus`, `/wp/v2/search?search=…` (crawler) | **`[]`** — filmes/séries são custom post types sem `show_in_rest` (o `/wp/v2/types` lista só os tipos nativos); título → post-id **só via HTML da página (`data-post`) ou nonce** |
| `GET /wp-json/dooplay/search?keyword=…` (crawler) | **`{"error":"no_verify_nonce"}`** — exige nonce da página |
| `GET /wp-json/oembed/1.0/embed?url=…/filmes/cidade-de-deus/` (crawler) | **200** — confirma a página (autor `ADMBOSS`/`adminego`), sem post-id |
| Player/embed (rede Hypeflix, provado no espelho `.lat`, que abre da VM) | `GET https://hypeflixtv.lat/episodios/acapulco-3x5-dssdsd/` → **200, 58.010 bytes** — player **"HD-DUBLADO"**, embed **`myembed.biz/serie/133727/3/5`** |
| URL final de vídeo (`.m3u8` 200 + `#EXTM3U` ou MP4 206) | **NÃO provada para nenhum título** — a cadeia morre no 403 da VM antes do `dooplayer`, e o embed da rede é o myembed.biz, que para IP de datacenter devolve página estacionada (precedente Mega Filmes: 200, 94.951 bytes, "Investidor.blog") |

**Caminho teórico do port (se um dia destravar):** busca
`GET /?s=<termo>` → página do título → extrair `data-post` do HTML →
`GET /wp-json/dooplayer/v2/<id>/movie/1` (filmes) ou `/<id>/tv/<nume>`
(séries) → `embed_url` do myembed.biz → resolver o iframe até o vídeo.
**Não é portável hoje porque os dois primeiros hops já são 403 do servidor,
e o terceiro hop é um player já barrado.**

### Bloqueios

- **Cloudflare 403 total para IP de datacenter** (VM): `/`, `/filmes/`,
  `/wp-json/`, busca, sitemap — tudo 25 bytes, com qualquer UA (mobile,
  desktop, Googlebot). Não é challenge com "Just a moment…", é bloqueio
  direto (WAF/bot). O crawler (outro egresso) passa — **gate por IP, não
  por desenho**.
- Sem login, sem Turnstile, sem captcha. **Sem o ad-gate do club:**
  `GET /wp-content/plugins/adgate-cliente/assets/gate.js` no vip → **404**
  (o plugin não existe aqui); o `wp-json` do vip também **não** lista os
  namespaces `protetor/v1` e `koko-analytics/v1` que o club tem. Ou seja:
  o muro do vip é só o 403 de borda.
- `/dooplay/search` exige nonce de página (fricção extra, não o muro
  principal).

### Backend / rede barrada?

- **Não** é Superflix/WarezCDN, Vizer, Xtream ou vidsrc. O player da rede é
  o **myembed.biz** — o mesmo do SeuSeriaDoTV e do Mega Filmes, já no NÃO
  PODE por gate de IP. **Nenhuma credencial embutida vista** em nada do que
  foi lido.
- **Não é duplicata de provider do addon** — mas somaria um catálogo
  redundante com o que o addon já cobre, e o player é o mesmo já barrado;
  nada a ganhar mesmo se destravasse.

### Relação com HypeTV BR e com hypeflix.club

- **HypeTV BR: nenhuma relação encontrada.** Tecnologias e produtos
  diferentes: HypeTV BR é um cliente Xtream de IPTV ao vivo (já no NÃO
  PODE por Turnstile + credenciais no servidor); Hypeflix é uma rede de
  sites WordPress/DooPlay de VOD. Nenhum link, domínio, app ou backend em
  comum em nada do que foi lido — só o prefixo "Hype". O app que a rede
  anuncia ("APP OFICIAL HYPEFLIX", no espelho `.lat`) é o app Hypeflix,
  não o HypeTV.
- **hypeflix.club: mesma rede/marca, instalações separadas — NÃO é espelho
  idêntico.** Mesmo título, tema DooPlay, catálogo e player (myembed.biz).
  Mas: certificados diferentes (vip: Let's Encrypt, emitido 2026-12-01;
  club: Google Trust Services, 2026-11-23), IPs Cloudflare diferentes
  (vip 104.21.76.104 / 172.67.193.14; club 104.21.94.59 / 172.67.220.78),
  plugins diferentes (vip **sem** `adgate-cliente`, `protetor/v1`,
  `koko-analytics`; Yoast 29.0 no vip vs 28.9 no club; vip `gmt_offset: 0`
  sem timezone vs club `-3`/`America/Sao_Paulo`), uploads desde 2024/10 no
  vip vs 2025/05 no club — **o vip parece o domínio original e o club o
  espelho mais novo**. Consequência prática: **o club abre da VM (200,
  113.588 bytes) e o vip bloqueia (403)** — as bordas têm regras
  diferentes; o veredito do vip não se transfere ao club e vice-versa.
- Outros domínios da mesma marca vistos na investigação (não confundir):
  **`hypeflixtv.lat`** — espelho da rede, abre da VM (200, 99.399 bytes),
  foi onde o player `myembed.biz` foi provado; **`hypeflix.vip`** (outro
  TLD, ≠ `hypeflixvip.com`) — registrado 2026-02-26 na Namecheap,
  Gridinsoft 40/100 com alerta de blacklist, "DOWN for everyone" no
  isitdownrightnow — não analisado, só registrado para não confundir.

### O que falta (para reabrir, se o Davi quiser)

**Probe no BeamUp (só com aprovação dele) — o teste exato:**
`GET https://www.hypeflixvip.com/` → precisa dar 200 (e não o 403 de 25
bytes); `GET /filmes/cidade-de-deus/` → 200 + extrair o `data-post`;
`GET /wp-json/dooplayer/v2/<id>/movie/1` → `embed_url`;
`GET` no `myembed.biz/…` → **provar o vídeo final (`.m3u8` 200 +
`#EXTM3U` ou MP4 206)**. Se o BeamUp passar no site mas o myembed
devolver a página estacionada, o port morre aí — e reabrir o myembed
exigiria, além da prova, decisão do Davi (regra já registrada no LEVA-5
§2). Teste no celular (abrir o CdD no vip) só diria se IP móvel passa;
não destrava o addon, que roda no BeamUp.

## 3. redeflixapi.my + RedeFlix do addon — NÃO PORTÁVEL

### (1) O que o provider do addon faz hoje

Arquivo `providers/redeflix.js` (ofuscado com obfuscator.io, copiado byte a
byte do `ivadz-nuvio-repo`; tabela de strings decodificada e comportamento
confirmado com um `fetch` instrumentado). Registrado em `index.js:255`
como `{ name: 'RedeFlix', run: () => redeflix.getStreams(tmdbId, mediaType, season, episode, info) }`.

- **BASE_URL = `https://redeflixapi.store`** (reconstruído dos fragmentos
  `"https://re"` + `"deflixapi."` + `"store"`, confirmado pelo fetch real).
- **Endpoints:** filme → `GET /filme/{tmdbId}`; série →
  `GET /serie/{tmdbId}/{temporada}/{episódio}`. Headers: UA Firefox 150.0,
  `Accept-Language: pt-BR,pt;q=0.9...`. Sem token, sem TMDB key, sem
  credencial.
- **Schema esperado:** a página retornada deve ser um HTML contendo
  `const defaultUrl = "..."` e `const legendadoUrl = "..."` (regex
  `const\s+<nome>\s*=\s*["']([^"']*)["']`). Se achar, monta até 2 streams:
  **"RedeFlix Dublado 1080p"** e **"RedeFlix Legendado 1080p"**, qualidade
  1080, com headers `Referer` (a URL da página), `Origin` e UA.

### (2) Onde ele falha na medição local

Harness Node com o provider real, títulos de controle:

| Chamada | Resultado |
|---|---|
| `getStreams(598, 'movie')` → `GET https://redeflixapi.store/filme/598` | **200, 121.701 bytes → `[]`** |
| `getStreams(1396, 'tv', 1, 1)` → `GET https://redeflixapi.store/serie/1396/1/1` | **200, 121.701 bytes → `[]`** |

O corpo das duas respostas é **o HTML da homepage do site** (idêntico, md5
`0d3e735e…`), sem `const defaultUrl` / `const legendadoUrl` — o regex não
acha nada e o provider retorna `[]`. Não é erro de rede nem 403: é 200 com
a página errada.

Cadeia de redirect medida com curl (sem seguir): `redeflixapi.store/filme/598`
→ **308 → `https://redeflixapi.cfd/filme/598`** → **301 →
`https://redeflixapi.my/`** (raiz — o caminho é descartado). Com `-L`, o
destino final é a homepage do `.my` (200, 121.701 bytes, md5 idêntico). Ou
seja: **o host do provider morreu como host de API** — toda requisição
termina na homepage.

### (3) O que o `redeflixapi.my` é e como responde

**É o mesmo serviço, nova casa.** O HTML servido pelo `.store` já traz
`<link rel="canonical" href="https://redeflixapi.my">` e o título
"RedeFlixApi - API de streaming para apps, players e VOD"; os docs do
`.my` descrevem os mesmos endpoints `/filme/` e `/serie/`; `.store` →
`.cfd` → `.my` é redirect oficial. É um **serviço pago de VOD/API por
iframe**, não uma fonte aberta:

- `/` → 200, 121.701 bytes. Homepage vende "16k+ filmes com link direto",
  "7k+ séries", "links .mp4 sempre ativos", "planos para players e apps".
- `/documentacao` → 200, 66.960 bytes. A "API" é **embed por iframe**:
  `GET /filme/{id_tmdb}` e `GET /serie/{id}/{s}/{e}` "retornam a página de
  reprodução em HTML pronta para ser incorporada via iframe". Listas
  públicas de IDs: `list-movie-ids.txt`, `list-tv-ids.txt` etc. (só IDs,
  sem URL de vídeo).
- `/planos.php` → 200, 39.752 bytes. **VOD Mensal R$ 109,90/mês; 3 meses
  R$ 329,70; API Completa R$ 299,90/mês.** Os planos VOD dizem "Sem API
  incluída".
- `/teste.php` → 200, 38.021 bytes. Teste grátis de 3 dias exige **criar
  conta + código de 6 dígitos por e-mail + usuário/senha** (login).
- **Player pages com Turnstile por desenho:** `/filme/598` → 200, **4.456
  bytes**, página "Confirme que você é humano" — Cloudflare Turnstile
  (sitekey `0x4AAAAAAGfLWDmfgUqcOGZF`, `action: "playback_gate"`), form
  POST p/ `/filme/598` com `rf_gate_ticket`. Idem `/serie/1396/1/1` (200,
  4.463 bytes) e `/filme/598?rf_isolated=1` (200, 4.456 bytes, gate
  também). **Nenhuma** página baixada (homepage, gate, docs, planos)
  contém `defaultUrl`/`legendadoUrl`. Sem `Set-Cookie` na página do gate.
- **Catálogo:** CdD (598) está em `list-movie-ids.txt` (200, 155.711
  bytes) e BB (1396) em `list-tv-ids.txt` (200, 40.783 bytes) — os títulos
  existem; o 0 streams não é falta de catálogo.
- **Rede:** a homepage linka `cineveo.cfd`, `pobreflixpb.com`,
  `redecanaisby.me`, `vizer.courses`, `futemaxx.vip`, `pipocacine.art`;
  parceiros listados incluem Cineveo, Vizer, PobreFlix, RedeCanais — a
  mesma família dos serviços já barrados (Vizer, PobreFlix).

### (4) Respostas às duas perguntas

**(a) É o mesmo RedeFlix do addon? Sim.** O `redeflixapi.my` é o backend
atual do mesmo serviço: mesmo nome, mesmos paths `/filme/` e `/serie/` por
TMDB id, redirect oficial `.store` → `.cfd` → `.my`, canonical apontando
p/ `.my`. O que mudou foi o modelo: virou serviço pago por iframe, com
gate anti-bot no player.

**(b) Por que 0 streams? Duas causas empilhadas — qualquer uma sozinha já
basta:**
1. **Host morto:** o provider chama `redeflixapi.store`, que redireciona
   (308 → 301) e descarta o caminho — o fetch sempre termina na homepage,
   que não tem os `const` que o extrator procura.
2. **Gate Turnstile no host vivo:** mesmo apontando p/ `.my`, as páginas
   `/filme/` e `/serie/` devolvem a página de verificação humana (4,4 KB),
   não a página do player — um fetch de servidor não passa, e furar
   Turnstile é proibido pelas regras do Davi. Os links `.mp4` diretos são
   recurso de plano pago, e o acesso gratuito exige conta + login.

### (5) Especificação do fix (se houver)

**Não há fix implementável dentro das regras do Davi.** Registro só p/
completude o que seria o fix mínimo *se* o gate não existisse: trocar
`BASE_URL` de `https://redeflixapi.store` p/ `https://redeflixapi.my`,
mantendo os paths `/filme/{id}` e `/serie/{id}/{s}/{e}` e o regex de
`const defaultUrl` / `const legendadoUrl`. Esse fix é **necessário mas NÃO
suficiente**: aplicado hoje, ele só trocaria o fracasso de "HTML da
homepage" p/ "HTML do gate Turnstile" — continuaria 0 streams de qualquer
servidor. Não existe caminho server-side: não se pode resolver/furar
Turnstile, não se pode usar WebView/headless no servidor, o teste grátis
exige conta + e-mail, os planos são pagos e o provider não tem (nem pode
embutir) credencial. **Recomendação: não implementar a troca de host; o
provider fica quebrado por desenho do serviço.**

### (6) Veredito

**NÃO PORTÁVEL** — o player é um iframe atrás de Turnstile por desenho,
num serviço pago (VOD R$ 109,90/mês, API R$ 299,90/mês, acesso grátis só
com conta + login); o host que o provider usa (`.store`) morreu e
redireciona p/ a homepage; e os `.mp4` diretos são recurso de plano pago.
Vale p/ addon e p/ plugin repo (ambos são fetch-only, sem navegador).
Teste opcional e informativo — abrir `https://redeflixapi.my/filme/598` no
navegador do celular p/ ver se um browser humano passa do gate — **não
muda o veredito**, porque mesmo passando, o addon (server-side) não pode
reproduzir esse fluxo.

## 4. O que falta (para fechar de vez)

1. **HypeFlix VIP — probe no BeamUp (só com aprovação do Davi):** o teste
   exato está no §2 — `GET /` precisa dar 200, título → `data-post`,
   dooplayer → `embed_url`, myembed → provar o vídeo final. Se o BeamUp
   passar no site mas o myembed devolver a página estacionada, o port
   morre aí — e reabrir o myembed exigiria prova + decisão do Davi.
2. **hypeflix.club — nada que mude o veredito**; só re-investigar se o site
   remover o ad-gate.
3. **RedeFlix — nada a implementar** (o fix de trocar o host é insuficiente,
   ver §3.5). Teste opcional no celular (`/filme/598` no navegador) só
   informa se um humano passa do gate; não muda o veredito.

## 5. Arquivos e provas desta investigação

- Scratch do hypeflix.club (não commitado): `/tmp/hypeflix_home.html`
  (113.592 B), `hypeflix_search_cdd.html`, `hypeflix_search_bb.html`,
  `hypeflix_cdd.html`, `hypeflix_bb.html`, `hypeflix_bb1x1.html`,
  `hypeflix_gate.js` (13.160 B — o motor do gate, lido na íntegra),
  `hypeflix_gate_token.body`, `hypeflix_ads.js`, `hypeflix_jump.html`,
  `hypeflix_wpjson.json`.
- Scratch do hypeflixvip.com (não commitado): `/tmp/hypeflix/`
  (`vip-home.html`, `vip-robots.txt`, `lat-home.html`, `lat-ep.html` etc.).
- RedeFlix: medições feitas com harness Node sobre o provider real
  (`providers/redeflix.js`) e curl com/sem `-L` na cadeia de redirect;
  nenhum arquivo de scratch deixado (resultados transcritos acima).
