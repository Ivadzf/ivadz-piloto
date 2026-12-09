# Investigação: `watchplay.shop` (MyPlayer) — dá para portar para o piloto?

Data: 2026-12-06 · Testes feitos da VM (curl, sem navegador, sem login).
Títulos de controle: Cidade de Deus (`tt0317248`) e Breaking Bad 1x1
(`tt0903747:1:1`), mais Um Sonho de Liberdade (`tt0111161`) como terceiro
ponto. Ponto de partida: `ADDONS-ANALISE.md` seção 8 (KingVod) — o KingVod
é um proxy fino deste site, e tudo o que ele faz foi re-verificado aqui
direto no site, sem passar pelo servidor dele.

**Veredito: PORTÁVEL COM RESSALVAS — a cadeia título → .m3u8 final foi
reproduzida do zero com curl simples, sem o servidor do KingVod e sem
cookie, login ou JavaScript. A assinatura NÃO é reproduzível offline
(depende de segredo do servidor), mas não precisa ser: a própria página
do título já embute a URL assinada e fresca. Ressalvas: assinatura de
só 10 min (colide com o cache de 10 min do piloto), 1 stream por título,
só dublado, só 720p, e o playback no celular ainda precisa de prova.**

Nenhuma credencial, token ou URL assinada com segredo está colada neste
relatório — os padrões são descritos com placeholders (`<assinatura>`).

---

## 1. O que é o site

- **Host vivo: `v2.watchplay.shop`.** O domínio base `watchplay.shop`
  está morto (resposta vazia, curl 52) — o site já migrou de host uma
  vez, e pode migrar de novo. Atrás do Cloudflare (`Server: cloudflare`,
  `x-powered-by: PHP/8.4.28`, LiteSpeed).
- **É um site público de streaming, sem login, sem conta, sem
  Turnstile, sem desafio JS.** As páginas são HTML server-rendered de
  ~2,6 KB, com `noindex` nos meta robots. A homepage (`/`) devolve
  HTTP 200 com corpo vazio — o site não é um catálogo navegável, é
  essencialmente um conjunto de páginas de player endereçadas por ID.
- **Não tem busca.** Testado e descartado: `/search?q=…`, `/buscar?q=…`,
  `/search/<slug>`, `/api/search?q=…` — todos devolvem HTTP 200 com
  corpo vazio (fallback genérico). `sitemap.xml` devolve 200 vazio.
  `robots.txt` é só o boilerplate de content-signals do Cloudflare.
  **Isso não bloqueia o piloto:** ele resolve por ID (IMDb via Stremio,
  TMDB via Cinemeta), não por busca de título — e o site aceita os dois
  IDs na URL (ver §2).
- O player é o MyPlayer (ArtPlayer + hls.js), mas o JS do player
  (`/assets/myplayer.js`, 7 KB) **não faz nenhuma chamada de API** —
  a URL do vídeo já vem pronta no HTML. Não há JS pesado nem
  headless para resolver nada.

## 2. Cadeia de resolução (provada passo a passo, nos dois títulos)

Tudo com curl simples, sessão limpa, sem cookie. Tempos medidos da VM.

| Passo | Requisição | Resultado |
|---|---|---|
| 1. Página do filme | `GET https://v2.watchplay.shop/movie/tt0317248` | HTTP 200 em ~1,4 s, 2582 bytes. Título `Cidade de Deus (2002) - MyPlayer`. Embute `window.MyPlayerAudio="Dublado"`, `MyPlayerPlayers=["Dublado"]` e a URL assinada (ver §3). |
| 1b. Página da série | `GET https://v2.watchplay.shop/tvshow/1396/1/1/` | HTTP 200 em ~1,3 s. Título `Breaking Bad (2008) - T1:E1 - Piloto - MyPlayer`. Mesmo padrão. |
| 2. Playlist | `GET <url-assinada>` com UA de navegador + `Referer: <página do título>` | HTTP 200 em ~1,6 s (CdD) / ~1,2 s (BB). HLS VOD válido (`#EXTM3U`, `#EXT-X-PLAYLIST-TYPE:VOD`, segmentos `0000.js`…). |
| 3. Segmentos | `GET <base>/init.mp4` e `<base>/0000.js` com UA + Referer | HTTP 200, sem assinatura na query (ver §4). `init.mp4` = 1376 bytes. |

**Padrões de URL do site (aceitam IMDb id E TMDB id, nos dois tipos):**

- Filme: `/movie/<imdb-ou-tmdb>` — testado `/movie/tt0317248` e
  `/movie/598`, ambos 200 com o mesmo player.
- Série: `/tvshow/<imdb-ou-tmdb>/<temporada>/<episódio>/` — testado
  `/tvshow/1396/1/1/` e `/tvshow/tt0903747/1/1/`, ambos 200.
- Título inexistente: **HTTP 404** com corpo em texto claro
  (`Filme não encontrado.` / `Episódio não encontrado.`) — sinal
  limpo para o provider devolver `[]`. Testado `tt0000001` e BB S99E99.
- **Tempo total da cadeia: ~3 s** (página 1,4 s + m3u8 1,6 s) — e o
  provider só precisa do passo 1 (~1,5 s); o player busca o m3u8.
  Cabe folgado no timeout de 30 s do piloto.

## 3. A URL assinada — como é gerada e se dá para reproduzir

Formato (host de vídeo estável nos 3 títulos testados):

```
https://vid7102402.hclod.qzz.io/st/_s3_/v01/598/playlist.m3u8?md5=<assinatura>&expires=<unix>
https://vid7102402.hclod.qzz.io/st/_s3_/t10/1396/s1e1/playlist.m3u8?md5=<assinatura>&expires=<unix>
```

- `md5`: token de **22 caracteres base64url** (= 16 bytes = um digest
  md5 cru codificado em base64url, sem padding). É o padrão clássico
  de `secure_link` do nginx: `md5(segredo + caminho + expires)`.
- `expires`: unix timestamp = **geração da página + exatamente 600 s
  (10 min)**, verificado em 2 loads independentes (diferença entre os
  dois `expires` = diferença entre os horários dos fetches).
- **Cada load da página gera um token novo** (md5 e expires mudam) —
  a assinatura é por página, não por título.
- **Não é reproduzível offline.** Testadas 10 fórmulas públicas contra
  2 pares (token, expires) independentes — md5 do caminho sozinho,
  caminho+expires, expires+caminho, com e sem `?expires=`, com sais
  `myplayer`/`watchplay` antes e depois — **0 acertos**. O token
  depende de um segredo que só o servidor do site conhece.
- **Mas não precisa ser reproduzida.** A página do título já traz a
  URL assinada e fresca no HTML. O provider só precisa buscar a
  página e extrair com regex — exatamente o padrão que o PrimeFlix
  já usa no piloto (buscar a página do título, extrair a URL do
  stream). O servidor do KingVod faz a mesma coisa; a diferença é que
  o piloto faria direto, sem intermediário.
- **A assinatura NÃO é amarrada ao IP.** Prova: o KingVod resolve a
  URL no servidor dele (Baby BeamUp) e a VM buscou o m3u8 dessa URL
  de outro IP com sucesso (evidência em `ADDONS-ANALISE.md` §8, e
  re-confirmado hoje: o endpoint do KingVod continua no ar e devolve
  o mesmo host/caminho do site). Ou seja, o piloto pode resolver no
  servidor e entregar a URL ao celular do Davi.
- **Assinatura expirada → HTTP 403.** Testado: trocar `expires` por
  um valor no passado devolve 403. A assinatura é validada no servidor
  de vídeo.

## 4. O que o playback exige (headers) — e o que NÃO exige

Testes no `playlist.m3u8` (CdD), variando um header por vez:

| Headers enviados | Resultado |
|---|---|
| UA navegador + `Referer: <página do título>` | **200** |
| UA navegador + `Referer: https://v2.watchplay.shop/` (raiz) | **200** |
| UA navegador + `Referer: <página de OUTRO título>` | **200** |
| UA navegador, sem Referer | 403 |
| Referer correto, sem UA | 403 |
| UA + `Referer: https://example.com/` (errado) | 403 |
| UA + `Origin: https://v2.watchplay.shop` (sem Referer) | 403 |
| UA + cookie `myplayer_session`, sem Referer | 403 |

Conclusões:

- **Obrigatórios: User-Agent de navegador + Referer com origem
  `https://v2.watchplay.shop`.** A checagem de Referer é por origem,
  não pela página exata (raiz ou outro título também passam) — mas o
  provider deve mandar a página do próprio título, que é o
  comportamento fiel de um navegador.
- **O cookie `myplayer_session` NÃO é obrigatório para nada.** A
  página do título, o m3u8 e os segmentos foram todos buscados com
  sessão limpa, sem cookie nenhum. O KingVod o envia em
  `proxyHeaders`, mas os testes provam que é opcional.
  (Para registro: é um cookie HttpOnly, de sessão — expiração 0 —,
  valor de 32 caracteres, setado na raiz do `v2.watchplay.shop`. O
  valor nunca foi necessário e não está registrado aqui.)
- **Os segmentos NÃO precisam da assinatura.** `init.mp4` e
  `0000.js` foram buscados sem a query `?md5=…&expires=…`, só com
  UA + Referer, e deram 200. Só o `playlist.m3u8` em si é protegido
  pela assinatura — porque as URLs relativas dos segmentos resolvem
  sem a query. Ressalva: isso foi testado via curl; se o player do
  Nuvio mandar os mesmos `proxyHeaders` nos segmentos (como faz o
  ExoPlayer com a mesma fonte de dados), funciona — **só o celular
  prova**.
- `Content-Type` do m3u8: `application/vnd.apple.mpegurl`;
  `Cache-Control: private, no-store` (sem cache intermediário).

## 5. Áudio e qualidade

- **Áudio: só Dublado (PT-BR), 1 única faixa.** Nos 3 títulos
  testados (CdD, BB 1x1, Shawshank): `MyPlayerAudio="Dublado"` e
  `MyPlayerPlayers=["Dublado"]` — não existe opção Legendado nem
  áudio original no player. O `init.mp4` tem 1 faixa AAC. O rótulo
  "Dublado" vem do site; o áudio não foi ouvido (nada de playback
  real foi feito — só download de playlist/segmento), mas é o mesmo
  arquivo que o KingVod entrega rotulado de "Dublado".
- **Qualidade: só 720p, 1 única variante.** O playlist é uma media
  playlist direta (não há master com variantes). `ffprobe` no
  `init.mp4`: CdD `h264, 1340x720` + aac; BB 1x1 `h264, 1280x720` +
  aac. Nada de 1080p/4K, nada de escolha de qualidade.
- **Duração coerente:** BB 1x1 tem 697 segmentos de 5,005 s ≈ 58 min
  (a duração real do episódio). CdD: playlist de 41 KB, mesma
  estrutura (segmentos de 5 s, `init.mp4` + `0000.js`…).
- **Cobertura por título: 1 stream.** Não há servidores alternativos
  nem segunda faixa — é tudo ou nada por título, e o que não está no
  site dá 404 limpo.

## 6. Barreiras — o que é e o que não é problema

**Não é problema:**

- Sem login, sem conta, sem credencial, sem token pessoal.
- Sem JavaScript, sem headless, sem Cloudflare/Turnstile (da VM).
- Sem busca a implementar — o piloto resolve por ID.
- Assinatura reproduzível não é necessária (a página entrega a URL).
- Não é amarrada a IP (o piloto resolve no servidor e entrega ao
  celular).
- Tempo da cadeia ~1,5 s (só a página) — folgado no timeout de 30 s.

**É problema / ressalva:**

1. **Assinatura de 10 min × cache de 10 min do piloto.** O
   `index.js` do piloto guarda as streams resolvidas por 10 min
   (`CACHE_TTL_MS`). Uma URL do watchplay guardada no minuto 0
   expira no minuto 10 — um usuário que abrir um stream em cache
   no fim da janela pega 403 na primeira busca do playlist. E se o
   usuário abrir o título e só apertar play depois de 10 min, o
   mesmo 403. Mitigação: não pôr o watchplay no cache compartilhado,
   ou cache curto só para ele (3–5 min), ou re-resolver a cada
   request (a página custa só ~1,5 s).
2. **Cobertura fina: 1 stream, dublado, 720p.** É um 4º provider de
   fallback, não um substituto do MovieBox (13 streams). O valor
   está nos títulos que os outros 3 não cobrem.
3. **Referer nos segmentos depende do player.** O `proxyHeaders`
   do Stremio é o mecanismo que o piloto já usa (MovieBox manda
   Referer + Cookie assinado e toca no celular do Davi), mas o
   watchplay nunca foi testado no celular — **o teste no celular é
   obrigatório antes de considerar portado**.
4. **Fonte de terceiro sem permissão conhecida.** O site é público
   e aberto, no mesmo nível do PrimeFlix (site público) e do
   MovieBox (API pública) — não há credencial de ninguém embutida.
   Mas o site pode endurecer (Turnstile, checagem mais estrita) ou
   mudar de host a qualquer momento — o domínio base já morreu uma
   vez. O addon KingVod em si NÃO deve ser copiado (autor
   desconhecido, sem repo público); o que se aproveita é o site
   público, não o código dele.
5. **O host de vídeo é um subdomínio opaco** (`vid<id>.hclod.qzz.io`)
   — o mesmo nos 3 títulos hoje, mas nada garante que não mude por
   título ou por época. O provider não deve fixar o host: extrai a
   URL inteira da página a cada request.

## 7. É fonte pública de terceiro?

Sim — **site público, sem login, sem credencial, sem token pessoal**.
O vídeo é servido a quem buscar a página do título, como o PrimeFlix.
Não há nada do autor do KingVod no que o piloto precisaria usar: a
página, a assinatura e o vídeo são todos do site `watchplay.shop`.
O único cuidado é o de sempre: é fonte de terceiro sem permissão
conhecida, sujeita a mudanças unilaterais do operador do site.

## 8. Compatibilidade com o piloto

- **Modelo:** cabe no padrão PrimeFlix — 1 fetch de página + regex,
  sem JS, sem API. Node com `fetch` global basta.
- **Headers no stream:** `behaviorHints.proxyHeaders.request` com
  `User-Agent` (Chrome) + `Referer: <página do título>` — o campo já
  existe em `lib/streams.js` e o MovieBox já o usa. `Origin` é
  opcional (o KingVod manda; os testes provam que UA + Referer
  bastam).
- **Timeout:** ~1,5 s por título — folgado nos 30 s.
- **Título do stream:** `WatchPlay · 720p · Dublado` (seguir o
  padrão dos outros providers: qualidade + áudio no `title`).
- **Atenção ao cache:** ver ressalva 1 do §6 — o cache de 10 min do
  piloto precisa de exceção para este provider.

## 9. O que seria preciso para portar (sem implementar)

1. Novo arquivo `providers/watchplay.js` com `getStreams(tmdbId,
   mediaType, season, episode, info)`:
   - Montar a URL da página: filme
     `https://v2.watchplay.shop/movie/<imdbId>`; série
     `https://v2.watchplay.shop/tvshow/<imdbId>/<s>/<e>/`
     (o `index.js` já tem o `imdbId`; o site aceita IMDb id direto,
     não precisa do TMDB id).
   - `fetch` com UA de navegador. **404 → devolver `[]`**
     (título/episódio não está no site). Outro erro → `[]` (o
     `withTimeout` do piloto já isola a falha).
   - Extrair do HTML a URL `…/playlist.m3u8?md5=…&expires=…` e o
     `MyPlayerAudio` (regex sobre `createMyPlayer({…url:"…"…})` ou
     sobre o `window.MyPlayerAudio`).
   - Devolver 1 stream: `{ url: <assinada>, quality: '720p',
     title: 'Dublado', headers: { 'User-Agent': <Chrome>,
     'Referer': <página do título> } }`.
2. Registrar no `index.js` (ordem: depois dos 3 atuais — é
   fallback, não prioridade) e resolver a ressalva do cache: ou
   excluir o watchplay do cache compartilhado, ou TTL curto só
   para ele (ex.: 3 min), ou re-resolver por request.
3. Testar na VM: CdD e BB 1x1 devolvem 1 stream cada; título
   inexistente devolve `[]`; medir o tempo (< 5 s).
4. **Testar no celular do Davi** (o passo que decide): abrir CdD e
   BB 1x1 no Nuvio com só o watchplay — confirmar que o vídeo toca
   (Referer chega aos segmentos) e que o áudio é dublado PT-BR.
5. Se o celular provar, subir como 4º provider; se der 403 no
   player, a causa provável é o Referer não chegar aos segmentos —
   aí o port trava até haver outro mecanismo de header.

## Próximo passo sugerido

Se o Davi quiser: implementar o provider como descrito no §9 (é
pequeno — 1 arquivo + registro + exceção de cache), testar na VM e
depois no celular dele. Se o celular tocar, o piloto ganha um 4º
provider dublado 720p para os títulos que MovieBox, VenoPlay e
PrimeFlix não cobrem.
