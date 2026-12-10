# Kydra Web (`kydra-web-addon.onrender.com`) — análise (2026-12-09)

## Veredito: NADA PORTÁVEL — as 2 fontes são Fênix Flix (proxy próprio, já fechado) e a biblioteca privada do próprio Kydra (sem índice público)

## O que é o addon

- **Manifest** (`/manifest.json` → **200, 926 B**): id `community.kydra.addon`,
  "Kydra Web" **v1.5.1**, resources catalog+meta+stream, types movie+series,
  idPrefixes `tt` e `kydra1:`, catálogos `kydra-search` (movie e series, busca
  obrigatória), descrição PT-BR "addon grátis de conteúdos em até 4K", logo
  em `/static/img/kydra-logo.png`. O manifest inclui o campo
  `stremioAddonsConfig` (assinatura presente — **valor não reproduzido**).
- **Servidor:** Render (gunicorn — backend Python) atrás de Cloudflare.
  Homepage PT-BR → **200, 6.328 B**. Upload há ~2 h; **o Davi testou no
  celular e a qualidade é boa**.
- **Código fechado:** busca na API do GitHub por "kydra stremio" →
  **0 repositórios**; busca na web não achou repo nem autor. Análise
  **black-box** pelo endpoint de stream do próprio addon.
- Detalhe: `/meta/movie/tt0133093.json` devolve `{"meta":null}` — o addon não
  serve meta por IMDb id; o catálogo usa ids próprios `kydra1:`.

## As fontes (black-box, VM 2026-12-09)

Streams pedidos no endpoint do addon (cada um ~4–6 s; todos com
`behaviorHints: {notWebReady: true}`):

| Título | Streams | `stream.fenixhub.online` | `gb.aiphotoalbum1.com` |
|---|---|---|---|
| Matrix (`tt0133093`) | 14 | 12 | 2 |
| Cidade de Deus (`tt0317248`) | 9 | 9 | 0 |
| Breaking Bad 1x1 (`tt0903747:1:1`) | 1 | 1 | 0 |
| Game of Thrones 1x1 (`tt0944947:1:1`) | 9 | 7 | 2 |
| Um Sonho de Liberdade (`tt0111161`) | 10 | 7 | 3 |

### Fonte 1 — Fênix Flix proxy (`stream.fenixhub.online/ff/r/...`)

- Todas as URLs são **tokens opacos** (`/ff/r/hf_...`, `/ff/r/<token>`), mesmo
  padrão da re-análise do FenixFlix.
- As contagens batem com o `FENIXFLIX-REANALISE.md` (Matrix 12, GoT 1x1 7;
  CdD 9 aqui vs 8 lá, BB 1x1 1 aqui vs 0 lá — deriva pequena de catálogo).
- **NÃO PORTÁVEL** — mesmo veredito da linha FenixFlix da lista (§3) e do
  relatório `FENIXFLIX-REANALISE.md`: o upstream fica atrás do proxy
  próprio do autor; reutilizar as URLs seria depender do proxy dele, não
  portar uma fonte. Nada nesta análise muda esse veredito.

### Fonte 2 — biblioteca própria do Kydra (`gb.aiphotoalbum1.com`)

- **HLS direto, aberto:** URLs `http://` (não HTTPS), sem auth, sem Referer,
  sem token, sem expiração visível. Playlist 200 + segmento 200 com curl
  puro. Armazenamento Tencent COS atrás de EdgeOne/Cloudflare (headers
  `x-cos-*`, `EO-Cache-Status`); raiz do host 403; o ápice
  `aiphotoalbum1.com` não responde (000); `image.aiphotoalbum1.com` serve as
  imagens TMDB do catálogo (`/t/p/w600_and_h900_bestv2/...`).
- **Qualidade PROVADA com ffprobe nos segmentos (o 4K é real):**
  - Um Sonho de Liberdade "4K": master declara `RESOLUTION=3840x2160` +
    áudio `LANGUAGE="pt"`; segmento **HEVC 3840×2160** — 4K de verdade.
  - Matrix 1080p: **HEVC 1920×816**, AAC `language=por`.
  - Matrix 720p: **H.264 1280×544**, AAC `language=por` (rendição real,
    não o mesmo arquivo do 1080p — codec diferente).
  - Game of Thrones 1080p: master `RESOLUTION=1920x1080`, H.264 + áudio pt;
    segmento **H.264 1920×1080**.
  - Game of Thrones 720p: **HTTP 400** (variante morta).
- **Áudio PT:** rótulos `pt_stream_0`, `pt_Português`, `pt_audio_1`,
  `por_eng`, `audio_en_pt`; faixas AAC com `language=por` / `LANGUAGE="pt"`
  no master.
- **Por que NÃO é portável — o mapa título→URL só existe no backend do
  Kydra:**
  - Os IDs são opacos e **não deriváveis de TMDB/IMDb**: filme
    `/movie/4079384081/...` (numérico); série
    `/series/F5A72968E25A4174A15447E619F220C4/season/1/episode/1/...` (hex
    32, formato MD5); Shawshank `/pirate/100788ee706be966df0c82a968531417/...`
    (hex 32). Testados como MD5 de título, slug, IMDb id e TMDB id —
    **nenhum bate**.
  - O layout do path **varia por título**: `/movie/<num>/1080p/vtinv/...`,
    `/series/<md5>/season/<s>/episode/<e>/720p/por_eng/1080p/hls/...`,
    `/pirate/<md5>/2160p/...` — não dá p/ construir a URL a partir do id.
  - A única resolução pública é pelos **próprios endpoints do addon**:
    a busca de catálogo (`/catalog/movie/kydra-search/search=Matrix.json`
    → 200) devolve `id: "kydra1:4079384081"` (o mesmo número da URL de
    stream), e o endpoint de stream devolve as URLs prontas. Chamar esses
    endpoints a partir do King Cine seria **encadear outro addon**, não
    portar uma fonte — mesma regra que fecha o FenixFlix.
  - Não existe site, índice público ou repo da biblioteca: ápice 000, sem
    menções na web ao domínio fora dos resultados do addon.
- **Veredito: NÃO PORTÁVEL como fonte independente.** Reabertura: se um
  dia aparecer um índice público mapeando TMDB → IDs da biblioteca, a
  análise pode ser reaberta — nota, não pendência.

## O que o Davi pode fazer

- **Usar o Kydra como está** — instalar o addon ao lado do King Cine. Não
  é um port, mas a qualidade é boa (ele já testou) e o 4K é real, provado
  acima. Nada muda no King Cine por causa desta análise.

## Desenho do port

- Nenhum — nada portável. Não implementado, nada a desenhar.

## Prova que falta

- Nenhuma muda o veredito: o FenixFlix já está fechado pelo proxy próprio,
  e a biblioteca do Kydra é privada sem índice público. O teste no celular
  do Davi (addon funciona, qualidade boa) já foi feito — ele confirma que o
  addon presta, não que a fonte seja portável.

## Adendo (2026-12-09) — origem das fontes: Zapp TV

- O Davi descobriu o motivo do Kydra usar o Fênix e mandou um print do
  Discord (#geral, 2026-12-09 15:58–16:01). **Fato do print:** o FENIX
  (autor do Fênix Flix) confrontou o Kdss (dono do Kydra) — "vc sabe esta
  usando o meu addon" — e, ao ver a URL `https://stream.fenixhub.online/`
  copiada dos filmes do Kydra, respondeu "cara se for isso ta de boa, pode
  deixa" (autorizou manter).
- **Relato do Kdss (via Davi):** ele pegou as duas fontes do app Zapp TV
  ("zapp tv, um app que eu achei"); o Zapp TV está usando as fontes do
  Fênix atualmente.
- A cadeia de proveniência passa a ser: **Fênix Flix → Zapp TV → Kydra**.
- **Não verificado de forma independente:** que a biblioteca
  `gb.aiphotoalbum1.com` também tenha vindo do Zapp TV — isso é relato do
  Kdss, não verificação nossa. O que foi verificado é que as URLs do Kydra
  apontam p/ o proxy do Fênix (esta análise) e que o autor do Fênix
  reconheceu as URLs como dele (o print).
- **Linha do tempo honesta sobre o Zapp TV:** a análise de 2026-11-16
  (`zapptv-analysis.md`, APK v1.1.8) NÃO achou URLs do Fênix no APK — o uso
  do Fênix pelo Zapp TV é atual (dez/2026, segundo o Kdss); pode ser versão
  mais nova do app ou caminho de VOD não coberto na análise de 11-16. A
  análise antiga não prova nem desmente o relato.
- **Veredito NÃO muda:** continua nada portável.

## Adendo — novas fontes no addon (2026-12-10)

O stream de Matrix (`tt0133093`) agora traz **21 entradas** — na análise
de 2026-12-09 eram 12, só Fênix + biblioteca. As fontes novas, vistas ao
vivo em 2026-12-10:
- **fastcine** (`addon.fastcine.cc/p/...`, rótulo "Ligeirinho") — o
  proxy do FastCine, já fechado como fonte (upstream oculto atrás do
  proxy do autor).
- **Painéis Xtream** (rótulo "Bike", vários hosts) — URLs Xtream com
  usuário/senha embutidos (valores não reproduzidos aqui): **barrados
  pela regra dura**, mesmo caso do meuvod/BxStream.
- **ZapZap** (`gb.aiphotoalbum1.com/movie/{resId}/{q}/vtinv/{q}/pt_stream_0.m3u8`)
  — a biblioteca do Kydra servida por URL direta no CDN, sem token.
  Padrão provado ao vivo da VM p/ Matrix 1080p (200, HLS válido, 2045
  segmentos, áudio AAC `por`). O `resId` é o da busca aberta do ZappTV.
  Ver adendo no `ZAPPTV-REANALISE.md` (padrão direto + inversão por
  `poster_path` do TMDB + tag por item como trava).

Veredito não muda (nada portável do Kydra em si), mas a origem das
fontes ficou mais completa: Fênix (proxy fechado) + biblioteca (CDN
direto, tag por item) + fastcine (proxy fechado) + painéis Xtream
(credencial embutida, barrados).

## Adendo 2026-12-10 17:04 — v1.7.1: as "novas fontes"

O Davi avisou que o Kydra atualizou e pediu p/ conferir. Resultado:
**o site NÃO mudou; o addon subiu de v1.5.1 p/ v1.7.1** e as
novidades estão nele.

### Site (Vercel) — igual

- Aviso continua "APIs estão passando por atualizações!"
  (urgent, top-center, tema natal).
- `/api/sources` idêntico: fenixflix primária, fastcine,
  zapptv, mesmos endpoints, nada desativado.
- Resolves idênticos: Matrix `vtinv`, Duna 2 `baida` (mesmo
  hash), Shawshank continua 404, Fênix continua erro, fastcine
  continua proxy opaco (token novo, mesmo padrão). Build do
  frontend com os mesmos hashes de chunk.

### Addon (Render) — v1.7.1

Manifest: id `community.kydra.addon`, versão **1.7.1**,
descrição agora inclui "📺 CANAIS AO VIVO", tipos
`['movie', 'series', 'tv']`, catálogo novo `('tv', 'kydra-tv',
'Canais ao vivo')`, `idPrefixes` com `kydratv:` a mais.

### TV ao vivo — 200 canais, mas BARREADO

Catálogo `kydra-tv` tem 200 canais: Globo SP, Record, SBT,
CNN Brasil, Cultura, ESPN 1–6, Premiere 1–7, SporTV 1–3,
Telecine, HBO e mais (vários com duplicata "²").

O stream de TV vem pelo proxy do próprio addon:
`/hls/<token>`, onde o token é base64 de `{"u": <upstream>}` +
assinatura. O upstream é um painel **Xtream** (`zuply.top:80`)
com usuário e senha embutidos na URL, no formato clássico
`host:porta/usuário/senha/id.m3u8`. **BARREADO pela regra dura**
(mesmo caso meuvod/Fidalgo): credencial embutida de terceiros.
Os pôsteres do catálogo também vêm do mesmo painel. A rota de
TV via Kydra está fechada; o plano aberto/FAST continua sendo
o único caminho de TV, pendente do go do Davi.

### Veyra ("Dexter") — biblioteca privada, assinada

Nos filmes, o addon agora serve `veyra.shardweb.app` com o
rótulo "🔪 Dexter 🔪". A URL é
`/movie/{tmdb}.{x}.{y}.mp4.{ts}.{token}` e dá **302** p/ uma
URL presigned do Cloudflare R2 (bucket `cinevods`, caminho
`filmes/{tmdb}.mp4`, expiração 5 h, `filename` com o título).
O serviço se apresenta como "Veyra para Stremio e Nuvio"
(v1.18.0). O caminho do arquivo é previsível (por TMDB id),
mas o acesso exige assinatura gerada no backend dele — é
biblioteca privada com URL assinada por request. **Não
portável** (mesmo padrão da biblioteca do próprio Kydra).
A URL assinada NÃO vai p/ este relatório (é URL com token).

### Carnaval e embedplayer2 — assinados, não portáveis

- "🎭 Carnaval 🎭": HLS em `image1.floncb.com` /
  `image1.hwxcvn.com` com `auth_key` — URL assinada de CDN.
  **Não portável.**
- embedplayer2: URL com `md5` + `expires` — assinada por
  título. **Não portável** (e já estava fechado p/ o King Cine:
  sem índice).
- fastcine e ZapZap: iguais a antes (proxy opaco; `vtinv`/
  `baida`).

### Veredito

As "novas fontes" são todas serviços de terceiros com URL
assinada por request, ou um painel Xtream com credencial
embutida. **Nada vira provider do King Cine.** A Veyra como
serviço próprio poderia ser analisada à parte se o Davi
quiser, mas o modelo dela (R2 privado + URL assinada) já cai
na regra. O que fica: o mapa das fontes do addon v1.7.1 e a
confirmação de que a TV dele é Xtream com credencial.
