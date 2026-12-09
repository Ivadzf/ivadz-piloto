# CineVeo (`cineveo.cfd`) — re-análise direta (2026-12-08)

Veredito: **PRECISA PROVA** — a evidência mudou desde a análise da fork (200 em
2026-11-20/23 → 403 duro em tudo hoje). Falta a prova no IP de deploy (BeamUp,
decisiva p/ o addon) e/ou no celular (decisiva p/ o plugin repo, que roda no
aparelho do usuário).

## O que é

- Catálogo PT-BR (filmes + séries) sobre Invision Community (IPS) com camada
  própria de vídeo; sem login, sem captcha/Turnstile observado, sem credencial
  embutida. Domínio registrado ~2026-11-03 (siteconfiavel, 26 dias em
  2026-11-29).
- API JSON direta, indexada por TMDB id (sem busca por título p/ resolver):
  `GET /api?action=details&type=movie|series&id=<tmdb>` → `{ type, item,
  servers: { dub: [], leg: [] } }` (filme) ou `{ type, item, episodes[],
  seasons }` (série). Episódio: página
  `/series/<slug>-t<S>-ep<E>.html` com `<script id="initialEpisodeData">`
  (servidores em `download` → `/api?action=episodeDownload&...` → 302).
- Busca textual existe (`/buscar?q=` → `/api?action=catalog&type=...&search=`),
  mas não é necessária p/ o port (consulta por TMDB id).
- Vídeo: `servers[].url` = `/api/vod-resolve?token=...` (302 p/ MP4 assinado
  em `pub-*.r2.dev`, validade 5 h, provado 206 pela fork) ou MP4 direto;
  `type` = `mp4`/`hls`. Token é por requisição, não é credencial.
- Espelho do mesmo catálogo: `www.pobreflixfree.homes` (fork; `episodeDetails`
  na API). Também 403 da VM — e está na 2ª leva em análise (2026-12-08).
- Não é duplicata de nenhum provider do King Cine; não é rede barrada
  (Superflix/WarezCDN, Xtream, Vizer).

## Provas da VM (2026-12-08 ~16:21-16:25, curl)

Todos os testes abaixo devolveram a mesma página estática Cloudflare
**"Attention Required! | Cloudflare — Sorry, you have been blocked"**
(~4.555 bytes, `text/html`, sem JS challenge, sem Turnstile, sem `cf-chl`):

| # | Requisição | Resultado |
|---|---|---|
| 1 | `GET https://cineveo.cfd/` (curl default) | 403, 4.555 B |
| 2 | raiz, UA Chrome 137 | 403, 4.555 B |
| 3 | API filme CdD `action=details&type=movie&id=598`, perfil `api` da fork (UA + `Accept-Language: pt-BR` + `Accept: application/json` + `X-Requested-With: XMLHttpRequest`) | 403, 4.556 B |
| 4 | API série BB `type=series&id=1396`, mesmo perfil | 403, 4.555 B |
| 5 | API filme + `Referer: https://cineveo.cfd/` | 403, 4.557 B |
| 6 | API filme forçando IPv4 (`-4`) | 403, 4.556 B |
| 7 | `https://www.cineveo.cfd/` | 000 (não conecta) |
| 8 | espelho `pobreflixfree.homes/api?action=details&type=movie&id=598` | 403, 4.564 B |
| 9 | espelho raiz | 403, 4.564 B |
| 10 | espelho `action=episodeDetails&id=1396&season=1&episode=1` | 403, 4.564 B |
| 11 | API filme, headers completos de navegador (HTTP/2, Sec-Fetch-*, Sec-Ch-Ua-*, Origin, Referer, `Accept-Encoding: br`) | 403, 1.581 B (brotli → mesmos 4.556 B da página de bloqueio) |
| 12 | API filme via POST | 403, 4.556 B |
| 13 | busca `/api?action=catalog&type=movie&search=cidade de deus` | 403, 4.556 B |
| 15 | `pobreflixfree.homes/` sem www | 403, 4.564 B |

- `browser.open` em `https://cineveo.cfd/` também 403 (segundo egress
  independente). Ou seja: **não é falha só da VM nem só de um IP** — o egress
  da VM (IPv6 `2606:54c1:1:6f::18e:132`, que rotaciona) e o do serviço de fetch
  são ambos bloqueados.
- O bloqueio **não é sensível a headers**: UA, Referer, X-Requested-With,
  Sec-Fetch e HTTP/2 não mudam nada. Não há challenge p/ resolver (e furar
  captcha/Turnstile é barrado pela regra dura de qualquer forma).
- Mudança vs fork: em 2026-11-20 o design doc registra "Páginas e API
  responderam `200` ao `fetch` direto com `User-Agent` de navegador"; a fork
  verificou filme 5/5, tv 4/5 em 2026-11-23. Entre 23/11 e 08/12 o site
  endureceu o Cloudflare (Bot Fight Mode / regra WAF por ASN de datacenter
  é a hipótese mais provável — a página é o bloqueio WAF 1020, não challenge).

## O que falta provar (teste exato)

1. **Probe no BeamUp (decisiva p/ o addon King Cine)** — rota temporária
   `/_probe-cineveo` no addon, mesmo padrão das probes Doramogo/Mega
   Filmes/Rivo: `GET https://cineveo.cfd/api?action=details&type=movie&id=598`
   e `...&type=series&id=1396`, devolver só status + bytes + `servers.dub /
   leg` presentes. Se 200 + JSON com servidores → **PORTÁVEL p/ o addon**
   (`providers/cineveo.js`: API → `servers.dub`/`leg` → MP4 direto ou HLS
   pelo proxy; `vod-resolve` devolvido como está, sem resolver o 302).
   Se 403 → **NÃO PORTÁVEL p/ o addon** (gate de IP de datacenter; o
   servidor não passa e não há o que furar sem navegador/headless).
2. **Teste no celular (decisivo p/ o plugin repo)** — no Termux:
   `curl -s -o /dev/null -w "%{http_code} %{size_download}" -A "Mozilla/5.0
   (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko)
   Chrome/137.0.0.0 Safari/537.36" -H "X-Requested-With: XMLHttpRequest"
   "https://cineveo.cfd/api?action=details&type=movie&id=598"`.
   Se 200 + JSON → **PORTÁVEL p/ o plugin repo** (o plugin roda no aparelho,
   IP residencial/móvel; portar o provider da fork, não o addon). O teste no
   celular NÃO destrava o addon: mesmo que o site abra no celular, o BeamUp
   continuaria bloqueado.

## Linha proposta p/ o LISTA-PORTAR.md (§2, mantém)

| **CineVeo** (`cineveo.cfd`, re-análise direta 2026-12-08) | API JSON direta (`/api?action=details&type=movie\|series&id=<tmdb>` → `servers.dub`/`leg`, mp4/hls via `vod-resolve` 302 p/ R2; espelho `pobreflixfree.homes` = mesmo catálogo), fonte nova | **Cloudflare 403 duro em TUDO da VM desde ~23/11** (raiz, API filme/série, espelho, POST, busca — mesmo com UA + Referer + X-Requested-With + Sec-Fetch + HTTP/2; `browser.open` também 403; página "Attention Required", sem challenge/Turnstile; fork tinha 200 e filme 5/5, tv 4/5 em 2026-11-23) | **Probe no BeamUp** (`/_probe-cineveo`, API CdD 598 + BB 1396): se 200 → port limpo p/ o addon (`providers/cineveo.js`); se 403 → NÃO PORTÁVEL p/ o addon. **Teste no celular** (curl no Termux, mesma API): se 200 → PORTÁVEL p/ o plugin repo (roda no aparelho). Ver `CINEVEO-INVESTIGACAO.md`. |
