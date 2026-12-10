# Peachify (`peachify.net`) — análise (2026-12-09)

## Veredito: NÃO PORTÁVEL — backends `eat-peach.sbs` mortos (000 da VM e do celular do Davi); cadeia identificada no código, áudio não provado

## A pergunta do Davi: estava no Repo do Saimuel ou do liet? Nuvio ou CloudStream?

**Repo Nuvio do Saimuel — e, por derivação, no repo do Davi. Nada de liet, nada de CloudStream.**

- **Manifest ao vivo do `saimuelbr/saimuel-nuvio-repo` (2026-12-09, `main`)**: só 4
  providers — `fshd`, `megaembed`, `peachify`, `redeflix`. Peachify:
  "Peachify - API | 1080p", movie+tv, formats `m3u8`, `contentLanguage: pt`,
  `providers/peachify.js`.
- **As 3 cópias são byte-idênticas**: espelho local do Saimuel
  (`base-saimuel/providers/peachify.js`), cópia do repo do Davi
  (`ivadz-nuvio-repo/providers/peachify.js`) e o raw ao vivo do Saimuel —
  **240.092 bytes, sha256 `a2980eb3…` (prefixo)**. O manifest do repo do
  Davi lista o peachify **habilitado** (`enabled: true`, version 1.0.0,
  author `saimuel`), entre 47 scrapers.
- **Grep em `base-liet`: zero ocorrências de `peachify`.** Nenhuma evidência
  de extensão CloudStream nos espelhos locais, e a busca na web por
  "Peachify CloudStream extension" só devolve páginas genéricas do
  CloudStream — nenhuma extensão Peachify. (Não é prova de inexistência
  absoluta, mas não há nada ligando o Peachify ao CloudStream; o que existe
  é o provider Nuvio do Saimuel.)
- **Não confundir:** `peachify` ≠ `PrimeFlix` nem `MegaEmbed` (os outros
  nomes parecidos do repo do Saimuel).

## O que é o site

- **`peachify.net`: 200, 64.716 B, PHP 8.2.36, LiteSpeed, site em inglês.**
  "Peachify — Free Movie & TV Embed Player": "Turn any TMDB ID into a
  short embed link — no signup, no API key, no hosting." Endpoints
  públicos: `https://peachify.net/movie/{tmdb_id}` e
  `https://peachify.net/tv/{tmdb_id}/{season}/{episode}` (doc em
  `/peachify-api`: `/embed/movie/{id}`, `/embed/tv/{id}/{s}/{e}`). "Up to
  4K", legendas no player.
- **Mas o site é só um wrapper.** A página do player (`/movie/598` → **200,
  6.440 B**) é um iframe para `https://player.moonflix.website/movie/598`
  (versão `peachify-v5.9`), com "shields" (camadas transparentes que
  bloqueiam cliques nos botões do player). O vídeo não vem do peachify.net.
- **Moonflix Player** (`player.moonflix.website`, shell 4.024 B,
  `/main.js?v=4` → `/player/*.js?v=20`: `core`, `servers`, `media`,
  `subtitles`, `episodes`...): agregador multi-servidor por iframe —
  `embed.filmu.in`, `nxsha.space`, `rozgarlelo.modiplay.xyz`,
  `vidout.pages.dev`, `player.videasy.to`, `player.vidzee.wtf` — mais APIs
  próprias (`moon2377-001-site1.itempurl.com/api/stream`,
  `vidzy-0aej.onrender.com/api/stream`, workers Cloudflare) e legendas via
  `subs.videasy.to`. **Zero menções a `eat-peach.sbs` no player público.**
- **O provider do Saimuel NÃO usa esse caminho**: ele fala direto com os
  backends `eat-peach.sbs` (abaixo). O port usaria só o 3º elo da cadeia
  (site → Moonflix → backends); o 1º e o 2º são fachada.

## A cadeia (provider do Saimuel, executado em Node na VM, 2026-12-09)

O arquivo é JS ofuscado (240 KB, 1 linha, string-array + base64). Em vez de
desofuscar na mão, ele foi **executado** com `fetch` logado — a cadeia real
apareceu nos logs:

- **Assinatura:** `getStreams(tmdbId, type, season, episode, ...)` — igual
  aos vizinhos (`fshd.js`, `megaembed.js`).
- **Passo 1 — chave:** o provider busca a chave de decifração em runtime
  num **txt público no GitHub** (repo de terceiro; arquivo de 64 bytes, 1
  linha, só hexadecimal — **valor não reproduzido aqui**). Da VM: **200**.
  Log do provider: `KEY_FETCH_START (GitHub Raw)` → `KEY_FETCHED`.
- **Passo 2 — 5 endpoints em paralelo, 2 hosts:**
  - `uwu.eat-peach.sbs`: `/moviebox/{type}/{tmdb}`, `/net/{type}/{tmdb}`
  - `usa.eat-peach.sbs`: `/holly/{type}/{tmdb}`, `/air/{type}/{tmdb}`,
    `/multi/{type}/{tmdb}`
  - Filme CdD: `…/moviebox/movie/598`, `…/net/movie/598`,
    `…/holly/movie/598`, `…/air/movie/598`, `…/multi/movie/598`.
  - Série BB: `…/moviebox/series/1396` (e os outros 4 iguais) —
    **observado: sem temporada/episódio no path**. Como o episódio é
    selecionado, é desconhecido até ver uma resposta.
- **Passo 3 — decrypt:** a resposta vem **cifrada (AES-GCM)** — strings
  `authKey`, `aes key`, `isEncrypte`, `AES-GCM de...`, `decrypt` no provider
  — e é decifrada com a chave do passo 1 para um JSON com `sources[]`
  (`quality`, `resolution`, `subtitles`...).
- **Resultado da VM: os 5 endpoints falham** — `fetch failed` em todos
  (`Peachify provider error: All endpoints failed or returned empty
  sources`, resultado `[]`).

## O bloqueio (VM, 2026-12-09)

- **DNS resolve:** `uwu.eat-peach.sbs` → `198.18.160.65`,
  `usa.eat-peach.sbs` → `198.18.160.66`, `eat-peach.sbs` → `198.18.160.67`.
- **TLSv1.3 completa, depois "Empty reply from server"** — curl **000, 0
  bytes** em tudo: `/moviebox/movie/598`, `/holly/movie/598`, raiz dos 3
  hosts, HTTP na porta 80 também 000, HTTP/1.1 também 000. **UA de
  navegador + `Referer: https://peachify.net/` + `Origin` não mudam nada.**
- Padrão idêntico a outros IP-gates do projeto (Vizer.club: TLS ok + empty
  reply; SeuCinema: idem). **Diagnóstico: bloqueio de IP de datacenter,
  suspeito, não provado.** O `peachify.net` (200) e o
  `player.moonflix.website` (200) respondem normalmente da VM — **só os
  backends `eat-peach.sbs` calam**.
- `peachify.top` (outro domínio citado no código): **404** — domínio existe,
  sem conteúdo.

## Áudio (não provado)

- O manifest do Saimuel diz `contentLanguage: pt` — **rótulo, não dado**.
- O provider tem detecção de PT no código (strings `dublado`,
  `portuguese`, `ptbr`, `Accept-Language` com `pt-BR`), e uma das 5 fontes
  se chama `moviebox` — **nome, não prova** de que reuse fontes do MovieBox.
- **Nenhuma lista de `sources[]` jamais foi observada**: não se sabe se há
  dublado PT-BR, legendado, original, nem legendas por título. O site é
  **EN-first**; o PT é alegado, não provado.
- Séries: URL sem temporada/episódio no path — seleção de episódio
  desconhecida (ver "A cadeia").

## Bloqueios / regras

- **Sem login, sem Turnstile/CAPTCHA observado** em nenhum hop (site,
  player, backends — os backends nem respondem).
- **Chave de decifração via GitHub de terceiro:** não é credencial embutida
  no repo (o provider não carrega a chave no código — busca em runtime),
  mas é **dependência de um repo alheio**: se o arquivo sumir ou mudar, o
  provider morre do dia p/ a noite. E a chave é a mesma p/ todo mundo
  (classe: chave simétrica pública de decifração, parecida com a do BRFlix
  — mas **sem a aprovação do Davi**; decidir com ele se for portar).
- Sem credencial Xtream, sem token por sessão observado.
- **Fragilidade estrutural:** 5 backends em 2 subdomínios de um domínio só
  (`eat-peach.sbs`); se o domínio cair, morrem as 5 fontes juntas.

## Desenho do port (se a prova passar; NÃO implementado)

- `providers/peachify.js`: `getStreams(tmdbId, type, season, episode)` →
  fetch da chave (cache em memória) → 5 GETs em paralelo com timeout curto
  (~8–10 s, p/ caber no corte do proxy) → decrypt AES-GCM → `sources[]` →
  mapear áudio (dublado/legendado/original) + qualidade + legendas; HLS
  pelo proxy do addon se o host de mídia exigir Referer/UA (a decidir
  quando as URLs forem vistas); fresco por request (resposta cifrada por
  sessão, sem indício de estabilidade p/ cache de 10 min).
- Perguntas p/ o Davi na hora do port: (a) a chave via GitHub de terceiro é
  aceitável? (b) como rotular áudio se vier sem rótulo PT?

## Prova que decide (não executada — precisa do Davi)

1. **Termux no celular:** `curl -s -m 15
   https://uwu.eat-peach.sbs/moviebox/movie/598` — se **200 com corpo**
   (mesmo cifrado), a cadeia vive fora da VM; se **000 igual**, o backend
   está morto ou bloqueia até IP residencial.
2. **Ou probe no BeamUp (só com aprovação dele):** `/_probe-peachify` com
   os 5 URLs (filme 598 + série 1396) + status/tamanho do corpo. Se 200 →
   port desenhável; se 000/403 → **NÃO PORTÁVEL p/ o addon** (plugin repo
   ainda possível se o Termux passar).
3. **Com um 200 em mãos:** ver o JSON decifrado (fontes, áudio, legendas,
   `.m3u8`/`.mp4`) — aí sim dá p/ dizer se é PT e se o proxy precisa entrar.

## Notas

- **PopPlay (2026-12-08, `POPPLAY-ANALISE.md`):** o Peachify ficou "sem
  veredito — decodificação terminou, mas nenhum host candidato respondeu
  da VM". Esta análise avança: a cadeia exata foi extraída **executando**
  o provider, e o bloqueio foi isolado nos backends `eat-peach.sbs` (TLS
  ok + empty reply), não no site.
- **Não confundir os 3 elos:** `peachify.net` (wrapper) ≠
  `player.moonflix.website` (player real, agregador de iframes terceiros)
  ≠ `eat-peach.sbs` (backends do provider). O port usaria só o 3º.

## Fechamento (2026-12-09) — NÃO PORTÁVEL

- **A prova foi executada — e fechou o caso.** O Davi rodou no Termux o
  curl pedido (`https://uwu.eat-peach.sbs/moviebox/movie/598`) e respondeu:
  **000**.
- **Re-checagem da VM no mesmo dia (2026-12-09 15:49):** 000 em todos os 5
  endpoints (`uwu/moviebox/movie/598`, `uwu/net/movie/598`,
  `usa/holly/movie/598`, `usa/air/movie/598`, `usa/multi/movie/598`) e na
  raiz `uwu.eat-peach.sbs/`, cada um falhando rápido (~1,0–1,2 s, não
  timeout); `peachify.net/` continua **200 (64.716 bytes)**.
- **Revisão da hipótese de IP-gate:** duas redes independentes (VM
  datacenter + celular do Davi) dão 000 — **não é gate só de IP de
  datacenter**. Os backends `eat-peach.sbs` estão fora do ar (ou bloqueando
  tudo). O diagnóstico de "bloqueio de IP de datacenter, suspeito" desta
  análise fica revisado e derrubado pelo 000 do celular.
- **Veredito final: NÃO PORTÁVEL p/ o addon** — backends mortos; o site
  wrapper continua no ar, mas sem backends não há fonte. O desenho do port
  acima fica arquivado, não implementado.
- **Reabertura:** se os backends `eat-peach.sbs` voltarem um dia, a análise
  pode ser reaberta com um novo teste (Termux ou probe no BeamUp) — nota,
  não pendência. Nenhuma probe foi criada.

## Adendo (2026-12-09 ~21:00) — não era queda temporária, é IP-gate

- **O Davi testou no celular ~21:00 e Deadpool & Wolverine TOCOU no
  plugin.** Os backends `eat-peach.sbs` voltaram — p/ IP móvel/
  residencial.
- **A VM segue dando 000 nos 5 endpoints + raiz** (re-checagem do cron
  de reteste às 20:44, re-conferência às 20:45 e novamente ~21:00),
  com `peachify.net/` dando 200. O site está no ar; só os backends
  seguem sem responder p/ datacenter.
- **Revisão da hipótese:** a conclusão de 15:49 ("não é gate só de IP
  de datacenter", porque o celular também deu 000) fica revisada.
  Naquela hora o celular também deu 000, mas à noite o mesmo celular
  tocou — ou seja, os backends não estavam mortos, e sim bloqueando
  datacenter (e, às 15:49, também o celular — instabilidade ou
  bloqueio temporário por lá). É o **mesmo padrão de Rivo/Superflix**:
  celular passa, VM não.
- **Veredito atualizado: precisa de prova (probe BeamUp) p/ addon;
  candidato a plugin.** Só uma probe no BeamUp decide se o addon
  passa — não criada (o Davi ainda vai decidir). Como plugin (fetch
  no celular) é candidato: a cadeia técnica existe, mas nenhuma
  `sources[]` foi jamais observada e o áudio PT não foi provado.
  Nada foi portado neste adendo — só documentação.

## Adendo — probe no BeamUp (2026-12-09 21:44)

- `GET /_probe-peachify` no vivo: verdict `backends-down`, 0/6 (000 nos 5
  endpoints + raiz), controle `peachify.net/` 200.
- **Veredito final: FECHADO p/ o addon** (bloqueio de IP de datacenter,
  igual ao Rivo). O BeamUp também não passa nos backends.
- **Candidato a plugin** (fetch no celular, onde tocou). Nada portado —
  só documentação + probe temporária, removida após a leitura (ver
  TESTE.md).
