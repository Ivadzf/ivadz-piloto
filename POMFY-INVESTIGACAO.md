# Investigação: `pomfy.my` + `api.pomfy.stream` (player Byse) — dá para portar para o King Cine?

Data: 2026-12-06 · Testes feitos da VM (curl + Node 24, sem navegador, sem login).
Títulos de controle: Cidade de Deus (TMDB 598, IMDb `tt0317248`),
Breaking Bad 1x1 e 1x2 (TMDB 1396), Dexter: Ressurreição T2E3 (TMDB
259909) e um título recente da lista do catálogo (TMDB 1732479).
Ponto de partida: o Pomfy estava no repo do Liet e foi **removido do
Ivadz Nuvio Repo na v2.11.4 (2026-11-09)** — "player Byse passou a
exigir captcha (428); irresolúvel no sandbox" — e re-checado em
2026-11-10 (mesmo site, só mudou o host do Byse, agora
`pomfy-cdn.shop`; PoW dificuldade 16; master 404 da VM, IP-bound).
Detalhes em `~/workspace/nuvio-plugin/auditoria-2026-11-09.md` e
`~/workspace/nuvio-plugin/removed-providers/v2.11.4/README.md`. A
cadeia foi relida no `providers/pomfy.js` ofuscado do Kamirama-Plugin
(funções `le` = fluxo Byse, `hn` = PoW, `an` = assinatura ECDSA,
`dn` = decrypt AES-GCM) e **reproduzida do zero em Node**, sem o
plugin.

**Veredito: PORTÁVEL — a cadeia completa foi reproduzida em Node
para filme e série, com HLS 1080p dublado de verdade e tempos dentro
do timeout de 30 s do provider. Duas mudanças desde novembro mudam
o jogo: (1) existe um atalho novo, `pomfy.my/api/watch-sources`, que
devolve o código do player Byse sem passar pela `api.pomfy.stream`
— cujo backend (Supabase) está fora do ar hoje; (2) a dificuldade
do PoW agora é 12, não 16 — resolve em menos de 1 s em Node.
Ressalvas: só o celular prova o playback (segmentos exigem UA +
Referer; o master pode ser IP-bound, como em novembro); validade
curta (15 min) — resolver fresco por request, fora do cache de
10 min; se o servidor subir a dificuldade do PoW de volta para 16,
o provider estoura o timeout (medido: 18–87 s).**

Nenhuma credencial, token ou URL assinada com segredo está colada
neste relatório — os padrões são descritos com placeholders
(`<code>`, `<token>`, `<assinatura>`). Os códigos de embed e as
URLs assinadas testadas expiram em 15 min e já expiraram.

---

## 1. O que é o site hoje

- **Pomfy (`pomfy.my`, ex-`pomfy.online` — 301 para `pomfy.my`):
  catálogo PT-BR, sem login para assistir, sem Turnstile no fluxo
  testado.** Homepage 200 (~27 KB, SvelteKit SPA). O SSR traz
  `turnstileSiteKey` e `cadastrosFechados: true` (cadastros fechados),
  mas nenhum passo da cadeia pede Turnstile ou login. A API de docs
  (`api.pomfy.stream/`, "API Pomfy V.2") diz: "API de Filmes e
  Séries Completa, gratuita e customizável… com canais de áudio e
  legendas em diferentes idiomas" e "Funciona apenas com IDs do
  TMDB e incorporado em `<iframe>` ou webview".
- **O vídeo mora no Byse (`pomfy-cdn.shop`)**, servido pela edge
  `edge2-waw-sprintcdn.r66nv9ed.com` (HLS). A API só redireciona:
  "Nós não armazenamos nenhum conteúdo nos nossos servidores, a API
  realiza apenas um redirecionamento para os conteúdos encontrados
  na internet."

## 2. O atalho novo: `pomfy.my/api/watch-sources` (sem gate)

Descoberto via a documentação do provider Pomfy do GoAnime
(`alvarorichard/Goanime`, pacote `pomfy` — lido no pkg.go.dev):
`pomfy.my/api/watch-sources?id=…&tipo=filme|serie[&temporada&episodio]`
lista os players do título. Testado, sem headers especiais:

| Requisição | Resultado |
|---|---|
| `GET https://pomfy.my/api/watch-sources?id=598&tipo=filme` | HTTP 200, 1,4 s: `{"mode":"direct","sources":[{"kind":"byse","label":"Servidor 1","description":"Mais rápido e com boa qualidade","embedUrl":"https://pomfy-cdn.shop/e/<code>","token":"<code>.<hex>"}]}` |
| `...?id=1396&tipo=serie&temporada=1&episodio=1` | HTTP 200, 1,4 s: mesmo formato, 1 fonte byse |
| `...?id=1396&tipo=serie&temporada=1&episodio=2` | HTTP 200: 1 fonte byse, código diferente |
| `...?id=259909&tipo=serie&temporada=2&episodio=3` (Dexter T2E3) | HTTP 200: `mode:"choose"`, **2 fontes** — Servidor 1 byse + Servidor 2 `flyfile` (`flyf.lat/embed/<code>`, "Lento, mas com ótima qualidade", **não testado**) |
| `...?id=1732479&tipo=filme` (título recente da lista) | HTTP 200: `mode:"choose"`, byse + flyfile |
| `...?id=33764258&tipo=filme` | HTTP 404 `{"error":"não encontrado"}` — **erro meu no teste**: 33764258 é o número do IMDb de "A Odisseia", não o TMDB id; não está na lista do catálogo |

- **`GET https://pomfy.my/api/catalogo-ids`**: HTTP 200, 8,9 KB:
  **1047 filmes + 258 séries** (TMDB ids). CdD (598) e BB (1396)
  estão na lista. É a fonte de verdade da cobertura.
- O `token` (`<code>.<hex>`) que vem junto **não foi necessário**
  em nenhum passo do fluxo Byse testado.

## 3. A `api.pomfy.stream` antiga está fora do ar (e não faz falta)

| Requisição | Resultado |
|---|---|
| `GET https://api.pomfy.stream/` (docs) | HTTP 200, 48 KB — a doc V.2, com os endpoints `/filme/{tmdb}`, `/serie/{tmdb}/{s}/{e}`, `/lista?tipo=filmes\|series&formato=json` |
| `GET https://api.pomfy.stream/filme/598` sem headers | HTTP 403, 7,2 KB, página própria: "Acesso Direto / Conteúdo bloqueado / Este conteúdo só pode ser acessado via incorporação em sites ou aplicativos autorizados" |
| `GET /filme/598` com Referer `https://pomfy.my/assistir/598` + `Sec-Fetch-Dest: iframe` + `Sec-Fetch-Mode: navigate` + `Sec-Fetch-Site: cross-site` (os headers do `nr()` do Kamirama) | **Passa do gate (403 → 500)**, mas o backend falha: HTTP 500, ~20 s: "Erro ao processar: **Supabase error: 522** — Indisponível no momento" |
| `GET /lista?tipo=filmes&formato=json` | HTTP 500, ~20 s: `{"erro":"Erro ao buscar catálogo","detalhes":"Supabase error: 522"}` |

Re-testado 3 vezes ao longo de ~30 min: o 522 persiste. O gate de
acesso direto é contornável com os headers do iframe (provado pela
troca de 403 para 500), mas **o backend Supabase da API está fora
do ar hoje** — e, pelo atalho da seção 2, **não faz falta**: o
`watch-sources` do `pomfy.my` entrega o código Byse sem passar
por ela. Se o Supabase voltar, o caminho antigo (`/filme/{tmdb}` →
`statusToken` → `/api/play-token?t=...` → `byseUrl`) volta a ser
uma alternativa — mas não é o caminho recomendado.

## 4. Cadeia de resolução — PROVADA ponta a ponta em Node

Script de teste: `/tmp/byse-full.js` (não commitado — só teste).
Implementa `le` do Kamirama com `node:crypto` (ECDSA P-256 via
`generateKeyPairSync` + `sign` com `dsaEncoding: 'ieee-p1363'`;
AES-256-GCM via `createDecipheriv`) e o PoW `hn`/`fn` extraído
verbatim do `pomfy.js` do Kamirama. Tempos medidos da VM.

### 4.1 Breaking Bad 1x1 (série) — total ~6,8 s

| Passo | Requisição | Resultado |
|---|---|---|
| 1. Fontes | `GET pomfy.my/api/watch-sources?id=1396&tipo=serie&temporada=1&episodio=1` | 200, 1 fonte byse, `embedUrl: https://pomfy-cdn.shop/e/<code>` |
| 2. Challenge | `POST pomfy-cdn.shop/api/videos/access/challenge` `{}` (UA Android, Origin/Referer do Byse, `X-Embed-Origin: api.pomfy.stream`, `X-Embed-Referer`/`X-Embed-Parent`) | 200, 1,4 s: `{challenge_id, expires_at, nonce, operation:"access_challenge"}` |
| 3. Attest | `POST .../access/attest` (assinatura ECDSA P-256 do nonce + chave pública JWK + fingerprint de cliente Android falso + `storage` + `attributes:{entropy:"very_high"}`) | 200, 0,3 s: `{token, viewer_id, device_id, confidence:0.55, expires_at (+5 min)}` |
| 4. Captcha | `POST .../api/videos/<code>/embed/captcha` `{fingerprint:{token,viewer_id,device_id,confidence}}` + cookie `byse_viewer_id`/`byse_device_id` | 200, 0,3 s: `{pow_nonce, pow_difficulty:12, pow_token}` |
| 5. PoW | `hn(pow_nonce, 12)` em Node | **resolvido em 922 ms** |
| 6. Verify | `POST .../embed/captcha/verify` `{pow_token, solution, fingerprint}` | 200, 0,7 s: `{status:"ok", token, expires_in:1800}` |
| 7. Playback | `POST .../embed/playback` `{fingerprint}` + `X-Captcha-Token` | 200, 0,3 s: sem `sources` diretas — `playback` cifrado; **decrypt AES-GCM OK** → 1 fonte |
| 8. Master | `GET <master>` com UA + Referer | 200, 2,6 s, 1667 bytes, `#EXTM3U` válido |

Fonte devolvida (BB 1x1): **1080p** (`1920x1080`, `avc1.640029,
mp4a.40.2`, SDR), URL `https://edge2-waw-sprintcdn.r66nv9ed.com/
hls2/01/10982/<code>_x,lang/por/<code>_por,.urlset/master.m3u8?t=…`.
O master traz **áudio Português (pt, DEFAULT) + English** e
**legenda Português (pt, DEFAULT)** em `#EXT-X-MEDIA` — dublado
PT-BR de verdade no master. `expires_at` = gerado + 15 min.

### 4.2 Cidade de Deus (filme) — total ~5,5 s

Mesmos 7 passos (parent `https://pomfy.my/assistir/598`): challenge
200 (1,1 s), attest 200 (0,2 s), captcha 200 (0,3 s,
**dificuldade 12**), PoW **723 ms**, verify 200 (0,2 s), playback
200 (0,2 s, decrypt OK). Fonte: **1080p** (`1920x1040`,
`avc1.640029,mp4a.40.2`), master `#EXTM3U` válido (603 bytes, 1
variante). O master do filme **não traz trilhas de áudio
separadas** (áudio muxado, sem `lang/` na URL) — o filme é
brasileiro, o áudio original já é PT; para filmes dublados, o
`lang/` na URL / as trilhas do master diriam o áudio (não testado
— ver §6).

### 4.3 Variante e segmento (CdD)

| Requisição | Resultado |
|---|---|
| Variante `index-v1-a1.m3u8` (UA + Referer) | HTTP 200, 157 KB, `#EXT-X-PLAYLIST-TYPE:VOD`, **762 segmentos** |
| Segmento `.ts` **sem headers** | HTTP **404** (HTML) |
| Segmento `.ts` **com UA + Referer** | HTTP **200**, 2,2 MB, `video/MP2T` (TS de verdade) |

**Os segmentos exigem UA de navegador + Referer** — a stream do
addon precisa carregar os dois em `proxyHeaders`, como WatchPlay
e BRFlix já fazem. O master também foi buscado com os mesmos
headers (200 nos dois títulos).

## 5. O PoW em Node — o dado decisivo (e o risco)

O `fn` é um hash customizado pesado (~1445 µs por hash nesta VM,
~692 hash/s — ele reconstrói uma tabela de 512 entradas por hash).
Tempos medidos em Node 24 nesta VM (1,5 CPU compartilhada):

| Dificuldade | Tempo (amostras) |
|---|---|
| 8 | 39 ms |
| 12 | 150 ms (benchmark) · **723 ms e 922 ms no fluxo real** |
| 16 | **31 s, 87 s, 54 s, 18 s** (4 amostras; média ~47 s) |
| 20 | não resolveu em 123 s (timeout do teste) |

**A dificuldade atual do servidor é 12** (confirmado nos dois
títulos testados — o `captcha` devolve `pow_difficulty: 12`).
A 12, o PoW custa menos de 1 s em Node e o fluxo inteiro cabe em
~7 s — dentro do timeout de 30 s do provider com folga. **Mas se
o servidor subir a dificuldade de volta para 16 (era 16 em
2026-11-10), o PoW sozinho passa de 18 a 87 s e o provider
estoura o timeout quase sempre.** É o único risco estrutural do
port — e ele é do servidor, não do código.

## 6. O que faltaria para implementar (provider Pomfy)

1. **Resolver o código**: `GET pomfy.my/api/watch-sources?id=<tmdb>&tipo=filme`
   ou `?id=<tmdb>&tipo=serie&temporada=<s>&episodio=<e>` → pegar a
   fonte `kind:"byse"` (`embedUrl` = `https://pomfy-cdn.shop/e/<code>`).
   Título sem fonte → `[]` limpo (ex.: 404 "não encontrado").
2. **Fluxo Byse** (replicar `/tmp/byse-full.js`, sem copiar o
   `pomfy.js` ofuscado — reescrever limpo): challenge → attest
   (ECDSA P-256 com `node:crypto`, fingerprint de cliente Android)
   → captcha → PoW (`hn`/`fn` — o hash customizado precisa vir
   junto, é ele que o servidor verifica) → verify →
   playback → decrypt AES-256-GCM (`dn`: chave de 32 bytes montada
   de `key_parts` + IV 12 bytes, tag nos últimos 16 bytes) →
   `sources[0].url` (master `.m3u8`).
3. **Áudio/qualidade**: ler o master (como o `sr`/`ue` do Kamirama):
   `#EXT-X-MEDIA` TYPE=AUDIO → idioma (`pt` = Dublado se houver
   também `en`, ou Original se só `pt` — filme BR); `lang/por`
   na URL da série = Dublado. Qualidade do `label`/`height`
   (1080p provado nos dois títulos). **Servidor 2 (flyfile) fora
   do escopo inicial** — não testado.
4. **Headers**: a stream sai com `proxyHeaders` = UA de navegador
   + `Referer: <embedUrl>` (master e segmentos exigem os dois).
5. **Cache: resolver fresco a cada request, fora do cache de
   10 min** (como o WatchPlay): o `playback` expira em 15 min
   (`expires_at` = gerado + 15 min), o token do verify em 30 min
   (`expires_in: 1800`); as URLs assinadas do master têm `e=10800`
   (3 h), mas o registro de playback é o limite curto.
6. **Timeout do provider**: o fluxo leva ~6–7 s; manter o timeout
   de 30 s. Se a dificuldade do PoW subir, o provider passa a
   estourar — monitorar (o `captcha` devolve a dificuldade; logar).

## 7. Bloqueios e ressalvas

- **A `api.pomfy.stream` antiga está com o backend fora do ar**
  (Supabase 522, re-testado 3x em ~30 min) — não é o caminho do
  port; o `watch-sources` contorna. Se o `pomfy.my` cair, o port
  cai junto (é a única fonte do código Byse).
- **Playback só o celular prova.** O master pode ser IP-bound
  (em novembro o master resolvido dava 404 da VM — hoje ele dá
  200 da VM, então o comportamento mudou ou o bloqueio era outro;
  não dá para distinguir daqui: resolver e buscar foram feitos do
  mesmo IP). As URLs assinadas têm `e=10800` e `s=<timestamp>` —
  parecem assinatura por tempo, não por IP — mas só o Davi
  tocando no celular prova.
- **Dificuldade do PoW pode subir** (§5): a 16, o port fica
  inviável no timeout de 30 s. Mitigação possível: otimizar o
  `fn` (o hash é o gargalo, não o Node) ou subir o timeout do
  provider — nenhum dos dois testado.
- **Filmes dublados**: o áudio de filmes dublados não foi provado
  (CdD é áudio original PT muxado). O mecanismo de leitura é o
  mesmo (`#EXT-X-MEDIA` / `lang/` na URL) — confirmar num filme
  dublado no primeiro teste do provider.
- **Turnstile**: existe `turnstileSiteKey` no SSR do `pomfy.my`
  (cadastros fechados), mas **nenhum passo da cadeia pede
  Turnstile, login ou captcha humano** — só o PoW (prova de
  trabalho, resolvível por computação). Nada foi furado.
- Nenhuma credencial em jogo: nada pediu chave, cadastro ou
  pagamento. O `token` do `watch-sources` não é necessário.
- O site tem anúncios nos players (segundo a megathread) — o
  addon não toca nisso, só na URL do vídeo.
