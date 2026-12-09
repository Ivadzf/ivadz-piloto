# Análise: GuiRepo — inventário completo, o problema do manifest e quais providers funcionam

Data: 2026-12-06 · Testes feitos da VM (curl + Node, sem navegador, sem login).
Alvo: repo `guilhermehanti/guirepo` (branch main, head `2940c83`, 2026-12-05).
Método: leitura estática dos `.kt`/`.mjs` + testes ao vivo de cada cadeia (Cidade de Deus
e Breaking Bad 1x1 como títulos de controle, salvo indicação).

**Veredito curto: os dois manifests Stremio funcionam (TV e Sports, testados de ponta a
ponta); o que "não funciona" é instalar o repo como addon — filmes/séries só existem
como plugins `.cs3`, e o `repo.json` NÃO é um manifest Stremio. Dos providers VOD, só
2 funcionam de verdade a partir do servidor — TopFlix (`topflix.actor`, CdD 720p
provado) e, parcialmente, o Abyss (UltraCineTV/FilmeFlix, cifra resolvida, mas o fetch
da mídia falha em 5 de 6 tentativas por IP de datacenter). O resto está morto (403/WAF),
depende de WebView, ou é duplicata do que o King Cine já tem.**

Nenhuma credencial, token ou URL assinada está colada neste relatório.

## 1. Inventário do repo

### 1.1. Addons Stremio (JavaScript) — 2, ambos no ar

| Addon | Manifest | id | Tipos | Conteúdo |
|---|---|---|---|---|
| GuiRepo TV & Esportes BR | `https://guirepo-tv-addon.guirepo.workers.dev/manifest.json` | `com.guirepo.tv.br` v1.2.9 | `channel` | TV ao vivo + agenda esportiva (5 providers: BRFlix TV, EmbedTV, TV a Cabo, RedeCanais TV, Rei dos Embeds) |
| GuiRepo Sports Replays | `https://guirepo-sports-addon.guirepo.workers.dev/manifest.json` | `com.guirepo.sports.replays` v1.0.0 | `series`, `movie` | Replays: WatchMMAFull, WatchF1Full, Footballia (conta gratuita opcional) |

**Não existe addon Stremio de filmes/séries (VOD) neste repo.** Filmes e séries só existem
como plugins Kotlin `.cs3` (§1.2), instalados pelo sistema de plugins do CloudStream/NuvioTV.

### 1.2. Plugins Kotlin `.cs3` (CloudStream/NuvioTV) — 34 publicados

VOD filmes/séries: BRFlix, BluDVPlay2, CineAgora, ComandoPlay, FilmeFlix, Kairou,
NetCine, NoveFlix, Overflix, RedeCanais (VOD), TopFlix, UltraCineTV, Vizer, Seekee,
PobreFlixTV, ReiDosEmbeds (só TV ao vivo, sem VOD).
Animes: AniTube, AniTubeDesenhos, AnimeFire, AnimesFHD, DattebayoBR, DonghuaNoSekai,
SuperAnimes. Doramas: DoramasOnline. TV ao vivo: BRFlixTV, EmbedTV, RedeCanaisTV,
TVACabo, PlutoTV. Esportes/replays: Footballia, WatchF1Full, WatchMMAFull.
Catálogo: RIVO, VilibazmioArchive.
`builds/plugins.json`: 34 entradas, **todas com código-fonte**. Órfãos em `builds/`
(artefato sem entrada no manifesto e sem código): `SuperFlix.cs3` + `SuperFlix.jar`
(artefato velho, não publicado), `Doramogo.jar`, `Goyabu.jar` (sem `.cs3`, sem diretório);
`R.jar`, `classes.jar`, `full.jar` são artefatos genéricos de build, não plugins.

### 1.3. Catálogos avulsos
`pluto-selecionados-catalog/manifest.json` e `vilibazmio-catalog/manifest.json` são
manifests de catálogo (não são addons de stream).

## 2. O problema do manifest

**Os dois manifests Stremio funcionam — testados hoje (2026-12-06):**
- TV: `GET .../manifest.json` → 200, JSON válido (`com.guirepo.tv.br`, v1.2.9).
- Sports: `GET .../manifest.json` → 200, JSON válido (`com.guirepo.sports.replays`, v1.0.0).

**O que não funciona — e por quê:**
- `https://raw.githubusercontent.com/guilhermehanti/guirepo/main/builds/repo.json`
  → 200, mas **não é um manifest Stremio**: é o manifesto de repositório de plugins
  CloudStream (`manifestVersion: 1`, `pluginLists: [.../builds/plugins.json]`). Não tem
  `id`, `version`, `types`, `resources` nem `catalogs`. Quem cola essa URL em
  "Instalar addon" recebe erro de manifest inválido — é o comportamento esperado.
- Consequência: **não há como instalar "o GuiRepo" (filmes/séries) como addon.**
  O caminho certo, segundo o próprio README, é instalar o `repo.json` em
  **Definições → Plugins → Adicionar repositório** (shortcode `guirepo`) e instalar
  os plugins `.cs3` um a um — e a parte de TV/esportes, como addons Stremio.
- Hipótese secundária (não reproduzida hoje): o manifest de Sports pode ter falhado
  para o Davi em outro momento — hoje ele responde 200 em ~1,2 s com catálogo, meta e
  stream funcionais (§3). Se voltar a falhar, vale retestar na hora.

## 3. Addons JS testados ao vivo (por mim)

### 3.1. TV (`com.guirepo.tv.br`) — FUNCIONA
- Catálogo: `GET /catalog/channel/guirepo-tv-catalog.json` → 200, 24 KB de canais.
- Stream Premiere 1: `GET /stream/channel/grtv:ch:premiere-1.json` → 200, **8 streams**
  (todas Rei dos Embeds, via proxy do Worker).
- Proxy de playback: `GET /live.m3u8?id=grtv%3Ach%3Apremiere-1&p=reidosembeds&label=Rei+dos+Embeds+-+Premiere+1`
  → 200, `#EXTM3U` válido, segmentos reescritos por `/seg.ts` (testado: playlist 986 B).
- RedeCanais TV continua morto (ver `GUIREPO-REDECANAIS-ANALISE.md` — probe no BeamUp:
  IP do servidor não passa no challenge dos espelhos).

### 3.2. Sports (`com.guirepo.sports.replays`) — FUNCIONA
- Catálogos: MMA 20 metas, F1 24 metas, Footballia 24 metas (todos 200).
- Meta UFC Riyadh: 200, 14 lutas. **Detalhe: o stream se pede pelo id da luta, não por
  `:1:1`** — `/stream/series/grsp:mma:ev:....:1:1.json` devolve `{"streams":[]}`; pelo
  id da luta (`grsp:mma:fight:...`) devolve **2 streams HLS** (Content.st e Vidara).
- Footballia exige conta gratuita (login do usuário, fora do addon — barrado como
  provider do King Cine por exigir credencial do usuário; e o `/configure` gera URL
  com e-mail/senha em Base64 reversível).

## 4. NetCine e UltraCineTV (plugins Kotlin)

### 4.1. NetCine — NÃO FUNCIONA (do servidor) · NÃO PORTÁVEL
- Host: `maskara.lat` (WordPress, mesmo site do `netcine.bid` — home com os mesmos
  8.477 bytes e os mesmos códigos de player, ex. `COGOD2002DUB`). Busca `?s=` funciona;
  página do título traz o iframe `hlsarchive.php?n=<CÓDIGO>&p=zorel` (player próprio
  `zorel`, o mesmo da investigação anterior).
- **100% WebView:** `usesWebView = true`. O `loadLinks` não extrai URL nenhuma: registra
  a sessão no `NetCineBrowserStream`, que abre um diálogo WebView interativo (o usuário
  precisa clicar em "Assistir Online"), intercepta a requisição do player e a serve ao
  ExoPlayer via proxy local `127.0.0.1`.
- Ao vivo: `maskara.lat/` 200; busca CdD acha o filme; `hlsarchive.php?n=COGOD2002DUB`
  → **200, 0 bytes**, com ou sem `Cookie: XCRF=XCRF` — idêntico ao `netcine.bid`.
  O link "Assistir Online" (`hls.php`) que a WebView deveria clicar **não existe** na
  página que o servidor entrega; o fluxo só acontece com IP móvel/residencial.
- **Veredito:** não funciona do servidor; não portável (WebView interativa + IP
  residencial; não existe cadeia HTTP implementável em Node). Nada de novo aproveitável.

### 4.2. UltraCineTV — FUNCIONA PARCIALMENTE · PORTÁVEL COM RESSALVAS
- Host: `ultracinetv.lat` → painel `painel-aso.sbs` (`/filme/<imdb>` e `/embed/<tmdb>`).
  Filmes: botões `[data-source]` → resolvers Abyss, Byse, UPNS, BrStream (HTTP puro);
  VidSrc exige WebView (decrypt ChaCha20 via WASM). Séries: o painel lista episódios,
  mas o `loadLinks` procura `[data-source]` na página `/episodio/<id>` — que **não tem
  nenhum**; a fonte vem embutida em JS (`play({... "source": "https://player.abyssplayer.com/..."})`).
  **Bug no plugin: episódios de série não resolvem como o código está.**
- **Abyss — cifra resolvida (ver §8):** CdD e BB 1x1 testados. Fetch da URL nativa
  (Range, Referer do player): **1 de 6 tocou da VM** — BB 1x1 Dublado 360p, 206,
  65.536 bytes, MP4 válido (`ftyp isom`, `avc1`, H.264). Os outros 5 deram 302 →
  túnel `trycloudflare.com` → **403**. Padrão por subdomínio/arquivo: quando o
  `*.sssrr.org` serve direto, funciona; quando redireciona para o túnel, o túnel
  bloqueia IP de datacenter.
- **Byse** (filme "O Último Judeu", `embedplaybyse.top`): cadeia completa reproduzida
  em Node/curl — details → captcha (PoW dificuldade **16, resolvido em ~0,5 s**) →
  verify `status: ok` → playback → AES-256-GCM decifrado → fonte **1080p HLS assinada**
  (expira em 3 h). **Mas o probe do `master.m3u8` deu 404 no SprintCDN** — upload morto.
  Só 1 arquivo Byse testado; não dá para generalizar.
- UPNS: morto para a chave testada (`/api/v1/video` e `/api/public/resolve` → 404).
  VidSrc: cadeia viva até o passo 2, mas exige WASM/WebView e é áudio EN (marginal
  para o PT-only). BrStream: nenhuma fonte desse tipo nos títulos amostrados.
- **Veredito:** funciona parcialmente (único stream comprovado de ponta a ponta a
  partir do servidor: BB 1x1 Dublado 360p via Abyss). **Portável com ressalvas:**
  mecanismo novo (nenhum provider do King Cine usa painel-aso/Abyss/Byse/UPNS/BrStream),
  resolvers Abyss e Byse são HTTP puro, sem WebView e sem login, e o PoW 16 do Byse
  (~0,5 s) cabe no timeout de 30 s. Mas: (1) taxa de acerto do Abyss a partir de IP de
  datacenter foi 1/6; (2) Byse precisa de re-teste com mais arquivos; (3) séries
  exigiriam corrigir o parser (ler o `play({...})` do JS); (4) o Abyss devolve MP4 com
  byte-range — em Node seria preciso servir o MP4 direto (com Range + Referer) ou
  remuxar para HLS. Recomendação: validar primeiro no BeamUp com vários arquivos
  Abyss/Byse antes de portar.

## 5. Vizer, TopFlix, RedeCanais VOD, BluDVPlay2, FilmeFlix

### 5.1. Vizer (plugin) — NÃO FUNCIONA · NÃO PORTÁVEL
- **Não é o Vizer da investigação anterior:** o plugin usa `mainUrl = https://vizer.courses`
  (não `vizer.love`), com player próprio — `GET /player/index.php?id={tmdbId}&audio={dub|leg}`
  → `sourcesToken` + cookies → `GET /player/sources.php?token=…` → MP4 direto. Não usa
  FSHD nem Abyss.
- Ao vivo: `vizer.courses/` e todas as rotas → **403 Cloudflare "Attention Required!"**.
  O site antigo (`vizer.love`) responde 200 e a busca funciona, mas o player do plugin
  não existe lá (404).
- **Veredito:** não funciona do servidor; não portável (bloqueado antes de qualquer passo).
  Ressalva: o bloqueio pode ser só do IP — não testado no celular.

### 5.2. TopFlix (`topflix.actor`) — FUNCIONA ✅ · PORTÁVEL (com uma trava)
- **Atenção: este NÃO é o TopFlix da investigação anterior.** O plugin usa
  `topflix.actor` + CDN `topflixfilm.live`, com API JSON direta. O `topflix2.cyou`
  investigado antes (419 em `POST /__siteplay/start`, fontes = embeds Superflix/WarezCDN)
  continua fechado — são sites diferentes com o mesmo nome.
- Mecanismo: busca `POST /` (`do=search`); página do título traz `itemId`; CDN lido de
  `/templates/common/localcdn.js`; `GET {cdn}/json?id={itemId}&version={0=Dublado,1=Leg}&season&series`
  → `video_url` (.m3u8 relativo), `video_subs` (.vtt) e árvore de temporadas/episódios.
  Sem login, `usesWebView = false`.
- Ao vivo (tudo 200, cadeia em ~2–4 s): busca CdD/BB acha os títulos; CdD `itemId = 896`,
  BB `2797`; JSON CdD → `video_url: /a1/out/old/6/896/896_429118174cidade-de-deus.m3u8`
  (Dublado); BB dub/leg com `.vtt` de legenda (200, 39 KB). Master CdD: 200, `#EXTM3U`,
  143 KB, **777 segmentos, ~2h09 (filme completo)**; segmento 0: 200, 290 KB,
  `video/mp2t`, ffprobe **h264 1324×720 (720p)**. Master BB dub: 200 (intermitente —
  502 em ~metade das tentativas), 349 segmentos, ~58 min, segmento **640×360 (360p)**.
  Master BB leg: 502 em 3 de 4 tentativas. Segmentos em `v-br-*.printhouse.casa`, URLs
  assinadas (`md5=…&expires=…`, expira **~3 h após o teste**) — resolver fresco por
  request, fora do cache de 10 min. O master funciona até sem `Referer`.
- **Veredito: FUNCIONA** (CdD 720p provado de ponta a ponta; BB dub 360p provado, com
  502 intermitente; leg do BB instável). **Portável ao King Cine — SIM:** HTTP puro,
  sem login/WebView/captcha, PT DUB+LEG, mecanismo novo (nenhum provider atual usa
  `topflixfilm.live` — não é duplicata). **Duas travas fora do código:** (1) a lista
  NÃO PODE do Davi cita "SuperFlixAPI/TopFlix" — usar esse nome exige reversão explícita
  dele, pois o site é outro mas o nome é o mesmo; (2) qualidade varia por título
  (CdD 720p, BB 360p) e os 502s pedem retry.

### 5.3. RedeCanais VOD — NÃO FUNCIONA · NÃO PORTÁVEL
- Host `redecanais.sk` (301 → `ww1.redecanais.ga`). Busca `GET /search.php?keywords=`;
  página do título → iframe `player3/server.php` ou `/embed.php` → `var SRC` → stream.
  Sem login. **Se houver challenge Cloudflare, o plugin cai num fallback WebView
  visível** (`RedeCanaisBrowserStream`): o usuário completa a verificação e o plugin
  captura a URL — incompatível com addon de servidor.
- Ao vivo: só a homepage passa; busca, catálogo e load morrem todos em **403**.
- **Veredito:** não funciona; não portável — mesmo muro do addon de TV.

### 5.4. BluDVPlay2 — NÃO FUNCIONA · NÃO PORTÁVEL
- Host `bludvplay2.com`; DooPlayer v2 → `embed_url` → dispatch por host: `mgeb.lat`
  (FirePlayer HLS), `watch.brstream.cc` (BrStream), Abyss, UPNs, `embedplayapi.top`.
  VidFast e VidSrc direto exigem WebView; WarezCDN/SuperflixAPI vão para WebView.
- Ao vivo: site **403 WAF duro**; `mgeb.lat/` e `/embed/tt0317248` → **000 (não conecta,
  morto)**; `embedplayapi.top` → 403 challenge; `embedplay.vip` → 403.
- **Veredito:** não funciona; não portável. Nota: o `mgeb.lat` era o "Servidor BR 2" do
  RedeCanais antigo — hoje não responde.

### 5.5. FilmeFlix — FUNCIONA PARCIALMENTE · PORTÁVEL COM RESSALVAS
- Host `filmeflix.space` → `filmeflix.boats`. Busca `?s=`; página do título →
  `.dooplay_player_option` → `POST /wp-admin/admin-ajax.php` (`doo_player_ajax`) →
  `embed_url` → Abyss (mesmo `AbyssResolver` do BluDVPlay2) ou VidMoly (regex `.m3u8`).
  `usesWebView = false`, sem login.
- Ao vivo — Cidade de Deus (post 185, Dublado): busca e página 200; ajax opt 1 →
  `vidmoly.org/embed-….html` → `.m3u8` em `prx-1353-ant-23.vmpx.online`, mas o master
  dá **403 nginx** em todas as variantes; ajax opt 2 → `player.abyssplayer.com/JYTM48Ak04`
  → blob `datas` presente → decrypt replicado (ver §8) → MP4 **480p / 720p / 1080p**,
  todos `status: true`. URL nativa do plugin (`.../sora/...`) → 302 → túnel
  `trycloudflare.com` → **403 WAF**. **Atalho `fristDatas` (não usado pelo plugin):**
  `.fd` direto em `sssrr.org` → **206, Range funciona**; 1º bloco de 64 KB decifrado
  dá `\0\0\0 ftypmp42` — MP4 válido.
- Breaking Bad 1x1: **título ausente do catálogo** (a busca retorna lista genérica).
  Séries existem estruturalmente (`/series/american-horror-story/` 200, com episódios).
- **Veredito:** funciona parcialmente. **Portável com ressalvas:** o mecanismo Abyss é
  replicável em Node sem WebView, e o `fristDatas` dá URL direta que funciona — mas é
  um desvio do código do plugin (ele usa a URL `sora`, que morre no túnel), a validar
  quanto a estabilidade/expiração dos hosts `sssrr.org`. Não é duplicata (o King Cine
  não tem Abyss). Não portar como está; só o celular prova playback.

## 6. Overflix, NoveFlix, ComandoPlay, Seekee, PobreFlixTV, ReiDosEmbeds

### 6.1. Overflix — NÃO FUNCIONA (da VM) · PORTÁVEL EM TESE, NÃO NA PRÁTICA
- Host `overflix.cafe` (VideoBox). Busca AJAX; ficha com `data-video-id`/`data-tmdb-id`;
  `playerData` → MixDrop, DoodStream, Streamtape e **Byse** (resolver próprio).
  Sem WebView, sem login.
- Ao vivo: home/busca/`playerData` 200 — CdD e BB 1x1 achados, com `servers_dub` (só
  dublado para CdD). **Byse:** `details` 200 → `captcha` 200, **`pow_difficulty: 16`**
  (não 12 como no Pomfy) — cadeia para no PoW. **MixDrop:** packer desempacotado OK →
  MP4 em `w9iuf7sh.mxcontent.net`, mas **403** em GET e Range. **DoodStream:** 403
  Cloudflare.
- **Veredito:** catálogo 100% OK, mas nenhum host entrega URL final reproduzível da VM.
  Fonte nova (Byse/MixDrop/Dood), mas nada provado ponta a ponta. Byse com dificuldade
  16 estoura o timeout de 30 s (benchmark do Pomfy: 18–87 s em Node).

### 6.2. NoveFlix — NÃO FUNCIONA · NÃO PORTÁVEL
- Host `noveflix.lol` → `noveflix.plus`. Só novelas/séries (DooPlay WP). Busca `/?s=`;
  ficha → `doo_player_ajax` → `embed_url` → painel → `liberar.php`.
- Ao vivo: home 200; busca Avenida Brasil acha o título, mas a página **não tem
  nenhuma opção de player** (zero `[data-post]`, zero iframe, zero link de capítulo) —
  o site mudou de tema (agora "nflix") e a cadeia não existe mais no HTML. CdD: falso
  positivo ("Pé na Jaca"); BB: 0 resultados.
- **Veredito:** não há o que portar; catálogo é só novelas.

### 6.3. ComandoPlay — FUNCIONA PARCIALMENTE · NÃO VALE PORTAR (DUPLICATA)
- Host `comandoplay.tv` (WordPress MovieWP). Busca `/?s=`; ficha traz `var streaming`
  e resolvers próprios: **BrStream** (`watch.brstream.cc` → `var video {uid,md5,id}` →
  `/m3u8/<uid>/<md5>/master.txt`), **EmbedPlay.icu**, **UPNs** (AES-CBC, chave fixa),
  **MixDrop**, **FirePlayer** (`embedplayer2.xyz` → `securedLink`). Sem WebView/login.
- Ao vivo: busca CdD acha a **série "Cidade de Deus: A Luta Não Para"** (não o filme
  2002); Breaking Bad: 0 resultados. Cadeia BrStream S1E1 **provada ponta a ponta**:
  `watch.brstream.cc` 200 → master → **200, `#EXTM3U`, 720p máx** → variante 720p 200 →
  segmento `.ts` 200, `video/mp2t`, 7,1 MB.
- **Veredito:** funciona parcialmente, mas **não vale portar: o BrStream é duplicata do
  CineAgora** (que já resolve `watch.brstream.cc` no King Cine); o FirePlayer/
  `embedplayer2` é **duplicata do EmbedMovies**; MixDrop deu 403 no Overflix; UPNs e
  EmbedPlay.icu não foram testados.

### 6.4. Seekee — FUNCIONA PARCIALMENTE (mídia 403) · PORTÁVEL EM TESE
- Hosts `es.cuevana4br.com` (+ espelhos Cuevana). Busca na API
  `h5-api.otv.cc/quan/h5/search/search` com **assinatura própria reproduzível**
  (RSA-2048 + AES-128-ECB + MD5); ficha nos espelhos (`__NEXT_DATA__` → `mediaInfoList`,
  `dubbingList`, legendas); `loadLinks` emite as URLs `mediaInfoList` direto como M3U8.
  Sem WebView/login.
- Ao vivo (protocolo reimplementado em Node): busca CdD → 200, "[Áudio Português-BR]
  Cidade de Deus"; BB → 5 hits, "[Português Dublado] Breaking Bad Temporada 1".
  Host principal e `h5.onfilom.com` → 403 Cloudflare, mas **todos os 6 espelhos dão 200**.
  CdD: áudio `pt`, legenda PT; `mediaInfoList` → `delivery-limit.cuevana19.com/<hash>/<hash>`
  (720/540/360). **Mas a mídia dá 403 Akamai "Access Denied"** em GET e Range, com
  qualquer Referer — nos dois títulos.
- **Veredito:** busca+ficha+URL final resolvem, mas o CDN barra o IP da VM. **Portável
  em tese** (HTTP puro, assinatura reproduzível em Node), **não provado ponta a ponta**;
  só o celular (ou o BeamUp) provaria se o 403 é gate de IP datacenter. **Fonte nova**
  (Cuevana/Onfilom — não está no King Cine).

### 6.5. PobreFlixTV — NÃO FUNCIONA (da VM) · NÃO PORTÁVEL
- Host `pobreflixtvfilmes.com` → `pobreflixtv.now`. Busca `/buscar?q=`; ficha → link
  `plenoflu.com/movie/<imdb>` → Plenoflu `POST /api` → VaiQueCol (`vaiquecol.com/embed2/<id>`
  → FirePlayer → `securedLink`). O resto (SuperFlix, WarezCDN, VidSrc, StreamBetter)
  vai **só por WebView**: diálogo com WebView, o usuário valida Cloudflare/clica
  "Iniciar vídeo", e um servidor local em `127.0.0.1` re-serve o HLS capturado.
- Ao vivo: busca CdD/BB 200 e fichas 200 → `plenoflu.com/movie/tt0317248`. Aí tudo
  morre: Plenoflu `POST /api getPlayer` → **403 "Acesso proibido"**; VaiQueCol →
  **403 WAF**; SuperFlix e WarezCDN → **403**.
- **Veredito:** não funciona; não portável (o único caminho direto morre no WAF e o
  resto é WebView com interação do usuário).

### 6.6. ReiDosEmbeds (plugin) — NÃO FUNCIONA via HTTP puro · NÃO PORTÁVEL
- Só `TvType.Live` — canais + agenda, sem VOD (CdD/BB N/A por desenho). Canal → iframe
  `#play-inner-frame`; `resolvePlayer` segue iframes até `var sources = […]`.
- Ao vivo: home 200 (36 cards na 1ª página); canais apontam para `v1.rdembed.online/<canal>`;
  o HTML é **JS ofuscado** (anti-sandbox) — sem `var sources`, sem iframe, sem `.m3u8`
  no HTML estático. O player só é montado em runtime por JS.
- **Veredito:** não funciona via curl/HTTP puro; não portável (JS + TV ao vivo, fora do
  escopo VOD do addon).

### 6.7. Duplicatas confirmadas — BRFlix, CineAgora, Kairou: SIM, os mesmos
- **BRFlix — MESMO:** GuiRepo `brflix.lat` (+ `embed-api.clickhost.xyz`) × King Cine
  `brflix.js` (mesmos endpoints `zeus-resolve`/`best-stream-resolve`).
- **CineAgora — MESMO:** GuiRepo `cineagora.club` → `watch.brstream.cc` × King Cine
  `cineagora.js` (mesmo host).
- **Kairou — MESMO:** GuiRepo `kairou.space` → `GET /api/extract?tmdbId=…` × King Cine
  `kairou.js` (mesmo endpoint).

## 7. Animes, doramas, catálogo e TV (inventário curto)

Fora do escopo VOD do King Cine; nenhum vale portar. "403" = Cloudflare com bot-gate
para IP de datacenter (site no ar, bloqueado para o servidor).

| Plugin | Conteúdo | Host | Mecanismo | Site no ar? | Login/WebView? |
|---|---|---|---|---|---|
| AniTube | Animes dub/leg | `anitube.zip` | Scrape; iframes `#blog2`/`#blog1`, extrator decodifica param `d=` → m3u8 | 200 | Não / não |
| AniTubeDesenhos | Desenhos, animes/filmes dublados | `anitube.biz` | Scrape; iframes `anivideo.net` (regex `file:`) ou `blogger.com/video.g` (token base64 → `googlevideo.com`) | 200 | Não / não |
| AnimeFire | Animes e filmes anime | `animefire.one` + `api.animefire.one` | API JSON própria; `loadLinks` devolve M3U8 diretos (até 1080p, dub/leg) | **403 CF** (site e API) | Não / não |
| AnimesFHD | Animes e filmes anime | `animesfhd.net` | API JSON própria; episódio traz vários `sources` (AnimeFire HLS, TopAnimes, Homura MP4, Dattebayo R2…); legendas ASS | **403 CF** | Não / não |
| DattebayoBR | Animes, tokusatsus, doramas, donghuas | `dattebayo-br.com` | Scrape; vídeo = MP4 direto no Cloudflare R2, **mas** exige dança de token (POST em `ads.animeyabu.net` → token → params de auth) | **403 CF** | Não / não |
| DonghuaNoSekai | Donghuas legendado | `donghuanosekai.com` | WP; catálogo via `admin-ajax.php`; `[data-video-url]` → iframe com `.m3u8` direto | 200 | Não / não |
| SuperAnimes | Animes e filmes anime | `animestvs.org` + `api.animestvs.org` | API JSON própria; `loadLinks` devolve URLs diretas do catálogo | Site 200, **API 403 CF** | Não / não |
| DoramasOnline | Doramas e filmes asiáticos | `doramasonline.net` | Scrape WP; `admin-ajax.php` (`doo_player_ajax`) → embeds por host (booonceivu/cdn9 → HLS/MP4 + legenda PT; csst/incvideo → MP4) | 200 | Não / não |
| RIVO | Filmes/séries/animes (catálogo TMDB) | `f.rivo.st` | Busca/catálogo via espelhos TMDB; `GET /api/servers` (Oracle, Phoenix, Kraken, Zenith) → `GET /api/source/movie\|tv/<tmdbId>?server=<id>` → `{sources:[{kind: hls\|mp4, url, quality}], subtitles}`; HLS probado p/ faixas de áudio PT/EN | 200 (home); `/api/servers` 403 sem os headers do plugin | Não / não |
| PlutoTV | Filmes, séries, animes (VOD oficial) | `pluto.tv` | API oficial; HLS republicado por servidor local embutido (rebase da playlist) | 200 | Não / não |
| VilibazmioArchive | Filmes cult / cinema mundial (só filmes) | `archive.org` (+ Google Sheets público) | Catálogo = planilha pública com IDs do Archive.org; `loadLinks` devolve arquivos diretos (`archive.org/download/…`, MP4/MKV) + legendas | 200 | Não / não |
| EmbedTV | TV ao vivo + eventos | `embedtv.my` / `w1.ebtv.lat` | Scrape → `LiveTvSupport.embed` resolve o player | 200 | Não / não |
| TVACabo | TV ao vivo + agenda | `tvacabo.top` | `json.php` + `esporte.html`; cadeia de players (ReiDosEmbeds, EmbedTV, `data-c`, DASH ClearKey) | 200 | Não / não |
| BRFlixTV | TV ao vivo + agenda | `brflix.online` | API JSON oficial (`/api/live/channels`, `/api/live/eventos`, `/api/resolve/<slug>`) | 200 | Não / não |

**RIVO — detalhe:** o stream vem da API própria (`f.rivo.st/api/source/...`, 4 servidores
nomeados). O plugin **não** abre trailer do YouTube — a conclusão de novembro ("sem player
próprio, só trailer") está errada para esta versão do plugin, e o teste do Davi em
2026-12-06 (retorna stream) é consistente com o código. Há PT previsto no código
(detecção de "Dublado"/"Legendado"/"Dual Áudio", legendas pt-BR em prioridade 0), mas
não garantido por título — na prática o conteúdo servido é majoritariamente EN.
**Veredito mantido: não vale para o King Cine** (EN-first, sem garantia de PT).

## 8. Achado transversal — o Abyss foi decifrado (2 confirmações independentes)

A `VIZER-INVESTIGACAO.md` deixava os filmes travados no Abyss ("blob cifrado, falta
replicar o decrypt"). O `AbyssResolver` + `AbyssProtocol` do GuiRepo resolvem isso,
confirmado ao vivo em dois plugins:
- FilmeFlix, CdD: `datas` (base64 → JSON com `media` cifrado) decifra com **AES-256-CTR,
  chave = MD5-hex ASCII de `{user_id}:{slug}:{md5_id}`** (ex.: `502982:JYTM48Ak04:32379890`)
  → MP4 480p/720p/1080p; o atalho `fristDatas` (`.fd` direto em `sssrr.org`) dá 206 com
  Range e o 1º bloco decifra para MP4 válido (seed = nome do arquivo).
- UltraCineTV, BB 1x1: mesmo protocolo; URL nativa via `legacyToken` (AES-256-CTR da rota
  `/mp4/<md5_id>/<res_id>/<size>?v=<slug>`, chave = MD5 dos dígitos do tamanho).

Isso potencialmente destrava também os **filmes do FSHD/Vizer** (mesmo host
`abyssplayer.com`, mesmo formato `datas`) — não testado aqui; fica como próximo passo
óbvio antes de descartar o FSHD-filmes. O bloqueio restante do Abyss não é mais a
cifra — é o fetch da mídia a partir de IP de datacenter (túneis `trycloudflare.com`
dão 403; 1 de 6 URLs tocou da VM).

## 9. Tabela-resumo — o que funciona e o que vale portar

| Provider | Funciona (do servidor)? | Portável ao King Cine? | Fonte nova? |
|---|---|---|---|
| **TopFlix (`topflix.actor`)** | **Sim** (CdD 720p, BB dub 360p) | **Sim** — HTTP puro, DUB+LEG | Sim (`topflixfilm.live`) |
| UltraCineTV (Abyss) | Parcial (BB 1x1 dub 360p; 1/6 fetches) | Com ressalvas (validar no BeamUp) | Sim (painel-aso/Abyss) |
| FilmeFlix (Abyss) | Parcial (CdD até o Abyss; `fristDatas` 206) | Com ressalvas (desvio do plugin) | Sim (Abyss) |
| Seekee (Cuevana) | Parcial (cadeia OK; mídia 403 Akamai) | Em tese (falta prova no celular/BeamUp) | Sim (Cuevana/Onfilom) |
| ComandoPlay (BrStream) | Parcial (série 720p provada) | Não vale — duplicata (CineAgora/EmbedMovies) | Não |
| Overflix (Byse) | Não (PoW 16; MixDrop/Dood 403) | Em tese, não na prática | Sim, sem prova |
| NetCine | Não (WebView + IP gate) | Não | Não (mesmo `zorel`) |
| Vizer (plugin) | Não (`vizer.courses` 403) | Não | — |
| RedeCanais VOD | Não (403; fallback WebView) | Não | Não |
| BluDVPlay2 | Não (403; `mgeb.lat` morto) | Não | — |
| NoveFlix | Não (site mudou; só novelas) | Não | Não |
| PobreFlixTV | Não (tudo 403; resto WebView) | Não | Não |
| ReiDosEmbeds | Não via HTTP (JS ofuscado; só TV) | Não | Não |
| BRFlix / CineAgora / Kairou | (não testados a fundo — já estão no King Cine) | Duplicata confirmada | Não |
| Animes (7) / Doramas / RIVO / PlutoTV / Vilibazmio | Sites no ar (4 com 403 CF da VM) | Não (fora do escopo) | — |
| TV addon (5 providers) | **Sim** (Premiere 1: 8 streams; `/live.m3u8` válido) | N/A (TV, fora do escopo VOD) | — |
| Sports addon (3 providers) | **Sim** (MMA/F1/Footballia; stream pelo id da luta) | N/A (replays, fora do escopo) | — |

**Saldo: 1 portável com prova (TopFlix), 3 portáveis com ressalvas (Abyss ×2, Seekee),
0 de 6 na leva Overflix/NoveFlix/ComandoPlay/Seekee/PobreFlixTV/ReiDosEmbeds com prova
ponta a ponta.**

## 10. Recomendações

1. **TopFlix — único portável com prova.** Antes de portar, o Davi precisa reverter
   explicitamente o NÃO PODE ("SuperFlixAPI/TopFlix") — o site é outro
   (`topflix.actor`, não `topflix2.cyou`), mas o nome é o mesmo. Implementação: busca
   `POST /` → `itemId` → `GET {cdn}/json?id=…&version=…` → `video_url` (resolver fresco
   por request, fora do cache de 10 min — URLs assinadas expiram em ~3 h; retry nos 502).
2. **Abyss — validar no BeamUp antes de portar.** A cifra está resolvida; falta saber
   se o IP do BeamUp busca os arquivos melhor que a VM (1/6 aqui). Um probe como o do
   RedeCanais/Netcine, com 4–6 URLs Abyss (FSHD-filmes incluído), decidiria. Se passar,
   o port destrava os filmes do FSHD/Vizer também.
3. **Seekee — só o celular/BeamUp prova.** Cadeia completa resolvida; o 403 Akamai pode
   ser só gate de IP datacenter.
4. **Netcine/Vizer(plugin)/RedeCanais/BluDVPlay2/PobreFlixTV/NoveFlix/ReiDosEmbeds:**
   nada a fazer — mortos, WebView ou duplicata.
5. **Manifest:** não há nada para consertar no GuiRepo — os dois manifests funcionam.
   O que não existe é um addon Stremio de filmes/séries; quem quiser o conteúdo VOD
   dele instala os plugins `.cs3` pelo `repo.json` na seção de Plugins, não de Addons.
