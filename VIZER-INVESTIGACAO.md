# Investigação: `vizer.love` (via FSHD) — dá para portar para o King Cine?

Data: 2026-12-06 · Testes feitos da VM (curl, sem navegador, sem login).
Títulos de controle: Cidade de Deus (`tt0317248`, TMDB 598), Breaking Bad 1x1
(`tt0903747:1:1`, TMDB 1396) e A Odisseia (`tt33764258`) + Jogos Vorazes:
Amanhecer na Colheita (`tt32558705`) como filmes de confirmação.
Ponto de partida: lista NÃO PODE do Davi (`provider-candidates.md`, linha 31:
"MendigoFlix / StreamFlix / Vizer — Parked / expirado / sem fonte", de
2026-11-16) — na época o domínio estava estacionado; hoje `vizer.love`
está vivo, e o motivo do NÃO PODE não vale mais para o domínio atual.

**Veredito: PORTÁVEL COM RESSALVAS — a cadeia completa de SÉRIES foi
reproduzida do zero com curl simples, sem login, sem cookie e sem
JavaScript executado (só desofuscação estática para achar os endpoints):
BB 1x1 devolve HLS 720p dublado de verdade, com 436 segmentos. FILMES
chegam até o player Abyss, cuja URL do vídeo está dentro de um blob
cifrado (WebCrypto AES-CTR, chave derivada no JS do player) — replicável
em Node em princípio, mas ainda NÃO decifrado. Ressalvas: só 720p
provado; Cidade de Deus está no catálogo do Vizer mas dá 404 no FSHD
(furo de cobertura nesse título); os hosts do player são domínios
efêmeros (extraídos em runtime, não fixos); segmentos exigem UA +
Referer — só o celular prova o playback.**

Nenhuma credencial, token ou URL assinada com segredo está colada neste
relatório — os padrões são descritos com placeholders (`<vhash>`,
`<token>`). Os `video_url` do FSHD são tokens cifrados (Laravel) que
expiram — não adianta colar um aqui.

---

## 1. O que é o site hoje

- **Vizer (`vizer.love`): catálogo PT-BR, sem login, sem cadastro, sem
  Turnstile.** Homepage 200 (~38 KB, server-rendered), título "Vizer -
  Assistir Filmes e Séries Online em HD", filmes/séries/animes,
  legendado ou dublado. A busca (`/pesquisar/<termo com espaços>`)
  funciona e é server-rendered — testada com "Cidade de Deus",
  "Breaking Bad", "Odisseia" e "Um Sonho de Liberdade".
- **O Vizer é um indexador — o vídeo NÃO mora nele.** O rodapé diz "o
  nosso site atualiza todas as séries no dia em legendado e dublado, e
  como o nosso site é um indexador…". O player dele é um iframe para o
  **`fshd.link`** (`https://fshd.link/filme/<imdbId>`,
  `https://fshd.link/serie/<imdbId>/<s>/<e>/`, confirmado no JS
  desofuscado do Vizer). Ou seja: **o provider a portar é o FSHD** —
  que já estava no Tier 2 da lista curta do piloto
  (`PROXIMOS-PROVIDERS.md`: "FSHD, MegaEmbedAPI, VaiQueCol (test first)").
  O Vizer só serve para confirmar catálogo/qualidade.
- **FSHD (`fshd.link`): também sem login, sem Turnstile nas páginas e
  na API.** O JS dele (`serie.js`, `filme.js`) é ofuscado (obfuscator.io),
  mas a API é HTTP simples e foi revelada por desofuscação estática
  (`npx obfuscator-io-deobfuscator`) + teste direto.

## 2. Cadeia de resolução — SÉRIES (provada passo a passo, BB 1x1)

Tudo com curl simples, sessão limpa, sem cookie. Tempos medidos da VM.

| Passo | Requisição | Resultado |
|---|---|---|
| 1. Página da série | `GET https://fshd.link/serie/tt0903747/1/1` | HTTP 200 em ~1 s, 31 KB. Título `FSHD — Série Breaking Bad`. Traz os episódios com `data-contentid` (S1E1 = `22628`, interno do FSHD). |
| 2. Opções de áudio | `POST https://fshd.link/api/options` `{"content_id":22628,"content_type":2}` (JSON, UA navegador, `Referer` da página) | HTTP 200 em ~1,0 s: `{"options":[{"ID":162759,"type":1}]}` — type 1 = Dublado, 2 = Legendado (confirmado no JS: `type == 1` → "Dublado/Português"). |
| 3. Player | `POST https://fshd.link/api/players` `{"content_info":22628,"content_type":2,"video_id":162759}` | HTTP 200 em ~0,7 s: `{"video_url":"https://fshd.link/video/<token-cifrado>"}`. |
| 4. Página do vídeo | `GET <video_url>` | HTTP 200, 321 bytes: só um JS `window.location.href = "https://112234152.xyz/player/index.php?data=<vhash>"`. |
| 5. Página do player | `GET https://112234152.xyz/player/index.php?data=<vhash>` | HTTP 200, 4,7 KB. Traz um JS empacotado (packer) que decodificado dá a config do JWPlayer (FirePlayer): `videoUrl: "/hls/<vhash>/master.txt"`, `hostList: venom.00000410.xyz / carnage.00000410.xyz`. O unpack do packer é substituição determinística de strings — replicável em Node sem executar JS de terceiros. |
| 6. Master playlist | `GET https://112234152.xyz/hls/<vhash>/master.txt` com UA + Referer do player | HTTP 200, `#EXTM3U`, **uma única variante: 1280x720** (`BANDWIDTH=1151520`, `avc1.640028,mp4a.40.2`). |
| 7. Playlist da variante | `GET https://112234152.xyz/m3/<token>` | HTTP 200, 49 KB, `#EXT-X-PLAYLIST-TYPE:VOD`, **436 segmentos**. |
| 8. Segmento | `GET https://venom.00000410.xyz/cdn/down/<vhash>/index.json/seg-1-v1-a1.jpg` com UA + Referer | HTTP 200, 1.020.088 bytes, `video/MP2T` (o `.jpg` é disfarce — o conteúdo é TS de verdade). **Sem headers: HTTP 000** (conexão falha — Cloudflare). |

**Tempo total da cadeia: ~4–5 s por episódio** (cada passo 0,7–1,7 s).
Sem o passo 2 daria para encurtar, mas o `content_id` (interno do FSHD)
só existe na página da série — o provider precisa do passo 1 de qualquer
jeito, e ele aceita o **IMDb id direto na URL** (`/serie/tt0903747/1/1`),
que é o que o addon já tem.

## 3. Cadeia de resolução — FILMES (chega até o Abyss, falta decifrar)

| Passo | Requisição | Resultado |
|---|---|---|
| 1. Página do filme | `GET https://fshd.link/filme/tt33764258` (A Odisseia) | HTTP 200, 6,6 KB. Traz `CONTENT_INFO = 32407`, `CONTENT_TYPE = 1` e as opções já no HTML (`data-id` + `data-lang`: 255189 lang 1, 255190 lang 2). Servidor chamado "Abyss". |
| 2. Player | `POST /api/players` `{"content_info":32407,"content_type":1,"video_id":255189}` | HTTP 200: `video_url` (token cifrado). |
| 3. Página do vídeo | `GET <video_url>` | HTTP 200: redirect JS para `https://abyssplayer.com/HaAMu-y0M?sub=https://fshd.link/content/subs/IYoo2p0I.srt&lang=Português (PT)`. |
| 4. Player Abyss | `GET https://abyssplayer.com/HaAMu-y0M` | HTTP 200, 10,5 KB, título `2.mp4`. Player JWPlayer (iamcdn.net). A URL do vídeo está dentro de um blob `datas` (base64 → JSON com `media` cifrado). |

**O bloqueio dos filmes:** o `media` é decifrado em runtime pelo
`core.bundle.js` (`iamcdn.net`) com **WebCrypto (`crypto.subtle.decrypt`,
AES-CTR — `algorithm.counter`, chave `importKey('raw', ...)` derivada de
uma string no próprio JS)**. Node 20+ tem WebCrypto, então é replicável
em princípio — mas a função exata de derivação da chave ainda não foi
extraída. Confirmado também em um segundo filme (Jogos Vorazes:
Amanhecer na Colheita, `tt32558705` → mesmo caminho Abyss, servidor
"Abbyss", só Dublado). **Filmes = 1 stream por opção; séries = 1 stream
por episódio (só o Fsplay/FirePlayer aparece como servidor).**

## 4. Cobertura e qualidade (o que foi medido)

- **BB 1x1: funciona, dublado, 720p.** Único áudio oferecido: Dublado
  (1 opção, type 1). Não há variante 1080p no master — **720p é o teto
  provado** no FSHD.
- **Cidade de Deus: NO VIZER SIM, NO FSHD NÃO.** O Vizer lista
  (`/filmes/cidade-de-deus`, botão com `tt0317248`), mas o FSHD devolve
  **404** em `/filme/tt0317248`, `/filme/598` e `/filme/cidade-de-deus`.
  O player do Vizer para esse título abriria o 404 do FSHD. É furo de
  cobertura do FSHD nesse título — não erro de formato de URL (A Odisseia
  e Jogos Vorazes resolvem com o mesmo formato).
- **Catálogo do Vizer (busca server-rendered):** CdD listado; Breaking
  Bad listado (`breaking-bad-a-quimica-do-mal`); A Odisseia, Jogos
  Vorazes, Homem-Aranha: Um Novo Dia, Enfeitiçadas na homepage.
  Atenção: a busca só funciona com o termo **com espaços**
  (`/pesquisar/Cidade%20de%20Deus` acha; `/pesquisar/cidade-de-deus`
  volta vazio — detalhe do site, não do provider: o provider resolve
  por IMDb id, não por busca).
- **Áudio:** o site oferece Dublado e Legendado por título (type 1/2);
  BB 1x1 e os dois filmes testados só tinham Dublado. O rótulo "Dublado"
  vem do site — **só o celular confirma que o áudio é PT-BR de verdade**
  (não dá para ouvir por curl).
- **Sem login, sem Turnstile, sem captcha** em nenhum passo testado
  (vizer.love, fshd.link, /api/*). Os hosts de vídeo (venom/carnage e
  o player 112234152.xyz) estão atrás do Cloudflare, mas passam com
  UA de navegador + Referer — o mesmo padrão do WatchPlay/BRFlix.
- **Hosts efêmeros:** `112234152.xyz` (player) e `venom.00000410.xyz` /
  `carnage.00000410.xyz` (CDN) parecem domínios rotativos — mas o
  provider extrai todos eles em runtime (da página do player e da
  playlist), não precisa fixá-los no código.

## 5. O que faltaria para implementar (provider FSHD)

1. **Séries (pronto para portar):** `GET /serie/<imdb>/<s>/<e>` →
   extrair `data-contentid` do episódio ativo no HTML → `POST /api/options
   {content_id, content_type: 2}` → para cada option, `POST /api/players
   {content_info, content_type: 2, video_id}` → `GET video_url` →
   extrair o redirect JS (`window.location.href`) → `GET` a página do
   player → decodificar o packer (ou regex no `videoUrl` + `vhash`) →
   `GET https://112234152.xyz/hls/<vhash>/master.txt` com UA + Referer
   → a URL final é o `master.txt` (o addon devolve ela como stream
   `.m3u8`; o player resolve a variante e os segmentos). `proxyHeaders`:
   UA de navegador + `Referer: https://112234152.xyz/player/index.php?data=<vhash>`
   (o master e os segmentos exigem os dois — sem headers o segmento dá
   000). Áudio: option type 1 → Dublado, 2 → Legendado. Qualidade: 720p.
2. **Filmes (falta 1 passo):** mesmo fluxo até o Abyss (`POST /api/players`
   com `content_type: 1`, `content_info` e `video_id` do HTML — as opções
   já vêm na página do filme, sem o passo `/api/options`) + **extrair e
   replicar a derivação da chave do `decrypt` do `core.bundle.js`**
   (AES-CTR via WebCrypto) para ler o `media` do blob `datas` e obter a
   URL do vídeo. Sem isso, filmes ficam de fora.
3. **Cache:** o `video_url` do FSHD é um token cifrado (Laravel
   `iv/value/mac`) — presumivelmente expira; resolver fresco por
   request (fora do cache de 10 min), como o WatchPlay. O `master.txt`
   e a variante são URLs derivadas do `vhash` — mesma validade do token.
4. **Títulos sem fonte:** quando o FSHD dá 404 na página (`/filme/<imdb>`
   ou `/serie/<imdb>/<s>/<e>`), devolver `[]` limpo, sem quebrar o pedido
   (caso Cidade de Deus).

## 6. Bloqueios e ressalvas

- **Filmes travam no Abyss** (blob cifrado, falta replicar o decrypt —
  esforço limitado, não impossibilidade: é JS client-side com WebCrypto,
  e o Node tem WebCrypto).
- **Só 720p provado** (uma variante no master do BB 1x1; qualidade dos
  filmes desconhecida — está dentro do blob do Abyss).
- **Cidade de Deus não está no FSHD** (404) apesar de estar no Vizer —
  o provider herda os furos de cobertura do FSHD.
- **Playback só o celular prova** (Referer + UA nos segmentos; o
  `master.txt` e os segmentos são servidos por hosts com Cloudflare).
- **Domínios efêmeros** (`112234152.xyz`, `venom.00000410.xyz`) podem
  mudar — o provider não deve fixá-los; extrair em runtime.
- O Vizer em si não precisa ser portado: ele é só o catálogo; o
  provider é o FSHD. A busca do Vizer não é usada pelo addon (resolve
  por IMDb id).
- Nenhuma credencial em jogo: nada pediu chave, cadastro ou pagamento.
