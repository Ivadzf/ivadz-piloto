# PrimeVicio (`cineveok.firebaseapp.com`) — análise (2026-12-09)

## Veredito: NÃO PORTÁVEL — catálogo pequeno demais (693 títulos) e áudio não declarado (decisão do Davi, 2026-12-09; ver Fechamento)

## A pergunta do Davi: é o mesmo site que estava no Repo do Saimuel?

**Não.** Nenhuma evidência liga o PrimeVicio ao repo do Saimuel:

- **Manifest ao vivo do `saimuelbr/saimuel-nuvio-repo` (2026-12-09, `main`)**: só 4
  providers — `fshd`, `megaembed`, `peachify`, `redeflix`. O espelho local
  (junho/2026) é idêntico.
- **Grep em `base-saimuel`, `base-liet` e `ivadz-nuvio-repo`** por `primevicio`,
  `prime-vicio`, `primevício`, `prime vicio`, `cineveok`, `cineveo` e
  `firebaseapp`: **zero** (o único `firebaseapp` é ruído — a lista de sufixos
  públicos dentro de `node_modules/psl`). Os 4 arquivos de provider ao vivo
  do Saimuel (baixados via raw) também dão **zero** para os mesmos termos.
- O `primev` achado em `plugin-pt-fr/providers/netmirror.js` é **"Prime
  Video"** (`primevideo`), não PrimeVicio.
- **Confusões prováveis:** `PrimeFlix` (`primeflix.sh` — outro site, já no
  King Cine v0.9.0 e no repo do Davi como `primeflix.js`) e `CineVeo`
  (`cineveo.cfd` — outro site/kit, ver `CINEVEO-INVESTIGACAO.md`).

**Parente do CineVeo, não do Saimuel.** O projeto se chama `cineveok`
(Firebase projectId, e-mail `cineveok@gmail.com`, Chatango e Disqus
`cineveok`) e o host serve um sitemap de **19.052 URLs do `cineveo.lat`**
— ou seja, o mesmo autor/embrião do "CineVeo" tem duas caras (o site
`cineveo.lat` e o PrimeVicio no Firebase). Mas o `cineveo.cfd` investigado
em 2026-12-08 é outro kit (IPS + API própria + R2) — **PrimeVicio ≠
`cineveo.cfd`**. O `cineveo.lat` não responde da VM (000), então não deu
para comparar o conteúdo ao vivo. Mesmo autor (provável), site diferente;
e de Saimuel, nada.

## O que é o site

- **Firebase Hosting** (shell SPA de 8.566 B, `Last-Modified: 15 Oct 2026`),
  título "PrimeVicio - Assista a Séries de TV e Filmes Online Grátis".
  Aviso legal: "O Site PrimeVicio é Apenas Um AGREGADOR de Links... Apenas
  Agrega e Organiza Os Links Externos MP4."
- **Catálogo e metadados: TMDB** (chave embutida no JS do cliente — valor
  não reproduzido aqui; `api.themoviedb.org/3`, `language=pt-BR`).
- **Links de vídeo: Firestore**, coleção `media`, documento por TMDB id.
- **Auth: Firebase Auth** (e-mail/Google) + **Premium pago** (checkout
  Kirvano) + painel `/admin` (concede premium/vitalício). Anti-devtools
  cosmético (`disable-devtool` redireciona p/ uma imagem).
- Chatango (`cineveok`) e Disqus (`cineveok.disqus.com`) embutidos.
- **Sitemap: 2.132.183 B, 19.052 URLs** — 9.100 `media/movie` + 9.949
  `media/series` (+ home/filmes/series), todas sob `cineveo.lat`. CdD
  (`media/movie/598`) e BB (`media/series/1396`) presentes.

## A cadeia (VM, 2026-12-09)

- Home `/` → **200, 8.566 B**. Rotas SPA (`/filmes`, `/series`,
  `/animacoes`, `/novelas`, `/busca/<q>`, `/pesquisar`, `/api`, `/perfil`,
  `/premium`, `/admin`) servem o mesmo shell; o conteúdo vem do TMDB
  (`/search/multi`, `/movie/popular`, `/discover/movie|tv`) + Firestore.
- `/api` → **200, 8.566 B** (shell; a doc é renderizada pelo JS):
  documenta o embed público — `https://cineveok.firebaseapp.com/embed/movie/{id_do_tmdb}`
  e `/embed/tv/{id_do_tmdb}/{temporada}/{episodio}` ("Servidor 1
  PrimeVicio", iframe). Exemplos: `/embed/movie/1061474`,
  `/embed/tv/1396/1/1`.
- **O embed documentado está morto:** `/embed/movie/598`, `/embed/tv/1396/1/1`
  e o exemplo `/embed/movie/1061474` → **404, 21.376 B** (página padrão do
  Firebase). O rewrite p/ `/player.html` não existe no deploy atual.
  `/serie/1396/1/1` e `/media/movie/598` devolvem o shell (200, 8.566 B).
- **A fonte real é o Firestore, leitura pública, sem login:** o próprio
  cliente do site lê a coleção `media` anonimamente (`loadStats()` na home
  conta os docs; `player.html` e `serie.html` leem `media/<tmdbId>` sem
  auth). REST:
  `GET https://firestore.googleapis.com/v1/projects/cineveok/databases/(default)/documents/media/<tmdbId>`
  (usa a chave web pública do projeto — ver "Regras").
- **Doc 598 (Cidade de Deus) → 200:** `type: "movie"`, `title: "Cidade de
  Deus"`, `forceFirestore: true`, `urls: [{quality: "HD", url: "<mp4>",
  thumbnailUrl: ""}]` (criado 2025-10-26, atualizado 2025-11-13).
  Sem campo de áudio, sem flag premium.
- **MP4 do CdD provado:** `Range 0-1023` → **206, `video/mp4`, `ftyp
  isom`** (`isomiso2avc1mp41`); HEAD 200, `Content-Length: 1.132.620.283`
  (~1,05 GB), `Accept-Ranges: bytes`, `Access-Control-Allow-Origin: *`,
  `Last-Modified: 26 Oct 2025`. Host `1a-1791.com` (novo no projeto —
  zero ocorrências nas 3 bases). URL direta, sem token nem expiração.
  `moov` faststart no offset 32 (9,4 MB): **vídeo avc1 1280×720**,
  **áudio mp4a, `mdhd lang=por`, trilha única**. Filme brasileiro =
  áudio original em PT.
- **Séries:** doc com `seasons: { '1': { '1': { url: '...' } } }`
  (confirmado por `serie.html` + `player.html` + `loadStats()` no
  `router.js`). O doc 1396 (BB) **nunca foi lido** — ver "Por que não
  é portável ainda".
- **Player (`/player.html`, 4.747 B):** lê o path (`embed/movie|tv/<id>[/s/e]`),
  busca o doc no Firestore e toca com Playerjs (`/playerjs.js`,
  `autoplay: true`). **Quirk:** o player espera `data.url` (singular)
  p/ filmes, mas o doc 598 tem `urls[]` (array) — o player do próprio
  site diria "Conteúdo não encontrado" p/ CdD. Não bloqueia o addon
  (ele leria `urls[]` direto), mas mostra que o site está meio quebrado.
- **RTDB trancado:** `cineveok-default-rtdb.firebaseio.com/media/1396.json`
  → **401 "Permission denied"**. Só o Firestore é público.
- **Áudio nunca declarado:** nenhum `dublado`/`legendado`/`audio` em
  `templates.js`, `router.js`, `auth.js` ou nos docs do Firestore. O
  áudio de cada título só se sabe sondando o arquivo.

## Testes (VM, curl, 2026-12-09)

| # | Requisição | Resultado |
|---|---|---|
| 1 | `GET https://cineveok.firebaseapp.com/` | 200, 8.566 B, Firebase Hosting |
| 2 | `GET /script.js` | 200, 6.042 B (ES module; importa `./js/auth.js`, `./js/router.js`, `./js/ui.js`) |
| 3 | `GET /js/router.js`, `/js/auth.js`, `/js/ui.js`, `/js/firebase.js` | 200 (21.587 B, 12.414 B, 3.375 B, 2.164 B) |
| 4 | `GET /js/tmdb.js`, `/js/templates.js` | 200 (3.205 B, 25.554 B); TMDB `api.themoviedb.org/3`, `language=pt-BR` |
| 5 | `GET /api` | 200, 8.566 B (shell; doc do embed é client-side) |
| 6 | `GET /embed/movie/598` (CdD) | **404, 21.376 B** (página padrão Firebase) |
| 7 | `GET /embed/tv/1396/1/1` (BB 1x1) | **404, 21.376 B** |
| 8 | `GET /embed/movie/1061474` (exemplo da doc) | **404, 21.376 B** |
| 9 | `GET /serie/1396/1/1`, `/media/movie/598` | 200, 8.566 B (shell) |
| 10 | `GET /player.html`, `/serie.html` | 200 (4.747 B, 21.940 B) — player e ficha de série |
| 11 | `GET /sitemap.xml` | 200, 2.132.183 B, 19.052 URLs (`cineveo.lat`) |
| 12 | Firestore REST `documents/media/598` | **200, 1.383 B** — doc CdD, `urls[0]` = MP4 HD |
| 13 | Firestore REST `documents/media` (lista, `pageSize=5`) | **429 `{"error":{"code":429,"message":"Quota exceeded.","status":"RESOURCE_EXHAUSTED"}}`** |
| 14 | Firestore REST `documents/media/1396` (3 tentativas, com espera) | **429 idem** (todas) |
| 15 | Firestore REST `documents/media/598` (retry) | **429 idem** (funcionou 1x, depois 429 em todos os retries, ~30 min) |
| 16 | RTDB `media/1396.json` | 401 "Permission denied" |
| 17 | MP4 CdD `Range 0-1023` | **206, `video/mp4`, `ftyp isom`** |
| 18 | MP4 CdD HEAD | 200, 1.132.620.283 B, `Accept-Ranges: bytes`, `Access-Control-Allow-Origin: *` |
| 19 | MP4 CdD `moov` (head 6 MB + tail 2 MB) | faststart (offset 32); **avc1 1280×720; áudio mp4a `lang=por`, trilha única** |
| 20 | `https://cineveo.lat/` | 000 (não responde da VM; DNS resolve) |

## Por que não é portável ainda

- **Série não provada:** o doc BB 1396 nunca foi lido — Firestore 429 em
  todas as tentativas. A estrutura (`seasons`) está documentada no código,
  mas o `.mp4` do 1x1 não foi visto.
- **Quota do Firestore esgotada (agora):** depois da primeira leitura
  (doc 598, 200), **todas** as leituras REST dão 429 — lista, doc 1396 e
  retry do 598, por ~30 min. Se as leituras continuarem 429, um provider
  que resolve por Firestore devolveria 0 streams. Pode ser quota diária do
  projeto (o site inteiro usa a mesma) ou throttle por IP/chave — só um
  teste de outro IP decide.
- **Áudio não declarado:** o site nunca diz dublado/legendado; o provider
  não teria como rotular o áudio sem sondar cada arquivo.
- **Embed morto (404)** — não bloqueia o addon (o caminho é o Firestore
  direto), mas confirma que o site está meio quebrado no deploy atual.

## Prova que falta (teste exato)

1. **Ler o doc BB 1396 no BeamUp (probe `/_probe-primevicio`, mesmo GET
   REST) ou no Termux do Davi** (mesmo comando): se **200 com
   `seasons[1][1].url`** → série provada **e** o 429 era da VM; se 429 →
   quota do projeto esgotada — retestar depois (e o site inteiro estaria
   quebrado p/ visitantes também).
2. **Re-testar a leitura do doc 598** depois da janela de quota: se 200
   de novo → leituras funcionam, provider viável.
3. **Decisão do Davi:** (a) o port precisaria da **chave web pública do
   Firebase do site** (visível no JS dele) p/ chamar o REST do Firestore —
   mesma classe da chave anon do Supabase / da chave TMDB upstream removida
   em v2.16.1: só com aprovação explícita dele; (b) como rotular o áudio
   sem declaração no site (sondar arquivo por arquivo é inviável por
   request).
4. Se as provas passarem → **PORTÁVEL** (`providers/primevicio.js`: doc
   por TMDB id → `urls[0].url` (filmes) / `seasons[s][e].url` (séries);
   fresco por request; MP4 direto, sem proxy — CORS `*`, Range OK;
   qualidade pela resolução real; 1 stream por título/episódio, salvo se
   `urls[]` trouxer mais de uma entrada).

## Regras do Davi

- **PT-only:** catálogo PT-BR; áudio do CdD é PT original. Áudio dos
  demais títulos é desconhecido — sem dublado/legendado declarado.
- **Sem credencial no repo:** a config do Firebase (chave web pública) e
  a chave TMDB do site estão no JS público dele — **valores não
  reproduzidos neste relatório** e nada deles vai p/ o repo sem aprovação
  explícita do Davi. O RTDB é trancado; o Firestore é leitura pública.
- **Sem login/captcha/Turnstile no caminho:** a leitura do Firestore e o
  MP4 não pedem nada disso. O Premium (Kirvano) existe, mas nenhum doc
  tem flag premium e o MP4 toca sem auth — nenhum gate observado na
  camada de dados.
- **Não é o site do Saimuel:** ver §1. Não copiar addon — só a fonte
  (Firestore → MP4) seria portada, se aprovada.

## Não observado

- Se outros docs usam `url` (singular, que o player espera) ou `urls[]`
  (que o CdD usa); se algum título tem mais de uma entrada em `urls[]`
  (ex.: dublado + legendado).
- Se a quota do Firestore reseta (diária?) e quando.
- O comportamento do `cineveo.lat` ao vivo (000 da VM).
- Legendas (nenhum stream declara legenda; o MP4 do CdD tem 1 trilha de
  áudio e nenhuma de legenda embutida visível no `moov` parcial).
- Qualidade além de 720p (o CdD é 720p real apesar do rótulo "HD").

## Fechamento (2026-12-09) — NÃO PORTÁVEL (decisão do Davi)

**Veredito final: NÃO PORTÁVEL.** O Davi verificou no próprio site e
decidiu, sem pedir probe: o PrimeVicio declara apenas **629 séries +
64 filmes = 693 títulos** — um catálogo muito pequeno para entrar no
addon — e o site **não declara áudio** em título nenhum. **Nenhuma
probe foi criada** (ele recusou explicitamente). As provas listadas em
"Prova que falta" ficam sem efeito: o fechamento é por catálogo e
áudio, não por falta de prova técnica.

**Divergência com o sitemap:** este relatório estimava ~19.049 títulos
a partir do sitemap (9.100 filmes + 9.949 séries, 19.052 URLs sob
`cineveo.lat`). Essa contagem estava inflada — as URLs do sitemap não
correspondem a títulos reais no Firestore. **A contagem do Davi (693
títulos) vence** e é a que vale para o veredito.

**Mesmo ou diferente — evidência completa (histórico do plugin):** o
plugin original `providers/primevicio.js` do repo do Saimuel (commit
`9c16f4b6`, "feat: add PrimeVicio plugin", 27/05/2026 — o dia da
"refatoração total" do Discord) é JS ofuscado cuja única URL é
`https://primevicioapi.shop` — uma API própria, que **nunca tocou no
`cineveok.firebaseapp.com`**. O changelog do Discord do Saimuel
(30/05/2026) diz que o PrimeVicio foi **renomeado para RedeFlix** —
o que explica por que o manifest atual do Saimuel não tem PrimeVicio
(tem `redeflix`). **Conclusão: DIFERENTE** — o site do firebaseapp é
outro site com o mesmo nome (parente do CineVeo), não o site do plugin
do Saimuel.
