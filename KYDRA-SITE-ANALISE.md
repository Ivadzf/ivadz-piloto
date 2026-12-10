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
