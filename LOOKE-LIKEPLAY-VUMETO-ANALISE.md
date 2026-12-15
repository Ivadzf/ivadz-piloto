# Looke + LikePlay + Vumeto — análise p/ King Cine (2026-12-14)

Sem conta criada, sem credencial/chave/token reproduzido, sem commit/porte/probe.

## Resumo

| Item | Veredito |
|---|---|
| **LikePlay 3.0.1** | **Portável provado (VOD "Outros")** — pendente probe Render + play no celular. TV ao vivo não portável (Xtream embutido). |
| **Looke 7.1.3** | **Não portável** — DRM legal (Widevine/FairPlay/PlayReady) com licença por conta + login de assinatura. |
| **vumeto.live** | **Não portável** — mídia principal é relay preso a sessão/Sec-Fetch com lease expirável; direto é EN sem legenda PT; único PT-BR é o MovieBox já conhecido/desativado. |

---

## 1. LikePlay 3.0.1 — portável provado (VOD), pendente Render + celular

- **Pacote:** `app.likeplay.android` v3.0.1 (30001), nativo Kotlin/Compose + Media3, backend Supabase próprio, site `likeplay.app`, na Play Store. Grep de camuflagem (`NETCINEVAR`/`dg10.tv`/`pp_hlsProtected`) negativo — não é família conhecida, backend próprio de um dev.
- Login existe (conta grátis/perfis), mas há **modo visitante**; sem Pix/VIP. "Premium 4K" é seção, não paywall observado.

### Três catálogos + TV

1. **"Outros" (o grande)** — derivado de M3U republicada (`streaming.likeplayfilmes.com/filmes-series.m3u`, declarado no `index.json` público): **30.676 títulos (21.751 filmes + 8.925 séries), 272.588 episódios**, 43 seções (gêneros, Netflix/HBO/Disney+/Globoplay/Dorama/Novelas/Crunchyroll…). **6.227 itens legendados** (seções próprias, marcador `[LEG]`); o resto presumivelmente dublado PT. Pôsteres TMDB.
2. **Principal (DirectPlay)** — tabela `content` no Supabase: só 59 títulos/220 episódios, HLS próprio com escada 360/480/720/1080p, áudio PT-BR + legendas PT/EN/ES declarados. Muitos sem vídeo configurado. Leitura REST só com a chave anon pública do app (não reproduzida aqui).
3. **Premium** — 116 títulos/255 episódios, HLS 1080p PT-BR+EN, legenda PT — mas servido de **servidor caseiro** (DuckDNS, via redirect). Frágil p/ addon público.
4. **Ao vivo** — `channels.json` público, 770 canais, mas **655 URLs são Xtream com credencial embutida na URL** + função proxy de retransmissão. **Não portável** pela regra dura, igual BRFlix TV. Nenhuma credencial foi buscada/reproduzida.

### Mapa título→stream ("Outros") — provado da VM, sem login

Cadeia 100% HTTP puro, storage público do Supabase, sem conta/token/Referer:

1. `others/search.json` (200, 5,6 MB) — 30.676 itens com id/título/kind/seção/página. CdD, Breaking Bad e Duna: Parte Dois presentes.
2. `others/g/<seção>-<página>.json` (200 itens/página) — filme traz campo de URL, série traz episódios `[[temporada, episódio, url], …]` (Breaking Bad: 62 episódios mapeados).
3. URL de mídia `streaming.likeplayfilmes.com/r/<hex>/<uuid>` → 302 → 302 → **MP4, Range 0-0 = 206 `video/mp4`** da VM (datacenter), repetido 2× (não é one-time): CdD 1,08 GB · BB T1E1 505 MB · Duna 2 2,50 GB (este cai em **IP cru http** no redirect final; os outros terminam https no próprio host).
4. Fallback público `functions/v1/others-resolve` responde 200 sem header e devolve URL de retransmissor.

Qualidade real não provada sem tocar; tamanhos sugerem 720p (CdD/BB) a 1080p/720p alto (Duna) — não rotular por bitrate/tamanho.

### Ressalvas p/ porte

- `search.json` de 5,6 MB e páginas de série até ~1 MB pedem **cache forte** no addon p/ não queimar banda da Render.
- Casamento por título+ano (slug), duplicatas entre seções (30.415 ids únicos), variantes `[LEG]` como itens separados — dá p/ rotular Dublado/Legendado pela seção.
- Parte dos redirects finais é **http/IP cru** — testar se o player aceita (cleartext).
- Origem é M3U de terceiros republicada: se o host cair/rotacionar, retorna vazio.
- Principal/Premium tecnicamente portáveis, mas catálogo pequeno (e Premium em servidor caseiro) — não valem como fonte principal.

**Teste que fecha:** probe na Render (search→página→Range 0-0 em CdD e BB T1E1; 403/timeout do IP AWS derruba p/ "host futuro") + play no celular p/ confirmar áudio PT-BR, legenda nos `[LEG]` e resolução real.

---

## 2. Looke 7.1.3 — não portável (DRM legal + login)

- **Pacote:** `br.com.encripta.looke` v7.1.3, Android TV + celular, Kotlin/Compose + Media3, Firebase, billing Google/Amazon. É o **Looke oficial** (streaming legal BR), parceiros Claro/TIM. Grep de camuflagem negativo.
- **Família:** Encripta/OTTVS, plataforma OTT legal white-label — nada de família pirata conhecida.
- **Hosts:** API `looke-service.ottvs.com.br/v1`; licença DRM `license.ottvs.com.br` (Widevine LicenseProxy parametrizado por userId+deviceId, FairPlay equivalente); heartbeat/config OTTVS.
- **Bloqueios observados na cadeia, não inferidos do nome:**
  1. **DRM legal no player:** Widevine obrigatório (`Encrypted Android playback requires a Widevine DRM policy`), PlayReady e FairPlay. Mídia cifrada, licença por usuário/dispositivo — bypass fora das regras.
  2. **Login/sessão obrigatórios:** authsession JWT, perfis/PIN, limite de streams concorrentes, landing sem assinatura.
  3. Assinatura/aluguel pagos — nem catálogo grátis aberto há p/ sondar.
- Mesmo padrão do NetMovies já fechado. Só reabriria com título gratuito sem login cuja mídia tocasse sem licença DRM — contradiz o código; não vale teste de celular.

---

## 3. Vumeto (vumeto.live) — não portável

- SPA em inglês, sem login p/ assistir (registro fechado), catálogo TMDB: **anime + filmes + séries + cartoons**. Sem TV ao vivo, sem novela como categoria. Busca pública limpa `GET /api/search?q=` com TMDB id; player em `player.vumeto.live`.

### Cadeia (provada por curl da VM, sem conta/captcha)

1. `player.vumeto.live/embed/movie/{tmdbId}` ou `/embed/tv/{id}/{s}/{e}` → 200 com **token de sessão guest** em meta (sem ele, resolve = 403) e 9 providers internos (`cinelite-vault, stream-library, uwu, moviebox-0930, streamm4u, vidy-miami, play4u, hdmoviepoint, aniembed` + FebBox opcional que exige conta própria do usuário — fora).
2. `GET /_player/resolve` com header de sessão → JSON com sources/audioOptions/legendas. **Mapa TMDB→stream replicável em HTTP puro: sim.**
3. **A mídia é o problema:** maioria só como relay opaco `player.vumeto.live/media/<id>/…`, que responde **403 "Media is available inside the player"** sem `Sec-Fetch-Site: same-origin` (com esse header de navegador, 200; Referer/session não abrem). Relay com **lease expirável (410) + keepalive**. Player do Nuvio/AOTV não manda `Sec-Fetch-*` same-origin (header proibido) — e seria vídeo pelo relay deles, com expiração.

### Por provider (amostras CdD, BB T1E1, Duna 2)

- **stream-library ("Astra")**: única mídia direta aberta — HLS até 3840×1600, playlist/segmento 200 sem Referer, mas **áudio Original/EN e zero legendas**. Sem PT.
- **uwu ("Kumo")**: `directUrl` aberto 720p EN, legenda só EN.
- **moviebox-0930 ("Orion")**: é o **MovieBox conhecido** (CDN hakunaymatata). Única trilha PT: Duna 2 dublado PT-BR 480p/360p, fonte EN com legenda PT. Mas `directUrl` assinado deu 428/429 da VM e é duplicata do MovieBox já no código (desativado na Render por timeout).
- **play4u/streamm4u**: só relay 403 fora do player, EN sem legenda. **vidy-miami/hdmoviepoint/cinelite-vault**: falharam nas amostras. **aniembed**: sem fontes p/ filme/série; anime vai p/ embeds EN (`aniembed.se`/`megaplay.buzz`, sub/dub em inglês, sem PT).
- **Cobertura PT fraca:** CdD = zero fontes nos 9 providers; Avenida Brasil T1E1 = zero nos testados; BB anunciava ptbr no MovieBox mas a seleção retornou 503.

Não é artefato de datacenter: o 403 do relay é gate anti-hotlink deliberado. **Teste que mudaria:** Davi querer fonte EN 2160p sem legenda (exceção tipo frameXTV, mas pior); ou `directUrl` aberto com PT em amostra maior; ou o MovieBox tocar da Render (aí reativa o existente, não porta o Vumeto). Sem isso, não vale probe.

---

## Probe LikePlay na Render (2026-12-14, aprovado pelo Davi) — PASSOU

Rota temporária `/_probe-likeplay` (alvos fixos, sem parâmetro, sem URL de
mídia na resposta): commit `ce94719` sobe, `633e7aa` remove; 404 verificado
após a remoção, manifest 0.9.49 saudável, `/proxy` 404. Duas rodadas
completas do IP da Render, mesmos resultados.

### Cadeia (Render, rodada 1 / rodada 2)

- `index.json`: 200 em 403 ms, fio 1.209 B (br), decodificado 5.043 B;
  30.676 títulos, 272.588 episódios, 43 seções, atualizado em 2026-12-09.
- `search.json`: 200 em 401/181 ms; **fio 1.583.475/1.583.587 B (Brotli)**,
  decodificado 5.614.352 B, 30.676 itens, `Cache-Control: public, max-age=60`,
  ETag presente. Parse na CPU da Render: 696/494 ms; montar mapa por id:
  107/206 ms; heap transitório +20,8/+25,9 MB (corpo + parse completo na mão).
- **Revalidação condicional: 304 com corpo 0** nas duas rodadas
  (`If-None-Match`, 126/41 ms) — índice em memória revalida de graça.
- Páginas `g/<seção>-<página>.json` (`max-age=0`): filme fio 15,6–18,1 KB
  (decodificado 72–87 KB); **série fio ~229,5 KB, decodificado 1.084.527 B**
  (200 séries com todos os episódios na página), 144/54 ms.
- Mídia (Range `bytes=0-0`, redirects manuais, sem Referer/token):
  - Cidade de Deus (2002, filmes-nacionais): 302→302→**206 `video/mp4`**,
    total 1.081.332.296 B, final https no host de streaming.
  - Breaking Bad T1E1 (62 episódios mapeados): 302→302→**206**, total
    505.277.020 B, final https.
  - Duna: Parte Dois dublado: 302→**206**, total 2.503.141.152 B, final
    **http em IP cru**.
  - Duna: Parte Dois legendado: 302→**206**, total 2.366.611.261 B, final
    http em IP cru.
- **Qualidade/áudio declarados: nenhum campo** no índice nem na página.
  Áudio só se infere da seção (legendados = Legendado; nacionais = PT
  original; resto presumido Dublado). Não rotular qualidade por tamanho;
  exceção possível: seção `filmes-uhd-4k` (9 títulos). Play no celular
  continua necessário p/ áudio/resolução reais e p/ cleartext http.

### Desenho de cache p/ porte (banda da Render)

- **Índice**: singleton com dedupe (listas simultâneas compartilham a
  carga); carga fria completa ~0,8–1,3 s na Render — cabe no job de 12 s,
  sem warm-up em background. Lazy: só na primeira lista VOD após acordar
  (manifest/TV/logo não pagam). Mapa mínimo por título normalizado
  (sem pôster/raw): ~11 MB de heap residente medido na VM; transitório do
  parse ~21–26 MB. TTL 6 h com revalidação por ETag (304 = 0 B de corpo);
  erro mantém o índice velho (stale). Custo real = **1,58 MB por acordada
  com uso VOD** + 1,58 MB por atualização do catálogo: 5 acordadas/dia
  ≈ 237 MB/mês; 10/dia ≈ 475 MB/mês; 20/dia ≈ 950 MB/mês — acompanhar o
  medidor junto do pacote v0.9.48.
- **Armadilha do fetchguard**: `search.json` decodificado (5,61 MB) passa
  do teto de corpo de 4 MB do job — via `fetch().json()` o parse quebra.
  O provider precisa carregar o índice por https cru com tetos próprios
  (fio ≤ 3 MB, timeout ~20 s) ou ler o stream incremental; NÃO subir o
  teto global (histórico de OOM). Páginas (≤1,08 MB decodificado) cabem
  no fetch normal com Brotli automático.
- **Páginas/itens**: página de filme é barata (≤18 KB fio); a de série
  (229 KB fio) pede cache: LRU pequeno de páginas comprimidas (ex.: 4 ×
  ~230 KB) + cache do item resolvido por id (mapa de episódios, TTL 6 h,
  teto ~300) p/ episódios seguintes da mesma série não refazerem a
  página. Resultado no handler: TTL 60 min (URL `/r/…` sem token;
  estabilidade entre gerações do catálogo não provada).
- **Casamento**: título PT + original normalizados, sem `(LEG)`; filtrar
  kind + ano (id/raw/página, ±1); 4.126 títulos normalizados têm >1
  candidato (máx. 126) — teto de ~4 páginas buscadas por título,
  preferindo ano exato e seção dublada, dedupe por URL de mídia.
  `others-resolve` não é busca (exige a URL `u` já resolvida) — sem
  atalho p/ dispensar o índice.
- Sem validação de mídia por request no provider (Range só no probe):
  devolve a URL da página e o player segue os redirects (http final
  incluso — SBT http já tocou no celular; confirmar neste host).

**Recomendação: portar** (go do Davi + play no celular p/ áudio/qualidade).
É o maior catálogo PT já provado do IP da Render sem gate: 30.676 títulos
dub+leg, MP4 direto, cadeia rápida. Riscos: banda do índice por acordada,
página de série pesada sem cache, duplicatas no casamento, final http/IP
cru em parte dos títulos e origem ser M3U republicada (host pode cair).

## Porte LikePlay v0.9.50 (2026-12-14, go do Davi)

`providers/likeplay.js` no ar (commit `af5041a`): índice singleton
lazy TTL 6 h/ETag stale-em-erro via https cru com tetos próprios
(fio ≤ 3 MB, decodificado ≤ 16 MB), mapa mínimo, LRU 4 páginas +
cache de item TTL 6 h/teto 300, teto 4 páginas/título, resultado
TTL 60 min, cartão sem qualidade, áudio pela seção (nacional+pt =
Original). Verificado ao vivo na Render: manifest 0.9.50,
`/proxy` 404; CdD 1 cartão Original (22 streams), Breaking Bad
T1E1 1 Dublado (29), Duna 2 Dublado+Legendado (19). Custo de
banda esperado: 1,58 MB por acordada com uso VOD (≈237 MB/mês a
5/dia, 475 MB a 10/dia, 950 MB a 20/dia) + páginas ~16–230 KB por
título novo. Pendente: play no celular (áudio/resolução/cleartext
http) p/ rotular qualidade se provar.
