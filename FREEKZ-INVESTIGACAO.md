# Investigação: `freekz.to` (bCine) — dá para portar para o King Cine (no lugar do MovieBox)?

Data: 2026-12-08 · Testes feitos da VM (curl, sem navegador, sem login).
Títulos de controle: Cidade de Deus (TMDB `598`, IMDb `tt0317248`) e
Breaking Bad 1x1 (TMDB `1396`, IMDb `tt0903747:1:1`).

**Veredito: NÃO PORTÁVEL — fechado por desenho. O freekz.to é só um front:
o vídeo vem do embed `1embed.lol`, que exige Turnstile + PoW + shield +
POST assinado antes de revelar qualquer URL de vídeo. Não é gate de IP —
o muro valeria igual do celular do Davi (o addon não tem navegador para
resolver Turnstile, e PoW/shield são anti-bot). O outro provedor do app,
"beech"/BCINE (`scrennnifu.click`), não responde da VM e o player nem o
usa — o iframe é sempre o 1embed. Não gastar probe/deploy.**

Nenhuma credencial, token ou URL assinada está colada neste relatório.

---

## 1. O que é o freekz.to

- **Front web do app bCine / FREEKZ.APP** (Android + Smart TV). Site
  `https://freekz.to/` (Next.js, `lang="en"`, `<title>bCine</title>`),
  sem login para navegar; catálogo via TMDB (filmes e séries).
- **O próprio app diz:** "All content is provided by external
  third-party services." e anuncia "Multi-dub audio support for more
  language options" e "High-quality streaming". O app Android vive em
  `https://v.freekz.to/` (landing "FREEKZ.APP | Free 4K Movie & TV
  Streaming for Android & Smart TV", APK em `freekz.app`).
- **Player em `https://player.bciney.to/`** — redireciona para o próprio
  `freekz.to` (mesmo HTML, mesmo hash de build). Não é um host de
  vídeo separado.
- **Idioma:** interface em inglês; catálogo TMDB multi-idioma; o app
  anuncia áudio multi-dublado — **os idiomas de áudio não foram
  verificáveis** (nenhuma URL de vídeo alcançável, ver §3). Para o
  MovieBox, inglês seria qualidade — irrelevante aqui, pois o site
  não é portável.

## 2. A cadeia, passo a passo

| Passo | URL | Resultado |
|---|---|---|
| Homepage | `GET https://freekz.to/` | **200**, 49.094 bytes |
| Catálogo | `GET https://freekz.to/movies` | **200**, 40.835 bytes |
| Filme CdD | `GET https://freekz.to/movie/598` | **200**, 96.569 bytes — `<title>City of God - bCine</title>` |
| Player (filme) | iframe montado pelo app | `https://1embed.lol/movie/598?autoplay=1&autonext=1` |
| Player (série) | iframe montado pelo app | `https://1embed.lol/tv/1396/1/1?autoplay=1&autonext=1` |
| Embed CdD | `GET https://1embed.lol/movie/598?autoplay=1&autonext=1` | **200**, 23.295 bytes (shell Next.js, sem vídeo no HTML) |
| Embed BB 1x1 | `GET https://1embed.lol/tv/1396/1/1?autoplay=1&autonext=1` | **200**, 25.575 bytes (idem) |
| Embed raiz | `GET https://1embed.lol/` | **200**, 135.203 bytes |

**Não há problema de índice título → ID:** os links do catálogo são
`/movie/<tmdbId>` direto (`href:"/movie/".concat(t.id)`), e o iframe
usa o TMDB id direto. O problema é o que vem depois.

O código do player (chunk `app/movie/[id]/page-*.js`) monta o iframe
assim, sem ramificação por provedor:

```js
src: "movie" === t
  ? "https://1embed.lol/movie/".concat(a, "?autoplay=1&autonext=1")
  : "https://1embed.lol/tv/".concat(a, "/", w, "/", j, "?autoplay=1&autonext=1")
```

Download: `https://1embed.cc/download/movie/<id>`. Trailers:
`https://trailers.videasy.net/getOldestTrailer?id=<imdbId>` (só trailer,
não é o vídeo).

## 3. O muro: o 1embed exige Turnstile + PoW + shield + POST assinado

A página do embed é um shell ("1EMBED - Movie & TV Stream Embeds",
"Pass any TMDB ID into an iframe and stream with multi-server failover
and built-in subtitles", "CHECKING EXPO — Tap a failed server to try it
again"). Nenhum `.m3u8`/`.mp4` no HTML estático. O que os chunks do
1embed revelam (lidos na íntegra):

1. **Turnstile obrigatório, por desenho:** sitekey
   `0x4AAAAAAGYQoxnuF3FWk5Yq` fixa no código, `__zxcRefreshTurnstile`,
   `window.turnstile.reset/remove`, `challenges.cloudflare.com` no HTML.
   Sem o solve, não há token de guarda.
2. **PoW (proof-of-work):** `POST /api/pow` com header `x-zxc-guard`;
   o servidor responde `POW_REQUIRED` e o cliente resolve o desafio e
   reenvia com `x-zxc-pow`.
3. **Shield:** `POST /api/shield` com token `zxc-shield`
   (`GET /api/shield` → 404, POST-only).
4. **Sources só via POST assinado:** `POST /api/sources/<id>` com corpo
   `{p, ts, sig}` e headerToken `hdr|<i>|<s>|<y>` calculados no cliente
   (`w("hdr|".concat(...))`), mais `x-zxc-guard` e `x-zxc-pow` quando
   exigidos. `GET /api/sources/movie/598` direto devolve o shell HTML
   (a rota é POST-only). Legendas: `/api/subtitles?id=...&type=tv&season=...&episode=...`.
   A mídia vai por `workerProxyUrls` (`/api/v...`).
5. **O vídeo nunca aparece no HTML:** os servidores são checados no
   cliente ("CHECKING EXPO") e a URL só existe depois do Turnstile +
   PoW + shield + POST assinado.

Replicar isso no servidor exigiria resolver Turnstile (barrado pela
regra dura — sem furar captcha) e reimplementar PoW + shield + assinatura
— anti-bot por desenho, frágil e sem sentido para um provider. É o mesmo
padrão do CineJoy (requisição selada) e do watched.cx (Turnstile +
fingerprint): **muro por desenho, não gate de IP**.

## 4. O provedor "beech"/BCINE (`scrennnifu.click`) — beco sem saída

- Nas settings do app, o provedor recomendado é `beech` ("BCINE —
  Recommended · Auto play / Auto Next"), com host
  `https://scrennnifu.click` e um probe de latência
  (`fetch(t, {mode:"no-cors", cache:"no-store"})`).
- **O host não responde da VM:** o DNS resolve
  (`198.18.162.20` — faixa CGNAT de benchmark, 198.18.0.0/15), o
  handshake TLS completa (certificado válido), mas a request nunca
  devolve nada (HTTP 000, tanto HTTPS quanto HTTP).
- **E o player nem o usa:** o componente do player monta o iframe
  sempre com `1embed.lol` (ver §2); o `player_provider` do
  `localStorage` só é escrito nas settings, nunca lido pelo player
  nos chunks baixados. Os provedores antigos (`videasy`, `vidsrc`,
  `cedar`, `1embed`) são migrados para `beech` nas settings, mas o
  vídeo continua vindo do 1embed.
- Ou seja: mesmo que o `scrennnifu.click` respondesse, não há caminho
  do player até ele no código do app.

## 5. Conclusão

- **freekz.to: NÃO PORTÁVEL.** O site é um front TMDB que embute o
  1embed; o 1embed é fechado por desenho (Turnstile + PoW + shield +
  POST assinado). Não há URL de vídeo alcançável pelo servidor.
- **Não gastar probe no BeamUp nem teste no celular:** o muro não é
  de IP — um probe devolveria o mesmo shell, e o celular só tocaria
  porque tem navegador (e o addon não tem).
- **MovieBox FICA** (a substituição dependia de um dos dois ser
  portável; o Rivo segue pendente de probe, ver `RIVO-REVISAO.md`).

## 6. Arquivos e provas

- Provas de rede: `/tmp/freekz-home.html` (200, 49.094 bytes),
  `/tmp/freekz-movies.html` (200, 40.835 bytes),
  `/tmp/freekz-cdd.html` (200, "City of God - bCine"),
  `/tmp/e1.html` (1embed CdD, 200, 23.295 bytes),
  `/tmp/e2.html` (1embed BB 1x1, 200, 25.575 bytes).
- Chunks: `/tmp/freekz-chunks/` (20 arquivos, app),
  `/tmp/freekz-movie-chunks/` (20 arquivos, página do filme),
  `/tmp/e1-chunks/` (15 arquivos, 1embed — Turnstile/PoW/shield).
- O `scrennnifu.click` não responde (TLS ok, HTTP 000); o player é
  1embed.lol em todos os casos.
