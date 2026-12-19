# Providers IP BR — v0.9.74 (2026-12-19, go Davi retestar+construir geo)

Base: `PROBE-GEO-VPS-2026-12-19.md` (probe geo na VPS EletricHost,
IP BR) + reteste dos desativados na mesma VPS em 2026-12-19
(cadeia completa sem conta, controles CdD TMDB 598, Breaking Bad
TMDB 1396 S1E1, Demon Slayer TMDB 85937 S1E1; mídia Range sem
Referer). Zero vídeo pelo proxy: a rota `/proxy` segue desmontada
(404) e legenda PT de master agora sai direta, não via proxy.

## Tabela — todos os nomeados

| Fonte | Veredito v0.9.74 | Evidência / motivo |
|---|---|---|
| **Pomfy** | **REATIVADO** (fresco, TTL 5 min) | CdD 1 stream 1080p Original e BB S1E1 1 stream 1080p dual na VPS (~3,5 s, PoW 12). Legenda PT do master anexada direta quando existe (controles sem legenda: áudio PT/dual). Qualidade agora só da maior variante do master, nunca do label. |
| **RedeCanaisBuilders** | **REATIVADO** | CdD 720p Original, DS S1E1 Dublado sem qualidade (SPS ilegível → `Auto` interno vira cartão sem rótulo, não mais "Auto"). MP4 R2 assinado 5 h, TTL 60 min. |
| **MegaFilmesHD50** | **REATIVADO** (BASE `megafilmeshd.city`) | `.center` virou 404 na busca; `.city` 200 com sessão IPS. CdD 1×1080p Original, BB S1E1 dub 1080p + leg 720p (qualidade do master; sem RESOLUTION = sem rótulo). Cadeia lenta (~9,5–12 s) → timeout do job 12 s, cache de
busca/playerData 6 h. Rajada pós-deploy disparou challenge
Cloudflare na homepage (403 `cf-mitigated`) — breaker 30 min
devolvendo [] sem furar challenge; volta sozinho quando o CF
soltar. |
| **Streamberry** | **CORRIGIDO + REATIVADO** | Qualidade só da altura/largura do master ladder (1280×536 = classe 720p), nunca do label (label 1080p medido em arquivo 1280×720 CdD e 1280×534 Duna 2). Player DIRECT/DIRETO (MP4 R2 público) aceito com probe SPS (`lib/mp4probe.js`), preferido por áudio; BYSE é fallback do mesmo áudio. CdD 720p Original, Ultimato dub+leg 1080p medido, Duna 2 720p. |
| **HypeFlixVIP** | **CORRIGIDO + REATIVADO** (filmes) | BASE `hypeflixtube.com`; cookie jar por host — `starstruck_*` do site nunca vai cross-domain p/ o vaiquecol, nem o do embed p/ o site. Teste VPS 3 controles passou: CdD, Tropa de Elite e Vingadores: Ultimato (mais Interestelar e Matrix) master 200, 480p, áudio `por` (Ultimato `eng`+`por` = dual). Título fora do canal vaiquecol ("Vídeo indisponível neste canal", ex. Duna 2/Barbie) devolve [] — cobertura parcial conhecida. |
| **SeeYou VOD** | **NOVO** (`providers/seeyou.js`) | Índice `catalogo.json` singleton TTL 12 h em streaming (44,8 MB cru/10,6 MB gzip, guarda só tmdb+tipo→id/categoria/has_dub/has_leg; 37.588 títulos úteis), stale em falha. Resolve `content-media` com Origin do site sem credencial, cache 45 min, episódios `/v2/data` cache 6 h, concorrência 3. Candidato validado Range 0-0, não-206 descartado (leg quebrado do DS S1E1 caiu; sobraram 2 dub). CdD 2×Original, BB S1E1 2 dub + 1 leg, DS S1E1 2 dub — sem qualidade (sem prova), áudio pelo servidor. Breaker region/locked/403 progressivo 30 min→2 h. Gates de categoria × idioma (anime ja, dorama ko/zh/ja/th, novela pt/es). |
| **Super Animes** | **NOVO** (`providers/superanimes.js`) | Índices dub+leg singleton TTL 12 h em streaming (8.603 títulos), casamento frase completa romaji+ano/marcador/arco, slug sem "(Dublado)", episódios cache 6 h, MP4 direto validado Range 206. DS S1E1 dub 720p + leg 1080p; Jujutsu S2E1 dub+leg 1080p; DS S4E1 (arco Hashira) dub+leg 1080p. Qualidade por token com amostragem extra (stsd, 13 eps/9 títulos): `fullhd`=1920×1080 em 7/7, `hd3`=altura 720 em 5/5, `hd2`=altura 720 em 3/3; outro token = sem rótulo. Gate japonês; 403 geo → cooldown 2 h. Entrada única de numeração absoluta (One Piece) só serve T1. |
| MovieBox | NÃO reativado | Referer + cross-IP 426; teste no celular decide. |
| CNVS | NÃO reativado | Env Firebase vazias no servidor (chave nunca embutida). |
| BRFlix | NÃO reativado | Fora nesta leva (decisão/probe 2026-12-19); código intacto. |
| Kairou | NÃO reativado | Fora nesta leva; código intacto. |
| FilmeFlix | NÃO reativado | Fora nesta leva; código intacto. |
| MegaEmbed | NÃO reativado | Fora nesta leva; código intacto. |
| RedeFlix | NÃO reativado | Fonte morta (histórico v0.9.18). |
| PobreFlixDirect | NÃO reativado | Era vídeo pelo proxy do addon — regra zero proxy desde a v0.9.20. |
| Cinegratis | NÃO reativado | Redundância família brstream + banda (v0.9.58); VisionCine/CineAgora cobrem. |
| AnimeFire | NÃO construído | Condicional: API/mídia 200 da VPS, mas cross-IP 403 — celular BR decide se é geo-CDN ou IP-bound. Desenho pronto no probe. |
| AniZone | NÃO construído | Sem áudio/legenda PT nos controles; PT-only barra (só exceção EN explícita). |
| Supercine.tv | NÃO construído | `POST /video-link` = 200 `null` em ~35 variantes mesmo no IP BR; sem resolver não há provider. SeeYou (mesmo dono) cobre. |
| SeeYou TV | NÃO construído | 523 canais `apps_only=true`, play 403 "só nos apps". |

## Registro no index.js

- `DISABLED_PROVIDERS`: saíram Pomfy, RedeCanaisBuilders,
  MegaFilmesHD50, Streamberry, HypeFlixVIP; ficam MovieBox,
  BRFlix, RedeFlix, PobreFlixDirect, FilmeFlix, Kairou,
  MegaEmbed, CNVS, Cinegratis.
- Jobs frescos novos SeeYou (sempre aplicável; gate de categoria
  interno) e SuperAnimes (série, japonês ou idioma desconhecido).
- TTL/SWR: SeeYou 60 min + graça 30; SuperAnimes 180 min (MP4
  estável); reativados mantêm TTLs anteriores (Pomfy 5,
  Builders 60, Mega/Streamberry 60, HypeFlix 30).
- Timeout de job 12 s p/ SeeYou/SuperAnimes (índice frio) e
  MegaFilmesHD50 (cadeia lenta medida).
- Versão 0.9.74 (manifest + package.json).

## Riscos / pendências de celular

- Play no celular pendente: SeeYou (play token sem extensão,
  sai com `#video.mp4`), SuperAnimes, Pomfy/Builders/Mega/
  Streamberry DIRECT/HypeFlix reativados.
- SeeYou: gate por reputação de IP pode fechar como na Render —
  breaker é parte do desenho; `rsvod` serve mídia pelo host da
  API deles (banda deles pode limitar).
- SuperAnimes temporada de arco: marcador "2: Yuukaku-hen" numera
  episódios do arco, não da temporada TMDB fundida (DS T2) —
  mesmo risco dos providers de anime atuais.
- HypeFlix: cobertura parcial do canal vaiquecol; 480p é o teto
  medido.
