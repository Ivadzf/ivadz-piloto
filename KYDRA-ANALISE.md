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
