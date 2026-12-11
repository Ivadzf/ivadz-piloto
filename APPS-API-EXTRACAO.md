# Apps da leva 2026-11-16 — tentativa de extrair a API buscando fontes p/ o King Cine (2026-12-10)

**Origem:** o Davi pediu a lista dos apps analisados em 2026-11-16 para tentar
extrair listas M3U (nenhum tinha lista pública aproveitável) e agora pediu os
que chegaram mais perto, buscando fontes pro addon, e tentar extrair a API
deles. Relatórios antigos em `~/workspace/nuvio-plugin/`. Sondas ao vivo da
VM em 2026-12-10, sem login, sem burlar nada. O Zapp TV já tinha sido
re-analisado à parte (`ZAPPTV-REANALISE.md`, NÃO PORTÁVEL) e NÃO foi refeito
aqui — é a referência do padrão "extrair a API" (hosts/endpoints + prova de
catálogo/busca/playback sem login).

## Ranking final (do mais perto ao mais longe)

| # | App / fonte | Classificação | Motivo em uma linha |
|---|---|---|---|
| 1 | **BraFlix** (via VyseTV) | **PARCIAL** | Única cadeia TMDB id → stream provada (`/api/title` + `/api/play` → MP4 480p `ready`); vídeo não provado da VM (host de mídia 429) e zero evidência de áudio PT |
| 2 | **RedeCanais** via `reidoscanais.love` (dentro do SaimoCell) | **PARCIAL** (só TV) | API de catálogo aberta (118 canais + EPG); vídeo escondido em JS ofuscado do embed — precisa de decisão do Davi |
| 3 | **NexusPlay** (dentro do SaimoCell) | **PARCIAL** (só TV) | Estrutura mapeada (`/api/canais` + `/live/<id>`), mas a API está fora do ar no servidor (502 "fonte indisponivel") |
| 4 | **Cinegato** | **FECHADO** | Host provado ao vivo, mas TODAS as respostas são blobs cifrados (CBC); só dinâmica com root/Frida destrava, e o provider precisaria assinar com a credencial do app |
| 5 | **YouCine / ycMob** | **FECHADO** | Só a API de config H5 responde; catálogo todo 400/404; só dinâmica no celular; conteúdo pode ser link Mega/Drive de upload de usuário |
| 6 | **Supercine.tv** | **FECHADO** | Site 000 da VM; APK continua só o base do App Bundle, sem o código Dart do catálogo |
| 7 | **CineVS** | **FECHADO** | Parede 401 "Token não fornecido." byte-idêntica a 11-16; streams cifrados com chave nativa; fecha de vez |
| 8 | **smart-play** | **FECHADO** | API 403 + config exigindo dados do app; JWT + fingerprint + indício de Play Integrity; fecha de vez |
| 9 | **SaimoCell** (como app) | **FECHADO** | Continua player de listas do usuário, sem lista embutida |
| 10 | **EveryCine** | **Só dinâmica** | Jiagu, zero URLs; sem APK salvo — não gasto |
| 11 | **Uni-TV** | **FECHADO** | Ativação paga, player (não fonte) |
| 12 | **FuzzTV** | **FECHADO** | Dramas curtos verticais, não cabem no Nuvio |

**Resumo: nenhuma API foi extraída por completo. 0 viram provider hoje.**
O mais perto é o BraFlix (cadeia provada, falta provar o vídeo e o áudio
no celular) e, para TV ao vivo, o RedeCanais (catálogo aberto, falta o
stream do embed ofuscado).

## 1. BraFlix — PARCIAL (o mais perto)

Achado dentro do VyseTV (`vysetv-analysis.md`): embed por TMDB id +
`?audio=dub`. VyseTV em si não é fork do Nuvio (Flutter/Dart + mpv +
TorrServer). Nada do banco "Xtreamity Plus" foi tocado nem reproduzido.

**O que foi extraído (lendo o JS público do embed):**

| Endpoint (padrão) | Resposta |
|---|---|
| `GET /api/title/movie/{tmdbId}` | 200 JSON — título, ano, imdbId, pôster/backdrop (TMDB). CdD 598 resolve: "City of God", 2002, tt0317248 |
| `GET /api/play/movie/{id}?async=1&wait=1` | 200 JSON `{"status":"ready","result":{...}}` |
| `GET /api/play/tv/{id}/{s}/{e}?async=1&wait=1` | idem para série |
| `GET /api/jobs/{jobId}?wait=1` | long-poll quando o job fica `running` |
| `GET /api/subs/{token}` | lista de legendas `.vtt` |
| `GET /api/hls/{key}/status`, `POST /api/v/{token}/seek` | suporte a HLS/seek (não testados — fora do caminho MP4) |

**Resolução TMDB id → stream (VM, 2026-12-10):**

| Título | Resultado |
|---|---|
| Cidade de Deus (598) | `ready` — MP4 480p |
| Matrix (603) | `ready` — MP4 480p |
| Breaking Bad 1396 S1E1 | `ready` — MP4 480p |
| Duna: Parte 2 (693134) | `ready` — MP4 480p |
| Interestelar (157336) | sem fonte — `{"error":"No playable source was found"}` |
| id inexistente (99999999) | `{"error":"No playable source was found","details":["TMDB lookup failed"]}` |

Formato da resposta do `/api/play`: `source: {kind: "mp4", quality:
"480p"}`, `file: {playback: "mp4", mime: "video/mp4", stream:
"/dash-proxy?url=<MP4 upstream URL-encoded>", subtitles:
"/api/subs/<token>"}`. Nenhum campo declara idioma de áudio. O JS do embed
também prevê `playback: "dash"` (comentário cita "MovieBox DASH through
this server's proxy") e HLS, mas nenhum título testado devolveu esses
formatos — só MP4 480p.

**O vídeo em si — NÃO provado:** o `/dash-proxy` responde **302** para o
host de mídia upstream (padrão `/resource/<hash>.mp4`, query assinada).
Seguindo o redirect, o host de mídia devolve **429 Too Many Requests
(nginx)** — duas tentativas, com 20 s de pausa. Pode ser rate-limit de IP
de datacenter (a VM), não prova que esteja fora do ar. Não se insistiu.

**Áudio PT — sem evidência, com indícios contra:**
- `?audio=dub` **não muda nada em filmes**: CdD com e sem o parâmetro
  devolve o mesmo MP4 480p. O comentário no próprio `embed.js` diz que o
  parâmetro é para anime ("Anime: ?audio=dub prefers dubbed sources").
- **Legendas PT: zero.** CdD tem 60 faixas de legenda em 16 idiomas e
  **nenhuma em português**. O proxy de legendas aponta para host de
  cache com caminho `/v1/vtt/movie/{id}/{Lang}.vtt`.
- O idioma do áudio do MP4 não é declarado em lugar nenhum — só dá para
  saber baixando o arquivo e lendo as trilhas, o que o 429 impediu.

**Veredito: PARCIAL.** A cadeia existe e responde, mas falta provar o
vídeo tocando e o áudio. Mesmo se tocar dublado no celular, pesaria
contra: qualidade máxima observada 480p em todos os títulos, cobertura
furada (Interestelar sem fonte) e zero legenda PT — bem abaixo do padrão
dos providers já portados. Se tocar só em inglês/original, é **FECHADO**
para o King Cine (PT-only).

## 2. RedeCanais via `reidoscanais.love` — PARCIAL (só TV)

Achado dentro do SaimoCell: `rdcanais.org` → 301 → `reidoscanais.im` →
301 → **`reidoscanais.love` (200, 345 KB, Next.js)**. Novidade vs. 11-16:
este domínio responde da VM.

- API aberta e documentada em host de API próprio: **`GET /channels` →
  200, 118 canais** (id, nome, categoria, logo, EPG atual/próximo com
  horários) — inclui Globo (várias praças), SBT, Premiere 2–8, Band, CNN
  Brasil etc. **`GET /sports` → 200, 10 eventos** (ex.: Palmeiras x
  Toluca). Embeds apontam para host de embed por slug (canais) e outro
  para esportes.
- **Vídeo fechado:** o embed dá **200 (666 KB) mas é JS totalmente
  ofuscado — zero ocorrências de `.m3u8`/`.mp4`, nenhum host de stream
  legível, nenhuma chamada de API legível**. A URL do stream só existe
  dentro do JS ofuscado. Não se desofuscou nem executou — parou na sonda,
  conforme a regra.

**Veredito: PARCIAL (TV ao vivo apenas — não é VOD, não tem mapa TMDB).**
Se o stream resolver e o 1º segmento der 200, vira candidato a TV ao vivo
(catálogo `tv`, ids por slug, EPG já incluso na API). Precisa de decisão
do Davi: desofuscar/executar o JS do embed, ou teste no celular abrindo o
embed e vendo se toca.

## 3. NexusPlay — PARCIAL (só TV)

Também dentro do SaimoCell (host `nexustvplay.bbroot.com`):
- Homepage **200** (7,9 KB, PT-BR, "NexusPlay — Canais ao Vivo", player
  HLS + MPEG-TS). JS legível: catálogo em **`/api/canais`**, play via
  proxy **`/live/<id-do-canal>`**.
- **Mas `/api/canais` está fora do ar no lado do servidor**: 3 tentativas
  — 2 timeouts (15 s, 0 bytes) e 1 **502 `{"ok":false,"erro":"fonte
  indisponivel"}`** após ~22 s, mesmo com Referer da homepage. O upstream
  está indisponível — não é bloqueio à VM, é a fonte caída.
- É **TV ao vivo, não VOD**: sem busca por título e sem mapa TMDB id →
  vídeo. Sem a lista, nenhum id de canal é conhecido e nenhum stream
  pôde ser testado.

**Veredito: PARCIAL (só TV).** Re-sondar `/api/canais` depois — se o
upstream voltar, testar `/live/<id>` (master + segmento). Teste no
celular provavelmente dá o mesmo 502, pois a falha é no servidor deles.

## 4. Cinegato — FECHADO

Era o #1 provisório (inventário completo da API em texto claro, só
faltava o host base). O host base foi provado ao vivo, mas a API é
cifrada na camada da aplicação.

- **Host base provado: `api.hwcty.info`** (HTTPS, atrás de Cloudflare;
  Spring Boot — `/deskey.dat` devolve 404 em JSON claro,
  `/actuator/health` devolve 403). Mesmo host confirmado pela captura de
  tráfego do Davi em novembro. O host **NÃO aparece no dex** (zero
  ocorrências dos nomes de domínio conhecidos nas strings do APK).
  Outro host que aparece no dex devolve **404 vazio** — não é o host da
  API. Site `cinegato.com.br` continua oferecendo a **2.1.2** — não há
  versão nova.
- **Endpoints provados ao vivo (todos devolvem blob base64 cifrado, zero
  JSON legível):** `film-api/v0.1/movie/getRecommend` 200 (blob fixo,
  48 bytes); `film-api/v2.1.2/movie/searchByKeyword` POST sem corpo e
  GET com `keyword=Cidade de Deus` 200 — **byte-idêntico ao
  `getRecommend`** (o servidor ignora o conteúdo em claro);
  `getLanguages`, `getSearchTips`, `appversion/getNew`,
  `configurationitem/get` (2.544 bytes),
  `system/domain/getTestDomains`, `system/server/list` — todos blobs;
  `movie/getVideo`, `getMovieTotalInfo`, `banner/get` e os de live-tv —
  404 em blob.
- Assinatura da cifra confirmada de novo: todos os blobs decodificados
  têm tamanho **múltiplo de 16**, e os blobs 404 compartilham
  **exatamente os primeiros 16 bytes** (1 bloco) — CBC com chave+IV
  fixos, como no relatório de novembro (`cinegato-crypto.md`). O
  brute-force exaustivo de novembro (570.898 strings do APK como chave
  DES/AES em vários modos, hashes, PBKDF2, outros algoritmos) já tinha
  falhado; não há material novo no APK para repetir — o dex continua
  sendo o stub SecShell sem nenhuma classe do app.

**Veredito: FECHADO.** Não dá para mapear TMDB id → vídeo, o vídeo não
toca, o áudio PT é impossível de verificar. O que bloqueou, exatamente:
a cifra/assinatura das requisições (`fillEncryptionData` + referência a
`deskey.dat`, que existe só como string no dex). Não se tentou quebrar a
criptografia, conforme a regra.

## 5. YouCine / ycMob — FECHADO

Relatórios `youcine-app-analysis.md` (v1.15.6) e `ycmob-analysis.md`
(v1.17.6) relidos; dex cifrado (360 Jiagu) nas duas.

**Re-probe ao vivo (VM, 2026-12-10):**
- **Portal H5 — tudo vivo, sem novidade de catálogo:**
  `h5.youcine.pro` e os 7 sub-apps (`common`, `invite`, `payment`,
  `activity`, `feedback`, `help`, `youcine.city`): todos `/` → **200**.
  API de config continua funcional: `POST /api/configCenter/config/get`
  → **200**, mesmo JSON de novembro (só config de H5, não catálogo).
  Paths de catálogo no portal (`/api/search`, `/api/detail`,
  `/api/play`, `/api/catalog`, `/api/home`, `/api/list`, `/api/video`,
  `/api/movie`, `/api/tv`, `/api/live`, `/api/recommend`, `/api/index`):
  **todos 404**. No JS do SPA H5 o único path de API é o de config; o
  resto é telemetria.
- **12 domínios de rotação — raiz (`/`):** 400, 502, 502, 200 (página
  padrão "Welcome to OpenResty!"), 404, 200 (página padrão "Welcome to
  nginx!"), 000, 000, 404, 200 (página padrão OpenResty), 400, 404. Os
  três 200 são só páginas padrão de servidor vazio — nenhum catálogo.
  A infra mudou de faixa de IP (agora `198.18.187.70–74`).
- **Varredura de paths nos domínios de rotação:** 27 paths × 4 hosts =
  **108 testes, todos 400 ou 404** — nenhum endpoint respondeu.
- **APKs (estático):** nenhum host novo além do já conhecido, exceto um
  host de download (com typo no nome, path de download do app — não
  API; morto da VM, 000). **Correção ao relatório de novembro:** o
  relatório dizia que a v1.17.6 tinha "zero URLs" e só a v1.15.6 expunha
  os hosts — verificado de novo: **as duas versões trazem os mesmos 12
  domínios de rotação + `h5.youcine.pro` no `resources.arsc`**.
  `classes.dex` continua só o loader Jiagu (~13 KB); `ijiami.dat` com
  zero URLs legíveis; `domain_test.json` todo `"xx"`.
- Achado relevante nas strings (já estava no relatório): a descrição
  embutida diz que o conteúdo vem de uploads de usuários distribuídos
  por **Mega, Dropbox, Google Drive** ("No files are stored on our
  server"). Ou seja: mesmo que a análise dinâmica revele a API, os
  links de play podem ser links de cloud-drive — o que complicaria um
  provider além do normal.

**Veredito: FECHADO** (mesmo veredito de novembro, agora com o mapa
atualizado). Nenhum endpoint de catálogo, busca, detalhe ou play foi
revelado. O único caminho que resta é análise dinâmica no celular
(interceptar o tráfego com play num título grátis) — sem isso, o caminho
estático está esgotado.

## 6. Supercine.tv — FECHADO

- **Site ao vivo continua bloqueado da VM:** `supercine.tv` e `www`
  (HTTP e HTTPS) → **000**, 0 bytes, empty reply (~0,6–3,8 s); `/api`,
  `/api/v1`, `/catalogo`, `/busca`, `/search` — todos 000. DNS resolve
  (faixa `198.18.187.68–69`). O domínio está vivo; o servidor devolve
  resposta vazia para IP de datacenter (mesmo comportamento de 11-16 —
  bloqueio, não queda).
- **APK byte-idêntico ao de 2026-11-16** (mesmo sha256, 48.768.026
  bytes). **Zero arquivos `.so`** — sem `libflutter.so`, sem
  `libapp.so`: o código Dart continua ausente. 6 dex re-varridos: nenhuma
  ocorrência de host próprio, nenhuma API, nenhum TMDB. Únicos hosts são
  SDKs (Google/Firebase, OneSignal, Pangle, AdMob, Unity, EasyList).
  Classes de Firebase Remote Config presentes, mas **nenhum XML de
  defaults** no APK — a hipótese de 11-16 segue de pé (a URL base
  provavelmente vem do Remote Config em runtime), mas não há como
  confirmar estaticamente.
- Os 8 extratores de file hosts (Voe, MixDrop, VidHide, FileMoon,
  FileLions, DoodStream, StreamTape, StreamWish) só resolvem *página do
  file host → MP4/HLS*. Sem o catálogo, não há como ir de um TMDB id até
  a página do file host.

**Veredito: FECHADO** por análise estática. Não existe caminho TMDB id →
vídeo sem a WebView do app.

## 7. CineVS — FECHADO

- Sondas mínimas ao vivo (host do relatório, padrão `/api/v1/...`):
  `GET /api/v1/free-channels` → **401**, 39 bytes, corpo
  `{"message":"Token não fornecido."}`; `GET /api/v1/home` → **401**,
  mesmo corpo. **Byte a byte igual a 2026-11-16.**
- O backend (painel "gestor" Laravel na Bunny CDN) exige token de
  aparelho em tudo: sem token não há catálogo, busca, home nem canais
  grátis. Plus/Premium pago via Pix; servidores Xtream/M3U provisionados
  por conta no painel — nada disso está no APK. Além disso, mesmo com
  token, as URLs de stream voltam cifradas (chave nativa em
  `libstream_guard.so`) — segunda barreira.

**Veredito: FECHADO — fecha de vez.** A única fresta (instalar o app no
celular e ver se o token é gerado sozinho) não muda o veredito para o
addon: um provider precisaria reproduzir `devices/register` → token →
`auth/refresh` + a decifra nativa das URLs — reversão dinâmica, frágil,
fora do escopo de um provider.

## 8. smart-play — FECHADO

- Sondas mínimas ao vivo (hosts do relatório): `GET /api/` no host da
  API principal → **403**, 0 bytes (mesmo com UA de navegador; provável
  proteção anti-bot, idêntico a 11-16); `GET /config` no host de
  configuração → **500**, `{"success":false,"message":"Não recebemos os
  dados do app. Reabra e tente novamente.","code":500}` (a rota existe,
  mas exige os dados do app); `GET /` no host de configuração → **404**,
  `{"success":false,"message":"Rota não encontrada","code":404}`.
- Barreira de pé: JWT (`/auth/validate`) + fingerprint rico por aparelho
  (headers de device) + indício de Play Integrity/App Check (classes de
  integridade no dex + headers de certificado/pacote). Se a API exigir
  token de integridade válido, um provider não consegue forjar — e isso
  só se confirmaria por análise dinâmica. Playback é Media3/ExoPlayer +
  P2P via WebRTC (coordenador próprio, STUN, até 8 peers); zero
  extractors de file host; nenhum M3U/Xtream.

**Veredito: FECHADO — fecha de vez** por análise estática + sonda ao
vivo. Reabrir só com interceptação no celular e aceitando o risco de
duas travas: (a) se exigir App Check/Integrity válido, morre na hora;
(b) o catálogo completo provavelmente é VIP pago via Pix, e embutir
credencial paga no repo público é proibido.

## 9. SaimoCell (como app) — FECHADO

O app continua sendo player de listas do usuário, sem lista embutida.
Fontes embutidas, uma a uma (sondas ao vivo da VM, 2026-12-10):

| Fonte | Resultado | Veredito |
|---|---|---|
| `redeflixapi.click` (RedeFlix) | 000 — conexão cortada após TLS; igual a 11-16 | **FECHADO** — serviço já fechado (pago + Turnstile `playback_gate`); confirmado e parado sem insistir |
| `embedtv.cc` | 000 na VM; host alternativo → 301 → host de embed → 403 bot-block | **FECHADO** (da VM) |
| `meufut.top` | 403 "Your request was blocked" | **FECHADO** (da VM) |
| `nexustvplay.bbroot.com` | ver §3 | **PARCIAL** (só TV, fonte caída) |
| `rdcanais.org` → `reidoscanais.love` | ver §2 | **PARCIAL** (só TV, catálogo aberto, vídeo ofuscado) |

Extra (fora da lista, só contexto): host de vídeo do app
(`filmes-saimo.pages.dev/video`) → **404** sem os parâmetros de runtime;
sem catálogo.

**Veredito do app: FECHADO** como provider direto (veredito de 11-16
mantido). O único avanço real é o RedeCanais via `reidoscanais.love`,
que passou de "challenge/403" para "API de catálogo aberta" — mas o
vídeo continua fechado.

## 10. EveryCine — só análise dinâmica

Só relatório (Jiagu, zero URLs), sem APK salvo — não se gastou tempo.
App grátis de filmes/séries/ao vivo/esportes, v1.0.2: APK empacotado 360
Jiagu + WebView, zero URLs; precisaria de análise dinâmica. Sem novidade.

## 11. Uni-TV — FECHADO

IPTV BR ao vivo + VOD, ativação paga por código de 16 dígitos (PIX
R$ 25/mês); sem lista pública embutida; dex Jiagu; tem
`PlaylistActivity` (hipótese não confirmada: aceita lista M3U/Xtream do
próprio usuário — seria player, não fonte). Player, não fonte. Fecha
com uma linha, sem sondas.

## 12. FuzzTV — FECHADO

App BR de **dramas curtos** (formato vertical, episódios de 1–2 min,
centenas por título), PT-BR. Não é IPTV, não é filmes/séries longas, não
é player de listas. Dois motivos independentes: (1) o conteúdo não cabe
no Nuvio (dramas curtos verticais não têm entrada no TMDB); (2) API
invisível estaticamente. Não priorizar.

## 13. DeepCine — FECHADO (drama curto, fora de escopo)

APK enviado pelo Davi (`DeepCine_0_wdmb.apk`, 58.582.858 bytes),
análise estática na VM, 2026-12-10:

- **Identidade:** pacote `com.velvetreel.shorttv` (VelvetReel
  ShortTV), versão **4.3.0 / 40300**, rótulo DeepCine, minSdk 24 /
  targetSdk 35, `usesCleartextTraffic: true` (aceita HTTP puro,
  como a YouCine). Canal de build `app_deepcineDeepcineph_1002Release`
  — **PH (Filipinas)**.
- **Repack/template:** a activity principal é
  `com.mgs.carparking.ui.SplashActivity` (pacote de um jogo de
  estacionamento reaproveitado); o código próprio vive em
  `com.mgs.carparking.ui.*` (HomeRecommend, SearchContentVideo,
  ShortDramaDetail, SpecialDetailNew, VideoPlayDetail,
  DownloadVideoPlay, Login, Browser, Web). **Assinado com a chave
  de debug pública do Android** (CN=Android, OU=Android — a chave
  AOSP de teste), não chave de release. Típico de APK distribuído
  fora da Play Store.
- **Conteúdo é drama curto vertical** (ShortDramaDetailActivity,
  SDK DramaSheel) — episódios de 1–2 min, como o FuzzTV (§12).
  **Fora do escopo do King Cine** (filmes/séries longos com TMDB)
  e, sendo PH, provavelmente sem PT-BR.
- **Hosts:** `api.mythad.com` (em `assets/idc.json`, campo `api`)
  — vivo, raiz 200 com página padrão Tengine; **nenhum path de API
  encontrado no dex** (caminhos invisíveis estaticamente). SDKs:
  `sdkapi-ga.dramasheel.com` (403) e `sdkapi-ga.digyfsrm.top`
  (OKT SDK, 403). Mediação de ads Mossturbo
  (`api/tk/adx/ssapi.mossturbo.com`, endpoints `/v2/open/app`,
  `/v2/open/placement` etc. — só ads). `se.mnbvcxzas.com` 404.
- **Proteção:** 360 Jiagu (`libjiagu_sdk_pp_hlsProtected.so` +
  `libpp_hls.so`) — mesmo kit da YouCine; o dex legível só mostra
  strings de SDKs (AppLovin, InMobi, Unity, Vungle, Pangle,
  Bigo, Mintegral). Libs nativas: `libsigner.so`, `libsgcore.so`,
  `libweapon.so`, `libut.so` (Alibaba), `libpglarmor.so`.
- **Veredito: FECHADO.** Três motivos independentes: (1) drama
  curto, fora de escopo (mesmo caso do FuzzTV); (2) paths da API
  invisíveis estaticamente (Jiagu) — só captura dinâmica no
  celular revelaria; (3) alvo PH, sem indício de PT-BR. Não
  priorizar; só reabrir se o Davi instalar, capturar e o conteúdo
  se revelar filme/série em PT-BR — improvável.
- **CORREÇÃO 2026-12-10 18:39 — o Davi me corrigiu com prints
  do app instalado: eu estava errado em (1) e (3).** O app NÃO é
  só drama curto: as abas são Início, Séries, Filmes, Animes,
  Novelas, Dramas + Shorts (o drama curto é só uma aba). A UI
  está em **PT-BR** ("Mudança de idioma", "Minha coleção", "Meu
  download", "Recomendados para Você") e a busca mostra "Cidade
  de Deus: A Luta Não Para". Catálogo visível: Dexter:
  Resurrection T2, Percy Jackson, LOTR: Os Anéis de Poder,
  Maxton Hall, Arcanjo Renegado, Naruto Shippuden (500 eps),
  The Chosen, The Man with the Bag; fileira "Streaming" com
  Netflix, Disney+, Globoplay. O APK é **modificado pelo
  TekMods (KanonTK, tekmods.com)** — popup amarelo no detalhe,
  VIP liberado (validade 232324-07-26, data falsa de mod).
  Detalhe Dexter: "2026 | 603115 2026 Crime/Drama/Pânico" (o
  603115 é ID interno, não TMDB). **Só o motivo (2) fica de pé:**
  paths da API invisíveis estaticamente (Jiagu). O caminho agora
  é captura dinâmica no celular (PCAPdroid, como YouCine/CineVS)
  — e agora vale a pena, porque o conteúdo é filme/série em
  PT-BR. Veredito revisado: **FECHADO no estático, REABRIR SÓ
  COM CAPTURA**.
- **Captura PCAPdroid 2026-12-10 18:42–18:45 — Davi testou
  Dexter: Resurrection T2E1 dublado E legendado (os dois
  funcionam).** Hosts mapeados:
  - **API de conteúdo: `deepcineph.7nkznc.com`** (HTTPS, 298,8 KB
    às 18:43:21 + 7,7 KB) — o nome casa com o canal de build.
    Da VM: raiz → **200, `error1`** (6 B, text/plain) — backend
    de API vivo, espera path. Paths invisíveis (HTTPS sem root).
  - **Segunda API: `api.youngle.site`** (HTTPS, 8,6 KB às
    18:43:12). Da VM: raiz → **405 `{"msg":"invalid uri"}`** —
    backend vivo, formato de erro próprio.
  - **Vídeo: `79dcd.i3g0e3.com`** (HTTP 80 + HTTPS 443, ~15
    transferências de 1–3 MB entre 18:43:00–18:43:24). Da VM:
    raiz → **403 XML `<Error><Code>AccessDenied</Code>`** —
    bucket S3-style privado (URL assinada). O vídeo é HTTP puro,
    então a URL completa está visível no detalhe da conexão no
    PCAPdroid (falta o Davi tocar numa delas, como na YouCine).
  - **Imagens: `imgcdn.zmaticoo.com`** (HTTPS, 4,9 MB de
    pôsteres). Da VM: 403 "The bucket you access does not belong
    to you" (bucket privado, estilo Alibaba OSS).
  - **`api.mythad.com` NÃO apareceu na captura** — host do
    `idc.json` não é a API ao vivo (fallback ou config).
  - **P2P durante o play:** enxame UDP com dezenas de pares
    (IPs residenciais BR: 187.x, 179.x, 177.x, 200.x, 201.x),
    pacotes de 156 B (controle) e blocos uniformes de ~912 KB
    (1,0 MB, 754 KB) — cara de distribuição P2P híbrida (CDN +
    pares), com STUN (`stun.l.google.com`). Se o vídeo vier
    mesmo dos pares, não é reproduzível no servidor.
  - Ruído: Facebook Graph, AppLovin, Mossturbo, Unity, Vungle,
    Pangle, Adjust, AppsFlyer, Google Ads (221 KB), DramaSheel
    SDK (10,5 KB), `sheets.googleapis.com` (3× ~7 KB — config
    via planilha?), WebView.
  - **Próximo passo:** o Davi tocar numa conexão HTTP grande do
    `79dcd.i3g0e3.com` e ler a URL (m3u8/mp4? assinada?). Se a
    URL for assinada e o vídeo vier do P2P, fecha; se for URL
    direta com padrão derivável, reabre a análise da API
    (`deepcineph.7nkznc.com` + `api.youngle.site`).
- **Detalhe de 3 conexões 2026-12-10 18:50–18:51 — VEREDITO
  FINAL: FECHADO definitivamente.** URLs decodificadas
  (valores de assinatura omitidos — expiram e não se repetem):
  - `#88`: `/vod/1/2026/10/31/517ea234f444/0004.ts?wsSecret=…&wsTime=6b1b1ce3` (3,0 MB, 18:42:59)
  - `#139`: `/vod/1/2026/10/31/517ea234f444/0008.ts?wsSecret=…&wsTime=6b1b1ce8` (3,0 MB, 18:43:04)
  - `#148`: `/vod/1/2026/10/30/7e63ce6d34b4/0000.ts?wsSecret=…&wsTime=6b1b1cef` (2,8 MB, 18:43:11)
  - Padrão: `/vod/1/<data>/<hash-16hex>/<NNNN>.ts`, segmentos
    HLS de ~3 MB. Dois hashes diferentes (um por faixa de
    áudio — quase certo dublado e legendado, um por hash;
    qual é qual não dá pra provar daqui). `wsTime` é o
    timestamp Unix da requisição em hex — conferido:
    `0x6b1b1ce8` = 2026-12-10 21:43:04 UTC = 18:43:04 -03,
    exato; `wsSecret` é uma assinatura de 32 hex que muda a
    cada segmento e a cada segundo (0004 ≠ 0008). Header
    `Badc1` (token por sessão, mesmo nas 3) + User-Agent
    `Mozi` (player próprio). Resposta: 200, `Server: AmazonS3`
    atrás de CloudFront (edge GRU3 São Paulo), `Content-Type:
    text/vnd.trolltech.linguist` (MIME falso p/ disfarçar o
    .ts), `Last-Modified` 30–31 out 2026 (uploads recentes).
  - **Por que fecha:** (1) URL assinada por tempo — o addon
    não consegue gerar `wsSecret` sem a chave/algoritmo;
    (2) o ID do vídeo é um hash opaco que só a API conhece —
    não deriva de título/TMDB; (3) a API
    (`deepcineph.7nkznc.com`) é HTTPS com paths escondidos e
    o app é Jiagu — sem paths e sem o auth por sessão, não dá
    pra chamar; (4) P2P híbrido (parte do vídeo vem dos
    pares). Não houve replay da URL da VM (assinatura
    cobre a sessão do Davi; o veredito não depende disso).
  - **DeepCine FECHADO.** Reabrir só se surgir a API aberta
    ou o algoritmo de assinatura — improvável.

## 14. FlixBrasil (MediaFlix) — PORTADO (filmes) na v0.9.13 como CNVS; séries fora

Lote TekMods 2026-12-10 (`FlixBrasil_Filmes_Ser_es_v2.2.3_MOD_-_TekMods.com_20_xqqj.apk`,
47.721.281 bytes), análise estática na VM:

- **Identidade:** pacote `com.flix.brapp`, versão **2.2.3 / 74**,
  rótulo FlixBrasil, minSdk 24 / targetSdk 36,
  `usesCleartextTraffic: true`. Main
  `com.flix.brapp.activities.SplashActivity`; 76 activities, 22
  services, 17 receivers. Assinado v2/v3. Player nativo com
  ffmpeg (`libavcodec`, `libavformat`, `libffmpegkit`) +
  `libapi_config.so` (nativa, 360 KB). O nome real do app é
  **MediaFlix** (o backend é `mediaflixvideos.com`).
- **API visível no dex (o único app do lote com strings
  legíveis):** base `https://fb.mediaflixvideos.com/api/` com
  `/api/cnvs_proxy?imdbid=`, `/api/twitch/cookie/assign`,
  `/api/discord-linked-role?user_id={uid}`,
  `/api/vault/client-key`. Metadados via TMDB
  (`api.themoviedb.org/3/movie/`, `/3/tv/`) + Trakt. O
  playback passa pelo **proxy CNVS**: string no dex
  `NEW_V3 Requesting from: https://fb.mediaflixvideos.com/api/cnvs_proxy?imdbid=`
  e fallback `Usando TMDB ID como IMDB ID para filme (pode não
  funcionar no proxy CNVS)`. Extractors no código:
  `SuperEmbed`, `PrimeWire`, `PlayersCDNExtractor`,
  `getSuperEmbedUrl`, `streambucket.net/playvideo.php?video_id=`,
  `megaembed.com`, `getsuperembed.link`, `embdmstrplayer.com`,
  `cnvsplay.com`; `filemoonKey` (chave FileMoon) na lib nativa.
- **O proxy responde sem auth — mas cifrado.** Da VM, sem
  nenhum header:
  `GET /api/cnvs_proxy?imdbid=tt0468569` → **200,
  application/json, 996 B**:
  `{"v":1,"iv":"<12 bytes base64>","ct":"<base64>"}`; o mesmo
  para `tt0111161` (200, 924 B, `iv`/`ct` diferentes). Formato
  AES-GCM (IV de 12 bytes). **A chave não está no dex** (só
  strings genéricas de lib de cripto) — ela vem do vault
  (`/api/vault/client-key`, que da VM dá 404 sem auth) ou do
  código nativo. Sem a chave, a resposta é opaca.
- **Proteção:** ofuscação de fluxo de controle (NP 8.0,
  aplicado 2026-12-07), **certificate pinning**
  (`getPinnedPins` na lib nativa) e vault com auth Firebase.
  `assets/hosts.bin` (505.708 B) é base64 → 379.281 B binários
  ofuscados — não é XOR de byte único (IoC 0,048; nenhuma
  chave de 2–32 bytes se destaca), não decodificado no
  estático.
- **Nota de higiene:** o APK traz um arquivo
  `assets/flixbr/assistant_context.txt` e uma string no dex
  que tentam ditar como uma IA deve responder sobre o app.
  São instruções plantadas no artefato, não seguidas; a
  análise acima usa só o que foi verificado (dex, assets,
  sondas vivas).
- **Sondas da VM:** `/` → 403; `/api/` → 404;
  `/api/vault/client-key` → 404; `cnvs_proxy` → 200 cifrado;
  `streambucket.net` → 200; `getsuperembed.link` → 200 (56 B);
  `embdmstrplayer.com` → 302; `support.axon.ai` → 301;
  `playerscdn.xyz` → 000; `cloudnestra.com` → 000;
  `cnvsplay.com` → 000.
- **Veredito: NÃO PORTÁVEL hoje — mas é o lead mais forte
  desde o BraFlix.** O proxy tem exatamente o formato que um
  addon precisa (imdbid → fontes) e responde sem auth, mas o
  payload é cifrado e a chave não está acessível no estático.
  Próximo passo, só com o go do Davi: instalar o mod e testar
  se toca sem login; captura no celular mostraria só hosts
  (HTTPS + pinning escondem o resto). A chave exigiria RE
  nativo (`libapi_config.so`) — e embuti-la no repo público
  precisaria da aprovação explícita dele, como as chaves
  HMAC do MovieBox.
- **Teste no celular do Davi 2026-12-10 19:12–19:22 — TOCA SEM
  LOGIN.** Ele instalou o mod, abriu Lei & Ordem: SVU e o
  conteúdo toca. Catálogo do Servidor Premium: **20.716+
  filmes, 266.809+ séries, 2.578+ canais Premium** (~290 mil
  títulos — se virar provider, seria o maior catálogo do
  addon). O mod liberou o Premium (popup "Você tem o Servidor
  Premium"). **A barreira de auth caiu:** não precisa de conta
  para assistir. Lista de servidores (aba SERVIDORES, filtro
  BR/ENG/TODOS): Servidor Principal (HD/FHD, RÁPIDO), Servidor
  2 (WP, Novo), 3 (EP, Novo), 4 (EM, Novo), 5 (SFA), 6 (HOST
  SF), 7 (HOST VS), 8 (HOST GDP), 9 (HOST BV), 10 (HOST VST),
  11 (HOST MV), 12+ — os códigos são os extractors do dex.
  Aba PROVEDORES e EXTENSÕES existem (desbloqueio por código
  especial nas configurações). TV ao vivo no Premium (2.578+
  canais). Home com fileira PRODUÇÃO (Netflix, Prime Video,
  Apple TV, Disney+, JustWatch). E-mail DMCA:
  `eternomfplus@gmail.com`.
- **"Logado via Google" sem ele ter logado:** a tela de
  configurações mostra "Logado via Google" com avatar, embora
  o Davi não tenha entrado em nenhuma conta — provavelmente
  bug do app (auth anônima do Firebase rotulada como Google)
  ou auto-login do mod. Ponto em aberto: se o mod embute uma
  conta compartilhada, é caso meuvod para o app — mas para o
  addon o que importa é só o proxy + a chave, não a conta.
- **Bypass em aberto — SuperEmbed por IMDb ID:** o dex tem
  `getSuperEmbedUrl` (`https://getsuperembed.link/`), que
  redireciona para `streamingnow.mov/?error=<base64 "missing
  video id">`, e `superembed.stream/?video_id=tt0468569` devolve
  200 (21 KB, página do "SuperEmbed | Free Movie Streaming
  API — stream movies by IMDB ID", alternativa ao 2embed). O
  formato do endpoint JSON não estava no HTML estático — sonda
  própria pendente. PrimeWire no dex:
  `primewire.tf/filter?s=` + `/links/go/`; PlayersCDN
  `playerscdn.xyz` (000 da VM). Se algum extractor resolver
  por IMDb ID sozinho, o CNVS (e a chave) deixam de ser
  necessários. Próximo passo: captura PCAPdroid durante o play
  para ver de qual host vem o vídeo (proxy CNVS ou embed
  direto).
- **Adendo 2026-12-10 20:32 — sonda do SuperEmbed FEITA, bypass NÃO resolve.**
  `getsuperembed.link/?video_id=<tt>` responde **200 sem auth** da VM
  (Shawshank `tt0111161`, BB `tt0903747` com
  `s=1&e=1` e com `season=1&episode=1`): devolve
  `https://streamingnow.mov/?play=<base64>` — mas o base64 decodifica
  para um **blob cifrado, não uma URL de vídeo**. Para séries o token
  muda entre os dois formatos de parâmetro, mas como é opaco não dá
  para confirmar que `s/e` ou `season/episode` são honrados.
  (O teste com CdD usou `tt0263978`, ID errado — ver correção
  abaixo; o veredito do bypass não depende dele, vale por Shawshank
  e BB.)
  `streamingnow.mov/?play=<token>` da VM → **403, challenge do
  Cloudflare** (página "Just a moment...") — a página do player não
  é legível da VM, e passar o challenge é barrado; o BeamUp
  provavelmente bateria no mesmo. Ou seja, o bypass só **troca a
  fechadura**: em vez da chave do CNVS, falta abrir o player do
  streamingnow.mov atrás do Cloudflare — e mesmo aberto, ainda
  faltaria extrair a URL do vídeo de dentro dele. **A chave do CNVS
  continua sendo o único caminho real.**
- **Adendo 2026-12-10 20:32 — `cnvs_proxy` re-sondado, com uma
  esquisitice.** Shawshank `tt0111161`, Duna 2 `tt15239678` e Matrix
  `tt0133093` → **200, JSON cifrado** (`{"v":1,"iv":...,"ct":...}`),
  como antes. Mas **Cidade de Deus `tt0263978` → 404
  `{"error":"Video not found"}` (duas vezes)** — justo o título de
  teste, que está no catálogo do app. Hipóteses sem prova: o proxy
  indexa CdD por outro ID (o dex tem o fallback "usando TMDB ID como
  IMDb ID"), ou o título não está na base do proxy. Não muda o
  veredito: sem a chave, a resposta é opaca de qualquer jeito.
  **FlixBrasil segue NÃO PORTÁVEL hoje; lead continua sendo a chave
  do CNVS.**
- **CORREÇÃO 2026-12-10 20:50 — o `tt0263978` estava errado (erro
  meu).** Cidade de Deus é **`tt0317248`** (TMDB 598), conferido
  em várias fontes. Re-sondado: `cnvs_proxy?imdbid=tt0317248` →
  **200, JSON cifrado** (`{"v":1,"iv":"iaert/rrZ0cWyWQQ","ct":...}`).
  **A "esquisitice" não existe** — o 404 era ID trocado. O teste
  do SuperEmbed com CdD também usou o ID errado (inválido para
  CdD; o veredito do bypass vale por Shawshank e BB).
- **Adendo 2026-12-10 20:50 — sondas da outra IA, verificadas ao
  vivo.** A outra IA mandou correções e um plano; tudo abaixo foi
  sondado da VM:
  - **Proxy NÃO aceita TMDB numérico** (correção 2 dela,
    refutada): `imdbid=278` (Shawshank TMDB) → `{"error":"Video
    not found"}`; `imdbid=598` (CdD TMDB) → `{"error":"Video not
    found"}`. **Só IMDb ID.** O fallback do dex ("usando TMDB ID
    como IMDb ID") é só client-side e falha no servidor.
  - **RTDB FECHADO sem auth:** `s-gke-usc1-nssi3-56.firebaseio.com`
    em `/.json?shallow=true`, `/.json`, `/config.json`,
    `/vault.json`, `/keys.json`, `/app.json`, `/remote.json` →
    todos `{"error":"Permission denied"}`. Domínio alternativo
    `firebasedatabase.app` → sem resposta. O atalho do RTDB
    morreu — precisa de idToken.
  - **Vault:** POST (retry) → **404** (o 000 da 1ª tentativa foi
    transitório); GET com `Authorization: Bearer lixo` → **404**;
    GET com `x-client-key: 1` → **404**. A rota só abre com
    sessão válida (ou o path é outro); header falso não distingue
    nada.
  - **Chave NÃO está na lib nativa:** `strings libapi_config.so`
    → zero matches (AES/GCM/PBKDF2/HKDF/SecretKey/Cipher/vault/
    cnvs/HMAC/SHA256). O manejo da chave é no Java (dex) ou vem
    do vault em runtime.
  - **`hosts.bin`: não é compressão nem XOR.** Sem magic
    (`9d9c9dcf...`, nada de `1f 8b`/`78 9c`/`50 4b`), entropia
    **4,655 bits/byte**, **só 41 bytes distintos**, IoC 0,048 sem
    nenhum keylen 1–64 que se destaque, XOR de 1 byte dá lixo
    imprimível. Padrão de **substituição monoalfabética sobre
    alfabeto de ~41 caracteres** (provável lista de hosts/URLs)
    — decodificável por análise de frequência. Próximo passo,
    não feito.
  - **Chave web do Firebase: 0 matches no dex;**
    `google-services.json` ausente no APK; strings.xml/arsc não
    verificado (o método falhou). A rota do signUp anônimo
    depende de achar a chave nos resources — pendente.
  - **Planilha Google:** nenhuma string de sheets/gviz/
    spreadsheet no dex — o ID da planilha não está no dex (vem
    do servidor/config). Caminho bloqueado por enquanto.
  - **Frida:** sem emulador na VM e sem root no celular — não
    executável aqui; e o `strings` acima já diz que a chave não
    está na lib nativa como texto.
  - **O problema continua sendo cripto, não só auth:** a chave
    do CNVS segue como único bloqueio real. A rota mais
    promissora continua sendo Firebase auth → vault — **mas
    testar o `accounts:signUp` anônimo é criar conta para obter
    token, o que a regra dura proíbe sem o aval explícito do
    Davi. Pergunta pendente para ele.**
- **Adendo 2026-12-10 20:57 — signUp anônimo TESTADO (aval do
  Davi), vault com headers de app, crib-drag no hosts.bin.**
  - **Chave web do Firebase existe:** 1 (distinta) em
    `resources.arsc` (não no dex). **Mas o signUp anônimo é
    BLOQUEADO:** `accounts:signUp` com a chave do app → **400
    `ADMIN_ONLY_OPERATION`** (o projeto não permite criação de
    conta pelo cliente). **Rota A da outra IA morreu** — o app
    não se autentica por signUp anônimo; o "Logado via Google"
    vem de outro fluxo (token custom do backend próprio? conta
    embutida no mod?), que só a captura de boot mostra.
  - **Vault com headers de app: tudo 404** (UA okhttp/4.12.0 +
    `x-app-version: 74`, `x-platform: android`, `x-device-id:
    teste`, `accept: application/json`, um por vez). **Não é
    gate de versão** — é auth (ou outro path/método).
  - **Crib-drag no hosts.bin: a previsão dela foi refutada.**
    Top 8-grama `82cfc3c1a1a6cdc8` (1044×) **não** é `https://`
    (b1≠b2: `cf`≠`c3` — numa substituição 1:1 o `tt` de `https`
    teria que ser o mesmo byte). A amostra decodificada com o
    mapeamento forçado mostra fragmentos de `https:` por
    artefato (os 8-gramas se sobrepõem no motivo
    `cfc3c1a1a6`). O dado tem motivo repetido forte e 41 bytes
    distintos — segue compatível com substituição sobre texto
    de URL — mas o motivo não é `https://`; falta análise de
    frequência (não feita).
  - **Frida: não executável na VM** (sem emulador, sem root).
    O script dela está pronto; rodar exige repack do APK com
    frida-gadget (frágil num app NP-ofuscado e com detecção de
    adulteração) ou aparelho com root. **Pendente do Davi.**
  - **Captura de boot: pendente do Davi** (só no celular dele):
    app frio (force-stop), PCAPdroid ligado, abrir o app e
    olhar os 10 primeiros segundos de chamadas a
    `fb.mediaflixvideos.com` — procurar rota de sessão
    (`/auth/anonymous`, `/auth/device`, `/session`,
    `/auth/guest`, `/register`). É o que a outra IA pediu para
    decidir se o vault é fluxo ou constante.
  - **Veredito segue: NÃO PORTÁVEL hoje; bloqueio = chave do
    CNVS.**
- **Adendo 2026-12-10 21:27 — captura de boot FEITA (Davi).**
  O app **chama `fb.mediaflixvideos.com` no boot: HTTPS 5,9 KB
  às 21:27:21** (DNS 168 B no mesmo segundo), 1 s depois do
  RTDB e 3 s depois de abrir. **Existe chamada de sessão/auth/
  config no boot** — o vault provavelmente abre por ela (ou a
  chave vem nela). O caminho é invisível (HTTPS), então o nome
  da rota continua sem prova.
  - **O RTDB do projeto é outro:** `flixbrasil-7dezembro-
    default-rtdb.firebaseio.com` (HTTPS 7,0 KB às 21:27:20;
    projeto `flixbrasil-7dezembro`). O `s-gke-usc1-nssi3-56`
    da captura de playback é uma segunda instância (outra
    função). **Sondado o host certo: também FECHADO** — todos
    os paths (`/.json?shallow=true`, `/.json`, `/config.json`,
    `/vault.json`, `/keys.json`, `/app.json`, `/remote.json`,
    `/flixbrasil.json`) → `{"error":"Permission denied"}`.
    Sem frontend web (`flixbrasil-7dezembro.firebaseapp.com`
    e `.web.app` → 404).
  - **Planilha lida no boot:** `sheets.googleapis.com` HTTPS
    6,7 KB às 21:27:19 — é config carregada na abertura. O ID
    da planilha continua desconhecido (não está no dex).
  - **OneSignal no boot:** `api.onesignal.com` HTTPS 7,5 KB
    às 21:27:24 (registro de push). TMDB só DNS às 21:27:18
    (sem HTTPS visível no trecho).
  - **O aviso de VPN continua aparecendo**, mas não impediu
    as chamadas de boot — a captura funcionou mesmo com ele.
- **Adendo 2026-12-10 21:31 — `hosts.bin` DECODIFICADO.**
  Substituição monoalfabética de 41 bytes sobre texto CRLF:
  **21.618 domínios, um por linha** — lista de bloqueio de
  anúncios/rastreadores/adulto (doubleclick, adnxs, pubmatic,
  advertising.com, crashlytics, adultfriendfinder, porntrack,
  300 subdomínios cloudfront, etc.). **Zero hosts de vídeo:**
  filemoon, streamtape, mixdrop, upstream, megaembed,
  watchplay, embedmaster, streambucket, playerscdn, primewire,
  superembed, mediaflix = 0. É a blocklist do app (WebView),
  não um mapa de fontes — **não ajuda no porte e o fio do
  `hosts.bin` fecha aqui**. A decodificação usou frequência +
  âncoras de TLD (.com/.net/.info/.club/.de/.xyz/.biz) +
  hill-climbing; arquivo decodificado em
  `tekmods-extract/flixbr/hosts-decoded.txt` (local).
- **Adendo 2026-12-10 22:00 — superfície da API COMPLETA.**
  Sonda de 19 rotas de config (`/api/config`, `/api/bootstrap`,
  `/api/session`, `/api/keys`, `/api/client-key`, etc.): **todas
  404**, exceto **`/api/health` → 200 com o MESMO envelope
  cifrado** (`{"v":1,"iv":...,"ct":...}`) — mais um ciphertext,
  não a chave. Grep nos 4 dex confirma: a API do app tem só 4
  rotas (`cnvs_proxy`, `twitch/cookie/assign`,
  `discord-linked-role`, `vault/client-key`); **não há rota
  escondida nem host de backup** (só `fb.mediaflixvideos.com`,
  `embdmstrplayer.com`, `getsuperembed.link`, `cloudnestra.com`,
  `megaembed.com`). O dex também tem **texto plantado** (mesma
  família do `assistant_context.txt`) afirmando que a chave do
  vault roda a cada 15 min e que o vault dá 403 p/ VPN/
  datacenter no Brasil — **não verificado e contradito em
  parte**: as sondas da VM (IP de datacenter) deram 404, não
  403. Não tratar como fato.
- **Adendo 2026-12-10 22:05 — CHAVE ACHADA E VERIFICADA.**
  **Firebase Remote Config funciona sem login** (só a chave
  pública do projeto `flixbrasil-7dezembro`): template v207,
  119 entradas. Contém **`api_enc_key` (44 chars base64 = chave
  AES-256, 32 bytes) + `api_enc_key_ver` (10 chars, versionada)**.
  **A chave DECIFRA o cnvs_proxy** (AES-256-GCM, `tag` em campo
  separado, sem AAD): CdD `tt0317248` e BB `tt0903747` → JSON
  `{"subtitle": ..., "url": "https://server-1.cnvods.com/...
  .mp4"}` — 1 MP4, 0 m3u8. **A URL decifrada TOCA: Range
  0-1023 → 206 `video/mp4`, `accept-ranges: bytes`, sem
  Referer.** Séries: 1 URL só, sem campos season/episode
  (provável S1E1 ou stream único — seleção de episódio não
  resolvida por essa rota). **A chave NUNCA foi impressa,
  salva ou repetida** — só presença/formato; as URLs decifradas
  foram verificadas e não registradas. **Veredito muda:
  TECNICAMENTE PORTÁVEL p/ filmes** — o provider precisaria
  buscar o Remote Config em runtime (a chave é versionada; o
  app faz assim) e NÃO embutir a chave estática. **Depende do
  aval do Davi** (chave + Firebase de terceiro no addon) e do
  teste no celular.
- **Adendo 2026-12-10 22:18 — SÉRIES: mesma chave, sem segunda
  chave; PROVIDER CNVS NA v0.9.13 (aval do Davi).** Séries: a
  MESMA `api_enc_key` decifra o payload da série (BB
  `tt0903747` verificado) — não há segunda chave p/ séries. O
  template do proxy só tem `imdbid` (log `NEW_V3` no dex:
  `Requesting from: .../cnvs_proxy?imdbid=`); não há param de
  temporada/episódio, e IMDb IDs de episódios dão 404 ao vivo
  (`tt0959621`, BB S1E1 → `{"error":"Video not found"}`) — o
  call site não foi achável pelo androguard (ofuscação NP). As
  constantes base64 de 44 chars do dex (38 únicas no padrão
  43+`=`): 3 decodificam como texto PT (strings de UI do
  Discord, codificadas p/ ofuscação) e as demais como binário —
  em grande parte fragmentos de blobs base64 maiores (ex.: PNG)
  — sem call site que as ligue a decrypt e sem evidência de
  segunda chave; e nenhuma é necessária, porque o bloqueio das
  séries é o endpoint (1 URL, sem como endereçar episódio),
  não a chave. **Provider CNVS na v0.9.13, filmes só, aprovado
  pelo Davi:** `providers/cnvs.js` — busca a chave no Remote
  Config em runtime (pré-aquecida no boot do addon; refresh se
  o decrypt falhar), `cnvs_proxy?imdbid=` fresco a cada request
  (a URL tem token por request, fora do cache de 10 min),
  MP4 direto `server-1.cnvods.com`, sem rótulo de áudio/
  qualidade (o proxy não declara) e legenda PT (.srt) em
  `subtitles`. Chave e app ID do Firebase por env vars no
  servidor (`FLIXBRASIL_FIREBASE_API_KEY`,
  `FLIXBRASIL_FIREBASE_APP_ID`); sem elas, o provider devolve
  `[]` (fail-closed). Teste ao vivo do provider (VM,
  2026-12-10): CdD → 1 stream MP4 + legenda PT; BB série →
  `[]`. **Ressalva do teste:** o smoke do addon inteiro na VM
  abortou TODOS os providers em paralelo (egress da VM degrada
  com concorrência: 2 paralelos OK, 10 já abortam — até
  google.com); não é bug do CNVS — o provider isolado funciona
  e o cartão foi validado via `toStremioStream` (nome
  "👑 King Cine", "⚡ Servidor: CNVS", legenda preservada).
  Teste no celular do Davi pendente.
- **Adendo 2026-12-10 22:24–22:27 — CAPTURA DE SÉRIE (2 episódios,
  mesma série, mesma fonte, PCAPdroid).** O vídeo dos episódios
  veio do **bucket R2 do app**
  (`flixbrasil01...r2.cloudflarestorage.com`): 4 transferências
  grandes (26,8 MB 22:25:33; 14,1 MB 22:25:38; 36,3 MB 22:26:03;
  20,6 MB 22:26:14) — compatível com 2 episódios. O host
  `server-1.cnvods.com` (URL do cnvs_proxy decifrada) **NÃO
  aparece na captura**; o `fb.mediaflixvideos.com` foi chamado
  (17,8 KB; 5,4 KB; 5,2 KB — chamadas de API, tamanho de
  cnvs_proxy). Na mesma sessão o app consultou os extractors:
  `getsuperembed.link` (6,6 KB) → `streamingnow.mov` (35,3 +
  5,7 KB HTTPS, 45,7 KB QUIC) e `www.primewire.tf` (7,1 + 7,0
  KB), e bateu no **challenge Cloudflare**
  (`challenges.cloudflare.com` 36,7 KB HTTPS + 39,3 KB QUIC;
  `static.cloudflareinsights.com` 28,6 KB) — coerente com o 403
  da VM no streamingnow.mov. Planilha lida 3x
  (`sheets.googleapis.com` 49,1 KB; 7,0 KB; 4,1 KB);
  `accounts.google.com` (9,1 KB — o "Logado via Google");
  `api.themoviedb.org` 587,7 KB; trailers no YouTube. QUIC de
  vídeo p/ IPs sem hostname: 177.36.184.248 (15,2 MB) e
  172.217.29.46 (6,6 MB, faixa Google) — não atribuídos.
  **Leitura:** o vídeo da série é servido do R2 do app, não do
  host da URL do cnvs_proxy — ou os episódios foram tocados num
  servidor cujo vídeo é R2 (não o Principal/CNVS), ou o fluxo
  de série do cnvs resolve p/ R2. **Falta saber em qual servidor
  (fonte) o Davi tocou os 2 episódios** — é o dado que decide
  entre as duas leituras. Não muda o provider (filmes só, URL
  do cnvs_proxy).
- **Resolução 2026-12-10 22:34 — FONTE PRINCIPAL confirmada
  pelo Davi.** Os 2 episódios foram tocados no Principal. Teste
  de redirect (VM, curl): a URL do cnvs (filme CdD E série BB)
  faz **1 redirect `server-1.cnvods.com` → `play-1.cnvods.com`
  e serve 206 lá** — NÃO termina no R2. Logo, o vídeo da série
  NÃO veio pela URL do cnvs: **o fluxo de série do Principal
  resolve os episódios direto p/ o R2** (o bucket é o
  armazenamento; o app deve pegar o caminho do episódio de
  outra fonte — a planilha é a suspeita nº 1, lida 3x na
  sessão, ID desconhecido). Não muda o provider (filmes só: a
  URL do cnvs serve vídeo real, 206 provado, e o player do
  Nuvio segue redirect).
- **Detecção de VPN (2026-12-10 19:37) — o app detecta VPN
  mesmo com o hook "Remove VPN and system proxy detection"
  ligado.** Análise do dex: a detecção é **Java, não nativa**
  (zero strings de VPN em todos os `.so`), classe
  `VpnDetection`, com **três checagens**: ConnectivityManager
  (`hasTransport(TRANSPORT_VPN)`, `NET_CAPABILITY_NOT_VPN`),
  LinkProperties e NetworkInterface (`getNetworkInterfaces` —
  procura o `tun0`); mensagens `ConnectivityManager VPN check
  failed` / `LinkProperties VPN check failed` /
  `NetworkInterface VPN check failed` e `User is connected to
  a VPN`. Além disso lê `/proc/net/tcp` e baixa uma política
  remota (`vpnMaster`, `vpnGlobal`, `vpnBlockedCountries`,
  `vpnProtectionEnabled` — com cache local se o servidor não
  responder). Por isso o hook falhou: ele provavelmente cobre
  só uma das três checagens (a do ConnectivityManager), e as
  outras duas continuam vendo o `tun0` do PCAPdroid.
  **Captura sem VPN no aparelho (a que não dispara nada):**
  compartilhar a internet a partir de outro aparelho (PC ou
  segundo celular) e capturar **nele** — o celular do
  FlixBrasil vê só Wi-Fi normal, sem VPN, sem proxy e sem
  hook. Alternativas no mesmo aparelho: forçar parada total
  do app e relançar depois de ligar o hook (hook só pega no
  arranque do processo); testar a captura própria da
  ferramenta de hook ("App request checking" / "Apply Native
  request check", que intercepta as chamadas sem criar VPN);
  PCAPdroid em modo root (precisa de root — não disponível).
  MitM por proxy Wi-Fi não serve (o app detecta proxy de
  sistema e tem cert pinning).
- **Captura PCAPdroid no celular 2026-12-10 19:42–19:49 —
  FUNCIONOU.** O Davi ligou a VPN do PCAPdroid com o app já
  aberto (na parte das fontes) e o app não detectou — a
  checagem de VPN roda na abertura do app, não o tempo todo.
  Ele não capturou os 12 servidores + Premium (um por vez
  seria 13 plays), mas o mapa já responde de onde vem o vídeo:
  - **Vídeo do Premium/Principal: bucket R2 próprio do app**
    `flixbrasil01.61d1c8658addd326331c28a833ba77b8.r2.cloudflarestorage.com`
    — HTTPS **28,1 MB** (19:47:56) + 1,1 MB (19:47:42). Da VM
    a raiz dá **400 XML** (bucket privado, precisa do caminho
    do objeto). As URLs dos objetos vêm da resposta cifrada do
    CNVS — **não deriváveis sem a chave**.
  - **CNVS chamado no play:** `fb.mediaflixvideos.com`
    HTTPS **3,8 KB** (19:48:07–09) — a resposta cifrada
    (~1 KB) chegando no aparelho. Confirma o fluxo: proxy →
    lista de servidores → vídeo.
  - **WatchPlay (servidor WP):** `v1.watchplay.shop` HTTPS
    **242,3 KB** (19:48:18 — página do player),
    `v2.watchplay.shop` (8,7 KB + 10,3 KB QUIC),
    `watchplayer.xyz` (6,4 KB). Raízes vivas da VM: v1 301,
    v2 200 vazio, watchplayer 301.
  - **EmbedMaster:** `embdmstrplayer.com` (16,7 + 18,4 + 5,6
    KB HTTPS, **427,5 KB QUIC**) + `embedmaster.link` (6,9
    KB; raiz 200, 491 B da VM).
  - **Host de vídeo `vid7102402.hclod.qzz.io`:** HTTPS 11,9
    KB + **850 KB** e QUIC **669,8 KB** (19:48:06–20); raiz
    403 da VM (existe, precisa do caminho).
  - **Metadados:** `api.themoviedb.org` (15,1 KB) e
    `image.tmdb.org` (pôsteres); Firebase RTDB
    `s-gke-usc1-nssi3-56.firebaseio.com` (6,8 KB — config/
    vault); `sheets.googleapis.com` (3,9 + 6,9 KB — o app lê
    uma planilha Google, uso não identificado).
  - **Trailers:** `m.youtube.com`, `i.ytimg.com`,
    `googlevideo.com` (1,6 MB HTTPS + 2,8 MB QUIC).
  - **Adulto:** `static-ca-cdn.eporner.com` (66,6 + 47,2 +
    25,9 KB — CDN de imagens adultas; explica a opção
    "Bloquear conteúdo adulto"; 000 da VM, bloqueio, não
    queda).
  - **Outros:** `challenges.cloudflare.com` (35,5 KB HTTPS +
    **1,9 MB QUIC** — challenge Cloudflare encontrado no
    caminho, provavelmente de um embed); STUN
    (`stun.cloudflare.com`, `stun.l.google.com` — WebRTC,
    uso não identificado); `whos.amung.us` (analytics).
    Ruído: TikTok, Instagram, Play Store.
  - **Veredito após a captura: o mapa está completo, mas
    nada se desbloqueou.** Toda URL de vídeo (objeto R2,
    embed WatchPlay/EmbedMaster, arquivo hclod) chega pela
    resposta cifrada do CNVS. Não precisa tocar os 12
    servidores — o padrão é o mesmo. Falta só a chave (ou o
    bypass do SuperEmbed por IMDb ID).

## 15. Família brasiltv (UniTV, ElephTV, UniTVnet/UVNet) — FECHADO (estático)

Lote TekMods 2026-12-10, análise estática na VM. **Os três
apps são a mesma base white-label** — todos com a activity
principal `com.mobile.brasiltv.activity.SplashAty`, player
IJK (`libijkplayer`, `libijkffmpeg`), `libtnet`,
`libumeng-spy` e proteção DexGuard (`libDexHelper.so`) /
Jiagu (Eleph: `assets/libjgcae*.so` + `.jgapp`):

- **UniTV** (`unitviptvmobile_v4.23.1_APP-TEKMODS_19_v34g.apk`,
  44.627.293 bytes): `com.global.unitvmobile`, versão interna
  **3.26.0 / 32600** (o nome do arquivo diz 4.23.1 — diverge),
  rótulo UniTV, 72 activities, assinante `XXL-OTT`.
- **ElephTV** (`elephtvmob_tekmods-site_21_khl9.apk`,
  42.829.697 bytes): `com.africa.elephtvmob`, **1.0.3 / 10003**,
  75 activities, assinante `ELEPHMOB`.
- **UniTVnet / UVNet APS-TEDS**
  (`uvnetmob_APS-TEDS_TekMods__1__22_xbwk.apk`, 41.725.943
  bytes): `com.unitvnet.mobs`, **1.8.0 / 10800**, 74 activities,
  assinante `UVNET` — **byte-idêntico ao arquivo de 16/11**
  (md5 `25d76174…`), ou seja, o mesmo APK reenviado.
- **UniTVnet v1.11.0** (`uvnetmob_v1.11.0_APP-TEKMODS_25_0wpa.apk`,
  44.940.018 bytes): `com.unitvnet.mobs`, **1.11.0 / 11100**,
  72 activities, assinante `UVNET`.
- **Zero hosts no dex em todos os quatro** — strings cifradas/
  ofuscadas, nada de API no estático. O `assets/lelink_config`
  (3.300 B, md5 idêntico `b76c85d5…` em UniTV e UVNet 1.11)
  **não** é config de API: é a lista de receptores de
  espelhamento do SDK Lebo/HappyPlay (Xiaomi, Hisense, TCL,
  etc.). Beco sem saída.
- **Veredito: FECHADO no estático** — e o §11 já tinha
  fechado o Uni-TV (ativação paga por código de 16 dígitos,
  PIX R$ 25/mês; player, não fonte). Este lote confirma e
  amplia: são três marcas de uma base só, com o mesmo
  bloqueio. Reabrir só com captura dinâmica (PCAPdroid) — uma
  captura serviria para as três marcas, pois o backend é o
  mesmo — mas a ativação paga já o desqualifica como fonte.

## 16. VeloPlay TV — FECHADO (estático)

Lote TekMods 2026-12-10 (`veloplaytv_1.5.0_75qC_23_ptb0.apk`,
40.528.196 bytes), análise estática na VM: pacote
`com.global.veloplaytv`, versão **1.5.0 / 10500**, rótulo
"Velo Play", main
`com.global.veloplaytv.activity.WelcomeActivity`, 19
activities, 11 services. Proteção AppGuard (`libAppGuard.so`)
+ IJK player. **Zero hosts no dex.** O
`assets/therouter/routeMap.json` confirma os módulos VOD
(`VodDetailsActivity`, `VodCategoryActivity`, `TopicActivity`,
`SmartvListActivity`), `module_mine`, `module_main`,
`module_login` — app de VOD com login. `assets/test1.html`
mostra "Illegal users" (tela anti-tamper). Sem API visível.
**Veredito: FECHADO no estático; só captura dinâmica
reabriria.**

## 17. EveryCine (EC_mob) — FECHADO (reconfirmação)

Lote TekMods 2026-12-10 (`EC_mob_tek-web_24_omyz.apk`,
26.541.294 bytes), análise estática na VM: pacote
`com.android.everycine.mob`, versão **1.0.3 / 10003**, rótulo
"Every Cine", main
`com.everycine.mob.ui.activity.SplashActivity`, só 5
activities. Jiagu (`assets/.jgapp` + `libjgcaem*.so`),
**zero hosts no dex**. É o mesmo app do §10 (v1.0.2 → v1.0.3),
veredito inalterado: **só análise dinâmica**.

## O que foi extraído (resumo das APIs)

| Fonte | O que foi extraído |
|---|---|
| **BraFlix** | `/api/title/movie/{tmdbId}` (resolve TMDB → título/ano/imdbId), `/api/play/movie/{id}` e `/api/play/tv/{id}/{s}/{e}` (→ MP4 480p `ready`), `/api/jobs/{jobId}`, `/api/subs/{token}` (legendas `.vtt`), `/api/hls/{key}/status`, `POST /api/v/{token}/seek`. Cadeia TMDB id → stream provada em 4 títulos; vídeo tocando NÃO provado (host de mídia 429) |
| **RedeCanais** | `GET /channels` (118 canais + EPG) e `GET /sports` (10 eventos) em host de API aberto; embeds por slug — vídeo ofuscado |
| **NexusPlay** | `/api/canais` + `/live/<id>` mapeados (estrutura), API fora do ar (502) |
| **Cinegato** | Host base `api.hwcty.info` + inventário de endpoints (do relatório de 11-16) — tudo blob cifrado, nada legível |
| **YouCine** | `POST /api/configCenter/config/get` (só config H5, sem catálogo) |
| **DeepCine** | **FECHADO definitivamente.** API `deepcineph.7nkznc.com` (raiz `error1`), `api.youngle.site` (405 `invalid uri`); vídeo HLS `79dcd.i3g0e3.com/vod/1/<data>/<hash-16hex>/<NNNN>.ts` com `wsSecret` por segmento (muda a cada segundo; `wsTime` = timestamp hex da requisição, conferido) + header `Badc1` por sessão; S3+CloudFront GRU3; P2P híbrido no play; sem replay da URL (assinatura da sessão do Davi) |
| **FlixBrasil (MediaFlix)** | **NÃO PORTÁVEL hoje — lead mais forte.** `GET /api/cnvs_proxy?imdbid=<tt>` em `fb.mediaflixvideos.com` responde **200 sem auth**, mas o payload é AES-GCM cifrado (`{"v":1,"iv":...,"ct":...}`); chave fora do dex (vault/Firebase ou nativo). **Teste no celular 19:12–19:22: TOCA SEM LOGIN**, catálogo Premium 20.716+ filmes / 266.809+ séries / 2.578+ canais; "Logado via Google" sem ele ter logado (bug ou auto-login do mod); 12+ servidores (Principal RÁPIDO, WP, EP, EM, SFA, HOST SF/VS/GDP/BV/VST/MV). Bypass em aberto: SuperEmbed por IMDb ID (`superembed.stream/?video_id=` 200, API JSON — formato do endpoint pendente); PrimeWire `filter?s=` + `/links/go/`; PlayersCDN 000. TMDB p/ metadados; cert pinning; `hosts.bin` ofuscado, não decodificado |
| **Família brasiltv (UniTV, ElephTV, UVNet)** | Nada extraído — mesma base white-label (`com.mobile.brasiltv`), DexGuard/Jiagu, **zero hosts no dex**; `lelink_config` é só lista de receptores de espelhamento. Uni-TV já FECHADO no §11 (ativação paga) |
| **VeloPlay TV** | Nada extraído — AppGuard, **zero hosts no dex**; routeMap confirma módulos VOD + login; tela anti-tamper "Illegal users" |
| **EveryCine (EC_mob)** | Nada extraído — Jiagu, **zero hosts no dex**; reconfirmação do §10 (v1.0.2 → v1.0.3) |
| **Supercine / CineVS / smart-play / SaimoCell** | Nada extraído |

## O que vira provider e o que precisa de prova

**Vira provider hoje: nenhum.** Nenhuma cadeia completa (TMDB id → vídeo
tocando, PT) foi provada.

**Precisa de prova no celular do Davi (só hostnames, nunca tokens):**
1. **BraFlix (prioridade 1):** abrir o embed de Cidade de Deus (TMDB 598)
   no navegador do celular e ver se toca, qual áudio sai (dublado?
   original?) e se há troca de faixa de áudio no player. Se tocar
   dublado, reavaliar com o peso contra (480p máx., cobertura furada,
   zero legenda PT). Se só inglês/original, fecha.
2. **RedeCanais (TV ao vivo):** abrir o embed de um canal no celular e
   ver se toca; ou decisão do Davi para desofuscar/executar o JS do
   embed. Se o stream resolver e o 1º segmento der 200, vira candidato
   a TV ao vivo.
3. **NexusPlay (TV ao vivo):** re-sondar `/api/canais` depois — se o
   upstream voltar, testar `/live/<id>`. Baixa prioridade (a falha é no
   servidor deles).
4. **YouCine:** instalar a v1.17.6, dar play num título grátis com o
   tráfego interceptado e capturar para qual domínio vão as chamadas de
   catálogo/busca/play. Se a API for JSON simples no tier grátis,
   reavaliar; se o play depender de login/VIP ou os vídeos forem links
   Mega/Drive, fecha de vez.
5. **Supercine.tv:** abrir o site no navegador do celular (a VM está
   bloqueada; o celular pode não estar) e ver se o catálogo/busca é
   raspável; ou interceptar o tráfego do app. Sem isso, nada a fazer.
6. **Cinegato:** só com root + Frida (hook no Cipher) para despejar
   chave/IV e o formato da requisição cifrada — e mesmo assim o provider
   precisaria assinar com a credencial de cliente do app, o que
   precisaria do aval explícito do Davi para reavaliar. MITM de TLS
   sozinho não resolve (a cifra é na camada da aplicação).
7. **CineVS / smart-play:** nada — fechados de vez por análise estática
   + sonda ao vivo. Reabrir só com interceptação no celular, aceitando
   que o desfecho mais provável continua sendo o fechamento.
8. **FlixBrasil (prioridade nova):** instalar o mod e testar se toca
   sem login; se tocar, a única coisa que falta é a chave do CNVS
   (o proxy responde 200 sem auth, cifrado). Captura no celular
   mostraria só hosts (HTTPS + pinning escondem o resto) — a chave
   exigiria RE nativo e aval explícito do Davi para embutir.
   **Teste feito 19:12–19:22: TOCA SEM LOGIN**, catálogo Premium
   ~290 mil títulos. Falta: captura PCAPdroid durante o play p/
   ver de qual host vem o vídeo + sonda do endpoint JSON do
   SuperEmbed por IMDb ID (bypass do CNVS).

**Não gastar mais sondas em:** CineVS, smart-play, Supercine.tv (VM),
EveryCine (sem APK), Uni-TV, FuzzTV, família brasiltv (UniTV/Eleph/
UVNet), VeloPlay (estático).

### Adendo 2026-12-10 17:39 — captura PCAPdroid no celular do Davi

O Davi capturou o tráfego do CineVS no PCAPdroid (4 prints, 17:38–
17:39). O que apareceu, por host:

- `utxptx-api.b-cdn.net` (Bunny CDN) — 341 KB HTTPS às 17:39:22:
  é o backend da API (painel Laravel "gestor"). A chamada voltou
  com dados porque o app tem o token de aparelho — o mesmo
  endpoint que da VM dá 401 "Token não fornecido.".
- `image.tmdb.org` — 35,6 MB: pôsteres/backdrops.
- `drive.google.com` + `driveusercontent.google.com` — 7–10 KB:
  arquivos pequenos do Drive (config ou conteúdo).
- `youtubei.googleapis.com` + `i.ytimg.com` — YouTube (trailers).
- `cdn.sportmonks.com` — dados de esportes (o app tem aba de
  esportes).
- `cdn.discordapp.com` — 1,3 MB: imagens do CDN do Discord.
- `firebase-settings.crashlytics.com`,
  `firebaselogging-pa.googleapis.com` — Firebase (crash/analytics).
- `urobotsy.com` — **9,6 MB numa única conexão HTTPS às 17:39:23,
  host não identificado** (Cloudflare na frente, sem informação
  pública; busca não achou nada sobre ele). É o único ponto
  aberto da captura: se um vídeo estava tocando nesse horário, é
  o candidato a host de stream; se era só navegação, pode ser
  asset/analytics. Falta o Davi dizer o que estava na tela às
  17:39:23.

O que a captura NÃO faz: o PCAPdroid sem root só vê host + tamanho
(HTTPS não decifra) — nenhum caminho de API, nenhum corpo. As duas
barreiras seguem de pé: token de aparelho + streams cifrados
(`libstream_guard.so`). **Veredito continua FECHADO.** Reabrir só
com interceptação no celular (root + Frida), com o go explícito
dele, aceitando que o desfecho mais provável continua sendo o
fechamento.

### Adendo 2026-12-10 17:46 — de onde veio o urobotsy.com + paywall

O Davi mandou 2 prints da tela de detalhes do Breaking Bad no
CineVS: o 9,6 MB do `urobotsy.com` veio quando ele entrou nos
detalhes, tentou reproduzir e abriu os comentários. O segundo
print mostra o modal **"Conteúdo Exclusivo"**: "Este título faz
parte do catálogo premium. Assine um plano para assistir sem
bloqueios." (botões "Ver Planos" / "Agora não").

Consequências:
- O 9,6 MB **não foi stream do episódio**: nada tocou — o paywall
  bloqueou antes. E não foi preview/trailer: o Davi confirmou que
  nada rodou sozinho — depois de sair do paywall ele foi direto
  pros comentários. Resta como hipótese a mídia dos comentários
  (imagens/avatares) ou outro asset da tela de detalhes.
- O `urobotsy.com` segue **não identificado**: busca por
  "urobotsy" só devolve o UroBot de urologia (nada a ver);
  certificado é DV genérico, sem dado do operador.
- **Terceira barreira do CineVS:** além do token de aparelho e
  dos streams cifrados, os títulos populares são premium e exigem
  plano pago (Pix). A tela ainda mostra "Atualizado por Shelby"
  (catálogo com curadoria de usuários), botão Baixar, Trailer,
  likes (327) e lista de episódios com duração.
- **Veredito continua FECHADO.**

### Adendo 2026-12-10 17:51 — captura PCAPdroid no celular do Davi

O Davi instalou a YouCine (v1.17.6, do link achado na busca) e
capturou o tráfego (10 prints, 17:51). O que apareceu:

- **Sem host de API legível.** O app fala com uma nuvem de
  domínios aleatórios estilo DGA (`t6o8w1v.uqdtmolxi.com`,
  `afjhl.maqywglrp.com`, `hgff.dtjyszw1q.com`,
  `vnuqr.rcjfeltso.com`, `dqnuv.ytuhckpdi.com`,
  `jfalns.vqzykog9.com`, `ovoxle.vqzykog9.com`,
  `bjria.boqdnwzfk.com`, `rkkli644.agwhk4sdv6g.com`,
  `s23sdf56.45lc9mx79ab.com`, `uwed.gyzjdmapr.com`,
  `wzsqlg.ivnezqoya.com`, `yumao.puata.info`) — todos vivos no
  DNS. É ofuscação anti-bloqueio: sem um host fixo p/ sondar.
- **Vídeo em HTTP puro, IP direto, porta esquisita** (o fio
  novo): `HTTP 14697 → 23.227.129.154` (1,7 MB + 229,8 KB +
  3,4 MB) e `HTTP 32600 → 74.63.237.11` (178,9 KB + 1,9 MB +
  174 KB). Da VM: os dois são nginx/1.29.0, raiz dá 404
  (só servem caminho específico). ASN: 23.227.129.154 é
  AS55081 24 SHELLS (Nova York, VPS); 74.63.237.11 é AS46475
  Limestone Networks (Dallas, dedicado).
- Mais UDP: `107.173.23.170:45331` (vários pacotes 304 B /
  1,9 KB, canal de controle ou QUIC), `187.38.61.251:13919`
  (723,4 KB) e 1,4 MB rotulado "OpenVPN" (o rótulo do
  PCAPdroid por porta não é confiável — provavelmente mais
  vídeo por UDP). Retries mortos: `177.46.140.5:37590`,
  `201.81.3.249:19151`, `190.106.234.2:32828` (288 B, "Erro",
  dezenas de vezes — nós mortos).
- Ruído: Umeng/Alibaba (`*.umeng.com` + `umengacs.m.taobao.com`,
  analytics), `graph.facebook.com`, Google Ads
  (`googleads.g.doubleclick.net`, 224 KB + 233 KB), Firebase
  (crashlytics, in-app messaging, app-measurement), vários
  DNS-over-TLS (dns.google, cloudflare-dns, quad9, alidns),
  SSDP 1900 (descoberta DLNA p/ cast), NTP.
- **Próximo passo:** o vídeo é HTTP puro, então a URL exata
  está visível — no detalhe da conexão no PCAPdroid (tocar na
  conexão `23.227.129.154:14697` de 3,4 MB ou na
  `74.63.237.11:32600` de 1,9 MB) ou exportando o .pcap. A URL
  sozinha não reabre o caso (falta o mapa título → URL, que
  segue atrás dos domínios DGA + dex Jiagu), mas é o primeiro
  fio concreto de vídeo.

**Veredito continua FECHADO.** A captura confirma a ofuscação
e mostra o vídeo, mas não entrega a API nem o mapa.

### Adendo 2026-12-10 17:56 — as duas URLs de vídeo decodificadas

O Davi abriu o detalhe das duas conexões. A cadeia de vídeo da
YouCine agora está mapeada por completo:

**Conexão #85 — HLS 480p (`23.227.129.154:14697`, 1,7 MB, 7 s):**
- `GET /ruh/<aleatório>/<aleatório>` — caminho opaco, sem ID
  de título legível. Autenticação por cookie de sessão `d=`
  (valor longo, não reproduzido aqui).
- Resposta 200 `application/vnd.apple.mpegurl`: playlist
  `#EXTM3U` v3, `#EXT-X-TARGETDURATION:5`,
  `#EXT-X-MEDIA-SEQUENCE:2330`, segmentos `.ts` 480p com mapa
  de byte-range próprio (`#EXT-SEGMENT:0-117687,...`) e nomes
  `m3_<hash>_480p/..._pytsp4_<n>.ts`.

**Conexão #162 — MP4 (`74.63.237.11:32600`, 1,9 MB em 1 s):**
- `GET /vod/<32-hex>_media.mp4?content_auth2=...&content_license2=...`
  — arquivo total 6.290.521 bytes, resposta `206 Partial Content`
  (`video/mp4`, headers DLNA de streaming).
- Parâmetros decodificados (só os nomes/valores não sensíveis):
  `content_auth2`: `tag=slb`, `link=icdn`, `sign_type=cs`,
  `app_id=ycmob`, `app_ver=11704`, `user_id` (o do aparelho),
  `session_id` vazio, `auth_id=<user>_ycmob__0`,
  `host=<o próprio IP:porta>`, `client_ip` (o IP público do
  celular), `expired` (~2026-12-11), `token` (assinatura,
  não reproduzida). `content_license2`: `tag=slb`,
  `scheme=MD5-o1`, `media_code` (o hash de 32 hex),
  `expired` (~2026-12-12), `token` (não reproduzido).

**Por que continua FECHADO:**
- As duas URLs são **assinadas por sessão, com expiração de ~1
  dia, amarradas a usuário + IP do cliente + host + versão do
  app**. O `media_code` e o caminho HLS são hashes opacos — não
  dá p/ derivar o título deles, e o que gera as URLs (API atrás
  dos domínios DGA + dex Jiagu cifrado) não é reproduzível.
- **Não testei as URLs da VM de propósito:** a assinatura cobre
  o IP do celular do Davi, então daqui daria 403 — e o replay
  exporia o token de sessão dele. Sem replay.
- Falta só saber o que ele estava assistindo em cada fluxo
  (HLS 17:51:25 e MP4 17:51:51) — se o `media_code` for MD5 de
  algo derivável, isso fecha o último ponto em aberto. Mesmo
  assim, sem o fluxo de assinatura, não vira provider.
- **Respondido 18:01: era o jogo Milan vs Sunderland — esporte
  ao vivo, não VOD.** Isso explica o HLS (ao vivo, sequência
  2330, segmentos de 5 s). O MP4 de 6,3 MB é curto demais p/
  jogo inteiro — provavelmente clipe/highlight ou trecho curto.
  Teste MD5 do `media_code` contra 12 variações do título
  ("Milan vs Sunderland", minúsculo, com hífen, com "x", etc.):
  **nenhuma bateu** — o código é ID interno opaco, não
  derivável do título. Último ponto em aberto fechado:
  **YouCine FECHADO em definitivo.** Bônus: a YouCine tem
  esporte ao vivo, não só VOD.
