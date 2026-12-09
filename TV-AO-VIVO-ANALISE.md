# TV ao vivo para o King Cine — análise das fontes

Data: 2026-12-09 · Testes da VM (curl, sem navegador, sem login), salvo indicação contrária.
Escopo: o King Cine hoje é stream-only (`resources: ["stream"]`, types movie/series,
`idPrefixes: ["tt"]`), v0.9.9, 21 providers. Adicionar TV ao vivo é mudança de
arquitetura (catálogo tipo `tv` + ids de canal + resolução de stream p/ canal) —
esta leva só analisa as fontes; nada foi implementado, nenhuma probe criada.

**Resultado em uma frase: nenhum provider de TV fechada está portável hoje sem
prova; o único candidato real é o Rei dos Embeds (trava no player de terceiro,
403 só da VM), e há um subconjunto de ~30 `.m3u8` públicos (abertos/FAST) à parte.
O ao vivo do RedeCanaisBuilders é 100% RedeFlix — fechado.**

## Tabela de vereditos

| Fonte | Veredito | Motivo (uma linha) |
|---|---|---|
| **GuiRepo TV** (addon `com.guirepo.tv.br`) | **PRECISA DE PROVA** | Código idêntico a 2026-12-06; só BRFlix TV (trava de credencial) e Rei dos Embeds (segmentos 403) devolvem streams; resto 0/6 |
| **Rei dos Embeds** (`v1.rdembed.online`) | **PRECISA DE PROVA** | API pública limpa, 327 canais, sem login/captcha; cadeia morre no player `penterosa.lat` (Cloudflare 403, 25 B) e nenhum `.m3u8` foi provado |
| `reidosembeds.lat` | **DUPLICATA** | Mesmo serviço do `v1.rdembed.online` (homepage byte a byte idêntica) |
| **BRFlix TV** (`brflix.online`) | **NÃO PORTÁVEL** | Mesmo BRFlix do VOD já portado; a cadeia direta provada depende de credencial Xtream compartilhada de terceiro (caso meuvod) |
| **TV a Cabo** (`tvacabo.top`) | **NÃO PORTÁVEL** (fechada/esportes) | Diretório sem fontes próprias: fechados vão p/ RedeCanais (timeout) e ebtv2.lat (gate de JS + 403); só ~30 `.m3u8` públicos à parte |
| **RedeCanaisBuilders ao vivo** (133 canais) | **NÃO PORTÁVEL** (addon E plugin) | Único caminho é a RedeFlix (`redeflixapi.my`, paga + Turnstile `playback_gate` no VOD), já fechada; player3 NÃO serve ao vivo |
| **Subconjunto aberto/FAST** (via tvacabo) | **PRECISA DE PROVA** (lista separada) | ~30 `.m3u8` públicos provados da VM (SBT, CNN Brasil, TV Cultura, GE TV, Runtime, Sony One…); não é "o tvacabo", são streams oficiais/FAST |

**EPG: não existe em nenhuma fonte de TV fechada** (GuiRepo: nada; Rei dos Embeds:
XMLTV com 327 canais e 0 programas; BRFlix TV: 0/327 com guia; RedeCanaisBuilders:
nada). A única EPG que funciona é a do tvacabo (`/epg-proxy.php`, 520 canais, XML
público no GitHub) — mas ela só faz sentido se os canais forem portáveis.

---

## 1. GuiRepo TV — PRECISA DE PROVA (com 1 duplicata e 1 não-portável dentro)

Manifest ao vivo 2026-12-09: `com.guirepo.tv.br`, v1.2.9, "GuiRepo TV & Esportes BR",
`types: ["channel"]`, `idPrefixes: ["grtv:"]`, `resources: ["catalog", "meta",
"stream"]`, 6 catálogos (`grtv-agenda`, `grtv-canais`, `grtv-esportes`,
`grtv-abertos`, `grtv-filmes`, `grtv-infantil`). **Código do addon de TV
byte-idêntico ao de 2026-12-06** (repo `guilhermehanti/guirepo`, head `58956d5`,
2026-12-07; últimos commits só docs; `redecanaisTV.mjs` 11.966 B, `brflixtv.mjs`
12.835 B, `reidosembeds.mjs` 8.920 B, `embedtv.mjs` 7.451 B, `tvacabo.mjs` 9.412 B).
Catálogo = snapshot pré-construído de **435 canais** (Esportes 138, Variedades 105,
Filmes e Séries 64, TV Aberta 59, Infantil 30, Notícias 19, Documentários 10,
Músicas 9, Religiosos 1), atualizado por cron Cloudflare (5/10 min). **O catálogo
`grtv-canais` ignora `skip` e `genre`** (sempre as mesmas 100 metas, todas
Esportes); só os catálogos por gênero funcionam (abertos 60, infantil 30, filmes
64, esportes 100 de 138).

Streams ao vivo nos 6 canais de controle (via Worker, `GET
/stream/channel/grtv:ch:<canal>.json`, ~9,5–10,7 s cada):

| Canal | Streams | BRFlix TV | Rei dos Embeds | EmbedTV | TV a Cabo | RedeCanais TV |
|---|---|---|---|---|---|---|
| Globo SP | 9 | 4 | 5 | 0 | 0 | 0 |
| Premiere 1 | 12 | 4 | 8 | 0 | 0 | 0 |
| SporTV | 8 | 4 | 4 | 0 | 0 | 0 |
| ESPN | 10 | 4 | 6 | 0 | 0 | 0 |
| Cartoon Network | 5 | 4 | 1 | 0 | 0 | 0 |
| GloboNews | 5 | 4 | 1 | 0 | 0 | 0 |

Mesmo padrão de 2026-12-06 (só 2 dos 5 providers devolvem). Evento ao vivo da
agenda (Liverpool x Porto, AO VIVO 17:00) → `{"streams":[]}` — as únicas fontes
do evento são TV a Cabo + EmbedTV, as duas mortas.

### 1.1 BRFlix TV — DUPLICATA + trava de credencial

- Cadeia: `GET brflix.online/api/resolve/<slug>` → JSON `directStreams[]` →
  URLs embrulhadas em `brflix.online/api/stream-proxy?url=<URL Xtream>`.
- Mídia validada: 1º stream-proxy do Premiere 1 → **200, `video/mp2t`,
  12.839.339 B em 25 s** (stream ao vivo contínuo); primeiros bytes `47 40 11 13 …
  FFmpeg Service01` — **MPEG-TS válido (sync 0x47)**. **Range é ignorado**
  (`-r 0-65535` devolveu 12.692.050 B, 200). O addon marca como `type: "hls"`,
  `filename: "live.m3u8"` — TS cru com nome `.m3u8`, funciona por sniffing no
  player; frágil.
- **Trava:** as 4 `directStreams` são URLs Xtream no padrão
  `https://<host>/live/<usuário>/<senha>/<id>.m3u8` (hosts `apontaaimeupatrao.lat` /
  `cinepoa.top`), devolvidas dinamicamente pela API do BRFlix a cada resolve.
  Portar exigiria expor a credencial Xtream de terceiros nas URLs do addon ou
  proxiar a mídia inteira no BeamUp. É o padrão que a análise de 2026-12-06 já
  tinha marcado como "NÃO deve ser copiado". Sem decisão do Davi sobre isso, o
  provider não entra. (Detalhe em §3 — mesma fonte, mesma trava.)
- Duplicata: a fonte é a mesma do provider VOD `brflix.js` do King Cine (mesma
  API `brflix.online`); novos seriam só os endpoints ao vivo
  (`/api/live/channels`, `/api/resolve/<slug>` de canal).

### 1.2 Rei dos Embeds — PRECISA DE PROVA (achado novo)

- Cadeia: scrape de `reidosembeds.lat/` → página do canal → `#play-inner-frame`
  → `var sources = [...]` (até 3 saltos de iframe).
- Playlist: `GET /live.m3u8?id=grtv%3Ach%3Apremiere-1&p=reidosembeds&label=…` →
  **200, 989 B, `#EXTM3U` válido**, `#EXT-X-TARGETDURATION:7`, segmentos
  reescritos p/ `/seg.ts?u=…&r=…`.
- **Segmentos — FALHAM (novo vs. 2026-12-06, quando só a playlist tinha sido
  testada):** 1º e 2º segmentos via `/seg.ts` → **502, 12 B, "Upstream 403"**;
  fetch direto do segmento `.woff` no host de mídia (host punycode `.buzz`, com o
  Referer exato da playlist) da VM → **403, 4.567 B**. O host de mídia bloqueia o
  Worker E a VM. Hipóteses (não distinguíveis da VM): gate de IP datacenter ou
  token amarrado ao IP que resolveu. **Só o celular do Davi ou o BeamUp provam.**

### 1.3 EmbedTV, TV a Cabo, RedeCanais TV — 0 streams

- **EmbedTV:** player `w1.ebtv.lat/<slug>` → **HTTP 000, reply vazio (curl 52),
  12,5 s, 2 tentativas**; DNS resolve p/ `198.18.59.186` (faixa CGNAT). A home
  `embedtv.my/` responde **200, 689.414 B** — o site está no ar, o host do player
  não atende a VM. Redirect `ww0.embedtv.cc/globosp` → 301 p/ `w1.ebtv2.lat/globosp`
  → **403, 25 B**.
- **TV a Cabo:** `GET https://tvacabo.top/json.php` → **403, 1.200 B, com e sem
  Referer** (WAF p/ IP datacenter). Ver §4 — o site em si responde com Referer.
- **RedeCanais TV:** `https://www10.redecanaistv.in/` → **403, 3.247 B**
  (Cloudflare "Just a moment…"); `https://redecanais.ga/canais-de-tv/` → **403,
  5.671 B**. O probe no BeamUp de 2026-12-06 já provou que o IP do servidor também
  não passa no challenge.

### 1.4 EPG

**Não existe.** Grep por `epg|xmltv|programa|guia` em todo `src/` não retorna nada.
A agenda (`grtv-agenda`) traz só jogos: título, competição, hora, status.

---

## 2. Rei dos Embeds — PRECISA DE PROVA (`v1.rdembed.online`); DUPLICATA (`reidosembeds.lat`)

**Os dois sites dados pelo Davi são O MESMO site.** `v1.rdembed.online` é o
domínio de embed do "Rei dos Embeds" (`reidosembeds.lat`); a raiz dá 302 p/
`reidosembeds.com/` e a homepage final é `reidosembeds.lat/` (**200, 214.495 B**,
byte a byte idêntica via `-L`). O site não hospeda vídeo (aviso legal no rodapé);
cada canal é uma página de embed que iframeia um player de terceiro. Domínios
alternativos (`w1.rdembed.online`, `v2.rdembed.lat`, `v1.rdembed.lat`,
`rdembed.online`) servem o mesmo embed (~12,7 KB).

### 2.1 Canais

`GET /api/channels` → **200, 150.409 B JSON — 327 canais, todos `is_active:
true`**, 19 categorias: Esportes 114, Variedades 61, Abertos 45, Séries 24,
Infantil 14, Filmes 13, **Adulto 11**, Notícias 10, etc. Controles todos
presentes: Globo por estado (`globosp`, `globorj`… — não existe ID `globo`
genérico; `/api/channels/globo` dá **404, 56 B**), Premiere 1–8, SporTV 1–4,
ESPN 1–6, Cartoon Network, Globo News, SBT, Record, Band. **Os 11 canais adultos
(`dreamsex`, `jennylive`, `miamitv`, `penthouse`, `playboytv`, `sexprive`,
`sextreme`, `sexyhot`, `venus`…) precisariam ser excluídos num port.** API pública
documentada em `/doc` (200, 42.975 B, 11 rotas, sem autenticação): canais,
categorias, eventos, pesquisa, guia.

### 2.2 Cadeia até o player (provada da VM até o 3º salto; `.m3u8` NÃO alcançado)

Idêntica em Premiere 1, SporTV, Globo SP e Cartoon Network:

1. `GET /api/channels/premiere` → **200, 477 B** — `embed_url:
   https://v1.rdembed.online/premiere`, `now_playing_has_guide: false`.
2. `GET https://v1.rdembed.online/premiere` → **200, 12.754 B** — um iframe
   para `/__play/premiere?pt=<token>&pc=<token>&ib=<token>` (tokens por sessão;
   valores não reproduzidos).
3. `GET /__play/premiere?...` → **200, 2.123 B** — wrapper mínimo com um iframe
   para `https://penterosa.lat/?<token>=1`.
4. `GET https://penterosa.lat/?<token>=1` → **403, 25 B, "Your request was
   blocked."** (`Server: cloudflare`) — repetido com headers completos de
   navegador (Sec-Fetch etc.), mesmo 403. Nenhum `.m3u8` em nenhum HTML
   intermediário; nenhuma validação Range/HEAD de mídia foi possível.

Tokens por sessão no caminho (3 parâmetros no `__play` + token opaco no player
final): um addon não pode embutir essas URLs; o caminho portável seria
regenerá-las por play (3 fetches, HTML puro, sem JS). O bloqueio é do Cloudflare
no `penterosa.lat` — compatível com bloqueio por fingerprint TLS/IP de datacenter,
mas **não provado que seja só isso**.

### 2.3 EPG

Estrutura presente, conteúdo vazio: `GET /api/guia` → **200, 27.690 B XMLTV com
327 `<channel>` e 0 `<programme>`**; `now_playing_has_guide: false` em 0/327
canais. Eventos (`/api/eventos` → **200, 36 B**, vazio; `/agenda` → **200,
17.307 B**, "Nenhum evento encontrado") — provavelmente sem jogo ao vivo no
horário do teste (~10:20 BRT).

---

## 3. BRFlix TV (`brflix.online`) — NÃO PORTÁVEL

**É o mesmo BRFlix do provider VOD — lado TV/IPTV da mesma marca, não um site
novo.** Provas: a home do VOD (`brflix.lat`) linka `brflix.online` ("TV Ao Vivo");
a home `brflix.online/` (200, 49.696 B, SPA, bundle 771.145 B) usa o mesmo
vocabulário do VOD (`/api/zeus/channels`, resolver com `enc` + `payload`).
Título: "BRFLIX TV Oficial — Assistir Futebol e Canais Ao Vivo em HD Grátis".

### 3.1 Canais

Duas listas abertas (sem login): `/api/live/channels` → **200, 146.616 B, 327
canais** (todos com `embed_url` em `v1.rdembed.online/<slug>`, 0/327 com guia);
`/api/zeus/channels` → **200, 1.620.668 B, 7.537 canais** (`source:
"zeus_live"`, `activeProviders: ["aponte","cinepoa","bscine"]`, só
`id/slug/name/category/logo/signalCount`, nenhuma URL de stream na lista).
Controles presentes nos dois (Premiere 1–8, SporTV 1–4, ESPN 1–6, Globo SP/RJ/MG/RS
+ afiliadas, Cartoon Network, Discovery Kids, Globo News). Login "Conta Unificada"
existe (`/api/auth/me` → **401** sem login), mas nada indica que o play o exija.

### 3.2 Cadeia direta — PROVADA da VM (e o bloqueador)

```
GET /api/resolve/<slug>?directUrl=<slug>
  → 200, ~4,2–4,5 KB, {"ok":true, "hlsUrl":"/api/stream-proxy?url=<URL-Xtream>",
     "directStreams":[4 itens], "fallbackEmbeds":[5 itens]}
GET /api/stream-proxy?url=<URL-Xtream>
  → 200, ~1,5 KB, playlist #EXTM3U válida
GET /api/stream-proxy?url=<segmento .ts>
  → 200, 2.462.424 B, video/MP2T (Range 0-999 ignorado)
```

Testado nos 8 controles (premiere, globosp, cartoonnetwork, discoverykids,
globonews, espn, hbo, sbt) — todos `ok:true`, 4 streams cada (4K/1080p/720p).
Funciona sem o header `X-Brflix-Enc: 1` do bundle e sem Referer.

**Bloqueador:** a URL por trás do proxy é Xtream `/live/<usuário>/<senha>/<id>.m3u8`
num painel de terceiro (hosts = `activeProviders` "aponte"/"cinepoa"), e os
segmentos `.ts` também chegam tokenizados. Usar `/api/resolve` +
`/api/stream-proxy` no addon seria aproveitar a credencial Xtream de outro painel
— exatamente o caso meuvod/FidalGO, barrado pela regra dura.

### 3.3 Cadeia de embeds — BLOQUEADA na VM

`v1.rdembed.online/sportv` (200, 12.739 B) → `__play/sportv?pt=<JWT>` (200,
2.114 B) → iframe `penterosa.lat/?<token>=1` → **403, 25 B** (persiste com
Referer, UA mobile, HEAD). Fallbacks do bundle são todos RedeCanais
(`rdcanais.org`, `nphd.online/tv`, `ww0/ww4.embedtv.cc`, `v2.rdembed.sbs` — 403).

---

## 4. TV a Cabo (`tvacabo.top`) — NÃO PORTÁVEL (fechada/esportes)

**Agregador/diretório de links para players de terceiros, não um site com fontes
próprias.** Homepage 200, 60.203 B. A grade vem de `GET /json.php` (**200,
29.762 B, 224 canais**, `{nome, url, categoria}`; sem Referer dá **403
Cloudflare**, com Referer passa). Cada cartão é um link direto p/ o player de
outro site. Sem login/paywall.

Destinos dos 224 canais: **97 `redecanaistv.by/player3/ch.php`** (timeout, HTTP
000), **74 `canais.free.nf/iframe.html?url=https://e.ebtv2.lat/…`**, **12
`rdcanais.run`** (200, 665.564 B, JS ofuscado, 0× "m3u8"), **31 com `.m3u8`
direto no parâmetro**, resto Dailymotion/JMVStream/Spalla/`v1.rdembed.online`/IP
direto.

### 4.1 Fechados/esportes — BLOQUEADO

Todos os canais que dão valor ao site (Globo, Premiere, SporTV, ESPN, HBO,
Cartoon, Discovery Kids) caem num dos três embeds; nenhum chegou ao `.m3u8` da VM:

1. `redecanaistv.by/player3/ch.php?canal=sportv1` → **timeout (HTTP 000, 0 B,
   20 s)** — mesma família RedeCanais já fechada.
2. `canais.free.nf/iframe.html?url=https://e.ebtv2.lat/sportv` → 200, 883 B, mas
   é um **gate em JS** (descriptografa um cookie AES e só então redireciona) —
   exige execução de JavaScript no navegador; sem headless/WebView no servidor,
   não há como atravessar. O destino direto `e.ebtv2.lat/sportv` → **403, 25 B**,
   mesmo texto do `penterosa.lat`.
3. `rdcanais.run/globonews` → 200, 665.564 B, player JS ofuscado, **0 ocorrências
   de "m3u8"** — o stream, se existir, é montado pelo JS em runtime; não provado.

### 4.2 Subconjunto aberto/FAST — ~30 `.m3u8` públicos PROVADOS da VM

Os 31 `.m3u8` diretos são, na maioria, streams oficiais das emissoras ou canais
FAST (Samsung TV Plus / Amagi / Wurl / Plex / Runtime / Otter). Provas de playback:

| Canal | Prova (VM) |
|---|---|
| CNN Brasil | playlist **200, 442 B** + segmento Range **206, 1000 B, `video/mp2t`** (CloudFront) |
| SBT | master **200, 1.145 B** (180p–1080p) + variante **200, 1.927 B** + segmento **206** (`aovivo.maissbt.com`, oficial) |
| GE TV | playlist **200, 499 B** (Amagi/Globo) |
| + TV Cultura, TV Brasil, Record News, Rede TV, Band, Record TV, Nicktoons, Tooncast, Runtime Ação, Sony One Classics, Trace Urban/Brazuca, Moviesphere, Rede Vida, TV Pai Eterno, TV Novo Tempo, Top TV, Now Rock, Retro Music | `.m3u8` direto no parâmetro (não todos validados com segmento — ver §8) |

Exceção: **DreamWorks** traz `.m3u8` com `?token=...` (URL assinada) — fora,
pela regra dura. Dois `.m3u8` em IP direto (Globo RJ, Tooncast) não foram
validados — origem desconhecida.

### 4.3 EPG — existe e funciona

`GET /epg-proxy.php` → **200, 56.108 B, 520 canais + grade "now"**; fonte XML
pública no GitHub (`marcoshimselfxd/EPG-Scrapper-BR`, `epg.xml`). É a única EPG
utilizável desta leva — mas só faz sentido se os canais forem portáveis.

---

## 5. RedeCanaisBuilders ao vivo — NÃO PORTÁVEL (addon E plugin)

**Veredito: NÃO PORTÁVEL.** O único caminho até os canais é a RedeFlix
(`redeflixapi.my`), serviço pago com Turnstile `playback_gate` no player VOD, já
FECHADO para addon E plugin (`HYPEFLIX-REDEFLIX-LEVA.md` §3). O player3 do
Builders **não serve ao vivo**. Não há host alternativo, e não há EPG em lugar
nenhum.

### 5.1 Domínio mudou; VOD não quebrou

`GET https://redecanais.builders/` → **301 → `https://redecanaisby.me/`** (home
200, 172.591 B; DNS agora no bloco 198.18.59.x). Sanity VOD:
`resolve&vid=m598.mp4` segue **200, 633 B, `ok:true`**, mesmo bucket R2 — o
provider VOD não quebrou.

### 5.2 A lista: 133 canais, todos RedeFlix

`GET /canais-de-tv/` → **200, 159.638 B**, `window.tvChannels` com **133 entradas**
(eram 127) — Globo RJ/SP, Premiere 1–8, SporTV 1–3, SBT, Record, Band, ESPN, HBO.
**Todos os 133 `url` apontam para `https://redeflixapi.my/canal/<slug>`**; logos
em `redeflixapi.click`. Zero ocorrências de player3/`live.php`/`playerkys` na
página. O `tv.js` (2.257 B, lido) só faz UI (iframe + nome/logo).

### 5.3 Cadeia até o vídeo — provada da VM (Globo RJ e Premiere 1)

| Passo | Resultado |
|---|---|
| `GET /canal/globo-rj` | **200, 3.299 B** — iframe `playerkys/index.php?channel=globo-rj` |
| `GET /playerkys/index.php?channel=globo-rj` | **200, 3.250 B** — `__RF_INITIAL_CONFIG` com `liveTicket` + `viewerToken` frescos, `playerEngine:"clappr"`, `isRestream:true`, `drmEnabled:false` |
| `GET /canal-source.php` + headers `X-RF-Live-Ticket`/`X-RF-Viewer-Token` | **200, 273 B** → `https://hls.redecanaisby.cv:8443/live/<epoch>/<token>/globo-rj/live.m3u8` (`mode:restream`, `edge_redecanaisby`) |
| `GET` master HLS | **200, 950 B, `#EXTM3U`**, 1 rendition só, `#EXT-X-TARGETDURATION:6` |
| `GET` segmento `.ts` | **200, 2.374.628 B, `video/mp2t`**, sync `0x47` confirmado |
| `GET /canal-source.php` SEM tokens | **403, 48 B, `{"error":"Abra o player para carregar o canal."}`** |
| Turnstile em `/canal/`, `/playerkys/`, `/canais-de-tv/` | **0 ocorrências** |

Premiere 1: mesma cadeia (playerkys 200, 2.658 B; canal-source 200, 275 B).
Tokens por sessão em 3 camadas (`liveTicket` + `viewerToken`, token no path da
HLS, `ticket` no JSON); `viewerToken` expira ~2 h depois da emissão. O
master/segmento, uma vez com a URL em mãos, baixam só com UA.

**Nem todos os 133 estão no ar:** SporTV → playerkys 200 mas canal-source
**404, 40 B, `{"error":"Canal sem fonte configurada."}`** (re-testado com tokens
frescos). 133 é o tamanho da **lista**, não o número de canais com fonte.

### 5.4 O player3 NÃO serve ao vivo (testes negativos)

| Teste | Resultado |
|---|---|
| `server.php?categoria=live&server=XT&vid=globo-rj` | **200, 22.265 B** — shell do player, mas `SOURCE_URL = ""` (vazio) |
| `resolve&vid=globo-rj` / `resolve&vid=lglobo-rj.mp4` | **404, 12 B, `{"ok":false}`** |
| `/player3/query.js` | **200, 0 B** (vazio) |

Não existe padrão de `vid` ao vivo no player3. O `resolve` só conhece
`m<tmdb>.mp4` / `e<tmdb>-<s>-<e>.mp4` (VOD).

### 5.5 EPG — não existe

Nada na lista, nada no `tv.js`; `/epg` e `/api/epg` no `redeflixapi.my` devolvem
a homepage (200, 121.963 B, fallback de rota desconhecida).

### 5.6 Por que não reabre

O veredito não depende de VM-vs-celular nem de BeamUp: a cadeia ao vivo **já
funciona da VM**, e o motivo é o upstream (RedeFlix pago/fechado), não um bloqueio
de IP. Teste no celular ou probe no BeamUp só confirmaria o que a VM já provou.
Reabriria só se (a) surgir fonte ao vivo **fora da RedeFlix** (ex.: o player3
ganhar um `resolve` ao vivo — hoje não existe); ou (b) o Davi reverter
explicitamente o fechamento da RedeFlix. Informativo e opcional: contar quantos
dos 133 têm fonte, repetindo `playerkys` → `canal-source` por slug.

---

## 6. Caminho recomendado p/ a atualização de TV

**Nada de TV fechada está portável agora.** O que é viável, em ordem de valor:

1. **Rei dos Embeds — o único candidato a provider de TV fechada.** API pública
   limpa, 327 canais, sem login/captcha, cadeia em HTML puro (3 fetches por play,
   sem JS). Trava num só ponto: o player `penterosa.lat` dá 403 só da VM. A
   prova é barata e decide tudo (ver §8.1). Se passar, vira um provider de TV
   com resolução de token por play, excluindo a categoria Adulto (11 canais), e
   sem EPG. Se falhar no BeamUp E no celular, morre — e não sobra TV fechada.
2. **Subconjunto aberto/FAST — lista separada de canais abertos.** ~30 `.m3u8`
   públicos já provados da VM (SBT, CNN Brasil, TV Cultura, TV Brasil, GE TV,
   Runtime, Sony One, Trace…). Não é "o tvacabo" — são streams oficiais/FAST
   que o diretório só lista. Antes de portar, provar no celular os 3 validados
   com segmento (SBT, CNN Brasil, GE TV) + tocar a lista no Nuvio (ver §8.2).
   Tem EPG funcionando (tvacabo `/epg-proxy.php`, 520 canais) — o único cenário
   desta leva com guia.
3. **GuiRepo TV como um todo — depende das mesmas provas.** Se Rei dos Embeds
   passar, o GuiRepo passa junto (é a mesma fonte); EmbedTV e TV a Cabo
   precisam da própria prova (000 e 403 da VM); BRFlix TV segue travado pela
   credencial Xtream mesmo com prova; RedeCanais TV segue fechado pelo challenge
   provado no BeamUp. O addon do GuiRepo em si não precisa ser portado — só as
   fontes dele, uma a uma.
4. **RedeCanaisBuilders ao vivo — fechado.** Só reabre se aparecer fonte ao vivo
   fora da RedeFlix ou se o Davi reverter o fechamento da RedeFlix. Não há o
   que implementar hoje.

## 7. O que o addon precisaria mudar para ter TV

Leitura de `index.js` (manifest v0.9.9, stream-only) e `lib/streams.js` só para
descrever — nada implementado. O addon hoje: `resources ["stream"]`, `types
["movie","series"]`, `idPrefixes ["tt"]`, `catalogs: []`, um único
`defineStreamHandler` com regex de tt-id, `resolveInfo` (Cinemeta/TMDB) por
tt-id, 21 providers em paralelo (7 em cache de 10 min + 14 frescos).

### 7.1 Viável agora (código, sem depender de fonte nova)

- **Manifest:** `resources: ["stream", "catalog"]` (o SDK exige
  `defineCatalogHandler` + `defineMetaHandler` quando há catálogo);
  `types: ["movie", "series", "tv"]`; `idPrefixes: ["tt", "rc"]` (ou outro
  prefixo de canal); `catalogs: [{ type: "tv", id: "kingcine-tv", name: "Canais
  ao vivo" }]` (id/nome exatos = decisão de produto).
- **Catálogo de canais:** `defineCatalogHandler` devolvendo os canais como metas
  `{ id: "rc:<slug>", type: "tv", name, poster: <logo>, genres: <categories> }`
  — a fonte da lista seria a API do provedor (Rei dos Embeds: `/api/channels`,
  com cache longo, ex. 24 h; a lista muda devagar). `defineMetaHandler` p/ o
  detalhe do canal (mesmos campos; sem sinopse — não existe).
- **Stream handler:** um ramo novo para `type === "tv"` antes do regex de tt-id:
  aceitar `rc:<slug>`, **sem** `resolveInfo` (canal não tem IMDb/TMDB id) e sem
  cache de 10 min — a URL HLS é tokenizada por sessão e tem que ser resolvida
  fresca a cada request (mesmo padrão dos 14 providers frescos atuais).
- **Formato do cartão TV:** `toStremioStream`/`formatTitle` precisariam de um
  ramo TV: sem linha de título/ano de filme, sem `T01•E01`, sem áudio (ao vivo
  não tem dub/leg) e sem qualidade no nome (o master do RedeCanais é 1 rendition,
  sem etiqueta) — cartão tipo `📺 <nome do canal>` + `⚡ Servidor: <fonte>`;
  `sortStreamsByAudio` não se aplica (1 stream por canal). A URL HLS já termina
  em `.m3u8`, que é o que o AOTV precisa para decidir o tipo.
- **Proxy:** detalhe de entrega, não bloqueio — a rota `/proxy/<provider>/hls/*`
  já existe p/ HLS (padrão FSHD/Pomfy); o player do celular pode precisar de
  `proxyHeaders` (UA) como as outras streams.
- **Catálogo sem EPG:** aceitar lançar sem guia ("assistir agora", sem "o que
  está passando") ou esperar existir EPG — ver §7.3.

### 7.2 Depende de prova (não dá para afirmar sem medir)

- O provider de TV precisaria reproduzir o fluxo de resolve a cada request
  dentro do teto de 12 s do provider, e o HLS precisaria tocar no Nuvio/AOTV
  (o ao vivo do RedeCanais usa porta 8443 não-padrão e `p2p-media-loader` no
  player original — o addon serviria o HLS puro, sem P2P; não testado).
- Filtrar canais sem fonte (no RedeCanais, pelo menos 1 de 3 testados não tinha
  fonte) ou aceitar a falha no play.
- Latência do fluxo ao vivo dentro de um request de stream (não medida).

### 7.3 Precisaria de decisão do Davi

1. **O fechamento da RedeFlix vale para o ao vivo?** Tecnicamente o ao vivo hoje
   não tem Turnstile da VM — mas é o mesmo serviço pago, e a regra que fechou a
   RedeFlix foi por desenho do serviço (pago + gate), não por um 403 pontual.
   Só ele pode reverter; sem reversão, não há o que implementar do lado
   RedeCanais.
2. **BRFlix TV e a credencial Xtream:** portar exigiria expor credencial Xtream
   de terceiros ou proxiar a mídia inteira no BeamUp — sem decisão dele, não
   entra.
3. **Se um dia houver fonte ao vivo aberta:** o addon deixaria de ser
   stream-only e ganharia catálogo + tipo `tv` + ids de canal — mudança de
   produto (o usuário veria uma fileira "Canais ao vivo"), não só um provider
   novo. E TV sem EPG: aceitar lançar sem guia ou esperar existir EPG.
4. **Escopo do catálogo:** excluir a categoria Adulto do Rei dos Embeds (11
   canais); decidir sobre logos vindos de domínio fechado (`redeflixapi.click`)
   se um dia houver catálogo RedeCanais.
5. **Subconjunto aberto/FAST:** quer a lista separada de canais abertos (SBT,
   CNN Brasil, TV Cultura…) como primeiro passo de TV, antes de qualquer TV
   fechada?

| Mudança | Status |
|---|---|
| Manifest: `+catalog`, `+tv`, `+idPrefixes` de canal, `catalogs: [tv]` | viável agora (código) |
| `defineCatalogHandler` + `defineMetaHandler` (lista de canais) | viável agora (código) |
| Ramo `tv` no stream handler, sem `resolveInfo`, fresco por request | viável agora (código) |
| Formato do cartão TV (sem áudio/qualidade/T01•E01) | viável agora (código) |
| Provider de TV (resolve canal → HLS) | **bloqueado: Rei dos Embeds precisa de prova; resto fechado/travado** |
| EPG / "agora no ar" | **não existe fonte p/ TV fechada; só o tvacabo tem EPG (abertos)** |
| Filtrar canais sem fonte / latência / play no celular | depende de prova (só faria sentido com fonte aberta) |

---

## 8. Provas que faltam (nada criado — probe nova só com aprovação do Davi)

### 8.1 Rei dos Embeds — a prova que decide a TV fechada (1ª prioridade)

1. **Probe no BeamUp (só com aprovação do Davi):** reproduzir a cadeia
   `GET https://v1.rdembed.online/premiere` → extrair o iframe `__play` →
   `GET __play` → extrair o iframe `penterosa.lat` → `GET
   penterosa.lat/?<token>=1` e ver se retorna 200 com o player HTML (e daí
   extrair o `.m3u8`). Se o BeamUp passar, a fonte é portável como provider
   com resolução de token por play. Validar depois o `.m3u8` com HEAD/Range e
   confirmar que o token não é de uso único (repetir o mesmo token 2x) nem
   vinculado a IP (token gerado na VM usado no BeamUp/celular).
2. **Teste no celular do Davi (alternativa/complemento):** abrir
   `https://v1.rdembed.online/premiere` no navegador e ver se o vídeo toca; se
   sim, inspecionar a URL do player (DevTools → rede → `.m3u8`). Também serve:
   instalar o GuiRepo TV no Stremio/Nuvio
   (`https://guirepo-tv-addon.guirepo.workers.dev/manifest.json`) e abrir
   Premiere 1, Globo SP, SporTV e Cartoon Network, anotando quais streams tocam
   e de qual provider (BRFlix TV x Rei dos Embeds).
3. Re-checar `/api/guia` em outro horário para confirmar se `<programme>`
   continua zerado.

### 8.2 Subconjunto aberto/FAST — prova no celular

Tocar SBT e CNN Brasil direto no Nuvio com as URLs públicas do §4.2 (prova do
subconjunto aberto/FAST, se o Davi quiser essa lista). Tocar também SporTV 1,
Premiere Clubes e Cartoon Network em `https://tvacabo.top/` — decide se
`redecanaistv.by` e `e.ebtv2.lat` abrem fora da VM (se tocarem, a cadeia continua
sendo RedeCanais/ebtv2 — não vira portável por isso — mas fecha o diagnóstico).

### 8.3 GuiRepo — demais providers

- **Probe no BeamUp (só com aprovação do Davi):** `GET
  https://tvacabo.top/json.php` (esperado: 200 + JSON se o IP passar); `GET
  https://w1.ebtv.lat/premiere` c/ `Referer: https://embedtv.my/` (esperado: 200
  + `const src` no HTML); o 1º segmento `.woff` do `/live.m3u8` do Premiere 1
  (esperado: 200 `video/mp2t`); re-teste de `https://www10.redecanaistv.in/` +
  `https://redecanais.ga/canais-de-tv/` (esperado: 403 — só p/ confirmar que nada
  mudou).
- **Re-teste do evento ao vivo:** pedir o stream de um evento AO VIVO no horário
  do jogo (`/stream/channel/grtv:ev:<id>.json`) — o teste de hoje foi ~7 h antes
  do apito.

### 8.4 Não precisam de prova

- **RedeCanaisBuilders ao vivo:** nada muda o veredito (cadeia já funciona da
  VM; o motivo é o upstream). **BRFlix TV:** nenhuma prova tira a trava da
  credencial Xtream — só decisão do Davi. **RedeCanais TV (GuiRepo):** challenge
  já provado no BeamUp em 2026-12-06.

---

## 9. O que não foi observado

- Conteúdo do player `penterosa.lat` (qual player JS, qual CDN, se o `.m3u8` é
  direto ou precisa de mais um salto, ads/pre-roll, geo-bloqueio); comportamento
  do token final (uso único? IP-bound? expiração); eventos ao vivo do Rei dos
  Embeds com conteúdo.
- Logs do Worker do GuiRepo (sem acesso): o "0 streams" de 3 providers é
  inferido do comportamento + código, não de log. Playback real no celular.
  `/api/resolve` do BRFlix p/ slugs além de `globosp`/`premiere` direto.
  `rdcanais.org` / `nphd.blog` (fallbacks do BRFlix): só o status da página foi
  visto. Sports addon do GuiRepo não re-testado.
- Os outros 130 canais do RedeCanaisBuilders além de Globo RJ, Premiere 1 e
  SporTV (só a lista foi lida); espelhos da família um a um; qualidade/resolução
  do HLS ao vivo (master sem `#EXT-X-STREAM-INF`).
- tvacabo: Dailymotion (3), JMVStream (2), Spalla/Band (1), `tvacabo.c1.biz`
  (1), `v1.rdembed.online/premiere-8` (1), os 2 `.m3u8` em IP direto (Globo RJ,
  Tooncast — origem desconhecida); `esporte.html` além da homepage; variação da
  lista ao longo do dia (1 fetch só). Nem todos os ~30 `.m3u8` públicos foram
  validados com segmento — só CNN Brasil, SBT e GE TV.
