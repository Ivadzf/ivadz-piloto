# Análise: GuiRepo TV — como ele pega os canais do RedeCanais, e dá para portar ao King Cine?

Data: 2026-12-06 · Testes feitos da VM (curl + addon no ar, sem navegador, sem login).
Alvo: repo `guilhermehanti/guirepo` (branch main, head `2940c830`, 2026-12-05) e o addon no ar
`https://guirepo-tv-addon.guirepo.workers.dev/manifest.json` (v1.2.9).

**Veredito: NÃO PORTÁVEL DO BEAMUP (atualizado 2026-12-06, após o probe) — o mecanismo é
válido e resolve o problema antigo ("espelho instável / URL não extraível"), mas o teste
decisivo foi feito e o IP do servidor BeamUp NÃO passa no challenge: o probe `/_probe`
deployado no King Cine (2026-12-06 18:41 UTC) devolveu `www10.redecanaistv.in` → 403
`challenge: true` ("Just a moment..."), `redecanais.ga` → 403 `challenge: true`, e os
dois `.by` (rota Vulgata) → timeout. Ou seja: as duas rotas (DooPlayer e serverforms.api
com sessão) morrem no mesmo muro — o challenge bloqueia antes mesmo de qualquer sessão
ser criada. Portar o código agora adicionaria um provider que não devolve nada. Só
voltaria a ser portável se os espelhos saíssem do challenge ou o addon mudasse de IP
(servidor). A rota `/_probe` foi removida do código logo após o teste (commit `2b79dbc`).**

Nenhuma credencial, token ou URL assinada está colada neste relatório.

## 1. Arquitetura do GuiRepo TV

- **Addon Stremio em JavaScript** (Node/Cloudflare Worker), tipo `channel`, `idPrefixes: ["grtv:"]`,
  recursos `catalog` + `meta` + `stream`. Manifest `com.guirepo.tv.br`, v1.2.9,
  nome "GuiRepo TV & Esportes BR", logo do BRFlix.
- **5 providers de TV ao vivo**: BRFlix TV, EmbedTV, TV a Cabo, RedeCanais TV e Rei dos Embeds.
  Os canais são unificados por nome normalizado (`normalizeChannelKey` em `src/http.mjs`):
  "SporTV HD", "SporTV 1 FHD" e "SPORTV" viram um único canal `grtv:ch:sportv` com
  streams de várias fontes.
- **O catálogo NÃO é scrape ao vivo por request**: é um **snapshot pré-construído**
  (`src/catalog-snapshot.mjs`, 277.929 bytes, 435 canais) servido do cache do Worker e
  atualizado por `catalog-refresh.mjs`. Se um provider devolve 0 canais na atualização,
  o último catálogo bom é reutilizado (`lastGoodCatalogs` em `src/aggregator.mjs`) —
  é por isso que o catálogo continua anunciando "5 fonte(s): ... RedeCanais TV" mesmo
  com a resolução ao vivo falhando.
- **Streams são resolvidas ao vivo por request** (`resolveStreamsById`): cada provider
  resolve seus alvos em paralelo, e há um **probe** que baixa a playlist e o primeiro
  segmento e marca as não confirmadas ("Disponibilidade nao confirmada") — mas ainda
  as devolve.
- **Proxy de playback** (`src/playback.mjs`): para streams "renováveis" o addon NÃO
  entrega a URL do upstream ao player. Ele serve `/live.m3u8?id=...&p=...&label=...` —
  o Worker baixa a playlist do upstream com os headers certos, reescreve as URLs dos
  segmentos (proxyando por `/seg.ts?u=...` quando o host precisa, ex.: `.txt`,
  `bombrilhoso.lat`, `cloudfront-net.lat`) e **renova** a stream (re-resolve) quando o
  upstream devolve 401/403/410. Ver §6: esse mecanismo é relevante para o King Cine
  por outro motivo.

## 2. O provider RedeCanais — a cadeia completa

Código: `guirepo-tv-addon/src/providers/redecanaisTV.mjs` (11.966 bytes). Sem login,
sem credencial — só scrape + headers (UA de navegador + Referer).

### 2.1. Catálogo — duas fontes, dois espelhos

- **Espelho 1 — `https://www10.redecanaistv.in`** (não o www17 do problema antigo):
  `getInPages()` percorre a homepage paginada e extrai os cards `<article>` com links
  `/ao-vivo/...` (nome + pôster). Depois cada página agrupada é expandida em canais
  individuais pelas opções `<li data-post data-nume data-type>` (ex.: "HBO", "HBO 2",
  "HBO Plus" viram 3 canais).
- **Espelho 2 — `https://redecanais.ga/canals-de-tv/`**: `getGaChannels()` extrai os
  `<a>` com `<img>` da lista de canais.
- Nomes são categorizados por palavra-chave (`categorize()`: Esportes, TV Aberta,
  Filmes e Séries, Infantil, Notícias, Documentários, Variedades) e canais +18 são
  filtrados (`isBlocked()`).

### 2.2. Resolução da stream — o ponto que resolve o problema antigo

`resolveRedeCanaisTvChannel(target)` (espelho www10):

1. `GET` na página do canal com `Referer: https://www10.redecanaistv.in/`.
2. Extrai `var dtAjax = {"player_api": "https://www10.redecanaistv.in/wp-json/dooplayer/v1/"}`.
   **Este é o pulo do gato**: em vez de raspar o HTML do player (o que falhava no
   www17), o provider chama a **API JSON estruturada do DooPlayer** (o tema WordPress
   do site): `GET {player_api}{data-post}/{data-type}/{data-nume}` → JSON `{embed_url}`.
3. `resolveInEmbed(embed_url)` — até 4 saltos:
   - se a URL for do EmbedTV (`w1.ebtv.lat` / `embedtv.cc` etc.), delega para
     `resolveEmbedTvPlayer` (ver §2.3);
   - senão baixa a página, **decodifica o HTML ofuscado** (`decodeRdcHtml()`: chunks
     embaralhados + `atob` + XOR com chave — replicável em Node com `Buffer`/`atob`);
   - extrai streams `data-c` (`extractDataCStreams()`: base64 invertido → JSON com
     array `u` de URLs) ou um `.m3u8` direto por regex;
   - senão segue o `<iframe>` seguinte; se houver `atob('...')` + `.reverse()`,
     decodifica o XOR do mesmo jeito.

`resolveGaChannel(url)` (espelho .ga): procura o iframe
`player\d*/live.php|server.php`, baixa o player e extrai `var SRC = "..."` ou um
`.m3u8` por regex; se houver iframe aninhado, volta para `resolveInEmbed`.

### 2.3. O fallback EmbedTV — onde a URL final geralmente sai

`resolveEmbedTvPlayer(playerUrl)` (`src/providers/embedtv.mjs`): baixa a página do
player `w1.ebtv.lat/<slug>` com `Referer: https://embedtv.my/` e extrai a URL por
ordem: `const src = "..."`, `startPlayer("...")`, ou `data-stream="..."`. Devolve a
stream com `proxyHeaders` (UA + `Referer: https://w1.ebtv.lat/` + `Origin` +
`Sec-Fetch-*`). Teste unitário (`test/redecanais.mjs`, com fetch mockado) confirma
a cadeia inteira: catálogo GA + www10, opção isolada, API `wp-json/dooplayer/v1`,
e identidade compartilhada com o EmbedTV.

## 3. Testes

| Teste | Resultado |
|---|---|
| `GET https://www10.redecanaistv.in/` (UA Chrome 131) | **HTTP 403** — página Cloudflare "Just a moment..." (challenge JS) |
| `GET https://redecanais.ga/canais-de-tv/` (UA Chrome 131) | **HTTP 403** — "Attention Required! \| Cloudflare" |
| `GET https://redecanais.ro/` (3º espelho, usado só pelo plugin Kotlin) | **HTTP 301** → `https://agenda-cultural-sul.pages.dev/` (domínio morto/reaproveitado) |
| Catálogo ao vivo `catalog/channel/grtv-canais.json` | HTTP 200, 100 metas na pág. 1; descrições dizem "5 fonte(s): ... RedeCanais TV" (texto do snapshot, desatualizado) |
| Snapshot no repo `src/catalog-snapshot.mjs` | 277.929 bytes, 435 canais, **923 menções a `redecanaistv`** |
| Streams ao vivo `grtv:ch:premiere-1` | 12 streams: BRFlix TV 4, Rei dos Embeds 8 — **RedeCanais 0** |
| Streams ao vivo `grtv:ch:premiere-2` | 12 streams: BRFlix TV 4, Rei dos Embeds 8 — **RedeCanais 0** |
| Streams ao vivo `grtv:ch:sportv` | 8 streams: BRFlix TV 4, Rei dos Embeds 4 — **RedeCanais 0** |
| Streams ao vivo `grtv:ch:espn` | 10 streams: Rei dos Embeds 6, BRFlix TV 4 — **RedeCanais 0** |
| Streams ao vivo `grtv:ch:combate` | 6 streams: BRFlix TV 4, Rei dos Embeds 2 — **RedeCanais 0** |

Ou seja: o catálogo (snapshot) anuncia o RedeCanais, mas a resolução ao vivo não
devolve nenhuma stream dele em nenhum dos 5 canais testados — enquanto os outros
providers resolvem normalmente nos mesmos canais. A causa mais provável é o bloqueio
do Cloudflare nos dois espelhos: o Worker também busca sem navegador e não executa
o challenge JS, então `fetchText` devolve `ok:false` e o provider retorna `[]`
(confirmado no código: qualquer `!res.ok` aborta a cadeia). Ressalva honesta: não
dá para ver os logs do Worker — a evidência é o comportamento ao vivo (0/5), não
uma prova de log.

## 4. Comparação com o problema antigo (remoção v2.2.4)

O motivo anotado em `provider-candidates.md` era: "espelho www17 instável, URL não
extraível. Servidor BR 2 = mgeb.lat, já coberto pelo VenoPlay".

- **"URL não extraível" — RESOLVIDO pelo método do GuiRepo**: a API `wp-json/dooplayer/v1`
  devolve `embed_url` em JSON, sem precisar raspar o player; e os decodes (XOR/atob,
  `data-c`, `var SRC`) cobrem os embeds ofuscados. Nada disso depende do www17.
- **"Espelho instável" — NÃO RESOLVIDO, só trocado de endereço**: o provider usa
  www10 + `.ga`; os dois hoje bloqueiam fetch sem navegador via Cloudflare, e o
  terceiro espelho (`.ro`) morreu. A instabilidade mudou de "espelho cai" para
  "espelho bloqueia bot".
- **"Servidor BR 2 = mgeb.lat, já coberto pelo VenoPlay"**: irrelevante hoje — o
  VenoPlay saiu do King Cine na v0.3.0 e o `mgeb.lat` era só um dos servidores do
  site; o provider do GuiRepo resolve por canal, não por servidor.

## 5. O que faltaria para portar ao King Cine

O King Cine hoje é stream-only de filmes/séries (`types: ["movie","series"]`,
`idPrefixes: ["tt"]`, `catalogs: []`). TV ao vivo é uma mudança de escopo, não um
provider a mais:

1. **Manifest**: `types: ["movie","series","channel"]`, `idPrefixes: ["tt","kc:ch:"]`
   (ou o prefixo que o Davi preferir), `resources: ["stream","catalog","meta"]` e
   `catalogs` com o catálogo de canais (gênero/busca/skip, como o GuiRepo).
2. **Provider `providers/redecanais.js`**: portar `redecanaistv.mjs` + o necessário
   de `http.mjs` (`fetchText`, `makeStream`, `extractDataCStreams`, `decodeRdcHtml`,
   `isBlocked`, `categorize`) e o fallback `embedtv.mjs` (`resolveEmbedTvPlayer`) —
   tudo JS puro, portável 1:1 para o Node do King Cine. O `atob` existe no Node 20.
3. **Catálogo**: o GuiRepo usa snapshot pré-construído + refresh periódico; o King
   Cine não tem cron nem Worker. Opções: (a) scrape ao vivo por request com cache
   (lento: 2 espelhos paginados + expansão por canal); (b) snapshot gerado offline e
   commitado no repo, atualizado manualmente (o catálogo envelhece quando os
   espelhos mudam); (c) começar só com `stream` (sem catálogo): o usuário abriria
   o canal por outro addon/catálogo — pouco útil, não recomendado.
4. **Resolver fresco por request**: as `embed_url` e as URLs finais expiram/rodam;
   nada disso pode ir para o cache de 10 min do piloto (mesma regra do WatchPlay).
5. **Teste decisivo antes de portar**: um probe no servidor BeamUp (o King Cine já
   roda lá) pedindo a homepage do www10 e do `.ga` com UA de navegador. Se o IP do
   BeamUp passar no challenge, o provider funciona de lá; se bloquear igual à VM,
   o port nasce morto — e aí só restaria o proxy de playback (§6) com o Worker do
   GuiRepo, o que não faz sentido copiar.
6. **Nada de credencial**: a cadeia do RedeCanais não pede login nem token. (Atenção
   separada: o BRFlix TV do GuiRepo devolve URLs Xtream com usuário/senha no caminho
   via `brflix.online/api/stream-proxy` — é o resolver do próprio site BRFlix, mas
   esse padrão NÃO deve ser copiado para o King Cine.)

## 6. Observação lateral — o proxy de playback resolve outro problema do King Cine

O `playback.mjs` do GuiRepo (`/live.m3u8` + `/seg.ts` + renovação) é a arquitetura
que resolveria o problema BRFlix/AOTV do King Cine sem tocar no AOTV: hoje o player
do AOTV ignora os `proxyHeaders` do addon e o Cloudflare do proxy BRFlix devolve
403 (provado 2026-12-06: toca no Nuvio, falha no AOTV). Se o King Cine servisse
o manifest e os segmentos **pelo próprio servidor** (como o GuiRepo faz), o player
não precisaria mandar header nenhum — o servidor buscaria com UA de navegador.
Custo: banda do BeamUp (o vídeo inteiro passaria por ele) e complexidade (rewrite
de playlist + renovação). Não faz parte deste port; fica registrado como a
alternativa ao fix no AOTV, caso o Davi prefira o contorno no addon.

## 7. Outros providers do GuiRepo (1–2 linhas cada)

- **BRFlix TV** (`brflixtv.mjs`): canais via `brflix.online`, streams são URLs Xtream
  através de `brflix.online/api/stream-proxy` (usuário/senha no caminho — ver §5.6).
- **EmbedTV** (`embedtv.mjs`): scrape de `embedtv.my`, player `w1.ebtv.lat`, extrai
  `const src` / `startPlayer` / `data-stream`; é o fallback que resolve a maioria
  dos embeds do RedeCanais.
- **TV a Cabo** (`tvacabo.mjs`): outro agregador de canais ao vivo (não aprofundado).
- **Rei dos Embeds** (`reidosembeds.mjs`): embeds de `reidosembeds.lat`, servidos via
  o `/live.m3u8` do Worker; foi quem mais devolveu streams nos testes (8/12 no
  Premiere 1).
- O repo ainda tem os **plugins Kotlin** de cada fonte (ex.: `RedeCanaisTV/`,
  `Vizer/`, `TopFlix/`), que usam os mesmos mecanismos (o `RedeCanaisTV.kt` usa
  o mesmo `dtAjax`/`player_api`, e cita `redecanais.ro` só para normalizar links
  antigos).

## 8. Comparação — GuiRepo x Vulgata: duas rotas diferentes para o mesmo vídeo

(O Davi perguntou no outro chat como o Vulgata gerava o "token" do RedeCanais.
Fonte: `workspace/nuvio-plugin/redecanais-notes/vulgata-analysis.md` — análise
estática do `plugin.video.vulgata` v1.0.11, 2026-11-09.)

**O "token" é o envelope do `serverforms.api`.** O Vulgata (Kodi, Python)
conseguia porque: (1) mantinha **sessão com cookies persistidos em disco**
(`requests.Session` + `MozillaCookieJar`, arquivo `cookies-cookies.txt` —
cookies `RCSESS`, `RCIP`, `__Host-rc-player`, `rc43_family_vod`); (2) fazia
POST no `serverforms.api` com header `X-RC-Envelope`, lendo os endpoints do
config da página do player (`forms_endpoint`, `decoder_endpoint`,
`meta#rc-encoder-data`, `meta#rc-page-config`); (3) decodificava o envelope
com o **XOR reverso** (`plain = reverse(atob(data)) XOR key` — o mesmo que já
tínhamos resolvido) e reimplementava a VM do player para extrair tokens;
depois resolvia via `download.api` (modos `direct-fhd` / `direct-normal` /
`direct-sd` + `proxy`). Hosts: `redecanais.by` e `redecanaistv.by`, player
`player3/server.php` e `player3/ch.php`.

**Por que o plugin do Nuvio falhava:** o sandbox não persiste cookies entre
fetches (cada `fetch` é independente, `Set-Cookie` não é exposto ao JS) — sem
sessão, o `serverforms.api` devolvia **HTTP 521** (confirmado 2026-11-09, sem
cookies, em `.by` e em `redecanaistv.by`). Ou seja: o "token só gerável no
navegador" era, na verdade, um **envelope ligado à sessão** — gerável fora do
navegador, desde que a sessão exista.

**O GuiRepo nem passa por esse caminho.** A rota dele (§2) não usa
`serverforms.api`, não precisa de sessão nem de token: página do canal →
API JSON do DooPlayer (`embed_url`) → decodes de embed → fallback EmbedTV.
É um atalho que desvia do envelope inteiro — quando os espelhos respondem.

**O que isso muda para o King Cine (Node):** as duas rotas são replicáveis
no servidor — o Node persiste cookies (jar em memória/disco) como o Vulgata
e faz os decodes do GuiRepo (`atob` existe no Node 20). O bloqueio do
sandbox do Nuvio **não se aplica** ao addon. Ou seja, existem **duas rotas
independentes** para o RedeCanais no addon (DooPlayer e serverforms.api com
sessão), e o probe do BeamUp (§5.5) vale para as duas: se o IP do servidor
passar no challenge dos espelhos, qualquer uma das duas funciona de lá; se
bloquear, as duas nascem mortas — e o token do Vulgata não salva nada,
porque a sessão nem chegaria a ser criada.
