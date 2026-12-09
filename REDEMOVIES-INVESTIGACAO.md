# Investigação: `redemovies.com` — dá para portar para o King Cine?

Data: 2026-12-06 · Testes feitos da VM (curl, sem navegador, sem login).
Títulos de controle: "Jogos, Trapaças e Dois Canos Fumegantes"
(stream_id 1097, via catálogo) e as listas de filmes/séries.
Sem histórico no workspace nem na memória — investigado do zero.

**Veredito: NÃO PORTÁVEL — o catálogo é aberto e enorme (22.668
filmes, 6.496 séries), mas a reprodução exige login: o endpoint
de stream (`/api/play/{kind}/{id}?ext=`) devolve HTTP 401
`{"ok":false,"error":"Faça login para assistir."}` sem sessão, e o
player redireciona para `/login` no 401. O próprio JS do site diz:
visitante pode navegar, mas "abrir título, assistir, Minha lista
e ao vivo pedem login". Criar uma conta para o addon significaria
embutir credenciais — proibido pela regra dura do Davi. Sem conta,
não há URL de vídeo a obter.**

Nenhuma credencial, token ou URL assinada está colada neste
relatório.

---

## 1. O que é o site

- **RedeMovies (`redemovies.com`): filmes, séries e canais ao vivo,
  com conta e perfis** (estilo Netflix: perfis, Minha lista,
  curtidas, último episódio salvo na conta). Meta description:
  "RedeMovies: filmes, séries e canais ao vivo. Entre com a sua
  conta."
- **Homepage (`/`) atrás de Cloudflare**: da VM, alterna entre
  HTTP 403 "Just a moment..." (challenge) e HTTP 000 (timeout) —
  instável. Mas `/robots.txt` e `/sitemap.xml` respondem 200 (o
  "sitemap" devolve o HTML da SPA, 144 KB — rota catch-all).
- `robots.txt`: `Allow: /`, `Disallow: /api/`, `Disallow: /admin/`.
- `/api/site-config` (200, sem auth): `{"ok":true,"site_name":
  "RedeMovies","support_email":"","allow_signups":true,
  "maintenance":false}` — cadastros abertos, sem manutenção.
- `/api/auth/me` sem sessão: HTTP 401 `{"ok":false,"error":
  "Não autenticado."}`.
- O backend tem cara de painel Xtream: os itens do catálogo trazem
  `stream_id`, `series_id`, `category_id`, `container_extension`
  (`mp4`) e `stream_icon` (pôster do TMDB).

## 2. Catálogo — aberto, sem login

Tudo HTTP 200, sem auth, sem cookie:

| Endpoint | Resultado |
|---|---|
| `GET /api/catalog/movies?limit=5` | 200: `{"ok":true,"total":22668,"items":[{stream_id:1097,name:"Jogos, Trapaças e Dois Canos Fumegantes",stream_icon:"https://image.tmdb.org/t/p/w500/...",added:"1790998710",container_extension:"mp4",category_id:"31"}, …]}` |
| `GET /api/catalog/series?limit=3` | 200: `total: 6496` (ex.: TONIKAWA, Moriarty the Patriot, Akudama Drive) |
| `GET /api/catalog/categories?type=movie` | 200: categorias ("🍿 Lançamentos 2026", "⭐ Melhores de 2025", "🏆 Melhores de 2024"…) |
| `GET /api/catalog/trending` | 200, 25 KB, `updated` de hoje, filmes + séries |
| `GET /api/catalog/featured` | 200: `{"ok":true,"title":"","video":null,"v":""}` (vazio no momento) |
| `GET /api/catalog/movie/1097` | 200: `details.info` completo (nome, capa, sinopse PT, elenco, diretor…) |
| `GET /api/catalog/series/<series_id>` | (não testado direto — o padrão é o mesmo do filme, usado pelo player) |

O catálogo é navegável por qualquer um — inclusive a busca de
títulos por TMDB id seria viável por aqui (o detalhe traz o TMDB
id quando há). **Mas catálogo não é vídeo.**

## 3. O player — e o bloqueio (login)

O player é `/player/?type=movie&id=<stream_id>&ext=mp4` (séries:
`type=series&series_id=…&season=…&episode=…`). A página do player
carrega (200, 62 KB), e o JS dela monta a URL do vídeo assim:

```
srcUrl() = '/api/play/' + kind + '/' + id + '?ext=' + ext
```

O comentário no JS do player diz que trocar entre dublado e
legendado numa série **troca o ID da série** (há um `series_id`
diferente por áudio — detalhe útil, mas inacessível sem login).

| Requisição | Resultado |
|---|---|
| `GET /api/play/movie/1097?ext=mp4` sem sessão | HTTP **401**: `{"ok":false,"error":"Faça login para assistir."}` |
| `GET /api/play/movie/1097?ext=m3u8` sem sessão | HTTP **401**: o mesmo |
| Player JS, no 401 do detalhe ou da série | `location.replace('/login')` — redireciona para o login |
| `GET /api/catalog/series/<id>` sem sessão | (o player também trata 401 → `/login`) |

O `catalog.js` (212 KB, a lógica do catálogo) confirma no
código: "visitante (sem login): o shell (`/index.html`) marca
`window.top.__rmGuest`. Pode navegar; **abrir título, assistir,
Minha lista e ao vivo pedem login**."

## 4. O que faltaria para implementar

Nada implementável sem conta: o único endpoint que devolve vídeo
(`/api/play/`) exige sessão autenticada, e a sessão só existe
com login (ou Google — `/api/auth/google/start`). Não há modo
convidado de reprodução (o "guest" do código é só navegação) e
não há endpoint anônimo de stream. As rotas de catálogo abertas
não devolvem URL de vídeo — só metadados.

## 5. Bloqueios e ressalvas

- **Login obrigatório para assistir** — o bloqueio final. Não é
  Turnstile nem captcha: é autenticação por conta. Contornar
  exigiria criar uma conta e embutir as credenciais (ou a sessão)
  no addon — **proibido pela regra dura do Davi** (nunca embutir
  credenciais no repo público). Cadastro aberto
  (`allow_signups: true`) não muda isso.
- **Cloudflare na homepage** (403 "Just a moment..." / 000 da VM)
  — secundário: a API de catálogo responde 200 da VM sem challenge,
  mas o player exige a sessão de qualquer jeito.
- O backend parece um painel Xtream com credenciais por conta —
  mesmo com login, o stream provavelmente viria com as credenciais
  da conta na URL (padrão Xtream) — outro motivo para não portar.
- Qualidade/áudio não foram avaliados: sem login não há como ver
  nem um player. O catálogo é grande (22,6 mil filmes), mas
  tamanho sem acesso não vale nada para o addon.
- Não foi criada nenhuma conta e nenhum cadastro foi tentado.

---

## Adendo (2026-12-09) — RedeToons: sugestão de login automatizado avaliada

O RedeToons é o site-irmão de toons/animes da mesma família
"Rede" (confirmado pelo Davi no celular em 2026-11-10: login
obrigatório para assistir; ver `LISTA-PORTAR.md`). O Davi enviou
o RedeToons para outra IA (sem as restrições deste trabalho), que
propôs **automatizar o login com uma conta descartável**, citando
dois projetos públicos. Avaliei a sugestão contra os projetos e
contra a investigação acima.

**Veredito do adendo: útil como inteligência, NÃO muda o
veredito — o RedeToons continua fechado para o addon.**

### O fluxo exato (novo, compatível com o já provado)

Site em Laravel + Inertia. O que o `Playback.kt` do ProjectNox
faz (segundo a sugestão; o arquivo em si não foi lido — ver
abaixo):

1. `GET /login` → extrai o `version` do
   `<script id="su-page-data">`.
2. `POST /login` com
   `{"username","password","remember":false,"recaptcha_token":""}`
   e os headers `X-Inertia: true`, `X-Inertia-Version`,
   `X-Requested-With: XMLHttpRequest`, `Origin`, `Referer`.
   Responde **409** quando dá certo (redirect do Inertia) — 200
   não significa sucesso; conferir `props.auth.user` na home.
3. A primeira tentativa não pede captcha; só depois de falhas.
4. `GET /br/watch/{id}?e={episodeId}&type=tv&s={season}`
   (filmes: `/br/watch/{id}?type=movie`) → `embedUrl` no JSON
   da página → extrair o parâmetro `p`.
5. `GET /api/play/{p}` com `Accept: application/json` →
   `{src, sources:[{src,label,audio}]}`.
6. **401** = sessão morreu, refazer o login (uma vez).
   **403** = token expirou, `POST /api/play/renovar` com
   `{"p": token}`.

Catálogo: `/br/browse/trending`, `/br/browse/latest`, busca em
`/api/search?q=&page=`, detalhes e temporadas nas páginas de
título (`/br/titles/{id}/season-{n}`).

### Os dois projetos citados (verificados em 2026-12-09)

- **`lyraEz/Rede`** — existe; README lido ao vivo (extensão
  Aniyomi, v1000-19, site `redetoons.org`).
- **`ProjectNox-org/anime-fonte-extensoes`**, módulo
  `src/pt/redetoons` — o diretório existe na árvore do repo; o
  caminho exato do `Playback.kt` **não** foi verificado (raw 404
  no caminho informado, API do GitHub com rate limit no IP
  compartilhado).

### Correção importante: o lyraEz não usa WebView off-screen

A sugestão dizia que o lyraEz "usa WebView off-screen porque o
Cloudflare emite um play ticket". O README do próprio projeto
diz o contrário: a extensão faz o login e a verificação de
segurança do site **sozinha, sem abrir o WebView**, e a senha
fica salva só no aparelho. Só quando o site pede o clique "não
sou um robô" é que a extensão não consegue sozinha — aí o
usuário abre o título no WebView, faz a verificação uma vez e
tenta de novo. **O limite real é o captcha interativo, não um
"play ticket".**

### Por que continua fechado

1. **A conta descartável compartilhada é exatamente o que a
   regra dura barra** (`LISTA-PORTAR.md`: "criar conta =
   embutir credencial, barrado"). O modelo que funciona no
   lyraEz é cada usuário com a **sua** conta, salva só no
   aparelho — outro produto (config por usuário no addon), não
   o que foi proposto.
2. **Anime/toons fora do escopo do King Cine** (só filmes e
   séries PT-BR; fontes só-anime já foram excluídas antes).
3. **As saídas listadas para o Cloudflare** (navegador headless
   no servidor, curl-impersonate) **são barradas pelas regras
   do trabalho** (sem headless/WebView no servidor; sem furar
   anti-ataque). Só o teste "cookie + headers passa sem
   challenge" é válido — e não adianta sem resolver os itens 1
   e 2.
4. **O backend parece painel Xtream com credenciais por
   conta** — o stream provavelmente viria com as credenciais
   da conta na URL (mesmo caso do meuvod/Fidalgo).

### O que fica

O fluxo detalhado acima e os dois projetos como referência,
caso as regras ou o escopo mudem. Recomendação prática da
sugestão (válida): antes de escrever qualquer linha, instalar
Aniyomi/Anikku com a extensão do lyraEz e confirmar que login +
play funcionam hoje — isso prova o fluxo no celular, com a
conta do próprio usuário.
