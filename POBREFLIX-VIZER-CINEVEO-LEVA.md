# Leva Pobreflix / Vizer / CineVeo — 2026-12-08

Data: 2026-12-08 · 6 sites, enviados pelo Davi. Títulos de controle: Cidade de Deus
(TMDB 598 / `tt0317248`) e Breaking Bad 1x1 (TMDB 1396 / `tt0903747`).

**Resultado em uma frase: 0 portáveis, 0 fechados, 6 precisam de prova.** Os 6 caem no
mesmo muro da VM — Cloudflare 403 duro ("you have been blocked") antes de qualquer
HTML — então nenhuma cadeia de vídeo pôde ser provada e nenhum veredito pôde ser
fechado. O que falta é o teste no IP bom (celular) e/ou a probe no BeamUp.

| Site | Veredito | Motivo em uma frase |
|---|---|---|
| **CineVeo** (`cineveo.cfd`) | **PRECISA PROVA** | API JSON direta conhecida da fork, mas Cloudflare 403 duro em tudo da VM desde ~23/11 (a fork tinha 200 e filme 5/5, tv 4/5 em 2026-11-23); falta probe no BeamUp e/ou teste no celular. |
| **Vizer** (`vizer.courses`) | **PRECISA PROVA** | Site vivo (cert. válido até 04/02/2027), mas Cloudflare 403 duro em todas as rotas da VM, qualquer UA, IPv4+IPv6; cadeia (player próprio → `sources.php` → MP4) não provada. |
| **PobreflixFree (.homes)** (`pobreflixfree.homes`) | **PRECISA PROVA** | Homepage e todos os paths 403 Cloudflare (4.564 B) da VM; nenhum HTML, nenhuma cadeia; falta teste no celular ou probe no BeamUp. |
| **PobreFlixTV (.li)** (`pobreflixtv.li`) | **PRECISA PROVA** | Idem (403, 4.559 B; sem `www` 301 → `www`); falta teste no celular ou probe no BeamUp. |
| **PobreflixTVFree (.best)** (`pobreflixtvfree.best`) | **PRECISA PROVA** | Idem (403, 4.565 B; sem `www` 301 → `www`); falta teste no celular ou probe no BeamUp. |
| **PobreflixTVFree (.cfd)** (`pobreflixtvfree.cfd`) | **PRECISA PROVA** | Idem (403, 4.564 B); falta teste no celular ou probe no BeamUp. |

## 1. CineVeo (`cineveo.cfd`) — PRECISA PROVA

### O que é o site

Catálogo PT-BR (filmes + séries) sobre Invision Community (IPS), com camada própria
de vídeo. Sem login, sem captcha/Turnstile observado, sem credencial embutida. Domínio
novo (registrado ~2026-11-03). Busca por título existe (`/buscar?q=` →
`/api?action=catalog&search=`), mas o port usaria consulta por TMDB id, que é exata.
Não é duplicata de nenhum provider do King Cine e não é rede barrada
(Superflix/WarezCDN, Xtream, Vizer). Detalhe completo em `CINEVEO-INVESTIGACAO.md`.

### Cadeia (conhecida pela fork, NÃO provada hoje — tudo bloqueado antes do 1º hop)

`GET /api?action=details&type=movie|series&id=<tmdb>` → JSON com `servers.dub[]` /
`servers.leg[]` (`id`, `name`, `quality`, `type` mp4/hls, `url`, `download`) → `url` =
`/api/vod-resolve?token=...` (302 p/ MP4 assinado em `pub-*.r2.dev`, validade 5 h,
fork provou 206) ou MP4 direto. Série: o detalhe lista `episodes[]`; cada episódio tem
página `/series/<slug>-t<S>-ep<E>.html` com `<script id="initialEpisodeData">` e
`download` → `/api?action=episodeDownload&...` → 302 p/ R2. O token do `vod-resolve`
é por requisição, não é credencial. Espelho do mesmo catálogo:
`www.pobreflixfree.homes` (também 403 da VM; está na 2ª leva desta análise — ver §3).

### Provas da VM (2026-12-08 ~16:21–16:25)

Todos os 14 testes devolveram a mesma página estática **"Attention Required! |
Cloudflare — Sorry, you have been blocked"** (~4.555 bytes, `text/html`, sem JS
challenge, sem Turnstile, sem `cf-chl`):

| Teste | Resultado |
|---|---|
| Raiz `https://cineveo.cfd/` (curl default e UA Chrome 137) | 403, 4.555 B |
| API filme CdD `action=details&type=movie&id=598`, perfil `api` da fork (UA + `Accept-Language: pt-BR` + `Accept: application/json` + `X-Requested-With: XMLHttpRequest`) | 403, 4.556 B |
| API série BB `type=series&id=1396`, mesmo perfil | 403, 4.555 B |
| API filme + `Referer`, forçando IPv4, via POST | 403, 4.556 B |
| API filme com headers completos de navegador (HTTP/2, Sec-Fetch-*, Sec-Ch-Ua-*, Origin, Referer, `Accept-Encoding: br`) | 403, 1.581 B (brotli → mesmos 4.556 B da página de bloqueio) |
| Busca `/api?action=catalog&type=movie&search=cidade de deus` | 403, 4.556 B |
| Espelho `pobreflixfree.homes`: raiz, API filme, `episodeDetails` BB 1x1, sem www | 403, 4.564 B |
| `www.cineveo.cfd/` | 000 (não conecta) |
| `browser.open` em `https://cineveo.cfd/` (segundo egress independente) | 403 |

Conclusão do bloqueio: **não é sensível a headers** (nada muda entre curl default e
navegador completo) e **não há challenge p/ resolver** — é bloqueio WAF duro (estilo
1020), hipótese mais provável regra por ASN de datacenter / Bot Fight Mode ativado
depois de 23/11. O egress da VM (IPv6 `2606:54c1:1:6f::18e:132`, que rotaciona) e o do
serviço de fetch são ambos bloqueados. Nenhum título de controle (CdD 598 / BB 1396)
pôde ser testado além do bloqueio — não há dado sobre `servers.dub`/`leg` de hoje.

### O teste exato que falta

1. **Probe no BeamUp (decisiva p/ o addon)** — rota temporária `/_probe-cineveo`,
   mesmo padrão das probes Doramogo/Mega Filmes/Rivo:
   `GET https://cineveo.cfd/api?action=details&type=movie&id=598` e
   `...&type=series&id=1396`, retornando só status + bytes + presença de
   `servers.dub`/`leg`. Se 200 + JSON → **PORTÁVEL p/ o addon**. Se 403 →
   **NÃO PORTÁVEL p/ o addon** (gate de IP de datacenter; servidor não passa, e não
   há o que furar sem navegador/headless — barrado).
2. **Teste no celular (decisivo p/ o plugin repo)** — Termux:
   `curl -s -o /dev/null -w "%{http_code} %{size_download}" -A "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36" -H "X-Requested-With: XMLHttpRequest" "https://cineveo.cfd/api?action=details&type=movie&id=598"`.
   Se 200 + JSON → **PORTÁVEL p/ o plugin repo** (o plugin roda no aparelho, IP
   residencial/móvel; portar o provider da fork). Atenção: o teste no celular **não**
   destrava o addon — mesmo que o site abra no celular, o BeamUp continuaria
   bloqueado.

### Caminho do port (se a prova passar)

- **Addon:** `providers/cineveo.js` — API → `servers.dub`/`leg` → MP4 direto ou HLS
  pelo proxy; `vod-resolve` devolvido como está, sem resolver o 302 (a URL assinada
  dura 5 h e é resolvida a cada pedido).
- **Plugin repo:** portar o provider da fork (`src/cineveo/`, já pronto), não o addon.

## 2. Vizer (`vizer.courses`) — PRECISA PROVA

**Não dá para fechar como portável nem como não portável a partir da VM: o site está
vivo, mas a Cloudflare devolve 403 duro ("you have been blocked") em todas as rotas,
com qualquer User-Agent, em IPv4 e IPv6 — antes de qualquer passo da cadeia. Não há
challenge para resolver nem página para ler; o que falta é um fetch de um IP
não-datacenter (celular) e/ou do BeamUp.**

### O que foi medido (VM, 2026-12-08 ~16:21–16:23 -03)

| Requisição | Resultado |
|---|---|
| `GET https://vizer.courses/` (UA Android Chrome) | **403**, 4.557 bytes, ~1,5 s — página Cloudflare "Attention Required! / you have been blocked" |
| `GET /` (UA desktop Chrome + headers completos de navegador, HTTP/2) | **000** (timeout 25 s, 1x — flake; demais rotas no mesmo stack responderam 403 rápido) |
| `GET /` (UA desktop, IPv4 forçado `-4`) | **403**, 4.558 bytes, ~0,9 s |
| `GET /` (UA padrão do curl, sem UA de navegador) | **403**, 4.557 bytes |
| `GET /` (repetido 2x, UA Android) | **403**, 4.558 bytes, ~0,9 s (estável, não é flake) |
| `GET /player/index.php?id=598&audio=dub` (CdD, rota do plugin) | **403**, 4.926 bytes |
| `GET /player/index.php?id=1396&audio=leg` (BB) | **403**, 4.924 bytes |
| `GET /filmes/online/cidade-de-deus-dublado-403` | **403**, 4.925 bytes |
| `GET /pesquisar/Cidade%20de%20Deus` | **403**, 4.925 bytes |
| `GET /player/sources.php?token=x` | **403**, 4.558 bytes |
| Controle `GET https://vizer.love/` (mesmo UA) | **200**, 38.308 bytes — o bloqueio é específico do `vizer.courses`, não do egresso da VM |

- **Tipo de bloqueio:** página de bloqueio WAF ("you have been blocked"), **sem**
  Turnstile, sem managed challenge, sem marcadores `cf-chl` no corpo — não é um
  challenge a ser resolvido, é uma regra que barra o IP/ASN antes de servir qualquer
  conteúdo. Não há login, captcha ou catálogo visível porque nada é servido.
- **Site vivo:** TLS válido (CN=`vizer.courses` apenas, Google Trust Services,
  06/11/2026–04/02/2027 — certificado renovado recentemente, site ativamente mantido,
  não morto/estacionado). DNS resolve; servidor responde rápido (~0,7–1,5 s).
  Certificado single-domain — nenhum SAN compartilhado que ligue a outros domínios.
- **Busca web por "vizer.courses":** nenhum resultado sobre o site em si (só o app
  antigo "Vizer TV" de lojas de APK, que é outra coisa). Não foi possível confirmar
  por fora o que ele serve.

### Cadeia até o vídeo — NÃO PROVADA (bloqueada no passo 0)

```
vizer.courses/  →  403 em tudo  →  (cadeia desconhecida)
```

- **O que o site é / frontend / catálogo / PT-BR / busca:** impossível determinar —
  nenhuma página abre. Não dá para afirmar que é front Vizer (kit `__siteplay` dos
  outros), nem outra coisa.
- **Player/embed (mecanismo conhecido do plugin do GuiRepo, NÃO re-verificado ao
  vivo porque o 403 barra antes):** segundo a `GUIREPO-PROVIDERS-ANALISE.md` §5.1,
  o plugin usa player próprio — `GET /player/index.php?id={tmdbId}&audio={dub|leg}`
  → `sourcesToken` + cookies → `GET /player/sources.php?token=…` → MP4 direto. Não
  usa FSHD nem Abyss. Esse fluxo continua sendo a hipótese de port, mas **nenhum
  passo dele foi executado hoje** — as duas URLs do player deram 403.
- **Backend / credencial:** indeterminado. Nada indica login, credencial embutida,
  Xtream, warezcdn ou superflixapi — mas também nada descarta: o WAF esconde tudo.
- **Duplicata:** **não é** o `vizer.love`/FSHD (outro host, outro player; FSHD já está
  no King Cine) e **não é** o `vizer.makeup` da leva Telegram (outro domínio; aquele
  serve o kit white-label com backends warezcdn + superflixapi, ambos fechados). Se o
  `.courses` for o mesmo kit do `.makeup`, só o fetch do celular dirá — hoje não há
  evidência nem para um lado nem para o outro.

### Por que PRECISA PROVA e não NÃO PORTÁVEL

O 403 é duro e consistente da VM, mas é um bloqueio de WAF por IP/ASN (datacenter),
não um fechamento "por desenho" (login, Turnstile, token por usuário). O plugin existe
no GuiRepo e presume-se que funcione para usuários em IP residencial/móvel — e o
precedente do projeto é tratar 403 de VM como inconclusivo até provar do celular ou do
IP de deploy. Diferença prática entre os dois testes:

- **Celular passa, BeamUp 403 → portável só para o PLUGIN repo** (o plugin roda no
  aparelho do usuário, IP residencial; o addon, servido do BeamUp, nunca passaria no
  WAF).
- **Os dois 403 → NÃO PORTÁVEL** (gate por IP/datacenter; fechar em §3).
- **Os dois passam → portável para ADDON e plugin** (fluxo do plugin: player próprio
  → MP4 direto).

### Teste exato que falta (não pedir ainda — só registrar)

**Teste 1 — celular (Termux, decisivo para o plugin):**

```sh
curl -sS -o /dev/null -w 'home HTTP %{http_code} %{size_download}\n' -A 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36' 'https://vizer.courses/'
curl -sS -o /dev/null -w 'player CdD dub HTTP %{http_code} %{size_download}\n' -A 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36' 'https://vizer.courses/player/index.php?id=598&audio=dub'
```

Se a home der 200: abrir a página do CdD no navegador do celular, copiar a URL do
player e testar o `sources.php` com o token real — e reportar se o MP4 devolve 206.

**Teste 2 — probe no BeamUp (decisiva para o addon):** rota temporária
`/_probe-vizer` (mesmo padrão das probes anteriores, remover depois) fazendo `GET` da
home + do `/player/index.php?id=598&audio=dub` e devolvendo só status + bytes.
Expectativa realista: 403 também (BeamUp é datacenter como a VM) — o teste 1 é o que
realmente decide.

### Caminho do port (condicional — só se a prova passar)

- **Se o celular passar:** portar o fluxo do plugin do GuiRepo (player próprio →
  `sources.php` → MP4 direto), resolver fresco por request (o `sourcesToken`
  expira). **Plugin repo primeiro** (roda no IP do usuário); addon só se o BeamUp
  também passar.
- **Se só o BeamUp passar e o celular não:** improvável (invertido do padrão) —
  reavaliar na hora.
- **Nada a portar hoje:** sem a prova não existe URL de vídeo, qualidade, áudio nem
  backend para especificar.

## 3. Pobreflix — 4 domínios novos — todos PRECISA PROVA

**Nenhum dos 4 abriu da VM — todos devolvem o mesmo bloqueio duro do Cloudflare
antes de qualquer HTML, então não há cadeia de vídeo para provar e o veredito dos 4
é PRECISA PROVA.** Não é possível afirmar que são o mesmo kit/backend dos vereditos
antigos, mas há evidência forte de que os 4 pertencem ao mesmo operador.

| Domínio | Veredito | Motivo em uma frase |
|---|---|---|
| `pobreflixfree.homes` | **PRECISA PROVA** | Homepage e todos os paths dão 403 Cloudflare ("Sorry, you have been blocked", 4.564 B) da VM — nenhum HTML, nenhuma cadeia; falta teste no celular ou probe no BeamUp. |
| `pobreflixtv.li` | **PRECISA PROVA** | Idem (403, 4.559 B); sem `www` dá 301 → `www` e depois o mesmo 403. |
| `pobreflixtvfree.best` | **PRECISA PROVA** | Idem (403, 4.565 B); sem `www` dá 301 → `www` e depois o mesmo 403. |
| `pobreflixtvfree.cfd` | **PRECISA PROVA** | Idem (403, 4.564 B); sem `www` dá 403 direto. |

### Cadeia resumida de cada um (tudo da VM)

Site → player → vídeo: **cadeia inexistente nos 4** — morre no passo 1.

- Homepage (`https://www.<domínio>/`, UA desktop Chrome 131): **403, ~4,56 KB** nos 4;
  corpo idêntico ao template de erro do Cloudflare (`Attention Required! |
  Cloudflare`, "Sorry, you have been blocked", "You are unable to access
  <domínio>") — é bloqueio WAF duro, **não** challenge JS nem Turnstile (não há
  `cf-chl`/Turnstile no corpo).
- Variações testadas, todas 403 com o mesmo corpo: UA móvel Android/Chrome 120;
  IPv4 explícito + `Accept-Language: pt-BR` + `Referer: google.com`; paths
  `/buscar?q=Cidade de Deus`, `/filme/cidade-de-deus`, `/pesquisar/?p=Cidade+de+Deus`
  (4.558–4.565 B); `http://` (403 direto, sem upgrade); `browser.open` no `.homes`
  (403 upstream). Nenhum título de controle chegou a ser buscado — não há busca,
  catálogo, player ou embed visíveis.
- Login/captcha: **não observável** — o bloqueio acontece antes de qualquer
  conteúdo. Nenhuma credencial embutida vista (nada visto). PT-BR dublado/legendado:
  **desconhecido**.

### São o mesmo serviço/rede? — Evidências

**Mesmo operador nos 4 (forte), mesmo kit/backend (não provado):**

A favor (mesmo operador):

- **Mesmo par de nameservers Cloudflare nos 4: `nikon.ns.cloudflare.com` +
  `love.ns.cloudflare.com`** — mesma conta/zona Cloudflare. (O domínio vivo
  conhecido `pobreflix.singles` usa outro par, `lia` + `louis`.)
- **Certificados Let's Encrypt emitidos na mesma leva:** `.li` em 09/11/2026,
  `.homes`/`.best`/`.cfd` em 11/11/2026 (válidos até fev/2027); cada um com SAN só
  do próprio domínio (sem SAN compartilhado — não prova origem comum, mas o lote é
  o mesmo).
- **Comportamento idêntico byte a byte:** mesmo template de bloqueio, mesmo tamanho
  (~4,56 KB), mesmo 403 em todos os paths, UAs e versões de IP.
- **Nomes espelham as duas famílias conhecidas:** `pobreflixtv.li` ~ família
  PobreflixTV; `pobreflixfree.homes` / `pobreflixtvfree.best` /
  `pobreflixtvfree.cfd` ~ família PobreflixTVFree.

Contra / limites:

- **Zero bytes de HTML do site** — impossível comparar frontend (IPS/videobox?
  p-stream? DooPlay?), bundle, hosts ou backend com os vereditos antigos. O DNS
  resolve para IPs sequenciais `198.18.255.127–.132`, mas isso é artefato do
  resolvedor da VM (faixa de benchmark), não evidência de origem comum —
  desconsiderado.
- **O bloqueio é por zona, não um banimento geral do operador ao datacenter:** o
  domínio-irmão vivo `pobreflix.singles` (para onde `pobreflixtv.golf` hoje
  redireciona 301) **abre da VM: 200, 75.461 B**, título "Pobreflix HD - Filmes
  Online - Series Online - Animes Online", e a busca XHR do provider atual funciona
  (`buscarContent` p/ Cidade de Deus: 200, 2.770 B, HTML IPS/videobox). Ou seja, a
  família PobreflixTV está viva e alcançável da VM — só a zona dos 4 domínios novos
  bloqueia este egresso.

Comparação com os 3 vereditos antigos:

- **PobreFlixTV** (Plenoflu/VaiQueCol + WebView): os 4 novos **não podem ser
  confirmados nem descartados** como essa família — mas, pelos nomes, `.li` e os
  três `*free*` são candidatos a serem apenas **novos espelhos das duas famílias
  que o repo já tem** (`pobreflix` → hoje `.singles`; `pobreflixtvfree` → era
  `.click`, que hoje dá *empty reply* da VM, 000/0 B — morto ou rotacionado). Se
  confirmado, **não é fonte nova: é duplicata** — o port seria só trocar o
  `MAIN_URL` nos providers existentes, não um provider novo.
- **`pobreflixhd.sbs`** (leva Telegram, white-label Superflix/WarezCDN): sem relação
  demonstrável — nenhum vestígio de `warezcdn`/`superflixapi` visível (nada visível)
  e a zona Cloudflare é outra.
- **`pobreflix.loan`** (p-stream v5.4.0 + Xtream RedeMuvi, NÃO PORTÁVEL): sem relação
  demonstrável — nenhum vestígio de p-stream/RedeMuvi visível, e o padrão de
  bloqueio é diferente (o `.loan` abria 200 da VM; estes 4 nem abrem).

Contexto útil: o host de embed da família, `plenoflu.com`, **abre da VM (200,
15.999 B)**; `vaiquecol.com` dá 403 (25 B). Ou seja, mesmo que os 4 sejam da família
Plenoflu/VaiQueCol, o gargalo é só a frente do site.

**Ressalva de cruzamento (não resolver sem prova):** a re-análise do CineVeo (§1)
lista o `www.pobreflixfree.homes` como espelho do mesmo catálogo do `cineveo.cfd`
(IPS). Isso conflita com o agrupamento do `.homes` na família PobreflixTVFree por
nome/NS — as duas são hipóteses a partir de domínios bloqueados. O teste no celular
(baixar a homepage e rodar o grep de marcadores de kit) resolve.

### Caminho do port (condicional)

Nenhum portável hoje. **Se** o teste no celular abrir os sites, o caminho provável
é:

- `.li` → conferir se é o mesmo IPS/videobox do `pobreflix` (busca XHR
  `buscarContent` + `playerData` + Streamtape, como no provider atual): se sim, só
  atualizar `MAIN_URL` de `pobreflix.singles` — duplicata, sem provider novo.
- `.homes`/`.best`/`.cfd` → conferir se é o mesmo kit do `pobreflixtvfree`
  (`/buscar` + `data-url` plenoflu/vidsrc): se sim, só atualizar `MAIN_URL` —
  duplicata.
- Se algum deles for um kit diferente com cadeia própria até `.m3u8`/`.mp4` 200/206,
  aí sim valeria provider novo (addon e/ou plugin repo, conforme o que a cadeia
  mostrar).

### Teste exato que falta (para cada um dos 4 — o mesmo teste resolve os 4)

**Teste no celular (Termux, IP móvel) — um comando por domínio:**

```sh
curl -sS -o /dev/null -w "%{http_code} %{size_download}B\n" -A "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36" "https://www.<domínio>/"
```

- Se der **200**: baixar a homepage e rodar
  `grep -oiE 'videobox|plenoflu|vaiquecol|vidsrc|superflix|warezcdn|myembed|p-stream|redemuvi'`
  no HTML, e depois a busca de Cidade de Deus no padrão do kit identificado. Isso
  decide duplicata vs. fonte nova.
- Se der **403 também no celular**: os 4 fecham como NÃO PORTÁVEL (bloqueio por
  desenho, não gate de IP) — sem probe no BeamUp necessária, pois o celular já é o
  IP "bom".
- Alternativa: probe no BeamUp (rota temporária, depois removida, como nas probes
  anteriores) fazendo o mesmo GET da homepage + busca — decide se o bloqueio é só
  do datacenter da VM.

## 4. Resumo e próximos passos

| Site | Veredito | O que decide |
|---|---|---|
| CineVeo (`cineveo.cfd`) | PRECISA PROVA | Probe no BeamUp (addon) + teste no celular (plugin). Ver §1. |
| Vizer (`vizer.courses`) | PRECISA PROVA | Teste no celular (plugin, decisivo) + probe no BeamUp (addon, expectativa 403). Ver §2. |
| PobreflixFree (.homes) | PRECISA PROVA | Teste no celular (um comando por domínio); se 403 também no celular, fecha como NÃO PORTÁVEL. Ver §3. |
| PobreFlixTV (.li) | PRECISA PROVA | Idem. Ver §3. |
| PobreflixTVFree (.best) | PRECISA PROVA | Idem. Ver §3. |
| PobreflixTVFree (.cfd) | PRECISA PROVA | Idem. Ver §3. |

Lembrar: o teste no celular **não** destrava o addon — a probe no BeamUp é que decide
o addon. E um 403 também no celular fecha o site como NÃO PORTÁVEL sem precisar de
probe.

## 5. Linhas propostas para o `LISTA-PORTAR.md` (§2 — precisa prova)

```md
| **CineVeo** (`cineveo.cfd`, re-análise direta 2026-12-08) | API JSON direta (`/api?action=details&type=movie\|series&id=<tmdb>` → `servers.dub`/`leg`, mp4/hls via `vod-resolve` 302 p/ R2; espelho `pobreflixfree.homes` = mesmo catálogo), fonte nova | **Cloudflare 403 duro em TUDO da VM desde ~23/11** (raiz, API filme/série, espelho, POST, busca — mesmo com UA + Referer + X-Requested-With + Sec-Fetch + HTTP/2; `browser.open` também 403; página "Attention Required", sem challenge/Turnstile; fork tinha 200 e filme 5/5, tv 4/5 em 2026-11-23) | **Probe no BeamUp** (`/_probe-cineveo`, API CdD 598 + BB 1396): se 200 → port limpo p/ o addon (`providers/cineveo.js`); se 403 → NÃO PORTÁVEL p/ o addon. **Teste no celular** (curl no Termux, mesma API): se 200 → PORTÁVEL p/ o plugin repo (roda no aparelho). Ver `CINEVEO-INVESTIGACAO.md`. |
| **Vizer (`vizer.courses`, plugin do GuiRepo)** | Re-verificado 2026-12-08: 403 Cloudflare duro ("you have been blocked") em todas as rotas da VM, qualquer UA, IPv4+IPv6 — site vivo (cert. válido até 04/02/2027), mas nada é servido; cadeia (player próprio → `sources.php` → MP4) não provada. Falta: fetch no celular (Termux, home + `/player/index.php?id=598&audio=dub`) e probe no BeamUp. Se celular passar e BeamUp 403 → só plugin repo; se os dois 403 → §3 (gate por IP). Não é o `vizer.love`/FSHD nem o `vizer.makeup`. |
| **PobreflixFree (.homes)** (`pobreflixfree.homes`, 2026-12-08) | **PRECISA PROVA**: homepage e todos os paths dão 403 Cloudflare ("Sorry, you have been blocked", 4.564 B) da VM, desktop e móvel — nenhum HTML, nenhuma cadeia; falta teste no celular ou probe no BeamUp. Mesmo par de NS Cloudflare (`nikon` + `love`) dos outros 3 domínios da leva — mesmo operador. Candidato a espelho da família PobreflixTVFree (duplicata do `pobreflixtvfree`, se confirmado). |
| **PobreFlixTV (.li)** (`pobreflixtv.li`, 2026-12-08) | **PRECISA PROVA**: idem (403, 4.559 B; sem `www` 301 → `www`); falta teste no celular ou probe no BeamUp. Mesmo par de NS Cloudflare dos outros 3 — mesmo operador. Candidato a espelho da família PobreflixTV (duplicata do `pobreflix`, hoje em `pobreflix.singles`, se confirmado). |
| **PobreflixTVFree (.best)** (`pobreflixtvfree.best`, 2026-12-08) | **PRECISA PROVA**: idem (403, 4.565 B; sem `www` 301 → `www`); falta teste no celular ou probe no BeamUp. Mesmo par de NS Cloudflare dos outros 3 — mesmo operador. Candidato a espelho da família PobreflixTVFree (duplicata do `pobreflixtvfree`, se confirmado). |
| **PobreflixTVFree (.cfd)** (`pobreflixtvfree.cfd`, 2026-12-08) | **PRECISA PROVA**: idem (403, 4.564 B); falta teste no celular ou probe no BeamUp. Mesmo par de NS Cloudflare dos outros 3 — mesmo operador. Candidato a espelho da família PobreflixTVFree (duplicata do `pobreflixtvfree`, se confirmado). |
```

Nada foi alterado no código, no `LISTA-PORTAR.md`, no README, nem criada rota de
probe — só análise e os arquivos de investigação (`CINEVEO-INVESTIGACAO.md` +
este relatório). Provas efêmeras da leva Pobreflix em `/tmp/pobreflix4/`.
