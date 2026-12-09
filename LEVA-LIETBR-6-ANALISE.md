# Leva lietbr #6 — análise (2026-12-09)

3 sites do Discord do lietbr (continuação das levas 1–5): `megafilmeshd50.cyou`, `oneflix.live`, `cinemacity.cc`.
Resultado: **1 portável, 1 duplicata (cuja fonte precisa de prova), 1 precisa de prova.**

| Site | Veredito | Motivo (uma linha) |
|---|---|---|
| **MegaFilmesHD50** (`megafilmeshd50.cyou` → `megafilmeshd.center`) | **PORTÁVEL p/ addon** | IPS + videobox PT-BR; cadeia Byse provada da VM até master `.m3u8` 200 (CdD e BB 1x1, 1080p) com o `lib/byse.js` que o addon já tem; sem login, sem Turnstile |
| **OneFlix .live** (`oneflix.live`) | **DUPLICATA** | Não é OneFlix — alias 301 do Mega Filmes HD (`megafilmeshd1.com`); a fonte por trás precisa de prova (áudio desconhecido, BB sem bytes, token por requisição) |
| **CinemaCity** (`cinemacity.cc`) | **PRECISA DE PROVA** | Cloudflare challenge 403 em tudo da VM; fontes secundárias indicam catálogo EN-first sem PT-BR e provável gate de login p/ playback |

## §1. MegaFilmesHD50 — PORTÁVEL p/ addon

### O que é
- **Invision Community (IPS) + app videobox** — não é WordPress/DooPlay, não é Xtream, não tem API própria de vídeo. Os vídeos são embeds de file hosts terceiros.
- `megafilmeshd50.cyou` é só um alias: `https://megafilmeshd50.cyou/` e `https://www.megafilmeshd50.cyou/` dão **301 → `https://www.megafilmeshd.center/`**. O site real é o `.center`.
- **Não é o `megafilmeshdonline.art`** (leva 5 sites, myembed estacionado, FECHADO): a cadeia aqui é outra (Byse/MixDrop/DoodStream/Streamtape via `playerData`), então não é duplicata dele. Também não é duplicata do Streamberry: o host de vídeo Byse é o mesmo, mas o indexador/fonte é outro.

### Catálogo
- Filmes + séries + animes, PT-BR, dublado e legendado (badges DUB / DUAL / LEG nos cards).
- **Cidade de Deus presente**: filme dublado, id 2256 — `filmes/online/cidade-de-deus-dublado-2256/`.
- **Breaking Bad presente**: série dublada, id 3424; **1x1 "Piloto"** id 3425 — `episodios/online/breaking-bad-1x1-dublado-3425/`. Episódios via `do=episodesList` (200, 2.953 bytes, S1 completa listada).
- `/filmes/` pág. 1 com 52 links de filmes; sitemap index ativo (`sitemap.php`, 200, 11.633 bytes).

### Cadeia provada (VM, tudo como guest, sem login)

| Passo | Resultado |
|---|---|
| Homepage `.cyou` → `.center` | 301, depois **200, 75.577 bytes** (~10,9 s) |
| Busca POST `?app=videobox&module=video&controller=index&do=buscarContent` + `q=cidade de deus` | **200, 2.770 bytes** JSON, 3 resultados (CdD 2002, CdD: A Luta Não Para, SP: Crônicas…) |
| Busca POST `q=breaking bad` | **200, 7.401 bytes** JSON, 10 resultados (BB 2008 em 1º) |
| Ficha CdD | **200, 39.245 bytes** |
| `playerData&id=2256` (CdD) | **200, 634 bytes** JSON: Byse, DoodStream, MixDrop, Streamtape; `servers_dub` com os 4 códigos; `servers_leg` vazio |
| `playerData&id=3425` (BB 1x1) | **200, 880 bytes** JSON: mesmos 4 players; `servers_dub` e `servers_leg` preenchidos |
| Embed Byse CdD `bysebuho.com/e/4gkg9bbf5nrl` | **200, 2.953 bytes** (SPA "Byse Frontend") |
| Fluxo Byse (via `lib/byse.js`: challenge → attest → captcha PoW → verify → playback) | **OK em 2.055 ms; PoW dificuldade 12 resolvido em 88 ms** |
| Master HLS CdD (`edge1-moscow-sprintcdn.owphbf24.com`, `hls2/09/12251/4gkg9bbf5nrl_x/master.m3u8`) | **200, 640 bytes, `#EXTM3U` com variante 1920x1032** |
| Mesmo fluxo BB 1x1 (`bysebuho.com/e/0zepefgzk0uw`) | **OK em 2.924 ms; PoW 12 em 145 ms; master 200, 609 bytes, variante 1920x1080** |

Detalhes que importam p/ o port:
- A busca e o `playerData` são endpoints do próprio IPS: a busca **só funciona via POST com cookie de sessão + `X-Requested-With: XMLHttpRequest`** — o GET direto dá **403 "Sorry, you do not have permission for that!" (erro 2VB4/1, 23.006 bytes)**. O `playerData` aceita GET com header XHR.
- O player não existe no HTML estático: a ficha traz `<div id="view" data-video-id="…" data-tmdb-id="…">` vazio (lazy load); os dados vêm do `playerData`.
- O Byse aqui é o **mesmo fluxo do Pomfy/Streamberry** (origem `bysebuho.com`, SPA com `/api/videos/…`), e o resolver do addon funcionou sem nenhuma adaptação — só mudou o `parentPage` p/ a ficha do `.center`.
- Legendas: `tracks: []` no Byse de CdD (dublado, esperado).

### Outros servidores (não provados / mortos)
- **MixDrop** (`mxdrop.click/e/jdzk8rmxsez4q`): embed **200, 78.570 bytes**; o JS empacotado decodificado revela o MP4 em `<vserver>.mxcontent.net/v2/<id>.mp4` com assinatura e expiração (valores omitidos por regra). Mas o fetch do MP4 da VM dá **403 nginx (548 bytes)** — tentado com cookie PHPSESSID do embed + `Referer` do embed + `Accept: video/*`, Range e GET cheio. **URL provada como existente, bytes NÃO provados da VM.**
- **DoodStream** (`playmogo.com/e/ij2wvwaxmrb4`): **403 Cloudflare "Just a moment..." (3.257 bytes)** só da VM — artefato de datacenter até prova em contrário.
- **Streamtape**: o código vem como `hide` e `streamtape.com/e/hide` dá **404 (21.289 bytes)** — servidor indisponível nestes títulos.

### Bloqueios
- **Sem login p/ assistir** (busca, ficha, `playerData` e Byse, tudo como guest, `memberID: 0`). Registro só é pedido p/ comentários, pedidos e favoritos; não afeta o playback.
- Sem Turnstile/captcha no site; só o PoW interno do Byse (dificuldade 12 aqui, igual ao Pomfy, resolvido em <150 ms).
- Sem credencial embutida encontrada; sem paywall; sem geo-bloqueio observado.

### O que NÃO foi possível observar
- Playback no celular (Nuvio/AOTV) — a prova da VM cobre até o master `.m3u8`, não o play no app.
- MixDrop e DoodStream a partir de IP residencial/móvel ou do BeamUp.
- O fluxo legendado até o master (só o dublado foi resolvido no Byse; o BB 1x1 tem códigos `leg` próprios, não testados).
- Se a dificuldade do PoW Byse varia neste host (12 nos dois testes de hoje).

### Ressalvas p/ o porte
- A busca exige POST + cookie de sessão + header XHR; o `playerData` exige header XHR.
- Mesmo risco de PoW 16 do Pomfy/Streamberry (hoje 12, <200 ms; a 16 estoura o timeout).
- MixDrop/DoodStream são 2º/3º servidor em potencial, não provados — o porte pode ir só com o Byse.

### Provas opcionais (p/ fechar MixDrop/DoodStream)
1. **MixDrop MP4** — no Termux: `curl` no MP4 revelado pelo embed com `Referer: https://mxdrop.click/e/jdzk8rmxsez4q` e checar `ftyp` nos primeiros bytes; ou probe no BeamUp (GET no MP4, retornar só status/bytes/tipo). Se der 200 + `ftyp`, o MixDrop entra como 2º servidor.
2. **DoodStream** — abrir `https://playmogo.com/e/ij2wvwaxmrb4` no celular, ou probe no BeamUp (GET no embed, retornar status/bytes).
3. **Aceite final do Byse** — teste no celular do CdD dublado e do BB 1x1 via addon (a cadeia da VM já está provada; falta o play no Nuvio/AOTV).

## §2. OneFlix .live — DUPLICATA (alias do Mega Filmes HD)

### O que é
- `oneflix.live` **NÃO é um site OneFlix.** É apenas um alias de redirect para o **Mega Filmes HD** (`megafilmeshd1.com`), família já triada (leva megafilmes: `megafilmeshdonline.art` → página estacionada do myembed). O NÃO PODE antigo de "OneFlix" **não se aplica a este domínio, porque o domínio não é o OneFlix** — o OneFlix de verdade é o `oneflix.us` (leva #4, morto/estacionado).
- O site por trás do alias é próprio e customizado (não WordPress/DooPlay; CSS/JS `aniflix-*`), em PT-BR, com filmes, séries, animes e **canais de TV ao vivo** (`/canais`, ex. `/canal/a-fazenda`, `/canal/cartoon-network`).
- Sem login, sem captcha/Turnstile no site em si, sem paywall. Sem credencial embutida.
- Não hospeda vídeo próprio: é um **agregador de embeds** — ficha → `player.php` → `generate_token.php` → `embedyplayer.xyz` (seletor de 7 players) → APIs de embed de terceiros.

### Cadeia completa (VM, 2026-12-09 ~03:35–03:40, UA Chrome 120)

1. `oneflix.live` → **301** → `megafilmeseserieshd.xyz` → **301** → `megafilmeseserieshd.vip` → **301** → `megafilmeseserieshd.click` → **301** → `megafilmeshd1.com` → **200, 98.528 bytes** (título "Mega Filmes HD - Filmes e Séries Online Grátis HD"). 4 redirects, todos 301.
2. Busca `/search?q=Cidade+de+Deus` → **200, 340.491 bytes**; acha `/filme/cidade-de-deus`. Busca `/search?q=Breaking+Bad` → **200, 256.389 bytes**; acha `/serie/breaking-bad-2008`.
3. Ficha CdD → **200, 70.064 bytes**; iframe `/player.php?type=filme&tmdb=598&layout=2`. Ficha BB → **200, 91.914 bytes**; iframe `/player.php?type=serie&id=1396&season=1&episode=1&layout=2` (S1E1–E7 listados, 5 temporadas).
4. `player.php` → **200, 3.646 bytes** (shell JS) → GET `/generate_token.php?type=filme&id=&tmdb=598&season=&episode=` → **200, 81 bytes** JSON `{ok:true, mode:"iframe", url:"https://embedyplayer.xyz/embed/598?type=filme"}`. BB idem → **200, 86 bytes**.
5. `embedyplayer.xyz/embed/598` → **200, 5.659 bytes**, seletor "Selecione um player" com 7 servidores (mesma lista p/ BB): 1 superflixapi.boats · 2 embed-api.clickhost.xyz · 3 streambetter.xyz · 4 redeflixapi.my · 5 myembed.biz · 6 comprarebom.xyz · 7 megaembed.com.
6. **Player 2 (clickhost)** — GET `/embed/filme/598` → **200, 28.719 bytes**, título "Anúncio": gate de anúncio VAST, redireciona p/ `?ad_played=1` (o bypass por GET direto funcionou, sem assistir anúncio) → **200, 40.730 bytes**, título "Cidade de Deus (2002)", carrega hls.js + mpegts.js, `ApiEmbedConfig.servers`: FlashTV (id 11510794), SpeedNET (10697453), UniTV (12373671).
7. POST `/embed/stream/12373671/init` → **200, 203 bytes** JSON `{ok:true, url:"/embed/stream/12373671?token=…", is_hls:false, is_native:true}` (token por requisição — valor omitido por regra).
8. GET na URL tokenizada → servidor **ignora o header Range** e despeja o arquivo inteiro (~1,55 GB, `Content-Length` 1.550.824.773); primeiros 32 bytes: `00000020 ftypisom … isomiso2avc1mp41` — **MP4 válido, provado da VM** (59,7 MB recebidos em 25 s antes do timeout; arquivo descartado após a checagem).

### Os outros 6 servidores (CdD, VM)

| Servidor | Resultado |
|---|---|
| superflixapi.boats | **403, 25 bytes** ("Your request was blocked") — confirma "encerrado" |
| myembed.biz | **200, 94.951 bytes**, mas título "Investidor.blog — FIIs, Ações…" — domínio reaproveitado/estacionado, confirma triagem anterior |
| redeflixapi.my | **200, 4.456 bytes**, Turnstile ("Confirmação de segurança - RedeFlixApi") — não furado |
| streambetter.xyz | **200, 3.498 bytes**, Turnstile ("Verificando...") — não furado |
| comprarebom.xyz | **404, 548 bytes** |
| megaembed.com | embed **000, 0 bytes** (empty reply, 2 tentativas); raiz **403, 5.189 bytes** |

Dentro do clickhost, por servidor (CdD): FlashTV **502, 16 bytes** ("error code: 502", 2 vezes); SpeedNET **0 bytes em 25 s**; UniTV **funcionou** (único). Confiabilidade varia por servidor/título.

### Breaking Bad 1x1 — cadeia parcial
`?ad_played=1` → **200, 40.622 bytes** ("Breaking Bad - Piloto"), servidores MegaVODS (11444895) e SpeedNET (12432827); POST init nos dois → **200, 203 bytes, ok:true** em ambos. Mas o stream tokenizado: HEAD **0 bytes em 20 s** (2x) e GET **000, 0 bytes em 15 s**. **Mídia de BB NÃO verificada da VM** — só o token foi emitido.

### O que NÃO foi possível observar
- **Áudio do MP4 provado (dublado x legendado):** a ficha do Mega Filmes traz "Dublado/Legendado" só como texto de SEO; a cadeia do player não tem nenhuma seleção de áudio e a página do clickhost não rotula o áudio. Impossível saber da VM sem decodificar o arquivo.
- **BB tocando:** token emitido, zero bytes de mídia.
- **Validade do token a partir do IP do BeamUp** (o token pode ser amarrado a IP/sessão) e tempo de expiração.
- **Canais ao vivo** (`/canais`): não testados — fora do escopo do addon VOD, só registro.

### O que precisaria de prova (p/ reabrir o Mega Filmes HD como fonte)
1. **No celular (Termux):** abrir `https://megafilmeshd1.com/filme/cidade-de-deus`, tocar o player e dizer (a) qual servidor tocou e (b) se o áudio é dublado ou legendado — isso decide PT-only e o rótulo do cartão. Comando equivalente, se quiser só o teste de rede: `curl -s -o /dev/null -w "%{http_code} %{size_download}\n" -A "Mozilla/5.0" "https://megafilmeshd1.com/generate_token.php?type=filme&id=&tmdb=598&season=&episode="` (esperado: 200).
2. **Probe no BeamUp (rota temporária, depois remover):** repetir os passos 4–8 da cadeia (generate_token → embedyplayer → clickhost `?ad_played=1` → POST `/embed/stream/<id>/init` → GET na URL tokenizada com Range 0–15) e devolver só status, bytes e os 4 primeiros bytes (`ftyp`?). Se o token falhar de lá, a fonte só serve no celular (candidato a plugin, não a addon).
3. **Não portar sem as provas 1 e 2 acima.**

Nota de parentesco: a cadeia de redirects do `oneflix.live` passa por `megafilmeseserieshd.xyz` (leva #1, em análise paralela) — mesmo operador, domínios diferentes da mesma família Mega Filmes HD.

## §3. CinemaCity — PRECISA DE PROVA

### O que foi testado na VM (status/bytes exatos)

| Teste | Resultado |
|---|---|
| `GET https://cinemacity.cc/` (UA desktop Chrome 120) | **403**, 4.919 bytes, `cf-mitigated: challenge`, ray `a670f6772ccf0ece-SEA` — página "Just a moment..." (managed challenge) |
| `GET https://www.cinemacity.cc/` | **403**, 5.125 bytes, challenge |
| `GET http://cinemacity.cc/` | **301** (465 bytes) → `https://cinemacity.cc/` |
| UA mobile (Pixel 7 / Chrome 120) | **403**, 5.164 bytes |
| `GET https://cinemacity.cc/?s=cidade+de+deus` | **403**, 5.672 bytes |
| Headers completos de navegador + HTTP/2 | **403**, 5.447 bytes |
| `/sitemap.xml`, `/sitemap_index.xml` | **403** (5.168 / 4.919 bytes) |
| `/robots.txt` | **200**, 2.676 bytes — só o template genérico gerenciado pela Cloudflare (`Allow: /`, sem sitemap nem estrutura de URLs) |
| DNS | `198.18.179.30` |

Nenhum HTML real do site foi obtido na VM. Consequência: **stack desconhecida** (não deu para dizer se é WordPress/DooPlay, IPS/videobox, Melody/player3, API própria ou Xtream), **sem cadeia até `.m3u8`/`.mp4`**, sem teste de busca, ficha ou player.

### O que se sabe por fontes secundárias (crawls de buscador + reviews)
- **O que é:** indexador "CinemaCity" de filmes/séries/anime/asiático/indiano, com player embutido e lista de servidores alternativos (reviews citam "Server 1, Server 2, StreamTape, VidCloud" — genérico, não confirmado no HTML). Domínio registrado em **junho/2025**; vários serviços de segurança o sinalizam como suspeito.
- **Catálogo (crawl da homepage, 2026-11-02; `/movies/`, 2026-05-19, 51 páginas):** seções Trending / General / Anime / Asian / Indian / TOP 10; títulos com botão "Play Details" e selos CAM-Rip/TS; **tudo em inglês, sem seção PT-BR e sem títulos brasileiros visíveis**. Busca `site:cinemacity.cc "Cidade de Deus"` e `"City of God"` não retornou nenhuma página do site — **sem evidência de CdD ou Breaking Bad no catálogo**.
- **Login:** fontes conflitantes. Um artigo genérico de SEO diz que não precisa de conta (pouco confiável: alega publicação em 2020, antes do domínio existir). Uma lista de recursos diz "requires sign-up". Evidência mais forte: **gravação de tela real de usuário (reel, 2026-10-27) mostra na ficha do título "Guests are not allowed to watch or download this content"** — ou seja, assistir/baixar exige conta logada.
- **PT-BR:** nenhuma evidência de dublado ou legendado PT-BR em nenhuma fonte. Catálogo EN-first.

### Bloqueios
- **Cloudflare managed challenge** em todos os caminhos na VM (artefato de datacenter até prova em contrário — não fecha veredito sozinho).
- **Provável gate de login para playback** (evidência visual de usuário real, não da VM).
- Nenhuma credencial embutida encontrada (nada foi observável); sem paywall ou geo confirmados.

### O que NÃO foi possível observar
Tudo ao vivo: HTML, stack, busca, ficha de CdD/BB, player, hosts de embed, cadeia até o vídeo, e se há opção de áudio/legenda PT-BR.

### Prova necessária (antes de qualquer decisão de portar)
1. **Termux no celular do Davi:** `curl -s -o ~/cc.html -w "%{http_code} %{size_download}\n" -A "Mozilla/5.0" https://cinemacity.cc/` — diz se o challenge aparece no IP residencial/móvel. Se passar, abrir uma ficha de filme e procurar o texto "Guests are not allowed" e qualquer opção de idioma/legenda PT-BR.
2. **Se o passo 1 passar e NÃO houver gate de login:** probe no BeamUp (rota temporária, depois remover) replicando homepage → busca → ficha → player, para extrair os hosts de embed.
3. **Só então** valeria checar CdD (`Cidade de Deus`, 2002) e BB 1x1 no catálogo e a cadeia até o `.m3u8`/`.mp4`.

Ressalva: mesmo que a prova passe, o site tende a cair na regra PT-only (catálogo EN-first, zero evidência de PT-BR) e no gate de login para playback — dois motivos independentes para provável NÃO PORTÁVEL após a prova.
