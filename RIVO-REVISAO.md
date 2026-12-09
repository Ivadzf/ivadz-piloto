# Re-verificação: `rivo.st` — dá para portar para o King Cine (no lugar do MovieBox)?

Data: 2026-12-08 · Testes feitos da VM (curl, sem navegador, sem login).
Títulos de controle: Cidade de Deus (TMDB `598`, IMDb `tt0317248`) e
Breaking Bad 1x1 (TMDB `1396`, IMDb `tt0903747:1:1`).
Ponto de partida: leva MegaThread (2026-12-06) + `GUIREPO-PROVIDERS-ANALISE.md`
§7 (plugin RIVO do GuiRepo, `guilhermehanti/guirepo`, `RIVO/src/main/kotlin/com/rivo/`).

**Veredito: NÃO PORTÁVEL a partir da VM — pendente probe no BeamUp. A cadeia
está provada até o `/api/source`, que devolve 403 em todos os 5 servidores,
para os 2 títulos, mesmo com os headers exatos do plugin replicados. O plugin
funciona no celular do Davi (IP residencial/móvel, teste de 2026-12-06), então
o muro é quase certamente gate de IP no endpoint de fonte — não muro por
desenho (sem login, sem token, sem captcha na cadeia). Se o probe no BeamUp
passar, o port destrava e o caminho está todo especificado abaixo (§6).**

**O que mudou desde 2026-12-06:** o inglês deixou de ser bloqueio — o Davi
quer um substituto PARA O MovieBox, e o Rivo é EN-first por desenho (ver §5).
O veredito antigo ("retorna stream, mas tudo em inglês — fora da regra
PT-only") não vale mais; o que faltava era a cadeia completa, que é o que
esta re-verificação faz.

Nenhuma credencial, token ou URL assinada está colada neste relatório.

---

## 1. O que é o Rivo

- **Streaming de filmes/séries/animes em inglês** (EN-first), catálogo via
  TMDB. Site `https://rivo.st/` (Next.js, `lang="en"`), sem login para
  navegar; app Android (FREEKZ-style, não investigado — o port é via API).
- **API própria** em `https://f.rivo.st/` (mesmo host do plugin CloudStream
  do GuiRepo): `GET /api/servers`, `GET /api/source/movie|tv/<tmdbId>` e
  `GET /api/meta/movie|tv/<tmdbId>`. Catálogo e busca via espelhos TMDB
  (`kairou.space/api/tmdb` e `brflix.lat/tmdb-cached`, no plugin).
- **Páginas do site:** `/movie/<tmdbId>-<slug>` (ex.:
  `/movie/1124-the-prestige`); a página do filme é servida pelo
  `rivo.st`, o vídeo pela API `f.rivo.st`.
- **Servidores de vídeo (ao vivo, 2026-12-08):** Oracle (1), Phoenix (2),
  Kraken (3), Titan (4), Zenith (5). O Titan (4) é novo — o fallback do
  plugin só lista 1, 2, 3 e 5.

## 2. A cadeia, passo a passo (tudo replicado do código do plugin)

O plugin `Rivo.kt` (lido na íntegra, 381 linhas) define os headers exatos:

```
User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36
Accept: application/json, text/plain, */*
Accept-Language: pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7
X-Requested-With: XMLHttpRequest
Referer: https://f.rivo.st/
Origin: https://f.rivo.st
```

(O erro da investigação anterior: o `Referer` usado era `https://rivo.st/` —
o certo é `https://f.rivo.st/`, com o `f.` — e o `Origin` idem. Corrigir
isso destravou `/api/servers` e `/api/meta`, mas NÃO o `/api/source`.)

| Passo | URL | Resultado |
|---|---|---|
| Homepage | `GET https://rivo.st/` | **200**, 1.075.205 bytes |
| Servidores | `GET https://f.rivo.st/api/servers?v=7` (headers do plugin) | **200**, 153 bytes: `{"servers":[{"id":"1","label":"Oracle"},{"id":"2","label":"Phoenix"},{"id":"3","label":"Kraken"},{"id":"4","label":"Titan"},{"id":"5","label":"Zenith"}]}` |
| Meta CdD | `GET https://f.rivo.st/api/meta/movie/598` (headers do plugin) | **200**, 284 bytes: `{"title":"City of God","year":"2002","backdrop":"https://image.tmdb.org/...","poster":"https://image.tmdb.org/...","logo":"...","imdbId":"tt0317248"}` |
| Fonte CdD | `GET https://f.rivo.st/api/source/movie/598?server=<1..5>` (headers do plugin) | **403**, 21 bytes: `{"error":"Forbidden"}` — **todos os 5 servidores** |
| Fonte BB 1x1 | `GET https://f.rivo.st/api/source/tv/1396?s=1&e=1&server=<1..5>` (headers do plugin) | **403**, 21 bytes — **todos os 5 servidores** |
| Fonte CdD | `?server=oracle` (minúsculo), `?serverId=1`, `?v=7`, após `/api/meta`, com `Referer` da página do filme, com `Sec-Fetch-*`, com cookies da homepage | **403** em todas as variações |
| Fonte CdD | `POST /api/source/movie/598?server=1` | **405** (o endpoint existe e é GET — confirma o caminho) |
| Página do filme | `GET https://rivo.st/movie/598-city-of-god` | **403**, 5.310 bytes — página de challenge do Cloudflare ("Just a moment...") |
| `rivo.st/api/servers` | — | **404** (a API só existe no `f.rivo.st`) |
| `mom.rivo.st` | — | 200, mas é o analytics (Rybbit) — `/api/servers` lá dá 404 `API_ROUTE_NOT_FOUND`. Beco sem saída. |

A homepage **não define cookies** (o jar volta vazio), e o `/api/servers`
**não define `Set-Cookie`** — não há sessão a capturar.

## 3. Por que é gate de IP (e não muro por desenho)

1. **Os mesmos headers passam em 2 dos 3 endpoints** (`/api/servers` e
   `/api/meta` devolvem 200 da VM). Só o endpoint de fonte barra.
2. **Não há login, token, captcha ou selo na cadeia.** O plugin é
   CloudStream puro (sem navegador, sem WebView) e funciona no celular
   do Davi — o teste dele em 2026-12-06 ("retorna stream") é consistente
   com o código. Um muro por desenho (token por usuário, requisição
   selada, Turnstile) valeria no celular também — como o CineJoy.
3. **O 403 é JSON do app** (`{"error":"Forbidden"}`, 21 bytes), não página
   de challenge HTML — é o app negando o pedido, com os headers certos.
   O que sobra de diferente entre a VM e o celular é o IP de origem
   (datacenter vs residencial/móvel). É o mesmo padrão do Netcine.
4. **O plugin prova o formato da resposta** (`RivoParser.kt`,
   `parseSourceResponse`): `{sources:[{kind: hls|mp4, url, quality}],
   subtitles:[{url, label, lang, direct}]}` — ou seja, o endpoint
   devolve URL de vídeo direta quando aceita o pedido.

**Ressalva honesta:** não dá para descartar 100% que falte algum outro
header/param que o plugin envia e o curl não replicou (o `app.get` do
CloudStream manda mais headers de transporte, mas nenhum deles decide
um 403 de app). O probe no BeamUp é o teste que desempata: se o
`/api/source` passar do IP do BeamUp, era o IP da VM; se der 403 lá
também, o port fecha como "só IP residencial/móvel".

## 4. Áudio e legendas (o que se sabe sem o vídeo)

- **Conteúdo majoritariamente em inglês** (análise GuiRepo) — o que, para
  o MovieBox, é qualidade, não bloqueio.
- **PT está previsto no código, sem garantia por título:**
  `RivoParser.languageFromQuality` lê o parêntese do campo `quality`
  ("1080p (Portuguese Brazil)" → `Dublado`; "1080p (Portuguese)" +
  subtítulo → `Legendado`; "Dual Audio" → `Dual Áudio`; "(English)" →
  `Original / Estrangeiro`) e `inspectHlsManifest` lê as faixas de
  áudio do master `.m3u8` (PT/EN — a análise GuiRepo diz que HLS foi
  probado com faixas PT/EN).
- **Legendas:** o `parseSourceResponse` normaliza com prioridade
  **PT-BR = 0** (`pb`/`pt-br`/`pt_br`/`pob`/"Brasil"), Português = 1,
  Inglês = 2, Espanhol = 3. URLs diretas quando `direct=true`, senão
  via `GET /api/subtitle?url=<codificado>`.
- **Não verificado da VM:** sem o `/api/source`, não dá para dizer se
  CdD ou BB 1x1 têm faixa PT ou legenda PT-BR. Isso só se prova no
  probe (ou no celular).

## 5. O que o Rivo traz de novo (se portar)

- **Fonte de outros idiomas** (EN-first) para substituir o MovieBox —
  é o motivo desta re-verificação. O MovieBox hoje é a única fonte de
  outros idiomas do addon; o Rivo, se portável, assume esse papel
  (com a vantagem de ter detecção de PT no código, quando houver).
- API JSON própria, sem scrape de HTML, sem login, sem captcha;
  título → ID direto pelo TMDB id (sem problema de índice);
  servidores com failover (5, tentar em paralelo como o plugin faz).

## 6. Caminho do port (se o probe no BeamUp passar)

Em `providers/rivo.js` (novo), seguindo `Rivo.kt`/`RivoParser.kt`:

1. `GET https://f.rivo.st/api/servers?v=7` com os `apiHeaders` (§2) →
   lista `{id, label}` (fallback no código: 1 Oracle, 2 Phoenix,
   3 Kraken, 5 Zenith, se o endpoint falhar).
2. Em paralelo, por servidor:
   filme: `GET /api/source/movie/<tmdbId>?server=<id>`;
   série: `GET /api/source/tv/<tmdbId>?s=<temporada>&e=<episodio>&server=<id>`.
3. Parse `{sources, subtitles}` como `parseSourceResponse`: só `kind`
   `hls`/`mp4` com URL http; `quality` traz a resolução + o idioma no
   parêntese; legendas com prioridade PT-BR (0) e proxy
   `/api/subtitle?url=...` quando `direct=false`.
4. HLS: validar o master com os `mediaHeaders` do plugin (UA Chrome
   137, `Accept: */*`, `Referer: https://f.rivo.st/`,
   `Origin: https://f.rivo.st`) — só entregar se voltar `#EXTM3U`
   (como o plugin faz no `inspectHlsManifest`); ler altura máxima e
   faixas de áudio do master; MP4: entregar direto.
5. **Fresco por request** (fora do cache de 10 min, como WatchPlay/
   FSHD/FilmeFlix/Pomfy/TopFlix) — as URLs devem ser de curta vida
   (a confirmar no probe: testar se a URL do master aceita Range e
   se sobrevive minutos depois).
6. Áudio: do parêntese do `quality` + faixas do master (Dublado /
   Legendado / Dual Áudio / Original); nome do cartão com a bandeira
   do idioma (formatador v0.9.1); legendas como `stream.subtitles`
   do Stremio.
7. **Headers no `proxyHeaders`**: `Referer: https://f.rivo.st/` (o
   player precisa mandar, como o plugin manda no `mediaHeaders`).

## 7. O que falta para decidir

- **Probe no BeamUp (só com aprovação do Davi):** rota temporária que
  chama `GET /api/source/movie/598?server=1` (e o BB 1x1) com os
  `apiHeaders` a partir do IP do BeamUp e devolve só status/bytes/
  flags (kind, quality, nº de sources). Se voltar 200 com sources,
  o port destrava (§6); se voltar 403, o Rivo fecha como "só IP
  residencial/móvel" e o MovieBox continua sendo a única fonte de
  outros idiomas.
- Não gastar teste no celular com a API — o plugin já provou que o
  celular passa; o que falta é provar o IP do servidor.

## 8. Arquivos e provas

- Plugin lido: `guilhermehanti/guirepo`, `RIVO/src/main/kotlin/com/rivo/Rivo.kt`
  (381 linhas) e `RivoParser.kt` (cópias em `/tmp/Rivo.kt`, `/tmp/RivoParser.kt`).
- Provas de rede: `/tmp/rivo-servers.json` (200, 5 servidores),
  `/tmp/rivo-meta.json` (200, CdD), `/tmp/rivo-src*.json` (403, 21 bytes),
  `/tmp/rivo-home.html` (200, 1.075.205 bytes),
  `/tmp/rivo-cdd.html` (403, challenge Cloudflare, 5.310 bytes).
