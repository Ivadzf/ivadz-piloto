# O que dá para portar ao King Cine — e o que é preciso para portar

Data: 2026-12-06 · Síntese de todas as investigações em `~/workspace/nuvio-addon-pilot/`.
O King Cine hoje tem 15 providers (MovieBox, PrimeFlix, WatchPlay, BRFlix, Kairou,
CineAgora, EmbedMovies, RedeFlix, FSHD, FilmeFlix, Pomfy, TopFlix, TopFilmes, Seudorama,
DoramaOnline), v0.9.1 no ar. Regra do Davi: portar só poucos
providers bons, NÃO os 48 — portar só as fontes, não os addons.

## 1. Dá para portar (prova ponta a ponta, falta só o "vai" do Davi)

| Provider | O que traz de novo | Prova | O que falta para portar |
|---|---|---|
| **FSHD — séries e filmes** (via Vizer, `fshd.link`) | Séries 720p Dublado/Legendado + filmes via Abyss (MP4 720p), fonte nova | Séries: BB 1x1 provado (`master.txt` #EXTM3U 720p). Filmes: **probe no BeamUp 2026-12-06 20:27 UTC — 3 de 3 casos com 206 e MP4 válido** (A Odisseia rota direta, CdD via FilmeFlix legacy e `fristDatas`; decrypt AES-256-CTR confirmado no servidor) | **APROVADO pelo Davi 2026-12-06 — em implementação (v0.5.0)**. Séries pelo fluxo FSHD (fresco por request, fora do cache); filmes pelo decrypt Abyss nas rotas direta/`fristDatas` (a legacy também passou no BeamUp, mas a direta é a preferida). |
| **TopFlix** (`topflix.actor`, NÃO é o `topflix2.cyou` encerrado) | API JSON direta, CdD 720p, BB dublado 360p, DUB+LEG | CdD 720p provado (777 segmentos, filme completo); BB dub 360p provado | **PORTADO na v0.9.0** (2026-12-07): provider `providers/topflix.js` + `lib/h264.js` (qualidade lida do SPS do 1º segmento). Reversão do NÃO PODE aprovada pelo Davi 2026-12-07, SÓ para o `topflix.actor`. CdD = 1 stream Dublado 720p; BB 1x1 = Dublado 360p + Legendado 720p com legenda PT `.vtt`; BB 1x2 idem; fresco por request (segmentos assinados, ~3 h); retry nos 502. Qualidade varia por título/versão. Teste no celular pendente. |
| **TopFilmes** (`topfilmes.biz`, fork brunosoares9, 2026-12-08) | Filmes PT-BR Dublado + Legendado, MP4 direto 360/720, fonte nova (não é o `topflix2.cyou` encerrado) | Busca → `/assistir/cidade-de-deus` → `/player/?player=1` → `<source src>` MP4 direto → **HEAD Range 206 `video/mp4`** (CdD, VM 2026-12-08) | **PORTADO na v0.9.1** (2026-12-08): provider `providers/topfilmes.js`, fresco por request (URL direta tem `?expires=`). CdD = 1 stream Dublado 720p; o "MP4 direto" é um 302 p/ o MediaFire — o teste no celular decide se o player segue o 302. Ver `BRUNOSOARES-FORK-ANALISE.md` §1. |
| **SeuDorama** (API `serv01.meusdoramas.club`, fork brunosoares9, 2026-12-08) | Doramas (séries) legendados, MP4 progressivo do Google Video (itag 18=360p, 22=720p, 37=1080p), fonte nova | API pública sem chave → `video.g` do Blogger → `videoplayback` com itag: Pousando no Amor s1e1 e Round 6 s1e1 → **GET Range 206 `video/mp4`** (VM 2026-12-08) | **PORTADO na v0.9.1** (2026-12-08): provider `providers/seudorama.js` (desescape `\uXXXX`, `\/`, `&quot;`, `&amp;` inline), fresco por request (token assinado). Séries/doramas só. PLA s1e1 e R6 s1e1 = 2 streams cada (720p + 360p, Legendado). Sem legenda separada (o Blogger não publica `captionTracks`; a legenda é embutida — confirmar no celular). Ver `BRUNOSOARES-FORK-ANALISE.md` §2. |
| **DoramasOnline** (`doramasonline.net`, fork brunosoares9) | Doramas (séries) PT-BR dublado/legendado, HLS + legendas PT `.vtt`, fonte nova | **Bloqueador CAIU (re-verificação 2026-12-08):** episódios renderizam (16 links na ficha); ajax + booonceivu JSON 200 (3 mídias HLS + 15 legendas PT no LEG); master LEG 200 + segmento 0 **200, 744 KB `video/MP2T`** | **PORTADO na v0.9.1** (2026-12-08): provider `providers/doramasonline.js` (ajax → booonceivu JSON, corrigir `hhttps://`, HLS pelo proxy + `.vtt` direto, fresco por request). PLA s1e1 = 6 streams (DUB+LEG × 720p/540p/360p) + legenda PT; **o DUBLADO ENTROU** (master + segmento 0 200 nas 3 qualidades — o host rotacionou; o teste no celular/BeamUp continua sendo o decider: se der 403 lá, restringir a LEGENDADO). Host da mídia rotaciona a cada request — o proxy usa regex `/^[a-z0-9]+-limit(-[a-z0-9]+)?\.[a-z0-9-]+\.com$/`. Ver `VERIFICACAO-NAO-PORTAVEIS.md` §2. |

## 2. Depende de um teste antes de decidir

| Provider / frente | Estado | O que falta |
|---|---|---|
| **Abyss — filmes do FSHD** (e FilmeFlix/UltraCineTV) | ~~Cifra resolvida, fetch pendente~~ → **DESTRAVADO 2026-12-06**: probe no BeamUp, 3 de 3 casos com 206 e MP4 válido. Ver §1 (FSHD). | — (resolvido; rota `/_probe-abyss` removida, commit `d5dabfd`) |
| **FilmeFlix** (Abyss) | **PORTADO na v0.7.0** (2026-12-06): provider `providers/filmeflix.js` (filmes só; séries sem prova). CdD 720p Dublado provado (proxy mp4: HEAD 200, Range 0-99 com `ftyp` real; legacy 403 da VM -> fallback p/ `.fd` com decrypt). BB fora do catálogo. | — (portado; host `filmeflix.boats`, verificado ao vivo). Vale como redundância do FSHD e por títulos que o FSHD não tem. |
| **Pomfy** (`pomfy.my`, player Byse) | **PORTADO na v0.8.0** (2026-12-06): provider `providers/pomfy.js` + `lib/byse.js` (filmes + séries 1080p PT, áudio + legenda). CdD 1080p Original, BB 1x1/1x2 e Dexter T2E3 1080p Dublado provados; HLS pelo proxy do addon (`/proxy/pomfy/hls/*`); fresco por request (master com 15 min de vida). | — (portado; Davi liberou 2026-12-06 19:42, revertendo o "não porta agora"). Risco: se o PoW voltar a 16, estoura o timeout (18–87 s medidos). Playback no celular ainda por provar. |
| **Kairou** (já no addon, `providers/kairou.js`) | **FIX APLICADO na v0.9.1** (2026-12-08): POST `/api/playback/session` -> 204 + Set-Cookie, extract com cookie -> 200 com `sources[]`, `MAIN_URL` = www; provider movido do cache de 10 min p/ o `freshJobs` (mediaToken de vida curta no `/api/proxy`). Provado na VM: CdD 4 streams e BB 1x1 4 streams (solstice/jade/coruja/arara, 1080p/720p). | Deploy do fix (vai na v0.9.1) + teste no celular (a sessão passa do IP do BeamUp? o `/api/proxy` exige o cookie no playback?). |
| **GoFlix** (`goflix50.lol`, espelhos `goflixy.lol`/`goflix3.site`) | Site PT-BR real e ativo (MegaThread 🌟, 1080p/720p/FHD, Dublado + Legendado, vários servidores por título), mas **Cloudflare bloqueia 100% dos requests da VM** (403 duro, sem challenge; até o leitor r.jina.ai dá 403; Wayback 0 snapshots; `goflixy.lol` e `goflix.art` mortos). Cadeia não provada. | **Teste no celular do Davi** (abrir o site, buscar CdD/BB, anotar servidores do player) **e/ou probe no BeamUp** (só com aprovação dele): se o BeamUp passar, o port é desenhável; se der 403/0 bytes como o Netcine, fecha. Ver `GOFIX50-INVESTIGACAO.md`. |
| **CineVeo** (`cineveo.cfd`, fork brunosoares9, 2026-12-08) | API JSON direta (`/api?action=details&type=movie\|series&id=<tmdb>` → `servers.dub`/`leg`, mp4/hls), fonte nova | **Cloudflare 403 na raiz e na API da VM** (mesmo com `Referer` + `X-Requested-With`); fork verificou filme 5/5, tv 4/5 (2026-11-23) | **Probe no BeamUp ou teste no celular**: se passar, port limpo (`providers/cineveo.js`). Ver `BRUNOSOARES-FORK-ANALISE.md` §3. |
| **MegaEmbed** (`megaembed.com` / `mgeb.lat` / `mgeb.space`, fork brunosoares9, 2026-12-08) | `/embed/<tmdb>` → `var sources` (mp4/hls), filmes + séries, fonte nova | **Cloudflare "Just a moment..." 403 da VM** (curl); `mgeb.lat` nem conecta; fork verificou filme 3/5, tv 5/5 (2026-11-20) | **Probe no BeamUp ou teste no celular**. Ver `BRUNOSOARES-FORK-ANALISE.md` §4. |
| **VaqueiroFilmes** (`vaqueirofilmes.com`, fork brunosoares9, 2026-12-08) | Filmes PT-BR; WP search → ficha → `?video=0` → EmbedPlay → Byse (HLS), fonte nova | Busca e `?video=0` OK da VM (7 botões, EmbedPlay presente), mas **`embedplayapi.top` não conecta da VM** (HTTP 0); fork verificou filme 3/5 (2026-11-20) | **Probe no BeamUp ou teste no celular** para o hop EmbedPlay+Byse (reaproveitar `lib/byse.js`). Ver `BRUNOSOARES-FORK-ANALISE.md` §5. |
| **DooPlay** (meta, 5 sites DooPlay, fork brunosoares9, 2026-12-08) | Filmes + séries PT-BR via DooPlay (`doo_player_ajax` → `embed_url`) | Cadeia provada até o **plenoflu** (`pobreflix.fly` → opção "canal pobreflix" → `embed_url: plenoflu.com/movie/598`), mas o plenoflu **agora dá 403 "Acesso proibido." (16 B) da VM** (re-verificação 2026-12-08; na análise da fork era 200 sem URL extraível); `filmesamadoresgratis.com` não conecta; 3/5 fontes morrem no myembed (IP-gate) | **Probe no BeamUp ou teste no celular** para o último hop (plenoflu → vídeo). Ver `BRUNOSOARES-FORK-ANALISE.md` §6. |

## 3. Não portar (fechado, com o motivo)

| Site / provider | Motivo (uma linha) |
|---|---|
| **Seekee** (Cuevana/Onfilom) | **NÃO PORTAR — qualidade baixa (decisão do Davi, 2026-12-08).** A prova técnica existia (busca assinada reimplementada em Node, 200 `code=00000`; master SD CdD dublado 200 + segmento 0 200, 822 KB `video/MP2T`), mas o Davi decidiu não portar pela qualidade baixa da fonte. Ver `VERIFICACAO-NAO-PORTAVEIS.md` §2. |
| **UltraCineTV** (Abyss) | **MORTO (re-verificação 2026-12-08):** `ultracinetv.lat` e `painel-aso.sbs` sem registros A nem AAAA (DNS vazio); o Abyss já está portado via FSHD/FilmeFlix — nada de novo a portar. |
| **Rivo** (`rivo.st` / `f.rivo.st`) | **FECHADO pelo probe no BeamUp (2026-12-08):** `/api/source` 403 nos 5 servidores (Oracle, Phoenix, Kraken, Titan, Zenith) p/ CdD e BB 1x1, 0 sources — só IP residencial/móvel; MovieBox fica. Ver `RIVO-REVISAO.md`. Candidato ao **repo de plugins** (funciona no celular do Davi); p/ o addon continua fechado. |
| **Doramogo** (`doramogo.net`) | **FECHADO pelo probe no BeamUp (2026-12-08):** segmento `.ts` segue o decoy (`isDecoy: true`, md5 `e660ca41…`, 191.572 bytes) — Cloudflare Bot Management vale p/ o IP do BeamUp também. Ver `LEVA-5-SITES.md` §3. |
| **Mega Filmes HD** (`megafilmeshdonline.art`) | **FECHADO pelo probe no BeamUp (2026-12-08):** myembed.biz segue estacionado (`isParked: true`, 94.951 bytes) — gate de IP vale p/ o IP do BeamUp também. Ver `LEVA-5-SITES.md` §2. |
| **RedeCanais** (TV e VOD) | Espelhos com challenge do Cloudflare; **probe no BeamUp provou que o IP do servidor não passa** (403 challenge / timeout). As 2 rotas (DooPlayer e Vulgata/sessão) morrem no mesmo muro. |
| **Netcine** (`netcine.bid`, player `zorel`) | Player só serve vídeo para IP móvel/residencial; **probe no BeamUp: 200 com 0 bytes**. Gate de IP provado. Candidato ao **repo de plugins** (player carrega no celular; falta só confirmar a extração da URL — ver `VERIFICACAO-NAO-PORTAVEIS.md` §1). |
| **SeuSeriaDoTV** (`myembed.biz` / `embedmovies.org`) | Único player é o `myembed.biz`, com **gate por IP** (serve o player para IP móvel, página estacionada para datacenter). Não é duplicata do provider EmbedMovies (backends diferentes), mas inalcançável do servidor. |
| **RedeToons** | **Login obrigatório** para assistir (confirmado pelo Davi no celular, 2026-11-10) — criar conta = embutir credencial, barrado. |
| **RedeMovies** | Playback exige login (401 "Faça login para assistir") — mesmo bloqueio. |
| **HypeTV BR** | Cliente Xtream com **Turnstile obrigatório** + listas/credenciais escondidas no servidor. |
| **SuperflixAPI / TopFlix antigo / WarezCDN** | SuperflixAPI é só iframe (sem endpoint de vídeo); TopFlix antigo trava em 419; WarezCDN 403 WAF + HLS `IP_LOCKED` + sem índice título → ID. Encerrado. |
| **Superstream** | Morto — upstream único `auth.dnskode.com` sumiu do DNS. Só o autor ressuscita. |
| **embedplayer2.xyz** | Entrega o vídeo (720p), mas **não há índice público título → hash**; backends recusam. |
| **Streamverde** | Só lista os players que o repo já tem (nada de novo) e só abre disfarçado de robô do Google. |
| **Overflix** | Catálogo OK, mas Byse com PoW 16 (18–87 s, estoura os 30 s), MixDrop/DoodStream 403. |
| **NoveFlix** | Site mudou de tema, 0 episódios; só novelas. |
| **PobreFlixTV** | Plenoflu/VaiQueCol/SuperFlix/Warez todos 403; resto é WebView. |
| **BluDVPlay2** | Site 403 WAF, `mgeb.lat` morto, `embedplayapi.top` em challenge. |
| **ReiDosEmbeds** | JS ofuscado, só TV ao vivo. |
| **Vizer (plugin do GuiRepo)** | Usa `vizer.courses` (403 em tudo) — não é o `vizer.love`/FSHD investigado. |
| **ComandoPlay** | Funciona parcialmente (série 720p provada), mas é **duplicata** (BrStream = CineAgora, FirePlayer = EmbedMovies). |
| **BRFlix / CineAgora / Kairou (do GuiRepo)** | Duplicatas confirmadas do que o King Cine já tem. |
| **primeflix.lat** (leva Telegram Superflix) | Front Superflix (`__siteplay` → warezcdn.sbs + superflixapi.boats, frames 403 da VM). **Não é** o `primeflix.sh` do provider PrimeFlix (Playerjs + `/vvv`) — outro serviço, mesmo nome. |
| **boraflix.rest** (leva Telegram Superflix) | Byte-idêntico ao primeflix.lat; mesmos 2 backends (warezcdn + superflixapi), frames 403. |
| **overflixhd.sbs** (leva Telegram Superflix) | Mesmo kit Vizer; `start` 419 da VM; fontes inferidas iguais. **Não é** o `overflix.cafe` do GuiRepo (VideoBox/Byse PoW 16). |
| **pobreflixhd.sbs** (leva Telegram Superflix) | Idem overflixhd.sbs (`start` 419). **Não é** o PobreFlixTV (Plenoflu/VaiQueCol). |
| **vizer.makeup** (leva Telegram Superflix) | Front Vizer; fontes provadas = warezcdn + superflixapi (frames 403). **Não é** duplicata do FSHD (outro front, mesmos backends fechados) nem o `vizer.courses` do plugin. |
| **CineJoy** (`cinejoy.pk`, fonte em inglês — exceção aprovada pelo Davi) | **NÃO PORTÁVEL**: fonte primária FEM/Febbox (`feb2.wing.st/movie\|tv/...?ui={token}`) exige token por usuário (`cinejoy_fem_token`, da sessão da conta; root diz `{"status":"removed"}`, token inválido sofre tarpit); fallback Light/Nebula/Sirius/Polaris/Altair (`api2.wing.st/servers` é público, mas os streams passam pelo selo cripto "lumen-gate-v2" — ECDH + AES-GCM, `POST /g`; sem selo, tarpit/404). Sem URL de vídeo alcançável pelo servidor. **MovieBox FICA** (a remoção dependia do CineJoy ser portável). Ver `CINEJOY-INVESTIGACAO.md`. |
| **youcine.quest** (leva Telegram Superflix) | Mesmo kit Vizer; `start` 419; fontes inferidas iguais. Não é a versão web do app YouCine. |
| **ucinema.so** (leva 5 sites) | Os 2 embeds que funcionam (vidsrc.me e smashystream/AnyEmbed) exigem **Turnstile por desenho** (vidsrc: token só nasce após o solve; AnyEmbed: `turnstile_required`); e todas as fontes são agregadores em inglês, sem dublado (PT-only). App Next.js com links `/movie/<tmdb>` quebrados; app legado por slug funciona até o `/gStream`. |
| **encontrei.me** (leva 5 sites) | Não é streaming: fórum Invision Community ("ETV", pt-BR) fechado atrás de **login + hCaptcha**; zero conteúdo visível para visitante. |
| **watched.cx** (leva 5 sites, fonte em inglês — exceção aprovada pelo Davi) | **NÃO PORTÁVEL**: Turnstile + fingerprint de navegador + confirmação humana cross-device (QR + código + outro Turnstile) antes de qualquer stream; nenhuma URL de vídeo alcançável pelo servidor. Servidores prism/iris/margiela/vega/jycdn/tanuki/kitsune validados, mas atrás do clearance. **MovieBox FICA** (a remoção dependia do watched ser portável). Ver `LEVA-5-SITES.md` §5. |
| **freekz.to** (bCine, 2026-12-08) | **NÃO PORTÁVEL**: front TMDB que embute o `1embed.lol`; o embed exige **Turnstile + PoW + shield + POST assinado** (`/api/sources/<id>` com `{p, ts, sig}` + `x-zxc-guard`/`x-zxc-pow`) antes de revelar qualquer URL de vídeo — muro por desenho, não gate de IP. O provedor "beech"/BCINE (`scrennnifu.click`) não responde da VM e o player nem o usa. Ver `FREEKZ-INVESTIGACAO.md`. |
| **AmyFlix** (`amyflix.net`, fork brunosoares9, 2026-12-08) | Nicho GL (filmes sáficos); busca por CdD dá "Nenhum resultado" — não é fonte geral de filmes/séries (a cadeia DooPlay funciona no nicho dela: fork 5/5, 5/5, gl 10/10). |
| **FirePlayer** (meta: plenoflu + playerflix.ink + GStream, fork brunosoares9, 2026-12-08) | Playerflix é **duplicata exata** do EmbedMovies; GStream resolve até `embedplayer2.xyz/video/<hash>`, mas a página não entrega `file` nem `iframe` da VM; plenoflu sem URL extraível. Fork: filme 2/5, tv 3/5. |
| **TokyVideo** (`tokyvideo.com`, fork brunosoares9, 2026-12-08) | Portal de vídeos enviados por usuários, não catálogo de filmes/séries; fork 1/5, 1/5; não conecta da VM. |
| **Pobreflix-NixPlay** (fork brunosoares9, 2026-12-08) | **Morto**: `nixplay.lat` virou servidor Xtream (401 `Credenciais inválidas`); a própria fork registra 403 "Conta expirada" no player principal. |

## 4. Ordem sugerida (quando o Davi liberar)

1. **Probe do Abyss no BeamUp** — 1 deploy temporário, decide de uma vez os filmes
   do FSHD + FilmeFlix + UltraCineTV. (Feito 2026-12-06, destravado.)
2. **TopFlix** — se ele reverter o NÃO PODE (é outro site, mesmo nome).
   (Portado na v0.9.0.)
3. **Pomfy** — PORTADO na v0.8.0 (2026-12-06); **FSHD-séries** — no ar desde a v0.5.0.
4. **TopFilmes, Seudorama, DoramaOnline** — PORTADOS na v0.9.1 (2026-12-08).
   **Seekee — NÃO PORTAR** (qualidade baixa, decisão do Davi 2026-12-08).

## 5. Pendências do Davi (fora desta lista)

- Decidir o caminho do fix do AOTV (texto para a outra IA ou proxy no addon) —
  o player do AOTV ignora os `proxyHeaders` dos streams de addon.
- Teste do WatchPlay no celular.
- `git pull` + `git push beamup main` para a remoção da rota `/_probe-netcine`
  chegar no ar (commit `7ae661e`).
