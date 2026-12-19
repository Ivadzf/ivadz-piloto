# Reteste BRFlix/Kairou/FilmeFlix/MegaEmbed — IP BR VPS (2026-12-19)

Controles: Cidade de Deus (TMDB 598), Breaking Bad S1E1 (1396),
Demon Slayer S1E1 (85937), Duna: Parte Dois (693134) + extras.
Cadeia completa da VPS EletricHost (IP BR), mídia validada cross-IP
(de outro IP, Range, com e sem Referer). Não é o mesmo `null` do
Supercine — cada um tem motivo próprio.

| Provider | Veredito v0.9.75 | Motivo exato |
|---|---|---|
| **Kairou** | **REATIVADO corrigido** | Estava fora por 403, mas a causa mudou: sessão agora exige PoW (challenge SHA-256, 12 bits, igual ao frontend) e extract trocou `type=series`→`type=tv` (series = 400). Com isso extract 200 da VPS. Só entram fontes diretas (`needsProxy=false`, arara MP4 em filmes — CdD/Duna 2/Ultimato/Interestelar, cross-IP 206 sem Referer); séries só têm fonte via `/api/proxy` deles → []. Qualidade medida no moov: label 1080p do CdD/Duna 2 é 720p real, 4K é 2160p real. Timeout do job 12 s (extract 3–9 s). |
| BRFlix | segue fora | Resolver `brflix.lat/zeus-resolve` e a raiz devolvem **403 `{"ok":false,"error":"Acesso bloqueado."}` mesmo do IP BR** nos 4 controles — bloqueio de datacenter, não geo (app.js abre 200; site agora tem login/assinatura). Sem cadeia, sem mídia pra validar. |
| FilmeFlix | segue fora | Domínio trocou `.digital`→`.courses` e a cadeia vive da VPS (busca/página/ajax 200, CdD e Duna 2), mas as opções são VidMoly (master 403 conhecido) e **Abyss**: legacy MP4 dá 403 cross-IP e o `.fd` direto é cifrado (1º bloco não é ftyp) — só toca com decrypt/proxy no servidor do addon, regra zero-proxy desde a v0.9.20. |
| MegaEmbed | segue fora | Embed 200 da VPS, mas fonte **direta só em 1/8 filmes** (Duna 2; CdD/Ultimato/Matrix/Avatar 2 só têm o `hls.php` deles, Interestelar/Barbie/Tropa nem fonte). A direta exige Referer no master (404 sem, 200 com; segmento 206 cross-IP com Referer) e não prova áudio (sem tag de áudio no master). Cobertura ~zero + áudio sem prova não compensa reativar. |

RedeFlix (morta), PobreFlixDirect (proxy de vídeo) e Cinegratis
(redundância brstream) não foram retestados nesta rodada — motivos
já registrados em `PROVIDERS-IPBR-2026-12-19.md`.

Play no celular pendente: Kairou (arara MP4 direto).
