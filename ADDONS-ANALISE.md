# Análise dos addons mandados pelo Davi — quais fontes usam

Data: 2026-12-06 · Testes feitos da VM (curl + leitura de manifest/JS). Títulos de
controle: Cidade de Deus `tt0317248` e Breaking Bad 1x1 `tt0903747:1:1`.
Piloto de referência: MovieBox + VenoPlay + PrimeFlix (já no ar na Baby BeamUp).

**Nada foi portado, deployado ou publicado — só análise.**

Regras aplicadas: nunca copiar o addon de um autor nem embutir credencial de
ninguém (sem Xtream, sem tokens pessoais, sem URLs assinadas). O Davi já teve
problema com donos que não gostavam de ter seus addons no repo dele (8 providers
removidos) — por isso cada bloco marca o que é "fonte pública de terceiro"
(aproveitável) vs "código/serviço do autor" (NÃO copiar).

**Resumo em 1 parágrafo:** dos 13, só 2 fontes novas concretas apareceram —
`embedplayer2.xyz` (embed HLS usado por FrostStream e Veyra) e o `watchplay.shop`
(por trás do KingVod) — e as duas precisam de investigação antes de qualquer
port. Todo o resto é Xtream com credencial embutida, proxy fechado do autor,
serviço com login/token, torrent/debrid ou addon morto/vazio. Nenhum dos 13
usa MovieBox, VenoPlay ou PrimeFlix.

---

## 1. FrostStream — ❌ Xtream com credencial embutida — NÃO aproveitável

**Veredito:** agregador sobre painéis Xtream de terceiros + 1 embed; tudo que
toca depende de usuário/senha Xtream — barrado pela regra dura.

- **Site:** https://froststream.cc/ · **Manifest:**
  https://froststream.cc/usr_6d05202d4310145b8cf8/manifest.json — HTTP 200 em
  4,1 s só com User-Agent de navegador (sem UA: 403 `{"error":"Acesso negado."}`).
  `id: com.froststream`, v2.4.0, `types: [movie, series, tv]`,
  `idPrefixes: [tt, cs:, tmdb:, rdc:]`, resources catalog/meta/stream, 1 catálogo
  (Canais de TV).
- **Streams testados:** Cidade de Deus: 4 streams "FrostStream 720p", títulos
  Argon/Astra/Prism/Azure + "Português" (`bingeGroup: "cloutstream-cs:movie:..."`,
  backend "CloutStream"/CloutTeam). BB 1x1: 3 streams 720p — Astra (Português),
  MyEmbed (Português), Astra (Legendado).
- **Upstream real (redirect 302 de cada URL `froststream.cc/movie/v1.<token>`):**
  os 4 "servidores" são painéis Xtream com credencial embutida no path
  (`/movie/<usuário>/<senha>/<id>.mp4`): Argon → `minhamelhordns.vip`,
  Astra → `brplayer.xyz`, Prism → `rxz.lat`, Azure → `xflex.top`. As senhas
  foram observadas e são omitidas aqui de propósito. MyEmbed →
  `embedplayer2.xyz/cdn/hls/6886b171c52cf3718ffd531ef71fb066/master.txt`
  (embed HLS, sem Xtream).
- **PT-BR?** Sim — "Português" em quase todas; 720p típico (nada acima).
- **Aproveitável?** Não. Xtream com credencial de terceiro = caso meuvod. Única
  pista pública: o `embedplayer2.xyz` (também usado pelo Veyra — ver achado
  geral no fim).
- **Risco de dono:** alto — o addon é produto do autor (CloutTeam); copiar o
  agregador ou reutilizar os painéis dele exigiria permissão e ainda violaria
  a regra de credencial.
- **Estado:** no ar, rápido (manifest 4,1 s; streams 1,7–5,9 s).

## 2. BestCine — ⚠️ manifest vazio sem login Google — fontes NÃO verificáveis

**Veredito:** exige conta Google no site antes de liberar qualquer coisa; sem
login não há como saber as fontes.

- **Site:** https://bestcine.dpdns.org · **Manifest:**
  https://bestcine.dpdns.org/manifest.json — HTTP 200 em 2,1 s (com UA; sem UA
  o site devolve Cloudflare 403). `id: com.bestcine.multisource`, **v15.0.0**,
  mas `resources: []`, `types: []`, `catalogs: []`,
  `behaviorHints: {configurable: true, configurationRequired: true}`.
  Descrição do próprio manifest: *"Para utilizar o BestCine, conecte sua conta
  Google em: https://bestcine.dpdns.org"*.
- **Streams testados:** `/stream/movie/tt0317248.json` sem configuração → HTTP
  403 (página Cloudflare). **Não verificado — motivo: login com conta Google
  obrigatório; não há credencial do Davi para usar e não se deve criar conta
  para isso sem ele pedir.**
- **Fontes por baixo:** não apurado. Diretórios dizem "agregador… busca múltiplos
  servidores dedicados em tempo real"; desenvolvedor "jeffz". Host alternativo
  antigo `bestcine.alwaysdata.net/manifest.json` está morto (HTTP 000). O Davi
  já conhece o addon: em 2026-12-03 testou "BestCine · Servidor Selene ·
  Dublado" com HTTP 403 no AOTV.
- **PT-BR?** Declarado PT-BR (HD/4K) nos diretórios; não confirmado por teste.
- **Aproveitável?** Não apurado — e as fontes são "servidores dedicados" do
  próprio autor, ou seja, serviço dele, não fonte pública.
- **Risco de dono:** alto — serviço fechado do autor, com login; qualquer reuso
  precisaria de permissão dele.
- **Estado:** manifest no ar, mas inutilizável sem login; diretório
  addons-stremio.com marca o manifest como offline (uptime 85% em 30 dias).

## 3. FenixFlix — ⚠️ catálogo no ar, backend de streams fora do ar (504) — fontes NÃO verificáveis

**Veredito:** manifest e catálogo respondem, mas os 2 endpoints de stream
deram 504 — as fontes não puderam ser apuradas nesta janela.

- **Site:** https://fenixflix.fenixhub.online · **Configure:**
  https://fenixflix.fenixhub.online/configure · **Manifest:**
  https://fenixflix.fenixhub.online/qualities=4k,1080p,720p,sd,cam%7Caudio=dublado,legendado%7Ccatalogs=populares_movie,populares_series,recentes_movie,sazonal_movie,recentes_series,episodios_novos%7Cshow_size=1%7Cfallback=1/manifest.json
  — HTTP 200 em 3,0 s. `id: com.fenixflix`, v1.3.2,
  `types: [movie, series, anime]`,
  `idPrefixes: [tt, tmdb, dramabox, kitsu, mal, anilist, anidb, zeusanime…]`,
  6 catálogos (populares/recentes/sazonal/novos episódios). Descrição: "filmes,
  séries, novelas, doramas e animes dublados e legendados em PT-BR, HD e 4K".
- **Streams testados:** `/stream/movie/tt0317248.json` → **HTTP 504 Gateway
  Time-out (nginx) após 31,7 s**; `/stream/series/tt0903747:1:1.json` → **HTTP
  504 após 32,0 s**; retry do filme → **504 novamente após 31,4 s**.
  **Não verificado — motivo: backend de streams indisponível/lento no momento
  do teste.**
- **Catálogo (para confirmar que o servidor não está todo fora):**
  `/catalog/movie/populares_fenix.json` → HTTP 200 em 1,5 s, metas com pôster
  `image.tmdb.org` (catálogo baseado em TMDB).
- **PT-BR?** Declarado dublado/legendado PT-BR, 4K/HD; não confirmado por
  stream (nenhum stream retornou).
- **Aproveitável?** Não apurado — sem um stream não dá para ver o upstream.
- **Risco de dono:** médio — addon do autor (FenixHub); reuso dependeria do
  que as fontes forem.
- **Estado:** parcialmente fora do ar — catálogo OK, streams 504 (3 tentativas,
  ~32 s cada). Vale retestar outro dia: pode ser instabilidade transitória.

## 4. FastCine — ⚠️ funciona, mas a origem é oculta atrás de proxy próprio — fontes NÃO identificáveis de fora

**Veredito:** streams tocam, tudo dublado Full HD, mas as URLs são um proxy do
próprio autor que não revela o upstream — não dá para dizer qual fonte
aproveitar.

- **Site:** https://addon.fastcine.cc · **Manifest:**
  https://addon.fastcine.cc/c/w2bz6pky/manifest.json — HTTP 200 em 3,3 s.
  `id: tv.fastcine.addon`, v0.3.0, `types: [movie, series]`, catálogos próprios
  `fc_lancamentos`, `fc_filmes`, `fc_series`, `fc_busca`. Descrição: "Filmes e
  séries grátis do FastCine, dublados e legendados. Link pessoal: assiste um
  conteúdo por vez."
- **Streams testados:** BB 1x1: **3 streams**, todos "FastCine — Full HD |
  Dublado · Full HD", Fonte 1/2/3, URL `https://addon.fastcine.cc/p/<token>.mp4`.
  Cidade de Deus: **0 streams** (HTTP 200, lista vazia). Controle (Um Sonho de
  Liberdade, `tt0111161`): **3 streams** Full HD Dublado — ou seja, o path de
  filme funciona; Cidade de Deus é lacuna de catálogo desse título, não falha
  geral. Seguir 1 URL `/p/`: **HTTP 200 direto, `video/mp4`, sem redirect**
  (24,3 s — baixou o conteúdo). As 3 fontes usam o mesmo host/proxy; **nenhum
  upstream visível**.
- **PT-BR?** Sim — Dublado, Full HD típico (nada de 4K nos testes).
- **Aproveitável?** Não apurado — a origem está escondida atrás do proxy do
  autor; o que se vê é o serviço do app FastCine, não uma fonte pública.
- **Risco de dono:** alto — é o backend do app FastCine do autor; o site vende
  VIP para canais ao vivo e "Fast Music", ou seja, produto comercial dele.
  Copiar o proxy ou as fontes exigiria permissão.
- **Estado:** no ar e rápido no manifest/stream (1,7–4,8 s); o mp4 em si é
  lento para baixar (24 s na VM).

## 5. Veyra — ❌ filmes via painéis Xtream rotativos (credencial embutida) + 1 embed compartilhado — NÃO aproveitável

**Veredito:** mesmo padrão do FrostStream — Xtream com credencial por baixo; a
única coisa pública é o embed `embedplayer2.xyz`, já visto no FrostStream.

- **Site:** https://veyra.shardweb.app/ · **Manifest:**
  https://veyra.shardweb.app/auto-canais~uKI0fNSLKsQ0bPaV5w0x1Mfl36GcxuUdS0JLrUPg/manifest.json
  — HTTP 200 em 2,1 s. `id: community.veyra.addon`, v2.1.6,
  `types: [movie, series, tv]`, resources catalog/meta/stream/subtitles,
  5 catálogos (filmes/séries populares e recentes + canais). Descrição:
  "Múltiplas fontes… sem depender de torrents." Comunidade no Discord
  `discord.gg/vKGrwUNQ5n`.
- **Streams testados:** Cidade de Deus: **8 streams**, todos "Veyra 720p" com
  `title` vazio (sem rótulo de idioma/qualidade além de 720p), URL
  `https://veyra.shardweb.app/movie/<n>.<x>.0.mp4.<ts>.<token>`. Seguir 2
  delas: 302 para painéis Xtream diferentes — `obix.blog` e `zumix.site`
  (painel varia por arquivo; senhas omitidas aqui). BB 1x1: **2 streams** —
  1 mp4 direto (mesmo padrão Xtream) + 1 `Veyra Embed Movies 720p` →
  `https://embedplayer2.xyz/cdn/hls/6886b171c52cf3718ffd531ef71fb066/master.m3u8?...`
  — **o mesmo host e o mesmo hash de vídeo do MyEmbed do FrostStream**.
- **PT-BR?** Não verificado por rótulo — os streams não trazem marca de idioma
  (title vazio); o addon se declara PT-BR, mas nenhum teste confirmou áudio
  dublado.
- **Aproveitável?** Não — Xtream com credencial = barrado. Pista pública:
  `embedplayer2.xyz` (ver achado geral no fim).
- **Risco de dono:** alto — addon fechado do autor (sem código-fonte público
  encontrado; os "Veyra" no GitHub são outros projetos sem relação).
- **Estado:** no ar, **lento** — stream de filme 17,6 s, de série 11,4 s.

## 6. Cine Livre — ❌ torrents + debrid (conta TorBox do usuário), sem fonte HTTP própria — NÃO aproveitável

**Veredito:** addon de torrents + debrid; as fontes são buscadas no servidor e
não são visíveis sem conta.

- **Site:** https://cinelivre.space/entrar · **Manifest:**
  `GET https://cinelivre.space/manifest.json` → HTTP 200 em 2,2 s, mas vazio:
  `{"id":"space.cinelivre.info","version":"1.0.0","name":"Cinelivre",
  "description":"Para usar, acesse https://cinelivre.space/entrar/ , crie seu
  acesso e instale o addon pelo seu link pessoal.",
  "resources":[],"types":[],"catalogs":[],
  "behaviorHints":{"configurable":true,"configurationRequired":true}}`.
  O manifest real é **por usuário**: login com Google em `/entrar` gera link
  pessoal de instalação. Sem conta não há como testar stream.
- **Fontes por baixo (evidência do bundle JS `/entrar/assets/index-BAqdbHzz.js`,
  285 KB):** texto literal do painel: *"Use sua própria conta de debrid para
  assistir aos torrents encontrados pelo Cinelivre. A reprodução requer que o
  torrent já esteja no cache do serviço. O vídeo vai direto do serviço ao
  player."* Endpoints: `/auth/debrid`, `/auth/debrid/{serviço}` (PUT com
  apiKey), link de afiliado TorBox. *"Quais fontes você acessa é definido pelo
  seu perfil"* + botão *"Sugerir novas fontes"* — a busca de torrents é
  server-side, por perfil, e **não aparece no JS**: nenhum indexer/tracker/
  magnet no código do cliente. Prefs: "Dublado primeiro" / "Legendado primeiro",
  qualidade mínima (mede a qualidade real de cada opção antes de listar).
- **PT-BR?** Sim, por desenho (site e prefs em PT-BR; dublado/legendado).
  Qualidade: não verificada — sem conta, sem stream.
- **Aproveitável?** Não, diretamente. Não há scraper nem API pública de fonte
  para portar — o modelo é torrent + debrid do usuário, o oposto do piloto
  (HTTP direto, sem conta). O que existe de genérico (ideia de medir qualidade
  real antes de listar) é conceito, não fonte.
- **Risco de dono:** alto para qualquer cópia — código fechado, sem repo
  público encontrado. Autor aparente: Eli Rômulo (portfólio lista
  "DoramaLivre (CineLivre)"). Copiar o addon ou usar o serviço dele exigiria
  permissão.
- **Estado:** no ar. Site `/entrar` HTTP 200 em 3,4 s; manifest raiz 2,2 s.

## 7. Realcine — ❌ configurador fechado com manifest por usuário; fontes 100% server-side — NADA apurado

**Veredito:** fontes não identificáveis sem passar pelo Turnstile — nada
aproveitável apurado.

- **Site:** https://rcsub.vercel.app/ · **Manifest:** **não existe manifest
  público**. `GET https://rcsub.vercel.app/manifest.json` → 404. O site é só
  um configurador ("Configure seu RealCine e gere seu manifesto para Nuvio ou
  Stremio"). A API é `https://realcine-api.onrender.com` (`config.js` público:
  `API_BASE_URL`, Turnstile site key). `GET /` na API → 200:
  `{"name":"RealCine","version":"1.0.0","status":"online","install":"Use uma
  URL de instalação individual gerada pelo painel."}`.
- **Fontes por baixo:** não verificadas — motivo exato: o manifest individual
  só é criado via `POST /api/addons` com token Turnstile + prefs, e a API
  rejeita chamada fora do site. Probe feito: `POST /api/addons` com prefs
  válidas → **HTTP 403 `{"error":"Origin not allowed"}`** (9,8 s). Não há repo
  público e o `app.js` do configurador (12 KB) só valida/copia a URL gerada —
  não contém nenhuma fonte, host ou scraper.
- **O que o configurador revela (HTML, sem precisar de conta):** catálogos
  `realcine-movies`, `realcine-series`, `realcine-novelas`, `realcine-live-tv`,
  `realcine-dorama`, `realcine-cartoons`, `realcine-anime`; áudios dublado /
  legendado / multi-áudio; qualidades 4K / 1080p / 720p / SD. Descrição no
  stremio-addons.net: *"Addon de filmes, séries, animes, doramas, desenhos,
  novelas e TV ao vivo. Catálogos e fontes de reprodução em português."*
- **PT-BR?** Sim (catálogos e fontes em português, opção "Dublado"). Resolução
  típica: não verificada — sem stream testável.
- **Aproveitável?** Não — nenhuma fonte identificada; tudo que se sabe é a
  lista de catálogos.
- **Risco de dono:** alto — autor desconhecido, código fechado, manifest com
  chave individual. Qualquer tentativa de replicar o serviço exigiria
  permissão; nem o autor foi identificado.
- **Estado:** no ar. Configurador HTTP 200 em 3,3 s; API `/health` 200 em
  ~1,3 s.

## 8. KingVod — ⚠️ proxy fino do site watchplay.shop (player "MyPlayer") — PARCIALMENTE aproveitável

**Veredito:** 1 stream dublado por título, HLS 720p com URL assinada; a fonte
terceira (watchplay) é nova para o piloto, mas depende de sessão/assinatura do
site.

- **Site:** https://da5f663b4690-kingvod.baby-beamup.club/ · **Manifest:**
  https://da5f663b4690-kingvod.baby-beamup.club/manifest.json — HTTP 200 em
  1,9 s: `{"id":"org.kingvod.node","version":"1.0.1","name":"King VOD",
  "description":"Filmes e Séries Dublados com King VOD",
  "logo":"https://i.imgur.com/FFDAyWD.png",
  "resources":["stream"],"types":["movie","series"],"idPrefixes":["tt"],
  "catalogs":[]}`.
- **Fontes por baixo (testes de stream com User-Agent de navegador — curl puro
  leva 403 `{"error":"Forbidden - User Agent bloqueado"}`):**
  - CdD `GET /stream/movie/tt0317248.json` → 200 em 2,6 s, **1 stream**:
    `{"name":"👑 King VOD","title":"Dublado","url":"https://vid7102402.hclod.qzz.io/st/_s3_/v01/598/playlist.m3u8?md5=…&expires=1796564739","behaviorHints":{"proxyHeaders":{"request":{"User-Agent":"…Chrome/148…","Origin":"https://v2.watchplay.shop","Referer":"https://v2.watchplay.shop/movie/tt0317248","Cookie":"myplayer_session=…"}}}}`
  - BB 1x1 `GET /stream/series/tt0903747:1:1.json` → 200 em 3,5 s, **1 stream**,
    mesmo padrão (`…/t10/1396/s1e1/playlist.m3u8`, Referer
    `https://v2.watchplay.shop/tvshow/1396/1/1/`).
  - **Confirmação da origem:** a página
    `https://v2.watchplay.shop/movie/tt0317248` (título *"Cidade de Deus (2002)
    - MyPlayer"*) embute o mesmo vídeo: `window.MyPlayerAudio="Dublado"`,
    `MyPlayerPlayers=["Dublado"]`, e URL
    `https://vid7102402.hclod.qzz.io/st/_s3_/v01/598/playlist.m3u8` — mesmo host
    e caminho, só muda a assinatura (md5/expires). O m3u8 devolvido é HLS VOD
    válido (testado: `#EXTM3U`, segmentos `0000.js`…).
  - Sem Torrentio/debrid/Xtream/IPTV — é HTTP direto via site terceiro.
- **PT-BR e qualidade:** dublado apenas nos dois testes (só existe a faixa
  "Dublado"). Resolução medida: **720p H.264** — `ffprobe` no `init.mp4` do
  stream de CdD: `h264,1340,720`. Nenhuma etiqueta de qualidade no título do
  stream (só "Dublado").
- **Aproveitável?** Parcialmente — **fonte nova** (watchplay.shop não é
  MovieBox, VenoPlay nem PrimeFlix). Mas com ressalvas: (a) as URLs são
  **assinadas com expiração** (`md5` + `expires`) e o addon envia um
  **cookie de sessão** (`myplayer_session=…`) — portar exigiria descobrir como
  o watchplay gera a assinatura/sessão, o que não foi apurado (o addon faz isso
  no servidor dele); (b) só 1 stream por título, só dublado, só 720p —
  cobertura bem menor que o MovieBox.
- **Risco de dono:** o addon em si (id `org.kingvod.node`) não tem repo público
  e o autor não foi identificado — **não copiar o addon**. Já o **site
  watchplay.shop é fonte pública de terceiro** (site de streaming aberto, sem
  login aparente): raspar o site diretamente é outra coisa que copiar o addon,
  mas continua sendo fonte de terceiro sem permissão conhecida — marcar como
  "a avaliar" antes de qualquer port.
- **Estado:** no ar e rápido. Manifest 1,9 s; streams 2,6–3,5 s; m3u8
  acessível.

## 9. Mico Leão — ❌ banco estático de magnets torrent (parado desde 2021) — NÃO aproveitável

**Veredito:** fonte nova em tipo, mas incompatível com o piloto HTTP-only e
com catálogo congelado.

- **Site:** https://27a5b2bfe3c0-stremio-brazilian-addon.baby-beamup.club/ ·
  **Manifest:** HTTP 200 em 1,6 s:
  `{"id":"brazilian-addon","name":"Mico-Leão Dublado 🇧🇷","version":"1.0.0",
  "description":"Assista a FILMES dublados em português de GRAÇA! HD e
  FULLHD!","resources":["catalog","stream"],"types":["movie"],
  "idPrefixes":["tt"],"catalogs":[{"type":"movie","id":"BrazilianCatalog",
  "name":"Filmes Dublados","genres":["Ação","Animação","Aventura","Clássico",
  "Comédia","Documentário","Drama","Fantasia","Ficção","Faroeste","Guerra",
  "Músicas","Nacional","Policial","Romance","Suspense","Terror"],
  "extraSupported":["search","genre","skip"]}]}`. Só filmes — sem séries.
- **Fontes por baixo (testes de stream):**
  - CdD `GET /stream/movie/tt0317248.json` → 200 em 3,7 s, **4 streams, todos
    torrent**: `infoHash` + trackers (`tracker.trackerfix.com`,
    `udp://9.rarbg.me`, `udp://9.rarbg.to`, …). Títulos: `"NACIONAL 5.1 MKV
    BLURAY 1080P"`, `"…1080P SEM COMPACTAÇÃO"`, `"…720P"`.
  - BB 1x1 `GET /stream/series/tt0903747:1:1.json` → 200 em 2,0 s,
    `{"streams":[]}` (esperado: movie-only).
  - Catálogo funciona (`/catalog/movie/BrazilianCatalog.json` → 200, metas com
    pôster IMDb, descrição PT-BR).
  - **Origem do dado:** o addon é um **banco de magnets em MongoDB**, populado
    manualmente. Código aberto e confirmado:
    `victorgveloso/MicoLeaoDubladoAPI` (Apache-2.0, 14 stars, último push
    **2021-05-29** — parado há 5 anos). Os `_id`s do catálogo/stream são de
    2020–2021. Comentários na issue #50 do stremio-addons-list dizem que parou
    de atualizar — o endpoint responde, mas o **conteúdo é um dump congelado**
    (só títulos até ~2021).
- **PT-BR e qualidade:** sim — tudo dublado/nacional, 720p e 1080p BluRay,
  áudio 5.1. Sem legenda/dublado alternativo: é o áudio nacional do release.
- **Aproveitável?** **Não, como fonte.** Motivos: (1) o piloto é stream HTTP
  direto — torrents exigem motor torrent/debrid, que o piloto não tem; (2) o
  banco está congelado desde 2021, sem títulos novos; (3) o valor do addon é
  o banco de dados dele, não um scraper reutilizável. O código é Apache-2.0
  (fork permitido com licença), mas forkar o código sem o banco não entrega
  nada — e reutilizar o banco hospedado é usar o serviço do autor.
- **Risco de dono:** baixo em licença (Apache-2.0), mas o **banco de magnets é
  dado do autor** — não copiar o dump nem apontar o piloto para a API dele sem
  permissão. Autor: victorgveloso.
- **Estado:** no ar (Baby BeamUp, como o piloto). Manifest 1,6 s; stream CdD
  3,7 s; série vazia 2,0 s. Conteúdo parado desde 2021.

## 10. Superstream — ⚠️ no ar, mas quebrado/vazio — 0 streams — NADA identificado

**Veredito:** devolve 0 streams em todos os títulos testados; fonte por baixo
não identificável.

- **Site:** https://da5f663b4690-superstream.baby-beamup.club/ · **Manifest:**
  HTTP 200 em 3,9 s:
  `{"id":"com.superstream.addon","version":"1.0.2","name":"SuperStream",
  "description":"🎬 Busca por Título + Ano - Com Detecção de Legendado",
  "resources":["stream"],"types":["movie","series"],"catalogs":[],
  "idPrefixes":["tt","tmdb"],"behaviorHints":{"configurable":false,
  "configurationRequired":false}}`.
- **Fontes identificadas:** nenhuma. Evidência:
  - `/stream/movie/tt0317248.json` → `{"streams":[],"cacheMaxAge":1800}`
    (HTTP 200, 4,1 s)
  - `/stream/series/tt0903747:1:1.json` → `{"streams":[]}` (2,6 s)
  - Mesmo vazio com IDs TMDB (`tmdb:598`, `tmdb:1396:1:1`) e com outros títulos
    populares (Shawshank `tt0111161`, Matrix `tt0133093`, GoT `tt0944947:1:1`)
    — 5/5 vazios.
  - A landing page é um scaffold do `stremio-addon-sdk` (restos de
    `http://localhost:7000` no HTML e no `script.js`; logo é a do LinkedIn
    `superstreamai`). Não há nome de fonte nenhuma no HTML/JS do site.
  - Busca web por `"com.superstream.addon"` não achou repo nem documentação
    do autor.
- **PT-BR?** Não verificado — 0 streams devolvidos; a descrição promete
  "Detecção de Legendado", mas não há como confirmar.
- **Aproveitável?** Não — nenhuma fonte identificada; nada a aproveitar.
- **Risco de dono:** baixo para análise (não há código público para copiar);
  mas o addon é de terceiros, hospedado na Baby BeamUp como o piloto — se um
  dia voltar a funcionar, as fontes dele precisariam de permissão do autor.
- **Estado:** no ar (manifest 200), mas funcionalmente vazio. Ressalva: a
  falha pode ser bloqueio regional do IP da VM (o mesmo tipo de 403 que o
  MovieBox dá na VM) — mas 5/5 títulos, incluindo os mais populares, vazios
  aponta mais para upstream morto/quebrado do que para geobloqueio. Só um
  teste no celular provaria.

## 11. VêTela — ❌ addon fechado por conta + token pessoal — NÃO verificável

**Veredito:** sem login não há manifest nem streams; fontes por baixo não
verificáveis.

- **Site:** https://addon-login.vetela.cc/ · **Manifest:** não acessível.
  Erros medidos: `/manifest.json` → HTTP 404 (2,2 s); `/api/manifest.json` →
  404 (1,3 s); `/api/addon/manifest.json` → 404 (2,2 s); `/api/addon` → 404
  (1,8 s). O site é um app Next.js com `/login` e `/register`. Página de
  cadastro diz: *"Criar Conta Gratuita — Obtenha seu token pessoal para usar o
  Addon no Stremio e Nuvio"*. O manifest é quase certamente por usuário (com
  token no path), gerado só após login. Não se criou conta (fora do escopo: só
  análise, sem cadastro).
- **Fontes identificadas:** não verificado — motivo: acesso exige conta/token
  do autor; nenhum nome de fonte aparece no HTML nem nos chunks JS públicos
  (só foi achado `/api/auth/logout` nos chunks). O que a landing promete, em
  texto: *"Links mp4/m3u8 estáveis priorizando sempre qualidade FHD e 4K, com
  dupla faixa de áudio e legendas; nada de torrent."* Cards exibidos:
  `#1 🇧🇷 [Dublado] 1080p Direct — Rota Primária • Latência Ultrabaixa 99.9%
  uptime`; `#2 🇧🇷 [Dublado] 1080p HLS — Rota de Contingência`;
  `#3 🇺🇸 [Legendado] Original Audio`.
- **PT-BR?** Prometido (dublado 1080p como rota primária), mas **não
  verificado** — nenhum stream testado.
- **Aproveitável?** Não avaliável. Se as fontes forem mp4/m3u8 diretos próprios
  do serviço, seriam interessantes — mas são de um serviço fechado por token;
  usar qualquer coisa dele exigiria conta e permissão do autor. Não dá para
  saber nem se as fontes são scrapers públicos ou CDN própria.
- **Risco de dono:** alto — serviço com login, token pessoal e promessa de
  "rotas" próprias. Qualquer tentativa de replicar passa por pedir ao autor.
  **Não tentar burlar o login.**
- **Estado:** site no ar e rápido (~1,3–2,2 s por rota); o addon em si é
  inacessível sem conta.

## 12. PrismaStream — ❌ servidor morto — FORA DO AR

**Veredito:** o host do addon (Shard Cloud) foi apagado; só restou a página de
instalação no Codeberg; fontes por baixo não verificáveis.

- **Site:** https://prismastream.codeberg.page/install/ · **Manifest:** não
  acessível. Erros medidos: host real do addon, declarado na própria página
  (`window.PRISMA_INSTALL_BASE = 'https://prismastream.shardweb.app'`):
  `/manifest.json` e `/stream/movie/tt0317248.json` devolvem HTTP 200 com a
  página **"Shard Cloud - Site not found"** — o projeto foi apagado/
  desvinculado no Shard Cloud (~2 s por request). Manifest do plugin Nuvio,
  linkado na página
  (`https://codeberg.org/prismastream/install/raw/branch/install/manifest.json`):
  **HTTP 404** (2,3 s); branch `main` também 404. A API do Codeberg diz que o
  usuário `prismastream` "does not exist" (redirect) — repo fora do ar ou
  renomeado. A página de instalação em si está viva e diz versão **1.7.3**;
  `/install/health.json` responde `{"status":"ok","versao":"1.7.3"}` (1,7 s) —
  mas isso é um arquivo estático no Codeberg Pages, não o servidor do addon.
- **Fontes identificadas:** não verificado — motivo: servidor fora do ar e
  nenhum código-fonte público localizado (busca web só acha homônimos: Twitch
  overlays e um produto WebRTC). O que a página de configuração revela sobre o
  comportamento (do `script.js`, comentários do próprio autor): servidor em
  Python (`prisma_cfg.py`); config via path `/c/<cfg>/manifest.json`;
  resoluções 4K / FHD / HD / SD / CAM; áudio Dublado PT-BR + Legendado ORIG
  com fallback ("teto de 2 fontes por resolução"); 5 catálogos:
  `filmes-populares`, `series-populares`, `filmes-recentes`, `series-recentes`,
  `novos-episodios`. O link de instalação exibido é placeholder
  (`stremio://prisma.exemplo/manifest.json`) — a página é um template cuja base
  real (shardweb.app) morreu. Selo "Apoiador" no painel sugere tier de
  apoiador/pago, não confirmado.
- **PT-BR?** Prometido no painel (Dublado PT-BR priorizado), mas **não
  verificado** — nenhum stream testável.
- **Aproveitável?** Não — sem servidor e sem fonte identificada, nada a
  aproveitar. Se o autor republicar, vale reavaliar: o painel de qualidade/
  áudio por config é um bom modelo de UX, mas isso é interface, não fonte.
- **Risco de dono:** médio — addon de autor (comunidade/apoiadores), código
  fechado; se voltar, fontes só com permissão dele.
- **Estado:** **fora do ar** (servidor apagado); só a vitrine de instalação
  sobrevive no Codeberg Pages.

## 13. CineTvPlay — ⚠️ fontes concretas, mas só embeds (externalUrl) — PARCIALMENTE aproveitável

**Veredito:** único com fontes concretas — mas são 3 APIs públicas de embed
(página de player web, não stream direto); catálogo/meta são proxy do Cinemeta.

- **Site:** https://venerable-starlight-558f2e.netlify.app/ · **Manifest:**
  https://venerable-starlight-558f2e.netlify.app/manifest.json — HTTP 200 em
  4,6 s:
  `{"id":"net.cinetvplay.multisource","version":"1.4.0","name":"CineTvPlay
  MultiSource","description":"Catálogo, metadados e players do CineTvPlay para
  o Stremio.","resources":["catalog","meta","stream"],"types":["movie","series"],
  "catalogs":[{"type":"movie","id":"cinetvplay-movies","name":"CineTvPlay •
  Filmes"},{"type":"series","id":"cinetvplay-series","name":"CineTvPlay •
  Séries"}],"idPrefixes":["tt","tmdb:"]}`.
- **Fontes identificadas (com evidência — streams reais devolvidos):**
  - Filme Cidade de Deus `tt0317248` (2 respostas, 3,4 s):
    - `EmbedPlayAPI` → `externalUrl: https://embedplayapi.top/embed/598`
    - `StreamBetter` → `externalUrl: https://streambetter.bond/filme/598`
  - Série Breaking Bad 1x1 `tt0903747:1:1` (3 respostas, 2,0 s):
    - `SuperflixAPI` → `externalUrl: https://superflixapi.boats/serie/1396/1/1`
    - `EmbedPlayAPI` → `externalUrl: https://embedplayapi.top/embed/1396/1/1`
    - `StreamBetter` → `externalUrl: https://streambetter.bond/serie/1396/1/1`
  - Os IDs nas URLs são TMDB (598 = Cidade de Deus, 1396 = Breaking Bad),
    resolvidos via Cinemeta: o `/meta/movie/tt0317248.json` devolve o payload
    no formato exato do Cinemeta (links para `v3-cinemeta.strem.io`, pôsteres
    `images.metahub.space`) e o catálogo idem — ou seja, **catálogo + meta =
    proxy do Cinemeta**, não conteúdo próprio.
  - **Todas as streams são `externalUrl`** — o próprio site avisa: *"As fontes
    atuais são páginas de player, então o add-on entrega o link como
    externalUrl: o Stremio mostra 'Abrir player' e abre no navegador."*
    Nenhum `url` direto (mp4/m3u8).
  - Diagnóstico publicado no próprio site: `cinemeta` ok; `embedplayapi`
    **offline** ("API indisponível no teste"); `streambetter` ok;
    `superflixapi` ok; `embedyplayer`, `froststream_embedmovies`,
    `froststream_myembed` "não configurado"; `authorized` "não configurado".
  - Checagem da VM: `embedplayapi.top` e `superflixapi.boats` devolvem
    **resposta vazia (curl 52, ~1–2 s)** — inacessíveis daqui (Cloudflare/
    geobloqueio ou fora do ar); `streambetter.bond/filme/598` dá HTTP 200 mas
    serve **Cloudflare Turnstile** ("Confirmando que você é uma pessoa de
    verdade antes de carregar o vídeo...") — exige verificação humana no
    navegador.
- **PT-BR?** Não verificado dentro do player (não passei do Turnstile).
  Provável: os 3 embeds são serviços BR por nome/URL, e o addon é todo em
  PT-BR — mas qualidade/áudio real (dublado? resolução?) **não verificados**.
- **Aproveitável?** Parcialmente, com ressalvas grandes:
  - ✅ O **padrão** é público e trivial: montar URLs de embed por TMDB ID
    (`/embed/<tmdb>`, `/filme/<tmdb>`, `/serie/<tmdb>/<s>/<e>`) não é código
    do autor — é uso de APIs públicas de terceiros.
  - ❌ **Não serve ao piloto como fonte de stream direto**: são páginas web,
    não mp4/m3u8 — no Nuvio/Stremio abririam o navegador. O piloto precisa de
    stream que toque dentro do app.
  - ⚠️ **SuperflixAPI está na lista NÃO PODE do Davi** (SuperFlixAPI/TopFlix,
    removidos do repo) — usar essa fonte precisaria de reversão explícita dele.
    EmbedPlayAPI estava offline até pelo diagnóstico do próprio site.
  - O proxy de Cinemeta para catálogo/meta não agrega nada novo (o piloto já
    usa Cinemeta).
- **Risco de dono:** baixo para o padrão de URL (APIs públicas de terceiros);
  médio para o addon em si — o CineTvPlay é projeto de um autor (site Netlify,
  sem repo público localizado), então o **código do addon não deve ser
  copiado**, só o fato público de que esses 3 embeds existem.
- **Estado:** no ar e rápido (manifest 4,6 s; streams 2–3,4 s); mas 2 das 3
  fontes de embed não respondem da VM e a 3ª exige Turnstile.

---

## Tabela-resumo

| Addon | Manifest | Fonte por baixo | PT-BR dublado? | Nova p/ o piloto? | Estado |
|---|---|---|---|---|---|
| FrostStream | v2.4.0, ok | 4 painéis Xtream c/ credencial + embedplayer2.xyz | Sim, 720p | Só o embed | No ar |
| BestCine | v15.0.0, vazio (login) | Não apurado (Google login) | Declarado, não verificado | Não apurado | Manifest no ar, inutilizável sem login |
| FenixFlix | v1.3.2, ok | Não apurado (streams 504) | Declarado, não verificado | Não apurado | Catálogo ok, streams 504 |
| FastCine | v0.3.0, ok | Proxy próprio, upstream oculto | Sim, Full HD | Não apurado | No ar |
| Veyra | v2.1.6, ok | Painéis Xtream rotativos + embedplayer2.xyz | Não verificado (sem rótulo) | Só o embed | No ar, lento (11–18 s) |
| Cine Livre | v1.0.0, vazio (login) | Torrents server-side + TorBox do usuário | Sim (prefs) | Não | No ar |
| RealCine | Sem manifest público | Não apurado (Turnstile + Origin) | Sim (catálogos) | Não apurado | No ar, fechado |
| KingVod | v1.0.1, ok | watchplay.shop (MyPlayer), HLS assinado | Sim, só dublado, 720p | **Sim** | No ar, rápido |
| Mico Leão | v1.0.0, ok | Banco MongoDB de magnets (congelado 2021) | Sim, 720p/1080p | Em tipo, não em uso | No ar, conteúdo parado |
| Superstream | v1.0.2, ok | Nenhuma identificada; 0 streams | Não verificado | Não | No ar, vazio |
| VêTela | Inacessível (login) | Não verificado (token pessoal) | Prometido, não verificado | Não avaliável | Site no ar, addon fechado |
| PrismaStream | Inacessível (host apagado) | Não verificado (servidor morto) | Prometido, não verificado | Não | **Fora do ar** |
| CineTvPlay | v1.4.0, ok | EmbedPlayAPI, StreamBetter, SuperflixAPI (só externalUrl) + Cinemeta | Não verificado no player | Só o padrão de embed | No ar; embeds instáveis |

---

## Ranking — fontes mais promissoras para portar

### 1. `embedplayer2.xyz` — investigar primeiro
- **Por quê:** é a única fonte pública de terceiro confirmada por dois addons
  independentes (MyEmbed no FrostStream e Veyra Embed Movies no Veyra), com o
  **mesmo hash de vídeo** (`6886b171c52cf3718ffd531ef71fb066`) nos dois — ou
  seja, os dois bebem do mesmo embed HLS de terceiro. Não é código de nenhum
  dos dois autores.
- **O que falta saber antes de portar:** como resolver o embed até o m3u8
  final, cobertura PT-BR (dublado? quais resoluções?) e se o playback funciona
  dentro do Nuvio sem navegador. Próximo passo: abrir o m3u8 e testar 1 título.
- **Risco de dono:** baixo — serviço de embed de terceiro, não addon de autor.

### 2. `watchplay.shop` (MyPlayer) — investigar depois
- **Por quê:** fonte HTTP direta nova para o piloto, PT-BR dublado, HLS 720p
  confirmado nos dois títulos de controle (KingVod só repassa o que o site
  entrega).
- **O que falta saber antes de portar:** como o site gera a URL assinada
  (`md5` + `expires`) e o cookie `myplayer_session` — o KingVod faz isso no
  servidor dele, e isso não foi apurado. Se a assinatura não for reproduzível
  sem o servidor do KingVod, não há port.
- **Risco de dono:** médio — o site é público e aberto (sem login aparente),
  mas é fonte de terceiro sem permissão conhecida; o addon KingVod em si NÃO
  deve ser copiado.

### 3. Padrão de embed por TMDB ID (CineTvPlay) — só se aceitar player externo
- **Por quê:** montar `/embed/<tmdb>`, `/filme/<tmdb>`,
  `/serie/<tmdb>/<s>/<e>` (EmbedPlayAPI, StreamBetter) é trivial e público.
- **Por quê não é prioridade:** entrega só `externalUrl` — abre o navegador,
  não toca dentro do app. EmbedPlayAPI estava offline no próprio diagnóstico
  do site; StreamBetter exige Turnstile. E **SuperflixAPI está na lista NÃO
  PODE do Davi** — só com reversão explícita dele.
- **Risco de dono:** baixo para o padrão de URL; médio para o código do addon.

### 4. FenixFlix — retestar outro dia (não é fonte, é pendência)
- Os streams deram 504 três vezes seguidas; o catálogo está no ar. Pode ser
  instabilidade transitória. Se voltar, vale apurar o upstream — até lá, nada
  a portar.

### 5. Superstream — testar no celular do Davi (não é fonte, é pendência)
- 0 streams em 5 títulos na VM, mas o mesmo tipo de bloqueio regional já
  enganou o MovieBox na VM. Se no celular devolver streams, aí sim dá para
  identificar as fontes pelos nomes/URLs.

## NÃO valem (resumo)
- **FrostStream e Veyra (Xtream):** credencial embutida de terceiro — barrado
  pela regra dura (caso meuvod). Nem com permissão do dono do addon, porque a
  credencial é de um painel de terceiro.
- **BestCine, RealCine, VêTela:** fechados por login/token/Turnstile — nada
  apurado, e qualquer reuso passa pelo autor.
- **FastCine:** proxy do autor esconde o upstream — nada identificável de fora.
- **Cine Livre:** torrent + debrid do usuário — modelo oposto ao piloto, sem
  fonte portável.
- **Mico Leão:** banco de magnets congelado desde 2021 + torrent — incompatível
  com o piloto HTTP-only.
- **PrismaStream:** servidor morto.
- **CineTvPlay / SuperflixAPI:** na lista NÃO PODE do Davi.

## Não verificado — com motivo
- BestCine: streams exigem login Google (manifest vazio sem config; endpoint
  403 Cloudflare).
- FenixFlix: streams 504 (3 tentativas); upstream desconhecido.
- RealCine: manifest individual só via `POST /api/addons` com Turnstile; API
  rejeita origem fora do site (403 "Origin not allowed").
- VêTela: manifest por usuário atrás de login + token; nenhuma conta criada
  (fora do escopo).
- FastCine: upstream oculto atrás do proxy `/p/` (200 direto, sem redirect).
- Cine Livre: streams atrás de login Google + conta debrid; indexer server-side
  fora do JS do cliente.
- Superstream: 0 streams em 5 títulos — fonte não identificável; pode ser
  geobloqueio da VM (só o celular prova).
- Veyra: idioma/áudio dos streams sem rótulo (title vazio); PT-BR não
  confirmado por teste.
- CineTvPlay: qualidade/áudio dentro do player não verificados (Turnstile no
  StreamBetter; embeds vazios da VM).
- Nenhum código-fonte público foi localizado para FrostStream, BestCine,
  FenixFlix, FastCine, Veyra, Cine Livre, RealCine, KingVod, Superstream,
  VêTela, PrismaStream e CineTvPlay. Único repo aberto encontrado: Mico Leão
  (`victorgveloso/MicoLeaoDubladoAPI`, Apache-2.0, parado desde 2021).
