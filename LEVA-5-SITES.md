# Leva de 5 sites — ucinema, megafilmeshdonline, doramogo, encontrei, watched

Data: 2026-12-08 · Testes feitos da VM (curl + Node, sem navegador, sem login).
Títulos de controle: Cidade de Deus (TMDB 598 / `tt0317248`) e Breaking Bad 1x1
(`tt0903747`). O Davi mandou os 5 em 2026-12-08; o `watched.cx` é em inglês,
tipo o CineJoy, e se fosse portável iria no lugar do MovieBox (o CineJoy já
foi provado NÃO portável, então o watched era o candidato atual).

**Resultado: 0 de 5 portáveis. Nenhum substitui o MovieBox — o MovieBox FICA.**

## Vereditos

| Site | Veredito | Motivo em uma linha |
|---|---|---|
| `ucinema.so` | **NÃO PORTÁVEL** | Os 2 embeds que funcionam (vidsrc.me e smashystream/AnyEmbed) exigem Turnstile por desenho; e todas as fontes são agregadores em inglês, sem dublado (PT-only). |
| `megafilmeshdonline.art` | **NÃO PORTÁVEL** (da VM; pendente celular/BeamUp) | Única fonte é o `myembed.biz` (mesmo player do SeuSeriaDoTV, já no NÃO PODE), que devolve página estacionada (94.951 bytes) para qualquer UA da VM — gate por IP. CdD filme nem está no catálogo. |
| `doramogo.net` | **NÃO PORTÁVEL** (da VM; pendente celular/BeamUp) | Cadeia chega até o `.m3u8` 200 + `#EXTM3U`, mas todo segmento `.ts` devolve o mesmo arquivo-decoy de 2 s (191.572 bytes, md5 `e660ca41…`) — Cloudflare Bot Management nos hosts de mídia. |
| `encontrei.me` | **NÃO PORTÁVEL** | Não é streaming: fórum Invision Community ("ETV", pt-BR) fechado atrás de login + hCaptcha; zero conteúdo visível para visitante. |
| `watched.cx` | **NÃO PORTÁVEL** | Fechado por desenho: Turnstile + fingerprint de navegador + confirmação humana cross-device antes de qualquer stream; nenhuma URL de vídeo alcançável pelo servidor. **MovieBox FICA.** |

## 1. ucinema.so — NÃO PORTÁVEL

- O que é: streaming de filmes/séries, interface em PT no app que funciona.
  O site é **dois apps colados, e só um funciona**: a homepage é um app
  Next.js (chunks em `m.brightside.rest`, UI em inglês) que linka
  `/movie/<tmdb>` — **todos esses links estão quebrados** (200 com "Erro —
  Nenhum filme ou série com esse id", 6.625 bytes, testado em 598, 122, 238,
  155, 1007757, 1058424; `/browse/movie/<id>` dá 404 nginx). O que funciona
  é um app legado (template `dark-xt`) com URLs por slug. A homepage
  referencia `watched.cx` e `watched.cv` (o `watched.cx` é outro site desta
  leva). Sem login no app legado; sem app próprio no caminho do vídeo.
- Busca funciona no legado: `/search?keyword=cidade+de+deus` → 200, 8.725
  bytes, acha `/movie/city-of-god-2002`; `/search?keyword=breaking+bad` →
  200, 8.666 bytes, acha `/serie/breaking-bad-2008` ("Ruptura Total").
  Índice via slug; o player usa IMDb/TMDB id.
- CdD: `/movie/city-of-god-2002` → 200, 13.774 bytes, Stream #1–#5, **zero
  "dublado"/"legendado"** em todas as páginas. Player iframe `/mPlayer`
  → 200, 3.539 bytes; o JS resolve o embed via `GET /gStream?id=<streamN|
  movie|imdb:tt0317248>&movie=<mesmo>&is_init=false` + `X-Requested-With`
  → `{"success":true,"data":{"link":...}}` (sem captcha até aí). Os 5
  servidores: 2embed.cc, smashystream.com, databasegdriveplayer.xyz,
  vidsrc.me, player.vidplus.to.
- Onde morre, stream por stream (CdD):

  | # | Host | Resultado da VM |
  |---|---|---|
  | 1 | 2embed.cc | Sem resposta — curl 52 "Empty reply", 3 tentativas. Sem-www dá 301 p/ www. Não dá para dizer se é bloqueio por IP ou host fora do ar. |
  | 2 | smashystream → AnyEmbed | 200, 3.546 bytes, mas traz iframe do Cloudflare challenge-platform; o bundle mostra **Turnstile obrigatório** (`/api/v1/embed-attest`, `turnstile_required`). Muro por desenho. |
  | 3 | databasegdriveplayer.xyz | **404** nginx, 548 bytes — morto. |
  | 4 | vidsrc.me | Cadeia mais longa, morre no **Turnstile** (ver abaixo). |
  | 5 | vidplus.to | **403, 3.235 bytes, Cloudflare "Just a moment..."** — challenge gerenciado. |

- O caminho do vidsrc.me: `vidsrc.me/embed/tt0317248/` → 200, 81.226 bytes
  → `data-api="/vs_src.php?type=movie&id=tt0317248"` → 200, 211 bytes →
  `stellarconductornexus.com/embed/movie/tt0317248?vs=...` → 200, 9.809
  bytes → meta-API `data.vidsrc.sh/api.php?type=movie&imdb=tt0317248` →
  200, 470 bytes (título, `file_name` YTS 1080p, `"default_subs": []`, sem
  `stream_urls`) → player `/embed/player/movie/tt0317248?vs=...` → 200,
  18.198 bytes, CFG com `"turnstile":true`, siteKey
  `0x4AAAAAAFQ2DUc3K6LVn4hL`, `turnstileVerify: "/embed/verify.php"`,
  `"apiToken":""`. O comentário inline da própria página: *"Gated pages
  carry NO apiToken — the verify endpoint mints it after a solve"*.
  `GET .../api.php?type=movie&imdb=tt0317248&stream_urls` sem token →
  **403, 49 bytes: `{"status_code":"403","error":"invalid api token"}`**.
  Atrás do token as URLs ainda viriam cifradas (ChaCha20 + WASM por janela
  de 5 min) — mas o token só nasce após o Turnstile, e o `gateTicket`
  amarra o IP do requisitante. **Muro por desenho, não gate de IP.**
- BB 1x1: mesmo padrão (`/serie/breaking-bad-2008` → 200, 27.950 bytes →
  `/episode/breaking-bad-2008/S01E01` → 200, 11.404 bytes → `/sPlayer` →
  mesmos 5 servidores; stream1 → 2embed, stream4 → vidsrc, stream5 →
  vidplus).
- Idioma: PT na interface, mas **não é fonte PT** — os 5 servidores são
  agregadores de embed em inglês, nenhum marca dublado/legendado, e o
  meta-API do vidsrc devolve `default_subs: []`. Sem cadeia provada e sem
  evidência de dublado, não há o que portar dentro da regra PT-only sem
  aprovação explícita do Davi.
- O que falta: nada que mude o veredito. Um probe no BeamUp só serviria
  para vidplus (challenge CF, pode ser IP) e 2embed (empty reply) — e mesmo
  que passassem, continuariam sendo embeds em inglês.

## 2. megafilmeshdonline.art — NÃO PORTÁVEL (pendente celular/BeamUp)

- O que é: WordPress + tema DooPlay customizado ("mega-filmes-hd-ultra-
  playstore", v2.5.24), em **PT-BR**: "Mega Filmes HD — Assistir Filmes e
  Séries Online Grátis". Filmes e séries, dublados e legendados. Sem login
  para assistir e **sem captcha/Turnstile** (0 ocorrências na home, no
  episódio e no filme). A meta description cita um app "Mega Cinema", mas
  nenhum link de download/APK foi achado. Homepage 200, 100.615 bytes, sem
  Cloudflare na borda do site.
- Busca é o `?s=` do WordPress, mas **não filtra de verdade**: devolve uma
  lista genérica de 11 títulos para qualquer termo. Acha BB
  (`/series/assistir-breaking-bad-a-quimica-do-mal-online-gratis/`) e a
  série "Cidade de Deus: A Luta Não Para".
- **O filme Cidade de Deus (2002) NÃO está no catálogo**: varredura dos 35
  sitemaps de filmes + séries — a única ocorrência de `cidade-de-deus` é a
  série. `GET /filmes/cidade-de-deus/` → 404; WP REST
  `posts?search=cidade de deus` → `[]`.
- Cadeia (BB 1x1, provada até o muro): série → 200, 101.615 bytes;
  episódio 1x1 → 200, 64.485 bytes, **uma única opção de player**
  (`data-type='tv' data-post='35413' data-nume='1'`, "HD-DUBLADO", sem
  opção legendada nem 2º servidor); DooPlayer padrão, sem auth:
  `GET /wp-json/dooplayer/v2/35413/tv/1` → 200, 72 bytes:
  `{"embed_url":"https://myembed.biz/serie/1396/1/1","type":"iframe"}`.
- **Onde morre:** o embed. `GET https://myembed.biz/serie/1396/1/1` →
  **200, 94.951 bytes, mas é a página estacionada "Investidor.blog — FIIs,
  Ações e Educação Financeira"** (domínio estacionado, AdSense). 0
  ocorrências de `m3u8`/`mp4`/`jwplayer`. Byte-idêntico com UA de celular
  Android e com UA de Googlebot — **gate por IP, não por UA**.
- Filmes, mesmo muro: "Não Odeie" (CdD não existe no catálogo) →
  `GET /wp-json/dooplayer/v2/29015/movie/1` → 200:
  `{"embed_url":"https://myembed.biz/filme/tt8571674","type":"iframe"}`
  (filmes usam o IMDb id; séries usam id interno `1396`) →
  `myembed.biz/filme/tt8571674` → 200, 94.951 bytes, a mesma página
  estacionada.
- O que falta: (1) **teste no celular do Davi** (abrir o site, BB 1x1, ou o
  `myembed.biz/serie/1396/1/1` direto — precedente do SeuSeriaDoTV, mesmo
  `myembed.biz`: lá o player servia para IP móvel); (2) **probe no BeamUp
  (só com aprovação dele)**: se o IP do BeamUp passar no myembed.biz, a
  cadeia segue. **Mesmo que o probe passe, o port não é automático:** o
  myembed.biz é o player do SeuSeriaDoTV, já no NÃO PODE (gate por IP) —
  reabrir exigiria a prova do vídeo final a partir do BeamUp **e** decisão
  do Davi. E o site só tem 1 servidor por título (sem redundância).
- Caminho do port (se um dia destravar): busca `GET /?s=<termo>` (filtrar
  pelo título) ou sitemaps → página → `GET /wp-json/dooplayer/v2/<post>/
  <type>/<nume>` (sem auth) → `embed_url` do myembed.biz → resolver o
  iframe até o vídeo final.

## 3. doramogo.net — NÃO PORTÁVEL (pendente celular/BeamUp)

- O que é: **Doramogo** — "Assistir Doramas Online Grátis". Só doramas
  asiáticos (K/C/J-drama, lakorn) + filmes asiáticos; seções `/dorama`,
  `/episodios`, `/filmes`, `/generos/`. App só PWA. **Sem login, sem
  captcha, sem Turnstile** (zero ocorrências); só o cookie `__cf_bm` do
  Cloudflare na página do episódio.
- **Títulos de controle não existem no catálogo:** busca por "cidade de
  deus" e "breaking bad" devolve "0 doramas encontrados" (idem "squid
  game"). Título de teste usado: **Conspiração do Amor (Legendado)**,
  drama chinês, 24 eps; confirmados também The Air ep 1 e o filme A Vilã.
- Áudio/legenda como encontrados: o campo estruturado da página do título
  diz `Áudio: Legendado` ou `Áudio: Dublado` por título (o "Dublado e
  Legendado" do `<title>` é boilerplate de SEO). Conspiração = Legendado,
  The Air = Legendado, **A Pousada do Jae-seok = Dublado**, A Vilã =
  Dublado. Legenda PT-BR embutida no vídeo (hardsub): nenhum `EXT-X-MEDIA`
  de legenda/áudio no `.m3u8`, nenhum `.vtt`/`.srt` na página. Legendado
  PT-BR e dublado contam como PT pela regra do Davi. Sem TMDB/IMDb na
  página — índice é busca por texto + slug.
- Cadeia (Conspiração do Amor S01E02): busca `/search/?q=pousada` → 200,
  "2 doramas encontrados" (server-side, funciona); título
  `/series/conspiracao-do-amor-2025-legendado` → 200, 44.028 bytes, EP
  01–24; episódio `/temporada-1/episodio-02` → 200, 49.877 bytes. Player
  JWPlayer **direto, sem iframe de terceiro**. `urlConfig` inline no HTML,
  sem token/sessão: `base: forks-doramas.madfirebox.shop`, `PRIMARY_URL:
  ondemand.madfirebox.shop`, `FALLBACK_URL: forks-doramas.madfirebox.shop`.
  O JS monta `<Pt>/<slug>/<TT>-temporada/<EE>/stream.m3u8` (filmes:
  `<Pt>/<slug>/stream/stream.m3u8`).
- Master `.m3u8` — primário 403, fallback 200: primário →
  **403, 16.791 bytes**, Cloudflare "Error 403 — This bucket cannot be
  viewed" (R2), repetido 3x; fallback →
  **200, 10.419 bytes, `application/vnd.apple.mpegurl`, `#EXTM3U`**, 367
  segmentos `02_NNN.ts`, ≈ 30,7 min, sem `#EXT-X-KEY`, sem variantes.
- **Segmento — aqui morre:** sem `Referer` → **403, 4.560 bytes**,
  Cloudflare "Attention Required!". Com `Referer` da página do episódio →
  **302** → `https://www.cloudflare-terms-of-service-abuse.com/stream.ts` →
  **200, 191.572 bytes, `video/mp2t`**. Mas o arquivo é um **decoy**:
  ffprobe = 1 stream só, MPEG-2 640x480, **sem áudio**, 2,000 s — e **md5
  `e660ca41777183dc9d9b917d8a59d4ed` idêntico** para `02_000.ts`,
  `02_005.ts`, segmento do host primário, ep 1 de The Air e `stream_000.ts`
  de A Vilã. Todo `.ts`, de qualquer título/episódio/host, devolve esse
  clipe. O `.m3u8` é real (durações plausíveis), mas o conteúdo servido a
  este IP é um placeholder — Cloudflare Bot Management nos hosts
  `*.madfirebox.shop`.
- Generalização provada: The Air S01E01 → m3u8 200 (21.186 bytes), mesmo
  decoy; A Vilã (filme) → m3u8 200 (47.200 bytes) no host
  **`forks-filmes.madfirebox.shop`** (o padrão filmes no host
  `forks-doramas` dá 404), mesmo decoy; primário 403 em todos.
- O que falta: (1) **teste no celular do Davi** (IP residencial): abrir o
  ep 2 de Conspiração do Amor no site e ver se toca — prova se o vídeo
  real existe e o decoy é só gate de IP (precedente Netcine); (2) **probe
  no BeamUp (só com aprovação dele)**: repetir `.m3u8` + 1 segmento e
  comparar o md5 com `e660ca41777183dc9d9b917d8a59d4ed`. Se vier o decoy, o
  port morre aí — fetch server-side não passa o bot check do Cloudflare,
  e WebView/headless no servidor é proibido. Se vier vídeo real, o port
  destrava (via proxy do King Cine com `Referer` da página do episódio,
  obrigatório nos `.ts`).
- Caminho do port (se o vídeo real for provado no BeamUp): provider novo
  (`providers/doramogo.js`), fonte própria: busca `/search/?q=` → slug →
  página do título (campo `Áudio:` + episódios) → página do episódio →
  ler `urlConfig` inline → montar o `.m3u8` (host `forks-doramas` p/
  séries, `forks-filmes` p/ filmes) → servir via proxy do King Cine.
  Ressalva: doramas não cobrem CdD/BB — somaria um catálogo novo
  (doramas PT-BR), não substituiria nada; e a busca é por texto, sem TMDB
  no site (risco de falsos negativos em títulos traduzidos diferente).

## 4. encontrei.me — NÃO PORTÁVEL

- O que é: **não é streaming — é um fórum.** Invision Community (IPS 4),
  marca **"ETV"**, **pt-BR**, com PWA e link de Discord. Domínio novo
  (~5 meses, ~8,1 mil visitantes/dia, maioria Brasil). Nenhum texto de
  visitante descreve do que o fórum trata: nas páginas de login, registro
  e termos não há uma única ocorrência de "filme", "série", "stream",
  "download" ou "torrent". Google não indexa nenhuma página do domínio
  (`site:encontrei.me filme série` → 0 resultados); `robots.txt` é
  `Disallow: /` para tudo. Há um canal de Telegram @EtvGeek (notícias de
  cinema/séries em PT-BR) com o mesmo nome "ETV", mas nada o liga ao
  fórum. Não confundir com o grupo pirata ETTV (encerrado em 2021).
- A cadeia morre no passo 0:

  | Passo | Resultado |
  |---|---|
  | `GET /` | **301** → `/login/` (Cloudflare, `X-IPS-LoggedIn: 0`) |
  | `GET /login/` | **200, 15.941 bytes** — só o formulário (usuário/email + senha + **hCaptcha**) |
  | `GET /forums/`, `/discover/`, `/index.php?/forums/` | **→ `/login/`** (mesma página) |
  | `GET /search/` | **→ `/login/?ref=...`** (200, 16.022 bytes) |
  | `GET /sitemap.xml` | **301 → `/` → login** |
  | `GET /register/` | **200, 18.222 bytes** — registro aberto, mas com hCaptcha; criar conta = login, barrado pela regra dura |
  | `GET /terms/` | **200, 13.616 bytes** — vazio para visitante (só o título) |

- Busca, página do título, player, áudio/legendas, índice título → ID:
  inalcançáveis. Nenhum `.m3u8`, `.mp4`, iframe ou host de embed foi
  visto — não porque foram bloqueados, mas porque **não há página alguma
  fora do login**. Os títulos de controle nem puderam ser tentados: não há
  esquema de URL de título nem busca para resolvê-los.
- Veredito final, não "pendente de celular/BeamUp": o muro é **por
  desenho, não por IP** — o servidor responde 200 com a página de login
  para qualquer anônimo (o precedente Netcine não se aplica: lá havia um
  player alcançável; aqui não há player nenhum fora do login). O celular
  do Davi não destrava nada para o addon (ele roda no BeamUp sem sessão),
  e um probe no BeamUp receberia o mesmo 301 → login. Registrar conta
  para investigar também está fora (hCaptcha + credencial, ambos barrados).
- Só por curiosidade (não muda o veredito): se o Davi já tiver conta e
  quiser dizer do que o fórum trata, vale anotar — mas mesmo que tenha
  links, o caminho seria investigar os hosts dos links, não o fórum.

## 5. watched.cx — NÃO PORTÁVEL

- O que é: streaming de filmes, séries, anime e TV ao vivo **em inglês**
  (espelho `watched.cv`), Next.js SPA atrás de Cloudflare
  (`ddos-guard`), estática em `m.brightside.rest`. Sem login para navegar;
  tem app Android (`/apk` baixa o APK direto, 3.995.617 bytes). Catálogo
  via TMDB — o player recebe o TMDB id direto na rota (`/movie/598`,
  `/tv/1396?s=1&e=1`), então não há problema de índice título → ID. Busca
  é client-side (irrelevante para o port). O site ser em inglês **não** é
  problema (exceção explícita do Davi, igual ao frameXTV); o que decide é
  só a portabilidade técnica.
- A cadeia (onde morreu):

  | Passo | Resultado |
  |---|---|
  | `/browse/movie/598` / `/browse/tv/1396` | 200 — "City of God" / "Breaking Bad" confirmados |
  | Chunks JS via `m.brightside.rest` | 403 "Your request was blocked." (25 bytes) da VM — mas os mesmos chunks dão **200 via `watched.cx/_next/static/`**, e foi por aí que o bundle foi lido |
  | `POST /api/vod/vega` (CdD) e `/api/vod/server` c/ `jycdn` | **403** `{"error":"Checking you're a person. Try again in a moment.","clearance":"needed"}` + header `x-clearance: needed` |
  | `POST /api/vod/server` c/ `prism/iris/margiela/tanuki/kitsune` (CdD, BB 1x1, LOTR 122) | **503** `{"stream":null,"error":"That server is down right now."}` — sistêmico, sem `x-guard`/`x-clearance` |
  | `POST /api/vod/server` c/ `bogus123` | **400** "Invalid server request." — prova que os 7 ids são válidos |
  | `POST /api/vod/access` sem target | **403** "Not available here." |
  | `POST /api/vod/clearance` c/ token falso | **403** "We couldn't confirm you're a person." |
  | `POST /api/vod/subtitles` (CdD) | **200** — 60 legendas, 24 idiomas, via Wyzie (`sub.wyzie.io`, `.vtt`), sem clearance, **sem pt** |
  | URL final do vídeo (`.m3u8` 200 + `#EXTM3U` ou MP4 + segmento) | **Não provada para nenhum título** |

- Os muros (mecanismo exato, lido do bundle):
  1. **Clearance** (chunk `1740`, `ClearanceCheck`): Turnstile Cloudflare
     (sitekey `0x4AAAAAAGgZTLJe3J645mjM`, action `"watch"`,
     `interaction-only`) + fingerprint — WebGL renderer via Worker,
     detecção de `navigator.webdriver` e props de automação
     (`__playwright`, `__puppeteer`, `__selenium`, `_phantom`…),
     detecção de nativos patchados — → `POST /api/vod/clearance {token,
     signals, titles}` → cookie `wvc_until=<exp>[_<titles>]`
     (`m598`, `t1396`…). Sem isso, o player nem chama o servidor.
  2. **Confirmação humana cross-device** (fallback): o player mostra QR +
     código e a URL `/confirm?c=${code}`; o usuário abre num navegador,
     digita o código e passa **outro Turnstile** → `POST
     /api/vod/confirm/approve`; o player dá poll em
     `/api/vod/confirm/poll` a cada 3 s até `approved`. Humano-no-loop por
     desenho.
  3. **Guard + access**: 403 com `x-guard: signin|vpn|blocked` em
     `/api/vod/access|server|vega`; o `/api/vod/access` exige o `target`
     (`box`/`slug`) que só existe após uma resolução de servidor
     bem-sucedida.
- Servidores (ids validados): `prism`, `iris`, `margiela`, `vega`
  ("Vega (4K)", multi-idioma com `languageToken`/`languageChoices`,
  endpoint próprio `/api/vod/vega`), `jycdn`, `tanuki`, `kitsune` (anime
  sub/dub). As URLs finais nunca aparecem no cliente antes da chamada — o
  código só conhece prefixos de proxy local (`/p` p/ prism, `/i` p/ iris).
- Sobre o 503 — ambíguo, mas não muda o veredito: não dá para distinguir
  da VM se é downtime/manutenção genuína (existe a flag
  `vodMaintenanceMode` no layout, valor não visível no SSR) ou bloqueio de
  IP no upstream. Mesmo que os 5 servidores voltem (ou que o IP do
  BeamUp/celular passe), o Muro 1 (Turnstile) continua bloqueando o addon.
  Não é o caso Netcine: aqui o muro provado é por desenho, não por IP.
- **Consequência para o King Cine: MovieBox FICA.** A condição do Davi
  (2026-12-08) era remover o MovieBox **só se o watched.cx fosse
  portável** — não é. O watched.cx era o candidato a substituí-lo como
  fonte de outros idiomas (mesmo tipo do CineJoy, que também não é
  portável). O MovieBox continua sendo a única fonte de outros idiomas do
  repo.
- Único aproveitamento possível: as legendas Wyzie via
  `POST /api/vod/subtitles` (públicas, mesmo padrão do TopFlix) para um
  provider futuro — mas legenda sozinha não faz provider, e o King Cine é
  stream-only.
- Caminho teórico (não recomendado, bloqueado pelas regras): resolver o
  Turnstile + fingerprint a cada sessão, guardar o cookie `wvc_until`,
  chamar `/api/vod/server|vega` → `/api/vod/access` → URLs proxidadas
  `/p`/`/i` — e ainda depender da confirmação humana quando o clearance
  for recusado. Não é "portar a fonte", é automatizar o anti-bot do site.

## 6. O que falta (para fechar de vez)

1. **Doramogo — teste no celular do Davi + probe no BeamUp (só com
   aprovação dele):** abrir o ep 2 de Conspiração do Amor no site (celular)
   e repetir `.m3u8` + 1 segmento no BeamUp, comparando o md5 com
   `e660ca41777183dc9d9b917d8a59d4ed`. Se vier o decoy nos dois, o port
   morre aí.
2. **Mega Filmes HD — teste no celular do Davi + probe no BeamUp (só com
   aprovação dele):** abrir BB 1x1 no site ou o `myembed.biz/serie/1396/1/1`
   direto, e ver se o IP do BeamUp passa no myembed.biz. Mesmo que passe,
   reabrir exige a prova do vídeo final a partir do BeamUp **e** decisão do
   Davi (o myembed.biz já está no NÃO PODE).
3. **watched.cx — reteste dos 503** (barato, sem deploy): repetir
   `POST /api/vod/server` p/ prism/iris com CdD em outro horário — se virar
   200 com `sources`, era downtime; se continuar 503, é o comportamento
   estável. **Não muda o veredito** (Muro 1), só documenta se os servidores
   estão vivos.
4. Ucinema e encontrei.me: nada que mude o veredito — não gastar
   probe/deploy neles.

## 7. Arquivos e provas desta investigação

- Rascunhos por site (não commitados): `/tmp/leva5-ucinema.md`,
  `/tmp/leva5-megafilmeshdonline.md`, `/tmp/leva5-doramogo.md`,
  `/tmp/leva5-encontrei.md`, `/tmp/leva5-watched.md`; páginas e scripts
  em `/tmp/leva5/` (homepages, buscas, players, bundles, respostas da API).
- Decoy do Doramogo (referência): md5 `e660ca41777183dc9d9b917d8a59d4ed`,
  191.572 bytes, MPEG-2 640x480, 2 s, sem áudio.
