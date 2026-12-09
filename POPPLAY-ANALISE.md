# PopPlay — análise final (cadeias testadas + vereditos)

Data: 2026-12-08 (noite). Levantamento em `POPPLAY-FONTES.md` (588 linhas, worker
anterior); este arquivo é o relatório final: cadeias testadas da VM, vereditos
das fontes novas e o que precisa de prova. Nada aqui copia ou republica o
plugin — analisam-se as FONTES, para portar só as fontes.

## 1. O que o PopPlay é

- Plugin Nuvio `org.popplay` v2.17.1, host
  `https://web--popplay--rg2h4m5nr425.code.run/` (Express atrás de istio-envoy).
  Manifest 18.229 B, recurso só `stream` (idPrefixes `tt`, `tmdb:`, `rc:`).
- **É uma cópia do repo do Davi, Ivadzf/ivadz-nuvio-repo v2.17.1** (prova byte a
  byte em `POPPLAY-FONTES.md` § Origem): 46 dos 52 scrapers são os mesmos
  arquivos do Ivadz — 26 idênticos, 20 diferem num único ponto (a chave TMDB:
  no Ivadz é literal embutido; no PopPlay virou leitura de
  `globalThis.TMDB_API_KEY`). Todos com wrapper de rebrand "Pipoca Sabor X".
  Faltam 2 do Ivadz (`framextv`, `noveflix`); sobram 6 próprios. Nenhum
  repositório GitHub do PopPlay foi encontrado.
- Vs King Cine (17 providers): 11 duplicados (moviebox, primeflix, brflix,
  cineagora, embedmovies, redeflix, fshd + kairou/topfilmes/seudorama/
  doramasonline em versões ANTIGAS — kairou pré-fix sessão+cookie;
  topfilmes/doramasonline na versão DooPlay do Ivadz; seudorama na versão do
  Ivadz). 41 só no PopPlay (35 do Ivadz + 6 próprios). 6 do King Cine não
  estão no PopPlay: watchplay, filmeflix, pomfy, topflix, hypeflixvip,
  redecanaisbuilders.
- O que oferece de novo de verdade: só as 6 fontes próprias — e, destas, só
  2 se provaram portáveis (ver §3). O resto do catálogo é o repo do Davi
  reembalado.
- Credenciais (só tipo, nunca valor): `tomato.js` — token JWT embutido p/ a
  API TomatoAnimes (único caso novo, sem aprovação do Davi); `moviebox.js` —
  as 2 chaves HMAC já aprovadas por ele. Nenhum Xtream usuário/senha em
  nenhum arquivo; nenhuma chave TMDB literal no PopPlay.

## 2. O que foi testado da VM (status/bytes exatos)

Títulos de teste: CdD (tmdb 598 / imdb tt0265213), BB 1x1 (tmdb 1396 / imdb
tt0903747), Matrix (tmdb 603 / imdb tt0133093), Shawshank (tt0111161),
Batman — O Cavaleiro das Trevas (tt0468569), GoT 1x1 (tt0944947),
Homem-Aranha: Através do Aranhaverso (tmdb 569094 / imdb tt9362722).

### 2.1 PobreFlix Direct — PROVADO ponta a ponta

- Índice: `GET raw.githubusercontent.com/WaveLy2308/api_pobreflix_filmes/
  refs/heads/main/598.json` → **200, 3.720 B**. O arquivo NÃO é JSON: é uma
  página HTML (ficha de vídeo, canonical `redetoons.cards`) com JSON-LD e
  `contentUrl` MP4. O provider trata isso (tenta `JSON.parse`, cai no regex
  de fallback p/ `contentUrl`/`embedUrl`/`.mp4`).
- CdD → `http://awnagk.gviudclrb.com/vod/<hash>_media.mp4`; BB 1x1 → mesmo
  host, outro hash; Matrix (603.json) → **200, 3.680 B**, mesmo padrão.
- Vídeo: `Range bytes=0-99` → **206 `video/mp4`**, 100 bytes, `ftyp isom`
  (CdD e BB 1x1). `HEAD` CdD → 200, `content-length: 1555101150`
  (~1,45 GB p/ 2h10 — coerente com 1080p), `accept-ranges: bytes`.
- Repositório-índice: **2.987 arquivos JSON** (filmes `<tmdb>.json` + episódios
  `<tmdb>_S<s>E<e>.json`, via GitHub API `git/trees/main?recursive=1`,
  `truncated: false`).
- **Ressalva HTTPS (importante p/ o porte):** o provider reescreve
  `http://` → `https://`, mas o host **não serve HTTPS**: TLS handshake
  completa (Server hello + session ticket) e o servidor fecha com "Empty
  reply from server" — **000** mesmo com `--insecure` e `--http1.1`. O porte
  precisa MANTER `http://` (ou confirmar no celular/BeamUp se o https
  funciona fora da VM; o comportamento é do host, não gate de IP da VM).
- Só dublado (o provider retorna `[]` com setting só-legendado).

### 2.2 Streamberry — PROVADO ponta a ponta (filme + série)

- Site `streamberry.com.br`: homepage e ficha → **200, 5.023 B** (SPA shell).
  Bundle `/assets/index-B9UoNxeH.js` → **200, 941.423 B**. API própria
  same-origin, axios `baseURL: /api/v1`, sem autenticação nos endpoints
  usados (o site tem Turnstile e planos VIP/PREMIUM no bundle, mas a API de
  leitura respondeu 200 anônima da VM).
- Busca: `GET /api/v1/movies?q=cidade%20de%20deus&limit=5` → 200,
  `{"items":[],"total":0}` — **CdD NÃO está no catálogo Streamberry**.
  `q=breaking%20bad` em `/series` → idem, 0 itens. Cobertura do catálogo é
  o limite, não a cadeia.
- Filme: `GET /api/v1/movies/homem-aranha-atraves-do-aranhaverso` → **200,
  52.573 B** JSON (`tmdbId: 569094`, `imdbId: tt9362722`) com `players[]` (8):
  BYSE/LULU/VIDARA/LOADVID × DUB/LEG, 1080p, `isDirect: false`, `embedUrl`
  por servidor.
- Série: `GET /api/v1/series/gift` → **200, 13.968 B** (`tmdbId: 302987`),
  `seasons[0].episodes[0].players[]` embutido — BYSE DUB/LEG 1080p.
- Byse: `resolveByse` (o `lib/byse.js` do King Cine, já provado no Pomfy)
  no embed `byseqekaho.com/e/shn40hy227q7` (filme DUB) → challenge 200,
  **PoW dificuldade 12 resolvido em 203 ms** → `sources[0].url` master
  `.m3u8` 1080p (host `edge1-waw-sprintcdn…`, assinado, `e=10800` ≈ 3 h).
  Episódio (`byseqekaho.com/e/i7rnfjak55ft`, Gift E1 DUB) → PoW 12 em
  55 ms → master 1080p (host `edge1-frankfurt-sprintcdn…`).
- Master: `GET master.m3u8` → **200, 600 B, `application/vnd.apple.mpegurl`,
  `#EXTM3U`**, variante 1280×536 `avc1.4d401f,mp4a.40.2` → media playlist →
  **200, 167.081 B** → segmento 0 → **200, 262.072 B `video/MP2T`**.
- Outros servidores do `players[]` vistos (não percorridos até o vídeo):
  LULU `lplaygo.com/e/…` → 200, 94.678 B (página Lulustream,
  "SMATSV DUB - Lulustream.mp4"); VIDARA `czzbgnw.com/e/…` → 200,
  46.717 B (espelho `vabiou.com`, probe JS); LOADVID
  `cdn.loadvid.com/videos/play/…` → 200, 26.159 B (`video-cdn.js`).
  O caminho BYSE basta p/ o porte; os demais são redundância.
- Mesmo risco do Pomfy: se o PoW voltar a 16, estoura o timeout (18–87 s).

### 2.3 PipocaCine — site fora do ar da VM

- `GET https://pipocacine.art/player/index.php?id=598` (filme) e
  `?id=1396&s=1&e=1` (série) → **523, 16 B** (`error code: 523`,
  Cloudflare "origin unreachable"), 3 tentativas (incl. homepage, 523 com
  0 B). Não é bot-block: a origem não responde ao Cloudflare. Ver §4.

### 2.4 RedeCanais (espelho `redecanaiseu.baby`) — 403 Cloudflare

- Fallback direto do provider:
  `GET redecanaiseu.baby/player3/server.php?categoria=vod&server=XT&
  subfolder=movie&vid=m598.mp4&audio=dub` → **403, 4.562 B**
  ("Sorry, you have been blocked", Cloudflare). Série (`s1396_1_1.mp4`)
  → **403, 4.561 B**. Mesmo padrão do RedeCanaisBuilders, outro espelho.
- Controle: `redecanais.builders/player3/server.php?…` (mesma chamada) →
  **301 → `redecanaisby.me`** → **200, 22.490 B** (página do player,
  pt-BR). O backend do King Cine segue respondendo da VM; o espelho `.baby`
  é que bloqueia datacenter. Ver §4.
- Observação lateral (não é tarefa deste relatório): o domínio do
  RedeCanaisBuilders hoje redireciona p/ `redecanaisby.me` — vale conferir
  o BASE do provider `redecanaisbuilders.js` numa próxima revisão; nada foi
  mudado aqui.

### 2.5 RedeFlix2 / Streamberry / RedeCanais (bridges) — 0 streams nativos

- O `/stream` do PopPlay barra curl padrão com
  **403 `{"error":"Bots are not allowed."}`** (33 B) — mas o gate é por
  User-Agent, não por IP: com UA de navegador → **200**.
- `/stream/movie/tt0111161.json` (Shawshank), `tt0133093` (Matrix),
  `/stream/series/tt0903747:1:1.json` (BB), `tt0944947:1:1` (GoT) →
  **200, 2 streams cada**, AMBOS do host do índice PobreFlix Direct
  (`awnagk.gviudclrb.com/vod/…_media.mp4`): um assinado "Pipoca Sabor
  Chocolate (Fallback Pipoca Sabor Chocolate)" (= redeflix2, via fallback)
  e um "Pipoca Sabor Requeijão" (= pobreflix). CdD (`tt0265213`) e
  Dark Knight (`tt0468569`) → **200, 0 streams**.
- Conclusão observável: em 5 títulos, **nenhum bridge devolveu URL
  própria** — nem redeflix2, nem redecanais, nem streamberry. Ou os bridges
  estão vazios/mortos no servidor, ou só servem títulos fora da amostra.
  O `/stream` com `tmdb:598` → `{"streams":[]}` (o endpoint só resolve
  imdb id). Ver §4 p/ a prova que decide.

### 2.6 Peachify — decodificação terminada, cadeia NÃO provada

- Tabela de strings do ofuscador decodificada por execução do decoder +
  rotação em Node: **1.397 strings**. Hosts montados em runtime a partir
  de fragmentos: prefixos `https://uw`, `https://ra`, `https://us`,
  `https://pe` + `achify.top` (+ `.m3u8`).
- Candidatos testados da VM: `us/pe/ra/uw.peachify.top` → **000** (sem
  resposta); `peachify.top` → **404** (host existe, sem conteúdo em `/`).
  Nenhum host montado respondeu; a cadeia exata continua sem prova.
  É duplicata do Ivadz, não está no King Cine e não aparece no
  LISTA-PORTAR.md; sem veredito de porte (ver §3).

## 3. Vereditos (só fontes novas de verdade)

| Fonte | Veredito | Motivo |
|---|---|---|
| **PobreFlix Direct** (índice GitHub WaveLy2308/api_pobreflix_filmes) | **PORTÁVEL p/ addon** (§1 do LISTA) | Cadeia provada ponta a ponta da VM (§2.1): índice com 2.987 títulos → MP4 direto 206 `video/mp4` (CdD, BB 1x1, Matrix). Sem login, sem captcha. Ressalvas p/ o porte: manter `http://` (o host não serve HTTPS — o rewrite p/ https do PopPlay mata a URL); só dublado; os arquivos do índice são páginas HTML com JSON-LD (o parser precisa do fallback por regex, como o do PopPlay). Confirmar no celular se o player toca o MP4 http. |
| **Streamberry** (`streamberry.com.br`, API `/api/v1`) | **PORTÁVEL p/ addon** (§1 do LISTA) | Cadeia provada ponta a ponta da VM (§2.2): API de busca/ficha → `players[]` (8 servidores, DUB+LEG, 1080p) → Byse via `lib/byse.js` (PoW 12, <1 s) → master 200 `#EXTM3U` → segmento 0 200 `video/MP2T`. Filme e episódio de série provados. Sem login nos endpoints usados. Ressalvas: CdD e BB fora do catálogo (cobertura, não cadeia); mesmo risco de PoW 16 do Pomfy; o site tem Turnstile/planos VIP no front, mas a API de leitura respondeu anônima. |
| **PipocaCine** (`pipocacine.art`) | **PRECISA DE PROVA** (§2 do LISTA) | Player e homepage → 523 (origem inalcançável) em 3 tentativas da VM. Cadeia legível no JS (busca → ficha → `player/index.php?id=<tmdb>` → `videoSources[]`), mas sem site no ar não há o que provar. |
| **RedeCanais** (espelho `redecanaiseu.baby`) | **PRECISA DE PROVA** (§2 do LISTA) | Fallback direto → 403 Cloudflare da VM; mesmo padrão `player3/server.php` + `vid` construtível do RedeCanaisBuilders já portado — é segundo espelho, não fonte nova. Se abrir do BeamUp/celular, vale só como redundância do provider que já existe. |
| **RedeFlix2** (bridge-only) | **PRECISA DE PROVA** (§2 do LISTA) | JS sem host, cadeia no servidor; o `/stream` ao vivo devolveu 0 streams nativos do bridge em 5 títulos (só fallback do índice PobreFlix). Sem prova de que o bridge serve alguma coisa. |
| **PlayerFlix** (`playerflix.ink`) | **NÃO PORTAR — duplicata** (§3 do LISTA, já registrado) | Mesmo backend FirePlayer do EmbedMovies do King Cine; o LISTA §3 já registra ("Playerflix é duplicata exata do EmbedMovies"). Nada a acrescentar. |
| **Tomato** (TomatoAnimes, `tomato.js`) | **NÃO PORTAR como está** (§3 do LISTA) | Token JWT embutido p/ a API TomatoAnimes, usado como `Authorization: Bearer` em todas as chamadas — sem aprovação do Davi, barra o porte pela regra dura. Além disso é anime, fora do escopo filmes/séries do King Cine. É duplicata do Ivadz; o JWT é o único caso novo de credencial no PopPlay além do MovieBox (aprovado). |
| **MegaEmbedAPI** (`megaembedapi.site`) | **PRECISA DE PROVA** (§2 do LISTA) | Duplicata do Ivadz não listada separadamente no LISTA (só o MegaEmbed "mgeb" está em §2). Mesmo backend-família do MegaEmbed; mesma pendência: probe no BeamUp ou teste no celular (Cloudflare 403 da VM). |
| **Peachify** | **Sem veredito** (fora do escopo p/ agora) | Duplicata do Ivadz, cadeia não provada (§2.6). Não entra no LISTA: sem host confirmado e sem prova de que acrescente algo a filmes/séries. Se um dia entrar no escopo, a prova é a mesma de §4 (celular/BeamUp). |

Não re-vereditados aqui (já triados no LISTA): os 35 providers do Ivadz e
os 11 duplicados do King Cine — incluindo kairou/topfilmes/seudorama/
doramasonline, cujas versões do PopPlay são ANTIGAS (pré-fix / DooPlay) e
não substituem as do King Cine.

## 4. O que precisa de prova (prova exata, sem probe criada)

1. **PipocaCine** — no celular do Davi: abrir
   `https://pipocacine.art/player/index.php?id=598` (e a homepage) no
   navegador e ver se carrega + se há `videoSources`. Ou probe no BeamUp
   (só com aprovação dele): mesma URL; se 200 com `videoSources`, o porte
   é direto (cadeia já legível no JS).
2. **RedeCanais `.baby`** — probe no BeamUp (só com aprovação dele):
   `GET https://redecanaiseu.baby/player3/server.php?categoria=vod&
   server=XT&subfolder=movie&vid=m598.mp4&audio=dub` com
   `Referer: https://redecanaiseu.baby/`; se 200 com URL `.mp4`/`.m3u8`
   ou JSON `resolve`, é o segundo espelho do Builders. Ou `curl` no
   Termux com a mesma URL.
3. **RedeFlix2** — no celular do Davi: instalar o PopPlay no Nuvio e
   abrir CdD, BB 1x1 e Matrix; se aparecer stream "Pipoca Sabor Chocolate"
   SEM "(Fallback)", o bridge vive e as URLs revelam o backend. Ou probe
   no BeamUp (só com aprovação dele): `GET` no `/stream` do PopPlay
   (`/stream/movie/tt0133093.json`) com UA de navegador e inspecionar as
   URLs devolvidas.
4. **Streamberry / RedeFlix2 / RedeCanais (bridges)** — a mesma prova do
   item 3 decide os 3 de uma vez (o `/stream` devolve os 3 juntos).
5. **PobreFlix Direct (confirmação no celular)** — abrir no Nuvio um
   título do índice (ex.: CdD) e confirmar que o MP4 toca; o `http://`
   (sem `https`) é o ponto a confirmar no player.
6. **MegaEmbedAPI** — mesma prova do MegaEmbed (§2 do LISTA): probe no
   BeamUp ou teste no celular.

## 5. O que NÃO foi possível observar

- A cadeia real dos 3 bridges (`__popplayNativeExtract`) roda no servidor
  do PopPlay e não está no JS; o `/stream` ao vivo só mostrou o fallback.
- O host final do Peachify (montado em runtime; fragmentos decodificados,
  nenhum candidato respondeu da VM).
- Se o `https://` do host de vídeo do PobreFlix Direct funciona fora da VM
  (o TLS completa e o servidor fecha a conexão — comportamento do host).
- O autor do PopPlay e o código-fonte do servidor (nenhum repo público
  encontrado; só o host code.run e o manifest).
- Por que o `/stream` do PopPlay devolve 0 streams p/ CdD e Dark Knight
  (fora do índice PobreFlix Direct) enquanto devolve 2 p/ Shawshank,
  Matrix, BB e GoT — provável lacuna do índice, não provado.

## 6. Arquivos desta análise (VM)

- Testes: `/tmp/popplay-test/` (`pipoca-*.html`, `pobreflix-*.json`,
  `rc-*.html`, `sb-*.json`, `sb-bundle.js`, `master.m3u8`, `media.m3u8`,
  `peachify-strings.txt`, `byse-test.js` — cópia do `lib/byse.js` com
  timeouts maiores p/ o teste).
- Levantamento: `POPPLAY-FONTES.md`. Este relatório: `POPPLAY-ANALISE.md`.
- LISTA-PORTAR.md atualizado: §1 + PobreFlix Direct e Streamberry; §2 +
  PipocaCine, RedeCanais (`.baby`), RedeFlix2 e MegaEmbedAPI; §3 + Tomato.
