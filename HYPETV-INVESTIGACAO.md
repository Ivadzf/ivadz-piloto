# Investigação: `hypetvbr.com` (HypeTv) — dá para portar para o King Cine?

Data: 2026-12-06 · Testes feitos da VM (curl + leitura do JS, sem navegador, sem login).
Títulos de controle: Cidade de Deus (2002) e Breaking Bad (2008) — ambos estão
no catálogo de descoberta do site, mas a cadeia de vídeo não pôde ser percorrida
(motivo no veredito).
Ponto de partida: achado pelo Davi no MegaThread. **Não confundir com o
`hypeflixhit.com`**, investigado em 2026-11-09 — aquele só duplicava
plenoflu/vaiquecol e não tinha fonte própria (ver
`~/workspace/nuvio-plugin/auditoria-2026-11-09.md`).

**Veredito: NÃO PORTÁVEL — o HypeTv não é um site de fontes, é um cliente
Xtream Codes com o vídeo atrás de verificação humana. A home e a API de
metadados respondem sem gate (`api/discover` com 880 títulos, incluindo Cidade
de Deus e Breaking Bad), mas o proxy que serve as listas e os streams,
`api/x/`, devolve `403 {"error":"Confirme que você é uma pessoa para
continuar","humano":true}` para qualquer fetch sem sessão verificada — e o
`GET api/humano` confirma `{"precisa":true,"chave":"0x4AAAAAAGiNye62jR-j0f4X"}`:
o site exige Cloudflare Turnstile no navegador antes de liberar qualquer
lista/stream. Resolver Turnstile é furar captcha — fora das regras do Davi.
Além disso, `api/lists` devolve `[]` anonimamente (nenhuma lista embutida
exposta), e o servidor Xtream real + credenciais ficam escondidos atrás do
proxy `api/x/<id>` (usuário/senha `-` no cliente) — não há fonte pública para
portar, nem com a verificação resolvida.**

Nenhuma credencial, token ou URL assinada está colada neste relatório.

---

## 1. O que é o site hoje

- **App SPA, não site de embeds.** Home (`/`, 200, 7,5 KB) é um shell Vite/React
  (`assets/index-B4EPMPeP.js`, 652 KB, build de 2026-12-06) em PT-BR, com
  PWA/manifest e até build legado para TV antiga (`/tv-antiga/`). Nome:
  **HypeTv**, com um modo "HypeMeet" (salas/chamadas — `api/call` é WebSocket
  de sala, não tem a ver com vídeo).
- **O que ele faz:** cliente de listas **Xtream Codes** — filmes, séries, TV ao
  vivo (com EPG), mais transmissões de Kick/Twitch e placar de e-sports
  (`api/major`, via PandaScore). O usuário conecta listas Xtream próprias
  (por URL `player_api.php` + usuário/senha, ou por código — `api/call`,
  `api/dev`) e o app toca tudo com metadados TMDB por cima.
- **Catálogo (só metadados):** `GET api/discover` → 200, 62 KB, 12 fileiras
  (6 de filmes, 6 de séries), **880 títulos** — Top 10 da semana, Premiados,
  Aclamados e gêneros. Cada título só tem `title`/`original`/`year`
  (ex.: `{"title":"Cidade de Deus","year":"2002"}`). Não há IDs de vídeo
  aqui: o discover é a vitrine TMDB, e os itens são casados com os itens
  das listas Xtream do usuário (`As(títulos, lista)` no JS).
- **Sem embeds de terceiros conhecidos:** nada de megaembed, vidsrc,
  superembed, warezcdn, vidcloud, streamtape, filemoon, dood ou mixdrop no
  JS. Os únicos players externos são Twitch (`player.twitch.tv`) e Kick
  (`api/kick/<canal>.m3u8`, ao vivo).

## 2. A cadeia de vídeo — onde ela morre

A cadeia, lida no JS (`assets/index-B4EPMPeP.js`):

1. **Listas:** `GET api/lists` → devolve as listas embutidas ("lista do
   HypeTv" / "Lista da sala"), cada uma virando `{id: "server-<id>",
   type: "xtream", server: "api/x/<id>", username: "-", password: "-"}`.
   **Testado: `api/lists` devolve `[]` anonimamente** — nenhuma lista
   embutida exposta sem sessão.
2. **Proxy Xtream:** `api/x/<id>/player_api.php?username=-&password=-` →
   o proxy do site repassa para o servidor Xtream real (URL + credenciais
   reais ficam no servidor do HypeTv, nunca no cliente) e devolve as
   categorias e streams (`get_live_categories`, `get_live_streams`,
   `get_vod_categories`, `get_vod_streams`, `get_series_categories`,
   `get_series`). Filmes viram `movie/<id>.<ext>`, séries
   `series/<id>/<ep>.<ext>`, ao vivo `live/<id>.m3u8|ts`.
3. **O gate:** `GET api/x/` e `GET api/x/1/player_api.php?...` →
   **HTTP 403 `{"error":"Confirme que você é uma pessoa para continuar",
   "humano":true}`**. O proxy só responde depois da verificação humana.

Ou seja: a cadeia existe e é padrão Xtream, mas o passo 1 já vem vazio e o
passo 2 exige a verificação — **não foi possível resolver nenhum stream
(Cidade de Deus, Breaking Bad 1x1 ou qualquer outro)**, nem chegar a uma
URL de vídeo.

## 3. O gate: Turnstile (`api/humano`)

- `GET api/humano` → 200 `{"precisa":true,"chave":"0x4AAAAAAGiNye62jR-j0f4X"}`.
- Na abertura (exceto dentro de frame), o app consulta `api/humano`; se
  `precisa === true`, abre tela cheia com o widget do Cloudflare Turnstile
  (`challenges.cloudflare.com/turnstile/v0/api.js?render=explicit`) —
  texto na tela: *"Só um instante — Estamos conferindo que tem uma pessoa
  aí, não um robô. Leva um segundo e não pede cadastro."* — e faz
  `POST api/humano` com `{token}` do Turnstile. Só então a sessão é
  liberada e o `api/x/` passa a responder.
- O Turnstile é um captcha do Cloudflare: **não há como resolvê-lo em
  Node sem navegador, e furá-lo está fora das regras do Davi** — mesmo
  que a sessão durasse (o código sugere revalidação periódica), o addon
  precisaria de um navegador real no servidor a cada sessão.

## 4. O que o site NÃO é (e por que não adiciona nada ao King Cine)

- **Não é uma fonte de vídeo.** Não há player próprio nem CDN próprio de
  VOD: o vídeo vem dos servidores Xtream das listas (do usuário ou do
  próprio HypeTv, escondidos atrás do proxy).
- **Mesmo sem o gate, não haveria o que portar:** o servidor Xtream real
  e as credenciais nunca aparecem no cliente — o proxy `api/x/<id>` é o
  único endereço visível, e ele exige a sessão verificada. Portar o
  `api/x/` como "provider" seria depender do site inteiro (e da sessão
  Turnstile dele) como proxy — frágil e fora do modelo do King Cine.
- **Regra dura do Davi:** Xtream com credencial embutida é barrado
  (caso meuvod/FidalGO). Aqui nem as credenciais existem para embutir —
  elas estão no servidor do HypeTv.
- **Não duplica os providers atuais:** não usa MovieBox, PrimeFlix,
  WatchPlay, BRFlix, Kairou, CineAgora, EmbedMovies nem RedeFlix — usa
  listas Xtream, um modelo diferente (e fechado) do que o King Cine faz.

## 5. Outros endpoints (só para referência)

- `api/discover` (200, metadados TMDB), `api/ratings`, `api/similar`,
  `api/saga`, `api/trailer`, `api/pessoa`, `api/skip`, `api/legenda`,
  `api/legendas` — metadados/legendas, sem vídeo.
- `api/epg`, `api/airing` — 404 sem parâmetros (guia de TV ao vivo).
- `api/kick/<canal>.m3u8` — ao vivo do Kick via proxy.
- `api/apoiadores` (200) — lista de apoiadores com doações em BRL
  (mensagens "Canais", "Canais id - ..." — gente pagando por listas de
  canais, o que reforça que o negócio do site são as listas Xtream).
- `api/conta` — 404 sem id (conta/sessão, `api/conta/<id>`).
- `api/report` — telemetria de erro de boot do app.

## 6. Conclusão

**NÃO PORTÁVEL.** Dois bloqueios independentes, qualquer um sozinho já
bastaria: (1) o vídeo só existe atrás de Cloudflare Turnstile
(`api/humano` + `api/x/` 403 sem verificação) — furar captcha é
proibido; (2) não há fonte pública para portar — o servidor Xtream e as
credenciais ficam no servidor do HypeTv, e `api/lists` devolve `[]`
anonimamente. O site pode ser útil como app para quem já tem lista
Xtream, mas não alimenta o King Cine. Não há passos de implementação —
nada a portar. Se um dia o `api/lists` passar a expor listas públicas
sem verificação, valeria re-checar; hoje, não.
