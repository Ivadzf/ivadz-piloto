# Kydra Web — análise do site na Vercel (2026-12-10)

Site: `https://kydra-web.vercel.app/?source=pwa` (a pedido do Davi,
depois do print do modal "Login necessário"). É o site de
streaming do Kdss, NÃO o addon. Análise só da parte sem login —
nada de criar conta nem furar o login.

## Arquitetura

Next.js SPA na Vercel. O frontend não tem host de API embutido nos
chunks — tudo passa por rotas `/api/*` no mesmo domínio (BFF no
Vercel, o upstream real fica no servidor).

Rotas encontradas nos chunks (26 KB de HTML, 23 chunks, ~1 MB):
`/api/auth/me`, `/api/auth/logout`, `/api/profiles`,
`/api/progress`, `/api/public/track`, `/api/public/notice`,
`/api/tmdb`, `/api/sources`, `/api/presence`, `/api/play-token`,
`/api/favorites`, `/api/catalog`, `/api/avatar`.

## Aviso

`GET /api/public/notice` (público):
`{"global_notice": "APIs estão passando por atualizações!",
"global_notice_position": "top-center",
"global_notice_style": "urgent", "main_theme": "natal"}`.
É o aviso que o Davi viu no site.

## Fontes (`GET /api/sources`, público)

3 fontes, todas `kind: "native"`, com endpoint próprio:
- `fenixflix` — "Kydra API 2", `/api/fenixflix/resolve`,
  prioridade 1, **primária**.
- `fastcine` — "Kydra API 3", `/api/fastcine/resolve`,
  prioridade 2.
- `zapptv` — "Kydra API 1", `/api/zapptv/resolve`,
  prioridade 3.

## Play-token (o portão do login)

`POST /api/play-token` com
`{type, id, season, episode}` (`type` ∈ filme/serie/anime/dorama).
Responde `{status: "success", token, verified: true}` ou
`{kydra_block: ...}` — o `kydra_block` é o que abre o modal
"Login necessário" que o Davi printou.

Teste sem login, Matrix (tmdb 603): **200, token devolvido,
`verified: true`**. Ou seja: nem todo conteúdo exige login — só
alguns (o modal dizia "para acessar este lançamento").

## Resolve (o jeito escancarado de chamar a API)

O cliente monta `GET <endpoint>?type=<tipo>&id=<tmdb>&season=0&episode=0`
a partir do config do `/api/sources`. Testes sem login, sem token:

- `/api/zapptv/resolve` Matrix (tmdb 603): **200**.
  Devolve título, pôster, duração (8160), `kind: "hls"` e as
  qualidades: 1080p + 720p `vtinv`, `language: "pt_BR"`,
  `vipFlag: 0` — a mesma URL que já conhecíamos
  (`.../movie/4079384081/1080p/vtinv/1080p/pt_stream_0.m3u8`).
- `/api/zapptv/resolve` Duna 2 (tmdb 693134): **200**.
  Devolve a URL `baida`
  (`.../baida/2d5ff0915bd4bc99d4b957ddd86b78c021677089/1080p/index.m3u8`,
  1080p + 720p).
- `/api/zapptv/resolve` Shawshank (tmdb 278): **404, vazio**.
  O resolver novo NÃO tem Shawshank — mas o addon antigo no
  Render servia URLs `pirate` dele. O catálogo da API nova é
  diferente/menor. É a "atualização das APIs" na prática.
- `/api/fenixflix/resolve` Matrix: **502** (upstream fora do ar).
- `/api/fastcine/resolve` Matrix: **200**, mas devolve URL de
  proxy opaco (`https://addon.fastcine.cc/p/<token gigante>`) —
  mesmo padrão do Fênix, **não portável**.
- `/api/catalog` sem parâmetros: **400**
  ("Parâmetros de catálogo inválidos").

## Veredito

O site expõe a API mais que o addon: o `resolve` é público, sem
auth nos títulos testados, e resolve TMDB id → URL direto. Mas
**nada aqui vira fonte do King Cine**:
- `/api/zapptv/resolve` é o oráculo do Kdss com outro endereço —
  usar seria encadear o serviço dele, não portar uma fonte. E o
  serviço está no meio da migração, com login entrando por
  conteúdo (o Shawshank sumindo da API nova mostra o catálogo
  encolhendo). A decisão do Davi de não usar o Kydra (2026-12-10
  12:04) continua valendo.
- `fastcine` e `fenixflix` são proxies opacos (token na URL, host
  do dono) — fechados pela mesma regra do Fênix.
- O que a análise confirma de útil: o mapa TMDB id → resId
  existe no backend do Kdss (o resolver devolve o resId embutido
  na URL), mas ele só vive lá. P/ o `vtinv` a descoberta de resId
  pela busca aberta do ZappTV (`api.zapptv.fun`) já era conhecida
  e continua sendo o único caminho independente — e o `vtinv`
  sozinho já estava parkado.

## Adendo — recon da outra IA verificado (2026-12-10 13:02)

O Davi mandou o recon dirigido da outra IA. Rodei tudo que era
rodável da VM e corrigi as premissas com o que já estava provado.

### Service worker e manifest — confirmado

- `/sw.js` existe (7.936 bytes, 183 linhas, escrito à mão, sem
  Workbox). `NETWORK_ONLY = ['/api/', '/play', '/link-tv',
  '/admin', '/reseller']` — `/api/` e `/play` são SEMPRE rede.
  Comentário dele: "o token de player é de uso único, os dados
  são por sessão". Precache só tem shell (`/offline.html`,
  manifest, favicon, ícone). Nenhum host de upstream no SW.
- `/manifest.webmanifest` existe (PWA standalone,
  `start_url: "/?source=pwa"`). `/robots.txt` existe (`Allow: /`).

### Grep nos chunks — zerado

O grep exato dela (`aiphotoalbum|zapptv|vtinv|baida|pirate|
Bearer|x-api-key|/api/v[0-9]|Authorization`) nos 24 chunks do
site (1 MB): **zero ocorrências**. (Um grep anterior bateu por
engano nos `zapp-*.js` legados do app ZappTV que estavam em `~/`
— resultado descartado, não é do site.)

### Rotas próprias — não existem

`/api/health`, `/api/auth/session`, `/api/stream?imdb=tt0133093`,
`/api/stream?type=filme&id=603`: todas devolvem o HTML da SPA
(fallback do Next). Não há segundo oráculo — as únicas rotas de
resolve são as 3 do `/api/sources`.

### Correções às premissas dela

1. **"api.zapptv.fun aceita chamada de origem cruzada" — NÃO
   provado, e o contrário está provado.** O navegador NUNCA chama
   `api.zapptv.fun`: zero referências nos chunks, e o resolve vai
   pelo BFF do próprio site (`/api/zapptv/resolve`, server-side).
   O browser só fala com `kydra-web.vercel.app` e depois direto
   com o CDN (`aiphotoalbum1.com`) pelo `.m3u8`. Não há caminho
   CORS aberto p/ o ZappTV — o proxy é dele, no servidor.
2. **O login é DO SITE, não do ZappTV.** Evidência:
   `/api/auth/me`, `/api/auth/logout`, `/api/profiles`,
   `/api/progress` no mesmo domínio; play-token emitido pelo
   site; cliente usa `credentials: "same-origin"` (cookie de
   sessão); zero `Bearer`/auth do ZappTV nos chunks; SW diz
   "dados são por sessão". Se o backend dele usa uma conta
   ZappTV por trás, isso não é visível de fora — e não importa:
   usar o site como dependência já foi descartado pelo Davi.
3. **O HAR não revelaria o upstream.** O que o HAR do celular
   mostraria: `POST /api/play-token` + `GET /api/zapptv/resolve`
   (já mapeados e provados) + o `.m3u8` do CDN (já conhecido da
   resposta do resolve). A chamada servidor→ZappTV/Fênix nunca
   aparece num HAR. O HAR virou opcional, de baixo valor.
4. **Criar conta p/ pegar token — NÃO FAZER.** Mesmo que um
   token funcionasse, um provider não pode rodar em cima de conta
   de terceiros (caso meuvod, regra dura) — e o Davi já decidiu
   não usar o Kydra. O token ainda é de uso único (SW), então nem
   guardar adiantaria.
5. **Egress/IP-bound — já descartado.** As URLs do
   `aiphotoalbum1` dão 206 na VM e tocaram no celular do Davi:
   não são IP-bound. O cuidado com rate limit no Vercel dele é
   válido, mas não há harvest p/ fazer.
