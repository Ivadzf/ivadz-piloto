# Fork brunosoares9/nuvio-fontes-ptbr-plugin — análise para o King Cine

Data: 2026-12-08 · Veredito: **56 providers na fork; 11 são fontes novas de filmes/séries — 2 PORTÁVEIS (topfilmes, seudorama), 5 PRECISAM DE PROVA (cineveo, megaembed, vaqueirofilmes, dooplay, doramasonline), 4 NÃO PORTÁVEIS. O resto é duplicata (7), já vereditado (9), torrent (11) ou anime (17).**

## O que a fork é

- Repositório público **`brunosoares9/nuvio-fontes-ptbr-plugin`**, fork do
  `nathanael540/nuvio-fontes-ptbr-plugin` (GPL-3.0), plugin Nuvio construído
  por agente de IA sob OpenSpec. É a fonte do provider **cineagora**, que já
  está no King Cine desde a v0.4.1 (o projeto original do nathanael540 foi
  usado no repo de plugins do Davi).
- **`src/manifest.json` lista 56 scrapers.** `providers.md` traz a tabela de
  verificação online da fork (última verificação **2026-11-20 a 2026-11-24**).
  `rejected-providers.md` lista TorrentFilmesX, Raflix, AnimeTR, VidSrc,
  Pobreflix HD (.li), RedeFlix (`redeflixapi.click` — Turnstile + API exige
  usuário/senha; **outro backend**, não é o RedeFlix do King Cine) e Donghua
  No Sekai.
- Além dos providers, a fork tem README, manifest, `providers.md`,
  `rejected-providers.md`, arquivo de changes OpenSpec e catálogos de teste
  (`test/online/catalogs/movie.json` com 69 títulos, `tv.json`) — nada disso
  muda a análise; as datas/scores da `providers.md` são citados abaixo.
- **O original descontinuado:** `nathanael540/nuvio-fontes-ptbr-plugin` está
  **arquivado** no GitHub e a branch `main` **não tem mais `src/`**
  (`manifest.json` dá 404 no `main` e no `master`; `tree/main/src` dá 404).
  A fork do brunosoares9 é a única cópia viva dos providers; não dá para
  comparar provider a provider com o original a partir do `main`.

## Método (e limite dele)

- A fork foi lida **só como texto** (clone em `/tmp/fork-brunosoares`; nada
  foi executado, importado ou copiado dela — o código dela nunca rodou).
- Verificação ao vivo **da VM, com probes próprios** (Node/curl, não o código
  da fork), títulos de controle **Cidade de Deus (TMDB 598 / tt0317248)** e
  **Breaking Bad 1x1 (tt0903747)**; para os providers de dorama, os controles
  foram **Pousando no Amor (TMDB 94796)** e **Round 6 (93405)**, que são os
  títulos do catálogo de teste da própria fork.
- Regra aplicada: sem afirmar portabilidade sem a cadeia provada até o arquivo
  de vídeo; sem afirmar impossibilidade só porque a VM foi bloqueada — exceto
  muro por desenho (token por usuário, requisição selada, Turnstile, login).

## Contagem: 56 providers

| Grupo | Qtd | Providers |
|---|---|---|
| **Duplicados** (já no King Cine) | 7 | brflix, cineagora, embedmovies, fshd, kairou, pomfy, primeflix |
| VenoPlay (está na fork, removido do King Cine na v0.3.0) | 1 | venoplay |
| **Já vereditados** no `LISTA-PORTAR.md` (não entram de novo) | 9 | rivo, doramogo, seekee, overflix, pobreflixtv, noveflix, vizer, redecanais, redecanais-deals |
| **Torrents** (fora do escopo: addon é stream-only) | 11 | filmestorrent, baixarfilmestorrent123, baixetorrent-org, magnetbr, therarbg, torrentio, betor, starckfilmes, limefilmes, baixacine, baixarapido (meta, 11 catálogos, magnet/infoHash) |
| **Anime** (fora do escopo: addon é filme/série) | 17 | animefire, anitube, oxeanimes, animy, anibunker, animezey, animesdigital, animesfhd, animesonlineblue, animeq, animesonlinecc, animeshd, anizero, superanimes, topanimes, dattebayo, otakulogia |
| **Novos candidatos** (filmes/séries) | 11 | cineveo, topfilmes, megaembed, amyflix, dooplay, vaqueirofilmes, doramasonline, seudorama, fireplayer, tokyvideo, pobreflix-nixplay |

## Duplicados (7) — não recomendar de novo

| Provider | Fonte | Nota |
|---|---|---|
| **cineagora** | CineAgora | **A duplicata conhecida** — é a fonte do projeto original do nathanael540; está no King Cine desde a v0.4.1. Não recomendar de novo. |
| **brflix** | BRFlix | Já no King Cine. |
| **embedmovies** | playerflix.ink (`/inc/Ajax.php`) | Já no King Cine (o provider EmbedMovies resolve por essa cadeia). |
| **fshd** | FSHD (`fshd.link`) | Já no King Cine (v0.5.0–v0.6.0). |
| **kairou** | Kairou API | Já no King Cine (quebrado; fix especificado em `KAIROU-DIAGNOSTICO.md`, go adiado pelo Davi). |
| **pomfy** | pomfy.my (Byse) | Já no King Cine (v0.8.0). |
| **primeflix** | primeflix.sh | Já no King Cine. **Não é** o `primeflix.lat` da leva Telegram Superflix (outro serviço, mesmo nome). |

**VenoPlay** está na fork mas foi **removido do King Cine na v0.3.0** — não
re-adicionar.

## Já vereditados (9) — sem linha nova no `LISTA-PORTAR.md`

- **rivo** — **FECHADO 2026-12-08**: probe no BeamUp deu **403 nos 5
  servidores, CdD e BB 1x1 (0 sources)** — "só IP residencial/móvel".
  MovieBox fica. Ver `RIVO-REVISAO.md`.
- **doramogo** — decoy de 2 s em todo `.ts` (probe BeamUp confirmou); fechado.
- **seekee** — cadeia resolvida em Node, mídia 403 Akamai da VM; depende de
  prova no celular/BeamUp.
- **overflix, pobreflixtv, noveflix, vizer, redecanais, redecanais-deals** —
  vereditos existentes no `LISTA-PORTAR.md` §3 (Overflix PoW 16, PobreFlixTV
  Plenoflu/VaiQueCol 403, NoveFlix só novelas, Vizer `vizer.courses` 403,
  RedeCanais challenge do Cloudflare, redecanais-deals = mesmo backend).

## Torrents (11) e anime (17) — fora do escopo

- **Torrents:** filmestorrent, baixarfilmestorrent123, baixetorrent-org,
  magnetbr, therarbg, torrentio, betor, starckfilmes, limefilmes, baixacine,
  baixarapido. O King Cine é stream-only; magnets não entram.
- **Anime:** animefire, anitube, oxeanimes, animy, anibunker, animezey,
  animesdigital, animesfhd, animesonlineblue, animeq, animesonlinecc, animeshd,
  anizero, superanimes, topanimes, dattebayo, otakulogia. A tabela da fork
  mostra alguns resolvendo títulos de filme/série, mas são filmes/séries de
  anime — vertical fora do King Cine. (Ex.: animefire usa API JSON pública
  `api.animefire.one`, HLS, dublado/legendado — funcionaria, mas é anime.)

## Tabela curta — os 11 novos

| Provider | Fonte | Veredito (uma frase) |
|---|---|---|
| **topfilmes** | `topfilmes.biz` (MP4 direto) | **PORTÁVEL** — cadeia provada até MP4 206 (CdD); filmes só, sem login/captcha. |
| **seudorama** | `serv01.meusdoramas.club` API → Blogger/Google Video | **PORTÁVEL** — API pública sem chave; MP4 206 por itag (Pousando no Amor e Round 6); doramas só. |
| **cineveo** | `cineveo.cfd` API JSON (dub/leg) | **PRECISA PROVA** — API direta seria port limpo, mas Cloudflare dá 403 na VM. |
| **megaembed** | `megaembed.com` / `mgeb.lat` / `mgeb.space` | **PRECISA PROVA** — `/embed/<tmdb>` → `var sources`, mas Cloudflare "Just a moment..." 403 na VM. |
| **vaqueirofilmes** | `vaqueirofilmes.com` → EmbedPlay → Byse | **PRECISA PROVA** — botões EmbedPlay existem, mas `embedplayapi.top` não conecta da VM. |
| **dooplay** | Meta: 5 sites DooPlay → plenoflu/myembed | **PRECISA PROVA** — chega até o plenoflu, mas o plenoflu não entrega URL de vídeo da VM; 3/5 fontes morrem no myembed. |
| **doramasonline** | `doramasonline.net` (DooPlay) | **PRECISA PROVA** — ficha carrega, mas a lista de episódios não vem renderizada na resposta da VM. |
| **amyflix** | `amyflix.net` (DooPlay) | **NÃO PORTÁVEL p/ o King Cine** — nicho GL (filmes sáficos); CdD dá "Nenhum resultado". |
| **fireplayer** | plenoflu + playerflix.ink + GStream | **NÃO PORTÁVEL** — playerflix é duplicata do EmbedMovies; GStream morre no embedplayer2 sem arquivo; plenoflu sem URL extraível. |
| **tokyvideo** | `tokyvideo.com` | **NÃO PORTÁVEL** — portal de vídeos de usuários, não catálogo de filmes/séries (fork: 1/5). |
| **pobreflix-nixplay** | NixPlay (`nixplay.lat`) | **NÃO PORTÁVEL (morto)** — nixplay virou Xtream (401); a própria fork registra 403 "Conta expirada". |

## Os 2 portáveis — cadeia provada e caminho do port

### 1. topfilmes — `topfilmes.biz` (filmes só)

- Site PT-BR, Dublado + Legendado, 360/720, sem login/captcha/credencial.
- **Cadeia provada ao vivo (CdD):**

| Passo | Resultado |
|---|---|
| `GET /busca?q=Cidade+de+Deus` | **200**, 39.053 bytes; ficha `/assistir/cidade-de-deus` |
| `GET /assistir/cidade-de-deus` | **200**; players `/player/cidade-de-deus?player=1`; abas `dub` + `leg` |
| `GET /player/cidade-de-deus?player=1` | **200**, 1.008 bytes; `<source src="//topfilmes.biz/direct/mf/1059/e7242f15b41a02fff8ace1086b407a2b/hd?expires=Qkd4NUFHTDNBd3gzWkQ9PQ==">` |
| `HEAD Range` no MP4 direto | **HTTP 206, `video/mp4`** (sem Referer) |

- **Caminho do port:** `providers/topfilmes.js` — busca `/busca?q=<título>`
  → ficha `/assistir/<slug>` → `/player/<slug>?player=<n>` (um `n` por
  opção dub/leg) → `<source src>` → MP4 direto. **Resolver fresco por
  request** (fora do cache de 10 min, como WatchPlay/FSHD): a URL direta tem
  `?expires=` e expira. Fork: filme 3/5, verificado 2026-11-20.
- **Não é** o `topflix2.cyou` encerrado nem a rede SuperflixAPI/WarezCDN —
  outro site, MP4 direto, sem `__siteplay`.

### 2. seudorama — API pública + Blogger (doramas/séries só)

- API pública, sem chave/conta/cookie:
  `GET https://serv01.meusdoramas.club/posts/get-video.php?episode_number=1&season_number=1&tmdb=94796`
  → `{"success":true,"videoUrl":"https://www.blogger.com/video.g?token=..."}`.
- A página do Blogger publica `streamingData` com URLs
  `googlevideo.com/videoplayback` por **itag** (18 = 360p, 22 = 720p,
  37 = 1080p); o fluxo `sabr` fragmentado é descartado. Desescape na ordem
  certa (`\uXXXX`, `\/`, `&quot;`, `&amp;`) — sem ele o `itag` não aparece
  (a primeira tentativa desta análise falhou por isso).
- **Cadeia provada ao vivo:**

| Título | Resultado |
|---|---|
| Pousando no Amor (94796) s1e1 | API 200 `success=true`; 4 URLs com itag (18, 22); **GET Range itag 18 e 22 → HTTP 206 `video/mp4`** |
| Round 6 (93405) s1e1 | API 200 `success=true`; itag 22 → **HTTP 206 `video/mp4`** (itag 18 falhou 1x por erro transitório de fetch) |

- **Caminho do port:** `providers/seudorama.js` + `lib/blogger.js` — API →
  `video.g` → desescapar → extrair `videoplayback` com `itag` numérico →
  MP4 progressivo direto. **Resolver fresco por request** (token do Blogger
  e URLs do Google Video são assinadas por request). Séries/doramas só
  (filmes ❌ na tabela da fork). Fork: tv 3/5, verificado 2026-11-20.

## Os 5 que precisam de prova

### 3. cineveo — `cineveo.cfd` (API JSON direta)

- `GET /api?action=details&type=movie|series&id=<tmdbId>` → JSON com
  `servers` agrupados `dub` (Dublado) e `leg` (Legendado), `mp4`/`hls`.
  Secundária: `pobreflixfree.homes`. Fork: filme **5/5**, tv **4/5**,
  verificado 2026-11-23.
- **VM: 403 Cloudflare na raiz e na API** (mesmo com `Referer` e
  `X-Requested-With`). Não é muro por desenho — precisa de **probe no
  BeamUp ou teste no celular**: se passar, o port é limpo
  (`providers/cineveo.js`: API → `servers.dub`/`leg` → MP4 direto ou HLS
  pelo proxy).

### 4. megaembed — `megaembed.com` / `mgeb.lat` / `mgeb.space`

- `GET /embed/<tmdbId>` (filme) ou `/embed/<tmdbId>/<temporada>/<episódio>`
  → `var sources` JSON → `file` mp4/hls. Fork: filme 3/5, tv **5/5**,
  verificado 2026-11-20.
- **VM: 403 Cloudflare "Just a moment..."** (provado por curl; `mgeb.lat`
  nem conecta da VM). Precisa de **probe no BeamUp ou teste no celular**.
  Port, se provado: `providers/megaembed.js` — página do embed →
  `sources[]` → `file` (HLS pelo proxy, MP4 direto), espelhos em ordem.

### 5. vaqueirofilmes — `vaqueirofilmes.com` (filmes só)

- Busca WordPress `/wp-json/wp/v2/search` → ficha `[movie]`
  `/pt/movie/city-of-god/` → variante `?video=0` → botões `.vp-source-btn`
  → opção **EmbedPlay** (`embedplayapi.top`) → fluxo **Byse**
  (`embedplaybyse.top`, igual ao do Pomfy) → HLS. Fork: filme 3/5,
  verificado 2026-11-20. Atenção: a busca mistura posts de torrent com a
  ficha de streaming — filtrar por `subtype: movie`.
- **VM: busca OK e `?video=0` OK (7 botões, EmbedPlay presente), mas o
  `embedplayapi.top` não conecta da VM (HTTP 0).** O `LISTA-PORTAR.md` §3 já
  registra `embedplayapi.top` "em challenge" (BluDVPlay2). Precisa de
  **probe no BeamUp ou teste no celular** para o hop EmbedPlay+Byse.
  Port, se provado: `providers/vaqueirofilmes.js` (reaproveitar o padrão de
  `lib/byse.js` do Pomfy) — WP search → ficha → `?video=0` → EmbedPlay →
  Byse → HLS pelo proxy.

### 6. dooplay — meta-provider (5 sites DooPlay)

- Tenta em ordem: `filmesamadoresgratis.com` (REST `dcfilter`),
  `www.pobreflixnow.rest` (AJAX), `pobrexflix.art`, `megafilmehdonline.blog`,
  `boraflix.mom` — as 3 últimas resolvem por iframe para o **myembed**
  (gate de IP provado, página estacionada). Fork: filme 4/5, tv 2/5,
  verificado 2026-11-23.
- **VM, cadeia provada até o plenoflu:** busca no pobreflixnow OK →
  ficha `pobreflix.fly/filmes/cidade-de-deus/` → opção "canal pobreflix"
  (`post=78935, nume=1, type=movie`) → `doo_player_ajax` →
  `{"embed_url":"https://plenoflu.com/movie/598","type":"iframe"}` →
  plenoflu `/movie/598` **200**, mas a página não entrega URL de vídeo
  extraível (player carrega via JS/`postMessage`; só 1 menção a "vaiquecol",
  sem `iframe src`, sem `embed2`). `filmesamadoresgratis.com` não conecta
  da VM (HTTP 0/timeout).
- Precisa de **probe no BeamUp ou teste no celular** para o último hop
  (plenoflu → vídeo). Se o plenoflu morrer, o meta-provider não vale nada
  (3/5 fontes são myembed). Port, se provado: `providers/dooplay.js` —
  fontes em ordem → `doo_player_ajax` → `embed_url` → resolver pelo mesmo
  caminho do plenoflu (§ fireplayer).

### 7. doramasonline — `doramasonline.net` (doramas só)

- WordPress DooPlay (`/br/filmes/`, `/br/series/`); ficha
  `/br/series/pousando-no-amor/` carrega **200**, mas a lista de episódios
  **não vem renderizada na resposta da VM** (as 62 ocorrências de "episodio"
  são CSS + link de menu; nenhum link de episódio, nenhuma opção DooPlay na
  ficha). Fork: tv **4/5**, filme 1/5, verificado 2026-11-20.
- Precisa de **probe no BeamUp ou teste no celular** (página do episódio →
  opções DooPlay → player). Port, se provado: busca → ficha → página do
  episódio → `doo_player_ajax` → embed.

## Os 4 não portáveis

### 8. amyflix — `amyflix.net` (nicho GL)

- DooPlay; **a busca por CdD retorna "Nenhum resultado"**
  (`search-no-results`). O site é um nicho de filmes/séries **GL**
  (sáfico; gênero `/genero/filmes-saficos-atualizados/`): os 5/5 + 5/5 +
  gl 10/10 da fork (2026-11-24) foram testados nos títulos GL do catálogo
  dela (7 filmes GL no `movie.json`). A cadeia DooPlay
  (`jwplayer?source=` / Rumble) funciona no nicho dela, mas **não é fonte
  geral de filmes/séries** — não traz nada para CdD/BB nem para o catálogo
  geral do King Cine.

### 9. fireplayer — meta-provider (plenoflu + playerflix + GStream)

- Resolve direto por TMDB/IMDb id: `plenoflu.com/movie/<id>` (ou
  `/tvshow/<id>/<s>/<e>`), `playerflix.ink/inc/Ajax.php` e GStream
  `embed.embedplayer.site/<imdbId>`. Fork: filme 2/5, tv 3/5 (o mais fraco
  dos metas), verificado 2026-11-23.
- **NÃO PORTÁVEL:** o leg playerflix é a **duplicata exata** da cadeia do
  provider EmbedMovies do King Cine; o leg GStream resolve até
  `embedplayer2.xyz/video/<hash>` (POST `/stream` com `idS` provado), mas a
  página do vídeo (200, 18.647 bytes) **não entrega `file` nem `iframe`**
  da VM (o `EMBEDPLAYER2-INVESTIGACAO.md` já tinha fechado essa fonte por
  falta de índice — o GStream dá o hash, mas a página continua sem arquivo);
  o leg plenoflu é o mesmo hop não provado do dooplay (§6).

### 10. tokyvideo — `tokyvideo.com`

- Portal de vídeos enviados por usuários (perfil `/br`), não catálogo de
  filmes/séries; fork: filme 1/5, tv 1/5; **não conecta da VM** (HTTP 0).
  Não é fonte.

### 11. pobreflix-nixplay — morto

- Endpoints NixPlay (`/wp-json/api/v1/player`, `/player-resolve`) numa
  origem Pobreflix, mídia em `nixplay.lat`. O `nixplay.lat` **virou um
  servidor Xtream Codes API e dá 401 `Credenciais inválidas`** (verificado
  2026-12-07); a própria `rejected-providers.md` da fork registra **403
  "Conta expirada"** no caminho nixplay do Pobreflix HD. O caminho aberto
  de novembro fechou. (Ver também `GUIREPO-PROVIDERS-ANALISE.md` / Veyra.)

## Resumo para o Davi

- **Portar agora (se ele der o "vai"):** **topfilmes** (filmes, MP4 direto)
  e **seudorama** (doramas, MP4 do Google Video) — os dois com cadeia
  provada ponta a ponta nesta análise.
- **Esperar prova (BeamUp/celular):** cineveo, megaembed, vaqueirofilmes,
  dooplay, doramasonline — todos com a cadeia conhecida, mas com um hop
  bloqueado ou não renderizado da VM.
- **Nada de novo aqui:** cineagora (e os outros 6) já estão no King Cine;
  torrents e anime estão fora do escopo; amyflix é nicho GL; fireplayer,
  tokyvideo e pobreflix-nixplay não portam.
