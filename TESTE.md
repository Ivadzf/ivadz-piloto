# TESTE.md — resultado dos testes do piloto (VM, 2026-12-06)

## Probe temporária — backends do Peachify no BeamUp (2026-12-09, sem bump de versão)

**Aprovada pelo Davi em 2026-12-09 ("Pode criar a probe do Peachify no BeamUp").** Rota temporária de diagnóstico, p/ testar se o IP do BeamUp passa nos backends `eat-peach.sbs`, onde a VM dá 000 — o Davi tocou Deadpool & Wolverine no celular ~21:00 de 2026-12-09, então ou é bloqueio de IP de datacenter ou os backends voltaram só p/ IP móvel. **NÃO remover neste commit** — a remoção vem depois que o Davi deployar e a probe for lida no vivo. A versão do manifest continua **0.9.12**.

- `GET /_probe-peachify` — Cidade de Deus (filme 598, fixo). Cadeia: 5 endpoints `/movie/598` (`uwu/moviebox`, `uwu/net`, `usa/holly`, `usa/air`, `usa/multi`) + raiz `uwu.eat-peach.sbs/` + `peachify.net/` como controle. Resposta JSON com `verdict` (`backends-up` se algum endpoint der 200, senão `backends-down`) + status de cada passo, só status/bytes — nunca corpos nem valores de chave. O fetch da chave (txt público no GitHub) não é testado: já dá 200 da VM, não é o bloqueio.
- Se der `backends-up`, o Peachify pode virar provider; se der `backends-down`, fica só como candidato a plugin (fetch no celular).

**Teste local (VM, antes do commit):** `node --check` OK em `index.js` e `lib/probe.js`; servidor local: `/_probe-peachify` → 200, `verdict: backends-down` (esperado da VM — 000 nos 6, controle 200).

**Lida no vivo (2026-12-09 21:44): `verdict: backends-down`, 0/6 (000 nos 5 endpoints + raiz), controle `peachify.net/` 200.** O BeamUp também não passa — **FECHADO p/ o addon** (bloqueio de IP de datacenter, igual ao Rivo); fica só como candidato a plugin. **Removida neste commit** (mount + require retirados do `index.js`; `lib/probe.js` apagado no commit seguinte). A versão do manifest continua **0.9.12**.

**Pendente:** deploy da remoção (`git pull` + `git push beamup main`, no Termux do Davi) + conferência no vivo (`/_probe-peachify` dando 404).

## v0.9.12 — MegaEmbed direto (filmes) + card do Discord no topo + remove probe (2026-12-09)

**Pedido pelo Davi em 2026-12-09 ("Pode portar" + card no topo).** **O que
entrou** (`index.js` + `package.json` + `TESTE.md` + `LISTA-PORTAR.md` +
`MEGAEMBED-ANALISE.md` + `PEACHIFY-ANALISE.md` + `providers/megaembed.js` +
`lib/proxy.js`): o addon passa a ter **22 providers**.

- **MegaEmbed** (`providers/megaembed.js`, filmes só): `GET
  https://mgeb.lat/embed/<tmdb>` → `var sources` → só `direct: true`
  (o proxy `hls.php` fica de fora — a probe no BeamUp, lida no vivo
  2026-12-09 20:52, deu **proxy-blocked em 220 ms**: embed 200,
  playlist HEAD 404 e GET 404). **Entrega por fonte** (provado na VM):
  fonte `noReferrer` (uqload) vai por **URL direta + proxyHeaders só
  com UA, sem Referer** — o master uqload SEM Referer é o completo
  (#EXT-X-MEDIA pt+es, variante absoluta com query) e master/variante/
  segmento dão 200 sem Referer; com Referer do embed ele vira um
  master degradado (sem áudio, variante relativa `index.m3u8` que dá
  403 sem a query de auth). Fonte sem `noReferrer` (marketforecasting)
  vai pelo **proxy do addon** (`/proxy/megaembed/hls/*`, Referer do
  embed resolvido no servidor) — o master direto termina em `.txt` e
  o AOTV não detectaria o HLS sem o sufixo `.m3u8` do proxy.
  **Áudio:** faixa DEFAULT do master — pt → Dublado; outro idioma →
  Original; sem declaração (Duna 2) → sem rótulo (o formatador mostra
  só "🎞️ Filme"). **Qualidade:** RESOLUTION da variante arredondada
  p/ o padrão mais próximo (1280x720 → 720p; 1920x800 → 720p,
  conservador). **Fresco por request** (URLs com `?t=&s=&e=14400`).
  O embed usa o id do TMDB (693134 = Duna 2) — o numérico do IMDb
  devolve `var sources = []`. A fonte direta rotaciona (o embed da
  Duna já devolveu sources vazio numa leva) — [] temporário é o site.
- **Card do Discord no topo:** o `streams.push` virou `unshift`
  (depois do sort, sem mexer na ordem das fontes) — o card abre a
  lista de todo filme e série. Texto inalterado.
- **Probe removida:** require de `./lib/probe` + mount `app.use(probeRouter)`
  retirados do `index.js`. O `lib/probe.js` sai num commit delete
  separado (push-files não apaga arquivo).
- **Versão 0.9.12** (`package.json` + `index.js`).

**Teste local (VM, antes do commit):** `node --check` OK em `index.js`,
`lib/proxy.js` e `providers/megaembed.js`; testes unitários no
`_test` do provider com a evidência salva em `~/workspace/mega-check/`
(CdD: 1 direta, noReferrer true, master 720p pt → Dublado; Duna: 1
direta, sem noReferrer, master 800 sem áudio → 720p sem rótulo; BB:
0 diretas). **Isolado (sem o teto de 12 s do handler): CdD 1 stream
720p Dublado via direta em 4,05 s** — master direta 200 #EXTM3U,
variante direta 200 #EXTM3U (268.390 B), segmento 1 direto 200
(743.352 B, sync 0x47); **Duna 2 1 stream 720p sem-audio via proxy em
5,1 s** — master pelo proxy 200 #EXTM3U (816 B), variante 200 #EXTM3U
(427.778 B), segmento 1 200 (192.888 B, sync 0x47); **BB 1x1 (série)
0 streams em 0 ms**. **Handler (servidor local): manifest 0.9.12;
card do Discord em [0] nas 3 respostas; BB 1x1 sem MegaEmbed; probe
local 404 (mount removido — esperado; no vivo segue até o deploy).**

**Ressalva (registrada, não escondida): no handler o MegaEmbed abortou
em ~8 s nas 4 tentativas** — o fetch do master uqload é instável da VM
(hang de 10,9 s observado num teste direto; na sequência, 200 em 1,6 s)
e a VM estava com contenção de egresso (na mesma leva, a maioria dos
providers também zerou: CdD total 2 streams = card + 1). O provider
trata a falha com [] sem derrubar o handler. **O addon no vivo (BeamUp)
é o decider**, como nos portes anteriores — a probe fez a cadeia
embed→sources em 220 ms lá, e o egresso do BeamUp é bem mais rápido
que o da VM.

**Pendente:** deploy (`git pull` + `git push beamup main`, no Termux do
Davi) + conferência no vivo (manifest 0.9.12, card do Discord em
primeiro, stream MegaEmbed no CdD e na Duna 2) + teste no celular
(Duna 2: o áudio é dublado ou original?).

## v0.9.11 — card do Discord nos resultados (2026-12-09)

**Pedido pelo Davi em 2026-12-09 ("Pode adicionar o card do Discord nos resultados").** **O que entrou** (`index.js` + `package.json` + `TESTE.md`, sem provider novo — continuam 21): um card fixo no fim da lista de streams de todo filme e série, com `externalUrl` para https://discord.gg/MSRnMBA6Cr — clicar abre o convite no navegador (mesmo padrão do BXStreams, visto no print do Davi). Não é stream de vídeo, não entra no sort por áudio nem no cache (montado a cada request, depois do sort). **Versão 0.9.11** (`package.json` + `index.js`).

**Teste local (VM, antes do commit):** `node --check` OK em `index.js`; servidor local: card do Discord presente e por último na lista de Cidade de Deus.

**Pendente:** deploy (`git pull` + `git push beamup main`, no Termux do Davi) + conferência no vivo (card por último na lista) + leitura da probe `/_probe-megaembed`.

## v0.9.10 — nova descrição do addon (2026-12-09)

**Pedido pelo Davi em 2026-12-09 ("vamos mudar a descrição").** **O que
entrou** (`index.js` + `package.json` + `TESTE.md`, sem provider novo —
continuam 21, sem mudança nos streams): a descrição do manifest passa
a `'👑 King Cine — 🇧🇷 ADDON PT-BR 🎬 FILMES E SÉRIES, CONTEÚDO GRÁTIS
ATÉ 4K.'` (texto do Davi, com o nome do addon complementado).
**Versão 0.9.10** (`package.json` + `index.js`, mesmo padrão das
v0.9.1–v0.9.9; `package-lock.json` continua com a versão antiga, como
nas anteriores). A descrição do `package.json` NÃO muda — é metadado
npm, não aparece no Stremio. A logo NÃO muda neste commit — vai por
upload web do Davi (binário não sobe por push-files). README.md e
LISTA-PORTAR.md NÃO foram tocados. A probe `/_probe-megaembed` (commit
anterior) continua no ar — a remoção vem depois da leitura no vivo.

**Nota:** o stremio-addons.net mostrava "0.95" com o manifest em 0.9.9
— provavelmente cache desatualizado do lado do site (mesmo padrão da
saga v0.9.6/v0.9.7, quando o fetcher do site lia um nó de borda
velho); conferir no vivo depois do deploy.

**Teste local (VM, antes do commit):** `node --check` OK em `index.js`;
servidor local: manifest **0.9.10** com a descrição nova conferida.

**Pendente:** deploy (`git pull` + `git push beamup main`, no Termux do
Davi) + conferência no vivo (manifest 0.9.10 + descrição nova) + leitura
da probe `/_probe-megaembed`.

## Probe temporário — MegaEmbed proxy hls.php no BeamUp (2026-12-09, sem bump de versão)

**Aprovado pelo Davi em 2026-12-09 ("testa o Proxy no beamup antes do
Megaembed virar provider").** Rota temporária de diagnóstico, p/ testar
se o IP do BeamUp passa no proxy `hls.php` do MegaEmbed, onde a VM dá
403. **NÃO remover neste commit** — a remoção vem depois que o Davi
deployar e a probe for lida no vivo. A versão do manifest continua
**0.9.9**.

- `GET /_probe-megaembed` — Cidade de Deus (filme 598, fixo). Cadeia:
  embed `mgeb.lat/embed/598` → `var sources` → entrada do proxy
  `hls.php` → HEAD + GET da playlist (Referer `embedplayer2.xyz`) →
  HEAD + GET do 1º segmento (Range 0–65535). A fonte direta uqload NÃO
  é testada (já provada da VM, ver `MEGAEMBED-ANALISE.md`). Devolve
  JSON com `verdict`: `proxy-ok` (playlist + segmento 200/206, 1º byte
  `0x47`) / `proxy-blocked` (403 na playlist ou no segmento) /
  `embed-failed`, com o status de cada passo.

**NÃO é proxy aberto:** URLs fixas em `lib/probe.js`, sem parâmetro de
URL livre; a rota devolve só status/bytes/flags, nunca o corpo da mídia
nem URLs assinadas completas (só host + padrão do path).

**Teste local (VM, antes do commit):** `/_probe-megaembed` → 200 em
11,7 s, `verdict: proxy-blocked` (esperado da VM): embed 200 (14.914 B,
2 sources, proxy presente), playlist HEAD 200
(`application/vnd.apple.mpegurl`) mas GET **404** (1.972 B, HTML — a
mesma página de erro do `cdd-hp.m3u8` da análise); segmento não
testado (a playlist falhou). Manifest 0.9.9 conferido no local.

**Resultado do BeamUp:** pendente — deploy (`git pull` + `git push
beamup main`, no Termux do Davi) + leitura da rota no vivo.

## v0.9.9 — Cinegratis (.co) + MegaFilmesHD50 (leva lietbr) (2026-12-09)

**Pedido pelo Davi em 2026-12-09** ("Pode portar o Cinegratis e o
MegaFilmesHD50"). **O que entrou** (o addon passa a ter **21
providers**, versão **0.9.9**): `providers/cinegratis.js` + entrada
`cinegratis` no `HLS_PROVIDERS` do `lib/proxy.js`
(`/proxy/cinegratis/hls/*`), `providers/megafilmeshd50.js` + entrada
`megafilmeshd50` no `HLS_PROVIDERS` (`/proxy/megafilmeshd50/hls/*`),
registro no `index.js` (os 2 no `makeFreshJobs`), `package.json`
0.9.9, `LISTA-PORTAR.md` (os 2 marcados como portados; §4 itens 7 e 8
dados por feitos). README.md NÃO foi tocado. Os 2 vieram da leva
lietbr (sites do Discord do lietbr). **A v0.9.8 nunca foi deployada
(no ar segue a v0.9.7), então a v0.9.9 sobe com os 4 providers novos
de uma vez** (PobreFlix Direct + Streamberry da v0.9.8 + estes 2).
Ver `LEVA-LIETBR-3-ANALISE.md` §4 e `LEVA-LIETBR-6-ANALISE.md` §1.

**Cinegratis** (`.co`, DLE + `watch.brstream.cc`, filmes + séries
PT-BR, HLS 720p): busca DLE `GET /?do=search&subaction=search&story=<título>`
(fallback POST; casa por título exato normalizado + tipo de ficha)
→ ficha → `<span class="mirror" data-link="...">DUBLADO</span>` (o
rótulo do espelho é o áudio; se houver vários, usa o DUBLADO) →
filme: embed `/watch?v=<slug>` direto; série:
`fetch_series_data.php?seriesSlug=<slug>` (JSON aberto, sem auth)
→ `seasons["<s>"]` → episódio → `video_slug` → embed →
`var video = {id, uid, md5, status}` → master
`https://watch.brstream.cc/m3u8/<uid>/<md5>/master.txt?s=1&id=<id>&cache=<status>`
(Referer = embed), validado `#EXTM3U` → melhor variante (maior
RESOLUTION), validada → stream pelo proxy. **Fresco por request**:
o master é determinístico, mas as URLs de segmento dentro da
variante carregam um token opaco gerado por request, nunca provado
estável por 10 min. **Qualidade máx. 720p** (o master só lista
720p/480p/240p); **1 stream por título, só Dublado** (o 2º espelho
Legendado nunca foi provado). Gate fail-closed: sem a entrada no
proxy, devolve `[]` (mesmo padrão do DoramaOnline). `BASE`
configurável no topo do arquivo (o `.co` é o atual; o `.tv` está
estacionado). Sem TMDB_API_KEY o título chega em inglês pelo
Cinemeta e a busca PT-BR não acha (mesma limitação de
TopFlix/FilmeFlix/TopFilmes; no BeamUp a chave está setada).

**MegaFilmesHD50** (`megafilmeshd50.cyou` → `megafilmeshd.center`,
IPS + videobox PT-BR, filmes + séries DUB+LEG via Byse): sessão
`GET /` captura o cookie `ips4_IPSSessionFront` (padrão Kairou,
renova no próximo 403) → busca `POST
/?app=videobox&module=video&controller=index&do=buscarContent`
(corpo `q=<título>`, cookie + `X-Requested-With: XMLHttpRequest`;
casa por título normalizado + ano, nunca o 1º da lista) → série:
`GET ...&do=episodesList&id=<id>&season=<s>` → id do episódio →
`playerData` (`GET ...&do=playerData&id=<id>`, header XHR) →
`players[]` (base do embed Byse) + `servers_dub`/`servers_leg`
(códigos) → embed `https://bysebuho.com/e/<código>` → `resolveByse`
do `lib/byse.js` existente, sem adaptação, DUB + LEG em paralelo →
master validado (200 + `#EXTM3U`, UA do cliente Android do Byse +
Referer do embed — o CDN `edge*-sprintcdn` dá 404 com UA de
Windows) → stream pelo proxy. **SÓ BYSE:** MixDrop (MP4 403 da VM)
e DoodStream (403 CF) não entraram. **Fresco por request:** master
assinado com ~3 h (`e=10800`, `expiresAt` ~3 h à frente — mesmo
motivo do Streamberry/Pomfy/Kairou). **Qualidade vem do master,
não do label Byse:** o label diz "1080p" mesmo quando o master é
720p (caso do BB LEG) — o provider lê a maior `RESOLUTION` do
master. **Legendado PROVADO localmente** (não estava na análise):
BB 1x1 LEG → PoW 12 em 29 ms, master 200, 632 B, variante
1280x720 — mas o master é variante única sem `#EXT-X-MEDIA` e o
Byse devolve `tracks: []` nos dois áudios: nenhuma legenda é
declarada em lugar nenhum; a legenda do legendado é presumivelmente
embutida no vídeo (não provado — o teste no celular decide).
CdD só tem dublado (`servers_leg` vazio) e sai 1 stream só.

**Testes isolados da VM (2026-12-09, providers com títulos PT-BR
diretos):** Cinegratis CdD **1 stream Dublado 720p em 5,4 s**,
BB 1x1 **1 stream Dublado 720p em 6,0 s**; MegaFilmesHD50 CdD
**1 stream Dublado 1080p em 7,0 s** (PoW 12 em 6 ms), BB 1x1
**2 streams (Dublado 1080p + Legendado 720p) em 8,9 s** (PoW 12
em 33/400 ms). Título inexistente → `[]`; título em inglês
("City of God") → `[]` (MF50, 1,0 s). **Proxy pelo addon local:**
os 5 masters (Cinegratis CdD/BB, MF50 CdD/BB DUB/BB LEG) →
**200 `#EXTM3U` reescrito p/ `/proxy/...`**, variantes → **200
`#EXTM3U`**; segmentos → Cinegratis CdD **200, 1.259.412 B,
`video/mp2t`, 1º byte `0x47`** (o host ignora o Range e devolve
o segmento inteiro) e MF50 BB LEG **206, 100 B, `video/mp2t`,
0x47**. Cartão conferido via `lib/streams.js`: `👑 King Cine
720p` / `🎬 Cidade de Deus (2002)` / `🎞️ Filme · 🇧🇷 Dublado` /
`⚡ Servidor: Cinegratis` (MF50 idem em 1080p).

**Ressalva honesta:** as listas frias E2E via addon (CdD e Matrix)
devolveram **0 streams** na VM — contenção de egress já conhecida:
os 21 providers abortaram juntos no timeout de 10–12 s,
**inclusive os estabelecidos** (MovieBox, PrimeFlix, BRFlix,
CineAgora, EmbedMovies, RedeFlix, WatchPlay, Kairou, FSHD,
FilmeFlix, Pomfy, TopFlix, TopFilmes, HypeFlixVIP,
RedeCanaisBuilders, Streamberry). Não é regressão dos novos: os
isolados + proxy acima são as provas que valem. O vivo é o
decider. (Nota de teste: a 1ª rodada isolada passou
`mediaType='series'` p/ BB e devolveu 0 em <1 s — o addon passa
`'tv'` (`index.js:193`); com `'tv'` os 2 BB voltaram certos.)

**Testes de celular (depois do deploy — os 4 providers novos,
a v0.9.8 nunca foi testada no vivo):**
- **Cidade de Deus** → cartão `👑 King Cine 1080p`, `🇧🇷 Dublado`,
  `⚡ Servidor: PobreFlixDirect` (tem que tocar) + cartão
  `👑 King Cine 1080p`, `🇧🇷 Dublado`, `⚡ Servidor: MegaFilmesHD50`
  + cartão `👑 King Cine 720p`, `🇧🇷 Dublado`, `⚡ Servidor: Cinegratis`.
- **Breaking Bad 1x1** → `👑 King Cine 720p`, `🇧🇷 Dublado`,
  `⚡ Servidor: PobreFlixDirect` + `👑 King Cine 1080p`,
  `🇧🇷 Dublado`, `⚡ Servidor: MegaFilmesHD50` + `👑 King Cine 720p`,
  `🇺🇸 Legendado`, `⚡ Servidor: MegaFilmesHD50` (prova o legendado e
  se a legenda aparece) + `👑 King Cine 720p`, `🇧🇷 Dublado`,
  `⚡ Servidor: Cinegratis`.
- **Homem-Aranha: Através do Aranhaverso** → 2 cartões
  `👑 King Cine 1080p`, `⚡ Servidor: Streamberry` — um
  `🇧🇷 Dublado`, um `🇺🇸 Legendado`.
- **Round 6 S1E1** → 2 cartões `👑 King Cine 1080p`,
  `⚡ Servidor: Streamberry` — Dublado + Legendado (prova o caminho
  de série).

## v0.9.8 — PobreFlix Direct + Streamberry (leva PopPlay) (2026-12-09)

**Pedido pelo Davi em 2026-12-08** ("Pode portar PobreFlix Direct e
Streamberry"). **O que entrou** (o addon passa a ter **19
providers**, versão **0.9.8**): `providers/pobreflixdirect.js` +
rota MP4 no `lib/proxy.js` (`/proxy/pobreflixdirect/mp4.mp4`),
`providers/streamberry.js` + entrada `streamberry` no
`HLS_PROVIDERS` do `lib/proxy.js` (`/proxy/streamberry/hls/*`),
registro no `index.js` (PobreFlixDirect no `cacheJobs`, Streamberry
no `makeFreshJobs`), `package.json` 0.9.8, `LISTA-PORTAR.md` (os 2
marcados como portados; §4 item 5 dado por feito). README.md NÃO
foi tocado. Os 2 vieram da leva PopPlay — o PopPlay é cópia do repo
do Davi (46/52 scrapers byte-idênticos); só as FONTES foram
portadas, não o addon. Ver `POPPLAY-ANALISE.md` §2.1–2.2.

**PobreFlix Direct** (filmes + séries PT-BR, só Dublado, MP4):
índice `GET
raw.githubusercontent.com/WaveLy2308/api_pobreflix_filmes/refs/heads/main/<tmdb>.json`
(filme) ou `<tmdb>_S<s>E<e>.json` (série) — o arquivo é HTML com
JSON-LD, não JSON: tenta `JSON.parse` e cai no regex de fallback
p/ `contentUrl`/`embedUrl`/`.mp4`. Vídeo
`http://awnagk.gviudclrb.com/vod/<32hex>_media.mp4` — **o host NÃO
serve HTTPS** (TLS completa e o servidor fecha, 000 mesmo com
`--insecure`), então o porte MANTÉM `http://` no upstream e o MP4
passa pelo proxy do addon (rota nova, validador próprio http-only,
host fixo + path `/vod/<32hex>_media.mp4`, fail-closed; sem
decrypt — MP4 puro; o `handleMp4` do FSHD não servia: exige payload
Abyss e o `parseUpstream` só aceita `https:`). O cliente recebe
`https` + `.mp4`, com Range repassado. **Cache de 10 min**
(cacheJobs): as URLs do índice são estáveis, sem token de
expiração — mesmo hash por título nos testes de 2026-12-08 e
2026-12-09. Qualidade do SPS real do MP4 (`lib/h264.js`, nos 1ºs
64 KB): o HTML do índice não traz resolução (o único "480p" é
CSS); default `'1080p'` se o SPS não estiver no início.

**Streamberry** (`streamberry.com.br`, API `/api/v1`, filmes +
séries PT-BR DUB+LEG 1080p, HLS via Byse): **não há lookup direto
por TMDB id** (sondado 2026-12-09: `?tmdbId=`, `?tmdb=`,
`?tmdb_id=`, `?search=` ignorados; `/movies/569094` 404;
`/movies/tmdb/569094` e `/api/v1/search` 404 route not found).
Lookup por título (`GET /api/v1/movies?q=<título>&limit=10` ou
`/series`) + casa pelo `tmdbId` (nunca o 1º da lista — `q=aranha`
devolve 5 itens, o alvo é o 4º); fallback p/ o título sem o
subtítulo após `:`. A busca casa também pelo título ORIGINAL em
inglês (provado: `q=spider-man` acha o tmdb 569094) — sem
TMDB_API_KEY a limitação é menor do que se temia, mas existe
(mesma do TopFlix/FilmeFlix). Ficha por slug →
`players[]` → **SÓ BYSE** (LULU/VIDARA/LOADVID/STREAMCASH vistos,
não percorridos — redundância futura, fora do escopo). O embed
BYSE vem com sufixo (`/e/<code>/<TITULO>_<AUDIO>`) e o
`resolveByse` usa o último segmento como código — passar o embed
inteiro dá 404 no playback (`video record missing`); o provider
CORTA p/ `https://<host>/e/<code>`. O CDN **exige o UA do
cliente Android do Byse** (Windows dá 404 no master E nos
segmentos); o Referer não é exigido, mas vai junto. Master sem
`#EXT-X-MEDIA` (áudio muxado) — áudio e qualidade vêm de
`players[].audioType`/`quality`, não do parse do master. **Fresco**
(master assinado ~3 h, `e=10800`). **Risco PoW 16** (mesmo do
Pomfy): hoje é 12 (<200 ms); a 16 leva 18–87 s e estoura o
timeout. **CdD e BB NÃO estão no catálogo** (cobertura, não
cadeia) — o provider devolve `[]` p/ eles.

**Teste local (VM, antes do commit):** `node --check` OK em
`index.js`, `lib/proxy.js`, `providers/pobreflixdirect.js`,
`providers/streamberry.js`; manifest **0.9.8**. Isolado (sem
contenção): PobreFlixDirect CdD 1 stream Dublado **1080p** (SPS
1920×1080) em 1,9 s, BB 1x1 720p, Matrix 720p, fora do índice →
`[]`; Streamberry Aranhaverso 2 streams HLS **1080p**
(Dublado + Legendado) em 7,9 s (PoW 12 em 41/76 ms), Gift S1E1
2 streams em 6,6 s, CdD/BB → `[]`. Cartões conferidos:
`👑 King Cine 1080p` / `🎬 Cidade de Deus (2004)` / `🎞️ Filme ·
🇧🇷 Dublado` / `⚡ Servidor: PobreFlixDirect` (idem Streamberry,
Dublado e Legendado). Proxy pelo addon local
(`PUBLIC_BASE_URL=http://localhost:7111`): PobreFlixDirect HEAD
200 `video/mp4`, `content-length: 1555101150`,
`accept-ranges: bytes`, `no-store`, Range 0-99 → **206, 100 B,
`ftypisom`**; Streamberry master pelo proxy → **200, 1.776 B,
`#EXTM3U`** reescrito, variante → **200, 432.489 B**, segmento 0
→ **200, 262.072 B** (mesmo tamanho do fetch direto).
**Ressalva honesta do E2E frio:** as 4 listas frias via addon
(CdD, BB 1x1, Aranhaverso, Round 6 S1E1) sofreram a contenção de
egress da VM já documentada nas v0.9.5/v0.9.6 — CdD 0 streams,
Aranhaverso 0, Round 6 0, BB 13 (Kairou 5 + WatchPlay 1 + BRFlix
7); os 19 providers competindo abortaram no timeout interno de
10 s (`This operation was aborted`) ou no teto de 12 s, INCLUSIVE
os estabelecidos (FSHD, FilmeFlix, Pomfy, TopFlix, TopFilmes,
RedeCanaisBuilders) — não é regressão dos novos: o log mostra os
2 jobs registrados e rodando (`PobreFlixDirect` no cache,
`Streamberry (fresco)`), e as provas isolada + proxy acima são as
que valem. O vivo é o decider.

**Pendente:** deploy (`git pull` + `git push beamup main`, no
Termux do Davi) + testes no celular: CdD (cartão PobreFlixDirect
Dublado 1080p, tem que tocar), BB 1x1 (PobreFlixDirect Dublado
720p), Homem-Aranha: Através do Aranhaverso (Streamberry Dublado
+ Legendado 1080p), Round 6 S1E1 (Streamberry Dublado + Legendado
1080p, série).

## v0.9.7 — rotação da assinatura do stremio-addons.net (nova `stremioAddonsConfig` no manifest) (2026-12-08)

**Pedido pelo Davi em 2026-12-08** (ele passou a assinatura nova).
**O que entrou** (`index.js` + `package.json` + `TESTE.md`, sem
provider novo — continuam 17, sem mudança nos streams): a assinatura
nova emitida pelo stremio-addons.net no
`MANIFEST.stremioAddonsConfig`, substituindo a da v0.9.6; o `issuer`
continua `https://stremio-addons.net`. **Versão 0.9.7**
(`package.json` + `index.js`, mesmo padrão das v0.9.1–v0.9.6;
`package-lock.json` continua com a versão antiga, como nas
anteriores). README.md e LISTA-PORTAR.md NÃO foram tocados. Os
valores das assinaturas NÃO estão escritos neste arquivo — a antiga
é a da v0.9.6 e a nova é a da v0.9.7, só no `index.js`.

**Por que o Verify falhava na v0.9.6:** o campo estava presente no
manifest e era servido verbatim pelo SDK (conferido na v0.9.6), mas
o site ROTACIONOU a assinatura — a da v0.9.6 deixou de ser válida,
então o Verify do site falhava mesmo com tudo certo do lado do
addon. A rotação é do lado do site; do lado do addon a correção é
só ecoar a assinatura nova. A assinatura continua pública por
construção e vinculada à URL deste manifest — commitar no repo é o
uso pretendido.

**Teste local (VM, antes do commit):** `node --check` OK em
`index.js`; servidor local porta 7109: manifest **0.9.7** com
`"stremioAddonsConfig"` + `issuer` + assinatura NOVA conferida byte
a byte contra a do brief. **Regressão CdD (tt0317248):** frio = 1
stream (👑 King Cine 720p) em 12,9 s; quente = 6 streams em 12,0 s.
A contagem baixa no frio é contenção da VM na hora (mesmo padrão
das v0.9.5/v0.9.6 — vários providers batem no teto de 12 s), não da
mudança: o commit só toca o objeto do manifest, nenhum provider foi
alterado, e o pipeline de streams funcionou de ponta a ponta nas 2
rodadas (200 + JSON válido). **Verificar no vivo depois do
deploy:** `curl -s
https://cf2d369ae40b-ivadz-piloto.baby-beamup.club/manifest.json |
grep -o '"signature": "[^"]*"'`.

**Pendente:** deploy (`git pull` + `git push beamup main`, no
Termux do Davi) + conferência no vivo (comando acima) + checar se o
addon aparece como registrado no stremio-addons.net.

## v0.9.6 — registro no stremio-addons.net (campo `stremioAddonsConfig` no manifest) (2026-12-08)

**Pedido pelo Davi em 2026-12-08** (ele passou a assinatura). **O que
entrou** (`index.js` + `package.json` + `TESTE.md`, sem provider novo
— continuam 17, sem mudança nos streams): o campo
`stremioAddonsConfig` no MANIFEST, com `issuer:
https://stremio-addons.net` e a assinatura JWE emitida pelo site p/
o dono do addon ecoar no manifest (fluxo documentado de
registro/claim do stremio-addons.net; vários addons públicos fazem o
mesmo). A assinatura é pública por construção e vinculada à URL
deste manifest — commitar no repo é o uso pretendido. **Versão
0.9.6** (`package.json` + `index.js`, mesmo padrão das v0.9.1–v0.9.5;
`package-lock.json` continua com a versão antiga, como nas
anteriores). README.md e LISTA-PORTAR.md NÃO foram tocados.

**Por que o campo passa sem workaround:** o SDK serve o manifest
verbatim no `/manifest.json` (`getRouter` faz
`JSON.stringify(manifest)` sem filtrar campos desconhecidos; o
linter só valida os campos conhecidos e ignora o resto; o
`AddonInterface` copia o manifest com `Object.assign`) — verificado
no código do SDK em `node_modules/stremio-addon-sdk/src/` e
confirmado no manifest servido. O manifest com o campo tem 655
bytes, longe do teto de 8 KB do SDK.

**Teste local (VM, antes do commit):** `node --check` OK em
`index.js`; servidor local porta 7109: manifest **0.9.6** com
`"stremioAddonsConfig"` + `issuer` + assinatura COMPLETA conferida
byte a byte contra a do brief (`curl -s
http://localhost:7109/manifest.json | grep -o '"issuer"'` também
retorna `"issuer"`). **Regressão CdD (tt0317248):** frio = 1 stream
(WatchPlay) em 13,0 s; quente = 5 streams (Kairou 4 + WatchPlay 1)
em 12,0 s. A contagem baixa é contenção da VM na hora (10 providers
bateram no teto de 12 s na 1ª rodada — mesmo padrão da ressalva da
v0.9.5), não da mudança: o commit só toca o objeto do manifest,
nenhum provider foi alterado, e o pipeline de streams funcionou de
ponta a ponta nas 2 rodadas. **Verificar no vivo depois do deploy:**
`curl -s https://cf2d369ae40b-ivadz-piloto.baby-beamup.club/manifest.json | grep stremioAddonsConfig`.

**Pendente:** deploy (`git pull` + `git push beamup main`, no
Termux do Davi) + conferência no vivo (comando acima) + checar se o
addon aparece como registrado no stremio-addons.net.

## v0.9.5 — RedeCanais Builders (provider novo, filmes + séries VOD) (2026-12-08)

**Aprovado pelo Davi em 2026-12-08** (o "vai" do port + escopo
**VOD SÓ** — a TV ao vivo, 127 canais via RedeFlix pago/Turnstile,
fica p/ atualização futura e NÃO entra neste commit: nem rota, nem
provider de canais, nem menção no código do provider). **O que
entrou** (`providers/redecanaisbuilders.js` novo + `lib/h264.js` +
`index.js` + `package.json` + `TESTE.md` + `LISTA-PORTAR.md`, 17
providers): o RedeCanais Builders como provider fresco por request
(fora do cache de 10 min — a URL do R2 é assinada e expira em 5 h),
filmes + séries, MP4 direto, sem proxy. Sem mudar README. **Não
mexe na probe do `.in`**: `lib/probe.js` + mount + seção de probe
neste arquivo são do outro agente (em paralelo) e continuam intactos.

**Cadeia do provider** (`providers/redecanaisbuilders.js`): caminho
principal **vid direto pelo TMDB id** — filme `m<tmdb>.mp4` (CdD =
`m598.mp4`), série `e<tmdb>-<s>-<e>.mp4` (BB 1x1 = `e1396-1-1.mp4`)
→ `GET /player3/server.php?action=resolve&vid=<vid>&audio=dub` →
200 JSON `{ok:true, src}` (R2 assinado, `cinevods/filmes/598.mp4` /
`cinevods/series/1396/t1/e1.mp4`, `X-Amz-Expires=18000`) → GET com
Range 0–65535 na URL assinada → **206 `video/mp4` + `ftyp`**. O
mesmo request já traz o `avcC` (moov faststart no início do arquivo)
e a qualidade é lida do SPS (mesmo parser de `lib/h264.js` do
TopFlix — o `parseSps`/`removeEmulationPrevention` passaram a ser
exportados; 1 linha em `lib/h264.js`). HEAD NÃO serve: a assinatura
quebra no HEAD (403) — por isso GET com Range. **Áudio:** dub e leg
resolvem p/ o **mesmo arquivo** (provado nos 2 títulos) — resolve
`dub` primeiro e só tenta `leg` se o `dub` falhar; resolver o `leg`
depois de um `dub` OK só devolveria a mesma URL. **1 stream por
título/episódio**, rotulado pelo áudio que resolveu. **Fallback**
(se o vid direto não resolver): busca
`GET /search.php?keywords=<título PT-BR>` → ficha (filme) ou lista
de episódios → página do episódio (série) → `vid` do iframe
`/player3/server.php?...vid=<vid>` → resolve. **Qualidade real do
SPS, não do rótulo do site:** CdD e BB 1x1 são **1280×720** no
arquivo, apesar de a ficha dizer "1080p" — o cartão mostra 720p.
Mesma limitação do TopFlix/FilmeFlix: a busca de fallback é por
título PT-BR — sem `TMDB_API_KEY` o título chega em inglês pelo
Cinemeta e a busca não acha; com a chave, funciona. O caminho
direto (vid por TMDB id) não tem essa limitação.

**Dois bugs achados e corrigidos no teste local (antes do commit):**
1. O `parseSps` espera o SPS **sem** o byte de header do NAL (0x67)
   — a 1ª versão passava o SPS inteiro e a qualidade saía errada
   (CdD "32p", BB "2160p"); corrigido p/ `sps.subarray(1)`, mesmo
   corte do `resolutionFromTs`.
2. O parse da busca assumia o título no texto da âncora — o markup
   real é `<span>Cidade de Deus - 2002 - 1080p (Dublado)</span> -
   <a>Acessar</a>` (e o cartão de série é `Breaking Bad (Dublado)`,
   sem ano); corrigido p/ ler o `<span>` anterior e tirar o sufixo
   `(Dublado)/(Legendado)`.

**Teste local (VM, antes do commit):** `node --check` OK em
`index.js`, `lib/h264.js` e `providers/redecanaisbuilders.js`;
`package.json` válido. **Fixtures** (markup real da busca, iframe
da ficha, links de episódios): `buildVid` (m598.mp4, e1396-1-1.mp4,
série sem s/e → null), `parseSearchResults` (CdD 2002 + BB lista),
`extractVid` (m598.mp4), `parseEpisodeLinks` (1x1, 1x2),
`qualityFromHeight` (1080p/720p/Auto). **Ao vivo da VM
(`getStreams` direto):** CdD = **1 stream Dublado 720p em 2,6–4,3 s**
(R2 re-checado: 206 `video/mp4`, `ftyp`, 1.024 bytes); BB 1x1 = **1
stream Dublado 720p em 1,5–3,1 s** (R2 re-checado: 206 `video/mp4`,
`ftyp`); tmdb inexistente → `[]`; série sem s/e → `[]`.
**Fallback ao vivo:** `searchVid` CdD → `m598.mp4`, BB 1x1 →
`e1396-1-1.mp4`, BB 1x2 → `e1396-1-2.mp4`, inexistente → null.
**E2E no servidor local (porta 7108, manifest 0.9.5,
`org.ivadz.kingcine`, landing 200, `/_probe-redecanaisin` 200 —
probe do outro agente intacta):** CdD = 6 streams, com o
RedeCanaisBuilders no cartão certo (`👑 King Cine 720p`, `🎬 City of
God (2004)`, `🎞️ Filme · 🇧🇷 Dublado`, `⚡ Servidor:
RedeCanaisBuilders`, MP4 direto do R2), em **9,4 s**; BB 1x1 = 15
streams, com o RedeCanaisBuilders (`👑 King Cine 720p`, `🎬 Breaking
Bad (2008)`, `T01•E01`, `🎞️ Série · 🇧🇷 Dublado`, `⚡ Servidor:
RedeCanaisBuilders`), em **11,0 s**. **Ressalva honesta:** nas 2
primeiras rodadas via addon o RedeCanaisBuilders abortou (10 s no
fetch interno, depois 12 s no teto do job) — contenção da VM com 17
providers em paralelo: na mesma hora o `resolve` via curl variou de
1,5 s a 5,8 s e outros 8 providers também bateram no teto de 12 s
(MovieBox, PrimeFlix, BRFlix, EmbedMovies, RedeFlix, WatchPlay,
Kairou, HypeFlixVIP). Isolado, o provider resolve em 1,5–4,3 s (5
medições). No BeamUp (mais rápido que a VM, e sem os 17 em paralelo
pesando no mesmo egress) ele tem mais folga — mas o vivo é o decider:
se o RedeCanaisBuilders sumir da lista no frio, olhar o log
(`[stream] ... RedeCanaisBuilders (fresco) ... em NNNms`).

**Pendente:** deploy (`git pull` + `git push beamup main`, no
Termux do Davi) + teste no celular (CdD e BB 1x1 no Nuvio: o cartão
`👑 King Cine 720p` `🇧🇷 Dublado` `⚡ Servidor: RedeCanaisBuilders`
deve aparecer e tocar — MP4 direto do R2, sem proxy; se não
aparecer, ver no log do BeamUp se o `resolve` passou do IP do
servidor — a cadeia está provada da VM, mas o BeamUp é o decider).

## v0.9.4 — HypeFlix VIP (provider novo, filmes) + remoção da probe (2026-12-08)

**Aprovado pelo Davi em 2026-12-08** (o "vai" do port, após a probe
rodada 4 fechar a cadeia completa no BeamUp). **O que entrou**
(`providers/hypeflixvip.js` novo + `lib/proxy.js` + `index.js` +
`package.json` + `TESTE.md` + `LISTA-PORTAR.md`, 16 providers): o
HypeFlix VIP como provider fresco por request (fora do cache de
10 min — o master é URL assinada com ~2 h de vida), filmes só, e a
**remoção da probe** (`lib/probe.js` apagado do remoto + mount do
`probeRouter` retirado do `index.js`, mesmo padrão das remoções
Doramogo/Mega Filmes, Rivo, TopFilmes e RedeCanais). Sem mudar
README. A rota `/_probe-hypeflixvip` passa a dar **404**.

**Cadeia do provider** (`providers/hypeflixvip.js`): busca
`GET /?s=<título PT-BR>` → cartão `/filmes/<slug>/` (título + ano)
→ página do título → iframe estático `vaiquecol.com/embed2/<imdb>`
→ GET do embed (UA navegador + `Referer` da página do título +
cookies da sessão) → ID do FirePlayer = primeiro hash de 32 hex no
HTML cru empacotado (mesma extração da probe, rodada 4) → POST
`/player/index.php?data=<ID>&do=getVideo` (corpo form-urlencoded
`hash=<ID>` + `r=<URL do título>`, `X-Requested-With:
XMLHttpRequest`) → JSON `{hls:true, securedLink}` → GET do master
(UA + `Referer` do embed) → valida `#EXTM3U`, lê áudio/qualidade/
legenda do master e devolve a stream pelo proxy do addon
(`/proxy/hypeflixvip/hls/master.m3u8`, sufixo v0.8.1). Áudio: faixa
`LANGUAGE="por"` no master → **Dublado**; sem faixa por, legenda PT
→ Legendado, senão Original (nunca inventa idioma). Qualidade:
maior `RESOLUTION` das variantes do master; sem `RESOLUTION` →
`Auto`. A URL assinada **nunca** vai p/ log nem p/ cache (o log só
traz host + `expires`). Séries retornam `[]` — o padrão do embed
de série não foi provado (follow-up documentado no provider).

**Resolução do título — o que é provado e o que não é:** PROVADO
(probe rodada 4 + celular): a página do título existe em
`/filmes/<slug>/` e traz o iframe vaiquecol; e a cadeia
embed→getVideo→master está provada ponta a ponta. NÃO PROVADO: o
HTML da **busca** do vip — da VM o site dá Cloudflare 403 total,
então a página de resultados nunca foi vista. O padrão `/?s=` é o
da busca padrão do WordPress e foi provado na instalação irmã
`hypeflix.club` (mesmo tema DooPlay: `/?s=cidade+de+deus` acha
`/filmes/cidade-de-deus/`), e o parser é tolerante (qualquer âncora
p/ `/filmes/<slug>/`, título dentro da âncora ou num `<h3>` logo
depois, ano no trecho seguinte). Se a busca não devolver cartão
usável, cai no **fallback de slug**: slugify do título PT-BR →
`GET /filmes/<slug>/` direto, validado pelo iframe (página 404 do
WordPress sem iframe → `[]`). Mesma limitação do TopFlix/FilmeFlix/
DoramaOnline: sem `TMDB_API_KEY` o título chega em inglês pelo
Cinemeta ("City of God") e a busca não acha; com a chave, funciona.
**O teste no celular/BeamUp depois do deploy é que decide se a
busca do vip casa** — se a busca vier com outro markup e o slug
não existir p/ algum título, o provider devolve `[]` p/ ele (não
quebra os outros).

**Proxy** (`lib/proxy.js`): `hypeflixvip` na allowlist HLS — host
fixo `vaiquecol.com`, paths `/cdn/hls/` e `/hls/` (o master assinado
é `/cdn/hls/<hash>/master.m3u8?md5=...&expires=...`). Variantes,
segmentos e legendas passam pelas rotas `/proxy/hypeflixvip/hls/*`
(como FSHD/Pomfy/DoramaOnline); qualquer outro host/path → 400.

**Teste local (VM, porta 7107, antes do commit):** `node --check`
OK em `index.js`, `lib/proxy.js` e `providers/hypeflixvip.js`;
`package.json` válido; manifest **0.9.4** conferido no
`/manifest.json` local; `/_probe-hypeflixvip` → **404** (removida),
`/_probe-vizer` → 404, landing 200. **Fixtures** (`/tmp/
test-hypeflixvip.js`, 17 testes, todos passaram): `parseSearchResults`
(título na âncora e pôster+`<h3>`, menu ignorado, vazio),
`extractEmbedIframe` (absoluto e protocol-relative), `extractFireplayerId`
(ID `900245b439fc98341ca28d3323241e7d` na tabela do packer,
`hex32Count: 1`; sem hash → `null`), `parseMaster`+áudio+qualidade
(por+720p → Dublado 720p; só legenda PT → Legendado 1080p; só eng →
Original 480p), allowlist do proxy (vaiquecol `/cdn/hls/` e `/hls/`
servíveis, outro path/host e outro provider não), URL do proxy
(`master.m3u8` + base64url do master) e `getStreams` fim a fim com
`fetch` stubado (busca → título → embed → getVideo → master:
**1 stream HypeFlixVIP Dublado 720p**, URL do proxy, `Referer` do
embed, corpo do getVideo com `hash` + `r` certos, URL assinada sem
vazar p/ a stream; série → `[]`; busca vazia → fallback de slug
funciona; título sem iframe → `[]`).

**Ao vivo da VM (limitação conhecida e esperada):** homepage e
embed do vaiquecol dão **403, 25 bytes** (Cloudflare bloqueia
datacenter); `getStreams` direto do CdD → `[]` em 2,5 s (403 na
busca + 403 no slug). **Nada disso é prova contra o provider** — a
cadeia já está provada no BeamUp (probe rodada 4) e no celular; o
teste real é depois do deploy. E2E local (`/stream/movie/
tt0317248.json`, CdD): 200 em 13,3 s, 1 stream (WatchPlay 720p
Dublado — sem `TMDB_API_KEY` o título chega em inglês e os
providers de busca PT-BR não acham, mesma limitação documentada);
o `HypeFlixVIP (fresco)` bateu no teto de 12 s **naquele run** por
contenção da VM (16 providers em paralelo + o `getStreams` direto
rodando junto) — isolado ele falha rápido em 2,5 s, e no BeamUp a
probe mediu a cadeia inteira em 1.482 ms.

**Pendente:** deploy (`git pull` + `git push beamup main`, no
Termux do Davi) + teste no celular (CdD no Nuvio: o cartão
`👑 King Cine 720p` `🇧🇷 Dublado` `⚡ Servidor: HypeFlixVIP` deve
aparecer e tocar; se não aparecer, ver se a busca do vip casa ou
se só o slug resolve — o log do BeamUp mostra o caminho).

## v0.9.3 — fix do 504 (1 leva em paralelo + timeout 12 s + cache de meta 24 h) + FilmeFlix `.digital` (2026-12-08)

**Aprovado pelo Davi em 2026-12-08.** Causa do 504 (ver
`504-INVESTIGACAO.md`): o handler frio era sequencial em 3 fases
(`resolveInfo` → 6 jobs de cache → 9 `freshJobs`), ~13–20 s no vivo
contra o corte de ~13,5 s do front-proxy do BeamUp. **O que mudou
(`index.js` + `providers/filmeflix.js` + `package.json`):**
(a) no ramo frio, os 6 jobs de cache + os 9 frescos rodam num ÚNICO
`Promise.all` (15 de uma vez; `runJobs` com marca `fresh` p/ o log
`(fresco)`); o cache de 10 min continua guardando SÓ os 6 de cache
(separação por índice); o ramo quente não muda (base do cache, só os
9 frescos). (b) `PROVIDER_TIMEOUT_MS` de 30 s → **12 s** (rede de
segurança: nenhum provider sozinho estoura o corte). (d) cache de meta
separado, TTL **24 h**, por `type:imdbId`, guardando só o `info` do
`resolveInfo` (sem URLs de stream); no acerto pula o Cinemeta/TMDB.
FilmeFlix: 1 linha — `BASE` de `https://filmeflix.boats` (301 p/ tudo)
p/ `https://filmeflix.digital`. Ordenação v0.9.2 e formatador
(`lib/streams.js`) NÃO mexidos. Sem rota de probe, sem mudar README.

**Frio ANTES (v0.9.2, servidor local porta 7106):** Pulp Fiction
(`tt0110912`) **42,1 s** (17 streams) e Matrix (`tt0133093`) **43,3 s**
(17 streams) — fase de cache travada no timeout de 30 s do MovieBox +
~12 s da fase fresh, igual ao relatório.

**Frio DEPOIS (v0.9.3, mesmo servidor local, mesmos títulos — restart
limpa os caches em memória, então são frios de novo):** Pulp Fiction
**12,7 s** (9 streams) e Matrix **13,1 s** (15 streams). CdD **12,8 s**,
Tropa **14,1 s**, Wednesday 1x1 **17,0 s**, Wednesday 1x2 **12,0 s**
(meta em cache — ver abaixo). **Leitura honesta:** na VM, 3 dos 6
frios ficaram acima de 13 s (Matrix 13,1 s; Tropa 14,1 s; Wednesday
1x1 17,0 s). Por quê: (1) o teto de 12 s por provider virou o piso do
total quando vários providers batem no teto na VM — Pulp teve 6
providers no teto de 12 s (MovieBox, PrimeFlix, EmbedMovies,
RedeFlix, Pomfy, Kairou) e Matrix 4 (MovieBox, EmbedMovies, RedeFlix,
Pomfy); (2) o `resolveInfo` varia: no Wednesday 1x1 o total foi
17,0 s com a fase de providers travada em 12,0 s — ~5 s foram
Cinemeta lento naquela hora. A VM é mais lenta que o BeamUp (TopFilmes:
7–8 s na VM contra 4,6 s no BeamUp, medido na probe; CdD fresco no
vivo com o código ANTIGO sequencial já era 9,4 s) — os números locais
são um TETO, não a medida do vivo. Com a leva única, o frio no vivo
vira `resolveInfo + max(um provider)`, e o teto de 12 s impede que um
provider sozinho (MovieBox é o suspeito nº 1) estoure o corte. **O
vivo é que decide:** depois do deploy, olhar os logs do BeamUp
(`[stream] ... em NNNms`) e ver se algum frio ainda dá 504. Efeito
colateral medido na VM: providers que na VM levam 11–15 s somem da
lista (cortados aos 12 s) — ex.: Pulp caiu de 17 p/ 9 streams
(PrimeFlix, EmbedMovies, Kairou e Pomfy cortados); no BeamUp eles são
mais rápidos e devem voltar. Wednesday 1x1 deu **0 streams** na VM
(todos os 15 no teto/~10 s interno) — artefato da VM, não do addon:
o mesmo título deu 27 streams no vivo antes.

**FilmeFlix — prova (arquivo real, CdD TMDB 598, "Cidade de Deus",
2002):** `getStreams` direto → **1 stream Dublado 720p em 4,8 s**
(via proxy `.mp4`). O `.boats` devolvia 301; o `.digital` resolve a
cadeia inteira (busca → ficha → ajax → Abyss).

**Cache de meta — prova:** Wednesday 1x1 (frio) → 1x2 (frio nos
streams, mesmo IMDb id): o log mostra `meta em cache (tmdb=119051)`
no 1x2, ou seja, o 2º pedido pulou o `resolveInfo` (total 12,0 s
contra 17,0 s do 1x1 — a diferença maior é o Cinemeta lento do 1x1,
não só o cache).

**Regressão (servidor local v0.9.3):** Matrix frio 15 streams —
**Kairou 5, FSHD 1**, formatador novo (`👑 King Cine 1080p`,
`🇧🇷 Dublado`) e Dublado 1080p no topo. CdD frio local só 6 streams
(BRFlix + WatchPlay) porque SEM `TMDB_API_KEY` o título chega em
inglês ("City of God") e os providers de busca PT-BR não acham — a
mesma limitação já documentada; por isso TopFilmes e Kairou foram
provados direto com título PT-BR: **TopFilmes CdD 1 stream Dublado
720p em 11,4 s** (VM lenta; 4,6 s no BeamUp) e **Kairou CdD 4 streams
em 6,2 s**. Ordenação v0.9.2 conferida em `lib/streams.js` (não
mexido) com cartões formatados: CdD (original `pt`) →
`Legendado 1080p > Original 1080p > Dublado 720p` (mesmo idioma
efetivo, qualidade decide — Original 1080p acima do Dublado 720p,
como especificado); Matrix (original `en`) → `Dublado 720p >
Legendado 1080p > Original 1080p`. **Quente:** CdD 2ª vez **12,0 s**,
10 streams (6 da base em cache + 4 frescos do Kairou) — o ramo quente
funciona (base do cache + frescos), mas na VM continua travado no
teto de 12 s pelo Pomfy; no vivo o quente era 4,5–5 s.

**`node --check` OK em `index.js` e `providers/filmeflix.js`;
manifest 0.9.3 conferido no `/manifest.json` local.**

## v0.9.1 — TopFilmes + Seudorama + DoramaOnline + fix do Kairou (2026-12-08)

**O que entrou** (`index.js` + `lib/proxy.js` + `package.json`, 15 providers):
3 providers novos, todos frescos por request (fora do cache de 10 min),
e o Kairou saiu do cache p/ o `freshJobs` (mediaToken de vida curta no
`/api/proxy`). O formatador de bandeiras + qualidade no nome (pedido do
Davi 2026-12-08, já no remoto desde a v0.9.0 — `originalLanguage` em
`index.js` + lógica em `lib/streams.js`) foi só mantido. **Seekee ficou
FORA** — qualidade baixa, decisão do Davi em 2026-12-08 (ver
`LISTA-PORTAR.md` §3).

**TopFilmes** (`providers/topfilmes.js`, filmes só, MP4 direto): busca
`/busca?q=<título>` -> `/assistir/<slug>` -> `/player/?player=N` ->
`<source src="//topfilmes.biz/direct/...?expires=...">` (o "MP4 direto"
é um 302 p/ o MediaFire — o player segue o 302 sozinho). **Prova (VM):**
CdD (título PT-BR) = **1 stream Dublado 720p**; HEAD com Range na URL
-> **206 `video/mp4`** (seguindo o redirect). **O teste no celular é
que decide** se o ExoPlayer/libmpv segue o 302 até o MediaFire sem
engasgar. Sem `TMDB_API_KEY` o título chega em inglês pelo Cinemeta e
a busca PT-BR não acha (mesma limitação do FilmeFlix/PrimeFlix).

**Seudorama** (`providers/seudorama.js`, doramas/séries só): API pública
`serv01.meusdoramas.club/posts/get-video.php` -> `video.g` do Blogger
-> `streamingData` com itags progressivos (18=360p, 22=720p, 37=1080p),
cada itag validado com HEAD + Range. **Prova (VM):** Pousando no Amor
s1e1 (TMDB 94796) = **2 streams Legendado 720p + 360p, 206 `video/mp4`**
(732.402.218 e 236.478.273 bytes totais); Round 6 s1e1 (TMDB 93405) =
**2 streams Legendado 720p + 360p, 206 `video/mp4`** (621.711.553 e
195.973.231 bytes). Detalhe: na 1ª rodada o Round 6 deu 0 — os 2 itags
abortaram por timeout do fetch da VM ("This operation was aborted");
no retry isolado, os 2 passaram de primeira (12 s). Latência 5–12 s
na VM. **Sem legenda separada:** a página do Blogger não publica
`captionTracks` — a legenda é a embutida no próprio arquivo; **confirmar
no celular se a legenda aparece no player**.

**DoramaOnline** (`providers/doramasonline.js`, doramas/séries só):
busca `/?s=<título>` -> ficha -> episódio -> `doo_player_ajax` ->
`embed_url` do booonceivu (com o `h` a mais, `hhttps://`) -> JSON com
3 mídias HLS + legendas PT `.vtt`; qualidade lida do SPS H.264 do 1º
segmento (`lib/h264.js`); HLS pelo proxy do addon. **Prova (VM):**
Pousando no Amor s1e1 = **6 streams — Dublado/Legendado × 720p/540p/
360p — + legenda PT `.vtt` (200, WEBVTT, 66.513 B)**. Segmento 0
Dublado 720p = **200, 733.012 B, `video/mp2t`, 1º byte `0x47`** (o
mesmo tamanho da prova anterior); LEG 720p = 744.104 B. **O dublado
ENTROU:** nesta rodada o master + segmento 0 do DUBLADO deram 200 nas
3 qualidades (na verificação anterior tinha dado 403 Akamai — o host
rotacionou). **Fiação do proxy (`lib/proxy.js`):** o host da mídia
MUDA A CADA REQUEST do booonceivu (mesmo path/hash, host diferente) —
observados nesta rodada: `delivery-limit.c.123pelicula.com`,
`data-limit-c.solo-latino.com`, `stream-limit-vid.321moviesfree.com`
(antes: `delivery-limit.cuevana19.com`, `vod-limit-stream.
dramasfree.com`, `c4-limit.cuevana4br.com`). Allowlist de hosts fixos
quebraria na próxima rotação — a entrada `doramasonline` usa o regex
`/^[a-z0-9]+-limit(-[a-z0-9]+)?\.[a-z0-9-]+\.com$/` com `hlsPaths:
['/']` (o path é `/<32hex>/<hash>-<q>.m3u8`, sem prefixo fixo). O proxy
NÃO virou aberto: o regex só casa esse padrão de host. **Achado da
fiação:** o "master" do DoramaOnline é uma **media playlist** (435
linhas `.ts` diretas, sem variantes) — o reescritor do master mandava
linha solta p/ variante e quebraria o playback; `hlsMasterMapper`
agora manda linha `.ts`/`.m4s` p/ a rota `seg` (FSHD/Pomfy não têm
linha `.ts` no master, nada muda p/ eles). **Prova fim a fim pelo
proxy local (porta 7102):** master via proxy **200 `#EXTM3U`, 435
linhas reescritas p/ `seg`, 0 p/ `variant`**; segmento 0 via proxy
**200 `video/mp2t`, 733.012 B, 1º byte `0x47`** (Referer = página do
episódio, igual ao direto). Sem a entrada no proxy, o provider
devolve `[]` por desenho (gate fail-closed). **O teste no celular/
BeamUp continua sendo o decider p/ o dublado:** se der 403 lá,
restringir a LEGENDADO depois (um filtro só, em `parsePlayerOptions`).

**Kairou** (`providers/kairou.js`, fix aplicado + movido p/ o
`freshJobs`): POST `/api/playback/session` -> 204 + Set-Cookie,
extract com cookie -> 200 com `sources[]`. **Prova (VM):** CdD =
**4 streams** (solstice 1080p Original HLS via proxy, jade 1080p
Dublado HLS via proxy, coruja 720p Dublado HLS via proxy — servidor
novo desde a prova anterior — arara 1080p Dublado MP4 direto) e BB
1x1 = **4 streams** (os mesmos 4 servidores). **Correção na fiação:**
a 1ª versão passava `info` no `freshJobs` e o Kairou falhava com
`info is not defined` — o `info` do `resolveInfo` só existe no ramo
de cache frio; o fix passa `{ title: display.title }` (o `display`
existe nos dois ramos e o provider só lê `.title`). Confirmado no
cache quente também (BB 1x1 repetido: Kairou fresco 4 streams).

**E2E no servidor local (porta 7102, manifest 0.9.1,
`org.ivadz.kingcine`, landing 200):** CdD = **8 streams** (TopFilmes 0
— título em inglês sem `TMDB_API_KEY`, artefato conhecido da VM);
BB 1x1 = **22 streams** (Kairou fresco 4, FSHD 1, TopFlix 1, Pomfy 1,
WatchPlay 1 + 13 do cache); Round 6 s1e1 (`tt10919420:1:1`) = **11
streams** (Seudorama fresco 2, Kairou fresco 3). BB 1x1 repetido
(cache quente) = 22 streams em 13,3 s, Kairou fresco 4. **Artefato da
VM (não regressão):** Pousando no Amor pelo addon (`tt10887210:1:1`)
deu 0 — o Cinemeta não tem meta p/ esse IMDb id (`Cinemeta sem meta
para tt10887210`); o provider direto por TMDB id funciona (prova
acima). O DoramaOnline/TopFilmes via addon na VM dão 0 pelo título
em inglês (sem chave) — no BeamUp a chave está setada.

**Pendente do Davi:** `git pull` + `git push beamup main` e testar no
celular — CdD (TopFilmes: o 302 p/ o MediaFire toca? Kairou: a sessão
passa do IP do BeamUp? o `/api/proxy` exige o cookie no playback?),
Round 6 s1e1 (Seudorama: a legenda embutida aparece?), Pousando no
Amor s1e1 (DoramaOnline: o dublado toca do BeamUp? TopFilmes e
DoramaOnline com o título em PT-BR pela chave do servidor).

## v0.9.0 — TopFlix (topflix.actor, filmes + séries Dublado/Legendado) (2026-12-07)

**Provider novo** (`providers/topflix.js` + `lib/h264.js`, 12º provider):
busca `POST /index.php?do=search` (`do=search`, `story=<título>`) ->
cartão do título (`/filmes/` ou `/series/`, com ano) -> página do
título (`itemId`) -> CDN lido de `/templates/common/localcdn.js`
(`topflixfilm.live`, extraído em runtime) ->
`GET {cdn}/json?id={itemId}&version={0=Dublado,1=Leg}[&season&series]`
-> `video_url` (.m3u8) + `video_subs` (.vtt) + árvore de
temporadas/episódios. **NÃO é o topflix2.cyou encerrado** (fontes
Superflix/WarezCDN, 419) — outro site, mesmo nome; a reversão do
NÃO PODE ("SuperFlixAPI/TopFlix") foi explícita do Davi em
2026-12-07, SÓ para o `topflix.actor`. Sem login, sem WebView, sem
credencial. **Fresco por request** (fora do cache de 10 min, como
WatchPlay/FSHD/FilmeFlix/Pomfy): os segmentos são assinados
(`md5` + `expires`) e expiram em ~3 h. **Stream DIRETA, sem proxy:**
o master volta 200 até sem Referer e com UA padrão, e o segmento 0
volta 200 `video/mp2t` com UA padrão e sem Referer — a assinatura vai
na própria URL, então o player não precisa de headers especiais. A
qualidade é lida do SPS H.264 do 1º segmento (`lib/h264.js`, Range de
64 KB — o master é playlist única, sem variantes; `ffprobe` não
existe no BeamUp) e cai para `Auto` se o parse falhar. Retry nos 502
intermitentes do JSON (BB legendado deu 502 em 3 de 4 tentativas na
investigação). Se as duas versões devolverem o MESMO `video_url` (só
Dublado no título, caso do CdD), sai 1 stream só. Episódio fora da
árvore (ex.: BB 1x8, a T1 só tem 7) devolve [].

**Testes locais (VM, 2026-12-07, cadeia re-provada do zero):**
- CdD (direto, título PT-BR): 1 stream Dublado **720p** (h264
  1324×720 no ffprobe), master 200 `#EXTM3U` 143 KB, **777 segmentos**,
  seg0 200 `video/mp2t` 290 KB com sync `0x47`, em 9,7 s.
- BB 1x1 (direto): 2 streams — Dublado **360p** (640×360, 349 segs)
  + Legendado **720p** (1280×720, 349 segs) com legenda PT `.vtt`
  (200, WEBVTT real), em ~10,7 s.
- BB 1x2 (direto): 2 streams — Dublado 360p + Legendado 720p +
  legenda PT (290 segs).
- Título inexistente: [] sem erro. BB 1x8: [] (fora da árvore).
- **E2E no servidor local (porta 7101):** manifest 0.9.0; BB 1x1 =
  20 streams, com os 2 TopFlix no cartão certo (360p Dublado, 720p
  Legendado + legenda PT, `proxyHeaders` com UA + Referer); CdD via
  addon = 8 streams, TopFlix 0 — **artefato da VM, não regressão:**
  sem `TMDB_API_KEY` o título chega em inglês pelo Cinemeta
  ("City of God") e a busca PT-BR não acha (mesma limitação do
  FilmeFlix/PrimeFlix; com a chave no servidor, funciona).

**Pendente do Davi:** `git pull` + `git push beamup main` e testar no
celular (CdD e BB 1x1 no Nuvio — com a `TMDB_API_KEY` já no servidor,
o CdD tem que aparecer; conferir se a legenda PT do BB legendado
carrega no player).

## v0.8.1 — sufixos .m3u8/.mp4 nas URLs do proxy (fix AOTV) (2026-12-06)

**Motivo:** no celular, Pomfy (BB 1x1, Nuvio) e FSHD-séries tocavam no
Nuvio mas falhavam no AOTV com `ERROR_CODE_PARSING_CONTAINER_UNSUPPORTED`
("None of the available extractors could read the stream"). Checagem ao
vivo: a cadeia inteira pelo proxy estava 200 (master/variante/segmento,
qualquer UA) — o servidor estava certo. A assinatura do erro (extractors
progressivos tentando ler o stream) indica que o player do AOTV decide o
tipo do stream pela extensão da URL e, sem `.m3u8`, tratava a playlist
como arquivo progressivo. O Nuvio fareja o content-type e por isso
tocava.

**Mudança** (`lib/proxy.js`, só URLs + rotas): master/variant saem como
`/proxy/<provider>/hls/master.m3u8` e
`/proxy/<provider>/hls/variant.m3u8`; o MP4 como `/proxy/fshd/mp4.mp4`.
As rotas antigas sem sufixo continuam registradas (compat com URLs já
cacheadas no app). `seg` e `file` não mudam (o HLS busca eles
internamente depois que o master é lido como HLS). Versão 0.8.1 em
`index.js` + `package.json`.

**Testes locais (servidor na porta 7100):** manifest 0.8.1; BB 1x1 = 14
streams (FSHD 1 + Pomfy 1, ambos com `.m3u8` na URL); master FSHD e
Pomfy com sufixo 200 `#EXTM3U` (1415 e 5090 bytes) e sem sufixo 200
(compat); variant `.m3u8` 200 `#EXTM3U` (207029 bytes), sem sufixo 200;
segmento 200 com `0x47`; MP4 (payload do FilmeFlix ao vivo): HEAD
`mp4.mp4` 200 `video/mp4` + `Content-Length` + `Accept-Ranges`, HEAD
sem sufixo 200, Range 0-99 → 206 com `ftypmp42` real. CdD local = 8
(artefatos conhecidos da VM: MovieBox timeout, Kairou 403, FSHD/FilmeFlix
0 com título em inglês sem TMDB_API_KEY).

**Pendente do Davi:** ~~`git pull` + `git push beamup main` e testar no
AOTV (FSHD-séries BB 1x2 primeiro, depois Pomfy BB 1x1).~~ **CONFIRMADO
FUNCIONANDO NO AOTV (2026-12-06 21:32):** a extensão era a causa — a
falha das 21:24 (FSHD + Pomfy, mesmo erro) era o cache de streams do
AOTV com as URLs velhas sem `.m3u8`; com lista fresca, toca. Detalhe
(21:33): BB 1x3 (nunca aberto) TOCA no AOTV; BB 1x1 CONTINUA falhando —
o cache do AOTV segura a lista velha do 1x1 (mesmo comportamento do
Nuvio: sobrevive a reinstalação/limpeza). Filme Homem-Aranha: Um Novo
Dia testado por ele (resultado a confirmar — se tocou, a rota `.mp4`
também está provada no AOTV).

## v0.8.0 — Pomfy (filmes + séries 1080p PT via Byse + proxy HLS) (2026-12-06)

**Provider novo** (`providers/pomfy.js` + `lib/byse.js`, filmes e séries):
`GET pomfy.my/api/watch-sources?id=<tmdb>&tipo=filme|serie[&temporada&episodio]`
-> fonte `kind:"byse"` (o flyfile de mode "choose" é ignorado) ->
fluxo Byse (`lib/byse.js`, reescrita limpa do `pomfy.js` do
Kamirama-Plugin: challenge -> attest ECDSA P-256 -> captcha -> PoW ->
verify -> playback -> decrypt AES-256-GCM) -> master `.m3u8` do CDN
(`edge<N>-<região>-sprintcdn.<id>.com/hls2/...`). O PoW e o decrypt
foram validados contra a referência (`byse-reference/pow_solve.mjs`
e os fixtures `playback_*/decrypted_*`): o PoW limpo dá a mesma
solução mínima que o `Er` (118, 126, 835 em 3 nonces) e o decrypt
reproduz os 2 fixtures. **O HLS passa pelo proxy do addon**
(`/proxy/pomfy/hls/*`, mesma arquitetura do FSHD — `lib/proxy.js`
generalizado por provider, com rota nova `file` p/ legendas
`.vtt/.srt/.ass`): os segmentos exigem UA + Referer e o player do
celular não manda nenhum dos dois (lição do FSHD).

**Dois achados dos testes (não estavam na investigação):**
- O CDN do Pomfy **discrimina por UA no master**: com o UA do cliente
  Android do Byse -> 200 `#EXTM3U`; com o UA de Windows do proxy ->
  404 (e 403 em outra tentativa). Por isso o provider passa o UA do
  cliente (`resolved.userAgent`) nas URLs do proxy (`&ua=`, base64url)
  e o proxy usa ele no upstream (master/variante/seg/file); o FSHD
  não passa nada e fica com o UA fixo (v0.6.0, sem mudança).
- A variante do master do FSHD **não termina em `.m3u8`** (token
  base64 sob `/m3/`): o reescritor do proxy agora reescreve linha
  solta serviável p/ variante (como a v0.6.0 fazia) e só reescreve
  `URI="..."` quando é `.m3u8` (áudio/legenda do Pomfy) — o I-FRAME
  do FSHD continua direto, como na v0.6.0.

**Qualidade/áudio:** CdD = 1080p (o height do master é 1040, 1920x1040
— o label da fonte, "1080p", manda); áudio: pt+en = Dublado, só pt
numa série = Dublado, áudio muxado sem `lang/por` num filme BR =
Original (CdD), só legenda pt = Legendado. A legenda PT do BB 1x1
vem como playlist `.m3u8` dentro do master (não em
`stream.subtitles`): o proxy reescreve a URI p/ variante e os trechos
`.vtt` p/ a rota file (WEBVTT real, em PT, provado).

**Testes locais (PoW dificuldade 12 em todos, 9–192 ms):**
CdD (tmdb 598) = 1 stream Pomfy 1080p Original, URL proxy HLS, 4,9 s;
BB 1x1 = 1 stream 1080p Dublado, 2,1 s; BB 1x2 = 1 stream 1080p
Dublado, 3,5 s; Dexter T2E3 (mode choose) = 1 stream byse 1080p
Dublado (flyfile ignorado), 3,4 s; título sem fonte (tmdb 33764258)
= [] sem erro, 0,4 s. **E2E no servidor local (30/30):** proxy master
Pomfy 200 `#EXTM3U` (4920 bytes, 5 linhas variant reescritas, legenda
PT presente via proxy variant); proxy variant 200 com 348 segmentos
reescritos; proxy seg 200, 1º byte `0x47` (2,5 MB); playlist de
legenda 200 com 344 `.vtt` via proxy file; `.vtt` 200 `text/vtt`
(WEBVTT PT). **Regressão:** FSHD BB 1x1 (master/variant/seg, 436
segmentos, 1º byte `0x47`); addon BB 1x1 = 12 streams (era 11 na
v0.7.0 — +1 Pomfy), Pomfy + FSHD proxy presentes; addon CdD = 8
streams com Pomfy 1080p Original; FilmeFlix CdD (direto, título
PT-BR) = 1 stream proxy mp4; FSHD A Odisseia (direto) = 2 streams
proxy mp4. MovieBox timeout 30 s e Kairou 403 nos dois `/stream`
são artefatos da VM (não regressão); o FilmeFlix não aparece no CdD
via addon na VM porque o título chega em inglês sem TMDB_API_KEY
(limitação conhecida, igual à v0.7.0).

## v0.7.0 — FilmeFlix (filmes via Abyss + proxy) (2026-12-06)

**Provider novo** (`providers/filmeflix.js`, filmes só — séries sem
prova): busca `?s=<titulo>` no `filmeflix.boats` (`filmeflix.space`
redireciona p/ cá, verificado ao vivo), casa título + ano (o resultado
traz `<span class="year">`), lê as `.dooplay_player_option` da página
(`data-post`/`data-nume`/`data-type`, pula o trailer), POST
`admin-ajax.php` (`doo_player_ajax`) -> `embed_url` -> Abyss
(`player.abyssplayer.com/<id>`; VidMoly é ignorado — o `.m3u8` dele
dá 403 nginx no master). O embed do FilmeFlix já É o player Abyss
(diferente do FSHD, não há página intermediária com redirect). O media
decifrado NÃO traz `path`/`url` nas sources — a direta vive no
`fristDatas` (`.fd` em `sssrr.org`); `lib/abyss.js` (`pickAbyssSource`)
agora usa o entry de `fristDatas` do mesmo `res_id` como direta (com
o nome do arquivo `.fd` como seed) quando não há `path`/`url`. O MP4
vai pelo proxy (`lib/proxy.js`, como o FSHD-filmes): legacy primeiro,
senão a direta (`.fd`) com decrypt do 1º bloco. **Teste local:**
CdD (título PT-BR) = 1 stream FilmeFlix 720p Dublado, URL
`/proxy/fshd/mp4?...`; HEAD 200 (`Content-Length: 1465142611`);
Range 0-99 -> 206 com `ftyp` real (legacy 403 da VM -> fallback p/
a `.fd`, decrypt provado). Avatar (título igual em EN/PT) = 1 stream
FilmeFlix 720p Dublado via addon (E2E local, porta 7012), mesmo
resultado no proxy (HEAD 200, Range 0-99 `ftyp`). Título ausente = 0
streams, sem erro; séries = 0 (filmes só). **Artefato da VM (não é
bug):** sem `TMDB_API_KEY` o título vem em inglês do Cinemeta
("City of God") e a busca do FilmeFlix não acha nada — no BeamUp a
chave está setada e o título chega em PT-BR (mesma limitação conhecida
do PrimeFlix, ver `lib/meta.js`). Regressão: manifest 0.7.0; BB 1x1 =
12 (FSHD proxy presente, FilmeFlix 0); A Odisseia = 12 (FSHD proxy 2,
BRFlix 7); MovieBox com timeout de 30 s nas 3 rodadas (artefato da VM).
**Pendente:** playback no celular do Davi (CdD no Nuvio — o FilmeFlix
tem que aparecer e tocar; o GET completo do filme só se prova no
BeamUp/celular, como na v0.6.0).

## v0.5.2 — Filmes do FSHD: rota legacy primeiro (2026-12-06)

**Bug do celular:** A Odisseia falhava nos dois players — AOTV
`ERROR_CODE_PARSING_CONTAINER_UNSUPPORTED`, Nuvio "conteúdo inválido".
Causa: o provider devolvia a URL **direta** do Abyss, cujos primeiros
64 KB são cifrados (AES-CTR) — o player recebe lixo onde devia estar o
`ftyp`. Fix em `lib/abyss.js` (`buildAbyssMediaUrl`): tentar a rota
**legacy** (`https://<dominio>/sora/<size>/<token>`) primeiro, sempre
que computável (`domains` + `sub` + `res_id` + `size` + `md5_id` +
`slug`); a direta fica só como fallback. A legacy serve o MP4 puro,
sem cifra no 1º bloco (probe no BeamUp 2026-12-06: 206, `ftyp` cru).
Versão `0.5.2`. **Teste local:** A Odisseia Dublado e Legendado agora
saem como `legacy-sora` (`https://zo92nqf4y28.sssrr.org/sora/1970628243/...`
e `https://sj1ahp5h20.sssrr.org/sora/1950120760/...`); o fetch da legacy
**da VM dá 403** (artefato conhecido — o probe já provou 206 + `ftyp`
cru a partir do BeamUp), então o `ftyp` cru só será confirmado pelo
teste no celular. Regressão: BB 1x1 = 12 (URL do FSHD limpa, sem `\`),
CdD = 7; A Odisseia total 5 nesta rodada (MovieBox e BRFlix com timeout
de 30 s da VM + Kairou 403 — artefatos conhecidos, fora da mudança;
o FSHD devolveu os 2 streams). **Ressalva:** no AOTV a legacy ainda
pode falhar se o `proxyHeaders` (UA + Referer) for ignorado — se falhar
só no AOTV, o próximo passo é o proxy com decrypt, não outra troca
de rota.

## v0.5.1 — FSHD séries: URL do master sem a barra invertida (2026-12-06)

**Bug do celular:** no Nuvio, BB 1x1 (FSHD) falhava com `loading failed /
tcp: Failed to resolve hostname 112234152.xyz%5C`. Causa: o packer do
player traz a URL do `videoUrl` com `\/` escapado (às vezes `\\/`), e o
`extractMasterPath` só removia uma barra — a URL devolvida era
`https://112234152.xyz\/hls\/<vhash>\/master.txt`. O `fetch` do Node
normaliza `\` p/ `/` e a validação passava (200, `#EXTM3U`, 436
segmentos), mas o player do celular resolve o host como
`112234152.xyz\` e o DNS falha. Fix em `providers/fshd.js`: colapsar
`\\+/` p/ `/` no unpack e re-serializar a URL com `new URL()` (nenhuma
`\` sobrevive). URL devolvida agora:
`https://112234152.xyz/hls/364327110ed4b7533a36a73ce45755d4/master.txt`,
master 200, variante limpa (sem `\`). Versão `0.5.1`. Os filmes via
Abyss continuam com o problema do 1º bloco cifrado (ver abaixo) —
o fix do filme ainda aguarda a decisão do Davi (rota legacy × proxy).

## v0.5.0 — FSHD (séries + filmes) (2026-12-06, VM, sem TMDB_API_KEY)

Provider novo, aprovado pelo Davi. `providers/fshd.js` + `lib/abyss.js`
(decrypt copiado do probe `/_probe-abyss`, commit `4ea8d23` — AES-256-CTR,
chave = MD5-hex de `{user_id}:{slug}:{md5_id}`). Séries: FSHD HLS 720p
(`master.txt`, 1 variante); filmes: Abyss MP4 720p, rota direta (legacy
como fallback), com legenda `.srt` em PT quando o redirect traz `?sub=`.
O FSHD resolve por IMDb id (chega no 5º argumento, `info.imdbId`) e é
resolvido **fresco a cada request, fora do cache de 10 min** (mesmo padrão
do WatchPlay — o `video_url` é token de vida curta). Sem login, sem
captcha, sem WebView, sem credencial, sem host hardcodado. Versão `0.5.0`.

### Resultados (servidor local, porta 7105)

| Pedido | Tempo | Total | FSHD |
|---|---|---|---|
| `GET /manifest.json` | ~0,01 s | — | v0.5.0, `org.ivadz.kingcine` |
| BB 1x1 (`tt0903747:1:1`) | 33,88 s | **12** | 1 × 720p Dublado, HLS |
| A Odisseia (`tt33764258`) | 35,58 s | **12** | 2 × 720p (Dublado + Legendado), MP4 direto + legenda PT |
| CdD (`tt0317248`) | 32,78 s | 7 | 0 (404 no FSHD — correto, sem erro) |
| BB 1x1 repetido (cache quente) | 4,09 s | 12 | 1 × 720p Dublado (fresco, fora do cache) |

Os ~33–35 s da 1ª vez são o teto do timeout de 30 s do MovieBox na VM
(artefato conhecido); o FSHD em si resolve em 1,3–4,9 s.

### Provas ponta a ponta (VM, fora do addon)

- **BB 1x1:** master `https://112234152.xyz/hls/<vhash>/master.txt` →
  HTTP 200, `#EXTM3U`, variante 1280x720 → variante com **436 segmentos** →
  segmento 200, `video/MP2T`, 1.020.088 bytes. Cadeia completa provada.
- **A Odisseia:** Dublado e Legendado, ambos HTTP **206**, 65.536 bytes,
  `application/octet-stream`, **MP4 válido após o decrypt do 1º bloco**
  (seed = nome do arquivo). URLs diretas em `*.sssrr.org`.
- **CdD:** 0 streams do FSHD, sem erro (o título dá 404 no FSHD).
- **Sem `imdbId`:** `[]` (o provider não resolve sem IMDb id).

### Exemplo real do cartão (BB 1x1, FSHD)

```
👑 King Cine
720p
🎬 Breaking Bad (2008)
T01•E01
🎞️ Série · Dublado
⚡ Servidor: FSHD
```

Headers: `User-Agent` de navegador + `Referer` da página do player
(`https://112234152.xyz/player/index.php?data=...` para séries;
`https://abyssplayer.com/...` para filmes).

### Regressão

- BB 1x1: 11 → **12** (+1 FSHD, nada caiu). CdD: 7 → **7** (igual à
  v0.4.0). Ordem Dublado → Legendado mantida. Landing `/` intacta.

### Pendente de teste no servidor/celular

- Playback no celular do Davi: só ele prova que o HLS das séries e o
  MP4 dos filmes tocam no Nuvio (Referer nos segmentos + áudio dublado
  PT-BR de verdade) e que a legenda `.srt` aparece.
- O FilmeFlix fica **NA FILA** (depois do FSHD) — não implementado aqui.


## Rebrand King Cine — v0.2.0 (2026-12-06, local — a subir ao GitHub, deploy pelo Davi)

Nome novo **King Cine**, `id` novo **`org.ivadz.kingcine`** (era
`org.ivadz.nuvio-pilot` — troca aprovada pelo Davi: o protótipo nunca foi
publicado e só ele tinha instalado). **Quem tinha o piloto instalado
precisa reinstalar o addon pela URL do manifest.** Logo nova
(`logo.png`, 512x512, coroa dourada + claquete + "KING CINE", texto
legível) e `logo` no manifest apontando para
`https://raw.githubusercontent.com/Ivadzf/ivadz-piloto/main/logo.png`.
**WatchPlay NÃO entrou** (decisão do Davi: "ainda não porta") — só os 3
providers: VenoPlay, MovieBox, PrimeFlix. Formatador de streams em 3
linhas (`lib/streams.js`), só com dados que já existem.

### Resultados (servidor local, porta 7000, sem TMDB_API_KEY)

- **Manifest:** HTTP **200** em 0,009 s —
  `{"id":"org.ivadz.kingcine","version":"0.2.0","name":"King Cine",
  "description":"King Cine — filmes e séries em PT-BR, dublado e
  legendado, com fontes de qualidade, direto no Nuvio e no Stremio.",
  "logo":"https://raw.githubusercontent.com/Ivadzf/ivadz-piloto/main/logo.png",
  "resources":["stream"],"types":["movie","series"],"idPrefixes":["tt"],"catalogs":[]}`.
- **CdD** (`/stream/movie/tt0317248.json`): HTTP **200** · 30,61 s ·
  **0 streams** — artefatos conhecidos da VM, sem mudança: PrimeFlix 0
  (título em inglês), VenoPlay 0 em 11,44 s (`mgeb.lat` inalcançável),
  MovieBox timeout de 30 s (403 de região). No celular o MovieBox tocou.
- **BB 1x1** (`/stream/series/tt0903747:1:1.json`): HTTP **200** · 30,76 s ·
  **1 stream — PrimeFlix 720p · Dublado**, com o título formatado em 3
  linhas, ao vivo:
  ```
  PrimeFlix · 720p
  🎬 Breaking Bad (2008) — 1x1
  🎞️ Série · Dublado
  ```
  (mesmo `v_id` 2797 dos testes anteriores; VenoPlay 0 em 11,50 s,
  MovieBox timeout de 30 s — mesmos artefatos da VM.)
- **Formato de filme** (sem stream real na VM para CdD, verificado com
  chamada direta a `toStremioStream`):
  ```
  MovieBox · 1080p
  🎬 City of God (2004)
  🎞️ Filme · Dublado
  ```
- `name` da stream continua sendo o nome do provider (o que o Nuvio usa
  no cartão). Nada inventado: sem tamanho, sem servidor com nome próprio,
  sem codec.

### O que falta

1. Subir ao GitHub (`Ivadzf/ivadz-piloto` — `index.js`, `lib/streams.js`,
   `package.json`, `README.md`, `TESTE.md` + `logo.png`, que é binário e
   pode não subir pelo snapshot).
2. No Termux do Davi: `git pull origin main` + `git push beamup main`.
3. No Nuvio/Stremio: **remover o addon piloto antigo e instalar o King
   Cine** pela URL do manifest (id novo = addon diferente).
4. Testar no celular: CdD e BB 1x1, confirmar o cartão em 3 linhas e a
   logo do King Cine.

## WatchPlay — provider novo, testado SÓ LOCAL, NÃO entrou na v0.2.0 (arquivado)

> **SUPERSEDED 2026-12-06:** o Davi decidiu "ainda não porta" — o WatchPlay
> NÃO está no `index.js` nem no deploy. A v0.2.0 é o rebrand King Cine com
> os 3 providers (VenoPlay, MovieBox, PrimeFlix). O texto abaixo fica como
> registro do teste local feito na época, não como estado atual do código.

Implementação seguindo `WATCHPLAY-INVESTIGACAO.md`: novo `providers/watchplay.js`
(`getStreams` busca a página do título em `v2.watchplay.shop` por IMDb id e
extrai a URL assinada do `createMyPlayer` + o áudio de `window.MyPlayerAudio`),
registrado no `index.js` DEPOIS dos 3 atuais (fallback) e manifest em `0.2.0`
(descrição agora inclui o WatchPlay).

**Mitigação do cache (ressalva §6 item 1 do relatório):** o WatchPlay NÃO
entra no cache compartilhado de 10 min. O `index.js` guarda no cache só as
streams dos 3 providers estáveis + um contexto `wp` (tmdbId, mediaType,
season, episode, imdbId); em todo request — com ou sem cache — o WatchPlay
é re-resolvido fresco (`resolveWatchPlayFresh`, ~1,5 s) e somado ao resto.
O `at` original do cache é mantido. Se o re-resolve falhar, as streams
antigas dele são descartadas (URL guardada = 403), as dos outros ficam.

**Correção ao relatório:** o token NÃO é gerado novo a cada load da página,
como o §3 afirmava. A página tem `Cache-Control: s-maxage=45` e 3 loads
com 3 s de intervalo devolveram md5 e expires idênticos (`cf-cache-status:
HIT`, `Age: 20`). A mitigação continua válida — re-resolver por request
entrega um token gerado há no máximo 45 s, com ~555 s de vida útil restante
— mas o "fresco" significa "gerado nos últimos 45 s", não "gerado agora".

**Caveat do ambiente (não é bug do código):** nesta sessão da VM o egress
cancelou o `fetch` do Node para `v3-cinemeta.strem.io` e `primeflix.sh`
("Request was cancelled", `backgroundEgressRestrictions`), enquanto o curl
para os mesmos hosts dá 200 e o fetch para `watchplay.shop` funciona.
Por isso os testes de servidor abaixo rodaram com um harness local
(`/tmp`, apagado depois) que "stubava" SÓ o fetch do Cinemeta, devolvendo
exatamente o que o Cinemeta real devolve para esses títulos (conferido com
curl: CdD moviedb_id 598, BB 1396). Providers, cache e WatchPlay usaram o
fetch real. O PrimeFlix voltou 0 streams nesses testes por causa desse
bloqueio do egress — não por falha do provider.

### Resultados

- **Manifest:** HTTP **200** em 0,023 s, versão **0.2.0**.
- **Provider direto (Node, sem servidor):**
  - CdD (`tt0317248`): **1 stream, 720p · Dublado, em 1.342 ms** — URL
    `https://vid7102402.hclod.qzz.io/st/_s3_/v01/598/playlist.m3u8?md5=…&expires=…`,
    headers `User-Agent` Chrome + `Referer: https://v2.watchplay.shop/movie/tt0317248`.
  - BB 1x1 (`tt0903747:1:1`): **1 stream, 720p · Dublado, em 967 ms**.
  - Título inexistente (`tt0000001`): **`[]` em 771 ms** (HTTP 404 da página).
  - Sem `imdbId` no info: **`[]` em 0 ms**.
- **Servidor local (porta 7001, harness):**
  - CdD (`/stream/movie/tt0317248.json`): HTTP **200** · total **30,01 s**
    (o total é o timeout de 30 s do MovieBox na VM, artefato conhecido) ·
    **1 stream — WatchPlay 720p · Dublado**, WatchPlay em 2.578 ms.
    PrimeFlix 0 (bloqueio do egress, ver caveat); VenoPlay 0 em 11.914 ms.
  - BB 1x1 (`/stream/series/tt0903747:1:1.json`): HTTP **200** · total
    **30,01 s** · **1 stream — WatchPlay 720p · Dublado**, WatchPlay em 2.604 ms.
  - Título inexistente (`/stream/movie/tt0000001.json`): HTTP **200** ·
    0,003 s · **`{"streams":[]}`** — o addon não quebra.
- **Cache / frescor (o teste que decide a mitigação):** repetir CdD com o
  cache quente levou **~1,1–1,4 s** (só o re-resolve do WatchPlay) e devolveu
  1 stream. Duas chamadas com 61 s de intervalo: a 1ª entregou URL com
  **601 s de validade restante** e a 2ª entregou URL NOVA, também com
  **601 s restantes** — ou seja, nenhuma URL expirada sai do cache. (Duas
  chamadas com 2 s de intervalo deram o mesmo `expires` — efeito do cache
  de 45 s do CDN, ver correção acima.)
- **Não testado aqui:** playback no celular do Davi (Referer nos segmentos
  + áudio dublado de verdade) — é o passo que decide se o port vale.

### O que falta para o Davi aprovar (arquivado — decisão 2026-12-06: não portar ainda)

Nada a subir: o WatchPlay não entra na v0.2.0. Quando o Davi aprovar, os
passos seriam: subir ao GitHub (`Ivadzf/ivadz-piloto`, arquivos
`providers/watchplay.js`, `index.js`, `TESTE.md`); no Termux dele:
`git pull origin main` + `git push beamup main`; testar no celular: CdD e
BB 1x1 no Nuvio, confirmar que o stream do WatchPlay toca e que o áudio é
dublado PT-BR.


## Correção 2026-12-06 — BeamUp antigo morreu, deploy é na Baby BeamUp

- `beamup.stremio.com` não resolve DNS (confirmado no navegador em nuvem,
  `DNS_PROBE_STARTED`) e `*.beamup.dev` também não. As URLs antigas do
  README foram corrigidas.
- Baby BeamUp confirmada: painel https://baby-beamup.club (HTTP 200, "BeamUp
  Dev Panel - Log In", login com GitHub), deployer SSH `a.baby-beamup.club`
  (porta 22 responde, `ssh-keyscan` OK), addons vivos em
  `<hash12>-<nome>.baby-beamup.club` (ex.: WebStreamr, Orion). Fluxo de
  deploy verificado no workflow do WebStreamr: remote
  `dokku@a.baby-beamup.club:<hash12>/<app>`, `git push beamup main`,
  `beamup-host.json` com o domínio público, env vars via
  `ssh dokku@<host> config:set <hash>/<app> VAR=...`.
- Hash do Davi confirmado: `echo ivadzf | shasum -a 256 | cut -c1-12` =
  `cf2d369ae40b`. **Correção 2026-12-06:** o hash usado antes era o sha256
  de `Ivadzf` (com maiúscula), errado — o script beamup (`cli/beamup`,
  linha 114) faz `tolower` no username antes de calcular o hash, então o
  certo é o sha256 de `ivadzf` (minúsculo). Foi por isso que o primeiro
  `git push beamup main` falhou com "Could not read from remote
  repository": o remote apontava para um app que não existe. URL esperada:
  `https://cf2d369ae40b-ivadz-piloto.baby-beamup.club/manifest.json`
  — curl em 2026-12-06 devolveu 000 (ainda não deployado, esperado).
- **Bloqueio do deploy: o Davi tinha ZERO chaves SSH públicas no GitHub**
  (`api.github.com/users/Ivadzf/keys` vazio em 2026-12-06). O push ao
  Dokku só autentica com uma chave cuja pública esteja no GitHub dele —
  sem ela, nem o sync nem o push funcionam. O passo a passo para ele criar
  a chave no Termux está no README. O deploy NÃO foi feito a partir da VM
  (não há chave privada dele aqui, e não deve haver).

Ambiente: Node v24.22.1, sem `TMDB_API_KEY` (só Cinemeta), servidor local na
porta 7000. Nenhum teste foi feito no celular — reteste no celular pendente.

## Reteste 2026-12-06 — timeout 30s (preparação do deploy BeamUp)

`PROVIDER_TIMEOUT_MS` subiu de 8000 p/ 30000 em `index.js`. Motivo: 8s
cortava o VenoPlay (~11s) e o MovieBox (60–86s na VM); 30s dá chance real
sem esperar para sempre. O pedido total passa a levar até ~31s no pior caso
— mais um motivo de o deploy ser BeamUp (processo longo) e não Vercel Hobby
(~10s por função).

- **Manifest:** HTTP **200**, 0,046 s.
- **Breaking Bad 1x1** (`/stream/series/tt0903747:1:1.json`): HTTP **200** ·
  tempo total **30,98 s** · **1 stream — PrimeFlix, 720p · Dublado**
  (mesmo `v_id` 2797 de antes).
  - PrimeFlix: 1 stream em 4,89 s.
  - VenoPlay: 0 streams em 11,31 s — agora **completa** em vez de estourar
    o timeout: o embed `mgeb.lat` continua inalcançável da VM (HTTP 000).
  - MovieBox: falhou em 30,00 s — timeout de 30000ms (na VM o fluxo
    completo leva 61–86 s por 403 de região; reteste no celular pendente).
- Cache não retestado nesta rodada (nada mudou no cache de 10 min).

## Teste 0 — manifest

```bash
curl http://localhost:7000/manifest.json
```

- HTTP **200**, instantâneo.
- Devolve `{"id":"org.ivadz.nuvio-pilot","version":"0.1.0","name":"Ivadz Piloto",
  "resources":["stream"],"types":["movie","series"],"idPrefixes":["tt"],"catalogs":[]}`.

## Teste 1 — filme: Cidade de Deus

```bash
curl http://localhost:7000/stream/movie/tt0317248.json
```

- HTTP **200** · tempo total **8,69 s** · **0 streams**.
- Meta resolvida: `tmdb=598, titulo="City of God", ano=2004, fonte=cinemeta`.
- Por provider (log do servidor):
  - **PrimeFlix: 0 streams em 7,72 s** (completou, não foi timeout).
  - **VenoPlay: falhou em 8,00 s — timeout de 8000ms.**
  - **MovieBox: falhou em 8,00 s — timeout de 8000ms.**

## Teste 2 — série: Breaking Bad 1x1

```bash
curl http://localhost:7000/stream/series/tt0903747:1:1.json
```

- HTTP **200** · tempo total **8,73 s** · **1 stream**.
- Meta resolvida: `tmdb=1396, titulo="Breaking Bad", ano=2008, fonte=cinemeta`.
- Stream: **PrimeFlix — 720p · Dublado** — URL `https://primeflix.sh/vvv?id=2797&season=1&episode=1&mobile=1&get=video…`
  (URL `/vvv` do próprio site, sem token), com `proxyHeaders.request: Referer`.
  É o mesmo `v_id` 2797 validado no plugin em 2026-11-09.
- Por provider:
  - **PrimeFlix: 1 stream em 4,34 s.**
  - **VenoPlay: falhou em 8,00 s — timeout de 8000ms.**
  - **MovieBox: falhou em 8,00 s — timeout de 8000ms.**

## Teste 3 — cache (repetir o Teste 2)

- HTTP **200** · tempo total **0,003 s** · **1 stream** (PrimeFlix, 720p Dublado).
- Log: `[stream] series:tt0903747:1:1: cache (1 streams)`. Cache de 10 min OK.

## Diagnóstico (chamadas diretas aos providers, fora do timeout de 8s)

Para separar "lento" de "bloqueado", cada provider foi chamado direto em Node:

| Provider | Direto na VM | Causa |
|---|---|---|
| PrimeFlix, busca "City of God" | 1,3 s — devolve títulos sem relação (Motor City, Murder in Music City, Is God Is); nenhum passa no score ≥ 60 | **Limitação do modo Cinemeta-only**: o título vem em inglês e o site é PT-BR. A busca por "Cidade de Deus" (1,3 s) devolve o título certo em 1º lugar — com `TMDB_API_KEY`, o PrimeFlix acharia o filme |
| PrimeFlix, busca "Breaking Bad" | 0,5 s — 1º resultado correto | OK — por isso o Teste 2 funcionou |
| VenoPlay filme 598 | 10,6 s → `[]` | `mgeb.lat/embed/598`: **HTTP 000 em 11,2 s** (conexão falha/timeout da VM). O embed nem carrega — falha de rede da VM, não "sem fontes". Na validação de 2026-11-09 o mesmo embed funcionou no navegador |
| VenoPlay série 1396 1x1 | 10,9 s → `[]` | Idem: `mgeb.lat/embed/1396/1/1` → HTTP 000 em 11,2 s |
| MovieBox filme 598 | **86,0 s → `[]`** (completou, sem timeout) | **Falha esperada da VM, 403 de região**: o fluxo inteiro roda (token, busca nos 2 títulos, detalhe, H5, play-info) e volta vazio — igual ao teste Node do plugin (0 fontes na VM, tocou no celular do Davi). Reteste no celular pendente |
| MovieBox série 1396 1x1 | **61,5 s → `[]`** | Idem, falha esperada da VM |

## O que funciona

- Manifest, roteamento `/stream`, resolução via Cinemeta (`moviedb_id`,
  título, ano, runtime) e cache de 10 min.
- PrimeFlix de ponta a ponta no addon, com Referer em
  `behaviorHints.proxyHeaders.request` — 1 stream real em BB 1x1.
- Isolamento de falhas: cada provider que falha/timeout devolve `[]` sem
  derrubar os outros nem o handler (os 3 testes deram HTTP 200).

## O que falhou e por quê (nada mascarado)

1. **MovieBox: 0 fontes nos 2 testes — falha esperada da VM (403 de região).**
   Não é bug do addon: a chamada direta, com 90 s de orçamento, completa em
   61–86 s e volta vazia. No celular do Davi o mesmo provider tocou.
2. **VenoPlay: 0 fontes nos 2 testes — `mgeb.lat` inalcançável da VM**
   (HTTP 000, ~11 s). Também é falha de rede da VM; reteste no celular
   pendente.
3. **PrimeFlix em Cidade de Deus: 0 fontes — título em inglês.**
   Sem `TMDB_API_KEY`, o addon busca "City of God" e o site PT-BR não acha.
   Com a chave, buscaria "Cidade de Deus".

## Achado principal: o timeout de 8s é curto demais

- VenoPlay precisa de ~11 s **só para falhar** (o embed demora e cai).
- MovieBox precisa de 60–90 s por pedido no fluxo completo (mesmo quando
  funciona, são muitas chamadas em sequência: token, busca, detalhe, H5 por
  dublagem, play-info, duração dos MP4).
- Ou seja: com 8 s, VenoPlay e MovieBox quase nunca vão aparecer na resposta,
  mesmo quando o servidor deles está acessível. O timeout é uma constante só
  (`PROVIDER_TIMEOUT_MS`, em `index.js`) — subir p/ 30–60 s por provider é
  trivial, mas o total por pedido passa de 15 s.
- Consequência p/ deploy: o plano Hobby da Vercel (~10 s por função) **não
  serve** p/ esse piloto com esses timeouts — o pedido morreria antes de
  responder. BeamUp (processo longo, sem teto de 10 s) é o deploy que faz
  sentido; ver README.

---

## v0.3.0 — formatador novo, landing, Tier 1 (2026-12-06, VM, sem TMDB_API_KEY)

Mudanças: `name` da stream virou `👑 King Cine` (antes: nome do provider);
`title` em 5 linhas — qualidade / `🎬 título (ano)` / `T01•E01` (só séries)
 / `🎞️ Filme|Série · áudio` / `⚡ Servidor: <fonte>`; landing em `/` e
`/configure` (logo, link do manifest p/ copiar, botão "Instalar no
Stremio"); VenoPlay removido; Tier 1 portado (BRFlix, Kairou, CineAgora,
EmbedMovies, RedeFlix). Versão `0.3.0`, `cheerio-without-node-native`
0.20.2 adicionado ao `package.json` (CineAgora precisa dele).

Servidor local em `http://localhost:7100` (`PORT=7100 node index.js`).

| Rota | Resultado |
|---|---|
| `GET /manifest.json` | 200 em ~0,01 s — `org.ivadz.kingcine` v0.3.0, King Cine, logo |
| `GET /` (landing) | 200, 3.361 bytes — logo, LINK DO MANIFEST, botão "Instalar no Stremio", marcadores Filmes/Séries Dubladas/Alta Qualidade |
| `GET /configure` | 200 — mesma landing |

### Streams — Cidade de Deus (`movie/tt0317248`, tmdb 598), BB 1x1 (`series/tt0903747:1:1`, tmdb 1396), Daredevil 1x1 (`series/tt3322312:1:1`, tmdb 61889)

Cada pedido levou ~30,6 s (o teto é o timeout de 30 s do MovieBox na VM —
artefato conhecido, não do código novo). Todos deram HTTP 200.

| Título | Total | Por provider (streams / tempo) |
|---|---|---|
| CdD | **6** | BRFlix 5 / 5,8 s (720p, 3 Dublado + 2 Legendado); EmbedMovies 1 / 15,1 s (720p Dublado); CineAgora 0 (busca não acha o filme — correto); Kairou 0 (403 da VM); RedeFlix 0 (domínio morto na VM, ver abaixo); PrimeFlix 0 (título em inglês); MovieBox timeout 30 s (403 de região, VM) |
| BB 1x1 | **10** | BRFlix 7 / 7,5 s; EmbedMovies 1 / 7,7 s; PrimeFlix 1 / 9,9 s (720p Dublado); CineAgora 1 / 15,2 s (720p Dublado); Kairou 0 (403 da VM); RedeFlix 0; MovieBox timeout 30 s |
| Daredevil 1x1 | **9** | BRFlix 8 / 11,2 s (1080p + 720p); EmbedMovies 1 / 8,5 s; demais 0; MovieBox timeout 30 s |

### Exemplo real do cartão novo (BB 1x1, PrimeFlix)

```
👑 King Cine
720p
🎬 Breaking Bad (2008)
T01•E01
🎞️ Série · Dublado
⚡ Servidor: PrimeFlix
```

Correção durante o teste: o BRFlix devolvia o áudio como `"Dublado 720p"`
e o cartão saía `"Série · Dublado 720p"` — `lib/streams.js` agora tira o
sufixo de qualidade do áudio (a qualidade já está na linha 1). Confirmado
por teste unitário (`Dublado`, `Russian Dub` limpos).

### O que cada Tier 1 devolveu (resumo)

- **BRFlix — FUNCIONA sem chave.** 5–8 streams 720p/1080p por título,
  Dublado + Legendado. 1ª chamada de BB 1x1 deu 403 intermitente, as
  seguintes 200 (flaky do site).
- **Kairou — 0 na VM (403).** Chega ao `/api/extract` e leva 403 do
  datacenter; em 2026-11-08 funcionava da VM. Só o teste no BeamUp diz.
- **CineAgora — FUNCIONA com infoOverride, sem chave.** BB 1x1: 1 stream
  720p Dublado. CdD: 0 correto (a busca do site não tem o filme).
- **EmbedMovies — FUNCIONA.** 1 stream 720p por título (WatchPlay p/
  filme, embedplayer2 p/ série).
- **RedeFlix — 0 na VM (domínio morto).** O provider aponta p/
  `redeflixapi.store`, que redireciona p/ `.cfd` → `.my`, e o `.my` não
  responde da VM (HTTP 000). A URL NÃO foi alterada no arquivo ofuscado —
  falta confirmar o host novo no servidor (ou no celular) antes de trocar.

### Pendente de teste no servidor/celular

- Kairou (403 na VM) e RedeFlix (domínio morto na VM) — os dois podem
  passar no BeamUp, como o MovieBox passou.
- MovieBox continua timeout na VM (403 de região) e tocou no celular.
- Título em inglês no cartão sem TMDB_API_KEY (Cinemeta) — com a chave já
  definida no servidor pelo Davi (`config:set`), o título chega em PT-BR.

## v0.4.0 — WatchPlay (2026-12-06, VM, sem TMDB_API_KEY)

Provider novo, aprovado pelo Davi: `providers/watchplay.js` — busca a
página do título em `v2.watchplay.shop` (filme `/movie/<tmdbId>`, série
`/tvshow/<tmdbId>/<s>/<e>/`), extrai a URL assinada fresca do HTML
(`createMyPlayer({..., url: "...playlist.m3u8?md5=...&expires=..."})`) e
o áudio (`window.MyPlayerAudio="Dublado"`). 1 stream 720p Dublado por
título, por último na ordem (fallback). Nada do KingVod foi copiado —
só o site público. Sem credencial embutida.

**Cache:** o WatchPlay NÃO entra no cache compartilhado de 10 min —
a URL assinada expira em 10 min. Ele é re-resolvido fresco a cada
request (o cache guarda `tmdbId`/`display` junto com as streams, para o
acerto de cache não precisar resolver o meta de novo). O resto dos
providers continua no cache normal.

### Resultados (servidor local, porta 7001)

| Pedido | Tempo | Total | WatchPlay |
|---|---|---|---|
| `GET /manifest.json` | ~0,01 s | — | v0.4.0, `org.ivadz.kingcine` |
| `GET /` (landing) | — | 200 | intacta |
| CdD (`tt0317248`) | 32,55 s | 7 | 1 × 720p Dublado, URL fresca |
| BB 1x1 (`tt0903747:1:1`) | 32,18 s | 11 | 1 × 720p Dublado, URL fresca |
| CdD repetido (cache quente) | 0,72 s | 7 | URL NOVA (md5 e expires diferentes da 1ª vez) |
| Título inexistente (`tt0000001`) | 0,62 s | 0 | sem WatchPlay, sem erro |
| `getStreams(99999999, 'movie')` direto | 1,60 s | 0 | 404 do site → `[]` |

O tempo de ~32 s na 1ª vez é o teto do timeout de 30 s do MovieBox na
VM (artefato conhecido); o WatchPlay em si resolve em ~0,7–1,5 s.

### Exemplo real do cartão novo (CdD, WatchPlay)

```
👑 King Cine
720p
🎬 City of God (2004)
🎞️ Filme · Dublado
⚡ Servidor: WatchPlay
```

Headers da stream: `User-Agent` de navegador + `Referer:
https://v2.watchplay.shop/movie/598` em `behaviorHints.proxyHeaders`.

### Pendente de teste no servidor/celular

- Playback no celular do Davi: só ele prova que o vídeo toca (o
  Referer precisa chegar aos segmentos no ExoPlayer) e que o áudio é
  dublado PT-BR.
- CdD no teste local: BRFlix 5 + EmbedMovies 1 + WatchPlay 1 = 7
  (MovieBox timeout na VM, Kairou 403, RedeFlix 0, PrimeFlix 0 por
  título em inglês, CineAgora 0 correto).
- BB 1x1 no teste local: PrimeFlix 1 + BRFlix 7 + CineAgora 1 +
  EmbedMovies 1 + WatchPlay 1 = 11 (MovieBox timeout, Kairou 403,
  RedeFlix 0).

## v0.4.1 — fix do erro do AOTV (BRFlix sem UA) + dublado primeiro (2026-12-06, VM, sem TMDB_API_KEY)

**O erro (Davi, no celular):** Dexter: Resurrection T2E3, fonte dublada
falhou no AOTV com `ERROR_CODE_PARSING_MANIFEST_MALFORMED — Input does
not start with the #EXTM3U header`. Reproduzido na VM contra o addon no
ar (v0.4.0): as URLs `.m3u8` do BRFlix (`brflix.lat/dynamic-proxy/...`)
devolvem **HTTP 403 + página HTML "Attention Required! | Cloudflare"**
quando pedidas sem User-Agent (curl sem UA) — o player recebe HTML onde
esperava `#EXTM3U`. A mesma URL com UA de navegador devolve **HTTP 200
+ `#EXTM3U` válido (15.297 bytes)**. Causa raiz: o BRFlix não mandava
`behaviorHints.proxyHeaders`, então o player buscava com o UA padrão do
ExoPlayer e o Cloudflare bloqueava.

**Correção:**
- `providers/brflix.js`: TODA stream sai com `User-Agent` de navegador
  (`Mozilla/5.0 (Linux; Android 15; Pixel 9) ... Chrome/154.0.0.0 Mobile
  Safari/537.36`, o mesmo do MovieBox H5) + `Referer: https://brflix.lat/`.
  Headers do candidate, se houver, entram por cima sem nunca tirar o UA.
- `providers/kairou.js`: streams ganham `'User-Agent': UA` junto com o
  Referer que já tinham (só Referer, sem UA, antes).
- `lib/streams.js`: fallback central — qualquer stream sem headers ganha
  o UA de navegador em `proxyHeaders` (cobre RedeFlix e qualquer outro
  que venha sem headers; MovieBox, PrimeFlix, CineAgora, EmbedMovies e
  WatchPlay já mandavam UA próprio e não mudaram). Toda stream agora sai
  com `proxyHeaders`, sem exceção.
- Auditoria (Dexter T2E3, antes do fix): BRFlix 4 streams sem
  `proxyHeaders`; EmbedMovies e WatchPlay com UA — confirmado no log
  local da v0.4.0.

**Ordenação (ideia do Davi):** `lib/streams.js` exporta `audioRank` +
`sortStreamsByAudio`; `index.js` ordena o resultado final a cada
request: **1º Dublado, 2º Legendado, 3º Original, 4º outros idiomas**
("Hindi Dub"/"Russian Dub" vão para o fim — "Dub" sozinho não conta
como Dublado). Dentro de cada grupo a ordem atual é mantida (sort
estável). A ordenação acontece na saída — não toca no cache nem no
formato do cartão.

### Resultados (servidor local, porta 7000)

| Pedido | Tempo | Total | Ordem / headers |
|---|---|---|---|
| Dexter T2E3 (`tt33043892:2:3`) | 32,08 s | 6 | BRFlix Dub, BRFlix Dub, EmbedMovies Dub, WatchPlay Dub, BRFlix Leg, BRFlix Leg — todas com UA |
| Dexter T2E3 repetido (cache quente) | 1,26 s | 6 | mesma ordem; WatchPlay fresco |
| BB 1x1 (`tt0903747:1:1`) | 32,10 s | 4 | PrimeFlix Dub, CineAgora Dub, EmbedMovies Dub, WatchPlay Dub — todas com `proxyHeaders` |
| `audioRank` unitário | — | — | Dublado 0, Legendado 1, Original Audio 2, Hindi Dub 3, Russian Dub 3 — OK; ordem mista sai Dublado, Dublado, Legendado, Original, Hindi Dub |

### Teste de confirmação do BRFlix (URL real do Dexter T2E3)

- `brflix.getStreams(259909, 'tv', 2, 3)` direto: 4 streams em 1,8 s,
  todas com UA + Referer em `proxyHeaders`.
- `curl` sem UA na URL `.m3u8`: **HTTP 403** (o erro do AOTV).
- `curl` com o UA do fix: **HTTP 200 + `#EXTM3U`** (15.297 bytes).
- `fetch` com o UA do fix: **HTTP 200 + `#EXTM3U`**, 15.297 bytes.

Os ~32 s da 1ª vez são o teto do timeout de 30 s do MovieBox na VM
(artefato conhecido). O BRFlix estourou o timeout de 30 s em 2 das 3
rodadas via addon (resolver lento sob carga paralela na VM), mas
direto resolve em 1,8–4,8 s — flutuação da VM, não do fix.

### Exemplo real do cartão (Dexter T2E3, 1ª stream, após o fix)

```
720p
🎬 Dexter: Resurrection (2025)
T02•E03
🎞️ Série · Dublado
⚡ Servidor: BRFlix
```

### Pendente de teste no servidor/celular

- Playback no celular do Davi: só ele prova que a fonte dublada do
  Dexter T2E3 agora toca no AOTV (o UA precisa chegar ao manifest e
  aos segmentos no ExoPlayer).
- Kairou 403 só na VM; RedeFlix 0 na VM (host incerto, ver v0.3.0).

## v0.9.1 (em andamento) — formatador: bandeiras + qualidade no nome

**Pedido do Davi (2026-12-08, com prints do BestCine e do FenixFlix
p/ Homem-Aranha: Um Novo Dia):** (1) quando o conteúdo é legendado,
aparece a bandeira do idioma ORIGINAL com um "Legendado" do lado, igual
ao BestCine (`🇺🇸 Legendado [L]`); (2) a qualidade aparece do lado do
nome King Cine, igual ao FenixFlix (`FenixFlix 4K`).

**Implementação (`lib/streams.js` + `index.js`, ainda sem bump de versão
— a v0.9.1 só fecha quando CineJoy/Kairou pousarem):**
- Nome da stream: `👑 King Cine 720p` / `👑 King Cine 1080p` /
  `👑 King Cine 4K` (2160p vira "4K", estilo FenixFlix); sem resolução
  conhecida, só `👑 King Cine`. A 1ª linha do título (qualidade) SAIU —
  não repete o que já está no nome.
- Áudio na linha `🎞️`: Dublado → `🇧🇷 Dublado` (o dublado é PT-BR);
  Legendado/Original → bandeira do idioma ORIGINAL do conteúdo
  (`display.originalLanguage`, do TMDB quando a chave existe — no
  BeamUp ela existe): `🇺🇸 Legendado` p/ conteúdo em inglês, `🇧🇷
  Legendado` p/ Cidade de Deus, `🇰🇷 Original` p/ coreano; sem idioma
  conhecido, cai em `🇺🇸` (caso mais comum). Outros idiomas pela palavra
  do rótulo (`Hindi Dub` → `🇮🇳`, `Russian Dub` → `🇷🇺`...).
- `index.js`: `display` agora carrega `originalLanguage`
  (`info.originalLanguage || null`).

**Testes locais (VM, `node -e` chamando `toStremioStream` direto —
8 casos + ordem):** CdD Dublado → nome `👑 King Cine 720p`, `🎞️ Filme ·
🇧🇷 Dublado`; BB Legendado (en) → `👑 King Cine 1080p`, `🎞️ Série · 🇺🇸
Legendado` + `T01•E01`; CdD Legendado (pt) → `🇧🇷 Legendado`; Original
(ko) → `🇰🇷 Original Audio`; 4K Dublado → nome `👑 King Cine 4K`;
Hindi Dub → `🇮🇳 Hindi Dub`; sem qualidade → nome sem sufixo;
Legendado sem idioma → `🇺🇸 Legendado` (fallback). Ordem de áudio
intacta: Dublado → Legendado → Original (as bandeiras não quebram o
`audioRank`, que lê o texto depois do `·`).

**Pendente:** deploy (só com o resto da v0.9.1) + teste no celular.
**Rota `.mp4` PROVADA nos dois apps (2026-12-08):** Homem-Aranha: Um
Novo Dia tocou no AOTV e o filme novo do Street Fighter tocou no Nuvio
— os dois via King Cine, confirmados por ele. (O print anterior, com
Retomar de 3:40, mostrava cartões BestCine/FenixFlix — este teste é o
do King Cine.)

## v0.9.2 — ordenação por qualidade (2026-12-08)

**Pedido do Davi (2026-12-08, com print da Tropa de Elite):** as
streams de 720p apareciam antes das de 1080p — colocar por ordem de
qualidade, igual já tem com o idioma do conteúdo. Decisão dele:
**áudio primeiro, qualidade dentro** — com a nuance que ele mesmo
apontou: em conteúdo já em português, "Original" é PT-BR (o mesmo
idioma que "Dublado"), então um Original 1080p fica acima de um
Dublado 720p.

**Regra (`lib/streams.js`: `effectiveAudioRank` + `qualityValue`,
`sortStreamsByAudio(streams, display)` — o `display` com
`originalLanguage` já chegava ao handler nos dois ramos):**
1. Idioma efetivo do áudio — rank 0: áudio em PT-BR (Dublado sempre;
   Original e Legendado quando `originalLanguage` é pt/pt-BR);
   rank 1: Legendado com idioma original não-pt; rank 2: Original
   com idioma original não-pt; rank 3: outros áudios (ex.: "Hindi
   Dub"). `originalLanguage` null → comportamento antigo (Dublado →
   Legendado → Original).
2. Qualidade decrescente dentro do grupo (lida do nome do cartão:
   `4K` → 2160, `NNNp` → NNN; sem qualidade → por último).
3. Desempate: ordem antiga de áudio, depois a ordem original (sort
   estável).

**Testes locais (VM, `node /tmp/test-sort-092.js` chamando
`sortStreamsByAudio` direto — 7 casos, todos PASS):** (a) Tropa (pt):
720p Dub, 1080p Orig, 1080p Dub, 720p Leg → 1080p Dub, 1080p Orig,
720p Dub, 720p Leg; (b) CdD (pt): 360p Orig, 720p Dub, 1080p Orig →
1080p Orig, 720p Dub, 360p Orig; (c) filme en: 720p Dub, 1080p Orig,
1080p Leg, 720p Leg → 720p Dub, 1080p Leg, 720p Leg, 1080p Orig
(comportamento atual preservado); (d) lang null: Dub 720p, Leg 1080p,
Orig 1080p → mesma ordem (antiga); (e) 4K acima de 1080p no mesmo
grupo; (f) Hindi Dub 1080p fica atrás de Original 720p (en);
(g) sem qualidade vai p/ o fim do grupo. Servidor local: manifest
0.9.2; CdD (sem TMDB key, lang null) → 1080p Dublado primeiro, depois
720p Dublado, 720p Legendado, 1080p Original — ordem nova confirmada
ponta a ponta.

**Pendente:** deploy + teste no celular (Tropa de Elite: 1080p
primeiro; CdD: 1080p Original acima do 720p Dublado).

## Probe temporário — Doramogo + Mega Filmes HD (2026-12-08, sem bump de versão) — REMOVIDO

**Aprovado pelo Davi em 2026-12-08 ("Pode fazer a probe deles").** Rotas
temporárias de diagnóstico, p/ testar se o IP do BeamUp passa onde a VM
não passa. **REMOVIDO em 2026-12-08** (commit de remoção — ver fim da
seção): o probe rodou do BeamUp e os 2 falharam. A versão do manifest
continua **0.9.0**.

- `GET /_probe-doramogo` — Doramogo, Conspiração do Amor S01E02.
  Devolve JSON com: `m3u8` (status, bytes, content-type, `#EXTM3U`,
  nº de segmentos) + `segment` (status, bytes, content-type, md5,
  `isDecoy`). Decoy conhecido (VM): 191.572 bytes, md5
  `e660ca41777183dc9d9b917d8a59d4ed`. Se `isDecoy: true` no BeamUp, o
  port morre; se vier md5 diferente, o vídeo real passou.
- `GET /_probe-megafilmes` — Mega Filmes HD, BB 1x1 via
  `myembed.biz/serie/1396/1/1`. Devolve JSON com `embed` (status,
  bytes, content-type, `isParked`, `hasM3u8`, `hasMp4`, `hasJwplayer`).
  Página estacionada "Investidor.blog" na VM: 94.951 bytes. Se no BeamUp
  `isParked: false` e aparecer `m3u8`/`jwplayer`, o IP passou.

**NÃO é proxy aberto:** URLs fixas em `lib/probe.js`, sem parâmetro de
URL livre; as rotas devolvem só status/bytes/flags, nunca o corpo do vídeo.

**Teste local (VM, porta 7100, antes do commit):** `/_probe-doramogo` →
m3u8 200, 10.419 bytes, `#EXTM3U`, 367 segmentos; segmento 200, 191.572
bytes, md5 `e660ca41…` (`isDecoy: true`, como esperado da VM).
`/_probe-megafilmes` → 200, 94.951 bytes, `isParked: true` (como
esperado da VM).

**Resultado do BeamUp (2026-12-08):** `/_probe-doramogo` →
`isDecoy: true` (md5 `e660ca41…`, o decoy de 2 s — o IP do BeamUp NÃO
passa no Doramogo); `/_probe-megafilmes` → `isParked: true` (94.951
bytes, página estacionada — o IP do BeamUp NÃO passa no myembed.biz).
Leva de 5 sites FECHADA 0/5; MovieBox fica. Rotas removidas do repo
(`lib/probe.js` apagado, mount retirado de `index.js`); a versão do
manifest continua **0.9.0**.

## Probe temporário — Rivo.st (2026-12-08, sem bump de versão) — REMOVIDO

**Aprovado pelo Davi em 2026-12-08 ("Pode fazer a probe do rivo").**
**REMOVIDO em 2026-12-08** (ver fim da seção): o probe rodou do BeamUp
e deu 403 nos 5 servidores.
Rota temporária de diagnóstico, p/ testar se o IP do BeamUp passa no
`/api/source` do Rivo, onde a VM dá 403 em todos os 5 servidores (ver
`RIVO-REVISAO.md`). A versão do manifest continua **0.9.0**.

- `GET /_probe-rivo` — CdD (filme 598) e BB 1x1 (série 1396), nos 5
  servidores (Oracle 1, Phoenix 2, Kraken 3, Titan 4, Zenith 5), com os
  headers exatos do plugin Rivo do GuiRepo (`Referer:
  https://f.rivo.st/`, `Origin: https://f.rivo.st`,
  `X-Requested-With: XMLHttpRequest`). Devolve JSON com: `servers`
  (controle — `/api/servers?v=7`, deve dar 200) + `movie.results` e
  `series.results` (por servidor: status, bytes, nº de `sources`,
  `kinds` hls/mp4, `qualities`). Se algum servidor voltar 200 com
  sources, o port destrava; se todos derem 403, o Rivo fecha como "só
  IP residencial/móvel" e o MovieBox fica.

**NÃO é proxy aberto:** URLs fixas em `lib/probe.js`, sem parâmetro de
URL livre; a rota devolve só status/bytes/flags, nunca o corpo da
resposta nem URLs de vídeo.

**Teste local (VM, porta 7100, antes do commit):** `/_probe-rivo` →
200 em 3,4 s; controle `/api/servers` 200, 153 bytes, 5 servidores;
CdD e BB 1x1: 403, 21 bytes, 0 sources nos 5 servidores (como
esperado da VM). Manifest 0.9.0.

**Resultado do BeamUp (2026-12-08):** `/_probe-rivo` → `/api/servers`
200 (5 servidores), mas `/api/source` 403, 21 bytes, 0 sources nos 5
servidores (Oracle, Phoenix, Kraken, Titan, Zenith) para CdD (filme
598) e BB 1x1 — o IP do BeamUp NÃO passa no Rivo; Rivo fechado como
"só IP residencial/móvel" e o MovieBox fica. Rota removida do repo
(`lib/probe.js` apagado, mount retirado de `index.js`); a versão do
manifest continua **0.9.0**.

## Probe temporário — TopFilmes (2026-12-08, sem bump de versão)

**Aprovado pelo Davi em 2026-12-08 ("Pode criar a probe do TopFilmes").**
Rota temporária de diagnóstico, p/ descobrir por que o TopFilmes dá 0
streams p/ CdD no servidor vivo (lista do CdD: 18 streams, TopFilmes
ausente em 2 fetches seguidos), mas funciona da VM (1 stream Dublado
720p em ~7 s; o `/direct` dá 302 p/ o MediaFire e o HEAD com Range
volta 206 `video/mp4`). O site está atrás de Cloudflare — a suspeita é
o IP do BeamUp ser barrado na busca (challenge) ou o MediaFire barrar
o probe (403 → o provider descarta a stream). A versão do manifest
continua **0.9.1**.

- `GET /_probe-topfilmes` — CdD (filme 598, título PT-BR "Cidade de
  Deus", ano 2002), cadeia passo a passo com timeout de 5 s por passo
  (o front-proxy do BeamUp mata a resposta com ~13 s sem primeiro
  byte; a chamada real ao provider roda em paralelo com os passos, p/
  o tempo total ficar no máximo dos dois). Devolve JSON com: `search`
  (status, bytes, nº de cartões, `isChallenge`, ms), `ficha` (status,
  bytes, links dub/leg, ms), `player` (status, bytes, nº de `<source>`
  MP4, qualidade, ms), `probe` (status do HEAD Range no `/direct`
  seguindo o 302, content-type, host final, ms) e `provider` (resultado
  da chamada real a `getStreams(598, 'movie', …, {title: 'Cidade de
  Deus', year: 2002})` — nº de streams, ms). Se um passo falhar, a
  cadeia aborta ali (`failedAt` + `error`) e os passos seguintes não
  são tentados. Se o `search` der 200 com 0 cartões e `isChallenge:
  true`, é o Cloudflare barrando o IP do BeamUp; se o `probe` der 403,
  é o MediaFire barrando o IP do BeamUp.

**NÃO é proxy aberto:** URLs fixas em `lib/probe.js`, sem parâmetro de
URL livre; a rota devolve só status/bytes/flags, nunca o corpo da
resposta nem URLs assinadas (só o host final do probe e o slug).

**Teste local (VM, porta 7101, antes do commit):** `/_probe-topfilmes` →
200 em 8,1 s; search 200 (39.056 bytes, 1 cartão, `isChallenge: false`,
hit `cidade-de-deus`), ficha 200 (55.672 bytes, 1 link dub, 0 leg),
player 200 (1 source 720p), probe 206 `video/mp4`
(`download938.mediafire.com`), provider 1 stream. Manifest 0.9.1.

**Resultado do BeamUp (2026-12-08):** `/_probe-topfilmes` → TUDO
PASSOU em 4.593 ms: search 200 (1 cartão, `isChallenge: false`),
ficha 200 (1 link dub), player 200 (1 source 720p), probe HEAD 206
`video/mp4` no MediaFire, provider `getStreams` real 1 stream,
`failedAt: null`. **Conclusão: o TopFilmes FUNCIONA do BeamUp.** O
"0 streams" que o Davi viu no CdD era a lista servida de um cache
(edge): com `?nocache=1` a lista fresca traz 21 streams COM TopFilmes
e com o formatador novo.

**REMOVIDA em 2026-12-08** (ver fim da seção): rota apagada
(`lib/probe.js` apagado, mount retirado de `index.js`); a versão do
manifest continua **0.9.1**.

## Probe temporário — RedeCanais, domínio novo (2026-12-08, sem bump de versão)

**Aprovado pelo Davi em 2026-12-08 (mudança de domínio do RedeCanais:
`www.redecanais.is`).** Rota temporária de diagnóstico, p/ testar se
o IP do BeamUp passa no domínio novo, onde os espelhos antigos não
passavam (ver `GUIREPO-REDECANAIS-ANALISE.md`: www10 e .ga davam
challenge 403, e a probe no BeamUp em 2026-12-06 provou que o IP do
servidor não passa; os dois `.by` da rota Vulgata deram timeout). O
RedeCanais é TV ao vivo (canais), não filmes/séries — a probe é SÓ
diagnóstico de alcançabilidade do BeamUp; não é para portar nada. A
versão do manifest continua **0.9.3**.

- `GET /_probe-redecanais` — homepage do domínio novo + controles dos
  antigos em paralelo, depois a cadeia do site novo em sequência:
  `list` (`/canais-de-tv/`, nº de links de canal + amostra), `channel`
  (1 página de canal: `hasPlayerApi`/`playerApi`/`option` do DooPlayer
  e/ou `playerKind` + `playerHost`/`playerPath` do iframe
  `live.php`/`server.php`/`player3`, `hasSrcVar`, `hasM3u8`), `api`
  (só no ramo DooPlayer: status da API + `embedHost`/`embedPath`) e
  `embed` (1 salto no player: status, `challenge`, `hasSrcVar`,
  `hasM3u8`). Devolve JSON com `failedAt` (null se todos os passos
  rodaram; o nome do passo que travou por erro de rede/timeout — um
  403/challenge NÃO é `failedAt`, é resultado medido) e `totalMs`.
  Timeout de 4 s por passo + teto global de ~9,5 s (o front-proxy do
  BeamUp mata a resposta com ~13 s sem primeiro byte); passo que
  estoura o timeout fica com `timeout: true` e os dependentes com
  `skipped: true`.

**ADAPTAÇÃO — o domínio novo NÃO é o mesmo site dos espelhos
antigos** (achado do teste local, 2026-12-08): a homepage responde
200 da VM (sem challenge), mas é um catálogo VOD (filmes/séries/
animes, links `..._hash.html`, sem `wp-content`, sem
`dtAjax`/`player_api` e sem nenhum link `/ao-vivo/`); a lista de
canais vive em `/canais-de-tv/` (mesmo caminho do espelho .ga) e, da
VM, essa página cai no challenge ("Attention Required!"). O player do
site novo usa iframe `live.php`/`player3` (um script na homepage
procura `iframe[src*="live.php"]` / `player3`) — o estilo do player
da rota Vulgata, não o DooPlayer. Por isso a probe mede a cadeia REAL
do domínio novo (homepage → `/canais-de-tv/` → canal → 1 salto no
iframe do player), com o ramo DooPlayer mantido por precaução caso a
página do canal traga `dtAjax.player_api`.

**NÃO é proxy aberto:** URLs fixas em `lib/probe.js`, sem parâmetro de
URL livre; a rota devolve só status/bytes/flags (e host+caminho do
player, sem query), nunca o corpo da resposta nem URLs assinadas.

**Teste local (VM, porta 7103, antes do commit):** `/_probe-redecanais`
→ 200 em 4,4 s; homepage 200 (215.533 bytes, `challenge: false`,
`hasCanaisLink: true`); controles: www10 instável (403 challenge numa
rodada, erro de conexão na outra) e `.ga` 200 (215.533 bytes — o .ga
hoje é só um alias: 301 → `agenda-cultural-sul.pages.dev` → 302 →
`www.redecanais.is`, o fetch seguiu os redirects e caiu na homepage
nova); `list` (`/canais-de-tv/`) 403, 5.672 bytes, `challenge: true`
(como esperado da VM); `channel`/`api`/`embed` skipped (sem lista de
canais); `failedAt: null`. Manifest 0.9.3.

**Resultado do BeamUp (2026-12-08):** `/_probe-redecanais` rodou do BeamUp e **fechou o veredito — o bloqueio NÃO caiu**: a `list` (`/canais-de-tv/`) deu 403 com challenge do Cloudflare também do IP do BeamUp. O domínio novo não é o mesmo site (catálogo VOD, player `live.php`/`player3`), mas a página de canais continua barrada — RedeCanais segue **NÃO PORTÁVEL** do servidor.

**Remoção da probe (2026-12-08):** rota `/_probe-redecanais` removida (`lib/probe.js` apagado do remoto + mount retirado do `index.js`, mesmo padrão das remoções Doramogo/Mega Filmes, Rivo e TopFilmes) — a probe cumpriu o papel, veredito fechado.

## Probe temporária — HypeFlix VIP (2026-12-08, sem bump de versão)

**Aprovado pelo Davi em 2026-12-08 ("Pode criar a probe").** Rota
temporária de diagnóstico, p/ testar se o IP do BeamUp passa no
`hypeflixvip.com`, onde da VM dá Cloudflare 403 total (ver
`HYPEFLIX-REDEFLIX-LEVA.md` §2: 403, 25 bytes, "Your request was
blocked.", em todas as rotas, com qualquer UA; só o `/robots.txt`
passa). O vip é WordPress/DooPlay PT-BR, gratuito, mesmo título do
`hypeflix.club` (instalações separadas, sem o ad-gate do club); o
player da rede **não é o `myembed.biz`** (já no NÃO PODE por gate de
IP — precedente Mega Filmes: página estacionada, 200, 94.951 bytes,
"Investidor.blog") — a cadeia real, provada no celular do Davi
(2026-12-08, Termux), é o **`vaiquecol.com`** (player FirePlayer,
"Pobre Play"), ver a rodada 3 abaixo. A versão do manifest continua
**0.9.3**.

- `GET /_probe-hypeflixvip` — a cadeia do vip em sequência:
  `homepage` (`GET https://www.hypeflixvip.com/`), `title` (página do
  Cidade de Deus, `/filmes/cidade-de-deus/`, extrai o `data-post` só
  p/ registro + o `src` do iframe `vaiquecol.com/embed2/<imdb>`),
  `iframe` (registra `embedHost`/`embedPath` do iframe, só host/path),
  `embed` (GET do iframe com `Referer` da página do título + cookies:
  status, `challenge`, `isParked`, `fireplayerIdFound`, `hex32Count`), `getVideo`
  (POST `/player/index.php?data=<ID>&do=getVideo`, corpo
  form-urlencoded `hash=<ID>` + `r=<URL do título>`, headers de
  navegador + `X-Requested-With`: registra `hasSecuredLink`, `hls`,
  `videoHost` e o `expires` — só o número, nunca a URL assinada nem
  o token md5) e `master` (GET do `securedLink` com `Referer` do
  embed: status, `hasExtM3u`, `hasPorAudio` — contém
  `LANGUAGE="por"`). Devolve JSON com `failedAt` (null se todos os
  passos rodaram; o nome do passo que travou por erro de
  rede/timeout — um 403/challenge NÃO é `failedAt`, é resultado
  medido) e `totalMs`. Timeout de 4 s por passo + teto global de
  ~9,5 s (o front-proxy do BeamUp mata a resposta com ~13 s sem
  primeiro byte); passo que estoura o timeout fica com `timeout:
  true` e os dependentes com `skipped: true`.

**Rodada 2 — o que mudou no passo da API (2026-12-08, aprovado pelo
Davi):** a 1ª rodada do BeamUp passou na homepage e no título, mas a
API devolveu **200 com corpo vazio (0 bytes, sem `embed_url`)** — ver
o resultado abaixo. O passo da API agora tenta, em ordem, sem
estourar o teto (cada tentativa usa o `stepTimeout()`, que respeita
o que resta dos ~9,5 s; se a 1ª devolver `embed_url`, a 2ª nem
roda): **(1) GET** com headers de navegador (`Referer` da página do
título, `X-Requested-With: XMLHttpRequest`,
`Accept: application/json`) **+ cookies** capturados dos
`Set-Cookie` da homepage e da página do título (o `fetch` do Node
não tem jar — coleta manual, só `nome=valor`, nunca vai p/ a
resposta); **(2) se continuar sem `embed_url`, POST** no mesmo
endpoint, mesmos headers + cookies, **corpo vazio** — o JS do site é
ilegível da VM (homepage 403, 25 bytes, em tudo), então não há como
saber o corpo que o endpoint espera; nenhum campo foi inventado. O
JSON registra qual variante devolveu o `embed_url`
(`apiMethod: "GET"|"POST"`, `apiBytes`, `embedHost`/`embedPath`) e,
quando o POST roda, também `getStatus`/`getBytes` (o GET) e
`postBody: "vazio"`. O resto da cadeia e do formato não muda:
timeout de 4 s por passo, teto global ~9,5 s, `failedAt` null se
todos os passos rodaram, URLs fixas, só status/bytes/flags.

**Rodada 3 — a cadeia vaiquecol (2026-12-08, aprovada pelo Davi):**
a rodada 2 mediu que a API é caminho morto (ver o resultado
abaixo), e o `admin-ajax.php` (`doo_player_ajax`) devolve
`{"embed_url":"","type":false}` — o ajax não resolve player p/ esse
post. O passo `api` e os helpers `extractDirectVideoUrl`/
`measureVideo` foram REMOVIDOS; a cadeia nova tem 6 passos
(`homepage`, `title`, `iframe`, `embed`, `getVideo`, `master`) e
segue o que foi provado no celular do Davi hoje (2026-12-08,
Termux), passo a passo:
1. Homepage `https://www.hypeflixvip.com/` → 200 (95.343 bytes, sem
   challenge, do BeamUp também).
2. Título `https://www.hypeflixvip.com/filmes/cidade-de-deus/` →
   200 (64.182 bytes, `data-post` 78935).
3. O HTML do título tem um **iframe estático** para
   `vaiquecol.com/embed2/tt0317248` (IMDb do CdD).
4. Embed `GET https://vaiquecol.com/embed2/tt0317248` → 200 (16.659
   bytes, título "Pobre Play", player FirePlayer). O HTML tem um JS
   empacotado com a chamada `FirePlayer("<ID>", {...})` — p/ o CdD o
   ID é um hex de 32 caracteres.
5. `POST https://vaiquecol.com/player/index.php?data=<ID>&do=getVideo`,
   corpo form-urlencoded `hash=<ID>` + `r=<URL da página do título>`,
   headers UA de navegador + `Referer` (a URL do embed) +
   `X-Requested-With: XMLHttpRequest` → 200, JSON 618 bytes com
   `hls:true` e `securedLink` (master `.m3u8` assinado, com
   `md5=...&expires=...`).
6. `GET` do `securedLink` → 200, 1.257 bytes, `#EXTM3U`, faixa de
   áudio `LANGUAGE="por" NAME="Portuguese"`.
   NÃO é torrent (HLS; os trackers WebTorrent da config são
   fallback). O vaiquecol é 403 da VM (datacenter) — o probe no
   BeamUp é que decide se o addon passa ou se fica só p/ o plugin
   repo. O `data-post` do título continua extraído e registrado, mas
   NÃO alimenta mais nenhum passo. URLs assinadas e tokens nunca vão
   p/ a resposta da probe (só host, `hls`, `expires` e flags).

**Rodada 4 — fix da regex do embed + remoção da probe do Vizer
(2026-12-08, aprovada pelo Davi):** a 3ª rodada do BeamUp passou na
homepage, no título e no iframe, e o embed veio **200 (16.654 bytes,
sem challenge)** — mas parou em `fireplayerIdFound: false`: a regex
procurava `FirePlayer("<32 hex>", ...)` no HTML cru, e o HTML do
embed vem **empacotado (Dean Edwards packer)** — o nome `FirePlayer`
só aparece depois de desempacotar; o ID está na tabela do packer. A
extração agora busca o **primeiro hash de 32 hex no HTML cru**
(`/[0-9a-f]{32}/`), validado no celular do Davi: o HTML cru do embed
(16.659 bytes) tem **exatamente um hash —
`900245b439fc98341ca28d3323241e7d`** — e o `ck` não aparece literal
(está escapado como `\x..` base64), então não há colisão. O passo
`embed` registra `fireplayerIdFound` e `hex32Count` (nº de hashes
distintos achados) como diagnóstico; sem ID, a cadeia para como
antes (sem `getVideo`). O resto da cadeia não muda. **No mesmo
commit, a probe do Vizer foi REMOVIDA** (`GET /_probe-vizer` apagada
de `lib/probe.js` + a seção dela abaixo): o veredito fechou — a probe
rodada do BeamUp em 2026-12-08 17:39 deu homepage **403 challenge
(4.548 bytes)**, igual à VM; o Vizer fica só p/ o plugin repo (o
celular toca, o servidor não).

**NÃO é proxy aberto:** URLs fixas em `lib/probe.js`, sem parâmetro de
URL livre; a rota devolve só status/bytes/flags (e host+caminho do
player/vídeo, sem query), nunca o corpo da resposta nem URLs
assinadas.

**Teste local (VM, porta 7105, antes do commit — re-rodado após a
rodada 3, já com o arquivo mesclado com a probe do Vizer):**
`/_probe-hypeflixvip` → 200 em 0,9 s (`totalMs: 880`); homepage 403,
25 bytes, `challenge: false` (como esperado da VM — o bloqueio de
datacenter); `title`/`iframe`/`embed`/`getVideo`/`master` skipped
(homepage HTTP 403 / sem página do título / sem iframe / sem embed /
sem getVideo); `failedAt: null`. Manifest 0.9.3. A cadeia nova não é
alcançável da VM (a cadeia para na homepage, como nas rodadas 1 e 2)
— o teste real é no BeamUp depois do deploy. A `/_probe-vizer`
(também no mesmo `lib/probe.js`, outro agente, em paralelo)
respondeu 200 no mesmo servidor. `node --check` OK em
`lib/probe.js` e `index.js`.

**Re-rodado na rodada 4 (2026-12-08, antes do commit):**
`/_probe-hypeflixvip` → 200 em 1,2 s (`totalMs: 1177`); homepage
403, 25 bytes, `challenge: false` (como esperado da VM); resto
skipped; `failedAt: null`. `/_probe-vizer` → **404** (rota
removida). Manifest 0.9.3. Regex nova validada contra trecho
sintético no formato empacotado (ID na tabela do packer → `id` certo,
`hex32Count: 1`; sem hash → `id: null`, `hex32Count: 0`).

**Como ler o resultado do BeamUp:** `GET
https://cf2d369ae40b-ivadz-piloto.baby-beamup.club/_probe-hypeflixvip`
— se a homepage der **200 sem challenge**, o bloqueio caiu p/ o
BeamUp e a cadeia passa a ser mensurável (`title` → iframe do
vaiquecol, `embed` → FirePlayer ID, `getVideo` → `securedLink`,
`master` → `#EXTM3U` + áudio `por`); se der **403 igual à VM**, o
bloqueio continua e o HypeFlix VIP segue **NÃO PORTÁVEL** do BeamUp;
e se o BeamUp passar no site mas o vaiquecol der 403 ou o embed
devolver página estacionada (`isParked: true`), o port morre aí — e
o HypeFlix VIP fica só p/ o plugin repo (o celular toca, o servidor
não).

**Resultado do BeamUp — 1ª rodada (2026-12-08):** homepage **200
(95.343 bytes)** + título **200 (data-post 78935)** — o bloqueio
CAIU p/ o BeamUp; API DooPlayer **200 com corpo vazio (0 bytes,
JSON inválido, sem `embed_url`)**; `embed` e `video` ficaram
`skipped`; `failedAt: null`. Ou seja: o site passa no Cloudflare do
BeamUp, mas a cadeia para na API — motivo da rodada 2 acima
(GET com headers + cookies, depois POST de corpo vazio).

**Resultado do BeamUp — 2ª rodada (2026-12-08):** homepage 200 +
título 200 (como na 1ª); API DooPlayer **GET 200 com corpo vazio
(0 bytes, sem `embed_url`)** de novo e **POST 404 (153 bytes)** —
a API é caminho morto. O `admin-ajax.php` (`doo_player_ajax`,
testado no celular) devolve `{"embed_url":"","type":false}`. Motivo
da rodada 3 acima (cadeia vaiquecol, sem a API).

**Resultado do BeamUp — 3ª rodada (2026-12-08):** homepage **200
(95.343 bytes)** + título **200 (data-post 78935)** + iframe do
vaiquecol achado; embed **200 (16.654 bytes, sem challenge)** — mas
parou em `fireplayerIdFound: false` (a regex procurava
`FirePlayer("<32 hex>")` no HTML cru empacotado, onde o nome só
aparece depois de desempacotar); `getVideo`/`master` ficaram
`skipped`; `failedAt: null`. Motivo da rodada 4 acima (busca do
primeiro hash de 32 hex no HTML cru).

**Resultado do BeamUp — 4ª rodada (2026-12-08 17:49):** **CADEIA
COMPLETA em 1.482 ms** — homepage **200 (95.343 bytes)** + título
**200 (data-post 78935)** + iframe do vaiquecol achado + embed **200
(16.654 bytes, sem challenge, `fireplayerIdFound: true`, `hex32Count:
1`)** + getVideo **200 (`hasSecuredLink: true`, `hls: true`)** +
master **200 (`hasExtM3u: true`, `hasPorAudio: true`)**;
`failedAt: null`. **HypeFlix VIP PORTÁVEL p/ o addon** — motivo do
port na v0.9.4 acima.

**Remoção da probe (2026-12-08, v0.9.4):** **FEITA** — veredito
fechado na rodada 4; rota `/_probe-hypeflixvip` removida
(`lib/probe.js` apagado do remoto + mount retirado do `index.js`,
mesmo padrão das remoções Doramogo/Mega Filmes, Rivo, TopFilmes e
RedeCanais). A rota passa a dar 404.

## Probe temporária — Rei dos Embeds (TV ao vivo, Premiere 1) (2026-12-09, sem bump de versão)

**Aprovada pelo Davi em 2026-12-09 ("pode criar a probe").** Rota temporária
de diagnóstico, p/ testar se o IP do BeamUp passa no player
`penterosa.lat`, onde a VM dá 403 (25 B) — ver `TV-AO-VIVO-ANALISE.md`
§2.2 e §8.1. A prova de celular da LISTAGEM já está feita (prints do
Davi, 2026-12-09 10:33, Premiere 1 no GuiRepo TV: BRFlix TV 4 sinais,
RedeCanais TV, TV a Cabo OP2 e Rei dos Embeds Premiere 1–8 listando) —
falta a prova do IP do servidor, que é o que esta probe decide. A versão
do manifest continua **0.9.9**.

- `GET /_probe-rdembed` — Premiere 1 (canal fixo `premiere`), cadeia
  passo a passo: `embed` (200, nº de bytes, `foundPlay`, `playParams`)
  → `play` (200, `foundPlayer`, `playerHost`) → `playerHead` (HEAD sem
  Referer) + `player` (GET com Referer, só se o HEAD for 200) →
  `m3u8` (só se o player for 200 e trouxer um `.m3u8`: GET com Range
  0-1023, status, bytes, content-type, `hasExtM3u`, host — sem a URL)
  → `reuse` (só se o player for 200: repetir o GET na mesma URL do
  player — token de uso único ou reutilizável?). Devolve JSON com
  `failedAt` (null se a cadeia parou num resultado medido, como um
  403), `blockedAt`, `totalMs` e `verdict`:
  `blocked-at-player` (BeamUp não passa no penterosa.lat — Rei dos
  Embeds NÃO portável como provider), `portable-candidate` (cadeia
  completa do BeamUp; falta confirmar que o `.m3u8` toca no celular —
  IP-binding não provado aqui), `single-use-token` (token de uso
  único — o provider teria que regenerar por play), `player-ok-no-m3u8`
  (player abre mas sem `.m3u8` extraível), `player-ok-m3u8-failed`,
  `inconclusive-<passo>` (timeout/rede).
  Timeout de 4 s por passo + teto global de ~12 s (o front-proxy do
  BeamUp mata a resposta com ~13 s sem primeiro byte).

**NÃO é proxy aberto:** URLs fixas em `lib/probe.js`, sem parâmetro de
URL livre; a rota devolve só status/bytes/flags, nunca o corpo das
respostas, nunca valores de token e nunca a URL completa do `.m3u8`.

**Achados do teste local (VM, porta 7105, antes do commit):** o src do
iframe `__play` vem com `&amp;` (entidade HTML) — buscar o caminho cru
dá 404 no `__play` (só o 1º parâmetro chega); a probe decodifica
`&amp;` → `&` antes de buscar (mesma decodificação no iframe do
player). O 403 do `penterosa.lat` vem rápido por HEAD sem Referer
(~1,5–1,9 s) e devagar por GET com Referer (~8,5–9,7 s, tarpit;
com headers completos de navegador nem respondeu em 15 s) — por isso
a probe faz HEAD primeiro e só busca o corpo (GET com Referer) se o
HEAD for 200.

**Teste local (VM, porta 7105, antes do commit):** `/_probe-rdembed`
→ 200 em 5,4 s; embed 200 (12.760 bytes, `foundPlay: true`,
`playParams: 3`), play 200 (2.120 bytes, `foundPlayer: true`,
`playerHost: "penterosa.lat"`), playerHead 403 (1.945 ms), player 403
(`headOnly: true`, `isChallenge: true`), m3u8/reuse `skipped`;
`failedAt: null`, `blockedAt: "player"`, `verdict:
"blocked-at-player"` — o esperado da VM. Manifest 0.9.9.

**Resultado do BeamUp (2026-12-09 10:46, executada por curl da VM após o
deploy do Davi):** `/_probe-rdembed` → 200 em 2,5 s (`totalMs: 2484`);
embed 200 (12.766 B, `foundPlay: true`, `playParams: 3`), play 200
(2.115 B, `foundPlayer: true`, `playerHost: "penterosa.lat"`), playerHead
200 (630 ms), player 200 (214.495 B, 457 ms, `isChallenge: false`,
`hasM3u8: false`, `hasVideo: false`), m3u8 `skipped`
(`no-m3u8-in-player`), reuse 200 (214.495 B, `sameStatusAsPlayer: true`
— token reutilizável); `failedAt: null`, `blockedAt: null`, `verdict:
"player-ok-no-m3u8"`. **O IP do BeamUp PASSA no `penterosa.lat`** (a VM
dá 403), mas o "player" devolve a homepage do site: 214.495 B, tamanho
idêntico ao da `reidosembeds.lat/` confirmado da VM, sem `.m3u8` e sem
vídeo. O caminho embed → `__play` → penterosa NÃO entrega player de
vídeo — e a v1 NÃO checava `var sources`. A v2 (abaixo) substitui a
lógica na MESMA rota, seguindo o caminho do worker do GuiRepo.

## Probe v2 — Rei dos Embeds (TV ao vivo, Premiere 1) (2026-12-09, sem bump de versão)

**Aprovada pelo Davi em 2026-12-09 ("Pode criar a probe v2 do Rei dos
Embeds").** Mesma rota `/_probe-rdembed`, lógica substituída: em vez de
procurar um `.m3u8` no HTML do player, a v2 replica EXATAMENTE o caminho
do worker do GuiRepo TV (`reidosembeds.mjs`, repo público
guilhermehanti/guirepo, lido em 2026-12-09 — análise de fonte, não se
copia o addon, só a extração): página do canal → `#play-inner-frame` →
até 3 saltos de iframe, procurando `var sources = [...]` em cada salto
(regex idêntica à do worker); achou, JSON.parse e pega o `src` da 1ª
entrada (ou POST no `ref` p/ obter o `src`, como o worker faz); o `src`
é a playlist no host de mídia — a v2 valida a playlist (HEAD + Range
0-2047, `#EXTM3U`, `TARGETDURATION`, URLs dos 2 primeiros segmentos)
e os 2 primeiros segmentos (HEAD + Range 0-1023, com o Referer exato
da playlist, sync `0x47` p/ TS). Diferenças p/ o worker: o worker usa
UA Windows Chrome 131; a probe usa o `BROWSER_UA` do addon (Android
Chrome 154) — e o worker roda no IP da Cloudflare, a probe no BeamUp.

- `GET /_probe-rdembed` — Premiere 1 (canal fixo `premiere`), passos:
  `channelPage` (200, bytes, `foundFrame`, `frameHost`) → `chain`
  (`hops`, `foundAtHop`, `sourcesCount`, `hasSrc`/`hasRef`,
  `lastHopHost`/`lastHopStatus`, `stopReason`, `srcHost`/`srcExt` —
  nunca a URL) → `playlist` (`headStatus`, `status`, `hasExtM3u`,
  `hasTargetDuration`, `segmentCount`, `seg1Host`/`seg1Ext`,
  `seg2Host`/`seg2Ext`) → `segment1`/`segment2` (`headStatus`,
  `status`, `contentType`, `isTs`, host/ext). Devolve JSON com
  `failedAt`, `blockedAt`, `totalMs` e `verdict`:
  `portable-candidate` (playlist `#EXTM3U` + 1º segmento 200/206 com
  TS — falta só confirmar playback no celular), `segments-blocked`
  (playlist OK, segmentos 403/502 — Rei dos Embeds NÃO portável como
  provider; o próximo passo seria o aberto/FAST),
  `playlist-blocked` (o `src` não abre), `no-sources` (a cadeia andou
  sem achar `var sources`), `blocked-at-player` (o salto do
  `penterosa.lat` barrou, como na v1 — o esperado da VM),
  `blocked-at-channel`, `inconclusive-<passo>` (timeout/rede).
  Timeout de 4 s por passo + teto global de ~12 s.

**NÃO é proxy aberto:** URLs fixas em `lib/probe.js`, sem parâmetro de
URL livre; a rota devolve só status/bytes/flags, nunca o corpo das
respostas, nunca valores de token e nunca a URL completa da
playlist/segmento (só host + se tem query + extensão).

**Teste local (VM, porta 7106, antes do commit):** `/_probe-rdembed`
→ 200 em 4,5 s; channelPage 200 (12.769 B, `foundFrame: true`,
`frameHost: "v1.rdembed.online"`), chain 2 saltos, `foundSources:
false`, `lastHopHost: "penterosa.lat"`, `lastHopStatus: 403`,
`stopReason: "http-403"`, `playerBlocked: true`; playlist/segmentos
`skipped` (`blocked-at-chain`); `failedAt: null`, `blockedAt:
"chain"`, `verdict: "blocked-at-player"` — o esperado da VM (o
penterosa barra a VM; o BeamUp é que decide). Manifest 0.9.9.

**Resultado do BeamUp (2026-12-09 10:58, deploy do Davi, rodada por curl da
VM):** `/_probe-rdembed` → 200 em 3,7 s (`totalMs: 3692`); channelPage 200
(12.764 B, `foundFrame: true`); chain 2 saltos, `var sources` achado no
salto 1 (`sourcesCount: 8`, `hasSrc: true`, `hasRef: true`, `refPostStatus:
200`, `lastHopHost: "penterosa.lat"`, `lastHopStatus: 200` — o IP do BeamUp
PASSA no penterosa); playlist HEAD 200 + Range 206 (443 B, `hasExtM3u:
true`, `hasTargetDuration: true`, `segmentCount: 3`, segmentos `.woff` no
host de mídia `.buzz`); **segmento 1 HEAD 403 + GET 403, 0 bytes**;
`blockedAt: "segment1"`, `verdict: "segments-blocked"` — a cadeia resolve
inteira do BeamUp, mas o host de mídia bloqueia o IP do servidor. **Rei
dos Embeds NÃO portável como provider; a TV fechada morre** (era o único
candidato); o próximo passo é o subconjunto aberto/FAST.

**Remoção (2026-12-09, aprovada pelo Davi — "Pode remover a probe"):**
`lib/probe.js` apagado do remoto (commit `delete_file` separado, mesmo
padrão da remoção da probe do RedeCanais `.in`) + mount do `probeRouter`
retirado do `index.js`. A rota `/_probe-rdembed` passa a dar **404**.
Sem bump de versão (a remoção não toca em streams). Teste local após a
remoção: `/_probe-rdembed` → 404, manifest 0.9.9 (ver abaixo).
