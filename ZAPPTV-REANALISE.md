# Zapp TV — re-análise buscando FONTES p/ o King Cine (2026-12-10)

**APK enviado:** `ZappTV-mobile_0_3hsk.apk` — **byte-idêntico ao APK de
2026-11-16** (`ZappTV-mobile_9_939l.apk`): mesmo tamanho (9.057.834 bytes)
e mesmo sha256. **Não é versão nova** — é o mesmo `com.yyt.moible.zapptv`
v1.1.8-Official, code 118, baixado de novo. A análise estática, portanto,
reproduz exatamente a de 11-16. O que esta re-análise traz de novo é a
**API ao vivo** (VM, 2026-12-10) e a **proveniência do Kydra**, conferida
de forma independente.

## Veredito: NÃO PORTÁVEL

Nenhuma fonte do Zapp TV vira provider do King Cine. O catálogo é legível
sem login (é o que o Kdss "extraiu"), mas o vídeo continua atrás de
login/VIP, os ids são internos (sem TMDB) e tudo passa pelo backend
privado pago do dono — usar seria encadear o backend dele, o mesmo
problema dos providers removidos por reclamação dos donos. Um item fica em
**PRECISA DE PROVA (dinâmica)**: o host final do `playUrl`, que só
aparece dentro da resposta de playback (fechada sem login).

## O que o Kdss disse — e o que se confirmou

- **"Consegui extrair a API do ZappTV"** — **confirmado em parte.** A API
  de leitura é aberta pela variante web (`?decode=aes` + header
  `format: json`, o atalho descoberto em 11-16 pelo método do Kamirama):
  catálogo, busca e canais respondem JSON em claro **sem login**. É
  plausível que tenha sido assim que ele extraiu — o que ele extraiu foi
  o catálogo, não o vídeo. O playback continua fechado (ver abaixo).
- **"O Zapp TV usa as fontes do Fênix atualmente"** — **não confirmado
  nem desmentido.** Nenhuma URL do Fênix aparece no APK nem em nenhuma
  resposta legível da API. Isso é esperado: se o Fênix entra no
  playback, ele só apareceria dentro da resposta de playback, que é
  fechada sem login. O relato continua sendo só relato.
- **"A biblioteca do Kydra veio do Zapp TV"** — **confirmado de forma
  independente.** As respostas ao vivo da API servem TODAS as imagens de
  `cdn.aiphotoalbum1.com` e `image.aiphotoalbum1.com` — a mesma família
  de host da biblioteca privada do Kydra (`gb.aiphotoalbum1.com`).
  Ou seja: `aiphotoalbum1.com` **é o CDN do Zapp TV**. A cadeia
  Fênix → Zapp TV → Kydra ganha prova independente no lado Zapp → Kydra.
  O veredito da biblioteca não muda (ver abaixo).

## APK novo (= antigo): o que (não) tem

- sha256 e tamanho idênticos ao de 11-16 (`cmp` confirma). Pacote,
  versão e código iguais.
- **Zero** ocorrências de `fenix`, `fenixhub`, `aiphotoalbum`,
  `xtream`, `player_api.php` ou `get.php` em `classes.dex` e
  `classes2.dex` e em todo o resto do APK extraído.
- Hosts no dex, iguais aos de 11-16: `api.zapptv.fun`,
  `api.myzapptv.com`, `api.zapptv.co` (+ 2 IPs). Nenhum host novo de
  vídeo. Os `.m3u8` são só o parser HLS do ExoPlayer.
- No dex há `DetailDataSource.playback`, `HomeDataSource.blocks`,
  `ReportDataSource.searchRecord`, rota `detailVod/{resId}/{epId}/...`
  (navegação interna do app) e um campo protobuf `playUrl` com
  tratamento `m3u8` — ou seja, a resposta de playback TEM uma URL de
  vídeo. Mas **o caminho do endpoint de detalhe/playback não está no
  dex em texto claro** (só `token/refresh` e uploads aparecem como
  `/api/v1/...` literais), e todas as tentativas de adivinhar o caminho
  deram 404 (ver "Tentativas").

## API ao vivo (VM, 2026-12-10, sem login, sem burlar nada)

- `api.zapptv.fun`: 200. `api.myzapptv.com`: 200 (mesmas respostas).
  `api.zapptv.co`: 000 (morto a partir da VM). Site `zapptv.fun`: 200.
- Atalho web (`?decode=aes` + header `format: json`) **continua
  funcionando**: canais 200 (103 KB), `vod/list` 200, `blocks` 200,
  `search` 200.
- **Canais ao vivo: 519** (eram 671 em 11-16), **517 com `vipFlag: 1`**,
  só 2 grátis (SBT e Red Bull TV). TV segue fora de escopo.
- **VOD: 114.422 itens** — séries 62.906 (`vod/list`, categoria 2) +
  filmes 51.516 (`vod/list?category=movie`). Página 1: séries 19/20
  VIP, filmes 20/20 VIP. Itens trazem `resId`, título, descrição,
  ano, região, gêneros e pôsteres via `image.aiphotoalbum1.com`
  (caminhos de imagem no formato do TMDB).
- **`resId` é interno, NÃO é TMDB.** Ex.: Breaking Bad T5 = 3578
  (TMDB 1396); Esqueceram de Mim (1990) = 405171612 (TMDB 771). Nenhum
  campo TMDB nos itens da lista.
- **Busca funciona:** `GET /api/v1/search?keyword=<título>` devolve
  `resId` + título (+ `seasonNum` p/ séries). "Cidade de Deus"
  retorna 3 resultados: a série T1/T2 e o filme (2002). Ou seja, o
  mapa título → `resId` existe e é legível — mas é por **título** (texto
  livre, PT), não por TMDB id. Sem o detalhe, não há como confirmar se
  existe um campo TMDB na resposta de detalhe.
- **Playback continua fechado:** `live/playback` p/ o SBT (grátis)
  responde `code 2001, "Dados de reprodução não disponíveis"` nos dois
  hosts, com e sem o atalho web — igual a 11-16. O `playUrl` existe no
  esquema protobuf, mas a resposta que o carrega exige login/token.

## Fontes avaliadas p/ o King Cine

| Fonte | Veredito |
|---|---|
| Catálogo VOD Zapp TV (114.422 itens, busca por título aberta) | **PRECISA DE PROVA (dinâmica)** — legível sem login, mas `resId` interno sem TMDB, detalhe/playback sem caminho conhecido, 95–100% VIP, backend privado pago |
| Playback de vídeo (`playUrl`, HLS) | **PRECISA DE PROVA (dinâmica, com sessão logada)** — sem login dá 2001 até p/ conteúdo grátis; o host final é a única incógnita que poderia mudar algo |
| Fênix via Zapp TV (`stream.fenixhub.online`) | **NÃO PORTÁVEL** — Fênix já fechado (tokens opacos + anti-attack); nenhuma evidência nova; mesmo que o `playUrl` aponte p/ lá, é o mesmo proxy fechado |
| Biblioteca `aiphotoalbum1.com` (Kydra) | **NÃO PORTÁVEL** — origem agora confirmada (é o CDN do Zapp TV), veredito mantido: ids opacos, sem mapa TMDB, biblioteca privada |
| TV ao vivo (519 canais) | **NÃO PORTÁVEL**, fora de escopo — 517/519 VIP, playback 2001 até p/ grátis |

## Tentativas que falharam (registrado p/ não repetir)

- `vod/detail`, `vod/detailVod`, `vod/playback`, `detail`,
  `detailVod/{resId}`, `playback`, `vod/search`, `vod/searchRecord`,
  `vod/movies` — todos 404 (ou 400 p/ `category=1`/`category=3`,
  "invalid category filter value"). Só `category=2` (séries) e
  `category=movie` (filmes) são aceitos em `vod/list`.
- `block/37` e `block/Home` — 500 "ID de bloco desconhecido" (o site
  é só TV; os blocos de VOD parecem ser só do app).
- Parâmetro `keyword` em `vod/list` é ignorado (a busca é o endpoint
  `/api/v1/search`, separado).

## O que falta p/ decidir (análise dinâmica)

No celular do Davi, com captura de tráfego (só hostnames, nunca
tokens): abrir um título no app e anotar os hostnames das chamadas de
detalhe/playback e o host do `playUrl`. **Limite honesto:** sem login
do Zapp TV, o playback dá 2001 até p/ conteúdo grátis — a captura só
rende o `playUrl` com uma sessão logada (VIP), que o Davi não tem.
**Pergunta p/ o Kdss (ele extraiu a API):** qual host o `playUrl`
aponta (só o hostname) e se a resposta de detalhe traz id TMDB. Se o
host for o proxy do Fênix, fecha de vez; se for um host direto e
público, reabre a discussão — mas o paywall VIP e o backend privado
continuariam pesando contra.

## Conclusão p/ o Davi

O Zapp TV não rende provider: o que é aberto (catálogo + busca) não
tem vídeo, e o que tem vídeo (playback) é fechado e pago. A novidade
real desta re-análise é a confirmação da proveniência do Kydra — o
CDN `aiphotoalbum1.com` é do Zapp TV — e a prova de que a "API
extraída" do Kdss é o catálogo legível, não o vídeo. Nada muda no
King Cine.

## Adendo — captura PCAPdroid no celular do Davi (2026-12-10 ~08:15)

- O Davi capturou o tráfego do ZappTV com o PCAPdroid enquanto o app
  travava na tela "O dispositivo não está autorizado".
- **Hosts do ZappTV vistos na captura:** `cdn.myzapptv.com` (DNS +
  HTTP 80, 68,8 KB) e telemetria Umeng: `cnlogs.umeng.com`,
  `oslogs.umeng.com`, `utoken.umeng.com`, `errnewlog.umeng.com` (+
  `firebaselogging-pa.googleapis.com`).
- **NÃO apareceram:** `api.zapptv.fun`, `api.myzapptv.com`,
  `api.zapptv.co` — porque o app nunca passou da autorização de
  dispositivo, então nenhuma chamada de API aconteceu. A captura **não
  revela o host do `playUrl`** nem o endpoint de detalhe.
- **Host novo:** `cdn.myzapptv.com` não estava no dex nem no relatório
  de 11-16. Sonda da VM: HTTPS 000, HTTP 403 XML (453 B) — host de
  CDN/armazenamento que bloqueia datacenter; no celular serviu 68,8 KB
  por HTTP. Provavelmente imagens/config, não vídeo.
- **Verificação de VPN/Proxy + autorização de dispositivo:** o Davi
  desativou a verificação de VPN/Proxy com root e o app continuou
  detectando — a tela "dispositivo não autorizado" é uma checagem de
  dispositivo à parte (mostra deviceId + uuid; valores não registrados
  aqui). Contorno: app aberto em segundo plano + VPN ligada depois →
  entra no app, mas **nenhum conteúdo toca** — consistente com o
  playback 2001 sem login/VIP.
- **Veredito não muda.** A pergunta p/ o Kdss continua de pé (host do
  `playUrl` + id TMDB no detalhe) — esta captura não a responde.

## Adendo — verificação da análise da outra IA (2026-12-10, VM)

O Davi mandou a análise que outra IA fez do addon do Kdss + manifest +
ZappTV. Verifiquei cada afirmação ao vivo da VM — quase tudo confere,
com 2 correções importantes.

**Confirmado:**
- **Busca `resId` = ID da URL do Kydra.** `search?keyword=Matrix`
  devolve `resId 4079384081`, e o Kydra serve a URL com o mesmo número.
- **Padrão direto no CDN funciona, sem login, da VM.**
  `http://gb.aiphotoalbum1.com/movie/4079384081/1080p/vtinv/1080p/pt_stream_0.m3u8`
  → 200, HLS válido, **2045 segmentos** (~2h+), 1º segmento real
  (2.006.148 B), **áudio AAC `por`** (vídeo HEVC). O Kydra serve
  exatamente essa URL como fonte "ZapZap" — ou seja, o Kdss monta a URL
  direto no CDN, não descobriu o `playUrl`.
- **O `poster_path` É do TMDB.** Os hashes de pôster da busca (Matrix,
  Matrix Reloaded, CdD) dão **200 no próprio CDN do TMDB**
  (`image.tmdb.org/t/p/w600_and_h900_bestv2/...`). A inversão funciona
  em princípio: TMDB id → `poster_path` (chave do servidor) → busca
  por título no ZappTV → casa o `posterUrl` → `resId`. Ressalva: nem
  todo item usa caminho TMDB (o pôster da série CdD T2 vem do
  `cdn.aiphotoalbum1.com`, `.webp` próprio).
- **CdD falha com `vtinv`** (720p e 2160p → 404), como ela disse.
- **Kydra tem mais fontes que na análise de 2026-12-09:** o stream de
  Matrix agora traz 21 entradas — fastcine, painéis Xtream (vários
  hosts) e ZapZap, além do Fênix e da biblioteca. Ver adendo no
  `KYDRA-ANALISE.md`.

**Correções:**
- **O bundle `index-legacy-DCv9ezc5.js` NÃO tem o endpoint de
  detalhe.** Baixado (234.706 B) e grepado: zero `vtinv`, `pirate`,
  `playUrl`; só um caminho `/api/v1/...` (`system/bg/info`). A página
  de detalhe (`zapptv.fun/detail/{resId}`, 9.213 B) é só o shell e só
  referencia os mesmos 2 scripts legacy. O passo 1 dela ("o endpoint
  está lá em texto claro") não se sustenta neste bundle.
- **Matrix 720p NÃO existe com `vtinv`** (404) — só 1080p respondeu
  (2160p também 404). A qualidade disponível varia por item, não é só
  a tag.
- **Adivinhar a tag não funciona:** CdD com `pirate` dá 404 em 720p e
  1080p; Matrix 720p com `pirate` também 404. A tag (`vtinv`,
  `pirate`, ...) é por item e só o detalhe (ou o Kdss) a revela.
- **Detalhe: todos os palpites 404** (`detail/`, `detailVod/`,
  `movie/detail/`, `vod/detail/` + `?decode=aes` e header
  `format: json`). O caminho do endpoint continua desconhecido.
- **Padrão de série não verificado** (sem hash p/ testar).

**O que muda p/ o King Cine:** a cadeia ficou desenhável — TMDB id →
`poster_path` → busca por título → `resId` → URL direta no CDN com
áudio PT, sem token, provada da VM. O que trava é a **tag por item**
(+ qualidades disponíveis): sem o endpoint de detalhe, o provider
só acertaria os itens cuja tag já se conhece (Matrix/`vtinv` 1080p).
A pergunta p/ o Kdss fica mais afiada: qual a tag (ou o padrão
completo da URL) por item — ou o caminho do endpoint de detalhe.

## Adendo 2 — correção da matriz + 3 famílias de ingest (2026-12-10, VM)

A outra IA corrigiu meu teste: **a posição externa é fixa em 1080p e
só a interna varia** (`/movie/{resId}/1080p/{tag}/{rendição}/...`).
Ela estava certa — e duas conclusões minhas do adendo anterior estavam
erradas. Correção franca:

**Erros meus (corrigidos):**
- Matrix 720p **existe**: `1080p/vtinv/720p` → 200. Eu testei
  `720p/vtinv/720p` (posição errada) e concluí que não existia.
- CdD **funciona com `vtinv`**: `1080p/vtinv/1080p` → 200 e
  `1080p/vtinv/720p` → 200 (2160p/480p 404). Eu testei externo 720p e
  2160p e concluí que a tag falhava p/ o CdD — falso. A tag NÃO é por
  item no sentido que eu afirmei.
- **Armadilha:** HEAD dá 403 em tudo neste CDN — os 403 que vi num
  script Python eram artefato do método. Sempre usar GET.

**Apostas dela, testadas:**
- **Listagem (item 2) — FECHADA.** Não é S3/MinIO: é **Tencent COS**
  atrás de Cloudflare (headers `x-cos-*`, `Server: cloudflare`).
  `?list-type=2` na raiz → `AccessDenied`; no prefixo → `NoSuchKey`.
- **Campo no `vod/list` (item 3) — NÃO EXISTE.** O item completo tem
  resId, título, descrição, ano, região, pôsteres, duração, vipFlag —
  zero `vtinv`/`pirate` no corpo.
- **Correlação pôster → tag (item 5) — FALSA.** Duna 2 tem pôster TMDB
  (200 no `image.tmdb.org`) e NÃO é `vtinv` (404). O pôster não prevê
  a tag.

**O que existe de fato — 3 famílias de ingest no CDN:**
1. **`vtinv` (filmes, derivável do `resId`):**
   `/movie/{resId}/1080p/vtinv/{1080p|720p}/pt_stream_0.m3u8`.
   Provado: Matrix (1080p+720p), CdD (1080p+720p), Interstellar
   (1080p), Oppenheimer (1080p). **4 de 6 filmes amostrados.**
2. **`pirate` (hash opaco, 32 hex):**
   `/pirate/{md5}/{q}/pt_audio_1.m3u8` (Shawshank 2160p) e
   `/pirate/{md5}/episodes/EP001-{8hex}/{q}/pt_Português.m3u8`.
   O hash NÃO é md5/sha1 de resId, tt, título ou id TMDB (testado) —
   opaco.
3. **`baida` (hash opaco, 40 hex = sha1):**
   `/baida/{sha1}/{q}/index.m3u8` (Duna 2, 1080p+720p, visto no stream
   do Kydra). O sha1 NÃO é sha1/md5 de resId, tt, título ou id TMDB —
   opaco.

**Séries:** BB 1x1 não tem URL ZapZap no Kydra — padrão de série
segue sem prova ao vivo (só o formato `pirate/.../episodes/...` visto
no Shawshank, que é filme).

**Consequência p/ o King Cine:** dá p/ desenhar um provider de filmes
só com `vtinv` (TMDB id → `poster_path` → busca por título → casa o
pôster → `resId` → tenta 1080p/720p `vtinv`), sem login, sem token,
com áudio PT provado. Cobertura parcial (4/6 na amostra; Duna 2 e
Shawshank ficariam de fora). Pirate/baida só com o hash — que só vem
do endpoint de detalhe (ainda desconhecido) ou do addon do Kdss como
oráculo (item 4 dela: colher `resId → tag/hash` no `/stream` dele).
Decisão do Davi: portar só `vtinv` agora, ou esperar o detalhe/Kdss
p/ cobrir as 3 famílias.

## Adendo 3 — medição de cobertura: vtinv 0/100 + 2 famílias novas (2026-12-10, VM)

**A medição (o número que decide): 0/100.** Amostra aleatória de 100
filmes do `vod/list?category=movie` (10 páginas sorteadas de 2577;
99 lançados, ano ≤ 2025): **zero** com `vtinv` em 1080p/720p.
Validação exaustiva em 3 itens da amostra (4 rendições × n 0–2 = 12
URLs cada): tudo 404. O número é real.

**Dois erros de medição no caminho (corrigidos):**
- As rodadas 1 e 2 deram 0/200 e 0/25 com 403 em tudo — não era
  rate-limit nem cobertura: o CDN bloqueia o User-Agent
  `Python-urllib` (403). Curl (200), navegador (200) e UA vazio (200)
  passam. Meus scripts usavam urllib com UA padrão.
- O "HEAD dá 403" também era o UA: HEAD com UA decente dá 200. O
  guardrail de checar com HEAD antes de servir está valendo (com UA
  de navegador). **Lição: probe neste CDN só com UA de navegador.**

**O 0/100 não quer dizer que os títulos não têm vídeo.** Cross-check
no Kydra: "Ricki and the Flash" (resId 2166817556, item da amostra)
ESTÁ na biblioteca — mas sob outros padrões:
- **4ª família — `xp_tv` (áudio INGLÊS):**
  `/movie/{resId}/1080p/xp_tv/audio_en_es/{rend}/en_English.m3u8`
  (1080p e 720p). Não serve p/ o King Cine PT (no máximo reserva EN,
  como o MovieBox).
- **5ª família — hash curto:**
  `/movie/db049918/480p/index.m3u8` (hash de 8 hex no lugar do resId).
- "Joe Bell" (tt10698680): 0 streams no Kydra — fora da biblioteca
  dele.

**Quadro final:** a biblioteca tem 5+ famílias (`vtinv`, `pirate`,
`baida`, `xp_tv`, hash curto) e o esquema de URL é por item/lote de
ingest, não derivável do `resId` em geral. O `vtinv` cobre filmes
famosos do head (Matrix, CdD, Interstellar, Oppenheimer — 4/6 no
spot-check viesado) e **~0% do catálogo aleatório**. Os títulos do
head já têm 14–19 streams cada no King Cine por outros providers.

**Recomendação:** NÃO portar o `vtinv` sozinho. Pela régua dela
(40% = primeira linha; 5% = complemento que não justifica o probe),
0/100 no aleatório não justifica. O desbloqueio real continua sendo
o endpoint de detalhe (que entregaria as 5 famílias de uma vez) ou a
resposta do Kdss. Decisão do Davi.

**Decisão do Davi (2026-12-10 10:33): NÃO portar o `vtinv` sozinho.**
Com a medição de 0/100 no aleatório, o `vtinv` fica como fonte
conhecida mas não portada. O desbloqueio real continua sendo o
endpoint de detalhe ou a resposta do Kdss (tag/hash por item).

## Adendo 4 — hunt do chunk de rota (2026-12-10, VM)

O Davi perguntou se o hunt do chunk foi feito. Foi — e achou o
endpoint de detalhe. Correção de premissa: o site **não é Nuxt**, é
**Vite SPA** (build legacy). O `index-legacy-DCv9ezc5.js` tem a tabela
de rotas com dynamic import; o chunk da rota é
`Detail-legacy-BRVQA-ni.js` e o do player,
`Player-legacy-B2DaKrKP.js`. Os endpoints vivem no chunk
compartilhado `video-legacy-BZLYmDCE.js`.

**Endpoints mapeados (todos no JS público do site):**
- `GET https://api.zapptv.fun/api/v1/video/detail?id={resId}&format=json&decode=aes`
  (+ header `channel: demo`) — **FUNCIONA SEM LOGIN**. Retorna
  `baseInfo` (título, ano, gêneros, diretores, atores, pôsteres,
  duração, episódios), `previewDuration: 480`, `subtitles` e `audios`
  (listas de idiomas). Provado p/ Matrix e CdD. **Não traz URL de
  vídeo, tag nem hash.**
- `GET /v1/video/episodes?id={seriesResId}` — **FUNCIONA SEM LOGIN**.
  CdD T1 (334684) → 6 episódios, cada um com seu próprio `resId`
  (1922248, 2435692...). É assim que série navega: série → episódios
  → detalhe do episódio.
- Outros: `/v1/search`, `/v1/video/rec`, `/movie/list`, `/tv/list`,
  `/home/recommend`, `/v1/blocks`, `/v1/block/{id}`,
  `/v1/live/channels`, `/v1/dealer/contact`,
  `/api/v1/system/bg/info`.

**Não existe `playUrl` no frontend.** Nenhum chunk (Detail, Player,
Search, Live, Home, Category, Anime, video, axios, vendor) tem
`playback`, `playUrl`, `vtinv`, `pirate`, `.m3u8` ou `aiphotoalbum1`.
O chunk Player nem tem elemento `<video>` (zero Hls/videojs/src) —
é só a casca da UI (controles, backdrop, modal de download do APK).
A URL de vídeo só sai do backend de playback com sessão:
`/v1/video/playback?id=...` testado direto → **2001 "Dados de
reprodução não disponíveis"**, mesmo com `channel: demo`.

**O que muda:** o detalhe dá a lista de áudios por título (Matrix:
en + pt_BR; CdD: es + pt_BR) — diz quais idiomas existem, mas não a
tag/hash. `pirate`/`baida` continuam trancados sem o Kdss. O retry
com sessão não é fazível da VM (não há login; o app trava na
autorização de dispositivo) — e sessão logada é acesso com login,
fora das regras do addon. A decisão de não portar o `vtinv` sozinho
está mantida.

## Adendo 5 — medição estratificada: cauda quente (2026-12-10, VM)

A outra IA contestou o 0/100: a amostra do `vod/list` seria fundo de
catálogo, e o `vtinv` cobriria a cauda quente. Testado.

**Enumeração confirmada:** as linhas curadas vêm de
`/v1/blocks` → `/v1/block/{blockType}` (7 blocos, 143 linhas,
6.070 resIds únicos). Matrix, CdD, Interstellar, Oppenheimer e Duna 2
estão todos nas linhas. **Correções à outra IA:** (a) o JSON-LD da
home tem **0 scripts** — a semente é a API de blocos, não o JSON-LD;
(b) HEAD **não** dá 403 — re-confirmado 200 com UA de navegador (o
403 era o UA `Python-urllib`); o Range 0-0 dela funciona (206) e foi
o probe usado.

**Medição (probe Range 0-0, UA navegador, 1080p→720p, n=0):**
- **Faixa top: 6/36 = 16,7%** (Top 10 filmes do mês + Vencedor do
  Oscar + Recomendado; todos os 6 em 1080p). Acertos: O Fim da Rua
  (2026), Top Gun: Maverick (2022), Um Filme Minecraft (2025),
  Homem-Aranha: Um Novo Dia (2026), Supergirl (2026), Demon Slayer:
  Castelo Infinito (2025).
- **Amostra quente: 4/100 = 4,0%** (100 filmes curados aleatórios
  do bloco Filmes, 1.746 únicos). Acertos: Harry Potter e a Pedra
  Filosofal, O Grande Hotel Budapeste, O Drama (2026), Sobre Meninos
  e Lobos. Zero rate-limit/erro nas duas.

**Aplicando a régua dela** (≥30% no top → porta como "quentes";
<10% → parka e foca no detalhe): 16,7% cai no meio — "decide pelo
tempo que você tem". **Recomendação: parkar o `vtinv`.** 16,7% não
limpa os 30%; 4% no quente geral é baixo; os 6 acertos do top são
títulos que os outros providers já cobrem; e o detalhe (adendo 4) é
o desbloqueio de verdade (as 5 famílias, todos os títulos). Decisão
do Davi.

**Decisão do Davi (2026-12-10 10:50): vtinv PARKADO; foco no detalhe.**

Primeiro passo do foco no detalhe (feito na hora): comparar o
`video/detail` de um título de cada família p/ ver se algum campo
prevê a tag/hash.
- Matrix (`vtinv`): áudios en + pt_BR. CdD (`vtinv`): es + pt_BR.
  Duna 2 (`baida`): en + es + pt_BR. Shawshank (`pirate`): en + es +
  pt_BR. Todos com `previewDuration: 480`, mesmas chaves
  (`baseInfo`, `previewDuration`, `subtitles`, `audios`).
- **Nenhum campo distingue as famílias.** Duna 2 e Shawshank têm
  listas de áudio/legenda idênticas e são famílias diferentes. O
  detalhe é só metadados + idiomas — não prevê tag nem hash.
- **Detalhe de episódio dá 404** ("Vídeo não encontrado"): o
  `resId` de episódio do `/v1/video/episodes` (ex.: CdD T1E1
  1922248) não é endereçável pelo detalhe. Série resolve episódio
  p/ playback, não p/ detalhe.

Conclusão do foco: o detalhe vira a camada de metadados/resolução
(TMDB → busca → detalhe → idiomas), mas a URL de vídeo continua
precisando de (a) padrão `vtinv` (parkado), (b) oráculo do Kdss p/
`pirate`/`baida`, ou (c) playback com sessão (barrado). Próximo
passo concreto, só com o go do Davi: a pergunta ao Kdss pela
tag/hash por item.

### Adendo 6 — Harvest piloto: Kdss cobre 80%, vtinv 42,9% (2026-12-10, script `~/zapp-harvest-pilot.py`, `/tmp/zapp-harvest-pilot.json`)

População: IMDb Top 25 (tt + título + ano lidos de imdb.com/chart/top).
- **Kdss (oráculo): `aiphotoalbum1.com` em 20/25 = 80%.** Com pelo
  menos 1 URL viva (Range 0-0): **17/25 = 68%**. Famílias no Kdss:
  `vtinv` em 11 títulos, `pirate` em 6, hash-curto em 6, `baida` em 0
  (Duna 2 não está no Top 25).
- **vtinv direto nos mesmos títulos: 6/14 = 42,9%** (1080p ou 720p).
  Só 14/25 foram resolvidos pela busca do ZappTV (título PT/EN +
  ano) — os 11 não resolvidos são limitação da busca, não ausência
  do `vtinv` (ex.: LOTR Fellowship tem URL `vtinv` no Kdss mas não
  achei o resId pela busca).
- **Links mortos no Kdss (Range falha):** Inception 0/2, Seven 0/2,
  Green Mile 0/2. O Kdss serve URLs velhas em ~15% dos cobertos.
- **Zero `aiphoto` no Kdss (5/25):** 12 Angry Men, Schindler's List,
  The Good, the Bad and the Ugly, It's a Wonderful Life, Seven
  Samurai.
- **Famílias se sobrepõem por título:** Forrest Gump tem
  hash-curto+pirate no Kdss E `vtinv` 1080p no probe direto;
  Godfather II pirate+vtinv; LOTR ROTK hash-curto+vtinv. O hash é
  por arquivo/rendição, não por título.
- O harvest NÃO precisa da busca do ZappTV (tt → URL direto do
  Kdss).
- **Veredito:** o oráculo quase dobra a cobertura (80% vs 42,9% nos
  resolvidos) e destrava `pirate`/`baida`/hash-curto; o `vtinv` fica
  como fallback. **Gate que falta: estabilidade** — re-buscar os
  mesmos tt em 24h e comparar os hashes. Se estável, o snapshot é
  durável (camada principal); se rotacionar, TTL curto (só cache).
  Snapshot em disco, refresh agendado, o addon NUNCA chama o Kdss
  em runtime.

### Adendo 7 — Intra-sessão + união + protocolo de estabilidade (2026-12-10)

**Intra-sessão (feito 2026-12-10 11:15): DETERMINÍSTICO.** 3 fetches
seguidas do mesmo tt, 1 por família, todas idênticas: Matrix
(`vtinv`, 2 URLs), Shawshank (`pirate`, 3), GoodFellas
(hash-curto, 3), Duna 2 (`baida`, 2). Tabela é possível — o hash
não varia entre requests seguidos.

**União (Top 25): 17/25 = 68% — o `vtinv` soma ZERO.** Os 8 sem URL
viva foram todos testados no `vtinv` e nenhum tem: Inception NÃO,
Seven NÃO, Green Mile NÃO (resId 1482951149, achado pela busca por
"Milagre" — a busca por título completo falha, por palavra única
funciona), Schindler NÃO (resId 334785853, já era conhecido do
piloto). Correções à análise dela: (a) a hipótese "Inception/Seven/
Green Mile são o perfil onde o `vtinv` tende a existir" está ERRADA
— os 3 não têm `vtinv`; (b) "os 5 vazios são ausência" está PARCIALMENTE
ERRADA — Schindler e Green Mile ESTÃO no catálogo do ZappTV (só não
têm URL `aiphoto` no Kdss nem `vtinv`); 12 Angry Men (1957), Seven
Samurai, A Felicidade Não Se Compra e Três Homens em Conflito não
estão mesmo ("Doze Homens em Fúria" é o remake de 1997, Friedkin).

**Protocolo de estabilidade (série criada 2026-12-10, cron
`zapp-estabilidade-serie`, a cada 6h, até 2026-12-17):** amostra =
os 20 tt com `aiphoto` do piloto. Por rodada: re-busca o tt
(determinismo do hash), probe Range 0-0 na URL GUARDADA
(persistência; 206/200 vivo, 403/404 morto, 5xx transitório com 1
retry), se morreu re-resolve e probe (ressurreição). Métricas
separadas: troca de hash, morte, ressurreição. Log em
`ZAPPTV-ESTABILIDADE.jsonl`. Relatos só nos marcos +24h, +72h, +7d.
Egress: a VM (outro VPS, não o Render) já dá 206 nas URLs — NÃO
são IP-bound ao egress do Kdss; falta o teste no 4G do Davi (URL
viva p/ abrir no celular:
`http://gb.aiphotoalbum1.com/pirate/100788ee706be966df0c82a968531417/2160p/pt_audio_1.m3u8`
— Shawshank, 206 da VM em 2026-12-10).

**Guardrails do snapshot (p/ quando o provider for construído):**
artefato versionado (jsonl com data de coleta), gerado por comando,
nunca editado à mão; coluna `last_ok` por linha, serve só o
validado na janela; refresh agendado independente do tráfego;
health check do Kdss (se cair, o addon serve o snapshot válido +
`vtinv`, só o refresh pausa); rate limit 1 req/s no harvest.

**Decisão pendente do Davi:** ordem do fallback — `vtinv` primeiro
(recomendação dela: economiza dependência externa e tráfego no free
tier do Kdss) ou Kdss primeiro (mais cobertura, mais risco). Na
prática a cobertura da união é a mesma (68%); muda qual fonte serve
os 11 títulos que têm as duas.

**Teste de egress no celular do Davi (2026-12-10 11:23):** ele abriu
a URL pirate do Shawshank no navegador do celular (Wi-Fi, não 4G):
o player abriu mas ficou carregando em 0:00. Diagnóstico da VM:
a playlist pirate abre (200, 287 bytes) mas é ANINHADA (só aponta
p/ `video/index.m3u8`) e 2160p; os segmentos abrem 200 COM e SEM
Referer — não há gate de Referer. A playlist `vtinv` (Matrix) é
plana (67 KB, 2045 segmentos `.ts` diretos) e o 1º segmento também
abre 200 sem Referer. Conclusão: o travamento é provavelmente o
player do navegador com a playlist aninhada/2160p, não bloqueio de
rede. Teste de controle p/ ele: a URL `vtinv` do Matrix 1080p (se
tocar, o CDN funciona da rede dele e o problema é específico do
asset pirate).

**O que é o Kdss (p/ não confundir):** Kdss é o autor do addon
**Kydra Web** (`kydra-web-addon.onrender.com`), um addon Stremio de
outra pessoa que agrega streams — inclusive a biblioteca do ZappTV
(no mesmo CDN `aiphotoalbum1.com`). **O addon dele NÃO vai ser
usado no King Cine.** O "harvest" é só isto: o endpoint público de
stream do Kydra responde as URLs de um título p/ quem perguntar;
a gente pergunta UMA vez por título, anota as URLs na NOSSA tabela
(`tt → URL`, arquivo no repo do King Cine) e nunca mais fala com o
Kydra. O King Cine lê só a nossa tabela, nunca chama o Kydra em
runtime. Ele é só a "lista telefônica" de onde a gente copia o
número uma vez — porque os hashes de `pirate`/`baida`/hash-curto
não dá p/ calcular, só p/ copiar de quem já resolveu. Nada disso
está decidido nem construído: a série de estabilidade mede se as
URLs copiadas vivem o bastante p/ valer a pena; se morrerem rápido,
a ideia morre. A decisão de construir (e a ordem do fallback) é do
Davi.

**Egress confirmado + codec (2026-12-10 11:27):** o Matrix `vtinv`
1080p TOCA no navegador do celular do Davi (0:06 / 2:16:17, áudio
funcionando) — o CDN serve da rede dele, egress provado. O vídeo
fica preto porque o 1080p é **HEVC (H.265) + AAC** (confirmado
lendo o PMT do 1º segmento: stream 0x24 + 0x0f) e o Chrome no
Android não decodifica HEVC no player do navegador — o áudio
(AAC) toca, o vídeo fica preto. NÃO é problema da fonte: no Nuvio
(ExoPlayer/libmpv + decodificador de hardware) o HEVC normalmente
toca. O `vtinv` 720p do mesmo título é **H.264 (AVC) + AAC** — esse
deve mostrar vídeo até no navegador. Lição p/ o provider: as
rendições têm codecs diferentes por qualidade (1080p HEVC, 720p
H.264); o travamento do pirate 2160p no teste anterior tem a mesma
explicação (HEVC + playlist aninhada).

**720p confirmado no celular (2026-12-10 11:31):** o Matrix `vtinv`
720p (H.264) TOCA VÍDEO + áudio no navegador do celular do Davi —
o logo da Warner Bros. aparece no print. Egress 100% confirmado e a
teoria do codec provada na prática: 1080p HEVC = só áudio no
navegador; 720p H.264 = vídeo normal.

**Decisão do Davi (2026-12-10 11:34): `vtinv` PRIMEIRO, Kdss como
complemento.** Ordem do provider (quando for construído, só após o
veredito da estabilidade e com o go dele): tenta o `vtinv` primeiro
(derivável do resId, sem dependência externa; 720p H.264 seguro +
1080p HEVC); só usa a URL colhida do Kdss no que o `vtinv` não
cobre (`pirate`/`baida`/hash-curto). Isso reduz o tráfego no free
tier do Kdss e a exposição a ele. Nada construído ainda — a série
de estabilidade (primeira rodada ~16:35 de hoje) decide se o
snapshot vale a pena.

### Adendo 8 — Kydra DESCARTADO (decisão do Davi, 2026-12-10 12:04)

**Decisão do Davi: melhor não usar o Kydra.** Motivo (observação
dele no Discord do Kdss): o addon vai trocar de site e começar a
exigir login. O Kdss está colocando o addon na Vercel — tentou
criar na BeamUp, mas a chave SSH dava erro na hora de registrar.
Por enquanto só o site deles está na Vercel
(`https://kydra-web.vercel.app/?source=pwa` — conferido 2026-12-10:
abre como "KYDRA - Filmes, Séries e Animes", app JS, sem parede de
login visível no carregamento; é só o site de streaming, ainda não
o addon), mas ele também vai mudar o addon e passar a exigir
login.

**Consequências:**
- Harvest CANCELADO: nada de snapshot do Kdss, nada de tabela
  `tt → URL` a partir dele.
- Série de estabilidade REMOVIDA (cron `zapp-estabilidade-serie`
  apagado 2026-12-10 12:04 — media a estabilidade de um harvest
  que não vai existir).
- Pergunta ao Kdss SEM EFEITO: não há mais o que perguntar sobre
  tag/hash, pois o oráculo saiu do plano.
- **Rota ZappTV FECHADA:** sem o oráculo, só resta o `vtinv` — que
  o Davi já tinha parkado sozinho ("Não porta o vtinv sozinho",
  2026-12-10 10:33). O detalhe continua sendo só metadados e o
  playback continua exigindo sessão. Não há provider ZappTV a
  construir com o que se tem.
- O que fica: o padrão `vtinv` documentado (1080p HEVC, 720p
  H.264, PT dublado) e a medição (top 16,7%, quente 4,0%,
  clássicos 42,9%, união 68% com o Kdss — número histórico, sem
  uso prático agora).
