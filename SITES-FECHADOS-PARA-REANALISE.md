# Sites fechados p/ re-análise (outra IA) — King Cine

Data: 2026-12-09 · Fonte: `LISTA-PORTAR.md` §3 + §6 (TV) — vereditos NÃO PORTÁVEL.
Só sites VIVOS com um mecanismo de bloqueio (login, Cloudflare/Turnstile, gate de
IP, credencial, proxy/token opaco, ad-gate, pago, PoW). Domínios mortos/estacionados,
duplicatas e recusas por qualidade (Seekee, C7Filmes — decisão do Davi) ficaram fora.
**RedeToons já foi enviado** e avaliado (ver adendo em `REDEMOVIES-INVESTIGACAO.md`).

Contexto p/ quem vai re-analisar: King Cine é um addon Stremio/Nuvio (Node, no
BeamUp, `org.ivadz.kingcine`). Regras duras: sem credencial embutida no repo
público, sem furar captcha/Turnstile, sem headless/WebView no servidor, só PT-BR
(EN só como eventual substituta do MovieBox, única fonte de outros idiomas).

## Login obrigatório

- **RedeMovies** — playback exige login (401 "Faça login para assistir"); catálogo
  aberto, mas nenhuma URL de vídeo sem sessão. Site-irmão do RedeToons.

## Cloudflare / Turnstile / anti-bot

- **RedeFlix** (`redeflixapi.my`) — virou serviço pago por iframe com Turnstile no
  player (`playback_gate`); no navegador toca (passou no challenge e guarda
  clearance), mas fetch-only falha até do IP do celular. Host antigo `.store` morto.
- **freekz.to** (`1embed.lol`) — Turnstile + PoW + shield + POST assinado
  (`/api/sources/<id>` com `{p, ts, sig}`) antes de revelar qualquer URL de vídeo.
- **watched.cx** — Turnstile + fingerprint + confirmação humana cross-device
  (QR + código + outro Turnstile); servidores validados, mas atrás do clearance.
  EN (substituta do MovieBox).
- **SuperflixAPI** (`.one`/`.monster`/`.fun`/`.boats`) — só iframe, Turnstile por
  desenho, sem índice título→hash; `.boats` 403 seco.
- **TelaFlix / VidCell** (`vidcell.com`) — Turnstile humano (`POST /api/sessao` →
  `GET /api/fonte` com `X-Sessao`); sem sessão, 403 `origem_recusada`.
- **RedeCanais** (família `.in`/`.is`) — Cloudflare challenge; probe no BeamUp
  provou que o IP do servidor não passa (403/timeout).
- **FilmesRave / egecalu** — família `egecalu.online` (96,4% do catálogo
  Pobreflix): 403 Cloudflare até do celular do Davi (não é artefato de
  datacenter); o path tem formato de credencial Xtream.

## Gate de IP (só residencial/móvel)

- **Rivo** (`rivo.st`) — `/api/source` 403 nos 5 servidores do BeamUp; funciona
  no celular. EN (substituta do MovieBox).
- **Vizer** (`vizer.courses`) — homepage 403 challenge do BeamUp; cadeia provada
  no celular (R2 MP4 206, 1,05 GB).
- **Netcine** — player só serve vídeo p/ IP móvel/residencial; probe no BeamUp:
  200 com 0 bytes.
- **SeuSeriaDoTV** — único player é o myembed, com gate por IP (serve p/ IP
  móvel, página estacionada p/ datacenter).
- **Doramogo** (`doramogo.net`) — Cloudflare Bot Management serve segmentos
  decoy (`isDecoy: true`) até do BeamUp.

## Credencial embutida

- **BxStream** (`bxteam.cloud`) — agregador de 10 painéis Xtream/XUI.one de
  terceiros; cadeia provada até MP4 206, mas cada painel exige usuário/senha
  Xtream embutidos.
- **RedeCanais BR** (`redecanaisbr.com`) — player RedeMuvi white-label
  (credencial Xtream descriptografada no navegador), SuperflixAPI 403, myembed
  estacionado.
- **pobreflix.loan** — backend Xtream RedeMuvi (401 sem credencial), embed 403
  Cloudflare.
- **embed.bugoumods.com** — painel Xtream de revenda paga, credencial embutida
  na página pública do player.
- **BRFlix TV** (`brflix.online`) — cadeia direta provada, mas depende de
  credencial Xtream compartilhada de terceiro.
- **CineJoy** (`cinejoy.pk`) — token por usuário (FEM/Febbox) + fallback selado
  ECDH/AES-GCM; sem URL de vídeo alcançável pelo servidor. EN (substituta do
  MovieBox).

## Proxy / token opaco / anti-attack

- **FenixFlix** — addon vivo (streams 200), mas URLs são tokens opacos do proxy
  próprio do autor; token não resolve da VM (404 expirado; com UA+Referer →
  403 `SUSPENDED_ANTI_ATTACK`).
- **Rei dos Embeds** (TV, `v1.rdembed.online`) — cadeia resolve inteira do
  BeamUp (playlist 206), mas o 1º segmento dá 403 no host de mídia.

## Ad-gate humano

- **hypeflix.club** — ad-gate próprio (jornada humana de anúncios, cookie de
  uso único); sem o cookie, DooPlayer dá 403 `adgate_bloqueado`.

## Pago / comercial

- **BetterFlix** — única fonte VOD é o StreamBetter, serviço pago (Turnstile +
  trava de domínio + chave secreta paga + Xtream pago).
