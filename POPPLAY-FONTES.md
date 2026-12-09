# PopPlay — levantamento de fontes

Data: 2026-12-08 (noite). SOMENTE levantamento — sem veredito final, sem mudança de código, sem commit, sem edição de LISTA-PORTAR.md, sem rota de probe.

Alvo: PopPlay — `https://web--popplay--rg2h4m5nr425.code.run/` — manifest `https://web--popplay--rg2h4m5nr425.code.run/manifest.json`

## Resumo executivo

- **Manifest:** HTTP 200, **18.229 B**, `id: org.popplay`, `version: 2.17.1`, `name: PopPlay`, `description: Filmes, Séries e Animes PT-BR via PopPlay`, `types: [movie, series]`, recurso só `stream` (idPrefixes `tt`, `tmdb:`, `rc:`), `behaviorHints: {configurable: true, configurationRequired: false}`, logo `/favicon.svg`.
- **52 scrapers** no manifest, todos `enabled: true`. Arquivos baixados 1 a 1 do host code.run: **todos HTTP 200** (tamanhos na tabela abaixo; total ~1,9 MB).
- **Conclusão central (com prova byte a byte): o PopPlay é uma cópia do repo do Davi, Ivadzf/ivadz-nuvio-repo v2.17.1.** Dos 52 scrapers, **46 são os mesmos arquivos do Ivadz repo** — núcleo byte-idêntico após remover o wrapper de rebrand (26 idênticos até o fim de arquivo; 20 diferem SÓ na chave TMDB: o Ivadz embute a chave literal, o PopPlay lê de variável global/ambiente). Nomes renomeados p/ 'Pipoca Sabor X', versões e filenames idênticos. Faltam 2 do Ivadz (`framextv`, `noveflix`) e sobram 6 próprios (`redeflix2`, `redecanais`, `streamberry`, `pobreflix-direct`, `pipocacine`, `playerflix`).
- **Vs King Cine (17 providers): 11 duplicados** (moviebox, primeflix, brflix, kairou, cineagora, embedmovies, redeflix, fshd, topfilmes, seudorama, doramasonline — sendo que kairou/topfilmes/seudorama/doramasonline são versões ANTIGAS/diferentes das do King Cine), **41 só no PopPlay** (35 do Ivadz que o King Cine não tem + 6 próprios). **6 do King Cine NÃO estão no PopPlay:** watchplay, filmeflix, pomfy, topflix, hypeflixvip, redecanaisbuilders.
- **Credenciais embutidas encontradas (só tipo, nunca valor):** `tomato.js` — token JWT embutido p/ a API TomatoAnimes (o ÚNICO caso novo; sem aprovação do Davi). `moviebox.js` — as 2 chaves HMAC já aprovadas pelo Davi. Nenhum Xtream usuário/senha em nenhum arquivo; `venoplay.js` rejeita ativamente URLs com credencial. Nenhuma chave TMDB literal em NENHUM arquivo do PopPlay (o Ivadz as tem; o PopPlay as removeu e lê de `globalThis.TMDB_API_KEY` — a landing page manda o usuário configurar a própria chave no Nuvio: Settings → Integrations → TMDB Enrichment).
- **3 scrapers delegam a um bridge do servidor** (`globalThis.__popplayNativeExtract`): `redeflix2`, `redecanais` (tem fallback HTTP visível), `streamberry` — a cadeia real desses 3 NÃO está no JS e só o teste de cadeia (outro worker) resolve.
- **App:** Express atrás de istio-envoy; HTML da raiz (8.625 B) carrega `/@vite/client` (Vite em modo dev, ou resto de dev); `/configure` e `/providers/` devolvem a mesma landing page (SPA fallback, sem listagem); `/stream/movie/tt0111161.json` → **403 `{"error":"Bots are not allowed."}`** (VM bloqueada; não é veredito); `/catalog/movie/top.json` → 200 (34.195 B) com metas `rc:` (base64 de URLs streamberry.com.br).
- **GitHub:** nenhuma fonte pública do PopPlay encontrada nas buscas (ver § Origem).

## Tabela geral dos 52 scrapers

| # | id | nome (manifest) | ver | arquivo | bytes | formatos | idioma | origem |
|---|---|---|---|---|---|---|---|---|
| 1 | `redeflix2` | Pipoca Sabor Chocolate | 1.2.0 | `providers/redeflix2.js` | 5878 | mp4, hls | pt-BR | **NOVO (PopPlay)** |
| 2 | `redecanais` | Pipoca Sabor Bacon | 1.2.0 | `providers/redecanais.js` | 7428 | mp4, hls | pt-BR | **NOVO (PopPlay)** |
| 3 | `streamberry` | Pipoca Sabor Manteiga | 1.2.0 | `providers/streamberry.js` | 5941 | hls, m3u8 | pt-BR | **NOVO (PopPlay)** |
| 4 | `pobreflix-direct` | Pipoca Sabor Caramelo | 1.1.0 | `providers/pobreflix-direct.js` | 5884 | mp4 | pt-BR | **NOVO (PopPlay)** |
| 5 | `pipocacine` | Pipoca Sabor Leite Ninho | 1.1.0 | `providers/pipocacine.js` | 6479 | mp4, hls | pt-BR | **NOVO (PopPlay)** |
| 6 | `playerflix` | Pipoca Sabor Cheddar | 1.0.0 | `providers/playerflix.js` | 7978 | hls, mp4 | pt-BR | **NOVO (PopPlay)** |
| 7 | `fshd` | Pipoca Sabor Morango | 1.0.0 | `providers/fshd.js` | 35661 | m3u8 | pt | Ivadz v2.17.1 |
| 8 | `megaembed` | Pipoca Sabor Parmesão | 1.0.0 | `providers/megaembed.js` | 44014 | m3u8 | pt | Ivadz v2.17.1 |
| 9 | `peachify` | Pipoca Sabor Pêssego | 1.0.0 | `providers/peachify.js` | 243469 | m3u8 | pt | Ivadz v2.17.1 |
| 10 | `redeflix` | Pipoca Sabor Doce de Leite | 1.0.0 | `providers/redeflix.js` | 41155 | m3u8 | pt | Ivadz v2.17.1 |
| 11 | `doramogo` | Pipoca Sabor Churrasco | 2.0.0 | `providers/doramogo.js` | 81963 | hls, m3u8 | pt-br | Ivadz v2.17.1 |
| 12 | `myembed` | Pipoca Sabor Brigadeiro | 1.0.0 | `providers/myembed.js` | 10428 | hls, m3u8 | pt-br | Ivadz v2.17.1 |
| 13 | `megaembedapi` | Pipoca Sabor Queijo Nacho | 0.1.5 | `providers/megaembedapi.js` | 32413 | mp4 | pt-BR | Ivadz v2.17.1 |
| 14 | `embedmovies` | Pipoca Sabor Chocolate Branco | 0.1.4 | `providers/embedmovies.js` | 15365 | hls | pt-BR | Ivadz v2.17.1 |
| 15 | `anizone` | Pipoca Sabor Nutella | 0.1.5 | `providers/anizone.js` | 28806 | hls | ja, pt-BR, en | Ivadz v2.17.1 |
| 16 | `anizero` | Pipoca Sabor Oreo | 0.1.3 | `providers/anizero.js` | 41543 | hls | pt-BR, ja | Ivadz v2.17.1 |
| 17 | `amyflix` | Pipoca Sabor Paçoca | 0.1.12 | `providers/amyflix.js` | 52572 | hls, mp4 | pt-BR, ja | Ivadz v2.17.1 |
| 18 | `topanimes` | Pipoca Sabor Beijinho | 0.1.13 | `providers/topanimes.js` | 50198 | hls, mp4 | pt-BR, ja | Ivadz v2.17.1 |
| 19 | `superanimes` | Pipoca Sabor Prestígio | 0.1.12 | `providers/superanimes.js` | 34379 | hls, mp4 | pt-BR, ja | Ivadz v2.17.1 |
| 20 | `animefire` | Pipoca Sabor Pimenta | 0.1.12 | `providers/animefire.js` | 34477 | hls | pt-BR, ja | Ivadz v2.17.1 |
| 21 | `animesonlinecloud` | Pipoca Sabor Algodão Doce | 0.1.11 | `providers/animesonlinecloud.js` | 50821 | hls, mp4 | pt-BR, ja | Ivadz v2.17.1 |
| 22 | `animesonlineblue` | Pipoca Sabor Mirtilo | 0.1.0 | `providers/animesonlineblue.js` | 39857 | mp4, hls | pt-BR, ja | Ivadz v2.17.1 |
| 23 | `otakulogia` | Pipoca Sabor Matchá | 0.1.0 | `providers/otakulogia.js` | 34183 | mp4 | pt-BR, ja | Ivadz v2.17.1 |
| 24 | `anibunker` | Pipoca Sabor Canela | 0.1.12 | `providers/anibunker.js` | 47044 | hls, mp4 | pt-BR, ja | Ivadz v2.17.1 |
| 25 | `animeshd` | Pipoca Sabor Cebola e Salsa | 0.1.3 | `providers/animeshd.js` | 50789 | mp4, hls | pt-BR, ja | Ivadz v2.17.1 |
| 26 | `animy` | Pipoca Sabor Ovomaltine | 0.1.3 | `providers/animy.js` | 39396 | mp4, hls | pt-BR, ja | Ivadz v2.17.1 |
| 27 | `donghuanosekai` | Pipoca Sabor Mel | 0.1.12 | `providers/donghuanosekai.js` | 44002 | hls, mp4 | pt-BR, zh, ja | Ivadz v2.17.1 |
| 28 | `tomato` | Pipoca Sabor Pesto | 0.1.1 | `providers/tomato.js` | 31802 | mp4, hls | pt-BR, ja | Ivadz v2.17.1 |
| 29 | `animezey` | Pipoca Sabor Limão | 1.1.0 | `providers/animezey.js` | 56104 | mp4, mkv, m3u8 | pt | Ivadz v2.17.1 |
| 30 | `pobreflix` | Pipoca Sabor Requeijão | 2.0.0 | `providers/pobreflix.js` | 14239 | mp4, m3u8 | pt | Ivadz v2.17.1 |
| 31 | `topfilmes` | Pipoca Sabor Calabresa | 1.0.0 | `providers/topfilmes.js` | 63114 | mp4, m3u8 | pt | Ivadz v2.17.1 |
| 32 | `overflix` | Pipoca Sabor Pizza | 1.0.0 | `providers/overflix.js` | 68922 | mp4, m3u8 | pt | Ivadz v2.17.1 |
| 33 | `animescloud` | Pipoca Sabor Maracujá | 1.0.0 | `providers/animescloud.js` | 68984 | mp4, m3u8 | pt | Ivadz v2.17.1 |
| 34 | `animesdigital` | Pipoca Sabor Caramelo Salgado | 1.0.0 | `providers/animesdigital.js` | 68946 | mp4, m3u8 | pt | Ivadz v2.17.1 |
| 35 | `doramasonline` | Pipoca Sabor Coco | 1.0.0 | `providers/doramasonline.js` | 66541 | mp4, m3u8 | pt | Ivadz v2.17.1 |
| 36 | `cineagora` | Pipoca Sabor Alho e Óleo | 1.0.0 | `providers/cineagora.js` | 45893 | m3u8 | pt | Ivadz v2.17.1 |
| 37 | `goyabu` | Pipoca Sabor Amendoim | 0.1.0 | `providers/goyabu.js` | 21299 | mp4 | pt-BR, ja | Ivadz v2.17.1 |
| 38 | `anitube` | Pipoca Sabor Chiclete | 0.1.0 | `providers/anitube.js` | 25521 | hls, mp4 | pt-BR, ja | Ivadz v2.17.1 |
| 39 | `dattebayobr` | Pipoca Sabor Café | 0.1.0 | `providers/dattebayobr.js` | 19704 | mp4 | pt-BR, ja | Ivadz v2.17.1 |
| 40 | `pobreflixtvfree` | Pipoca Sabor Catupiry | 0.1.0 | `providers/pobreflixtvfree.js` | 23542 | hls, m3u8 | pt-BR | Ivadz v2.17.1 |
| 41 | `kairou` | Pipoca Sabor Ervas Finas | 0.1.0 | `providers/kairou.js` | 8038 | hls, m3u8, mp4 | pt-BR | Ivadz v2.17.1 |
| 42 | `primeflix` | Pipoca Sabor Trufada | 0.1.0 | `providers/primeflix.js` | 11629 | hls, m3u8 | pt-BR | Ivadz v2.17.1 |
| 43 | `venoplay` | Pipoca Sabor Baunilha | 0.1.0 | `providers/venoplay.js` | 9486 | hls, m3u8 | pt-BR | Ivadz v2.17.1 |
| 44 | `cinegratis` | Pipoca Sabor Azeite e Sal | 0.1.0 | `providers/cinegratis.js` | 11707 | hls, m3u8 | pt-BR | Ivadz v2.17.1 |
| 45 | `visioncine` | Pipoca Sabor Churros | 0.1.0 | `providers/visioncine.js` | 11863 | hls, m3u8 | pt-BR | Ivadz v2.17.1 |
| 46 | `vaiquecol` | Pipoca Sabor Pistache | 0.1.3 | `providers/vaiquecol.js` | 10100 | hls, m3u8 | pt-BR | Ivadz v2.17.1 |
| 47 | `oxeanimes` | Pipoca Sabor Lemon Pepper | 0.1.0 | `providers/oxeanimes.js` | 15732 | hls, m3u8 | pt-BR | Ivadz v2.17.1 |
| 48 | `brflix` | Pipoca Sabor Costelinha BBQ | 0.1.0 | `providers/brflix.js` | 18897 | mp4, hls, m3u8 | pt-BR | Ivadz v2.17.1 |
| 49 | `animesfhd` | Pipoca Sabor Meio Amargo | 0.1.0 | `providers/animesfhd.js` | 23937 | hls, m3u8 | pt-BR | Ivadz v2.17.1 |
| 50 | `seudorama` | Pipoca Sabor Framboesa | 0.1.0 | `providers/seudorama.js` | 11372 | mp4 | pt-BR | Ivadz v2.17.1 |
| 51 | `cplayapp` | Pipoca Sabor Torta de Maçã | 1.0.0 | `providers/cplayapp.js` | 19624 | mp4 | pt-BR | Ivadz v2.17.1 |
| 52 | `moviebox` | Pipoca Sabor Cinema Clássico | 1.0.1 | `providers/moviebox.js` | 44228 | mp4, dash, m3u8 | pt | Ivadz v2.17.1 |

Campos do manifest por scraper (todos): `supportedTypes: [movie, tv]`, `enabled: true`, `supportsExternalPlayer: true`. `hasSettings: true` nos 6 novos + `pobreflix-direct`/`pipocacine`/`playerflix`/`megaembedapi`/`embedmovies`/`anizone`/`anizero`/`amyflix`/`topanimes`/`superanimes`/`animefire`/`animesonlinecloud`/`animesonlineblue`/`otakulogia`/`anibunker`/`animeshd`/`animy`/`donghuanosekai`/`tomato`/`animezey`/`cplayapp`/`moviebox`; ausente (null) nos demais vindos do Ivadz. Tags só nos 6 novos e nos vindos do Ivadz com tags originais (`fshd`, `megaembed`, `peachify`, `redeflix`, `doramogo`, `myembed`). Descrições do manifest: todas renomeadas p/ 'Pipoca Sabor X • …' (o nome original do provider some do manifest; o nome original sobrevive dentro do JS e no wrapper de rebrand).

## Seções por scraper

### redeflix2 — Pipoca Sabor Chocolate

- **Manifest:** id `redeflix2`, nome `Pipoca Sabor Chocolate`, descrição `Pipoca Sabor Chocolate • Filmes e Séries PT-BR Direto MP4/HLS`, versão `1.2.0`, autor `PopPlay`, arquivo `providers/redeflix2.js` (5878 B), formatos `mp4, hls`, idioma `pt-BR`, tags `filmes, séries, dublado`, hasSettings `True`, enabled `True`.
- **Hosts/backends:** (nenhum host literal — bridge only)
- **Cadeia:** getStreams chama `globalThis.__popplayNativeExtract('redeflix2', tmdbId, 'movie'|'tv', season, episode)` e mapeia as linhas devolvidas (url, format HLS/MP4, isDub). Sem fallback HTTP no arquivo: fora do bridge, retorna []. A cadeia real (site, busca, player) roda no servidor do addon e NÃO está visível neste JS.
- **Credencial embutida:** Não verificável no JS (cadeia no servidor).
- **Duplicado ou novo vs Davi:** NOVO vs King Cine e vs Ivadz. Nome sugere 'RedeFlix 2', mas sem código visível não dá para afirmar que backend é — o worker de cadeia precisa testar no vivo.
- **Evidência:** Arquivo 100% próprio do PopPlay (5.878 B); não existe no Ivadz repo.

### redecanais — Pipoca Sabor Bacon

- **Manifest:** id `redecanais`, nome `Pipoca Sabor Bacon`, descrição `Pipoca Sabor Bacon • Filmes e Séries Dublados PT-BR`, versão `1.2.0`, autor `PopPlay`, arquivo `providers/redecanais.js` (7428 B), formatos `mp4, hls`, idioma `pt-BR`, tags `filmes, séries, dublado`, hasSettings `True`, enabled `True`.
- **Hosts/backends:** redecanaiseu.baby (fallback direto); bridge `__popplayNativeExtract('redecanais', …)` como caminho principal
- **Cadeia:** Caminho 1 (bridge): mesma forma do redeflix2. Caminho 2 (fallback direto, visível): `https://redecanaiseu.baby/player3/server.php?categoria=vod&server=XT&subfolder=serie|movie&vid=m<tmdb>.mp4|s<tmdb>_<s>_<e>.mp4&audio=dub` (Referer `https://redecanaiseu.baby/`) → regex na resposta por URL `.mp4`/`.m3u8`, ou `<video><source src>`. Sem cookie, sem login.
- **Credencial embutida:** Não (sem credencial no código).
- **Duplicado ou novo vs Davi:** NOVO vs King Cine como arquivo, MAS MESMA FAMÍLIA do RedeCanaisBuilders (King Cine v0.9.5): mesmo padrão `player3/server.php` + `vid` construtível por TMDB id (`m598.mp4`, `s1396_1_1.mp4`) e mesmo acervo VOD. Difere no domínio (`redecanaiseu.baby` vs `redecanais.builders`) e no parâmetro `server=XT`. É um segundo espelho/porta do mesmo backend — não é fonte nova de fato.
- **Evidência:** Fallback HTTP lido no arquivo; King Cine `providers/redecanaisbuilders.js` usa `https://redecanais.builders` com o mesmo `player3/server.php`.

### streamberry — Pipoca Sabor Manteiga

- **Manifest:** id `streamberry`, nome `Pipoca Sabor Manteiga`, descrição `Pipoca Sabor Manteiga • Filmes, Séries e Animes HLS PT-BR`, versão `1.2.0`, autor `PopPlay`, arquivo `providers/streamberry.js` (5941 B), formatos `hls, m3u8`, idioma `pt-BR`, tags `filmes, séries, animes, dublado`, hasSettings `True`, enabled `True`.
- **Hosts/backends:** (nenhum host literal — bridge only); catálogo do addon usa `streamberry.com.br` (ver § App)
- **Cadeia:** getStreams chama `globalThis.__popplayNativeExtract('streamberry', tmdbId, 'movie'|'tv', season, episode)`; mapeia url/format/playerType/isDub e põe `Referer: r.embedUrl` quando há embedUrl. Sem fallback HTTP: fora do bridge, retorna []. Cadeia real no servidor, não visível no JS.
- **Credencial embutida:** Não verificável no JS (cadeia no servidor).
- **Duplicado ou novo vs Davi:** NOVO vs King Cine e vs Ivadz. O catálogo `/catalog/movie/top.json` do próprio addon devolve ids `rc:` = base64 de URLs `https://streamberry.com.br/filmes/<slug>` — indica que o backend é o site Streamberry, mas a cadeia de extração não está no JS.
- **Evidência:** Arquivo próprio do PopPlay (5.941 B); ids `rc:` decodificados do catálogo ao vivo.

### pobreflix-direct — Pipoca Sabor Caramelo

- **Manifest:** id `pobreflix-direct`, nome `Pipoca Sabor Caramelo`, descrição `Pipoca Sabor Caramelo • API Direta MP4 PT-BR`, versão `1.1.0`, autor `PopPlay`, arquivo `providers/pobreflix-direct.js` (5884 B), formatos `mp4`, idioma `pt-BR`, tags `filmes, séries, dublado`, hasSettings `True`, enabled `True`.
- **Hosts/backends:** raw.githubusercontent.com (repo WaveLy2308/api_pobreflix_filmes)
- **Cadeia:** GET `https://raw.githubusercontent.com/WaveLy2308/api_pobreflix_filmes/refs/heads/main/<tmdb>.json` (filme) ou `<tmdb>_S<s>E<e>.json` (série) → JSON com `contentUrl` (ou `url`) → stream direto MP4 1080p Dublado. Se o setting for só-legendado, retorna [] (só dublado). Sem cookie/login.
- **Credencial embutida:** Não (só lê JSON público do GitHub).
- **Duplicado ou novo vs Davi:** NOVO vs King Cine e vs Ivadz. Backend NOVO (índice JSON estático no GitHub, não o site PobreFlixTV). É o mesmo conceito do `pobreflix` do Ivadz? Não — o `pobreflix` do Ivadz raspa `pobreflixtv.golf` + Streamtape; este lê um índice pronto.
- **Evidência:** Arquivo próprio do PopPlay (5.884 B); URL base literal no código.

### pipocacine — Pipoca Sabor Leite Ninho

- **Manifest:** id `pipocacine`, nome `Pipoca Sabor Leite Ninho`, descrição `Pipoca Sabor Leite Ninho • Filmes e Séries MP4/HLS PT-BR`, versão `1.1.0`, autor `PopPlay`, arquivo `providers/pipocacine.js` (6479 B), formatos `mp4, hls`, idioma `pt-BR`, tags `filmes, séries, dublado`, hasSettings `True`, enabled `True`.
- **Hosts/backends:** pipocacine.art
- **Cadeia:** GET `https://pipocacine.art/player/index.php?id=<tmdb>` (filme) ou `&s=<s>&e=<e>` (série), Referer `https://pipocacine.art/` → parse de `var videoSources = [...]` (label + src) → se o src for `redirect.php`/`link.php`, segue com `redirect: manual` e usa o `Location`. Labels DUB/LEG filtrados pelo setting. Sem cookie/login.
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** NOVO vs King Cine e vs Ivadz. Site NOVO (não aparece em LISTA-PORTAR.md nem no Ivadz repo).
- **Evidência:** Arquivo próprio do PopPlay (6.479 B); cadeia completa legível no código.

### playerflix — Pipoca Sabor Cheddar

- **Manifest:** id `playerflix`, nome `Pipoca Sabor Cheddar`, descrição `Pipoca Sabor Cheddar • Filmes e Séries MP4/HLS`, versão `1.0.0`, autor `PopPlay`, arquivo `providers/playerflix.js` (7978 B), formatos `hls, mp4`, idioma `pt-BR`, tags `filmes, séries`, hasSettings `True`, enabled `True`.
- **Hosts/backends:** playerflix.ink
- **Cadeia:** GET `https://playerflix.ink/pages/ajax.php?id=<tmdb>&type=movie|tv&season&episode` (Referer `https://playerflix.ink/`) → `[data-embed]` base64 + nome do player → ordena DUB primeiro, VIP primeiro → pega até 3 embeds → POST `<origin>/player/index.php?data=<hash>&do=getVideo` com `hash=<hash>&r=https://playerflix.ink/` (X-Requested-With) → `securedLink` (.m3u8/.mp4, Referer = embedUrl). Padrão FirePlayer.
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do que o Davi já tem: MESMO backend do EmbedMovies do King Cine (`providers/embedmovies.js`): o EmbedMovies resolve no `playerflix.ink` (GET `/inc/Ajax.php`) e extrai embeds (embedplayer2.xyz p/ filme e série; watchplay.shop só p/ filme). O PlayerFlix aqui é o mesmo player FirePlayer, outra porta de entrada. LISTA-PORTAR.md §3 já registra: 'Playerflix é duplicata exata do EmbedMovies'.
- **Evidência:** Cadeia lida no arquivo; King Cine `embedmovies.js` (header) + LISTA-PORTAR.md §3 (FirePlayer).

### fshd — Pipoca Sabor Morango

- **Manifest:** id `fshd`, nome `Pipoca Sabor Morango`, descrição `Pipoca Sabor Morango • Séries 1080p HLS`, versão `1.0.0`, autor `PopPlay`, arquivo `providers/fshd.js` (35661 B), formatos `m3u8`, idioma `pt`, tags `séries`, hasSettings `None`, enabled `True`.
- **Hosts/backends:** fshd.link; host de proxy `112234152.xyz` (literal no código ofuscado)
- **Cadeia:** Código OFUSCADO (obfuscator.io, tabela de strings base64 — decodificada nesta análise). Séries: busca `data-contentid` no HTML → `https://fshd.link/serie/<id>` → POST `https://fshd.link/api/options` → POST `https://fshd.link/api/players` ('Servidor: Fsplay') → HLS. Filmes: via Abyss (mesma cadeia do King Cine). UA Chrome 143 Linux, Referer fshd.link.
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do King Cine: o `providers/fshd.js` do King Cine é a reescrita limpa do mesmo provider (séries 720p + filmes Abyss, já no ar desde v0.5.0). O arquivo do PopPlay é byte-idêntico ao do Ivadz repo (só muda a chave TMDB — ver § Origem).
- **Evidência:** Núcleo do arquivo idêntico ao `providers/fshd.js` do Ivadz repo (diff só na chave TMDB); tabela de strings decodificada via Node nesta análise.

### megaembed — Pipoca Sabor Parmesão

- **Manifest:** id `megaembed`, nome `Pipoca Sabor Parmesão`, descrição `Pipoca Sabor Parmesão • Filmes e Séries 1080p/720p HLS`, versão `1.0.0`, autor `PopPlay`, arquivo `providers/megaembed.js` (44014 B), formatos `m3u8`, idioma `pt`, tags `filmes, séries`, hasSettings `None`, enabled `True`.
- **Hosts/backends:** megaembed.com / mgeb.* (montado em runtime: `'https://me' + …`, path `m/embed/<tmdb>`)
- **Cadeia:** Código ofuscado. Monta `https://me…/m/embed/<tmdbId>/<tipo>` e extrai `.m3u8`. É o MegaEmbed (mesmo do Ivadz repo).
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo; NÃO está no King Cine (LISTA-PORTAR.md §2: MegaEmbed precisa de probe no BeamUp ou teste no celular — Cloudflare 403 da VM; fork verificou filme 3/5, tv 5/5).
- **Evidência:** Núcleo idêntico ao do Ivadz repo; strings decodificadas via Node.

### peachify — Pipoca Sabor Pêssego

- **Manifest:** id `peachify`, nome `Pipoca Sabor Pêssego`, descrição `Pipoca Sabor Pêssego • Filmes e Séries 1080p HLS`, versão `1.0.0`, autor `PopPlay`, arquivo `providers/peachify.js` (243469 B), formatos `m3u8`, idioma `pt`, tags `filmes, séries`, hasSettings `None`, enabled `True`.
- **Hosts/backends:** host montado em runtime (strings decodificadas: prefixos `https://ra`, `https://us`, `https://pe` + `peachify`); `.m3u8`
- **Cadeia:** Código ofuscado (240 KB). Hosts completos não recuperáveis só pela tabela de strings (URLs montadas por concatenação). Anime, HLS. Não foi possível extrair a cadeia exata do JS — precisa do teste de cadeia.
- **Credencial embutida:** Não identificado no JS.
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo (arquivo idêntico salvo a chave TMDB); NÃO está no King Cine. Nome não aparece em LISTA-PORTAR.md.
- **Evidência:** Núcleo idêntico ao do Ivadz repo; decodificação parcial da tabela de strings.

### redeflix — Pipoca Sabor Doce de Leite

- **Manifest:** id `redeflix`, nome `Pipoca Sabor Doce de Leite`, descrição `Pipoca Sabor Doce de Leite • Filmes e Séries 1080p HLS`, versão `1.0.0`, autor `PopPlay`, arquivo `providers/redeflix.js` (41155 B), formatos `m3u8`, idioma `pt`, tags `filmes, séries`, hasSettings `None`, enabled `True`.
- **Hosts/backends:** redeflixapi.* (paths `/filme/` e `/serie/`, auditado no header do King Cine)
- **Cadeia:** Código ofuscado. API JSON direta por TMDB id (`/filme/<id>`, `/serie/<id>`). Sem TMDB_API_KEY.
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do King Cine (`providers/redeflix.js`, portado 2026-12-06 — copiado byte a byte do Ivadz, com header). O provider do King Cine retorna 0 streams no addon (host `.store` morto + Turnstile no `.my`; LISTA-PORTAR.md §3: fechado p/ addon e plugin). O arquivo do PopPlay é o MESMO código.
- **Evidência:** Núcleo idêntico ao do Ivadz repo; header do `providers/redeflix.js` do King Cine.

### doramogo — Pipoca Sabor Churrasco

- **Manifest:** id `doramogo`, nome `Pipoca Sabor Churrasco`, descrição `Pipoca Sabor Churrasco • Doramas, Animes, Filmes e Séries 1080p`, versão `2.0.0`, autor `PopPlay`, arquivo `providers/doramogo.js` (81963 B), formatos `hls, m3u8`, idioma `pt-br`, tags `dorama, animes, series, filmes, legendado, dublado`, hasSettings `None`, enabled `True`.
- **Hosts/backends:** www.doramogo.net; forks-doramas.netflxx.shop
- **Cadeia:** Código ofuscado. Doramas/animes/séries/filmes, DUB+LEG, HLS. TMDB lido de variável global (não literal).
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo; NÃO está no King Cine (LISTA-PORTAR.md §3: FECHADO pelo probe no BeamUp — segmento `.ts` segue o decoy Cloudflare; `LEVA-5-SITES.md` §3).
- **Evidência:** Núcleo idêntico ao do Ivadz repo salvo a chave TMDB.

### myembed — Pipoca Sabor Brigadeiro

- **Manifest:** id `myembed`, nome `Pipoca Sabor Brigadeiro`, descrição `Pipoca Sabor Brigadeiro • Filmes e Séries HLS`, versão `1.0.0`, autor `PopPlay`, arquivo `providers/myembed.js` (10428 B), formatos `hls, m3u8`, idioma `pt-br`, tags `player, embed`, hasSettings `None`, enabled `True`.
- **Hosts/backends:** embedplayer2.xyz; playerflix.ink; v1.watchplay.shop
- **Cadeia:** Resolve embeds MyEmbed: playerflix.ink + embedplayer2.xyz (só filme: watchplay.shop). HLS.
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo; NÃO está no King Cine como provider próprio (o backend embedplayer2.xyz é o mesmo que o EmbedMovies do King Cine extrai — LISTA-PORTAR.md §3: embedplayer2 'não há índice público título → hash', mas aqui o índice vem do MyEmbed).
- **Evidência:** Núcleo idêntico ao do Ivadz repo.

### megaembedapi — Pipoca Sabor Queijo Nacho

- **Manifest:** id `megaembedapi`, nome `Pipoca Sabor Queijo Nacho`, descrição `Pipoca Sabor Queijo Nacho • Filmes 360p/720p • Dublado ou original`, versão `0.1.5`, autor ``, arquivo `providers/megaembedapi.js` (32413 B), formatos `mp4`, idioma `pt-BR`, tags `—`, hasSettings `True`, enabled `True`.
- **Hosts/backends:** megaembedapi.site; api.themoviedb.org
- **Cadeia:** API `megaembedapi.site` por TMDB id → MP4. TMDB via variável global.
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo; NÃO está no King Cine. LISTA-PORTAR.md não lista MegaEmbedAPI separadamente (o MegaEmbed 'mgeb' está em §2).
- **Evidência:** Núcleo idêntico ao do Ivadz repo.

### embedmovies — Pipoca Sabor Chocolate Branco

- **Manifest:** id `embedmovies`, nome `Pipoca Sabor Chocolate Branco`, descrição `Pipoca Sabor Chocolate Branco • Filmes, séries e animes até 720p`, versão `0.1.4`, autor ``, arquivo `providers/embedmovies.js` (15365 B), formatos `hls`, idioma `pt-BR`, tags `—`, hasSettings `True`, enabled `True`.
- **Hosts/backends:** playerflix.ink (GET `/inc/Ajax.php`); embedplayer2.xyz
- **Cadeia:** GET `/inc/Ajax.php?type=…&id=<tmdb>` no playerflix.ink → embeds (embedplayer2.xyz p/ filme e série; watchplay.shop só p/ filme) → vídeo. Bundle minificado (esbuild).
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do King Cine (`providers/embedmovies.js` — copiado sem mudança do Ivadz, só header). Arquivo do PopPlay byte-idêntico ao do Ivadz.
- **Evidência:** Núcleo idêntico ao do Ivadz repo e ao do King Cine (diff de 15 linhas = só o header do King Cine).

### anizone — Pipoca Sabor Nutella

- **Manifest:** id `anizone`, nome `Pipoca Sabor Nutella`, descrição `Pipoca Sabor Nutella • Anime até 1080p • Multiáudio`, versão `0.1.5`, autor ``, arquivo `providers/anizone.js` (28806 B), formatos `hls`, idioma `ja, pt-BR, en`, tags `—`, hasSettings `True`, enabled `True`.
- **Hosts/backends:** anizone.to; graphql.anilist.co; kitsu.io; api.themoviedb.org
- **Cadeia:** Anime: TMDB → AniList/Kitsu (match de título, score mínimo) → busca no anizone.to → player HLS (ja/pt-BR/en).
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo; NÃO está no King Cine (animes não são escopo do King Cine).
- **Evidência:** Núcleo idêntico ao do Ivadz repo salvo a chave TMDB.

### anizero — Pipoca Sabor Oreo

- **Manifest:** id `anizero`, nome `Pipoca Sabor Oreo`, descrição `Pipoca Sabor Oreo • Anime até 720p • Dublado ou legendado`, versão `0.1.3`, autor ``, arquivo `providers/anizero.js` (41543 B), formatos `hls`, idioma `pt-BR, ja`, tags `—`, hasSettings `True`, enabled `True`.
- **Hosts/backends:** anizero.org; graphql.anilist.co; kitsu.io; api.themoviedb.org
- **Cadeia:** Anime: TMDB → AniList/Kitsu → busca no anizero.org → HLS (pt-BR/ja).
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo; NÃO está no King Cine.
- **Evidência:** Núcleo idêntico ao do Ivadz repo salvo a chave TMDB.

### amyflix — Pipoca Sabor Paçoca

- **Manifest:** id `amyflix`, nome `Pipoca Sabor Paçoca`, descrição `Pipoca Sabor Paçoca • Séries e filmes asiáticos • Dublado ou legendado`, versão `0.1.12`, autor ``, arquivo `providers/amyflix.js` (52572 B), formatos `hls, mp4`, idioma `pt-BR, ja`, tags `—`, hasSettings `True`, enabled `True`.
- **Hosts/backends:** amyflix.net; graphql.anilist.co; kitsu.io; api.themoviedb.org; drive.google.com / drive.usercontent.google.com; vk.com; my.mail.ru; streamcash.to; www.blogger.com
- **Cadeia:** Anime: TMDB → AniList/Kitsu → busca no amyflix.net → fontes (Google Drive, VK, Mail.ru, Blogger, Streamcash) → HLS/MP4. Nicho GL (filmes sáficos) segundo LISTA-PORTAR.md §3 — busca por CdD dá 'Nenhum resultado'.
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo; NÃO está no King Cine (LISTA-PORTAR.md §3: AmyFlix não é fonte geral).
- **Evidência:** Núcleo idêntico ao do Ivadz repo salvo a chave TMDB.

### topanimes — Pipoca Sabor Beijinho

- **Manifest:** id `topanimes`, nome `Pipoca Sabor Beijinho`, descrição `Pipoca Sabor Beijinho • Anime (séries) • Dublado ou legendado`, versão `0.1.13`, autor ``, arquivo `providers/topanimes.js` (50198 B), formatos `hls, mp4`, idioma `pt-BR, ja`, tags `—`, hasSettings `True`, enabled `True`.
- **Hosts/backends:** topanimes.net; graphql.anilist.co; kitsu.io; api.themoviedb.org; drive.google.com / drive.usercontent.google.com; vk.com; my.mail.ru; streamcash.to; www.blogger.com
- **Cadeia:** Anime: TMDB → AniList/Kitsu → busca no topanimes.net → fontes Drive/VK/Mail.ru/Blogger → HLS/MP4.
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo; NÃO está no King Cine.
- **Evidência:** Núcleo idêntico ao do Ivadz repo salvo a chave TMDB.

### superanimes — Pipoca Sabor Prestígio

- **Manifest:** id `superanimes`, nome `Pipoca Sabor Prestígio`, descrição `Pipoca Sabor Prestígio • Anime (séries e filmes) • Dublado ou legendado`, versão `0.1.12`, autor ``, arquivo `providers/superanimes.js` (34379 B), formatos `hls, mp4`, idioma `pt-BR, ja`, tags `—`, hasSettings `True`, enabled `True`.
- **Hosts/backends:** animestvs.org; api.animestvs.org; graphql.anilist.co; kitsu.io; api.themoviedb.org
- **Cadeia:** Anime: TMDB → AniList/Kitsu → API animestvs.org → HLS/MP4.
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo; NÃO está no King Cine.
- **Evidência:** Núcleo idêntico ao do Ivadz repo salvo a chave TMDB.

### animefire — Pipoca Sabor Pimenta

- **Manifest:** id `animefire`, nome `Pipoca Sabor Pimenta`, descrição `Pipoca Sabor Pimenta • Anime (séries e filmes) • Dublado ou legendado`, versão `0.1.12`, autor ``, arquivo `providers/animefire.js` (34477 B), formatos `hls`, idioma `pt-BR, ja`, tags `—`, hasSettings `True`, enabled `True`.
- **Hosts/backends:** animefire.one; api.animefire.one; graphql.anilist.co; kitsu.io; api.themoviedb.org
- **Cadeia:** Anime: TMDB → AniList/Kitsu → api.animefire.one → HLS.
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo; NÃO está no King Cine.
- **Evidência:** Núcleo idêntico ao do Ivadz repo salvo a chave TMDB.

### animesonlinecloud — Pipoca Sabor Algodão Doce

- **Manifest:** id `animesonlinecloud`, nome `Pipoca Sabor Algodão Doce`, descrição `Pipoca Sabor Algodão Doce • Anime (séries e filmes) • Dublado ou legendado`, versão `0.1.11`, autor ``, arquivo `providers/animesonlinecloud.js` (50821 B), formatos `hls, mp4`, idioma `pt-BR, ja`, tags `—`, hasSettings `True`, enabled `True`.
- **Hosts/backends:** animeq.cloud; graphql.anilist.co; kitsu.io; api.themoviedb.org; drive.google.com / drive.usercontent.google.com; vk.com; my.mail.ru; streamcash.to; www.blogger.com
- **Cadeia:** Anime: TMDB → AniList/Kitsu → animeq.cloud → fontes Drive/VK/Mail.ru/Blogger → HLS/MP4.
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo; NÃO está no King Cine.
- **Evidência:** Núcleo idêntico ao do Ivadz repo salvo a chave TMDB.

### animesonlineblue — Pipoca Sabor Mirtilo

- **Manifest:** id `animesonlineblue`, nome `Pipoca Sabor Mirtilo`, descrição `Pipoca Sabor Mirtilo • Anime (séries) até 720p • Dublado ou legendado`, versão `0.1.0`, autor ``, arquivo `providers/animesonlineblue.js` (39857 B), formatos `mp4, hls`, idioma `pt-BR, ja`, tags `—`, hasSettings `True`, enabled `True`.
- **Hosts/backends:** animesonline.blue; graphql.anilist.co; kitsu.io; api.themoviedb.org; www.blogger.com
- **Cadeia:** Anime: TMDB → AniList/Kitsu → animesonline.blue → HLS/MP4.
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo; NÃO está no King Cine.
- **Evidência:** Núcleo idêntico ao do Ivadz repo salvo a chave TMDB.

### otakulogia — Pipoca Sabor Matchá

- **Manifest:** id `otakulogia`, nome `Pipoca Sabor Matchá`, descrição `Pipoca Sabor Matchá • Anime (séries e filmes) • Dublado ou legendado`, versão `0.1.0`, autor ``, arquivo `providers/otakulogia.js` (34183 B), formatos `mp4`, idioma `pt-BR, ja`, tags `—`, hasSettings `True`, enabled `True`.
- **Hosts/backends:** otakulogia.com; api.otakulogia.com; graphql.anilist.co; kitsu.io; api.themoviedb.org
- **Cadeia:** Anime: TMDB → AniList/Kitsu → api.otakulogia.com → MP4.
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo; NÃO está no King Cine.
- **Evidência:** Núcleo idêntico ao do Ivadz repo salvo a chave TMDB.

### anibunker — Pipoca Sabor Canela

- **Manifest:** id `anibunker`, nome `Pipoca Sabor Canela`, descrição `Pipoca Sabor Canela • Anime (séries e filmes) • Dublado ou legendado`, versão `0.1.12`, autor ``, arquivo `providers/anibunker.js` (47044 B), formatos `hls, mp4`, idioma `pt-BR, ja`, tags `—`, hasSettings `True`, enabled `True`.
- **Hosts/backends:** anibunker.com; api.themoviedb.org; drive.usercontent.google.com; www.blogger.com
- **Cadeia:** Anime: TMDB → AniList/Kitsu → anibunker.com → fontes Drive/Blogger → HLS/MP4.
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo; NÃO está no King Cine.
- **Evidência:** Núcleo idêntico ao do Ivadz repo salvo a chave TMDB.

### animeshd — Pipoca Sabor Cebola e Salsa

- **Manifest:** id `animeshd`, nome `Pipoca Sabor Cebola e Salsa`, descrição `Pipoca Sabor Cebola e Salsa • Anime (séries e filmes) • Dublado ou legendado`, versão `0.1.3`, autor ``, arquivo `providers/animeshd.js` (50789 B), formatos `mp4, hls`, idioma `pt-BR, ja`, tags `—`, hasSettings `True`, enabled `True`.
- **Hosts/backends:** animeshd.to; graphql.anilist.co; kitsu.io; api.themoviedb.org; drive.google.com / drive.usercontent.google.com; vk.com; my.mail.ru; streamcash.to; www.blogger.com
- **Cadeia:** Anime: TMDB → AniList/Kitsu → animeshd.to → fontes Drive/VK/Mail.ru/Blogger → HLS/MP4.
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo; NÃO está no King Cine.
- **Evidência:** Núcleo idêntico ao do Ivadz repo salvo a chave TMDB.

### animy — Pipoca Sabor Ovomaltine

- **Manifest:** id `animy`, nome `Pipoca Sabor Ovomaltine`, descrição `Pipoca Sabor Ovomaltine • Anime (séries e filmes) • Dublado ou legendado`, versão `0.1.3`, autor ``, arquivo `providers/animy.js` (39396 B), formatos `mp4, hls`, idioma `pt-BR, ja`, tags `—`, hasSettings `True`, enabled `True`.
- **Hosts/backends:** animy.net; graphql.anilist.co; kitsu.io; api.themoviedb.org
- **Cadeia:** Anime: TMDB → AniList/Kitsu → animy.net → HLS/MP4.
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo; NÃO está no King Cine.
- **Evidência:** Núcleo idêntico ao do Ivadz repo salvo a chave TMDB.

### donghuanosekai — Pipoca Sabor Mel

- **Manifest:** id `donghuanosekai`, nome `Pipoca Sabor Mel`, descrição `Pipoca Sabor Mel • Donghua e anime (séries e filmes) • Legendado`, versão `0.1.12`, autor ``, arquivo `providers/donghuanosekai.js` (44002 B), formatos `hls, mp4`, idioma `pt-BR, zh, ja`, tags `—`, hasSettings `True`, enabled `True`.
- **Hosts/backends:** donghuanosekai.com; graphql.anilist.co; kitsu.io; api.themoviedb.org
- **Cadeia:** Anime/donghua: TMDB → AniList/Kitsu → donghuanosekai.com → HLS/MP4 (pt-BR/zh/ja).
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo; NÃO está no King Cine.
- **Evidência:** Núcleo idêntico ao do Ivadz repo salvo a chave TMDB.

### tomato — Pipoca Sabor Pesto

- **Manifest:** id `tomato`, nome `Pipoca Sabor Pesto`, descrição `Pipoca Sabor Pesto • Anime (séries) 480p/720p/1080p • Dublado e legendado`, versão `0.1.1`, autor ``, arquivo `providers/tomato.js` (31802 B), formatos `mp4, hls`, idioma `pt-BR, ja`, tags `—`, hasSettings `True`, enabled `True`.
- **Hosts/backends:** prod-api.tomatoanimes.com; edge.betomato.com; graphql.anilist.co; kitsu.io; api.themoviedb.org
- **Cadeia:** Anime: TMDB → AniList/Kitsu → `POST/GET /v2/content/search` e `/v2/anime/<id>` na API TomatoAnimes (prod-api + edge) → `/season/<id>/episodes` → streams fhd/hd/mhd/shd/sd (1080p/720p/480p). Auth por Bearer em TODAS as chamadas.
- **Credencial embutida:** SIM — token JWT embutido no código (constante `At`, usada como `Authorization: Bearer` em todas as chamadas à API TomatoAnimes). É um token de conta/serviço de terceiro embutido no arquivo público. (Valor NÃO reproduzido aqui, conforme as regras.)
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo (arquivo idêntico salvo a chave TMDB); NÃO está no King Cine. Atenção: este é o ÚNICO arquivo do PopPlay (além do MovieBox) com credencial embutida — e, ao contrário do MovieBox, NÃO há aprovação do Davi para ela.
- **Evidência:** JWT localizado por grep (`eyJ…`) e rastreado até o uso em `Ct()`/`Oe()`; núcleo idêntico ao do Ivadz repo.

### animezey — Pipoca Sabor Limão

- **Manifest:** id `animezey`, nome `Pipoca Sabor Limão`, descrição `Pipoca Sabor Limão • Filmes, séries e animes em PT-BR`, versão `1.1.0`, autor `PopPlay`, arquivo `providers/animezey.js` (56104 B), formatos `mp4, mkv, m3u8`, idioma `pt`, tags `—`, hasSettings `True`, enabled `True`.
- **Hosts/backends:** Cloudflare Workers: `1.animezey23112022.workers.dev`, `1.animezeydl.workers.dev`, `animezey16082023.animezey16082023.workers.dev`; api.themoviedb.org
- **Cadeia:** Código ofuscado. Anime: TMDB → Workers (downloadDomain) → `_buildDownloadLink` → MP4/MKV/M3U8 diretos.
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo; NÃO está no King Cine.
- **Evidência:** Núcleo idêntico ao do Ivadz repo; hosts decodificados da tabela de strings via Node.

### pobreflix — Pipoca Sabor Requeijão

- **Manifest:** id `pobreflix`, nome `Pipoca Sabor Requeijão`, descrição `Pipoca Sabor Requeijão • Filmes e séries • Dublado e legendado (MP4/HLS)`, versão `2.0.0`, autor ``, arquivo `providers/pobreflix.js` (14239 B), formatos `mp4, m3u8`, idioma `pt`, tags `—`, hasSettings `None`, enabled `True`.
- **Hosts/backends:** www.pobreflixtv.golf; streamtape.com; api.themoviedb.org
- **Cadeia:** Filmes/séries PT-BR via pobreflixtv.golf → Streamtape (MP4/M3U8).
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo; NÃO está no King Cine (LISTA-PORTAR.md §3: família PobreFlixTV — Plenoflu/VaiQueCol/SuperFlix/Warez todos 403; resto é WebView).
- **Evidência:** Núcleo idêntico ao do Ivadz repo.

### topfilmes — Pipoca Sabor Calabresa

- **Manifest:** id `topfilmes`, nome `Pipoca Sabor Calabresa`, descrição `Pipoca Sabor Calabresa • Filmes dublados em PT-BR`, versão `1.0.0`, autor `PopPlay`, arquivo `providers/topfilmes.js` (63114 B), formatos `mp4, m3u8`, idioma `pt`, tags `—`, hasSettings `None`, enabled `True`.
- **Hosts/backends:** www.topfilmes.biz; file-hosts DooPlay (animeav1.com, embed69.org, goodstream.one, hglink.to, la.movie, ok.ru, pixeldrain.com, sololatino.net, streamtape.com, streamwish.to, uqload.com, vibuxer.com, vidmoly.me, www.dailymotion.com, www.yourupload.com, xupalace.org); api.themoviedb.org
- **Cadeia:** Filmes PT-BR via topfilmes.biz → embeds DooPlay → file-hosts acima. É a versão DOOPLAY do TopFilmes (a do Ivadz repo).
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** PARCIALMENTE duplicado do King Cine: o King Cine TEM `topfilmes`, mas é OUTRA implementação — a da fork brunosoares9 (busca → `/assistir/<slug>` → `/player/?player=1` → `<source src>` MP4 direto, 302 p/ MediaFire), portada na v0.9.1. O arquivo do PopPlay é a versão antiga do Ivadz (DooPlay/file-hosts), não a do King Cine.
- **Evidência:** Núcleo idêntico ao do Ivadz repo salvo a chave TMDB; King Cine `providers/topfilmes.js` (8.997 B) vs PopPlay (59.736 B).

### overflix — Pipoca Sabor Pizza

- **Manifest:** id `overflix`, nome `Pipoca Sabor Pizza`, descrição `Pipoca Sabor Pizza • Filmes e séries dublados em PT-BR`, versão `1.0.0`, autor `PopPlay`, arquivo `providers/overflix.js` (68922 B), formatos `mp4, m3u8`, idioma `pt`, tags `—`, hasSettings `None`, enabled `True`.
- **Hosts/backends:** www.overflix.me; fshd.link; file-hosts DooPlay (mesmos do topfilmes); api.themoviedb.org
- **Cadeia:** Filmes/séries via overflix.me → DooPlay/file-hosts (+ fshd.link) → MP4/M3U8.
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo; NÃO está no King Cine (LISTA-PORTAR.md §3: Overflix — Byse com PoW 16, 18–87 s, estoura os 30 s; MixDrop/DoodStream 403).
- **Evidência:** Núcleo idêntico ao do Ivadz repo salvo a chave TMDB.

### animescloud — Pipoca Sabor Maracujá

- **Manifest:** id `animescloud`, nome `Pipoca Sabor Maracujá`, descrição `Pipoca Sabor Maracujá • Anime em PT-BR (dublado e legendado)`, versão `1.0.0`, autor `PopPlay`, arquivo `providers/animescloud.js` (68984 B), formatos `mp4, m3u8`, idioma `pt`, tags `—`, hasSettings `None`, enabled `True`.
- **Hosts/backends:** file-hosts DooPlay (animeav1.com, animesdrive.cloud, embed69.org, goodstream.one, hglink.to, la.movie, ok.ru, pixeldrain.com, sololatino.net, streamtape.com, streamwish.to, uqload.com, vibuxer.com, vidmoly.me, www.dailymotion.com, www.yourupload.com, xupalace.org); api.themoviedb.org — site-base não literal no código
- **Cadeia:** Anime via DooPlay/file-hosts → MP4/M3U8. Site-base não aparece como literal (provável montagem em runtime).
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo; NÃO está no King Cine.
- **Evidência:** Núcleo idêntico ao do Ivadz repo salvo a chave TMDB.

### animesdigital — Pipoca Sabor Caramelo Salgado

- **Manifest:** id `animesdigital`, nome `Pipoca Sabor Caramelo Salgado`, descrição `Pipoca Sabor Caramelo Salgado • Anime e desenhos em PT-BR (dublado e legendado)`, versão `1.0.0`, autor `PopPlay`, arquivo `providers/animesdigital.js` (68946 B), formatos `mp4, m3u8`, idioma `pt`, tags `—`, hasSettings `None`, enabled `True`.
- **Hosts/backends:** animesdigital.org; mesmos file-hosts DooPlay; api.themoviedb.org
- **Cadeia:** Anime via animesdigital.org → DooPlay/file-hosts → MP4/M3U8.
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo; NÃO está no King Cine.
- **Evidência:** Núcleo idêntico ao do Ivadz repo salvo a chave TMDB.

### doramasonline — Pipoca Sabor Coco

- **Manifest:** id `doramasonline`, nome `Pipoca Sabor Coco`, descrição `Pipoca Sabor Coco • Doramas com legendas em português`, versão `1.0.0`, autor `PopPlay`, arquivo `providers/doramasonline.js` (66541 B), formatos `mp4, m3u8`, idioma `pt`, tags `—`, hasSettings `None`, enabled `True`.
- **Hosts/backends:** doramasonline.net; mesmos file-hosts DooPlay; api.themoviedb.org
- **Cadeia:** Doramas via doramasonline.net → DooPlay/file-hosts → MP4/M3U8. É a versão DOOPLAY do DoramasOnline (a do Ivadz repo).
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** PARCIALMENTE duplicado do King Cine: o King Cine TEM `doramasonline`, mas é OUTRA implementação — a da fork brunosoares9 (ajax → booonceivu JSON, HLS + legendas PT `.vtt`, host de mídia rotativo), portada na v0.9.1. O arquivo do PopPlay é a versão antiga do Ivadz (DooPlay/file-hosts).
- **Evidência:** Núcleo idêntico ao do Ivadz repo salvo a chave TMDB; King Cine `providers/doramasonline.js` (15.949 B) vs PopPlay (63.146 B).

### cineagora — Pipoca Sabor Alho e Óleo

- **Manifest:** id `cineagora`, nome `Pipoca Sabor Alho e Óleo`, descrição `Pipoca Sabor Alho e Óleo • Filmes e séries em HLS • Dublado ou legendado`, versão `1.0.0`, autor `PopPlay`, arquivo `providers/cineagora.js` (45893 B), formatos `m3u8`, idioma `pt`, tags `—`, hasSettings `None`, enabled `True`.
- **Hosts/backends:** cineagora.club; api.themoviedb.org
- **Cadeia:** Filmes/séries via cineagora.club → M3U8.
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do King Cine (`providers/cineagora.js`, já no addon). Arquivo do PopPlay byte-idêntico ao do Ivadz (núcleo).
- **Evidência:** Núcleo idêntico ao do Ivadz repo e ao do King Cine (diff de 61 linhas = header + adaptações do King Cine).

### goyabu — Pipoca Sabor Amendoim

- **Manifest:** id `goyabu`, nome `Pipoca Sabor Amendoim`, descrição `Pipoca Sabor Amendoim • Anime até 1080p • Dublado/Legendado PT-BR`, versão `0.1.0`, autor ``, arquivo `providers/goyabu.js` (21299 B), formatos `mp4`, idioma `pt-BR, ja`, tags `—`, hasSettings `None`, enabled `True`.
- **Hosts/backends:** goyabu.io; www.blogger.com; api.themoviedb.org
- **Cadeia:** Anime via goyabu.io → Blogger → MP4.
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo; NÃO está no King Cine.
- **Evidência:** Núcleo idêntico ao do Ivadz repo.

### anitube — Pipoca Sabor Chiclete

- **Manifest:** id `anitube`, nome `Pipoca Sabor Chiclete`, descrição `Pipoca Sabor Chiclete • Anime até 1080p (HLS) • Dublado/Legendado PT-BR`, versão `0.1.0`, autor ``, arquivo `providers/anitube.js` (25521 B), formatos `hls, mp4`, idioma `pt-BR, ja`, tags `—`, hasSettings `None`, enabled `True`.
- **Hosts/backends:** www.anitube.zip; www.blogger.com; youtube.googleapis.com; api.themoviedb.org
- **Cadeia:** Anime via anitube.zip → Blogger/YouTube → HLS/MP4.
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo; NÃO está no King Cine.
- **Evidência:** Núcleo idêntico ao do Ivadz repo.

### dattebayobr — Pipoca Sabor Café

- **Manifest:** id `dattebayobr`, nome `Pipoca Sabor Café`, descrição `Pipoca Sabor Café • Anime até 1080p (MP4) • Dublado/Legendado PT-BR`, versão `0.1.0`, autor ``, arquivo `providers/dattebayobr.js` (19704 B), formatos `mp4`, idioma `pt-BR, ja`, tags `—`, hasSettings `None`, enabled `True`.
- **Hosts/backends:** www.dattebayo-br.com; ads.animeyabu.net; widgets.outbrain.com; api.themoviedb.org
- **Cadeia:** Anime via dattebayo-br.com → MP4.
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo; NÃO está no King Cine.
- **Evidência:** Núcleo idêntico ao do Ivadz repo.

### pobreflixtvfree — Pipoca Sabor Catupiry

- **Manifest:** id `pobreflixtvfree`, nome `Pipoca Sabor Catupiry`, descrição `Pipoca Sabor Catupiry • Filmes e séries • Dublado e legendado (HLS) 480p`, versão `0.1.0`, autor ``, arquivo `providers/pobreflixtvfree.js` (23542 B), formatos `hls, m3u8`, idioma `pt-BR`, tags `—`, hasSettings `None`, enabled `True`.
- **Hosts/backends:** www.pobreflixtvfree.click; plenoflu.com; vaiquecol.com; stellarconductornexus.com; api.themoviedb.org
- **Cadeia:** Filmes/séries via pobreflixtvfree.click → Plenoflu/VaiQueCol → HLS/M3U8.
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo; NÃO está no King Cine (LISTA-PORTAR.md §2: os 4 domínios da família PobreflixTVFree dão 403 Cloudflare da VM; precisam de teste no celular ou probe no BeamUp).
- **Evidência:** Núcleo idêntico ao do Ivadz repo.

### kairou — Pipoca Sabor Ervas Finas

- **Manifest:** id `kairou`, nome `Pipoca Sabor Ervas Finas`, descrição `Pipoca Sabor Ervas Finas • Filmes e séries 1080p (HLS/MP4) • Dublado e legendado`, versão `0.1.0`, autor ``, arquivo `providers/kairou.js` (8038 B), formatos `hls, m3u8, mp4`, idioma `pt-BR`, tags `—`, hasSettings `None`, enabled `True`.
- **Hosts/backends:** kairou.space; api.themoviedb.org
- **Cadeia:** Filmes/séries via kairou.space (`/api/extract` por título). É a VERSÃO ANTIGA do Ivadz (4.661 B): sem sessão de playback, sem cookie, sem `sources[]`.
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** PARCIALMENTE duplicado do King Cine: o King Cine TEM `kairou`, mas com o FIX da v0.9.1 (POST `/api/playback/session` → 204 + Set-Cookie → extract com cookie → `sources[]`, mediaToken de vida curta; confirmado no celular 2026-12-08). O arquivo do PopPlay é o pré-fix, que no King Cine já foi substituído.
- **Evidência:** Núcleo idêntico ao do Ivadz repo; King Cine `providers/kairou.js` (11.723 B) vs PopPlay (4.661 B).

### primeflix — Pipoca Sabor Trufada

- **Manifest:** id `primeflix`, nome `Pipoca Sabor Trufada`, descrição `Pipoca Sabor Trufada • Filmes e séries até 1080p (HLS) • Dublado e legendado`, versão `0.1.0`, autor ``, arquivo `providers/primeflix.js` (11629 B), formatos `hls, m3u8`, idioma `pt-BR`, tags `—`, hasSettings `None`, enabled `True`.
- **Hosts/backends:** primeflix.sh; api.themoviedb.org
- **Cadeia:** Filmes/séries via primeflix.sh → HLS/M3U8.
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do King Cine (`providers/primeflix.js`, já no addon).
- **Evidência:** Núcleo idêntico ao do Ivadz repo; King Cine tem o mesmo provider.

### venoplay — Pipoca Sabor Baunilha

- **Manifest:** id `venoplay`, nome `Pipoca Sabor Baunilha`, descrição `Pipoca Sabor Baunilha • Filmes e séries (HLS) 480p • Dublado`, versão `0.1.0`, autor ``, arquivo `providers/venoplay.js` (9486 B), formatos `hls, m3u8`, idioma `pt-BR`, tags `—`, hasSettings `None`, enabled `True`.
- **Hosts/backends:** www2.venoplay.com; mgeb.lat; nhdapi.com
- **Cadeia:** Filmes/séries via venoplay.com → mgeb.lat/nhdapi → HLS/M3U8. O código tem um FILTRO que rejeita URLs com `username=`, `password=` ou `&token=` — ou seja, descarta fontes com credencial embutida (ver comentários no arquivo, que citam o caso fontedecanais).
- **Credencial embutida:** Não — e o código rejeita ativamente URLs com credencial embutida.
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo; NÃO está no King Cine (VenoPlay foi REMOVIDO do King Cine; consta no manifest do PopPlay como ativo).
- **Evidência:** Núcleo idêntico ao do Ivadz repo; filtro anti-credencial lido no código.

### cinegratis — Pipoca Sabor Azeite e Sal

- **Manifest:** id `cinegratis`, nome `Pipoca Sabor Azeite e Sal`, descrição `Pipoca Sabor Azeite e Sal • Filmes e séries (HLS) • Dublado`, versão `0.1.0`, autor ``, arquivo `providers/cinegratis.js` (11707 B), formatos `hls, m3u8`, idioma `pt-BR`, tags `—`, hasSettings `None`, enabled `True`.
- **Hosts/backends:** cinegratis.co; watch.brstream.cc; api.themoviedb.org
- **Cadeia:** Filmes/séries via cinegratis.co → BrStream (watch.brstream.cc) → HLS/M3U8.
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo; NÃO está no King Cine.
- **Evidência:** Núcleo idêntico ao do Ivadz repo.

### visioncine — Pipoca Sabor Churros

- **Manifest:** id `visioncine`, nome `Pipoca Sabor Churros`, descrição `Pipoca Sabor Churros • Filmes e séries (HLS) • Dublado`, versão `0.1.0`, autor ``, arquivo `providers/visioncine.js` (11863 B), formatos `hls, m3u8`, idioma `pt-BR`, tags `—`, hasSettings `None`, enabled `True`.
- **Hosts/backends:** visioncine.lol; watch.brstream.cc; api.themoviedb.org
- **Cadeia:** Filmes/séries via visioncine.lol → BrStream → HLS/M3U8.
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo; NÃO está no King Cine.
- **Evidência:** Núcleo idêntico ao do Ivadz repo.

### vaiquecol — Pipoca Sabor Pistache

- **Manifest:** id `vaiquecol`, nome `Pipoca Sabor Pistache`, descrição `Pipoca Sabor Pistache • Filmes e séries (HLS) • Dublado`, versão `0.1.3`, autor ``, arquivo `providers/vaiquecol.js` (10100 B), formatos `hls, m3u8`, idioma `pt-BR`, tags `—`, hasSettings `None`, enabled `True`.
- **Hosts/backends:** vaiquecol.com; plenoflu.com; api.themoviedb.org
- **Cadeia:** Filmes/séries via vaiquecol.com (+ plenoflu) → HLS/M3U8. É o player FirePlayer/VaiQueCol — o mesmo que o HypeFlixVIP do King Cine usa como embed.
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo; NÃO está no King Cine como provider próprio (o backend vaiquecol.com é o embed do `hypeflixvip` do King Cine, v0.9.4).
- **Evidência:** Núcleo idêntico ao do Ivadz repo.

### oxeanimes — Pipoca Sabor Lemon Pepper

- **Manifest:** id `oxeanimes`, nome `Pipoca Sabor Lemon Pepper`, descrição `Pipoca Sabor Lemon Pepper • Anime dublado e legendado (HLS) 720p`, versão `0.1.0`, autor ``, arquivo `providers/oxeanimes.js` (15732 B), formatos `hls, m3u8`, idioma `pt-BR`, tags `—`, hasSettings `None`, enabled `True`.
- **Hosts/backends:** oxeanimes.com.br; api.themoviedb.org
- **Cadeia:** Anime via oxeanimes.com.br → HLS/M3U8.
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo; NÃO está no King Cine.
- **Evidência:** Núcleo idêntico ao do Ivadz repo.

### brflix — Pipoca Sabor Costelinha BBQ

- **Manifest:** id `brflix`, nome `Pipoca Sabor Costelinha BBQ`, descrição `Pipoca Sabor Costelinha BBQ • Filmes e séries (MP4/HLS, até 4K)`, versão `0.1.0`, autor ``, arquivo `providers/brflix.js` (18897 B), formatos `mp4, hls, m3u8`, idioma `pt-BR`, tags `—`, hasSettings `None`, enabled `True`.
- **Hosts/backends:** brflix.lat; api.themoviedb.org
- **Cadeia:** Filmes/séries via brflix.lat → MP4/HLS/M3U8 (chave de decode — a exceção aprovada pelo Davi p/ o BRFlix, só decodifica).
- **Credencial embutida:** Não (a chave de decode do BRFlix é a mesma exceção já aprovada; não é login/token).
- **Duplicado ou novo vs Davi:** DUPLICADO do King Cine (`providers/brflix.js`, já no addon).
- **Evidência:** Núcleo idêntico ao do Ivadz repo e ao do King Cine (diff de 45 linhas = header + adaptações).

### animesfhd — Pipoca Sabor Meio Amargo

- **Manifest:** id `animesfhd`, nome `Pipoca Sabor Meio Amargo`, descrição `Pipoca Sabor Meio Amargo • Anime dublado e legendado (HLS) 720p`, versão `0.1.0`, autor ``, arquivo `providers/animesfhd.js` (23937 B), formatos `hls, m3u8`, idioma `pt-BR`, tags `—`, hasSettings `None`, enabled `True`.
- **Hosts/backends:** animesfhd.net; api.themoviedb.org
- **Cadeia:** Anime via animesfhd.net → HLS/MP4.
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo; NÃO está no King Cine.
- **Evidência:** Núcleo idêntico ao do Ivadz repo (após normalizar fim de arquivo).

### seudorama — Pipoca Sabor Framboesa

- **Manifest:** id `seudorama`, nome `Pipoca Sabor Framboesa`, descrição `Pipoca Sabor Framboesa • Doramas legendados (MP4) 720p/360p`, versão `0.1.0`, autor ``, arquivo `providers/seudorama.js` (11372 B), formatos `mp4`, idioma `pt-BR`, tags `—`, hasSettings `None`, enabled `True`.
- **Hosts/backends:** serv01.meusdoramas.club; www.blogger.com
- **Cadeia:** Doramas via API `serv01.meusdoramas.club` → `video.g` do Blogger → `videoplayback` (itag 18/22/37) → MP4. É a versão do Ivadz (7.994 B).
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** PARCIALMENTE duplicado do King Cine: o King Cine TEM `seudorama`, mas é a versão da fork brunosoares9 (7.038 B, com desescape `\uXXXX`/`\/`/`&quot;`/`&amp;` inline), portada na v0.9.1. Implementações diferentes do mesmo backend.
- **Evidência:** Núcleo idêntico ao do Ivadz repo; King Cine `providers/seudorama.js` difere em 358 linhas.

### cplayapp — Pipoca Sabor Torta de Maçã

- **Manifest:** id `cplayapp`, nome `Pipoca Sabor Torta de Maçã`, descrição `Pipoca Sabor Torta de Maçã • Séries e micro-dramas (MP4) 360p/720p`, versão `1.0.0`, autor `PopPlay`, arquivo `providers/cplayapp.js` (19624 B), formatos `mp4`, idioma `pt-BR`, tags `séries turcas, micro-dramas`, hasSettings `None`, enabled `True`.
- **Hosts/backends:** cplayapp.com; appcplay.live; api.themoviedb.org
- **Cadeia:** Séries turcas / micro-dramas via cplayapp.com → MP4.
- **Credencial embutida:** Não.
- **Duplicado ou novo vs Davi:** DUPLICADO do Ivadz repo; NÃO está no King Cine.
- **Evidência:** Núcleo idêntico ao do Ivadz repo.

### moviebox — Pipoca Sabor Cinema Clássico

- **Manifest:** id `moviebox`, nome `Pipoca Sabor Cinema Clássico`, descrição `Pipoca Sabor Cinema Clássico • Filmes e séries 1080p/720p • PT-BR dublado + original`, versão `1.0.1`, autor `PopPlay`, arquivo `providers/moviebox.js` (44228 B), formatos `mp4, dash, m3u8`, idioma `pt`, tags `filmes, séries`, hasSettings `None`, enabled `True`.
- **Hosts/backends:** api.inmoviebox.com; api-in.inmoviebox.com; apig.inmoviebox.com; api3–api7.aoneroom.com; movie-box.co; moviebox.ph; api.themoviedb.org
- **Cadeia:** Filmes/séries via API MovieBox (inmoviebox/aoneroom) → MP4/DASH/M3U8, PT-BR dublado + áudio original. Assinatura HMAC por request.
- **Credencial embutida:** SIM — as 2 chaves HMAC embutidas (as MESMAS já aprovadas pelo Davi em 2026-12-04 p/ o King Cine; revogáveis; o código é byte-idêntico ao do Ivadz). (Valores NÃO reproduzidos aqui.)
- **Duplicado ou novo vs Davi:** DUPLICADO do King Cine (`providers/moviebox.js`, já no addon — porte JS do scraper Kotlin do CinemaOS).
- **Evidência:** Núcleo idêntico ao do Ivadz repo e ao do King Cine (diff de 37 linhas = header + adaptações).

## Origem do código (GitHub / fork?)

**O PopPlay é uma cópia do Ivadzf/ivadz-nuvio-repo (v2.17.1), sem crédito visível.** Provas:

1. **Lista de scrapers:** PopPlay tem 52 = 48 do Ivadz **menos** `framextv` e `noveflix` **mais** 6 próprios (`redeflix2`, `redecanais`, `streamberry`, `pobreflix-direct`, `pipocacine`, `playerflix`). Ordem dos 46 compartilhados é a mesma do manifest do Ivadz.
2. **Versão:** `2.17.1` — idêntica à do Ivadz repo (manifest raw main, 25.617 B, HTTP 200). O manifest do Ivadz não traz campo `id` no topo; o do PopPlay traz `id: org.popplay`.
3. **Conteúdo byte a byte:** baixados os 48 `providers/*.js` do Ivadz (raw.githubusercontent.com, todos HTTP 200) e comparados com o núcleo do PopPlay (removido o wrapper de rebrand, ~3,4 KB por arquivo): **26 arquivos idênticos após normalizar o fim de arquivo** (animesfhd, animezey, anitube, brflix, cineagora, cinegratis, cplayapp, dattebayobr, embedmovies, fshd, goyabu, kairou, megaembed, megaembedapi, moviebox, myembed, oxeanimes, peachify, pobreflix, pobreflixtvfree, primeflix, redeflix, seudorama, vaiquecol, venoplay, visioncine) e **20 diferem em UM único ponto: a chave TMDB** — no Ivadz é um literal embutido no código; no PopPlay virou leitura de variável (`(typeof globalThis !== 'undefined' && globalThis.TMDB_API_KEY) || (typeof TMDB_API_KEY !== 'undefined' && TMDB_API_KEY) || ''`). Nenhum outro byte muda (o `diff` por arquivo dá 2–6 linhas, todas nesse trecho).
4. **Wrapper de rebrand em TODOS os 52 arquivos:** cada arquivo termina com um bloco `/*POPPLAY_FLAVOR_WRAPPER_START*/ … /*POPPLAY_FLAVOR_WRAPPER_END*/` que reescreve `name`/`title`/`description`/`provider` de cada stream p/ 'Pipoca Sabor X' (regex com o nome original do provider, ex.: `RedeFlix2|RedeFlix`, `RedeCanais`, `Streamberry`, `PobreFlix`). É o mecanismo que esconde a origem dos providers na UI.
5. **Settings padronizados:** os 6 arquivos próprios (e só eles, além dos que já tinham) trazem o mesmo bloco `activeSettings`/`onSettings`/`filterBySettings` (audioPreference, minQuality, qualityFallback) — código novo do autor do PopPlay.
6. **Busca por fonte pública:** `browser.search` por 'PopPlay + nuvio/plugin', 'org.popplay', 'Pipoca Sabor + nuvio' — **nenhum repositório GitHub do PopPlay encontrado** (só um `benihila/POPPLAY` no Hugging Face, sem relação confirmada — é um model card, não um addon — e resultados genéricos sobre Nuvio). Não dá para afirmar quem é o autor nem onde está o código-fonte; só o host code.run (`web--popplay--rg2h4m5nr425.code.run`, istio-envoy) e o manifest. O código-fonte, se público, não foi localizado.
7. **TMDB:** a remoção da chave literal é coerente com a landing page do addon, que instrui o usuário a configurar a própria chave TMDB no Nuvio (Settings → Integrations → TMDB Enrichment) — 'vários providers precisam dessa chave para buscar os títulos corretamente'.

## O app (o que o host serve)

- **Raiz `/`:** HTTP 200, 8.625 B, `text/html`. Título 'PopPlay - Nuvio Addon'. Inclui `<script type='module' src='/@vite/client'>` — Vite em modo dev (ou resíduo de dev no deploy). Fundo: imagem de pipoca do Vecteezy. Texto: 'Plugin para Nuvio — Filmes e séries direto no Stremio sem Torrents', instruções de instalação (Settings → Plugins → Add Repository, colar a URL do manifest), aviso de que só a versão sideloaded aceita plugins e da chave TMDB. Rodapé 'PopPlay © 2026'.
- **Headers:** `server: istio-envoy`, `x-powered-by: Express`, `access-control-allow-origin: *`, `cache-control: no-cache`, `strict-transport-security: max-age=31536000; includeSubDomains`. Host code.run.
- **`/manifest.json`:** HTTP 200, 18.229 B, `application/json; charset=utf-8`. Salvo em `/tmp/popplay-manifest.json`.
- **`/configure`:** HTTP 200, 8.625 B — **a mesma landing page** (SPA fallback; não há página de configure real).
- **`/providers/`:** HTTP 200, 8.625 B — **a mesma landing page** (sem listagem de diretório; os arquivos `providers/*.js` só são alcançáveis pelo path exato).
- **`/favicon.svg`:** HTTP 200.
- **`/stream/movie/tt0111161.json`:** HTTP **403**, 33 B, `{"error":"Bots are not allowed."}` — o endpoint de stream existe mas barra a VM (bot gate). Não é veredito sobre o addon; é o que a VM viu.
- **`/catalog/movie/top.json`:** HTTP 200, 34.195 B — catálogo responde apesar de o manifest declarar só o recurso `stream`. Metas com `id: rc:<base64>` (ex.: base64 de `https://streamberry.com.br/filmes/entardecer`), `type: movie`, poster TMDB. Ou seja: o addon tem catálogo próprio (Streamberry) além dos streams.
- **`/providers/<nome>.js`:** todos os 52, HTTP 200 (tamanhos na tabela). Salvos em `/tmp/popplay/providers/`.

## Backends (lista consolidada)

Filmes/séries PT-BR: redecanaiseu.baby, redeflixapi.*, fshd.link (+ proxy 112234152.xyz), megaembed.com/mgeb.*, megaembedapi.site, playerflix.ink (+ embedplayer2.xyz, v1.watchplay.shop), pipocacine.art, cineagora.club, brflix.lat, primeflix.sh, kairou.space, cinegratis.co / visioncine.lol (via watch.brstream.cc), vaiquecol.com (+ plenoflu.com), pobreflixtv.golf (+ streamtape.com), pobreflixtvfree.click (+ plenoflu.com, vaiquecol.com, stellarconductornexus.com), topfilmes.biz, overflix.me, doramasonline.net, doramogo.net (+ forks-doramas.netflxx.shop), seudorama (serv01.meusdoramas.club + Blogger), streamberry.com.br (via bridge/catálogo), pobreflix-direct (índice JSON no GitHub WaveLy2308/api_pobreflix_filmes), cplayapp.com/appcplay.live, moviebox (api.inmoviebox.com, api-in/apig, api3–api7.aoneroom.com, movie-box.co, moviebox.ph).

Animes: anizone.to, anizero.org, amyflix.net, topanimes.net, superanimes (animestvs.org), animefire.one, animeq.cloud (animesonlinecloud), animesonline.blue, otakulogia.com, anibunker.com, animeshd.to, animy.net, donghuanosekai.com, tomato (prod-api.tomatoanimes.com, edge.betomato.com), animezey (Cloudflare Workers), animescloud/animesdigital (DooPlay/file-hosts), goyabu.io, anitube.zip, dattebayobr (dattebayo-br.com), oxeanimes.com.br, animesfhd.net. Metadados de animes: graphql.anilist.co, kitsu.io, api.themoviedb.org. File-hosts DooPlay recorrentes: animeav1.com, embed69.org, goodstream.one, hglink.to, la.movie, ok.ru, pixeldrain.com, sololatino.net, streamtape.com, streamwish.to, uqload.com, vibuxer.com, vidmoly.me, dailymotion.com, yourupload.com, xupalace.org.

## O que falta (p/ o worker de cadeia / relatório final)

- Testar a cadeia dos 3 bridge-only (`redeflix2`, `redecanais`, `streamberry`) e dos 3 próprios com cadeia visível (`pobreflix-direct`, `pipocacine`, `playerflix`) no vivo — o `/stream` dá 403 p/ a VM ('Bots are not allowed'), então o teste precisa de outro caminho (celular do Davi ou probe no BeamUp, se ele aprovar).
- Decidir o que fazer com o JWT embutido do `tomato.js` (única credencial nova; sem aprovação do Davi) — não é veredito deste levantamento.
- Confirmar se `redecanaiseu.baby` é espelho vivo do RedeCanaisBuilders (o King Cine usa `redecanais.builders`) e se `streamberry.com.br` abre do BeamUp.
- O `peachify.js` não teve a cadeia totalmente decodificada (hosts montados em runtime).

## Arquivos desta análise (VM)

- Manifest: `/tmp/popplay-manifest.json` (18.229 B). Manifest do Ivadz p/ comparação: `/tmp/ivadz-manifest.json` (25.617 B).
- Providers do PopPlay: `/tmp/popplay/providers/` (52 arquivos, todos HTTP 200). Núcleos sem wrapper: `/tmp/popplay/core/`.
- Providers do Ivadz p/ comparação: `/tmp/ivadz/providers/` (48 arquivos, todos HTTP 200).
