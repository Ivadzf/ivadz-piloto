# MegaEmbed (`mgeb.lat`) — Análise para o King Cine

**Data:** 2026-12-09 (noite)
**Veredito: PARCIALMENTE PORTÁVEL — filmes com fonte direta, séries não.**
**Origem:** o site do Iracema Flix (`iracemaflix.eu.cc`) lista um player "MGEB"
(`mgeb.site`) entre seus 6 embeds por TMDB id. A prova do MegaEmbed já estava
pendente na lista (`LISTA-PORTAR.md` §2) desde a análise da fork brunosoares9:
Cloudflare 403 da VM, `mgeb.lat` "nem conecta". Hoje à noite o quadro mudou.

## O que mudou

- `mgeb.lat/embed/<tmdb>` responde **200 da VM** (15 KB, HTML em pt-br),
  duas vezes seguidas (19:37 e 19:44), com token novo a cada fetch.
- `megaembed.com` continua 000, `mgeb.site` 000, `mgeb.space` 403 Cloudflare,
  `embedplayapi.top` 403 Cloudflare. **Só o `mgeb.lat` abriu.**
- `megaembedapi.site/api/movie/<tmdb>` dá 200 mas é 404 ("Page Not Found") —
  não é a API, é só a home do tema.

## A cadeia (provada da VM)

Padrão: `GET https://mgeb.lat/embed/<tmdb>` → `var sources = [...]` no HTML →
cada fonte é um HLS direto ou um proxy.

### Cidade de Deus (`tt0317248`) — cadeia completa, ponta a ponta

Embed 200 → 2 fontes:

1. **uqload (direta, `direct: true`)** —
   `https://strm14.uqload.vc/hls2/04/06089/nz7hpnvxelmx_h/master.m3u8?t=...&s=1796855868&e=14400`
   - master.m3u8 **200** (1.134 B): variante única **720p**
     (`1280x720`, `avc1.64001f`, `mp4a.40.2`)
   - **Áudio declarado na playlist:** `Português` (pt, DEFAULT + AUTOSELECT) e
     `Español` (es). PT é o áudio padrão.
   - Playlist de áudio `index-a1.m3u8` **200** (267 KB, lista real de segmentos);
     playlist de vídeo `index-v1-a1.m3u8` **200** (271 KB);
     segmento `seg-1-v1-a1.ts` **200** (743 KB, **MPEG-TS real**).
2. **proxy `hls.php`** (`cdn--xn.s13-st1001604.lat/includes/hls.php?url=v2...`,
   `referer=embedplayer2.xyz`) — **403 da VM** (nginx + WAF), mesmo com o
   Referer correto. É o mesmo bloqueio de IP de datacenter visto no Superflix.

### Duna: Parte 2 (`tt15239678`) — fonte direta funciona com Referer

- Fonte direta: `https://jZdDKEFw9oEu0.marketforecasting.cfd/.../hls3/01/15222/9amjkll686lw_h/master.txt`
  - Sem Referer: **404**. Com Referer (`uqload.vc`, `mgeb.lat` ou
    `embedplayer2.xyz`): **200**.
  - Variante única **1920x800** (`avc1.640028`, `mp4a.40.2`); playlist de
    vídeo **200** (79 KB); segmento `seg-1-v1-a1.woff2` **200** (193 KB,
    **MPEG-TS real**, 1 trilha AAC).
  - **Áudio NÃO declarado:** o áudio é muxado (sem `#EXT-X-MEDIA`), sem tag
    de idioma no segmento (ffprobe: 1x h264 + 1x aac, sem `language`).
    Não dá pra saber se é dublado ou original sem ouvir — teste no celular.

### Cobertura (amostra de 7 filmes)

| Título | Fonte direta? |
|---|---|
| Cidade de Deus | sim (uqload, 720p, PT) |
| Duna: Parte 2 | sim (marketforecasting.cfd, 1920x800, áudio sem rótulo) |
| Matrix, John Wick 4, Avatar 2, Top Gun: Maverick, Oppenheimer, Vingadores: Ultimato | **não — só o proxy `hls.php`** (403 da VM) |

Ou seja: ~2 em 7 filmes têm fonte direta. O resto depende do proxy, que a VM
não alcança.

### Séries — sem fonte direta na amostra

- Breaking Bad 1x1 (`/embed/tt0903747/1/1`) e 1x2, Round 6 S1E1
  (`/embed/tt10919420/1/1`): embed 200, mas **só o proxy `hls.php`**.
  Nenhuma fonte direta. Na prática, séries dariam 0 streams úteis do BeamUp.

## O que falta provar

1. **O proxy `hls.php` passa do BeamUp?** Da VM dá 403; o BeamUp é outro
   datacenter, então o provável é 403 também — mas só uma probe (ou o
   deploy do provider) confirma. Do celular (IP móvel) o padrão Superflix
   sugere que passa.
2. **Áudio dublado nos títulos estrangeiros com fonte direta?** CdD é
   brasileiro (PT = original). Duna 2 não declara idioma. Teste no celular
   resolve: tocar Duna 2 e ouvir.
3. **Cobertura real:** a amostra é pequena (7 filmes). Um provider que só
   retorna a fonte direta quando existe cobriria uma fração dos filmes.

## Decisão

O MegaEmbed como provider seria **filmes apenas, retornando só a fonte
direta quando ela existe** (o proxy `hls.php` ficaria de fora, porque do
BeamUp ele deve dar 403 como dá da VM). Isso adiciona streams reais para
uma parte dos filmes — CdD 720p PT e Duna 2 1920x800 provados — e nada para
séries. Cobertura parcial, mas cadeia 100% provada da VM, sem token por
usuário, sem login, sem captcha.

Se o Davi aprovar, o porte segue o padrão dos outros: `GET /embed/<tmdb>`,
extrair `var sources`, filtrar `direct: true`, passar o Referer
(`https://uqload.vc/` ou o da fonte) via `proxyHeaders`, e rotular o áudio
a partir da playlist (`#EXT-X-MEDIA` quando existir).

## Evidência bruta

`~/workspace/mega-check/` — páginas do embed, playlists e segmentos
(`mgeb-cdd.html`, `cdd-uq.m3u8`, `cdd-v1.m3u8`, `cdd-a1.m3u8`,
`duna-direct.txt`, `duna-var.txt`, `duna-seg.woff2`, cobertura em
`cov-tt*.html`).

## Veredito da probe no vivo + porte (2026-12-09, v0.9.12)

**Probe `/_probe-megaembed` lida no vivo em 2026-12-09 20:52: verdict
`proxy-blocked` em 220 ms** — embed 200 (14.912 B, 2 sources, proxy
presente), playlist do `hls.php` HEAD 404 e GET 404 (1.972 B HTML,
não é playlist), segmento nem testado. **O proxy `hls.php` está
FECHADO p/ o addon, do BeamUp igual à VM.** A probe foi removida na
v0.9.12 (mount retirado; `lib/probe.js` apagado em commit separado).

**Decisão do Davi ("Pode portar"): portado na v0.9.12, só com a FONTE
DIRETA, filmes apenas** (`providers/megaembed.js`, 22 providers).
A entrega por fonte foi refinada na hora do porte (não estava no
relatório original): a fonte uqload traz `"noReferrer": true` e o
master dela EXIGE sem Referer (com Referer do embed vira um master
degradado, sem #EXT-X-MEDIA e com variante relativa que dá 403 sem a
query) — por isso vai por URL direta sem Referer (master/variante/
segmento provados 200 sem Referer; CdD 720p Dublado). A fonte
marketforecasting exige Referer (404 sem) e vai pelo proxy do addon
(Duna 2 720p sem rótulo de áudio, master/variante/segmento provados
200 pelo proxy). O embed usa o id do TMDB (693134 = Duna 2) — o
numérico do IMDb devolve `var sources = []`. Cobertura segue parcial
(~2 de 7 filmes) e a fonte direta rotaciona.
