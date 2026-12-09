# Investigação: `SuperflixAPI` (+ TopFlix) — dá para portar para o King Cine?

Data: 2026-12-06 · Testes feitos da VM (curl, sem navegador, sem login).
Títulos de controle: Cidade de Deus (TMDB `598`, IMDb `tt0317248`) e
Breaking Bad 1x1 (TMDB `1396`, IMDb `tt0903747:1:1`). Ponto de partida:
`ADDONS-ANALISE.md` (CineTvPlay) + lista NÃO PODE do Davi
(`provider-candidates.md`, linha 30: "SuperFlixAPI / TopFlix — Turnstile
(TopFlix: WarezCDN + Turnstile)").

**Veredito: NÃO PORTÁVEL como provider de stream direto — o SuperflixAPI
não é uma API de vídeo: é um serviço de embed por iframe. O "plugin
javascript" da documentação é só o player deles dentro de um `<iframe>`
num site de terceiros; não existe endpoint público que devolva uma URL
`.m3u8`/`.mp4`. E o domínio inteiro está atrás de Cloudflare challenge
(403 em tudo, da VM). O vídeo por trás do embed é o TopFlix/WarezCDN,
com verificação humana — o mesmo bloqueio Turnstile que já tinha
barrado o port como plugin. Ser addon em Node não muda nada aqui.**

Nenhuma credencial, token ou URL assinada está colada neste relatório.

---

## 1. O que é o SuperflixAPI

- **Serviço de embed para sites.** Slogan (em todos os domínios):
  "Adicione filmes, séries, doramas, desenhos e animes em seu site."
  O modelo é: o site de terceiro coloca um `<iframe>` apontando para
  uma página de player do SuperflixAPI, com o TMDB ID no caminho.
- **Domínios (migra de TLD com frequência):** `superflixapi.boats`
  (o atual, usado pelo CineTvPlay), `.online`, `.rest`, `.cyou`,
  `.dev` (morto), `.ps` e `.run` (inacessíveis da VM, HTTP 000).
  Todos os espelhos vivos devolvem o mesmo 403 (ver §3).
- **Não é uma API JSON.** Não há busca, catálogo, nem endpoint de
  stream documentado. O que existe:
  - Filme: `https://superflixapi.boats/filme/<tmdbId>#noLink`
  - Série: `https://superflixapi.boats/serie/<tmdbId>/<temporada>/<episodio>#noEpList`
  - Ao vivo (só canais, não VOD): `/lista?category=canais&format=json`
    — ver §5.

## 2. O "plugin javascript" — o que ele realmente é

O Davi perguntou se, sendo os addons em JavaScript, o plugin JS do
SuperflixAPI facilitaria o port. **Não: o plugin é um embed, não uma
fonte de vídeo.** Evidências:

- **CineTvPlay** (analisado em `ADDONS-ANALISE.md`): as streams do
  SuperflixAPI são só `externalUrl`
  (`https://superflixapi.boats/serie/1396/1/1`) — o próprio site do
  CineTvPlay avisa que as fontes "são páginas de player" e o Stremio
  mostra "Abrir player" (abre o navegador). Nenhum `url` direto.
- **Sites de terceiros** (ex.: blogs de anime no Blogger) usam o
  mesmo padrão: `player03: { iframe:
  "https://superflixapi.ps/serie/278635/01/04#noEpList" }` — o
  SuperflixAPI é o "Player 03", um iframe ao lado de players que
  entregam `.m3u8` direto.
- **App Flix** (`RenanSantosF/Flix`, GitHub, README lido na íntegra):
  app pessoal Next.js/Android cuja reprodução é "via SuperFlixAPI" —
  e o README deixa explícito: *"Um único embed oficial, sem modos
  experimentais nem entrada de URL direta."* Séries usam
  `/serie/{TMDB}/{temporada}/{episodio}#noEpList`, filmes
  `/filme/{TMDB}#noLink`. E mais: *"Nenhum endpoint de vídeo é
  adivinhado e não há proxy de HTML/stream."* Ou seja: nem um app
  feito em cima do serviço extrai URL de vídeo dele — ele embute o
  player e pronto.
- **Sim, addons Stremio são JavaScript** (o King Cine é Node.js com
  `stremio-addon-sdk`) — mas isso não ajuda: o provider de um addon
  precisa devolver `url` (o vídeo, `.m3u8`/`.mp4`) + `behaviorHints`.
  Um iframe não cabe num `url` de stream; o máximo que daria seria
  `externalUrl`, que abre o navegador — fora do modelo do piloto
  (stream-only, toca dentro do app).

## 3. Testes com curl (como o addon faria)

Todos os testes com UA de navegador (Chrome 131) e sem login:

| URL | Resultado |
|---|---|
| `https://superflixapi.boats/` (raiz) | **HTTP 403**, `text/plain`, 25 bytes: `Your request was blocked.` |
| `https://superflixapi.boats/serie/1396/1/1` (BB 1x1) | **HTTP 403**, mesmo corpo |
| `https://superflixapi.boats/filme/598` (CdD) | **HTTP 403**, mesmo corpo |
| `https://superflixapi.boats/docs` e `/api` | **HTTP 403**, mesmo corpo |
| `https://superflixapi.online`, `.rest`, `.cyou` (raiz) | **HTTP 403**, mesmo corpo |
| `https://superflixapi.dev` | HTTP 000 (fora do ar) |
| `https://superflixapi.ps/serie/1396/1/1`, `.run` idem | HTTP 000 (inacessível da VM) |
| `https://superflixapi.boats/lista?category=canais&format=json` | **HTTP 403**, mesmo corpo |

Headers da resposta 403: `Server: cloudflare`, `CF-RAY:
a65cd82ebf84bcc5-ATL`, `Cf-Mitigated: challenge`, CSP apontando para
`challenges.cloudflare.com` — é o **Cloudflare Managed Challenge
(Turnstile)**, não um 404 nem um erro da API. O bloqueio atinge
qualquer path, com ou sem UA de navegador.

**Ressalva honesta:** o bloqueio pode ser específico da VM (IP de
datacenter), como o 403 do MovieBox era — o IP do BeamUp pode passar,
como passou lá. Mas passar no challenge não resolveria o port: a
página que voltaria é um player em JavaScript, sem endpoint de vídeo
documentado (ver §2). Extrair a URL do vídeo exigiria rodar o player
num navegador (ou reverter o JS dele) — fora do escopo de um provider
e frágil por desenho.

## 4. TopFlix (`topflix2.cyou`) — o site parceiro

- **Homepage carrega da VM:** HTTP 200, 459 KB, sem Turnstile e sem
  `warezcdn`/`superflixapi` no HTML. É uma página de catálogo (pôsteres
  TMDB), não a página de vídeo.
- **Página de filme** (`/filme/mexico-1986`): HTTP 200, 152 KB, sem
  Turnstile/`warezcdn`/`superflixapi` no HTML estático. Os 14
  `<iframe>` são placeholders de template (`src="${src}"`) — a URL do
  player só é injetada por JS na hora do clique (seletor de players:
  `player-btn`, `playerType`, `dataset.playert...`). O HTML estático
  não revela o servidor de vídeo nem a URL do stream.
- **Conclusão parcial:** o Turnstile do TopFlix (o motivo da lista
  NÃO PODE) não aparece na homepage nem na página do filme — ele deve
  estar na página de reprodução, como o README do Flix confirma:
  *"A página de reprodução exige verificação humana neste ambiente;
  não foi contornada."* Ou seja: o vídeo em si continua atrás de
  verificação humana. Não tentei furar nada — só observei o que as
  páginas devolvem.

## 5. O único endpoint JSON que existe — e por que não serve

O app Flix documenta (e valida com teste de regressão) um endpoint de
**canais ao vivo**: `/lista?category=canais&format=json` (e
`category=eventos`), que devolve `logo_url`, `embed_url`,
`start_time`, `category` e `embeds[].provider`, com as URLs de
reprodução no domínio SuperFlixAPI HTTPS. Em 17/10/2026 eram 327
canais e 265 eventos.

- É **ao vivo, não VOD** — não resolve filme/série, que é o que o
  King Cine precisa.
- Da VM dá o mesmo 403 do §3; não foi possível confirmar o formato
  da resposta nem se as URLs de reprodução são `.m3u8` diretos.
- Não investigado além disso: fora do escopo do addon (stream-only
  de filmes e séries).

## 6. Regras do Davi

- **SuperflixAPI/TopFlix está na lista NÃO PODE** — usar essa fonte
  de qualquer forma (até como `externalUrl`) precisaria de reversão
  explícita dele. Esta investigação não reverte nada: só apura os
  fatos.
- **Sem credencial em jogo:** o serviço não pediu chave, token,
  cadastro ou pagamento em nenhum ponto testado — o bloqueio é o
  Cloudflare challenge, não autenticação. Nada a embutir, nada a
  pedir.

## 7. O que faltaria para implementar (se um dia virar portável)

Nada implementável hoje. Para o SuperflixAPI virar provider, faltaria
**tudo**:

1. Um endpoint (documentado ou descoberto) que devolva a URL do
   vídeo por TMDB/IMDb id — hoje não existe para VOD.
2. Acesso sem challenge a partir do servidor (o BeamUp precisaria
   passar no Cloudflare do domínio — não testado, e o Davi teria
   que aprovar o teste).
3. Reversão explícita do Davi da entrada NÃO PODE (SuperFlixAPI /
   TopFlix) na lista de providers.

A única forma "portável" hoje seria devolver `externalUrl` para a
página do player (como o CineTvPlay faz) — mas isso abre o navegador,
não toca dentro do Nuvio/AOTV, e contraria o modelo stream-only do
King Cine. Não recomendado.

## Próximo passo sugerido

Nenhum, do lado do addon. Se o Davi quiser insistir, o único caminho
seria o celular dele: abrir a página do player
(`https://superflixapi.boats/serie/1396/1/1`) no navegador do celular
e ver se o vídeo toca lá — isso diria se o challenge é só da VM.
Mas mesmo tocando, ainda faltaria descobrir de onde sai a URL do
vídeo (o player é JS, o vídeo é TopFlix/WarezCDN com verificação
humana). Arquivar como NÃO PORTÁVEL, igual ao embedplayer2.

---

## 8. TopFlix — cadeia do player, 2026-12-06 (aprofundamento)

O Davi testou os sites e escolheu o TopFlix como o único que valeria
portar. Esta seção segue a cadeia do player do TopFlix **direto** (não
via SuperflixAPI) com curl, para ver se existe alguma via portável.
Títulos de controle: Cidade de Deus (`/filme/cidade-de-deus`, TMDB
598) e Breaking Bad 1x1 (`/serie/breaking-bad/1/1`, TMDB 1396).

**Veredito do aprofundamento: NÃO PORTÁVEL — a cadeia trava no
passo 3 (`POST /__siteplay/start`, HTTP 419) e, mesmo passando dali,
as fontes são embeds (iframes), não URLs de vídeo.**

### 8.1 A cadeia, passo a passo (tudo lido do JS real da página)

1. **Página do título** — `/filme/cidade-de-deus` (200, 161 KB) e
   `/serie/breaking-bad/1/1` (200, 180 KB). O HTML traz o container
   `#movie-player-container` com `data-playbackhandle="ph_..."` (um
   handle novo a cada render — confirmado: 4 GETs seguidos deram 4
   handles diferentes), `data-history-itemid="403"`,
   `data-playertype="filme"|"episodio"`. **Não há Turnstile na
   página** (nenhum `turnstile`/`sitekey`/`challenges.cloudflare.com`
   no HTML) e a página **não define nenhum cookie**
   (`Set-Cookie` ausente; `cf-cache-status: DYNAMIC`).
2. **Token CSRF** — o JS busca `GET /csrf-token` no carregamento da
   página: 200 `{"token": "..."}`, e essa chamada define os cookies
   `laravel_session` + `XSRF-TOKEN` (o site é Laravel). O token do
   meta `csrf-token` começa vazio no HTML e é preenchido por esse
   script.
3. **Clique no play** — o JS dispara (fire-and-forget)
   `POST /meu-perfil/historico/registrar` (telemetria; 404 para
   visitante sem login) e depois `POST /__siteplay/start` com
   `{"handle": "<playbackHandle>"}` + header `X-CSRF-TOKEN` +
   cookies (`credentials: 'same-origin'`). A resposta esperada seria
   `{sources: [{label, url}, ...]}` e a página mostraria um seletor
   de fontes; clicar numa fonte monta um `<iframe>` com a URL dela
   (+ `#color:...`, e `#noEpList` para episódios). O comentário no JS
   diz que as fontes são **RedeCanais, Superflix e Overflix**
   ("O RedeCanais usa a estrutura visual original #player >
   #video-wrapper > iframe. Superflix/Overflix continuam com o
   comportamento padrão").
4. **O iframe** — a URL da fonte é um embed (ex.: SuperflixAPI).
   O vídeo por trás é o WarezCDN (ver §8.4).

### 8.2 O bloqueio: `POST /__siteplay/start` sempre devolve 419

Reproduzido com curl em **6 fluxos diferentes**, sempre
`HTTP 419 {"error":"Sessão de reprodução expirada."}` — com handle
renderizado segundos antes, token CSRF válido, cookies, `Origin`,
`Referer`, `Sec-Fetch-*`, sessão criada antes ou depois da página,
com ou sem o POST de histórico:

| Fluxo | Resultado |
|---|---|
| Página → csrf-token → start (handle fresco) | 419 sessão expirada |
| Mesmo fluxo, handle de 10 min atrás | 419 (igual) |
| Sessão criada antes da página → csrf de novo → start | 419 |
| Sessão criada antes, **um só** csrf, start com o mesmo token | 419 |
| Página → csrf → histórico → start | 419 (histórico: 404 p/ visitante) |
| BB 1x1 (`/serie/breaking-bad/1/1`, `playertype=episodio`) | 419 (igual) |

**Prova de que o CSRF passa e o problema é o handle:** controles no
mesmo fluxo — handle válido + **token lixo** → 419
`{"message":"CSRF token mismatch."}`; handle **lixo** + token válido
→ 419 `{"error":"Sessão de reprodução expirada."}` (o mesmo erro do
handle fresco); sem token/cookie → CSRF mismatch. Ou seja: o token é
aceito, o servidor chega ao controller e a busca do handle falha —
para handle fresco e para handle inventado, indistinguivelmente.

O que o navegador faz que o curl não reproduziu **não foi
identificado**: a superfície de rede da página foi mapeada por
completo (só existem `/csrf-token`, `/__siteplay/start`,
`/meu-perfil/historico/registrar` e um pixel de telemetria para um
domínio externo de stats) e todos foram replicados. Hipóteses
restantes (não testáveis por curl): a sessão de reprodução ser
validada contra estado que só o navegador cria, ou o backend
validar o handle em outro servidor sem cache compartilhado. **Nada
foi furado** — nenhum bypass de challenge foi tentado; só foram
repetidas as chamadas que o próprio JS da página faz.

### 8.3 Turnstile — onde ele está (e onde não está)

- **Não está** na homepage nem nas páginas de filme/série do
  TopFlix: ambas devolvem 200 para curl, sem challenge.
- **Está** (conforme o README do app Flix e a investigação anterior)
  na **página de reprodução** — isto é, no embed/player por trás
  das fontes — e no domínio inteiro do SuperflixAPI (403
  `Cf-Mitigated: challenge` em todos os paths, §3).
- O 419 do `/__siteplay/start` é a **primeira** barreira e já basta
  para inviabilizar o port: a lista de fontes nunca é revelada a um
  cliente sem navegador.

### 8.4 WarezCDN — sem URL acessível sem passar pelo bloqueio

- Nenhuma URL de WarezCDN aparece no HTML nem no JS da página do
  TopFlix: ela só existiria **dentro** do player do embed — que por
  sua vez está atrás do 419 (§8.2) e do challenge do SuperflixAPI
  (§3).
- O que se sabe dele por fonte externa (docs do p-stream, projeto
  aberto): é um sistema multi-componente com IDs cifrados
  (`getDecryptedId`/`decrypt`), enumeração de vários servidores de
  embed e extração HLS/MP4 — e **todos os componentes WarezCDN estão
  desabilitados** (`disabled: true`) no p-stream. Não há padrão
  público de URL direta testável sem o ID cifrado do embed.
- O "Overflix" citado no JS do TopFlix como fonte não é o app
  antigo de recomendações que aparece nas buscas (APKPure, removido
  da Play Store em 2023, sem streaming) — é o serviço de embed
  usado como fonte; nenhum domínio público dele foi localizado.

### 8.5 Alternativa via SuperflixAPI — mesmo caminho, mesmo bloqueio

O iframe do SuperflixAPI aponta para o mesmo backend de vídeo
(TopFlix/WarezCDN): as fontes do seletor do TopFlix incluem o
Superflix, e o player do SuperflixAPI é o que reproduz o conteúdo
do TopFlix. Ou seja: **não é um caminho alternativo** — é o mesmo
caminho, com o mesmo challenge (§3) e sem endpoint de vídeo (§2).

### 8.6 O que faltaria para implementar

1. Uma forma de `POST /__siteplay/start` aceitar o handle fora de
   um navegador — hoje ele rejeita qualquer cliente curl, e o motivo
   exato não foi identificado (não é o CSRF, não é a idade do
   handle, não é a sessão).
2. Mesmo passando dali: extrair URL de vídeo de um embed (Superflix/
   Overflix/RedeCanais), que hoje só entrega iframe — e o embed em
   si está atrás de challenge.
3. Reversão explícita do Davi do NÃO PODE (SuperFlixAPI / TopFlix).

**Ressalva honesta:** o 419 pode ser específico do IP da VM
(datacenter), como o 403 do MovieBox era — o IP do BeamUp (servidor
do addon) nunca foi testado contra esse endpoint, e um teste de lá
exigiria subir um probe. Mas mesmo que o BeamUp passasse, o passo
seguinte (embed sem URL de vídeo) continuaria bloqueando o port.
O único teste que ainda faria sentido, se ele insistir, é o Davi
abrir a página do título no navegador do celular e tocar o vídeo —
isso provaria que a cadeia funciona num navegador real, sem mudar
o fato de que o addon (servidor) não consegue repeti-la. Não pedir
isso a ele agora; só registrado aqui.

---

## 9. WarezCDN (`warezcdn.sbs`), 2026-12-06

O Davi passou o link do site do WarezCDN
(`https://warezcdn.sbs/`) porque a investigação do TopFlix (§8) não
tinha coberto esse domínio. Testes feitos da VM (curl, UA de
navegador, sem login).

**Veredito: NÃO PORTÁVEL — três bloqueios empilhados, e o primeiro
já basta: o domínio inteiro nega qualquer pedido da VM.**

### 9.1 O que o site é — não dá nem para ver

Todos os paths testados devolvem o mesmo **HTTP 403, corpo
`Your request was blocked.`** (`text/plain`, 25 bytes, `Server:
cloudflare`): raiz, `/filme/tt0317248`, `/serie/tt0903747/1/1`,
`/embed/...`, `/player.php?id=test`, `/api`, `/docs`, `/v1`,
subdomínios `embed.` e `api.`, HTTP e HTTPS. Não muda com UA mobile
(Pixel 9/Chrome) nem com `Referer: https://topflix2.cyou/`. Não é
uma página de challenge (Turnstile) — é um **bloqueio duro do WAF
do Cloudflare**, sem formulário, sem JS, sem nada para resolver.
A única resposta 200 do domínio é o `/robots.txt`, que é o
robots genérico gerenciado pelo Cloudflare (só fala de
content-signals de IA; nenhuma estrutura de URL revelada).

Ou seja: da VM não dá para saber o que o site é — se é painel,
doc, player ou landing. Não há página pública observável.

### 9.2 O que se sabe da cadeia (código aberto)

O funcionamento do WarezCDN está documentado no código aberto do
movie-web/p-stream (`sussy-code/providers`, branch `master`,
lido na íntegra):

- **Bases:** `https://embed.warezcdn.com` (páginas de título),
  `https://warezcdn.com/embed` (API), `https://warezcdn.com/player`
  (player), `https://workerproxy.warezcdn.workers.dev` (proxy).
- **Filme:** `GET /filme/{imdbId}` → HTML com
  `.hostList.active [data-load-embed]` (a URL/ID do embed) e
  `data-load-embed-host` (`mixdrop` ou `warezcdn`).
- **Série:** `GET /serie/{imdbId}/{s}/{e}` → regex do
  `data-load-episode-content="(\d+)"` → `POST /serieAjax.php`
  (`getAudios={episodeId}`, `X-Requested-With: XMLHttpRequest`)
  → JSON com `list['0']` (`warezcdnStatus === '3'` = ok) e `id`.
- **Resolver o embed:** `GET /player.php?id={embed}` (Referer
  `/getEmbed.php?id={embed}&sv=warezcdn`) → extrair
  `let allowanceKey = "..."` → `POST /functions.php`
  (`getVideo={embed}&key={allowanceKey}`) → JSON `{id: "<base64>"}`.
- **Decrypt do ID:** `atob` → trim → reverte a string inteira →
  pega os últimos 5 caracteres, reverte eles, concatena. O
  resultado é um file id.
- **HLS:** `GET https://cloud.mail.ru/public/uaRH/2PYWcJRpH`
  (página pública de share) → regex de `"videowl_view"` →
  `{videowlUrl}/0p/{btoa(fileId)}.m3u8?double_encode=1` —
  marcado `IP_LOCKED` (a URL só vale para o IP que resolveu).
- **MP4:** probe de `https://cloclo{id}.cloud.mail.ru/weblink/view/{fileId}`
  (`id` de 50 a 64, `Range: bytes=0-1`, espera 206) → serve via
  `workerproxy.warezcdn.workers.dev/?url={streamUrl}`.

Conclusão da cadeia: **o vídeo nem mora no WarezCDN — mora no
`cloud.mail.ru`**. O WarezCDN é só o índice (título → ID cifrado
do embed) e o resolver.

### 9.3 Testes com curl (VM, UA de navegador)

| URL | Resultado |
|---|---|
| `warezcdn.sbs/` (raiz, desktop e mobile) | 403 "Your request was blocked." |
| `warezcdn.sbs/filme/tt0317248` (CdD) | 403, idem |
| `warezcdn.sbs/serie/tt0903747/1/1` (BB 1x1) | 403, idem |
| `warezcdn.sbs/{api,docs,embed,player,v1,player.php}` | 403, idem |
| `embed.warezcdn.sbs/`, `api.warezcdn.sbs/` | 403, idem |
| `warezcdn.sbs/robots.txt` | 200 (robots genérico do Cloudflare) |
| `embed.warezcdn.com/filme/tt0317248` | 000 (host não responde — morto) |
| `warezcdn.com/` | 302 → `forsale.dynadot.com/warezcdn.com` (**domínio à venda**) |
| `warezcdn.com/player/player.php`, `/embed/getEmbed.php` | 302 (mesmo redirect de venda) |
| `workerproxy.warezcdn.workers.dev/` (raiz) | 404 (o worker existe, mas a raiz não diz nada) |
| `cloud.mail.ru/public/uaRH/2PYWcJRpH` | 200 (846 KB, `videowl_view` presente, `cloclo51...`) |

### 9.4 O bloqueio final (são três)

1. **As bases documentadas morreram:** `warezcdn.com` está à
   venda (redirect para a Dynadot) e `embed.warezcdn.com` não
   responde. O código aberto que descreve a cadeia aponta para
   domínios que não existem mais.
2. **O domínio atual (`warezcdn.sbs`) bloqueia tudo da VM** com
   403 duro do WAF — sem challenge para passar, sem página para
   ler, sem endpoint visível. Não há como descobrir nem o que o
   site oferece, quanto mais um endpoint de vídeo.
3. **Mesmo que o bloqueio caísse, a cadeia não serviria no addon:**
   o HLS é `IP_LOCKED` (a URL resolvida no servidor do addon só
   tocaria no IP do servidor, não no celular do Davi); o MP4
   depende do worker proxy; e sem o ID cifrado do embed — que só
   sai do player, atrás do bloqueio — não há como montar nenhuma
   URL de vídeo. Não existe índice público título → ID.

### 9.5 Relação com o TopFlix

Nenhuma evidência nova liga os domínios: nenhuma URL do WarezCDN
aparece no HTML/JS do TopFlix (§8.4), e o `.sbs` não revela nada
(tudo 403). O que continua valendo é o que já se sabia: o vídeo
por trás dos embeds do TopFlix (fontes Superflix/Overflix/
RedeCanais) é o WarezCDN — mas o caminho até ele passa pelo
`POST /__siteplay/start` (419, §8.2) e pelo challenge do
SuperflixAPI (§3). O `.sbs` não abre um atalho: é o mesmo
backend, com mais um bloqueio na frente.

### 9.6 O que faltaria para implementar

1. Acesso sem bloqueio do WAF ao `warezcdn.sbs` (ou às bases
   antigas — mortas) a partir do servidor do addon.
2. Um jeito de obter o ID do embed por título (TMDB/IMDb) sem
   passar pelo player.
3. Resolver o `IP_LOCKED` do HLS — na prática, inviável do
   servidor; o MP4 via worker proxy seria a única via teórica,
   e o worker nem foi testado com uma URL real (não há file id).

**Ressalva honesta:** o 403 pode ser específico do IP da VM
(datacenter), como outros bloqueios desta série — o celular do
Davi ou o servidor do BeamUp poderiam passar. Mas mesmo passando,
ainda faltaria a cadeia inteira (§9.2) e o HLS continuaria
`IP_LOCKED`. O único teste restante com sentido seria o Davi abrir
o `warezcdn.sbs` no navegador do celular e ver se carrega — isso
só diria se o bloqueio é da VM; não abriria o port. Não pedir
isso a ele agora; só registrado aqui.


---

## Adendo (2026-12-09) — Re-análise da família OverFlix pela outra IA

Em 2026-12-09 o Davi enviou à outra IA (sem as restrições deste trabalho) o TopFlix e o `vizer.makeup` para ajudar na análise do SuperflixAPI. Ela respondeu que TopFlix e Vizer são o mesmo motor (framework `overflix`, white-label com N domínios), que o hash do SuperflixAPI é entregue de graça pelo site parceiro via `POST /__siteplay/start`, e propôs um adapter único para a família mais uma triagem em tiers da lista de fechados.

**Avaliação: é uma redescoberta.** A família white-label e o fluxo `__siteplay` já estavam provados aqui (§8) e em `TELEGRAM-SUPERFLIX-LEVA.md` §0 (dois kits white-label, mesmo backend; homepages byte-idênticas exceto a marca). O plano Tier 1 (um adapter, zero login no caminho feliz) cai no que já foi testado: o `POST /__siteplay/start` devolve **419 em 6 fluxos** (§8.2, com controles provando que o CSRF passa e a busca do handle falha); no `vizer.makeup` o start dá 200, mas os frames dão 403 (Telegram leva §5). O adapter não entregaria vídeo nenhum — não montar.

**Distinção importante, verificada ao vivo em 2026-12-09:** o TopFlix portado (`topflix.actor`) **NÃO é overflix** — homepage 200, 115.629 bytes, zero marcadores `__siteplay`/`playbackhandle`/`overflix` (é outro site, API JSON direta, já no King Cine v0.9.0). O que ela analisou foi o `topflix2.cyou` (vivo: 200, 450.703 bytes, Laravel, `meta csrf-token` vazio; "encerrado" na lista = cadeia fechada, não domínio morto). Se o Davi mandou o `.actor` para ela, ela confundiu os dois sites.

**RedeFlix como "mesmo motor":** a homepage do `redeflixapi.my` nem responde da VM (HTTP 000, 0 bytes) — o fingerprint é impossível daqui; e mesmo que seja o mesmo motor, é pago + Turnstile, não entra de graça.

**Pontos dela já falsificados pelos nossos testes:**

- **TelaFlix/VidCell — "manda o Origin certo":** os dois Origins candidatos já foram tentados (`Origin: https://vidcell.com` e `Origin: https://telaflix.lat`, com Referer) → 403 `origem_recusada` (`LEVA-LIETBR-4-ANALISE.md` §3). O reuso do `X-Sessao` é irrelevante sem Turnstile (a sessão só existe após Turnstile válido, validado no servidor).
- **Rei dos Embeds — "segmento 403 é Referer/Origin faltando ou query token":** a probe v2 já mandou o Referer exato da playlist, o segmento não tem query (`seg1HasQuery: false`), e deu HEAD 403 + GET 403, 0 bytes (2026-12-09, `TV-AO-VIVO-ANALISE.md`).
- **Doramogo — "filtre pelo `isDecoy`":** TODOS os segmentos são o mesmo arquivo decoy de 2 s (md5 `e660ca41…`, 191.572 bytes) para qualquer título/episódio/host vindo de IP datacenter; filtrar pelo flag não adianta, e o flag já era conhecido (`LEVA-5-SITES.md` §3).
- **egecalu — "curl-impersonate":** barrado pelas regras (furar anti-ataque). E o "teste GET com Range para ver se o 403 é só em HEAD" já foi feito pelo próprio Davi no celular (`curl -r 0-1023 -L` → 403 Cloudflare, 4.551 bytes).
- **Família Xtream como "fallback estrutural":** barrada pela regra dura (credencial compartilhada = caso meuvod); o AES do RedeMuvi ser "replicável" é justamente embutir a credencial.

**Pontos sem efeito no veredito:**

- **FenixFlix — "falta Origin":** não testado, mas o upstream seguiria oculto atrás do proxy do autor (o veredito é sobre a fonte, não sobre tocar um token).
- **freekz — "PoW portável":** portar o PoW não tira o Turnstile, que é o bloqueio para o addon.
- **"Rode no dispositivo":** já é o veredito para Rivo/Netcine/Vizer (candidatos a plugin); para Doramogo/egecalu/RedeCanais, não provado (egecalu 403 até do celular; RedeCanais com challenge também no BeamUp).
- **A seção "Desista" (watched.cx, hypeflix, CineJoy)** concorda com os nossos vereditos.

**O que presta da resposta dela:** o `topflix2` estar vivo (cadeia fechada, domínio vivo) e os nomes MegaFlix/SuperFlixOnline na família (não verificados por nós). O único teste que reabriria alguma coisa seria uma probe no BeamUp do `POST /__siteplay/start` — ressalva honesta do próprio §8.6 (o 419 pode ser específico do IP da VM) — mas mesmo que o BeamUp passasse, o passo seguinte (embed sem URL de vídeo, atrás de challenge) continuaria bloqueando o port.

**Veredito inalterado: NÃO PORTÁVEL.** Nenhuma linha da lista muda por esta re-análise.

---

## Adendo 2 (2026-12-09) — A outra IA aceita as correções e reordena em torno do vizer; re-testes ao vivo

Em 2026-12-09 13:20 a outra IA respondeu aceitando as correções — "inclusive as que eu não tinha como saber" — e propôs reordenar tudo em torno do vizer como "única fresta": o único lugar onde o `start` dava 200, e portanto o único onde o problema do frame poderia ser estudado isolado. A prioridade passaria a ser atacar o 403 do frame **no vizer**, onde já haveria hash, em vez de tentar furar o 419. Ela propôs cinco experimentos:

1. **Handle determinístico?** Recarregar a mesma página duas vezes e comparar os handles. Idênticos → determinístico, e aí decodificar base62 e procurar o ID do título no payload, para mintar o handle localmente. Diferentes → por render, e o vínculo é o que importa.
2. **Nonce companheiro?** Capturar o `Set-Cookie` da resposta HTML. Se aparecer cookie novo junto com o handle, é nonce companheiro e ele teria sido dropado nas 6 tentativas do §8.2 — o POST exigiria os dois.
3. **Replay de HAR verbatim**, imediato, mesmo IP: 200 → falta header, bissectar; 419 → o handle é de uso único e o browser o consome no clique.
4. **Frame do vizer com `Referer` + cookies da sessão:** se voltar a tocar, era Referer. Se o 403 persistir, abrir a mesma URL de frame no navegador de outra rede: toca → o token é preso a IP/clearance; 403 também → o token é de uso único e o frame já foi queimado.
5. **`getVideo` legado no vizer**, com o hash que o `start` deu: se responder m3u8/MP4, o gate inteiro seria contornável e o Turnstile do `playback_gate` nunca entraria no caminho.

**Re-testes ao vivo em 2026-12-09 13:20–13:22** (curl da VM, sem login, sem bypass; título de controle: Cidade de Deus):

- **Handle determinístico? NÃO.** Dois loads da mesma página no `topflix2.cyou` e no `vizer.makeup` deram **4 handles diferentes**. A ideia de decodificar base62 morre aqui — e já estava morta no §8.1 (4 GETs seguidos, 4 handles diferentes). O handle é por render, com o formato `ph_...` de 50 caracteres base62.
- **Cookie companheiro? NÃO.** As páginas de título setam **ZERO `Set-Cookie`** nos dois domínios. Nada foi dropado: os 6 fluxos do §8.2 já mandavam os cookies de sessão do `/csrf-token` (sessão criada antes ou depois da página).
- **A "fresta" do vizer FECHOU — o achado principal desta rodada.** Em 2026-12-06 o `start` do vizer era o único que dava 200 (Telegram leva §5); hoje dá **419 duas vezes** (handle fresco + sessão fresca, retry confirmado, erro "Sessão de reprodução expirada."). O 419 agora é universal nos 7 frontends (topflix2 + os 6 da leva Telegram). Sem hash não há frame para atacar — a repriorização dela não tem ponto de partida.
- **Frame com Referer + cookies:** Referer já testado (Telegram leva §0, headers completos de navegador); cookie de sessão não se aplica (origem diferente: a sessão é do `vizer.makeup`, o frame é `warezcdn.sbs`/`superflixapi.boats`); e sem `start` 200 não há frame fresco para testar (expira em 180 s).
- **`getVideo` com o hash do vizer:** testado literalmente — `POST superflixapi.boats/player/index.php` → **403 "Your request was blocked." (25 bytes)** antes de qualquer lógica do endpoint. O host bloqueia todos os paths da VM (§3); hash nenhum muda isso. E o input está errado: o `pg_` é id de sessão do frame (180 s), não o hash legado do embed. O "`playback_gate`" que ela cita é do RedeFlix, não do SuperflixAPI — o challenge aqui é o Cloudflare no próprio host do SuperflixAPI.
- **HAR replay:** a única ideia genuinamente não testada — precisaria do celular do Davi (exportar o HAR do DevTools tocando no topflix2) e o replay rodaria do IP da VM: 200 seria decisivo (header faltando), 419 não distinguiria uso único de bloqueio por IP. Valor esperado baixo depois dos 6 fluxos cobrirem toda a superfície de rede.

**Veredito inalterado: NÃO PORTÁVEL.** O que segue aberto: probe no BeamUp do `start` (ressalva do §8.6, não aprovada — e mesmo passando, o embed atrás de challenge continuaria bloqueando) e o teste no celular (prova o front para IP residencial, não destrava o port no servidor).

---

## Adendo 3 (2026-12-09) — Probe no celular do Davi: o 419 é IP, o frame é só Referer, e o frame é Turnstile

Probe no celular do Davi (Termux, 2026-12-09 13:45–13:46), guiada pela outra IA — o limite dela com ele acabou no meio, e a análise continuou aqui. O script dela (`probe.sh` v2) resolve o diretório de trabalho em cascata sem `/tmp` fixo (o Termux não tem `/tmp` — o `/` do Android é read-only), com modo `--check`, e grava os corpos dos frames em disco (`~/f1.html`, `~/f2.html`, `~/urls.txt`).

- **O 419 é IP — provado.** No topflix2, de IP móvel: `start1=200 start2=200` (episódio testado: `a-tale-of-the-secret-saint-1x11`). Mesmo fluxo, IPs diferentes, resultado diferente: datacenter barra, móvel passa. E o handle é REUTILIZÁVEL, não de uso único. As duas hipóteses que faltavam caíram juntas. Isso confirma a ressalva honesta do §8.6 — o 419 era específico do IP da VM — e resolve a pergunta que o §8.2 deixou em aberto ("o que o navegador faz que o curl não reproduziu"): nada de especial no navegador; era o IP.
- **O frame é só Referer — provado.** `ref=200` nos DOIS hosts (`warezcdn.sbs` E `superflixapi.boats`), `noref=403`. (Da VM os frames davam 403 mesmo com Referer: o WAF dos hosts de embed bloqueia IP datacenter; de IP liberado, só exige Referer.)
- O frame é página de player (19 KB), não vídeo. Greps no `~/f1.html` (frame `warezcdn.sbs`, salvo no celular): **turnstile=17, recaptcha=0, challenge=7**. A outra IA leu errado: o `api.js?render=explicit` é do Turnstile (`challenges.cloudflare.com/turnstile/v0/api.js`), não do reCAPTCHA do Google — e a ideia dela de "solver barato de reCAPTCHA" cai por dois motivos (não é reCAPTCHA, e solver é barrado pela regra dura de qualquer jeito).
- O corpo do frame é uma página de desafio Turnstile, não um player: sitekey do Turnstile + dados de desafio (`cData`), `action: 'embed_access'`, `theme: 'dark'`, formulário com o hash do embed (sincronizado da URL) + flag de mobile; o script do Turnstile é carregado dinamicamente; mensagens em PT-BR ("Aguardando verificação...", "Não foi possível validar. Tente novamente.").
- Zero mídia, zero endpoint: nenhum fetch/ajax/XHR, nenhum `.m3u8`/`.mp4`/hls/jwplayer/Playerjs/sources — só um SVG em base64 (ícone). O vídeo só aparece DEPOIS de passar o Turnstile.
- Cadeia completa agora: página do título (200) → start (419 de datacenter, 200 de móvel, handle reutilizável) → frame (403 de datacenter mesmo com Referer; 200 de móvel com Referer) → corpo do frame = Turnstile `embed_access`. Dois bloqueios independentes para o addon no BeamUp, e o segundo é barrado pela regra dura (passar Turnstile = furar verificação humana; solver também é barrado). **Veredito final: NÃO PORTÁVEL, sem teste restante que mude isso.** No navegador do celular a cadeia funciona (start 200 + frame 200 + Turnstile passado pelo usuário) — usar o site como ele é, não portar.
- Consequência: a probe no BeamUp do `start` perdeu o valor — mesmo que o BeamUp passe no start, o Turnstile dentro do frame continuaria bloqueando o servidor. Não pedir a probe.
- Opcional, não feito: os mesmos greps no `~/f2.html` confirmariam que o frame `superflixapi.boats` é igual — não muda o veredito.
