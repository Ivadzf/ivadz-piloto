# Leva lietbr #5 — 10 sites (2026-12-09)

5ª leva do Discord do lietbr (lawlietbr). 10 sites, **0 portáveis**: 2 precisam de prova, 6 fechados, 2 duplicatas. Nenhum `.m3u8`/`.mp4` novo validado de ponta a ponta — o único vídeo provado nesta leva (CdD e BB 1x1 no `embed.bugoumods.com`) vem de painel Xtream com credencial embutida, inelegível por regra.

| # | Site | Veredito |
|---|---|---|
| 1 | onlinefilmes1.lat | **NÃO PORTÁVEL** — domínio estacionado à venda |
| 2 | loveflix.stream → loveflixtv.org | **DUPLICATA** — só Abyss + BYSE (ambos já no King Cine) |
| 3 | cnvsweb.stream | **NÃO PORTÁVEL** — domínio expirado/estacionado + marca é IPTV pago |
| 4 | megaflix.lat | **NÃO PORTÁVEL** — domínio morto, zero bytes |
| 5 | donflix.pages.dev | **NÃO PORTÁVEL / DUPLICATA** — deployment quebrado (1103); o projeto vivo é só um seletor de iframes VidSrc |
| 6 | embedplayapi.site | **PRECISA DE PROVA** — provável duplicata do `embedplayapi.top` (leva 1); Cloudflare bloqueia tudo da VM |
| 7 | embed.bugoumods.com | **NÃO PORTÁVEL** — painel Xtream de revenda paga, credencial embutida |
| 8 | seriesflixplay.ink → seriesflixclub.com | **PRECISA DE PROVA** — catálogo completo, sem fonte própria; cadeia morre no vaiquecol (403 VM) e no streambetter (Turnstile VM) |
| 9 | embedplayapi.top | **DUPLICATA da leva 1** — não re-analisado |
| 10 | betterflix.click → betterflix.me | **NÃO PORTÁVEL** — fonte única é o StreamBetter, serviço comercial pago |

## 1. onlinefilmes1.lat — NÃO PORTÁVEL (domínio estacionado à venda)

Não é um site de streaming. `GET https://onlinefilmes1.lat/` → **200, 6.989 bytes**, página de parking "This domain is for sale" (formulário "Contact the Owner", `Server: Angie`). `www` e `http://` devolvem a mesma página (6.990 bytes). DNS `198.18.179.25` (mesma faixa de parking do cnvsweb). Busca web só retorna a lista de domínios recém-registrados de **07/10/2026** — domínio novo, sem nenhuma pegada como site de streaming. Sem catálogo, sem busca, sem player, sem fonte. Nenhuma prova muda o veredito: a página de venda é a resposta real do servidor, não um bloqueio.

## 2. loveflix.stream — DUPLICATA (só Abyss + BYSE)

`loveflix.stream` é só um redirect: `GET /` → **301** → `https://www.loveflixtv.org/` → **200, 113.508 bytes**, WordPress + tema ToroFilm, PT-BR, filmes + séries, Dublado/Legendado. **Não tem player próprio**: cada ficha embute um único iframe do agregador `painel-aso.sbs`, e esse agregador só serve **Abyss** e **BYSE** — as duas fontes já existem no King Cine.

Cadeia provada da VM: busca `/?s=Breaking+Bad` → 200 → ficha `/serie/assistir-breaking-bad-a-quimica-do-mal-online/` → **200, 72.780 bytes**, 1 iframe `https://www.painel-aso.sbs/embed/1396` → **200, 76.592 bytes**, 5 temporadas; S1E1 (`/episodio/18145`) → **200, 11.043 bytes**, auto-play só Abyss dublado (`player.abyssplayer.com/iqYVq7a2S`). Filme de amostra (Vingadores: Ultimato): ficha → 200 → iframe `/filme/tt4154796` → **200, 12.103 bytes**, 2 opções Dublado: Abyss (`player.abyssplayer.com/wDnIl8jQd`) e BYSE (`embedplaybyse.top/e/9rsh4wax3y1f/...`, 1080p).

Controles: **Cidade de Deus (filme 2002, TMDB 598): AUSENTE** — a busca só traz o spin-off série 2024, slug direto dá 404. **Breaking Bad 1x1: PRESENTE** (Abyss dublado). Ressalvas do agregador: blacklist de referrer com 81 domínios (o `loveflixtv.org` não está nela), beacon `POST /rastreador/` e redirector de anúncio ao dar play. Não verifiquei exaustivamente se algum título oferece um 3º player além de Abyss/BYSE.

**Veredito: DUPLICATA — não portar.** Portar o Loveflix ou o painel seria reembalar as mesmas duas fontes, com camada de anúncios/redirecionamento por cima. Nenhuma fonte nova.

## 3. cnvsweb.stream — NÃO PORTÁVEL (domínio expirado + IPTV pago)

O domínio **expirou e está estacionado** (parking ParkLogic). `GET https://cnvsweb.stream/` → **HTTP 000, 0 bytes, 3/3 tentativas** — TLS 1.3 completa OK, certificado Let's Encrypt válido, e o servidor fecha a conexão sem responder (curl 52). `http://` → **200, 5.524 bytes**, página ParkLogic com `tenant: "openprovider-expired"`. DNS `198.18.179.26` (mesma faixa de parking do onlinefilmes1.lat).

A marca CNVS existe, mas hoje é **IPTV pago por assinatura** — Instagram `@cnvs.oficial`, post de 07/12/2026: "Filmes, séries e canais ao vivo, a partir de **R$ 8,90 por 30 dias, ativação imediata via PIX**". Mesmo que o site ressurgisse em outro domínio, seria paywall/login — barrado pela regra dura. Nenhuma prova é necessária: o parking é a resposta real do servidor. (O novo domínio da CNVS não foi investigado — IPTV pago está fora do escopo de qualquer forma.)

## 4. megaflix.lat — NÃO PORTÁVEL (domínio morto)

**Zero bytes em todas as variantes da VM**: `https://`, `http://`, `www`, `/?s=cidade+de+deus`, `/robots.txt` — tudo **HTTP 000, 0 bytes** (curl 52, "Empty reply from server"); TLS 1.2 forçado, HTTP/2, UA mobile Android e conexão direta aos IPs antigos com SNI também dão 000. O handshake TLS completa e a origem fecha a conexão em seguida. Não é página de Cloudflare, não é 403, não é captcha — é ausência total de resposta.

Histórico: crawl de **29/06/2026** mostrava um site de streaming real ("MegaFlix – Filmes Online Grátis"); registro de **23/08/2026** já o lista como **Parking Page**. Site vivo em junho, estacionado em agosto, sem resposta em dezembro. **Relação com o NÃO PODE antigo:** o "MegaFlix" de lá era o **app MegaFlix (APK, "MegaCorp+")** — produto diferente deste domínio web; o `megaflix.lat` era um site homônimo (há vários clones "MegaFlix"). Não dá para afirmar que é "o mesmo MegaFlix".

Prova que poderia reverter: `curl -I https://megaflix.lat/` no Termux devolvendo homepage real. Pelo histórico, a expectativa é que continue morto.

## 5. donflix.pages.dev — NÃO PORTÁVEL / DUPLICATA (deployment quebrado; projeto vivo = seletor VidSrc)

O deployment `donflix.pages.dev` está **quebrado no lado da Cloudflare**: `/`, `/robots.txt`, `/manifest.json`, `/api`, `/filmes`, `/series`, `/sitemap.xml` — tudo **HTTP 500, 17 bytes, corpo `error code: 1103`** (erro ao renderizar no Cloudflare Pages). Não é bloqueio da VM: é o próprio site fora do ar.

O projeto Donflix continua vivo em outro deployment: `donflix2.pages.dev` (**200, 3.068 bytes**, SPA React — Create React App) + domínio-irmão `donflix.org`. **É o mesmo Donflix do NÃO PODE antigo** (OneFlix/StartFlix/Donflix/RoboxFilme4k) — título, descrição e domínios batem; agora dá para provar **por quê** com evidência própria.

O `donflix2` não tem fonte própria: é um **seletor de iframes de embeds de terceiros** (7 opções por título, TMDB id concatenado). Filmes: `player.autoembed.cc`, `vidsrc.xyz`, `vidsrc.cc` v3 e v2, `vidsrc.vip`, `embed.warezcdn.link/filme/`, `vidlink.pro/movie/`. Séries: os mesmos 7 hosts. O "buscador de fontes recomendadas" do app está morto no código (`get()` devolve sempre `{sources: [], subtitles: []}` vazio). Catálogo via API do TMDB (chave deles embutida no JS público — valor não reproduzido, jamais reutilizável); legendas via worker OpenSubtitles.

Teste direto dos embeds com CdD (TMDB 598), Referer `donflix2.pages.dev`, da VM: `vidsrc.cc/v2` → **000** (timeout 12 s); `vidsrc.xyz` → **000** (empty reply 52); `embed.warezcdn.link` → **000** (empty reply 52); `vidlink.pro` → **200, 59.964 bytes**, shell Next.js sem `.m3u8`/`.mp4` no HTML. **Nenhum `.m3u8`/`.mp4` obtido da VM.**

**Veredito: DUPLICATA de VidSrc (já no NÃO PODE) + NÃO PORTÁVEL como fonte própria.** O grosso é a família VidSrc (`vidsrc.cc`/`vidsrc.xyz`/`vidsrc.vip`); os demais são agregadores genéricos do mesmo tipo, sem catálogo PT-BR próprio (streams majoritariamente em inglês com legenda). Portar o Donflix seria portar o VidSrc por tabela — e o plugin também precisaria da fonte por trás. (Cautela: Gridinsoft/ScamAdviser classificam o `donflix.pages.dev` como phishing 1/100 — alerta automatizado, não motivo do veredito.)

## 6. embedplayapi.site — PRECISA DE PROVA (provável duplicata do `.top`)

"EmbedplayApi — Api de streaming grátis para seu site": API de embed por TMDB id, sem catálogo navegável. **Cloudflare managed challenge 403 em tudo da VM**: `/` → **403, 3.274 bytes** ("Just a moment..."); `/api`, `/api/docs`, `/docs`, `/player`, `/v1`, `/search` → 403; `/embed` → 000; segunda requisição com cookie jar → 000. DNS `198.18.179.28`.

Comparação com o `.top`: o `embedplayapi.top` devolve **exatamente o mesmo comportamento** — 403, "Just a moment...", 5.196 bytes, IP `198.18.178.219`. Mesma marca, mesmo challenge, IPs vizinhos no mesmo range. **Não dá para provar por bytes que é o mesmo serviço** — o challenge impede qualquer leitura de conteúdo, docs ou endpoints nos dois domínios. Indício forte de duplicata, não prova.

**Prova exata que falta:** um fetch passado do Cloudflare (Termux no celular ou probe no BeamUp — só com aprovação do Davi) lendo a homepage/docs da API do `.site` e comparando endpoints/parâmetros com o que a leva 1 levantar do `.top`. Se a leva 1 concluir que o `.top` é portável ou não, o `.site` herda o veredito.

## 7. embed.bugoumods.com — NÃO PORTÁVEL (painel Xtream de revenda, credencial embutida)

"StreamFlix Premium" — **painel de revenda Xtream/IPTV**, não um site de embeds nem um scraper. Frontend PHP 8.3 (Hostinger/LiteSpeed, Cloudflare na frente) falando com backend Xtream. Catálogo próprio (filmes, séries, canais 24h), busca, login/cadastro, planos pagos via Pix (TOP 5 dias R$ 3 até TOP 90 dias R$ 30) e exportação de API/M3U.

Cadeia **provada da VM até MP4 real**, passo a passo: homepage → **200, 140.169 bytes** → `global_search` CdD → **200, 892 bytes** (VOD stream_id `14678600`, `container_extension: mp4`) → `movie_info` → **200, 848 bytes** (revela `custom_sid` apontando o servidor Xtream `schomecare.uk:80`) → `player.php?type=vod_streams&id=14678600` → **200, 101.541 bytes** (player hls.js com a URL `https://teco.bugoumods.com/movie/U/U/14678600.mp4?domain_auth=embed.bugoumods.com`) → **307** p/ `/vod.php?...` (header `x-iptv-version: 5.52.54` — painel Xtream) → **200, `video/mp4`**, Range 0-0 → **206, `bytes 0-0/1550824773`** (~1,55 GB), `ftyp isom/avc1/mp41`. **BB 1x1 idem**: `teco.bugoumods.com/series/U/U/14767384.mp4` → 307 → **206, `video/mp4`, `bytes 0-0/301997329`** (~302 MB). Sem Referer o MP4 dá 403; o fluxo precisa do cookie/sessão do redirect. `vod_streams` (lista completa) → **200, 10.925.129 bytes, 36.360 itens**.

**Veredito: NÃO PORTÁVEL — nem p/ addon, nem p/ plugin.** A cadeia exige a **credencial Xtream embutida na página pública do player** (usuário/senha de demonstração — valores omitidos aqui por regra) e o host `schomecare.uk:80`. Embutir credencial Xtream no repo público é proibido (mesmo precedente do meuvod). A fonte não é raspável: não há scraper, só um catálogo Xtream servido por terceiros — e a conta demo pode ser revogada/mudar. O fato de o MP4 tocar sem login não muda isso. Áudio (dublado vs legendado) não foi conferido; nomes trazem sufixos "LEG", sugerindo variantes legendadas. Subdomínios irmãos `cinema.bugoumods.com` ("Cinema TV", PWA) e `v3d.bugoumods.com` não foram aprofundados.

## 8. seriesflixplay.ink — PRECISA DE PROVA (agregador; alvos: vaiquecol + streambetter)

"Seriesflix" — site-catálogo customizado (PHP próprio, LiteSpeed, sem WordPress/DooPlay detectável), PT-BR, filmes + séries, dublado/legendado, sem cadastro. O domínio `.ink` é só um espelho: **301** → `https://www.seriesflixclub.com/inicio` → **301** → `https://www.seriesflixclub.com/` → **200, 115.871 bytes**. Todo o resto foi analisado no `seriesflixclub.com`.

Catálogo provado: `/buscar?q=Cidade+de+Deus` → **200, 27.493 bytes** (filme + série spin-off); `/buscar?q=Breaking Bad` → **200, 27.474 bytes**. Ficha do CdD → **200, 45.798 bytes**, abas Dublado/Legendado, 2 players: `plenoflu.com/movie/tt0317248` e `vaiquecol.com/embed2/tt0317248`. Ficha do BB → **200, 76.553 bytes**, temporadas 1–5; S01E01 → **200, 41.036 bytes**, 2 players: `plenoflu.com/tvshow/1396/1/1` e `superflixapi.lat/serie/1396/1/1/`.

Cadeia até o vídeo — provada até o penúltimo passo; **a URL final NÃO foi provada da VM**: o `plenoflu.com` **não é fonte** — é um meta-agregador (`POST /api`, `action=getPlayer` → devolve a URL do próximo embed em base64). Destinos decodificados da VM (todos 200 na API): `vaiquecol` → `vaiquecol.com/embed2/tt0317248`; `superflix` → `superflixapi.boats/filme/tt0317248#noEpList`; `streambetter` → `streambetter.me/filme/598`; `vidsrc` → `vidsrc.sh/embed/movie/tt0317248?ds_lang=pt`.

Trava da VM nos 4 destinos finais: `vaiquecol.com/embed2/tt0317248` → **403, 25 bytes** ("Your request was blocked.", mesmo com Referer + headers de navegador); `superflixapi.boats` → **403, 25 bytes**, idêntico; `streambetter.me/filme/598` → **200, 3.498 bytes**, página Cloudflare **Turnstile** ("Verificando..."); `superflixapi.lat/serie/1396/1/1/` → **200, 3.498 bytes**, **Turnstile** também; `vidsrc.sh` → **200, 81.241 bytes**, player abre sem `.m3u8`/`.mp4` no HTML — e é VidSrc (família EN, já no NÃO PODE), nem vale aprofundar. O `superflixapi` (.boats/.lat) já consta como encerrado — só valeria re-checar se a prova do celular mostrar outra coisa.

**Veredito: PRECISA DE PROVA.** O site em si não é portável diretamente (não tem fonte própria, só agrega embeds), mas a cadeia aponta para fontes que valem a prova. **Prova exata:** abrir `https://vaiquecol.com/embed2/tt0317248` (CdD) e `https://streambetter.me/filme/598` no **Termux do celular ou probe no BeamUp** (só com aprovação do Davi) e extrair o `.m3u8`/`.mp4` final. Contexto: o `vaiquecol.com` já apareceu na cadeia do HypeFlixVIP provada no celular — é o alvo mais promissor; se ele entregar stream, o portável seria o **vaiquecol**, não o Seriesflix. O `streambetter.me` é fonte nova (não consta na memória) e seria o segundo alvo.

## 9. embedplayapi.top — DUPLICATA da leva 1 (não re-analisado)

O `embedplayapi.top` já está sendo analisado na leva 1 (ver `LEVA-LIETBR-1-ANALISE.md` §3 — EmbedPlayAPI, Cloudflare managed challenge 403 em tudo, prova: Termux ou probe no BeamUp). Não foi re-analisado aqui; o veredito da leva 1 vale para os dois domínios se o `.site` se confirmar como o mesmo serviço (ver §6).

## 10. betterflix.click — NÃO PORTÁVEL (StreamBetter, serviço comercial pago)

`betterflix.click` é só um domínio que faz **301** → `https://betterflix.me/`. Site em **Astro v5.18.0** (não WP/DooPlay/videobox/Melody): frontend de catálogo TMDB (busca, trending e fichas via endpoints próprios `/api/trending`, `/api/quick-search`, etc.). Filmes, séries, animes, doramas, futebol e canais ao vivo; PT-BR, Dublado/Legendado/Original. **A única fonte de vídeo VOD é o StreamBetter** (`streambetter.me`) — serviço comercial de terceiros (API REST + player em iframe + acesso Xtream pago). O BetterFlix não hospeda vídeo nem tem scrapers próprios: a ficha só monta um iframe para o embed do StreamBetter. Canais ao vivo/esportes apontam para embeds **RedeCanais / Rei dos Canais** (família já NÃO PODE). Há login, planos VIP (incl. "Diamond") e "Download Direto" pago — mas o player gratuito em si não exige login.

Controles: **Cidade de Deus (TMDB 598): PRESENTE** — `/filme/598-cidade-de-deus` → **200, 195.784 bytes**; busca `/api/quick-search?q=Cidade de Deus` devolve o título em 684 bytes. **Breaking Bad 1x1 (TMDB 1396): PRESENTE** — `/serie/1396-breaking-bad` → **200, 205.813 bytes**, embed `https://streambetter.me/serie/1396/1/1?key=...`.

Cadeia (da VM): ficha → `div#slug-data-layer` com `data-embed-url="https://streambetter.me/filme/598?key=sb_pk_…"` (chave pública — valor omitido) → `GET streambetter.me/filme/598?key=...` → **200, 3.498 bytes — e aqui a cadeia MORRE: a página inteira é um gate de Cloudflare Turnstile** (`<title>Verificando...</title>`, `data-sitekey="0x4AAAAAAEjS65cFP05h6kps"`; fluxo pós-desafio `POST /api/turnstile-verify` → `proof` → `?tsv={proof}`). **Nenhum `.m3u8`/`.mp4` aparece — sem resolver o Turnstile não há player nem URL final.** O embed de BB dá exatamente o mesmo gate (200, 3.498 bytes, mesmo sitekey). Rota alternativa documentada — **API REST do StreamBetter** (`GET /api/v1/stream?tmdb_id=598&type=movie`): sem auth → **401, 91 bytes** (pede `Authorization: Bearer sb_sk_...`); com a chave pública como Bearer → **403, 65 bytes** (`missing_origin`). A documentação (`/docs`, 119.601 bytes) diz: a API exige a **chave secreta (`sb_sk_...`) gerada no perfil, chamada do servidor, nunca do navegador**; a resposta traz `sources[]` com URL `.mp4` assinada + `expires_at` por áudio; ao vivo traz `restream_url` (`.m3u8` em `/r/{token}.m3u8`); Xtream usa `/live/{usuario}/{senha}/{id}.m3u8`. Download direto (`/api/download-link`) → **403, 114 bytes** (benefício do plano Creator).

**Veredito: NÃO PORTÁVEL.** Não há fonte aberta para portar: o embed gratuito é (a) travado por domínio ao `betterflix.me` (`domain_not_allowed` fora dele — o `Referer`/`Origin` do addon não seria aceito) e (b) precedido de Turnstile; a API que devolve o `.mp4` direto exige chave secreta paga e uso server-side; o Xtream exige login pago (a partir de US$ 70). O plugin também não poderia guardar a `sb_sk_` nem apresentar o Turnstile. Não é duplicata de provider do King Cine — é um serviço novo, mas fechado por modelo de negócio. A única forma de usar essa fonte seria o Davi contratar um plano StreamBetter e guardar a `sb_sk_` no servidor dele (fora do repo público) — decisão comercial dele, não porte. Não foi testado se o Turnstile aparece também para IP residencial/móvel — **não muda o veredito**, porque a trava de domínio e a chave secreta paga bloqueiam o addon independentemente disso.

## O que precisa de prova (e qual prova)

1. **embedplayapi.site** — Termux no celular ou probe no BeamUp (só com aprovação do Davi): fetch da homepage/docs da API passado do Cloudflare, comparando endpoints/parâmetros com o `.top` (leva 1). Se confirmar o mesmo serviço, herda o veredito da leva 1.
2. **seriesflixplay.ink (alvos vaiquecol + streambetter)** — Termux no celular ou probe no BeamUp (só com aprovação do Davi): abrir `https://vaiquecol.com/embed2/tt0317248` (CdD) e `https://streambetter.me/filme/598` e extrair o `.m3u8`/`.mp4` final. O vaiquecol já foi provado no celular na cadeia do HypeFlixVIP; o streambetter é fonte nova.
3. **megaflix.lat** — prova de reversão (só se alguém quiser reabrir): `curl -I https://megaflix.lat/` no Termux devolvendo homepage real.
4. **BxStream/BingeBang e o resto: nada.** BingeAPI e BxStream não têm prova que mude o veredito (Turnstile por desenho; credencial por regra). Idem betterflix.click, embed.bugoumods.com, donflix, onlinefilmes1.lat, cnvsweb.stream — nenhum teste no celular ou probe reverte esses vereditos.
