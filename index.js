// King Cine — addon Stremio/Nuvio (filmes/séries + TV ao vivo).
//
// Manifest: resources stream/subtitles p/ movie/series (ids tt) e
// catalog/meta/stream p/ tv (ids kc-tv:, catálogo kingcine-tv).
// O Stremio/Nuvio pede /stream/<movie|series>/<tt-id>[:S:E].json
// e o addon resolve o título no Cinemeta (sem chave), roda os providers em
// paralelo e devolve as streams no formato do protocolo Stremio.
// TV ao vivo (v0.9.41): canais do ZappTV no catálogo kingcine-tv.
//
// Providers (ordem de prioridade na resposta): MovieBox, PrimeFlix, BRFlix,
// Kairou, CineAgora, EmbedMovies, RedeFlix, WatchPlay (por último, fallback),
// FSHD (séries + filmes, v0.5.0 — fresco, como o WatchPlay).
// v0.9.1: TopFilmes (filmes, MP4 direto via MediaFire), Seudorama
// (doramas, Google Video progressivo), DoramaOnline (doramas DUB+LEG,
// HLS pelo proxy) — os 3 frescos, como WatchPlay/FSHD/FilmeFlix/
// Pomfy/TopFlix; Kairou SAIU do cache de 10 min p/ o freshJobs (as
// URLs do /api/proxy têm mediaToken de vida curta) depois do fix da
// sessão de playback (POST /api/playback/session + sources[]).
// O addon passa a ter 15 providers. O Seekee ficou FORA (qualidade
// baixa, decisão do Davi em 2026-12-08).
// v0.9.0: TopFlix (topflix.actor — NÃO o topflix2.cyou encerrado —
// filmes + séries Dublado/Legendado via API JSON direta, fresco como o
// FSHD; reversão do NÃO PODE aprovada pelo Davi em 2026-12-07, só
// para o topflix.actor).
// v0.6.0: o FSHD passou a servir pelo proxy do addon (lib/proxy.js) —
// HLS (master/variante/segmentos) e MP4 (legacy passthrough ou direta com
// decrypt do 1º bloco) pelo BeamUp, com o Referer resolvido no servidor.
// O player do celular não manda Referer nos segmentos e não lê o ftyp
// cifrado; pelo proxy, os dois problemas somem (ver lib/proxy.js).
// v0.7.0: FilmeFlix (filmes via Abyss + proxy, como o FSHD-filmes —
// fresco, como o FSHD; filmes só, séries sem prova).
// v0.8.0: Pomfy (filmes + séries 1080p PT via Byse — challenge, attest
// ECDSA, captcha com PoW e playback AES-GCM em lib/byse.js — HLS pelo
// proxy do addon, como o FSHD-séries; fresco, como o FSHD).
// v0.8.1: as URLs do proxy ganharam extensão (.m3u8 no HLS, .mp4 no
// filme) — o player do AOTV decide o tipo do stream pela extensão da
// URL e, sem ela, tentava ler a playlist como arquivo progressivo
// (ERROR_CODE_PARSING_CONTAINER_UNSUPPORTED no Pomfy e no FSHD; no
// Nuvio tocava). Rotas antigas sem sufixo continuam valendo.
// O VenoPlay saiu na v0.3.0 (nunca devolveu nada do servidor — mgeb.lat
// inalcançável). O WatchPlay entrou na v0.4.0, aprovado pelo Davi: 1 stream
// 720p Dublado por título, do site público watchplay.shop. O FSHD entrou na
// v0.5.0, aprovado pelo Davi: séries 720p (HLS) + filmes via Abyss (MP4
// 720p, decrypt em lib/abyss.js).
// v0.9.4: HypeFlix VIP (filmes PT-BR via FirePlayer/vaiquecol —
// busca /?s= + iframe do título + getVideo -> master .m3u8 assinado,
// HLS pelo proxy; fresco, como os outros de URL assinada — ver
// providers/hypeflixvip.js). O addon passa a ter 16 providers. A
// probe do HypeFlix VIP SAIU (lib/probe.js apagado + mount removido,
// mesmo padrão das remoções Doramogo/Mega Filmes, Rivo, TopFilmes e
// RedeCanais): o veredito fechou na rodada 4 do BeamUp (cadeia
// completa em 1.482 ms).
// v0.9.7: rotação da assinatura do stremio-addons.net — o site
// rotacionou a assinatura e o Verify da v0.9.6 falhava mesmo com o
// campo presente no manifest (a assinatura antiga deixou de ser
// válida). A assinatura nova, emitida pelo site, substitui a antiga
// no MANIFEST.stremioAddonsConfig; a versão subiu p/ 0.9.7. Nada muda
// nos providers (17) nem nos streams.
// v0.9.8: PobreFlix Direct (filmes + séries PT-BR Dublado, MP4
// direto do índice GitHub — host http-only, por isso o MP4 passa
// pelo proxy do addon, rota /proxy/pobreflixdirect/mp4.mp4; URLs
// estáveis, então entra no cache de 10 min — ver
// providers/pobreflixdirect.js) e Streamberry (filmes + séries
// PT-BR DUB+LEG 1080p via API /api/v1 + Byse, HLS pelo proxy, rota
// /proxy/streamberry/hls/*; master assinado ~3 h, então fresco — ver
// providers/streamberry.js). Os 2 vieram da leva PopPlay (o PopPlay é
// cópia do repo do Davi; só as fontes foram portadas, não o addon).
// O addon passa a ter 19 providers.
// v0.9.9: Cinegratis (.co — DLE + watch.brstream.cc, HLS 720p via proxy,
// rota /proxy/cinegratis/hls/*; tokens de segmento por request, então
// fresco — ver providers/cinegratis.js) e MegaFilmesHD50 (IPS + videobox
// PT-BR via Byse, HLS pelo proxy, rota /proxy/megafilmeshd50/hls/*;
// master assinado ~3 h, então fresco — ver providers/megafilmeshd50.js).
// Os 2 vieram da leva lietbr (sites do Discord do lietbr, 2026-12-09).
// O addon passa a ter 21 providers. A v0.9.8 nunca foi deployada (no ar
// segue a v0.9.7), então a v0.9.9 sobe com os 4 providers novos de uma vez.
// v0.9.10: descrição nova do manifest (texto do Davi) — sem provider novo.
// v0.9.11: card do Discord no fim dos resultados (externalUrl p/ o
// convite do servidor do King Cine — ver defineStreamHandler).
// v0.9.68: cooldown progressivo anti-bot (go Davi 2026-12-15
// 22:33; bots ate 4 IPs, meta:429 ate 129/min) — reincidente
// 5 min -> 30 min -> 2 h (decai em 24 h; insistencia durante o
// bloqueio escala), vale p/ cooldown-ids, serie-sequencial e
// rajada de meta. Stream bloqueado retorna CARD explicativo
// (ideia Davi: motivo generico + tempo restante + Discord,
// cacheMaxAge 60) em vez de vazio.
// v0.9.67: protecao anti-bot em camadas (lib/antibot.js, pedido
// Davi 2026-12-15 noite; varredura indiana parou, ele vigia logs/
// checker). Token bucket por IP hasheado por rota (stream burst
// 30/refill 12-min; manifest/catalog 120/60; meta/subtitles/
// static 60/30), rajada de ids distintos (>30 ids + >35 pedidos
// de stream em 5 min -> cooldown 5 min), episodios sequenciais
// (>12 da mesma serie em 10 min -> so aquela serie bloqueada
// 10 min p/ o IP), UA vazio/script como sinal que aperta os
// limites pela metade (nunca bloqueio sozinho). Stream cortado
// devolve 200 vazio cacheado (sem erro/retry no player); resto
// 429 + Retry-After. Sem allowlist de IP: checker/Nuvio/Stremio/
// AOTV passam pelos mesmos limites generosos; maratona (proximo
// episodio a cada ~20-45 min) nao encosta nos tetos. Metricas
// agregadas [bot] 1x/min, sem IP.
// v0.9.66: protecao anti-enumeracao (logs Davi 2026-12-15
// 21:37: varredura sequencial de episodios de serie indiana
// E1->E306+ a cada ~8 s ocupando a fila, fila=48 s, espera de
// 50 s devolvendo vazio). Cache negativo por serie+idioma:
// 6 episodios distintos com zero total (>=80% dos providers
// aplicaveis provando vazio, resto erro) -> proximos episodios
// da serie respondem vazio cacheado por 30 min sem fila/rede;
// qualquer stream achada na serie desarma e impede o bloqueio
// (novela legitima com capitulos nao e punida). Fairness por
// IP (X-Forwarded-For da Render, hasheado, nunca logado) na
// fila: teto de itens enfileirados por IP e escalonamento que
// prefere quem tem menos listas rodando — 1 IP nao ocupa
// todas as vagas sob contencao (sem contencao, work-conserving).
// Meta inexistente vira 404 via noHandler do SDK, sem stack
// trace; logs repetitivos amostrados/agregados por minuto.
// v0.9.65: performance sob carga real (Davi 2026-12-15 19:02:
// checker stremio-addons 184,5 s sem streams, Nuvio 35-40 s,
// CdD 56,5 s). Stale-while-revalidate por provider: lista com
// cobertura suficiente vencida (dentro da graca por vida do
// token) serve na hora e 1 refresh por titulo roda em background
// atras dos pedidos de usuario; erro/vazio no refresh preserva
// a stream vencida ate o fim da graca. Cache fresco completo
// tambem nao espera vaga. Log separa espera de fila x execucao.
// Gates de categoria/idioma viram filtro de jobs (provider que
// sempre devolve [] p/ o tipo/idioma nem entra/cacheia). Meta
// vencida serve p/ montar a lista e refresca em background.
// cacheMaxAge dinamico: ate 480 s fresco, 60 s stale/parcial.
// Limite restante: titulo frio/obscuro continua pagando fila +
// ~17-24 providers na CPU 0.15 do free.
// v0.9.64: manifest lento (Davi 2026-12-15: stremio-addons
// 7 s cedo -> 53 s; medido ~2 s TTFB repetido). Causa: nao e a
// rota (local idle 1-2 ms; handler era stringify de objeto
// pequeno) — 53 s = cold start da instancia free dormindo
// (banner Render: 50 s+), ~2 s = CPU 0.15 saturada sob carga
// (listas processando respostas + parse/build dos indices
// LikePlay 5,61 MB/Homura bloqueando o event loop). Correcoes:
// manifest/landing buffer estatico pre-serializado por host +
// ETag forte/304 manual (zero trabalho por request), build dos
// indices LikePlay/Homura em chunks com yield (setImmediate),
// monitor de lag do event loop no log ([lag] > 750 ms, teto
// 1/min) p/ evidenciar pico futuro.
// v0.9.63: incidente fila cheia (2026-12-15 18:34, Davi sem
// streams; checker + usuarios estouraram semaforo 3/fila 12 e a
// fila devolvia vazio imediato). Correcoes: semaforo 3->4 (fetchguard
// + heap cap ja limitam memoria; lista e IO-bound), fila 12->48 com
// espera 25->50 s (item na fila e so uma Promise, memoria ~zero),
// timeout por provider (PrimeFlix 6,5 s — segurava a vaga ate os
// 12 s devolvendo 0 nos logs; padrao 12->10 s), fast-path de cache
// sob carga (titulo com cache fresco parcial responde sem vaga) e
// legendas como baixa prioridade na fila. Dedupe por id ja existia
// desde v0.9.23 e continua antes da fila.
// v0.9.62: qualidade sem prova = sem rotulo (go Davi 2026-12-15).
// Fallbacks chutados removidos: PrimeFlix/FSHD/VisionCine/Animy
// (720p), NovelasFlix (480p), ZAYRO (filme 1080p/serie 720p).
// Fixos medidos ficam (WatchPlay/PtFilmes/LikePlay/Homura probe/
// BetterAnime/DoramaOnline rotulo CDN provado).
// v0.9.61: qualidade Homura medida por episodio (Davi celular
// 2026-12-15: tudo marcava 720p, maioria recente e 1080p, ex.
// Gachiakuta E1 dublado). API nao declara qualidade; rotulo
// fixo 720p da v0.9.60 saiu. Probe MP4 barato (boxes moov/trak/
// stsd via Range, 6-8 KB/episodio, cache probecache 24h por
// episodeId); falha = cartao sem qualidade.
// v0.9.60: Homura + BetterAnime portados (go Davi 2026-12-15,
// excecao Bearer Homura aprovada; probes Render passaram,
// cross-IP ok — APPS-ANIME-2026-12-15-ANALISE.md). Homura:
// indice 8.528 anime/dorama singleton ETag, MP4 720p dub+leg
// assinado ~3h. BetterAnime: Player2 Blogspot->googlevideo
// itag22 720p, URL presa ao UA (headers proprios), breaker 429.
// v0.9.59: AnimeZeY rate limit 1027 confirmado (Davi, 2026-12-15;
// dono estourou quota Workers): pares animezeydl/23112022 em
// 429/1027, host animezey16082023 vivo (busca+download mesmo
// host, Range 206) vira par principal; busca em etapas (1
// principal, fallback so se vazio — antes 2-3 paralelas), cooldown
// 60 min por par 429, breaker 10->60 min, dedupe simultaneo por
// titulo, cache resultado 30->60 min (120 sem medir expiry do link
// arrisca cartao morto; reuso provado so em minutos).
// v0.9.58: cortes de banda aprovados pelo Davi (2026-12-15,
// "tudo, inclusive brstream"): Cinegratis DESATIVADO (familia
// brstream duplicada — fica VisionCine, casamento por IMDb e
// forte em serie/anime, + CineAgora, mais barato e com variantes
// de qualidade/Dual; Cinegratis era o mais caro do trio,
// ~148 KB/titulo, busca por titulo e so duplicava nos controles);
// probe de segmento TopFlix/DoramaOnline 64->16 KB; breaker de
// 429 no AnimeZeY estilo FSHD (pausa 10 min, 1 prova).
// v0.9.57: pacote de banda 2 (Render 2,75 GB/5 em 2026-12-15,
// +450 MB em ~13 h; Service-Initiated e o vilao: ~0,6-1 MB fio
// por titulo novo). TTL 60->180 min nos estaveis, PrimeFlix 6 h
// (URL /vvv sempre fresca), brstream 5->15, vazio 5->15, erro
// cacheia 2 min (fonte quebrada nao repete a cada lista),
// cacheMaxAge lista 120->240 s, TV meta 300->900/EPG 60 min,
// probes de playlist com Range (frameXTV/Cinegratis/TopFlix/
// VisionCine liam a lista de segmentos inteira). Ver
// BANDA-AUDITORIA-2026-12-15.md.
// v0.9.56: casamento AnimeZeY por frase completa (bug Dexter,
// teste do Davi 2026-12-14: T1E1 trouxe O Laboratório de Dexter
// e Dexter: New Blood) — palavra de título extra antes/depois
// da frase rejeita; derivado não casa por prefixo.
// v0.9.55: ajustes AnimeZeY (Davi, 2026-12-14): sem marca de
// áudio = Dual Áudio (inferência do acervo — dual é o padrão lá;
// NACIONAL/DUBLADO explícito continua Dublado, LEG Legendado,
// conteúdo PT Original) e tamanho fora da linha de metadados.
// v0.9.54: categoria Dual Áudio (decisão do Davi, modelo
// FenixFlix): cartão "🇧🇷🇺🇸 Dual Áudio" (bandeira PT + bandeira
// do idioma original) ordenando JUNTO dos dublados, qualidade
// dentro do grupo. Tipo canônico 'dual' no formatter
// (lib/streams.js); AnimeZeY (DUAL no nome) e PrimeFlix (dual no
// .m3u8) emitem, CineAgora já rotulava "Dual Áudio" e normaliza.
// Sem marca no AnimeZeY continua Dublado (v0.9.53).
// v0.9.53: correções AnimeZeY do teste no celular do Davi
// (2026-12-14): sem marca de áudio = Dublado (BB 1080p é dual
// EN+PT; presunção Legendado estava errada), 2160p HEVC rebaixado
// também na ordenação global (sortQuality) e linha de metadados
// no cartão p/ o "Best match" do Nuvio ranquear como Dublado.
// v0.9.52: AnimeZeY (índice Drive via Workers — MKV direto até
// 2160p HEVC dual, filme/série/anime/dorama/novela PT; análise +
// probe Render aprovados e go do Davi em 2026-12-14 — ver
// providers/animezey.js). Cache 15 min (TTL do expiry desconhecido).
// v0.9.51: LikePlay rotulado 720p — qualidade confirmada pelo
// Davi no celular nos dois testes (2026-12-14); era quality vazio
// (a fonte não declara resolução). Só o cartão muda.
// v0.9.50: LikePlay (catálogo "Outros" do app — índice público
// 30.676 títulos dub+leg, MP4 direto; probe Render aprovado e go
// do Davi em 2026-12-14 — ver providers/likeplay.js). Índice
// singleton lazy TTL 6 h/ETag (1,58 MB por acordada com uso VOD).
// v0.9.48: pacote de banda (Render 2,3 GB/5 no mes, HTTP
// Responses 969 MB): logo 142 KB -> JPEG 256px ~7 KB (lib/logo.js),
// Cache-Control/ETag em manifest/logo/landing, cacheMaxAge 120 s
// nas listas, TTL 60 min nos providers de URL estavel, vazio
// 2 -> 5 min e gates por idioma (NovelasFlix so pt/es, dorama so
// ko/zh/ja/th; idioma desconhecido roda, p/ nao perder titulo).
// Gzip ja vinha da borda da Render (medido: catalogo 22 KB ->
// 3,1 KB, lista 15,7 KB -> 3,0 KB); o desperdicio era o logo.
// v0.9.47: ZAYRO (zayro.zayroapp.site — filmes 1080p dub,
// séries/anime/dorama 720p, MP4 Wasabi; cobertura 18/23 + probe
// Render sem Turnstile em 2026-12-14, go do Davi — ver
// providers/zayro.js).
// v0.9.46: NovelasFlix (novelascdn.link — novelas BR/mexicanas,
// white-label FSHD, TMDB direto; cobertura 11/11 + probe Render
// em 2026-12-14, go do Davi — ver providers/novelasflix.js).
// v0.9.41: TV AO VIVO — todos os canais do ZappTV (go do Davi em
// 2026-12-14: bouquet completo, não só abertos/FAST). Mesma sessão
// guest do provider VOD; catálogo kingcine-tv (type tv, ids
// kc-tv:<n>, busca + gênero = categorias do ZappTV), meta com
// agora/a seguir do EPG do próprio ZappTV (cache por canal) e
// stream resolvido fresco por play (1–2 linhas HLS diretas,
// https preferido, zero vídeo pelo servidor). Probe na Render
// aprovada antes do porte (Globo/Premiere 1/ESPN 1/SBT: playlist
// + segmento 200/206 do IP da Render; rota de probe removida
// neste commit). Análise: ZAPPTV-CANAIS-ANALISE.md.
// v0.9.35: RedeCanaisBuilders DESATIVADO (decisão do Davi em
// 2026-12-14): trocou de domínio p/ redecanaisby.cfd e o novo
// devolve 403 p/ IP datacenter (VM e Render) — código intacto c/
// domínio novo, reativa tirando do DISABLED_PROVIDERS num host que
// passe. Ativos na Render: 18.
// v0.9.33: ZappTV (sessão guest do app -> HLS direto até 1080p/4K
// Dublado + Legendado c/ legenda PT .vtt externa; cobertura 18/20
// e probe na Render aprovados em 2026-12-14, reversão do vtinv e
// exceção de chave embutida aprovadas pelo Davi — ver
// providers/zapptv.js). O addon passa a ter 31 providers
// (19 ativos na Render).
// v0.9.32: GoodVideos (GIFaço — API assinada/cifrada do app ->
// HLS direto 720p Dublado + Legendado/áudio original; catálogo
// grande PT+EN, cobertura 19/20 e probe na Render aprovados em
// 2026-12-13, exceção de chave embutida aprovada pelo Davi — ver
// providers/goodvideos.js). O addon passa a ter 30 providers
// (18 ativos na Render).
// v0.9.30: PtFilmes (ptfilmes.site — DLE busca por título -> /json
// HLS direto Dublado/Leg, playlist validada; 720p real (bitrate baixo),
// cobertura 15/20 e probe na Render aprovados em 2026-12-13, go do
// Davi — ver providers/ptfilmes.js). O addon passa a ter 29
// providers (17 ativos na Render).
// v0.9.29: OOM continua na Render (instância morta 22:16, 00:22,
// 00:23 e 00:48 de 2026-12-12/13, mesmo com tetos+semáforo da
// v0.9.27). Causa: o timeout do job era só Promise.race — provider
// que estourava os 12 s seguia vivo como zumbi (fetch/corpo/DOM na
// mão) e o semáforo liberava a vaga p/ a próxima lista; zumbi não
// tinha teto nenhum. Correção: deadline REAL por job via
// lib/fetchguard.js (AbortSignal do job combinado ao de cada fetch,
// teto de corpo lido de 4 MB — ou o fim do Range pedido — p/ probe
// que recebe o arquivo inteiro quando o servidor ignora o Range),
// semáforo 4 -> 3 listas, fila 24 -> 12, tetos de cache menores e
// log de memória na varredura. Heap: --max-old-space-size=384 no
// start (package.json; na Render vale o comando de start/NODE_OPTIONS
// do serviço — sem teto o V8 enxerga GBs e o GC não corre antes do
// RSS estourar os 512 MB).
// v0.9.28: FSHD tocando só ~10 s no Nuvio (print do Davi 2026-12-12):
// a playlist está completa, mas os segmentos exigem o Referer do
// player — e nenhum outro provider ativo tem segmento barrado sem
// Referer (medido), então a propagação do proxyHeaders até o
// segmento nunca tinha sido provada no caminho addon. Correção
// barata: espelhar headers no campo `headers` estilo plugin
// (lib/streams.js) + sufixo #video.m3u8 no master .txt do FSHD.
// v0.9.27: OOM na Render (instância morta 3x em 2026-12-12, teto
// 512 MB) + FSHD tomando 429 em toda chamada. Correções: (1) circuit
// breaker no FSHD (ver providers/fshd.js); (2) tetos de entradas nos
// caches em memória — antes providerCache/metaCache cresciam sem
// limite e entrada vencida nunca era apagada (só ignorada na
// leitura), ou seja, vazamento lento garantido sob uso real;
// (3) semáforo global de listas simultâneas — cada lista dispara 16
// providers em paralelo e, na CPU 0.15 da Render, listas empilham
// segurando HTMLs/DOMs/buffers até estourar a memória.
// v0.9.26: VisionCine (visioncine.lol -> watch.brstream.cc, filmes
// + séries 720p Dublado, casamento por IMDb ID — ver
// providers/visioncine.js) e frameXTV (API por TMDB id, filmes +
// séries HLS até 1080p, áudio Original EN — exceção histórica do
// Davi — com legenda PT anexada quando a API traz; ver
// providers/framextv.js). Os 2 vieram do repo de plugins (teste de
// cobertura + probe na Render em 2026-12-12, go do Davi). O addon
// passa a ter 28 providers (16 ativos na Render).
// v0.9.23: pacote de economia de banda (go do Davi em 2026-12-12 —
// teto grátis da Render 5 GB/mês, Service-Initiated crescendo
// ~130 MB/dia): (1) cache curto POR PROVIDER p/ os "frescos", com TTL
// conservador frente à vida do token de cada um (ver PROVIDER_TTL_MS)
// — antes eles rodavam em TODA lista, mesmo com a base em cache;
// (2) cache de qualidade dos probes de 64 KB (lib/probecache.js —
// TopFlix/DoramaOnline/RedeCanaisBuilders não baixam 64 KB de vídeo
// por lista p/ ler o SPS); (3) dedupe de requisições simultâneas do
// mesmo título. Resultado vazio cacheia só 2 min; erro/timeout não
// cacheia. Fluxo TMDB e formatador intactos.
// v0.9.20: rota do proxy DESMONTADA (2026-12-11): mesmo com os
// providers de proxy desativados, URLs antigas do PobreFlix (listas
// de antes da v0.9.19) continuavam tocando pelo /proxy e gastando
// egress na Render (~600 MB em poucas horas). Nenhum provider ativo
// usa proxy; lib/proxy.js fica intacto p/ remontar se voltar p/ um
// host sem teto de banda.
// v0.9.19: PobreFlixDirect desativado (decisão do Davi em
// 2026-12-11): era o último provider ativo passando vídeo pelo
// proxy — 1 min de reprodução gastou ~84 MB de egress na Render
// (teto grátis 5 GB/mês ≈ 60 min). Nenhum provider ativo usa proxy
// de vídeo agora; FSHD fica (séries diretas; filmes Abyss tomam
// 403 na busca, egress zero na prática).
// v0.9.18: timeout de volta p/ 12 s (20 s não resgatou ninguém nos
// testes e a lista levava ~21 s; cache de 30 min fica) e providers
// que não funcionam na Render DESATIVADOS (decisão do Davi em
// 2026-12-11 — retirar, não apagar: código intacto, reativa tirando
// do DISABLED_PROVIDERS): 403 de IP (CNVS, FilmeFlix, BRFlix,
// Kairou), timeout (MovieBox, Pomfy), 404/zero (MegaFilmesHD50,
// HypeFlixVIP, Streamberry, MegaEmbed) e RedeFlix (morto). FSHD
// fica (séries tocam; filmes tomam 403 na busca), Seudorama e
// DoramaOnline ficam (nicho dorama, zero rápido fora dele).
// v0.9.17: otimização p/ a Render (decisão do Davi em 2026-12-11):
// timeout por provider 12 s -> 20 s (na Render não há o corte de
// ~13,5 s da BeamUp; CPU 0.15 deixava Pomfy/MovieBox estourarem) e
// cache de streams 10 -> 30 min (só providers de URL estável; os
// frescos continuam fora). Pomfy: fetch timeout 10 s -> 16 s. CNVS:
// logs de diagnóstico nas falhas antes silenciosas (sem valores).
// v0.9.16: as URLs do proxy derivam a base do host da requisição
// (lib/proxy.js) — na Render apontavam p/ a BeamUp morta e o Abyss
// (FSHD-filmes/FilmeFlix), o PobreFlixDirect e as legendas quebravam.
// v0.9.15: a landing deriva a URL do manifest do host da requisição
// (antes era fixa na BeamUp — na Render mostrava o link errado).
// v0.9.14: corte do proxy HLS p/ o teste na Render (decisão do Davi
// em 2026-12-11 — o egress do proxy derrubou o BeamUp e não cabe em
// host medido): FSHD-séries, Pomfy, DoramaOnline, HypeFlixVIP,
// Streamberry, Cinegratis, MegaFilmesHD50 e MegaEmbed devolvem o
// master DIRETO; Referer/UA vão em behaviorHints.proxyHeaders
// (lib/streams.js) e o player (Stremio/Nuvio) os envia. O proxy
// continua p/ o Abyss (FSHD-filmes + FilmeFlix — decrypt no
// servidor), o PobreFlixDirect (host http) e as legendas. Ressalva:
// o AOTV ignora proxyHeaders — os 8 param lá até o fix no app.
// Sem provider novo: 23 providers.
// v0.9.13: CNVS (FlixBrasil/MediaFlix — ver providers/cnvs.js):
// filmes só, MP4 direto do server-1.cnvods.com via proxy cifrado
// (AES-256-GCM; a chave vem do Firebase Remote Config em runtime,
// das env vars FLIXBRASIL_FIREBASE_API_KEY e
// FLIXBRASIL_FIREBASE_APP_ID — nunca embutida); a URL tem token por
// request, então fresco — ver providers/cnvs.js. Séries fora: o proxy
// devolve 1 vídeo por série, sem como endereçar episódio. Áudio e
// qualidade desconhecidos (sem rótulo, como o MegaEmbed quando não
// sabe); legenda PT (.srt) vai em `subtitles`. O addon passa a ter
// 23 providers.
// v0.9.12: MegaEmbed (fonte direta do mgeb.lat, filmes só, HLS pelo
// proxy, rota /proxy/megaembed/hls/*; URLs diretas com ?t=&s=&e=14400,
// então fresco — ver providers/megaembed.js). O proxy hls.php ficou de
// fora: a probe no BeamUp (lida no vivo 2026-12-09) deu proxy-blocked
// (playlist 404) — ver MEGAEMBED-ANALISE.md. O card do Discord sobe p/
// o TOPO dos resultados (decisão do Davi). A probe temporária
// /_probe-megaembed SAI (lib/probe.js apagado + mount removido, mesmo
// padrão das remoções anteriores). O addon passa a ter 22 providers.
// v0.9.6: registro no stremio-addons.net — o campo `stremioAddonsConfig`
// (issuer + assinatura JWE do site) entrou no MANIFEST; a versão subiu
// p/ 0.9.6. Nada muda nos providers (17) nem nos streams.
// v0.9.5: RedeCanais Builders (filmes + séries PT-BR via player3/resolve —
// vid construtível pelo TMDB id, MP4 direto do R2 assinado, fresco como os
// outros de URL assinada — ver providers/redecanaisbuilders.js). O addon
// passa a ter 17 providers. Escopo VOD SÓ, por decisão do Davi em
// 2026-12-08: a TV ao vivo (127 canais via RedeFlix pago/Turnstile) fica
// p/ atualização futura — nem rota, nem provider de canais neste commit.
// v0.9.3: os 15 providers rodam numa ÚNICA leva em paralelo no caminho
// frio (antes: 6 de cache, depois 9 frescos — as fases se somavam e o
// frio estourava o corte de ~13,5 s do front-proxy do BeamUp com 504).
// Cada um roda com timeout de 12s; quem falha ou estoura o tempo devolve
// [] e não derruba os outros. Cache em memória de 10 minutos por id —
// EXCETO WatchPlay, FSHD, FilmeFlix, Pomfy, TopFlix, TopFilmes, Seudorama,
// DoramaOnline e Kairou: as URLs deles são tokens de vida curta, então
// são re-resolvidos frescos a cada request, fora do cache compartilhado
// (ver defineStreamHandler). 12s (era 30s): 30s cortava o VenoPlay
// (~11s só p/ falhar) e o MovieBox (60-86s na VM); com a leva única, o
// pior caso frio vira resolveInfo + max(um provider), então 12s é a rede
// de segurança para nenhum provider sozinho estourar o corte de ~13,5s.
// É também o motivo de o deploy ser BeamUp e não Vercel Hobby (~10s).
//
// Sem nenhuma chave embutida: TMDB_API_KEY só é lida de variável de ambiente
// (ver lib/meta.js) e, se existir, é repassada a globalThis.TMDB_API_KEY para
// o caminho original dos providers — nunca há chave no código.
//
// O id do manifest MUDOU na v0.2.0 ('org.ivadz.nuvio-pilot' ->
// 'org.ivadz.kingcine'), a pedido do Davi em 2026-12-06 — o protótipo
// nunca foi publicado e só ele tinha instalado, então não há quem
// quebrar. Quem instalou o piloto precisa REINSTALAR o addon no
// Nuvio/Stremio pela URL do manifest. Nome, descrição e logo mudam
// junto; o resto (providers, timeout, cache) continua igual.
//
// Uso:  node index.js   (ou: PORT=7000 node index.js)
//       curl http://localhost:7000/manifest.json

const express = require('express');
const crypto = require('node:crypto');
const { addonBuilder, getRouter } = require('stremio-addon-sdk');
const { resolveInfo } = require('./lib/meta');
const { toStremioStream, sortStreamsByAudio, BROWSER_UA, displayName } = require('./lib/streams');
const moviebox = require('./providers/moviebox');
const primeflix = require('./providers/primeflix');
const brflix = require('./providers/brflix');
const kairou = require('./providers/kairou');
const cineagora = require('./providers/cineagora');
const embedmovies = require('./providers/embedmovies');
const redeflix = require('./providers/redeflix');
const watchplay = require('./providers/watchplay');
const fshd = require('./providers/fshd');
const filmeflix = require('./providers/filmeflix');
const pomfy = require('./providers/pomfy');
const topflix = require('./providers/topflix');
const topfilmes = require('./providers/topfilmes');
const seudorama = require('./providers/seudorama');
const doramasonline = require('./providers/doramasonline');
const hypeflixvip = require('./providers/hypeflixvip');
const redecanaisbuilders = require('./providers/redecanaisbuilders');
const pobreflixdirect = require('./providers/pobreflixdirect');
const streamberry = require('./providers/streamberry');
const cinegratis = require('./providers/cinegratis');
const megafilmeshd50 = require('./providers/megafilmeshd50');
const megaembed = require('./providers/megaembed');
const cnvs = require('./providers/cnvs');
const oneplayer = require('./providers/oneplayer');
const seekee = require('./providers/seekee');
const carnaval = require('./providers/carnaval');
const visioncine = require('./providers/visioncine');
const framextv = require('./providers/framextv');
const ptfilmes = require('./providers/ptfilmes');
const goodvideos = require('./providers/goodvideos');
const zapptv = require('./providers/zapptv');
const animesonline = require('./providers/animesonline');
const otakulogia = require('./providers/otakulogia');
const animy = require('./providers/animy');
const novelasflix = require('./providers/novelasflix');
const zayro = require('./providers/zayro');
const likeplay = require('./providers/likeplay');
const animezey = require('./providers/animezey');
const homura = require('./providers/homura');
const betteranime = require('./providers/betteranime');
const animesfhd = require('./providers/animesfhd');
const multicanais = require('./providers/multicanais');
const seeyou = require('./providers/seeyou');
const superanimes = require('./providers/superanimes');
const anibunker = require('./providers/anibunker');
const vizer = require('./providers/vizer');
const overflix = require('./providers/overflix');
const lemovie = require('./providers/lemovie');
const vidrift = require('./providers/vidrift');
const powersinema = require('./providers/powersinema');
const anikoto = require('./providers/anikoto');
const punkflix = require('./providers/punkflix');
const vidbolt = require('./providers/vidbolt');
const netcine = require('./providers/netcine');
const animefire = require('./providers/animefire');
const animesdigital = require('./providers/animesdigital');
const { proxyRouter, setPublicBaseUrl } = require('./lib/proxy');
const { installFetchGuard, runWithSignal } = require('./lib/fetchguard');
const { createAntiBot } = require('./lib/antibot');
const usuarios = require('./lib/usuarios');
const kcConfig = require('./lib/config');
const { configureHTML, landingHTML, protectedHTML } = require('./lib/configure');
const { goRedirect } = require('./lib/goredirect');

// v0.9.29: deadline real + teto de corpo nos fetches dos providers
// (ver lib/fetchguard.js). Fora do contexto de job o fetch é o original.
installFetchGuard();

// Caminho original dos providers (TMDB via globalThis) continua valendo
// quando a chave vem de variável de ambiente — nunca embutida no código.
if (process.env.TMDB_API_KEY) globalThis.TMDB_API_KEY = process.env.TMDB_API_KEY;


// Proxima versao (2026-12-20, go Davi): MovieBox REATIVADO sem
// gate de idioma (todas as dublagens/legendas, cartao honesto
// Dublado/Legendado/<Idioma> Dub, qualidade medida MP4/DASH,
// espera todos os subjects — o fechamento antecipado dropava o
// ptbr dub). Resolver rapido na VPS (2-6 s, 4 titulos); midia
// MP4 exige Referer e DASH headers completos (proxyHeaders);
// cross-IP da VM = 426 (sign amarrado ao IP do resolver, XFF nao
// honrado) — play no celular decide. Codinome Safira (v0.9.83).
// v0.9.79: Lemovie e VidRift excecao de idioma tipo frameXTV
// (decisao Davi 2026-12-19) — gate PT-only removido dos dois,
// servem tambem sem PT; cartao honesto via lib/hlsmaster
// audioLabel (Dublado/Dual so com faixa PT provada, Legendado so
// com legenda PT provada, sem PT = Original).
// v0.9.78: Overflix com semaforo de 3 resolucoes + dedupe de
// busca (origem degrada sob concorrencia, busca 3->13 s) e
// teto de job 14 s.
// v0.9.77: ajustes da estreia da v0.9.76 sob carga real —
// Overflix busca unica sem ano (ajax ~3 s repetida estourava o
// teto), Lemovie breaker por source (502 frio nao derruba o
// provider), VidRift valida legendas PT em paralelo.
// v0.9.76: 4 providers provados 2026-12-19 (go Davi portar
// limpos — GUIREPO-REANALISE-2026-12-19.md +
// RETESTE-DATACENTER-IPBR-2026-12-19.md). Vizer (TMDB direto,
// dub 720p cross-IP, leg so com legenda PT provada), Overflix
// (busca videobox + ficha confere TMDB id, so Byse via lib/byse,
// dub 1080p variante), Lemovie s2+s3 e VidRift (EN com PT
// parcial: so servem com audio PT ou legenda PT provados na
// playlist — sem excecao EN nova; qualidade variante, breaker/
// timeout, VidRift nao rotula dublado sem faixa PT). Sem proxy/
// decrypt novo/credencial; cartao honesto sem prova sem qualidade.
// v0.9.75: reteste BRFlix/Kairou/FilmeFlix/MegaEmbed no IP BR
// (2026-12-19 — RETESTE-4-PROVIDERS-2026-12-19.md). Kairou
// REATIVADO corrigido (PoW de sessao, type=tv, so fonte direta
// arara MP4 c/ qualidade medida no moov; series so via proxy
// deles = []). BRFlix segue fora (403 Acesso bloqueado no
// resolver mesmo IP BR — datacenter, nao geo), FilmeFlix fora
// (dominio .courses vivo mas so Abyss: legacy 403 cross-IP e
// .fd cifrado exige decrypt/proxy do addon) e MegaEmbed fora
// (fonte direta 1/8 filmes, resto so hls.php deles; audio sem
// prova na direta).
// v0.9.74: IP BR da VPS EletricHost (go Davi retestar+construir
// geo, probes 2026-12-19 — PROBE-GEO-VPS-2026-12-19.md +
// PROVIDERS-IPBR-2026-12-19.md). REATIVADOS: Pomfy (fresco,
// legenda PT direta do master), RedeCanaisBuilders e
// MegaFilmesHD50 (BASE megafilmeshd.city) — Auto vira cartao sem
// qualidade; Streamberry corrigido (qualidade so do master,
// 1280x536=720p, DIRECT MP4 R2 com probe SPS preferido por
// audio); HypeFlixVIP (BASE hypeflixtube.com, cookie starstruck
// nunca cross-domain, 3+ controles 480p na VPS). NOVOS: SeeYou
// VOD (indice catalogo.json streaming, resolve sem conta,
// breaker region/locked) e SuperAnimes (indices dub+leg, slug
// sem "(Dublado)", qualidade por token amostrado). Seguem
// desativados: MovieBox, CNVS, BRFlix, Kairou, FilmeFlix,
// MegaEmbed, RedeFlix, PobreFlixDirect, Cinegratis.
// v0.9.71: multicanaishd TV complementar (go Davi 2026-12-16;
// probe Render 4/4 cross-IP — providers/multicanais.js). Mesmo
// catalogo, dedupe por nome normalizado (2 streams no mesmo
// meta), categorias nas 13 fileiras, resolve-on-play.
// v0.9.70: AnimesFHD portado (go Davi 2026-12-16; probe Render
// passou, 720p medido, dub+leg explicito — providers/animesfhd.js).
// v0.9.69: TV por categorias (ideia do servidor Discord).
// O extra genre ja existia desde v0.9.41 e filtrava no servidor,
// mas cliente que ignora extra (ou nao mostra filtro p/ tv) via
// catalogo plano, e os nomes vinham em ingles da origem. Agora:
// rotulos PT-BR no genre + catalogo separado por categoria
// principal (fileira propria em qualquer cliente). Rotulo ->
// categorias internas do ZappTV (merge de afins).
const TV_CATEGORIAS = [
  ['Destaques', ['Destaques']],
  ['TV Aberta', ['TV Aberta']],
  ['Esportes', ['Sports', 'Football']],
  ['Notícias', ['News']],
  ['Infantil', ['Infantil', 'Cartoons']],
  ['Filmes', ['Movies']],
  ['Séries', ['Series', '24 Horas']],
  ['Documentários', ['Documentary']],
  ['Variedades', ['Entertainment']],
  ['Música', ['Music']],
  ['Regionais', ['Regionais']],
  ['Educação e Cultura', ['Education', 'Culture', 'Public', 'Cooking', 'Agribusiness']],
  ['A Fazenda', ['A Fazenda']],
];
const TV_CATALOGOS = Object.fromEntries(TV_CATEGORIAS.map(([rotulo, internas]) => [
  'kingcine-tv-' + rotulo.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-'),
  { rotulo, internas },
]));
const TV_GENERO_INTERNO = Object.fromEntries(
  TV_CATEGORIAS.flatMap(([rotulo, internas]) => [[rotulo, internas],
    ...internas.map((i) => [i, [i]])]));

const MANIFEST = {
  id: 'org.ivadz.kingcine',
  version: '0.9.142',
  name: 'King Cine',
  description: '👑 King Cine — 🇧🇷 ADDON PT-BR 🎬 FILMES, SÉRIES E TV AO VIVO 📺, CONTEÚDO GRÁTIS ATÉ 4K.',
  // Logo servida pelo próprio addon (rota /logo.png) — sem apontar
  // pro repositório. O host é reescrito por requisição em
  // serveManifest; este valor é só o fallback neutro.
  logo: 'https://king-cine.onrender.com/logo.png',
  // v0.9.37: 'subtitles' declarado — o player do Nuvio monta a
  // lista de legendas pelos addons que declaram o resource; só o
  // campo subtitles da stream não bastou (ZappTV, print do Davi).
  // v0.9.41: TV ao vivo — catalog/meta/stream p/ type tv com
  // prefixo próprio kc-tv: (não colide com tt de filme/série).
  resources: [
    { name: 'catalog', types: ['tv'], idPrefixes: ['kc-tv:'] },
    { name: 'meta', types: ['tv'], idPrefixes: ['kc-tv:'] },
    { name: 'stream', types: ['movie', 'series', 'tv'], idPrefixes: ['tt', 'kc-tv:'] },
    { name: 'subtitles', types: ['movie', 'series'], idPrefixes: ['tt'] },
  ],
  types: ['movie', 'series', 'tv'],
  idPrefixes: ['tt', 'kc-tv:'],
  // v0.9.106: engrenagem de configurar no Nuvio/Stremio
  // (pedido Davi); configurationRequired false = instalar
  // segue direto, quem ja instalou nao quebra.
  behaviorHints: { configurable: true, configurationRequired: false },
  catalogs: [{
    type: 'tv',
    id: 'kingcine-tv',
    name: 'King Cine TV',
    extra: [
      { name: 'search', isRequired: false },
      // Gêneros = categorias do ZappTV (ordem da origem,
      // conferida em 2026-12-14). Categoria nova na origem entra
      // na lista sem gênero até atualizar aqui; busca acha igual.
      {
        name: 'genre', isRequired: false,
        options: TV_CATEGORIAS.map(([rotulo]) => rotulo),
      },
      { name: 'skip', isRequired: false },
    ],
  },
  // Catalogos por categoria: fileira propria mesmo em cliente
  // que ignora o extra genre.
  ...Object.entries(TV_CATALOGOS).map(([id, { rotulo }]) => ({
    type: 'tv', id, name: 'King Cine TV — ' + rotulo,
    extra: [{ name: 'search', isRequired: false }, { name: 'skip', isRequired: false }],
  }))],
  // v0.9.7: rotação da assinatura pelo stremio-addons.net — o site
  // emitiu uma assinatura nova (a da v0.9.6 deixou de ser válida e o
  // Verify falhava mesmo com o campo presente). A assinatura nova
  // entra aqui; o issuer continua o mesmo. Ver comentário no topo.
  stremioAddonsConfig: {
    issuer: 'https://stremio-addons.net',
    signature: 'eyJhbGciOiJkaXIiLCJlbmMiOiJBMTI4Q0JDLUhTMjU2In0..x8PC7YevXQW_FLHE8b-yzw.pdXhJx8N2SfX3IQ2OheUwrs6Hn84jzpiFydvVeaLJJzeJKSIZZp9Qyizs5gV6rqaCDOcBS5hGey8_l_VVy3UdzBpBPYGSMBGurgzZCkmdzNeK8LQ_hDcKFDyh-cDrWC-.71FTzE2_apRjQWRzJonaVQ',
  },
};

const PROVIDER_TIMEOUT_MS = 10000; // v0.9.63: era 12 s; lista nao espera o mais lento p/ sempre
// Deadline parcial da lista (v0.9.127, go Davi 2027-01-01):
// medido no log da VPS, a exec mediana era 12,6 s ditada pelo
// provider mais lento (Bronze mediana 12,7 s/p90 18,8 s) e a
// fila mediana 47,5 s com 55,5% de listas vazias por fila —
// capacidade ~852 listas/h contra pico de ~1.900-2.240/h.
// A partir do inicio dos jobs em computeStreams: aos 9 s, se
// ja houver stream pronta, responde parcial ordenada e libera
// a vaga do semaforo; os jobs restantes seguem em background
// gravando o cache por provider (reabertura pega a lista
// completa). Sem stream aos 9 s, espera a primeira pronta ou
// o teto absoluto de 20 s — vazia rapida nao ajuda ninguem.
const LIST_DEADLINE_MS = 9000;
const LIST_HARD_DEADLINE_MS = 20000;
// v0.9.63: teto por provider p/ quem segura a vaga devolvendo 0
// (logs 2026-12-15: PrimeFlix 12.002/10.393/7.651 ms com 0 streams).
const PROVIDER_TIMEOUT_OVERRIDES_MS = {
  PrimeFlix: 6500, frameXTV: 9000,
  // Indices singleton frios (SeeYou 10,6 MB gzip streaming,
  // SuperAnimes 1,8 MB) + resolve: teto maior so no frio.
  SeeYou: 12000, SuperAnimes: 12000, MegaFilmesHD50: 12000,
  // Kairou/Bronze 30->15 s (v0.9.127): mediana 12,7 s/p90
  // 18,8 s no log de 2027-01-01. Com o deadline parcial o
  // usuario nao espera o Bronze na lista fria (ele entra no
  // cache em background e aparece na reabertura); o teto
  // menor corta a cauda que segurava vaga/background.
  Kairou: 15000,
  // Lemovie frio lento (s2/s3 paralelo, timeout proprio 9 s);
  // Overflix busca+ficha+Byse em cadeia.
  Lemovie: 12000, Overflix: 14000,
  // MovieBox: token+busca 2 titulos+detalhe+todos os subjects em
  // paralelo+sonda de qualidade; frio 2-6 s na VPS (2026-12-20).
  MovieBox: 12000,
  // Anikoto: cadeia ajax longa (busca+ficha+eps+servers+embed).
  Anikoto: 16000,
  Netcine: 20000, // busca+ficha+player em cadeia, paginas grandes
  AnimeFire: 14000, // busca+detalhe+episodio+master em cadeia (cache 1h/6h)
  AnimesDigital: 20000, // busca+ficha+episodio+player+playlist em cadeia, site lento
  // RedeFlix/Nefrita reativado v0.9.131: embed+resolve+probe
  // medido ~2,3-3,5 s nos controles; teto 12 s p/ cauda lenta
  // (deadline parcial de 9 s protege a lista, ele cacheia em
  // background e aparece na reabertura). v0.9.132: orcamento
  // anti-429 no provider (20 jobs/min, fila 4,5 s) apos 429 sob
  // carga real na estreia — ver providers/redeflix.js.
  RedeFlix: 12000,
};
const CACHE_TTL_MS = 60 * 60 * 1000; // 60 min (v0.9.57 banda; era 30) — só providers de URL estável
// Providers desativados NESTE host: v0.9.74 reativou no IP BR da
// VPS Pomfy, RedeCanaisBuilders, MegaFilmesHD50, Streamberry e
// HypeFlixVIP (probe 2026-12-19). v0.9.82: CNVS reativado
// (env Firebase preenchidas na VPS, 4/4 filmes MP4+legenda PT).
// Seguem fora: BRFlix/FilmeFlix/MegaEmbed/RedeFlix/
// PobreFlixDirect (proxy de video) e Cinegratis (banda/
// redundancia). Codigo intacto: reativa tirando o nome daqui.
// MovieBox reativado 2026-12-20 (go Davi, sem gate de idioma;
// cross-IP VM 426, play no celular decide — ver providers/moviebox.js).
// v0.9.91 (2026-12-21, go Davi): MovieBox DESATIVADO de novo — o
// play H5 passou a devolver 403 PLAY_V2_REQUIRED (ultimo positivo
// 2026-12-20 22:34 BRT) e o play-info so devolve a URL macdn/other
// quebrada; sem timeout proprio, ele custava ~12 s (timeout do job)
// em toda lista p/ devolver zero. Codigo intacto: reativa tirando
// daqui quando o fluxo PLAY_V2 for portado ou o upstream reverter.
// v0.9.113 (2026-12-23, go Davi): NovelasFlix (Espinela) e FSHD
// (Ametista) DESATIVADOS — a sessao da familia e presa ao IP que
// resolveu: master resolvido na VPS buscado de outro IP com os
// headers certos responde 200 "security error" (provado cross-IP
// em 2026-12-23); o celular nunca e esse IP e nenhuma correcao no
// player resolve. Proxy de video descartado. Codigo intacto:
// reativa tirando daqui se a familia soltar o IP-lock ou se o
// resolve passar pro aparelho (plugin).
// v0.9.131 (2027-01-01, go Davi "Reativa a Nefrita filmes e
// séries, exceção consciente"): RedeFlix REATIVADO na cadeia
// nova do embed (providers/redeflix.js reescrito; filme CDN
// propria, serie Worker de terceiro ~3 h aceito sabendo, play
// inteiro confirmado no celular nos 3 controles do probe).
// 48 providers ativos.
// v0.9.135 (2027-01-01, ordem Davi "Desativa o bronze por
// agora"): Kairou/Bronze DESATIVADO — encadeia fontes do
// Fenix no site dele (print do Discord do Fenix: "ele usa o
// fenixflix"), por isso instavel e lento (mediana 12,7 s/
// p90 18,8 s no diagnostico de 2027-01-01, provider mais
// lento; segurava a lista fria ate o deadline parcial
// v0.9.127 + teto de 15 s). Codigo intacto: reativa tirando
// daqui. 47 providers ativos, 9 desativados.
// v0.9.136 (2027-01-01, go Davi "Implementa o lote 0+1 como
// recomendado"): redirecionador assinado /go (lib/goredirect.js)
// — cartao da allowlist MP4 sem headers (OnePlayer, AniBunker,
// SuperAnimes, LikePlay) sai com token cifrado AES-256-GCM
// (TTL 6 h) em vez da URL crua da fonte; player segue o 302
// (zero video pelo servidor), navegador confirmado ve a pagina
// "Transmissao Protegida". Emissao so com GO_REDIRECT=allowlist
// + GO_TOKEN_SECRET + PUBLIC_BASE_URL fixo de env; rollback =
// flag off + restart. Grupo Referer/HLS/TV/legendas fora.
const DISABLED_PROVIDERS = new Set([
  'BRFlix', 'PobreFlixDirect',
  'FilmeFlix', 'MegaEmbed', 'MovieBox',
  'NovelasFlix', 'FSHD', 'Kairou',
  // v0.9.58 (banda, go do Davi): Cinegratis redundante na familia
  // brstream (VisionCine + CineAgora cobrem; ver cabecalho).
  // Codigo intacto — reativa tirando daqui.
  'Cinegratis',
]);
// Estatisticas honestas do site (v0.9.116): sucesso recente por
// provider (stream >0 nas ultimas 6 h) e canais da lista TV em
// cache. So contadores agregados, sem nome de fonte no HTML.
const siteStats = { providerOkAt: new Map(), canaisTv: 0 };
function fontesStats() {
  const ativos = new Set(ACTIVE_PROVIDER_NAMES.filter(
    (n) => !DISABLED_PROVIDERS.has(n)));
  ativos.add('CNVS'); ativos.add('Multicanais');
  const corte = Date.now() - 6 * 60 * 60 * 1000;
  let noAr = 0;
  for (const n of ativos) {
    if ((siteStats.providerOkAt.get(n) || 0) >= corte) noAr++;
  }
  return {
    fontesNoAr: noAr, fontesTotal: ativos.size,
    fontesMedidas: siteStats.providerOkAt.size > 0,
    canaisTv: siteStats.canaisTv,
    catalogos: MANIFEST.catalogs.length,
  };
}
// v0.9.23: cache POR PROVIDER (substitui o cache compartilhado da base):
// "<Provider>:<type>:<id>" -> { at, streams } (streams já normalizadas).
// TTL por provider, conservador frente à vida do token/URL de cada um
// (confirmado nos comentários de cada provider):
//   WatchPlay 4 min (assinatura nginx de 10 min)
//   FSHD 5 min (video_url token de vida curta, duração não provada)
//   Cinegratis 5 min (token de segmento opaco, estabilidade não provada)
//   TopFilmes 10 min (URL /direct com ?expires=, duração não provada)
//   Seudorama 30 min (expire= do Google Video em horas)
//   OnePlayer 30 min (MP4 estável sem token; segmento do caminho pode
//     rotacionar um dia — 30 min limita o estrago)
//   Seekee 30 min (HLS Cuevana sem expires conhecido)
//   Carnaval 30 min (HLS film-api sem expires conhecido)
//   VisionCine 5 min (mesmo brstream do Cinegratis: token de
//     segmento opaco por request, estabilidade não provada)
//   frameXTV 30 min (URL Direct assinada expira em ~3 h; a rota da
//     API embute a mesma assinatura)
//   PtFilmes 30 min (video_url caminho estável sem token/expires
//     conhecido; playlist validada a cada resolução)
//   GoodVideos 30 min (path HLS estável sem token na mídia;
//     playlist validada a cada resolução)
//   ZappTV 30 min (URL HLS direta sem assinatura/token;
//     playlist validada a cada resolução)
//   AnimesOnline 30 min (MP4 direto caminho estável sem token;
//     mídia não validada — 403 datacenter, toca no celular)
//   TopFlix 60 min (segmentos assinados ~3 h)
//   RedeCanaisBuilders 60 min (URL R2 assinada 5 h)
//   DoramaOnline 60 min (segmentos ~40 h, master ~7 dias)
//   desativados, p/ quando reativarem: FilmeFlix 10 min (Abyss),
//     Pomfy 5 min (master 15 min), Kairou 4 min (mediaToken curto),
//     HypeFlixVIP 30 min (master ~2 h), Streamberry/MegaFilmesHD50
//     60 min (master ~3 h), MegaEmbed 60 min (e=14400 = 4 h),
//     CNVS 5 min (token por request)
// Quem não está no mapa usa CACHE_TTL_MS (30 min, URL estável).
const MIN = 60 * 1000;
const PROVIDER_TTL_MS = {
  // v0.9.57 (banda): estaveis 60->180; PrimeFlix 360 (URL /vvv
  // resolve fresca no play); brstream (VisionCine/Cinegratis/
  // CineAgora/NovelasFlix) 5->15; frameXTV/TopFlix 90 (assinatura
  // ~3 h); ZAYRO 45 (URL expira 1 h); AnimeZeY 30; TopFilmes 30.
  // Curtos mantidos: WatchPlay 4 (assinatura 10 min), FSHD 5.
  WatchPlay: 4 * MIN, FSHD: 15 * MIN, Cinegratis: 15 * MIN,
  TopFilmes: 30 * MIN, Seudorama: 180 * MIN, OnePlayer: 180 * MIN,
  Seekee: 180 * MIN, Carnaval: 180 * MIN, VisionCine: 15 * MIN, frameXTV: 90 * MIN, PtFilmes: 180 * MIN, GoodVideos: 180 * MIN, ZappTV: 180 * MIN, AnimesOnline: 180 * MIN, Otakulogia: 180 * MIN, Animy: 180 * MIN, NovelasFlix: 15 * MIN, ZAYRO: 45 * MIN, LikePlay: 180 * MIN, AnimeZeY: 60 * MIN, TopFlix: 90 * MIN, RedeCanaisBuilders: 60 * MIN,
  DoramaOnline: 180 * MIN, PrimeFlix: 360 * MIN, EmbedMovies: 60 * MIN,
  CineAgora: 15 * MIN,
  FilmeFlix: 10 * MIN, Pomfy: 5 * MIN,
  // Kairou 4 min MANTIDO (decisao 2027-01-01): mediaToken de
  // vida curta, TTL maior serviria URL morta; quem compensa o
  // retorno frequente a rede e o deadline parcial (v0.9.127).
  Kairou: 4 * MIN,
  HypeFlixVIP: 30 * MIN, Streamberry: 60 * MIN, MegaFilmesHD50: 60 * MIN,
  MegaEmbed: 60 * MIN, CNVS: 5 * MIN, Homura: 60 * MIN, BetterAnime: 60 * MIN, AnimesFHD: 60 * MIN,
  // v0.9.74: SeeYou URL assinada/play (expiry nao provado, resolve
  // cache interno 45 min); SuperAnimes MP4 estavel sem token.
  SeeYou: 60 * MIN, SuperAnimes: 180 * MIN, AniBunker: 180 * MIN,
  // v0.9.76: Vizer R2 assinado 5 h; Overflix master Byse ~15 min
  // (igual Pomfy); Lemovie/VidRift URL sem expiry conhecido.
  Vizer: 60 * MIN, Overflix: 5 * MIN, Lemovie: 60 * MIN, VidRift: 60 * MIN,
  // MovieBox: sign da midia rotaciona com o tempo (t/sign novos a
  // cada resolve) e a validade nao e provada — TTL curto igual ao
  // cache interno do provider (10 min).
  MovieBox: 10 * MIN,
  // PowerSinema: master sem expiry conhecido.
  PowerSinema: 60 * MIN,
  // Anikoto: master megaplay sem expiry provado, TTL medio.
  Anikoto: 60 * MIN,
  // Punkflix: URL assinada expira em 4 h (declarado na API).
  Punkflix: 150 * MIN,
  // VidBolt: freshUntil declarado resolvedAt+10 min.
  VidBolt: 8 * MIN,
  // Netcine: token expiry desconhecida, TTL curto.
  Netcine: 5 * MIN,
  // AnimeFire: URL identica entre resolves (sem token), geo BR.
  AnimeFire: 180 * MIN,
  // AnimesDigital: HLS caminho estavel sem token, Referer raiz.
  AnimesDigital: 180 * MIN,
  // RedeFlix v0.9.131: URL de serie expira ~3 h e a de filme
  // nao tem TTL legivel provado — cache curto de 30 min e
  // ticket fresco a cada resolve fora do cache.
  RedeFlix: 30 * MIN,
};
// Vazio cacheia pouco: título novo pode ganhar stream a qualquer hora,
// mas repetir a busca inteira a cada lista também gasta banda.
const EMPTY_TTL_MS = 15 * MIN; // v0.9.57: era 5 (banda)
// Kairou vazio e quase sempre transiente (extract lento/timeout/
// cached_miss, logs 2026-12-21): cachear 15 min escondia o Bronze
// dos controles mesmo com a fonte viva. Vazio dele = 2 min.
const PROVIDER_EMPTY_TTL_MS = { Kairou: 2 * MIN, AnimesDigital: 2 * MIN, RedeFlix: 2 * MIN };
// Erro/timeout cacheia vazio por 2 min (v0.9.57): fonte quebrada
// (502/429/timeout) nao repete busca+paginas a cada lista de
// outro usuario; transitorio se recupera em 2 min.
const ERROR_TTL_MS = 2 * MIN;
// SWR (v0.9.65): depois do TTL, stream nao-vazia continua
// servivel por uma graca conservadora frente a vida do
// token/assinatura, enquanto 1 refresh em background atualiza
// o titulo. Padrao = min(TTL, 180 min) p/ URL estavel; tetos
// explicitos onde a vida util e conhecida/curta ou nao provada
// (ZAYRO expira em 1 h c/ TTL 45 -> graca 10; frameXTV/TopFlix/
// Homura assinatura ~3 h; WatchPlay assinatura 10 min c/ TTL 4
// -> graca 4; AnimeZeY/BetterAnime expiry nao provado -> 15).
const PROVIDER_STALE_GRACE_MS = {
  WatchPlay: 4 * MIN, FSHD: 15 * MIN, VisionCine: 15 * MIN,
  CineAgora: 15 * MIN, Cinegratis: 15 * MIN, NovelasFlix: 15 * MIN,
  TopFilmes: 15 * MIN, frameXTV: 60 * MIN, TopFlix: 60 * MIN,
  ZAYRO: 10 * MIN, AnimeZeY: 15 * MIN, Homura: 60 * MIN,
  BetterAnime: 15 * MIN, AnimesFHD: 15 * MIN, EmbedMovies: 30 * MIN, PrimeFlix: 180 * MIN,
  // Kairou graca 0 MANTIDA (decisao 2027-01-01, idem TTL):
  // mediaToken curto nao serve stale; deadline compensa.
  FilmeFlix: 0, Pomfy: 5 * MIN, Kairou: 0, CNVS: 0,
  HypeFlixVIP: 30 * MIN, Streamberry: 60 * MIN,
  MegaFilmesHD50: 60 * MIN, MegaEmbed: 60 * MIN,
  RedeCanaisBuilders: 60 * MIN, SeeYou: 30 * MIN,
  Vizer: 60 * MIN, Overflix: 5 * MIN, Lemovie: 30 * MIN, VidRift: 30 * MIN,
  // MovieBox: sem graca — sign vencido nao serve stale.
  MovieBox: 0,
  // VidBolt: sem graca — freshUntil de 10 min nao serve stale.
  VidBolt: 0,
  Netcine: 0,
  // RedeFlix: sem graca — URL morta/expirada nao serve stale.
  RedeFlix: 0,
};
function providerStaleGraceMs(name) {
  if (Object.prototype.hasOwnProperty.call(PROVIDER_STALE_GRACE_MS, name)) {
    return PROVIDER_STALE_GRACE_MS[name];
  }
  const ttl = PROVIDER_TTL_MS[name] || CACHE_TTL_MS;
  return Math.min(ttl, 180 * MIN);
}
// Providers ativos e aplicabilidade por tipo/idioma (v0.9.65):
// nicho que sempre devolve [] p/ a categoria nem vira job (sem
// cache vazio/log/CPU) e nao conta na cobertura do SWR. Idioma
// desconhecido mantem os gates historicos (roda), exceto anime
// ja-only cujo provider exige originalLanguage==='ja' — sem a
// informacao ele sempre devolveria [].
const ACTIVE_PROVIDER_NAMES = [
  'PrimeFlix', 'CineAgora', 'EmbedMovies', 'WatchPlay', 'FSHD',
  'TopFlix', 'TopFilmes', 'Seudorama', 'DoramaOnline', 'OnePlayer',
  'Seekee', 'Carnaval', 'VisionCine', 'frameXTV', 'PtFilmes',
  'GoodVideos', 'ZappTV', 'AnimesOnline', 'Otakulogia', 'Animy',
  'NovelasFlix', 'ZAYRO', 'LikePlay', 'AnimeZeY', 'Homura',
  'BetterAnime', 'AnimesFHD',
  // v0.9.74 reativados + novos geo IP BR
  'Pomfy', 'RedeCanaisBuilders', 'MegaFilmesHD50', 'Streamberry',
  'HypeFlixVIP', 'SeeYou', 'SuperAnimes', 'Kairou', 'AniBunker',
  // v0.9.76
  'Vizer', 'Overflix', 'Lemovie', 'VidRift',
  // 2026-12-20 reativado sem gate de idioma
  'MovieBox',
  // v0.9.94: PowerSinema (filmes, direto por IMDb, sem gate PT)
  'PowerSinema',
  // v0.9.97: Anikoto (anime sub legenda PT-BR parcial, Referer)
  'Anikoto',
  // v0.9.99: Punkflix (filme/serie TMDB direto, Original ate 2160p)
  'Punkflix',
  // v0.9.102: VidBolt (filme/serie TMDB, PT ocasional + 4K)
  'VidBolt',
  // v0.9.108: Netcine app (filme/serie, PT DUB/LEG, UA app)
  'Netcine',
  // v0.9.109: AnimeFire (anime dub/leg PT, HLS direto geo BR)
  'AnimeFire',
  // v0.9.121: AnimesDigital (anime dub/leg PT, HLS Referer raiz)
  'AnimesDigital',
  // v0.9.131: RedeFlix/Nefrita reativado (filme+serie TMDB)
  'RedeFlix',
];
// Inclui desativados conhecidos: se um voltar (sair do
// DISABLED_PROVIDERS), a aplicabilidade ja sabe a categoria
// dele; enquanto desativado, o filtro no fim exclui.
const ALWAYS_PROVIDER_NAMES = [
  'PrimeFlix', 'CineAgora', 'EmbedMovies', 'WatchPlay', 'FSHD',
  'TopFlix', 'OnePlayer', 'Seekee', 'Carnaval', 'VisionCine',
  'frameXTV', 'PtFilmes', 'GoodVideos', 'ZappTV', 'ZAYRO',
  'LikePlay', 'AnimeZeY', 'Cinegratis', 'SeeYou',
  'MovieBox', 'BRFlix', 'RedeFlix', 'PobreFlixDirect', 'Pomfy',
  'Kairou', 'RedeCanaisBuilders', 'Streamberry', 'MegaFilmesHD50',
  // v0.9.76: filme+serie, qualquer idioma (gate PT interno no
  // Lemovie/VidRift; Vizer/Overflix catalogo PT).
  'Vizer', 'Overflix', 'Lemovie', 'VidRift',
  // v0.9.88: Cobre estendido p/ series (embed2 TMDB direto).
  'HypeFlixVIP',
  // v0.9.99: Punkflix filme+serie, qualquer idioma (Original).
  'Punkflix',
  // v0.9.102: VidBolt filme+serie, qualquer idioma.
  'VidBolt',
  'Netcine', // v0.9.108 filme+serie PT
];
function applicableProviderNames(type, originalLanguage) {
  const lang = originalLanguage || null;
  const names = ALWAYS_PROVIDER_NAMES.slice();
  if (type === 'movie') {
    // Catalogos de filmes, sem series.
    names.push('TopFilmes', 'FilmeFlix', 'MegaEmbed', 'CNVS', 'PowerSinema');
  } else if (type === 'series') {
    const asian = ['ko', 'zh', 'ja', 'th'];
    if (!lang || asian.includes(lang)) names.push('Seudorama', 'DoramaOnline', 'Homura');
    if (lang === 'ja') names.push('AnimesOnline', 'Otakulogia', 'Animy');
    if (!lang || lang === 'pt' || lang === 'es') names.push('NovelasFlix');
    if (!lang || lang === 'ja') names.push('BetterAnime', 'AnimesFHD', 'SuperAnimes', 'AniBunker', 'Anikoto', 'AnimeFire', 'AnimesDigital');
  }
  return names.filter((name) => !DISABLED_PROVIDERS.has(name));
}
const providerCache = new Map();
// Dedupe (v0.9.23): "<type>:<id>" -> Promise da lista em andamento.
// Duas requisições simultâneas do mesmo título compartilham o trabalho.
const inflight = new Map();
// Deadline parcial (v0.9.127): job de provider ainda pendente
// (inclusive em background apos a resposta parcial) e
// compartilhado por "<Provider>:<type>:<id>" — lista nova do
// mesmo titulo nao redispara o upstream, espera a mesma
// promise dentro do proprio deadline. Limpeza ao assentar:
// nao segura resultado alem do necessario.
const providerJobInflight = new Map();
// Titulos com jobs de deadline ainda rodando em background
// ("<type>:<id>" -> Set de promises de conclusao): o refresh
// SWR nao dispara p/ titulo nessa condicao (duplicaria o
// trabalho que ja esta a caminho do cache).
const deadlineBackgroundTitles = new Map();
// SWR (v0.9.65): cooldown por titulo p/ refresh em background
// (1 por titulo; nao martela fonte que preservou stale em erro).
const backgroundRefreshCooldown = new Map();
const BACKGROUND_REFRESH_COOLDOWN_MS = 2 * MIN;
// v0.9.3 (fix do 504): cache de meta separado, TTL 24 h — guarda SÓ o
// `info` do resolveInfo (tmdbId/título/ano/idioma), nunca URLs de stream.
// O cache de streams de 10 min já guarda o display junto; o de meta só
// ajuda títulos fora dos 10 min (economiza ~0,5–2 s de Cinemeta+TMDB).
// "<type>:<imdbId>" -> { at, info }
const META_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas
// SWR (v0.9.65): meta vencida continua servivel p/ montar lista
// stale (titulo/ano/idioma/tmdbId sao estaveis) e refresca em
// background; varredura so apaga depois de 7 dias.
const META_STALE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const metaCache = new Map();
const metaRefreshInflight = new Set();
// v0.9.37: legendas da última lista por título ("<type>:<id>") p/
// responder o resource subtitles. TTL = cache da lista. v0.9.39:
// miss/vencido NÃO devolve mais [] — resolve a lista na hora (ver
// defineSubtitlesHandler), senão instância recém-acordada na
// Render (memória apagada no sono do plano free) escondia todas
// as legendas externas.
const subtitleCache = new Map();

// ---- v0.9.66: anti-enumeracao + log amostrado ----
// IP do cliente p/ fairness da fila: o handler do SDK nao recebe
// o req, entao o middleware Express guarda o bucket do IP num
// AsyncLocalStorage que atravessa o router do SDK. So o hash
// entra no mapa (IP cru nunca e logado nem guardado).
const { AsyncLocalStorage } = require('node:async_hooks');
const clientIpContext = new AsyncLocalStorage();
function clientIpBucket(req) {
  const xff = String((req && req.get && req.get('x-forwarded-for')) || '');
  const raw = (xff.split(',')[0] || '').trim() ||
    String((req && (req.ip || (req.socket && req.socket.remoteAddress))) || '');
  if (!raw || raw.length > 64 || !/^[0-9a-fA-F.:]+$/.test(raw)) return null;
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16);
}
function currentClientIpBucket(opts) {
  if (opts && opts.ipBucket) return opts.ipBucket;
  const store = clientIpContext.getStore();
  return (store && store.ipBucket) || null;
}
// Config da URL (v0.9.104, lib/config.js): viaja no mesmo
// AsyncLocalStorage do bucket de IP, do middleware Express
// ate os handlers do SDK. Sem config = padrao.
function currentConfig() {
  const store = clientIpContext.getStore();
  return (store && store.config) || kcConfig.DEFAULT_CONFIG;
}

// Log amostrado/agregado: primeira ocorrencia da categoria na
// janela loga; as seguintes so contam e viram 1 linha de resumo
// por minuto. Varredura nao inunda o log da Render (nem esconde
// o resto), e o resumo preserva a magnitude do fenomeno.
const LOG_SAMPLE_WINDOW_MS = 60 * 1000;
const sampledLogState = new Map(); // categoria -> { windowStart, suppressed, level }
function logAmostrado(categoria, mensagem, level) {
  const now = Date.now();
  const st = sampledLogState.get(categoria);
  if (!st || now - st.windowStart >= LOG_SAMPLE_WINDOW_MS) {
    if (st && st.suppressed > 0) {
      console.log('[log] ' + categoria + ': +' + st.suppressed +
        ' repetidos suprimidos no ultimo minuto');
    }
    sampledLogState.set(categoria, { windowStart: now, suppressed: 0 });
    if (level === 'error') console.error(mensagem);
    else console.log(mensagem);
    return true;
  }
  st.suppressed++;
  return false;
}
const logSampleFlushTimer = setInterval(() => {
  const now = Date.now();
  for (const [categoria, st] of sampledLogState) {
    if (now - st.windowStart >= LOG_SAMPLE_WINDOW_MS) {
      if (st.suppressed > 0) {
        console.log('[log] ' + categoria + ': +' + st.suppressed +
          ' repetidos suprimidos no ultimo minuto');
      }
      sampledLogState.delete(categoria);
    }
  }
}, LOG_SAMPLE_WINDOW_MS);
if (logSampleFlushTimer.unref) logSampleFlushTimer.unref();

// Cache negativo por serie+idioma: varredura sequencial de
// episodios que nenhum provider tem (ex.: novela indiana
// E1->E306) nao pode ocupar fila/CPU/banda episodio a episodio.
// So arma com zero TOTAL repetido: NEGATIVE_SERIES_MIN_EPISODES
// episodios distintos, cada um com 0 streams e >=80% dos
// providers aplicaveis provando vazio (erro/timeout nao prova
// ausencia; os 20% toleram PrimeFlix/frameXTV estourando).
// Qualquer stream achada em qualquer episodio da serie marca a
// serie como positiva e desarma/impede o bloqueio — novela BR
// legitima (NovelasFlix acha capitulos) nunca entra aqui.
// Bloqueio dura 30 min e responde vazio cacheado (so o card
// Discord, como lista vazia normal) sem fila, meta ou rede.
const NEGATIVE_SERIES_MIN_EPISODES = 6;
const NEGATIVE_SERIES_WINDOW_MS = 30 * MIN;
const NEGATIVE_SERIES_BLOCK_MS = 30 * MIN;
const POSITIVE_SERIES_TTL_MS = 24 * 60 * MIN;
const NEGATIVE_SERIES_MAX = 500;
const seriesNegativeState = new Map(); // imdbId -> { lang, zeroEpisodes:Set, firstZeroAt, blockedUntil }
const seriesPositiveState = new Map(); // imdbId -> ate (epoch ms)

function seriesNegativeBlocked(imdbId) {
  const st = seriesNegativeState.get(imdbId);
  if (!st || !st.blockedUntil) return null;
  if (Date.now() >= st.blockedUntil) {
    seriesNegativeState.delete(imdbId);
    return null;
  }
  return st;
}

// Registra o desfecho de 1 episodio computado. totalStreams>0
// desarma; zero com prova suficiente conta episodio distinto.
function recordSeriesOutcome({ imdbId, season, episode, lang, totalStreams, applicableCount, provenEmptyCount }) {
  if (!imdbId || season == null || episode == null) return null;
  const now = Date.now();
  if (totalStreams > 0) {
    cacheSet(seriesPositiveState, imdbId, now + POSITIVE_SERIES_TTL_MS,
      NEGATIVE_SERIES_MAX);
    seriesNegativeState.delete(imdbId);
    return { positive: true };
  }
  if ((seriesPositiveState.get(imdbId) || 0) > now) return { positive: true };
  if (!applicableCount || provenEmptyCount / applicableCount < 0.8) {
    return { counted: false };
  }
  let st = seriesNegativeState.get(imdbId);
  if (!st || now - st.firstZeroAt >= NEGATIVE_SERIES_WINDOW_MS) {
    st = {
      lang: lang || null, zeroEpisodes: new Set(),
      firstZeroAt: now, blockedUntil: 0,
    };
    cacheSet(seriesNegativeState, imdbId, st, NEGATIVE_SERIES_MAX);
  }
  st.zeroEpisodes.add(season + ':' + episode);
  if (st.zeroEpisodes.size >= NEGATIVE_SERIES_MIN_EPISODES &&
      !st.blockedUntil) {
    st.blockedUntil = now + NEGATIVE_SERIES_BLOCK_MS;
    console.log('[anti-enumeracao] serie ' + imdbId + ' idioma=' +
      (st.lang || '?') + ': ' + st.zeroEpisodes.size +
      ' episodios distintos com zero total; proximos episodios ' +
      'respondem vazio cacheado por 30 min');
  }
  return { counted: true, zeroEpisodes: st.zeroEpisodes.size,
    blocked: !!st.blockedUntil };
}

// Tetos de memória (v0.9.27, teto da Render grátis = 512 MB; boot
// ~86 MB de RSS medido): entrada do providerCache guarda as streams
// normalizadas de 1 provider p/ 1 título (~1-2 KB); 1500 entradas
// ≈ 90 títulos × 16 providers ≈ poucos MB. metaCache guarda só o
// `info` (centenas de bytes); 1000 títulos. probecache tem teto
// próprio (1000, lib/probecache.js). Sem teto, os dois Maps cresciam p/
// sempre: entrada vencida era ignorada na leitura, mas nunca apagada.
const PROVIDER_CACHE_MAX = 2500; // v0.9.57: TTLs maiores pedem mais entradas (~2 KB cada)
const META_CACHE_MAX = 1000; // v0.9.29: era 2000

// Insere respeitando o teto: se passar, apaga as entradas mais
// antigas (ordem de inserção do Map) até voltar a 90% do teto.
// Re-inserir chave existente a move p/ o fim (mais recente).
function cacheSet(map, key, value, max) {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
  if (map.size > max) {
    const target = Math.floor(max * 0.9);
    for (const k of map.keys()) {
      if (map.size <= target) break;
      map.delete(k);
    }
  }
}

// Varredura periódica: apaga vencidas mesmo sem leitura (antes elas
// ficavam p/ sempre). unref p/ não segurar o processo no shutdown.
const sweepTimer = setInterval(() => {
  const now = Date.now();
  for (const [k, v] of providerCache) {
    // SWR: entrada vencida fica ate o fim da graca (staleUntil).
    const expiresAt = Math.max(v.at + v.ttl, v.staleUntil || 0);
    if (now >= expiresAt) providerCache.delete(k);
  }
  for (const [k, v] of metaCache) {
    if (now - v.at >= META_STALE_TTL_MS) metaCache.delete(k);
  }
  for (const [k, until] of backgroundRefreshCooldown) {
    if (now >= until) backgroundRefreshCooldown.delete(k);
  }
  for (const [k, v] of subtitleCache) {
    if (now - v.at >= CACHE_TTL_MS) subtitleCache.delete(k);
  }
  for (const [k, v] of seriesNegativeState) {
    const expiresAt = v.blockedUntil ||
      (v.firstZeroAt + NEGATIVE_SERIES_WINDOW_MS);
    if (now >= expiresAt) seriesNegativeState.delete(k);
  }
  for (const [k, until] of seriesPositiveState) {
    if (now >= until) seriesPositiveState.delete(k);
  }
  // v0.9.29: memória no log a cada varredura — sem isso o próximo
  // OOM chega sem rastro (métrica de memória da Render é paga).
  const mem = process.memoryUsage();
  console.log('[mem] rss=' + Math.round(mem.rss / 1048576) + 'MB heap=' +
    Math.round(mem.heapUsed / 1048576) + '/' + Math.round(mem.heapTotal / 1048576) +
    'MB external=' + Math.round(mem.external / 1048576) + 'MB caches=' +
    providerCache.size + '+' + metaCache.size);
}, 5 * 60 * 1000);
if (sweepTimer.unref) sweepTimer.unref();

function withTimeout(promise, ms, name) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout de ' + ms + 'ms')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// Deadline parcial (v0.9.127): espera os jobs da lista so ate
// onde vale segurar a vaga do semaforo. Todos concluidos
// antes do deadline = caminho completo de sempre. Aos
// deadlineMs com >=1 stream pronta, decide parcial com o que
// ja voltou (ordem original dos jobs); sem stream, espera a
// primeira pronta ou o teto absoluto hardDeadlineMs. Decidir
// NAO cancela job nenhum: as promises seguem em background,
// gravam o cache por provider ao terminar e quem chamou
// acompanha a conclusao p/ o registro anti-enumeracao.
// Job que rejeita conta como vazio nao provado (o corpo do
// job ja captura erro; isto e so rede de seguranca p/ nunca
// vazar unhandled rejection do background).
function waitJobsWithDeadline(jobPromises, deadlineMs, hardDeadlineMs) {
  return new Promise((resolve) => {
    const results = new Array(jobPromises.length);
    let done = 0;
    let streamCount = 0;
    let deadlinePassed = false;
    let decided = false;
    let deadlineTimer = null;
    let hardTimer = null;
    const finish = (kind) => {
      if (decided) return;
      decided = true;
      if (deadlineTimer) clearTimeout(deadlineTimer);
      if (hardTimer) clearTimeout(hardTimer);
      resolve({
        kind, // 'complete' | 'deadline' | 'hard-deadline'
        complete: kind === 'complete',
        results: results.filter((r) => r !== undefined),
        readyCount: done,
        pendingCount: jobPromises.length - done,
        streamCount,
      });
    };
    if (!jobPromises.length) { finish('complete'); return; }
    deadlineTimer = setTimeout(() => {
      deadlinePassed = true;
      if (streamCount > 0) finish('deadline');
    }, deadlineMs);
    hardTimer = setTimeout(() => finish('hard-deadline'), hardDeadlineMs);
    jobPromises.forEach((promise, i) => {
      const onSettle = (result) => {
        if (results[i] !== undefined) return;
        const r = result && Array.isArray(result.streams)
          ? result : { streams: [], provenEmpty: false };
        results[i] = r;
        done++;
        streamCount += r.streams.length;
        if (done === jobPromises.length) finish('complete');
        else if (deadlinePassed && streamCount > 0) finish('deadline');
      };
      Promise.resolve(promise).then(onSettle,
        () => onSettle({ streams: [], provenEmpty: false }));
    });
  });
}

// Semáforo global de listas (v0.9.27): cada lista dispara 16
// providers em paralelo (dezenas de fetches segurando HTML/JSON/DOM).
// Sem limite, N usuários simultâneos = N× isso empilhado na CPU 0.15
// da Render — listas de 55 s medidas localmente com 10 simultâneas e
// OOM em produção. Teto de 4 listas computando ao mesmo tempo; o
// resto espera numa fila curta (quem espera demais provavelmente já
// desistiu no player — devolve vazio em vez de derrubar a instância
// p/ todo mundo). Dedupe continua antes: mesmo título não ocupa vaga.
// v0.9.120: 4->3. Na VPS de 2 vCPU, 4 listas x ~33 providers
// saturavam o event loop (lag medido de 59-94 s em 2026-12-27/28,
// manifest unreachable com backlog cheio); 3 listas mantem o
// manifest vivo e cada lista termina mais rapido.
// v0.9.128 (2027-01-01, go Davi): 3->5. Medicao pos-v0.9.127:
// exec capada pelo deadline parcial em ~9 s (log 6,5-10,5 s),
// mas fila de 36-50 s em quase toda lista e vazio na primeira
// tentativa (CdD 52,1 s, Breaking Bad 56,3 s da VM), carga <1
// nas 2 vCPUs e demanda de pico >1.900 listas/h — 3 vagas x
// ~9 s dao ~1.200/h, a conta pede ~5. Risco conhecido: o lag
// de 59-94 s de 27-28/12 era com 4 vagas e exec ~12,7 s sem
// deadline; agora a exec e capada em ~9 s. Monitorar lag/fila:
// lag mediano >~5 s sustentado ou maximo em dezenas de segundos
// = voltar p/ 4 ou 3.
// v0.9.130 (2027-01-01, go Davi): 5->7 e background 1->2.
// Medicao pos-v0.9.129 (meio-dia feriado, cache frio): fila
// mediana das executadas 10,7 s, exec mediana 8,0 s, vazias
// 52,3% na janela fria caindo p/ 38,0% nos ultimos 2 min,
// lag max 1,16 s na janela (rajada de 7,2 s depois), carga
// ~1,2-1,5 nas 2 vCPUs, RSS ~410 MB; lane de 1 background
// concluiu 60 (~420/h) e adiou 211 (163 por teto de fila,
// 48 por timeout de 90 s) — nao absorve a demanda fria.
// 7 vagas x exec ~8 s dao ~3.150 listas/h (antes ~2.260/h
// somando usuario+background). Background ocupa vaga do
// semaforo (listasRodando conta os dois): teto de 2 deixa
// >=5 vagas p/ usuario, igual ao total anterior, e dobra a
// lane p/ ~840/h; teto de 3 deixaria 4 p/ usuario, igual ao
// saturado anterior, sem melhorar a vazia imediata. Risco
// conhecido: lag de 59-94 s em 27-28/12 era com 4 vagas e
// exec ~12,7 s sem deadline; agora a exec e capada em ~9 s
// e o lag medido hoje foi baixo em todas as janelas.
// Rollback: lag mediano sustentado >~5 s, maximo em dezenas
// de segundos, manifest degradado ou 429/403 de upstream
// subindo de forma atribuivel = voltar semaforo e/ou lane.
const MAX_LISTAS_SIMULTANEAS = 7;
const MAX_FILA_LISTAS = 48; // v0.9.63: era 12 — item na fila e so Promise, sem fetch/memoria
// v0.9.129 (2027-01-01, go Davi): espera de fila do usuario
// 50 s -> 12 s servindo parcial de cache. Medicao pos-v0.9.128
// (meio-dia feriado, cache frio): capacidade ~2.170 listas/h,
// pedidos logados ~4.440/h (retry+checker), fila mediana das
// executadas 46,9 s, 38,1% vazias por estouro de fila, exec
// mediana 8,3 s — o app desiste antes de ~40-50 s, mostra
// vazio e o retry alimenta a fila. 12 s (ponta baixa da faixa
// 12-15 aprovada): fila 12 s + deadline parcial 9 s = 21 s no
// caminho comum e 12 s + teto duro 20 s = 32 s no pior caso
// sem stream, os dois abaixo da paciencia do app. Ao estourar
// (ou fila cheia/teto por IP): parcial de cache qualquer com
// stream na hora + refresh em background; sem parcial, vazia
// rapida COM computacao agendada em background (reabertura
// pega cache) — nunca mais vazio apos ~47 s sem trabalho
// atras. Background tem espera propria maior (ninguem esta
// olhando p/ ele) e aging p/ nao passar fome atras dos
// usuarios sob saturacao (ver liberarVagaLista).
const ESPERA_FILA_MS = 12000; // v0.9.63: era 25 s; esperar > vazio imediato; v0.9.129: 12 s (bloco acima)
const ESPERA_FILA_BACKGROUND_MS = 90000;
// Parcial imediato na entrada (v0.9.129): com >=8 usuarios
// esperando vaga, a espera esperada passa do corte de 12 s
// (capacidade medida ~0,6 lista/s x 12 s ~= 7 posicoes) —
// quem tem parcial de cache recebe ele na hora + refresh em
// background em vez do mesmo parcial 12 s depois, e libera o
// lugar da fila p/ titulo frio. Abaixo disso o pedido pode
// pegar vaga dentro do corte e voltar completo: nao degrada.
const FILA_USUARIOS_PARCIAL_IMEDIATO = 8;
// Aging do background (v0.9.129): background esperando ha
// >=15 s (mais que qualquer usuario pode esperar) ganha a
// proxima vaga liberada, respeitado o teto de background
// rodando (2 desde a v0.9.130). Sem isso, sob saturacao a
// fila de usuarios nunca esvazia e o background — que agora
// carrega o titulo frio
// de quem recebeu parcial/vazia rapida — nunca executaria.
const BACKGROUND_AGING_MS = 15000;
let listasRodando = 0;
const filaListas = [];

// v0.9.65: devolve { ok, waitMs, queued } p/ o log separar
// espera de fila x execucao. Refresh SWR em background entra
// atras de todo pedido de usuario (usuario fura a fila de
// background) e nao ocupa a fila alem de 24 — capacidade
// reservada p/ quem esta esperando na tela.
// Teto de 24 mantido na v0.9.130: 2 lanes drenam 24 itens
// em ~96 s (exec ~8 s), casado com a espera propria de 90 s;
// ampliar o teto so trocaria adiamento por timeout, sem
// concluir mais. O gargalo medido era a lane de 1, nao o teto.
const MAX_FILA_BACKGROUND = 24;
// Background ocupa vaga do semaforo (listasRodando conta
// usuario+background; listasBackgroundRodando e o subconjunto
// com teto proprio). v0.9.130: 1->2 de 7 vagas, deixando >=5
// p/ usuario (igual ao total da v0.9.129) e dobrando a lane
// p/ ~840/h; 3 deixaria 4 p/ usuario sem melhorar a vazia
// imediata. Usuario segue furando background jovem na
// admissao; background envelhecido (>=15 s) ganha a proxima
// vaga liberada, respeitado este teto.
const MAX_BACKGROUND_SIMULTANEOS = 2;
let listasBackgroundRodando = 0;
// Fairness por IP (v0.9.66): varredura de 1 IP nao ocupa todas
// as vagas nem a fila inteira sob contencao. Teto de itens
// enfileirados por IP (excesso devolve vazio na hora, como fila
// cheia) e, ao liberar vaga, prefere o pedido cujo IP tem menos
// listas rodando (desempate: quem espera ha mais tempo). Sem
// contencao e work-conserving: vaga livre admite qualquer IP,
// mesmo repetido — usuario normal sozinho nao e punido.
// Background nao tem IP (bucket null) e segue o teto de
// background rodando (2 desde a v0.9.130).
const MAX_FILA_POR_IP = 8;
const listasRodandoPorIp = new Map(); // bucket -> listas computando
const filaPorIp = new Map(); // bucket -> itens esperando
function ajustarContadorIp(map, bucket, delta) {
  if (!bucket) return;
  const next = (map.get(bucket) || 0) + delta;
  if (next <= 0) map.delete(bucket);
  else map.set(bucket, next);
}
function adquirirVagaLista(key, opts) {
  const baixaPrioridade = !!(opts && opts.baixaPrioridade);
  const background = !!(opts && opts.background);
  const ipBucket = background ? null : currentClientIpBucket(opts);
  // Admite na hora com vaga livre e nenhum usuario esperando
  // (background inelegivel na fila nao segura vaga de usuario).
  const usuarioEsperando = filaListas.some((x) => !x.background);
  if (listasRodando < MAX_LISTAS_SIMULTANEAS && !usuarioEsperando &&
      (!background || listasBackgroundRodando < MAX_BACKGROUND_SIMULTANEOS)) {
    listasRodando++;
    if (background) listasBackgroundRodando++;
    ajustarContadorIp(listasRodandoPorIp, ipBucket, 1);
    return Promise.resolve({ ok: true, waitMs: 0, queued: false, ipBucket });
  }
  // v0.9.63: legenda nao compete com stream sob carga — sem vaga
  // livre e com fila, desiste na hora (handler devolve cache/[]).
  if (baixaPrioridade && filaListas.length >= 3) {
    logAmostrado('baixa-prioridade',
      '[stream] ' + key + ': baixa prioridade, fila com ' + filaListas.length + ', nao espera');
    return Promise.resolve({ ok: false, waitMs: 0, queued: false, ipBucket,
      motivo: 'baixa-prioridade' });
  }
  // v0.9.129: o teto de background conta itens DE background,
  // nao a fila total — com a fila de usuarios saturada (48),
  // contar o total adiava todo background justamente quando
  // ele carrega o titulo frio de quem nao pegou vaga.
  if (background &&
      filaListas.filter((x) => x.background).length >= MAX_FILA_BACKGROUND) {
    logAmostrado('background-adiado',
      '[stream] ' + key + ': background adiado (fila background cheia com ' +
      MAX_FILA_BACKGROUND + ')');
    return Promise.resolve({ ok: false, waitMs: 0, queued: false, ipBucket,
      motivo: 'background-fila-cheia' });
  }
  if (ipBucket && (filaPorIp.get(ipBucket) || 0) >= MAX_FILA_POR_IP) {
    logAmostrado('fila-por-ip',
      '[stream] ' + key + ': teto de fila por IP (' + MAX_FILA_POR_IP +
      ' esperando), devolvendo parcial/vazia rapida', 'error');
    return Promise.resolve({ ok: false, waitMs: 0, queued: false, ipBucket,
      motivo: 'teto-ip' });
  }
  if (filaListas.length >= MAX_FILA_LISTAS) {
    logAmostrado('fila-cheia',
      '[stream] ' + key + ': fila cheia (' + filaListas.length +
      '), devolvendo parcial/vazia rapida', 'error');
    return Promise.resolve({ ok: false, waitMs: 0, queued: false, ipBucket,
      motivo: 'fila-cheia' });
  }
  // Espera maxima: usuario 12 s (v0.9.129), background 90 s.
  // opts.esperaMs so existe p/ teste local da fila.
  const esperaMs = (opts && opts.esperaMs > 0) ? opts.esperaMs
    : (background ? ESPERA_FILA_BACKGROUND_MS : ESPERA_FILA_MS);
  return new Promise((resolve) => {
    const queuedAt = Date.now();
    const item = { resolve, timer: null, background, queuedAt, ipBucket };
    ajustarContadorIp(filaPorIp, ipBucket, 1);
    item.timer = setTimeout(() => {
      const i = filaListas.indexOf(item);
      if (i >= 0) filaListas.splice(i, 1);
      ajustarContadorIp(filaPorIp, ipBucket, -1);
      logAmostrado(background ? 'background-timeout' : 'fila-timeout',
        '[stream] ' + key + ': espera de fila cortada em ' + esperaMs +
        'ms' + (background ? ' (background adiado)'
          : ' (parcial de cache ou vazia com background)'),
        'error');
      resolve({ ok: false, waitMs: Date.now() - queuedAt, queued: true,
        ipBucket, motivo: 'timeout' });
    }, esperaMs);
    filaListas.push(item);
  });
}

// Escolha do proximo da fila (pura, testavel): elegiveis =
// usuario sempre; background so abaixo do teto de background
// rodando (2 desde a v0.9.130). Background envelhecido (>=
// BACKGROUND_AGING_MS, v0.9.129) ganha de usuario — sem isso
// ele passaria fome sob saturacao; entre backgrounds
// envelhecidos, o mais antigo. Fora isso, usuario antes de
// background; entre usuarios, fairness por IP — menos listas
// rodando do mesmo IP primeiro, depois quem espera ha mais
// tempo. So varredura na fila = ela pega a vaga
// (work-conserving, sem vaga ociosa).
function escolherIndiceFila(fila, agora, backgroundRodando, rodandoPorIp) {
  let envelhecido = -1;
  for (let i = 0; i < fila.length; i++) {
    const item = fila[i];
    if (!item.background ||
        backgroundRodando >= MAX_BACKGROUND_SIMULTANEOS) continue;
    if (agora - item.queuedAt < BACKGROUND_AGING_MS) continue;
    if (envelhecido < 0 ||
        item.queuedAt < fila[envelhecido].queuedAt) envelhecido = i;
  }
  if (envelhecido >= 0) return envelhecido;
  let best = -1;
  for (let i = 0; i < fila.length; i++) {
    const item = fila[i];
    if (item.background &&
        backgroundRodando >= MAX_BACKGROUND_SIMULTANEOS) continue;
    if (best < 0) { best = i; continue; }
    const atual = fila[best];
    if (atual.background && !item.background) { best = i; continue; }
    if (item.background || atual.background) continue;
    const rodandoItem = item.ipBucket
      ? (rodandoPorIp.get(item.ipBucket) || 0) : 0;
    const rodandoAtual = atual.ipBucket
      ? (rodandoPorIp.get(atual.ipBucket) || 0) : 0;
    if (rodandoItem < rodandoAtual) best = i;
  }
  return best;
}

function liberarVagaLista(opts) {
  const background = !!(opts && opts.background);
  if (background && listasBackgroundRodando > 0) {
    listasBackgroundRodando--;
  }
  ajustarContadorIp(listasRodandoPorIp,
    background ? null : currentClientIpBucket(opts), -1);
  const best = escolherIndiceFila(filaListas, Date.now(),
    listasBackgroundRodando, listasRodandoPorIp);
  if (best >= 0) {
    const proximo = filaListas.splice(best, 1)[0];
    clearTimeout(proximo.timer);
    ajustarContadorIp(filaPorIp, proximo.ipBucket, -1);
    ajustarContadorIp(listasRodandoPorIp, proximo.ipBucket, 1);
    if (proximo.background) listasBackgroundRodando++;
    // vaga passa direto p/ quem esperava (listasRodando nao muda)
    proximo.resolve({ ok: true, waitMs: Date.now() - proximo.queuedAt,
      queued: true, ipBucket: proximo.ipBucket });
  } else {
    listasRodando--;
  }
}

function buildAddon() {
  const builder = new addonBuilder(MANIFEST);

  // Monta a resposta final (legendas p/ o resource subtitles,
  // ordenacao, card Discord). Usado pelo caminho normal e pelo
  // SWR/fast-path de cache (v0.9.65).
  function finalizeStreams(allStreams, display, cacheKey, started, opts) {
    const subsVistas = new Set();
    const subs = [];
    for (const st of allStreams) {
      for (const c of st.subtitles || []) {
        const k = c.url + '|' + c.lang;
        // Lote 4 (v0.9.141): copia com o provider interno
        // p/ o resource subtitles tokenizar a legenda da
        // allowlist na entrega (maybeWrapSubtitle tira o
        // campo; nunca vai p/ o cliente nem muta o cache).
        if (!subsVistas.has(k)) {
          subsVistas.add(k);
          subs.push({ ...c, _goProvider: st._goProvider });
        }
      }
    }
    subs.sort((a, b) =>
      (b.url.includes('/subtitle/pt.vtt') - a.url.includes('/subtitle/pt.vtt')) ||
      (b.lang === 'pob') - (a.lang === 'pob'));
    cacheSet(subtitleCache, cacheKey + '|' + currentConfig().key,
      { at: Date.now(), subtitles: subs }, 1000);
    const streams = kcConfig.filterStreamsByConfig(
      sortStreamsByAudio(allStreams, display), currentConfig())
      // Redirecionador assinado (v0.9.136): token nasce na
      // entrega, a cada resposta — cache interno segue com a
      // URL real (nunca exposta) e a copia rasa nao muta o
      // cache. Fora da allowlist/flag desligada: cartao
      // intacto, URL direta como hoje. Campos internos
      // (_sortQuality/_goProvider) nunca vao p/ o cliente.
      .map(({ _sortQuality, _goProvider, ...rest }) =>
        goRedirect.maybeWrap(rest, _goProvider));
    streams.unshift({
      name: '👑 King Cine | Servidor Discord',
      title: '💬 Entre no servidor do King Cine\n💬 Fique por dentro das notícias e atualizações\nhttps://discord.gg/MSRnMBA6Cr',
      externalUrl: 'https://discord.gg/MSRnMBA6Cr',
    });
    const totalMsg = '[stream] ' + cacheKey + ': total ' + streams.length +
      ' streams em ' + (Date.now() - started) + 'ms' +
      (opts && opts.label ? ' (' + opts.label + ')' : '');
    if (opts && opts.sampleLog) logAmostrado(opts.sampleLog, totalMsg);
    else console.log(totalMsg);
    return {
      streams,
      cacheMaxAge: (opts && opts.cacheMaxAge) ||
        (streams.length > 1 ? 480 : 120),
    };
  }

  // SWR (v0.9.65): inspeciona o cache por provider sem rede/CPU
  // de parse. Cobertura = providers aplicaveis com entrada
  // utilizavel (fresca, ou vencida nao-vazia dentro da graca).
  // Serve na hora se: fresco completo (nem espera vaga), stale
  // quase completo (>=80% de cobertura), ou parcial com >=8
  // providers sob carga. Fora disso devolve null e o caminho
  // normal computa (frescos sao hit barato dentro do compute).
  function inspectCachedList(type, id, imdbId, season, episode, opts) {
    const key = type + ':' + id;
    const metaHit = metaCache.get(type + ':' + imdbId);
    if (!metaHit || Date.now() - metaHit.at >= META_STALE_TTL_MS) return null;
    const info = metaHit.info;
    const applicable = applicableProviderNames(type, info.originalLanguage);
    const now = Date.now();
    let fresh = 0;
    let stale = 0;
    let usable = 0;
    let oldestStaleAgeMs = 0;
    let minStaleRemainingMs = Infinity;
    const cachedStreams = [];
    for (const name of applicable) {
      const hit = providerCache.get(name + ':' + key);
      if (!hit) continue;
      if (now - hit.at < hit.ttl) {
        fresh++;
        usable++;
        cachedStreams.push(...hit.streams);
        if (hit.streams.length) {
          const remaining = (hit.staleUntil || (hit.at + hit.ttl)) - now;
          if (remaining < minStaleRemainingMs) minStaleRemainingMs = remaining;
        }
      } else if (now < (hit.staleUntil || 0) &&
          (hit.streams.length || hit.empty)) {
        // Vazio conhecido tambem conta cobertura (provider nao
        // tinha o titulo ha pouco); erro nao conta — ausencia
        // nao foi provada. Refresh em background revalida.
        stale++;
        usable++;
        cachedStreams.push(...hit.streams);
        const age = now - hit.at;
        if (age > oldestStaleAgeMs) oldestStaleAgeMs = age;
        if (hit.streams.length) {
          const remaining = hit.staleUntil - now;
          if (remaining < minStaleRemainingMs) minStaleRemainingMs = remaining;
        }
      }
    }
    if (!cachedStreams.length) return null;
    const coverage = applicable.length ? usable / applicable.length : 0;
    const completeFresh = usable === applicable.length && stale === 0;
    const underLoad = listasRodando >= MAX_LISTAS_SIMULTANEAS || filaListas.length > 0;
    const serveNow = completeFresh || coverage >= 0.8 ||
      (underLoad && usable >= 8) ||
      // Sem vaga (fila cheia/timeout): parcial qualquer com
      // stream e melhor que vazio p/ quem esperou.
      !!(opts && opts.forcePartial);
    if (!serveNow) return null;
    const needsRefresh = stale > 0 || usable < applicable.length;
    // cacheMaxAge (v0.9.65): fresco completo ate 480 s (abaixo
    // da assinatura WatchPlay de 10 min), limitado pelo tempo
    // que falta p/ a stream mais curta sair da graca; stale/
    // parcial 60 s p/ o cliente re-perguntar depois do refresh.
    let cacheMaxAge = 60;
    if (completeFresh) {
      const remainingSec = Number.isFinite(minStaleRemainingMs)
        ? Math.floor(minStaleRemainingMs / 1000) : 480;
      cacheMaxAge = Math.max(60, Math.min(480, remainingSec));
    }
    return {
      streams: cachedStreams,
      display: {
        title: info.title, year: info.year, type, season, episode,
        originalLanguage: info.originalLanguage || null,
      },
      fresh, stale, usable, applicable: applicable.length,
      coverage, completeFresh, needsRefresh, cacheMaxAge,
      oldestStaleAgeMs,
    };
  }

  // Computacao/refresh em background: 1 por titulo (inflight +
  // cooldown), atras dos pedidos de usuario na fila (com aging
  // de 15 s, v0.9.129). Nasceu como refresh SWR (v0.9.65) e
  // desde a v0.9.129 tambem carrega o titulo frio de quem nao
  // pegou vaga: a reabertura pega o cache por provider, que e
  // compartilhado e sem filtro de config — a filtragem por
  // config acontece na entrega (finalizeStreams), entao rodar
  // com a config padrao aqui nao serve config errada p/
  // ninguem (o resultado desta promise nao vai p/ cliente; o
  // que fica e o providerCache).
  // Dedupe: a chave do background e o titulo puro; a do
  // usuario e titulo|config. Ja computando em qualquer uma
  // das duas = nao agenda outro (opts.ignoreInflightKey e a
  // propria chave de quem esta agendando ao sair da fila sem
  // vaga — ele nao esta computando, so esperando). Jobs de
  // provider pendentes tambem sao compartilhados
  // (providerJobInflight), entao mesmo uma corrida residual
  // nao duplica upstream.
  function scheduleBackgroundRefresh(type, id, imdbId, season, episode, opts) {
    const key = type + ':' + id;
    const motivo = (opts && opts.motivo) || 'refresh';
    const now = Date.now();
    const jaComputando = inflight.has(key) ||
      [...inflight.keys()].some((k) => k.startsWith(key + '|') &&
        k !== (opts && opts.ignoreInflightKey));
    if (jaComputando) {
      logAmostrado('background-adiado',
        '[stream] ' + key + ': background adiado (' + motivo +
        '), titulo ja computando');
      return false;
    }
    // Deadline parcial (v0.9.127): jobs deste titulo ainda
    // rodando em background ja vao gravar o cache — refresh
    // agora so duplicaria upstream. Nao consome o cooldown:
    // quando o background assentar, o proximo pedido agenda.
    if (deadlineBackgroundTitles.has(key)) {
      logAmostrado('background-adiado',
        '[stream] ' + key + ': background adiado (' + motivo +
        '), jobs de deadline ainda rodando');
      return false;
    }
    if ((backgroundRefreshCooldown.get(key) || 0) > now) {
      logAmostrado('background-adiado',
        '[stream] ' + key + ': background adiado (' + motivo + '), cooldown');
      return false;
    }
    const cooldownUntil = now + BACKGROUND_REFRESH_COOLDOWN_MS;
    backgroundRefreshCooldown.set(key, cooldownUntil);
    logAmostrado('background-agendado',
      '[stream] ' + key + ': background agendado (' + motivo + ')');
    const promise = clientIpContext.run(
      { ipBucket: currentClientIpBucket(), config: kcConfig.DEFAULT_CONFIG },
      async () => {
      const vaga = await adquirirVagaLista(key, { background: true });
      if (!vaga.ok) {
        // Adiamento nao consome o cooldown (v0.9.129): o
        // proximo pedido do titulo pode reagendar na hora em
        // vez de esperar 2 min com o cache frio.
        if (backgroundRefreshCooldown.get(key) === cooldownUntil) {
          backgroundRefreshCooldown.delete(key);
        }
        console.log('[stream] ' + key + ': background sem vaga (' + motivo +
          ', ' + (vaga.motivo || 'sem-vaga') + ') fila=' + vaga.waitMs +
          'ms exec=0ms total=' + vaga.waitMs + 'ms streams=0');
        return { streams: [], cacheMaxAge: 60 };
      }
      const execStarted = Date.now();
      try {
        // Outro caminho ja completou o titulo enquanto este
        // background esperava vaga: nao recomputa.
        const pronto = inspectCachedList(type, id, imdbId, season, episode);
        if (pronto && pronto.completeFresh) {
          console.log('[stream] ' + key + ': background dispensado (' +
            motivo + ', cache fresco completo) fila=' + vaga.waitMs +
            'ms exec=0ms total=' + vaga.waitMs + 'ms streams=' +
            pronto.streams.length);
          return { streams: [], cacheMaxAge: 60 };
        }
        const result = await computeStreams(type, id, imdbId, season, episode);
        console.log('[stream] ' + key + ': background fila=' + vaga.waitMs +
          'ms exec=' + (Date.now() - execStarted) + 'ms total=' +
          (vaga.waitMs + (Date.now() - execStarted)) + 'ms streams=' +
          result.streams.length + ' (' + motivo + ')');
        return result;
      } catch (err) {
        console.error('[stream] ' + key + ': background falhou fila=' +
          vaga.waitMs + 'ms exec=' + (Date.now() - execStarted) + 'ms: ' +
          (err && err.message ? err.message : err));
        return { streams: [], cacheMaxAge: 60 };
      } finally {
        liberarVagaLista({ background: true });
      }
      });
    inflight.set(key, promise);
    promise.finally(() => {
      if (inflight.get(key) === promise) inflight.delete(key);
    }).catch(() => {});
    return true;
  }

  // Meta vencida refresca em background (v0.9.65), 1 por titulo,
  // sem bloquear a lista que ja tem info utilizavel.
  function scheduleMetaRefresh(type, imdbId) {
    const metaKey = type + ':' + imdbId;
    if (metaRefreshInflight.has(metaKey)) return;
    metaRefreshInflight.add(metaKey);
    (async () => {
      const controller = new AbortController();
      const deadline = setTimeout(() => controller.abort(), 16000);
      try {
        const info = await runWithSignal(controller.signal,
          () => resolveInfo(imdbId, type));
        if (info) cacheSet(metaCache, metaKey, { at: Date.now(), info }, META_CACHE_MAX);
      } catch (err) {
        console.error('[stream] ' + metaKey + ': refresh de meta falhou: ' +
          (err && err.message ? err.message : err));
      } finally {
        clearTimeout(deadline);
        controller.abort();
        metaRefreshInflight.delete(metaKey);
      }
    })().catch(() => {});
  }

  // v0.9.23: o trabalho de montar a lista mora em computeStreams; o
  // handler só valida o id e faz o dedupe de requisições simultâneas.
  async function computeStreams(type, id, imdbId, season, episode) {
    const mediaType = type === 'series' ? 'tv' : 'movie';
    const cacheKey = type + ':' + id;
    const started = Date.now();
    let tmdbId;
    let display;

    // Roda uma lista de jobs em paralelo, cada um com o teto de
    // PROVIDER_TIMEOUT_MS. Antes de rodar, consulta o cache por
    // provider (v0.9.23): acerto devolve as streams normalizadas sem
    // gastar banda buscando ficha/probe de novo. Sucesso cacheia com
    // o TTL do provider (vazio: EMPTY_TTL_MS). SWR (v0.9.65):
    // entrada vencida nao-vazia dentro da graca e o fallback do
    // refresh — vazio/erro nao apaga stream boa, so adia o retry.
    // Deadline parcial (v0.9.127): startJobs dispara todos os
    // jobs em paralelo como sempre, mas devolve as promises
    // p/ waitJobsWithDeadline decidir a resposta sem esperar
    // o mais lento. Job ainda pendente do mesmo provider+
    // titulo (ex.: background de uma lista parcial anterior)
    // e compartilhado, nunca redisparado.
    const startJobs = (jobs) => jobs.map((job) => {
      const pKey = job.name + ':' + cacheKey;
      const pendingJob = providerJobInflight.get(pKey);
      if (pendingJob) return pendingJob;
      const promise = (async () => {
      const ttl = PROVIDER_TTL_MS[job.name] || CACHE_TTL_MS;
      const hit = providerCache.get(pKey);
      const now = Date.now();
      if (hit && now - hit.at < hit.ttl) {
        logAmostrado('provider-cache',
          '[stream] ' + cacheKey + ' ' + job.name + ': cache (' + hit.streams.length + ' streams)');
        return { streams: hit.streams.slice(),
          provenEmpty: hit.empty === true && hit.streams.length === 0 };
      }
      const staleHit = (hit && hit.streams.length && now < (hit.staleUntil || 0))
        ? hit : null;
      if (staleHit && (staleHit.retryAfter || 0) > now) {
        logAmostrado('provider-stale',
          '[stream] ' + cacheKey + ' ' + job.name + ': stale preservado (' +
          staleHit.streams.length + ' streams, retry adiado)');
        return { streams: staleHit.streams.slice(), provenEmpty: false };
      }
      if (hit && !staleHit) providerCache.delete(pKey); // vencida sem graca: apaga
      const t0 = Date.now();
      // v0.9.29: deadline REAL do job. O sinal dispara no teto e o
      // fetchguard o combina a cada fetch do provider: quem estoura
      // morre de verdade em vez de seguir zumbi segurando memória
      // (o Promise.race sozinho não cancelava nada). O race fica
      // como rede p/ trava fora de fetch (parse/crypto), com folga
      // curta p/ o abort limpar antes.
      const jobTimeoutMs = PROVIDER_TIMEOUT_OVERRIDES_MS[job.name] || PROVIDER_TIMEOUT_MS;
      const controller = new AbortController();
      const deadline = setTimeout(() => {
        controller.abort(new Error('timeout de ' + jobTimeoutMs + 'ms'));
      }, jobTimeoutMs);
      try {
        const list = await withTimeout(
          runWithSignal(controller.signal, () => Promise.resolve().then(job.run)),
          jobTimeoutMs + 250, job.name);
        const arr = Array.isArray(list) ? list : [];
        // Log por provider amostrado (v0.9.120): positivo tambem
        // 1/min/provider — eram ~35 linhas/lista p/ o journal sob
        // pressao de disco; o resumo da lista continua sempre.
        if (arr.length) {
          logAmostrado('provider-ok-' + job.name,
            '[stream] ' + cacheKey + ' ' + job.name + (job.fresh ? ' (fresco)' : '') + ': ' + arr.length +
            ' streams em ' + (Date.now() - t0) + 'ms');
        } else {
          logAmostrado('provider-zero-' + job.name,
            '[stream] ' + cacheKey + ' ' + job.name + (job.fresh ? ' (fresco)' : '') +
            ': 0 streams em ' + (Date.now() - t0) + 'ms');
        }
        if (arr.length) siteStats.providerOkAt.set(job.name, Date.now());
        const normalized = arr.map((st) => toStremioStream(st, job.name, imdbId, display)).filter(Boolean);
        if (!normalized.length && staleHit) {
          // Refresh voltou vazio: preserva stale ate o fim da
          // graca e nao repete a busca a cada lista.
          staleHit.retryAfter = Date.now() + (PROVIDER_EMPTY_TTL_MS[job.name] || EMPTY_TTL_MS);
          logAmostrado('provider-stale',
            '[stream] ' + cacheKey + ' ' + job.name +
            ': refresh vazio, stale preservado (' + staleHit.streams.length + ' streams)');
          return { streams: staleHit.streams.slice(), provenEmpty: false };
        }
        const at = Date.now();
        cacheSet(providerCache, pKey, {
          at,
          streams: normalized,
          ttl: normalized.length ? ttl : (PROVIDER_EMPTY_TTL_MS[job.name] || EMPTY_TTL_MS),
          // Vazio conhecido: cobertura SWR por +45 min apos o
          // TTL (refresh revalida em background).
          empty: normalized.length === 0,
          staleUntil: normalized.length
            ? at + ttl + providerStaleGraceMs(job.name)
            : at + (PROVIDER_EMPTY_TTL_MS[job.name] || EMPTY_TTL_MS) + 45 * MIN,
        }, PROVIDER_CACHE_MAX);
        return { streams: normalized.slice(),
          provenEmpty: normalized.length === 0 };
      } catch (err) {
        logAmostrado('provider-erro-' + job.name,
          '[stream] ' + cacheKey + ' ' + job.name + (job.fresh ? ' (fresco)' : '') + ' falhou em ' + (Date.now() - t0) +
          'ms: ' + (err && err.message ? err.message : err), 'error');
        if (staleHit) {
          staleHit.retryAfter = Date.now() + ERROR_TTL_MS;
          logAmostrado('provider-stale',
            '[stream] ' + cacheKey + ' ' + job.name +
            ': stale preservado apos erro (' + staleHit.streams.length + ' streams)');
          return { streams: staleHit.streams.slice(), provenEmpty: false };
        }
        const at = Date.now();
        cacheSet(providerCache, pKey, {
          at, streams: [], ttl: ERROR_TTL_MS, staleUntil: at,
        }, PROVIDER_CACHE_MAX);
        return { streams: [], provenEmpty: false };
      } finally {
        clearTimeout(deadline);
        // Mata fetch/corpo que o provider deixou pendurado ao
        // devolver (probe que só olhou status/url, retry tardio).
        controller.abort();
      }
      })();
      providerJobInflight.set(pKey, promise);
      // Limpeza ao assentar (sucesso ou erro): o mapa so
      // segura job pendente, nunca resultado.
      promise.finally(() => {
        if (providerJobInflight.get(pKey) === promise) {
          providerJobInflight.delete(pKey);
        }
      }).catch(() => {});
      return promise;
    });

    // Cache de meta (24 h) antes do resolveInfo — guarda só o `info`,
    // nunca URLs de stream. No acerto, pula o Cinemeta (+TMDB).
    const metaKey = type + ':' + imdbId;
    const metaHit = metaCache.get(metaKey);
    let info;
    if (metaHit && Date.now() - metaHit.at < META_STALE_TTL_MS) {
      info = metaHit.info;
      const metaAge = Date.now() - metaHit.at;
      if (metaAge >= META_CACHE_TTL_MS) {
        // SWR de meta: usa a vencida e refresca sem bloquear.
        logAmostrado('meta-cache',
          '[stream] ' + cacheKey + ': meta stale em cache (tmdb=' +
          info.tmdbId + ', idade=' + Math.round(metaAge / 60000) + 'min)');
        scheduleMetaRefresh(type, imdbId);
      } else {
        logAmostrado('meta-cache',
          '[stream] ' + cacheKey + ': meta em cache (tmdb=' + info.tmdbId + ')');
      }
    } else {
      const metaController = new AbortController();
      const metaDeadline = setTimeout(() => metaController.abort(), 16000);
      try {
        info = await runWithSignal(metaController.signal, () => resolveInfo(imdbId, type));
      } catch (err) {
        console.error('[stream] ' + cacheKey + ': meta falhou: ' + (err && err.message ? err.message : err));
        return { streams: [], cacheMaxAge: 60 };
      } finally {
        clearTimeout(metaDeadline);
        metaController.abort();
      }
      cacheSet(metaCache, metaKey, { at: Date.now(), info }, META_CACHE_MAX);
    }
    tmdbId = info.tmdbId;
    // Titulo repetido em varredura de episodios: amostrado por
    // serie (1/min + resumo), nao 1 linha por episodio.
    logAmostrado('titulo-' + imdbId,
      '[stream] ' + cacheKey + ': tmdb=' + tmdbId + ' titulo="' + info.title +
      '" ano=' + info.year + ' fonte=' + info.source);

    // O que o formatador de streams precisa (ver lib/streams.js).
    display = {
      title: info.title,
      year: info.year,
      type: type,
      season: season,
      episode: episode,
      originalLanguage: info.originalLanguage || null,
    };

    // Providers de URL estável (TTL padrão de 30 min no cache por
    // provider) + "frescos" (TTL curto por provider — PROVIDER_TTL_MS).
    // UMA leva só em paralelo, como desde a v0.9.3.
    const cacheJobs = [
      { name: 'MovieBox', run: () => moviebox.getStreams(tmdbId, mediaType, season, episode, info) },
      { name: 'PrimeFlix', run: () => primeflix.getStreams(tmdbId, mediaType, season, episode, info) },
      { name: 'BRFlix', run: () => brflix.getStreams(tmdbId, mediaType, season, episode, info) },
      { name: 'CineAgora', run: () => cineagora.getStreams(tmdbId, mediaType, season, episode, info) },
      { name: 'EmbedMovies', run: () => embedmovies.getStreams(tmdbId, mediaType, season, episode, info) },
      { name: 'RedeFlix', run: () => redeflix.getStreams(tmdbId, mediaType, season, episode, info) },
      { name: 'PobreFlixDirect', run: () => pobreflixdirect.getStreams(tmdbId, mediaType, season, episode, info) },
    ].filter((job) => !DISABLED_PROVIDERS.has(job.name));

    // Gates por tipo/idioma (v0.9.48 banda; v0.9.65 CPU): a
    // aplicabilidade filtra os jobs no fim (provider de nicho
    // fora da categoria nem entra/cacheia). O gate() interno
    // fica como segunda barreira dos providers ja gated.
    const lang = info.originalLanguage || null;
    const applicable = new Set(applicableProviderNames(type, lang));
    const gate = (langs, fn) => () =>
      (!lang || langs.includes(lang)) ? fn() : Promise.resolve([]);
    const makeFreshJobs = () => [
      { name: 'WatchPlay', fresh: true, run: () => watchplay.getStreams(tmdbId, mediaType, season, episode) },
      { name: 'FSHD', fresh: true, run: () => fshd.getStreams(tmdbId, mediaType, season, episode, { imdbId }) },
      { name: 'FilmeFlix', fresh: true, run: () => filmeflix.getStreams(tmdbId, mediaType, season, episode, { title: display.title, year: display.year, imdbId }) },
      { name: 'Pomfy', fresh: true, run: () => pomfy.getStreams(tmdbId, mediaType, season, episode, { title: display.title, originalTitle: info.originalTitle, originalLanguage: info.originalLanguage, year: display.year, imdbId }) },
      { name: 'TopFlix', fresh: true, run: () => topflix.getStreams(tmdbId, mediaType, season, episode, { title: display.title, year: display.year, imdbId }) },
      { name: 'TopFilmes', fresh: true, run: () => topfilmes.getStreams(tmdbId, mediaType, season, episode, { title: display.title, year: display.year, imdbId }) },
      { name: 'Seudorama', fresh: true, run: gate(['ko', 'zh', 'ja', 'th'], () => seudorama.getStreams(tmdbId, mediaType, season, episode)) },
      { name: 'DoramaOnline', fresh: true, run: gate(['ko', 'zh', 'ja', 'th'], () => doramasonline.getStreams(tmdbId, mediaType, season, episode, { title: display.title, year: display.year, imdbId })) },
      { name: 'Kairou', fresh: true, run: () => kairou.getStreams(tmdbId, mediaType, season, episode, { title: display.title }) },
      { name: 'HypeFlixVIP', fresh: true, run: () => hypeflixvip.getStreams(tmdbId, mediaType, season, episode, { title: display.title, originalTitle: info.originalTitle, originalLanguage: info.originalLanguage, year: display.year, imdbId }) },
      { name: 'RedeCanaisBuilders', fresh: true, run: () => redecanaisbuilders.getStreams(tmdbId, mediaType, season, episode, { title: display.title, originalTitle: info.originalTitle, originalLanguage: info.originalLanguage, year: display.year, imdbId }) },
      { name: 'Streamberry', fresh: true, run: () => streamberry.getStreams(tmdbId, mediaType, season, episode, { title: display.title, originalTitle: info.originalTitle, originalLanguage: info.originalLanguage, year: display.year, imdbId }) },
      { name: 'Cinegratis', fresh: true, run: () => cinegratis.getStreams(tmdbId, mediaType, season, episode, { title: display.title, year: display.year, imdbId }) },
      { name: 'MegaFilmesHD50', fresh: true, run: () => megafilmeshd50.getStreams(tmdbId, mediaType, season, episode, { title: display.title, originalTitle: info.originalTitle, originalLanguage: info.originalLanguage, year: display.year, imdbId }) },
      { name: 'MegaEmbed', fresh: true, run: () => megaembed.getStreams(tmdbId, mediaType, season, episode, { title: display.title, year: display.year, imdbId }) },
      { name: 'CNVS', fresh: true, run: () => cnvs.getStreams(tmdbId, mediaType, season, episode, { imdbId }) },
      // OnePlayer (v0.9.21): MP4 direto dublado resolvido pela página do
      // player a cada request (segmento do caminho pode rotacionar).
      { name: 'OnePlayer', fresh: true, run: () => oneplayer.getStreams(tmdbId, mediaType, season, episode, { imdbId }) },
      // Seekee (v0.9.22): busca assinada -> ficha Cuevana -> HLS direto
      // dublado/legendado PT, resolvido fresco por request.
      { name: 'Seekee', fresh: true, run: () => seekee.getStreams(tmdbId, mediaType, season, episode, { title: display.title, year: display.year, imdbId }) },
      // Carnaval (v0.9.24): film-api do CarnavalFlicks -> HLS direto
      // dublado PT ate 1080p; excecao aprovada pelo Davi (ver provider).
      { name: 'Carnaval', fresh: true, run: () => carnaval.getStreams(tmdbId, mediaType, season, episode, { title: display.title, year: display.year, imdbId }) },
      // VisionCine (v0.9.26): DLE por IMDb ID -> brstream 720p
      // Dublado, filmes + séries.
      { name: 'VisionCine', fresh: true, run: () => visioncine.getStreams(tmdbId, mediaType, season, episode, { title: display.title, year: display.year, imdbId }) },
      // frameXTV (v0.9.26): API por TMDB id, HLS ate 1080p, audio
      // Original EN (excecao do Davi), legenda PT quando a API traz.
      { name: 'frameXTV', fresh: true, run: () => framextv.getStreams(tmdbId, mediaType, season, episode, { title: display.title, year: display.year, imdbId }) },
      // PtFilmes (v0.9.30): DLE busca por título -> /json HLS direto
      // Dublado/Leg 720p (resolução real do segmento; go do Davi 2026-12-13).
      { name: 'PtFilmes', fresh: true, run: () => ptfilmes.getStreams(tmdbId, mediaType, season, episode, { title: display.title, originalTitle: info.originalTitle, year: display.year, imdbId }) },
      // GoodVideos (v0.9.32): API do GIFaço -> HLS direto 720p
      // Dublado + Legendado (áudio original); exceção aprovada
      // pelo Davi (ver provider). 18º ativo na Render.
      { name: 'GoodVideos', fresh: true, run: () => goodvideos.getStreams(tmdbId, mediaType, season, episode, { title: display.title, originalTitle: info.originalTitle, year: display.year, imdbId }) },
      // ZappTV (v0.9.33): sessão guest -> HLS direto Dublado +
      // Legendado c/ legenda PT .vtt; exceção aprovada (ver provider).
      // 19º ativo na Render.
      { name: 'ZappTV', fresh: true, run: () => zapptv.getStreams(tmdbId, mediaType, season, episode, { title: display.title, originalTitle: info.originalTitle, originalLanguage: info.originalLanguage, year: display.year, imdbId }) },
      // AnimesOnline (v0.9.43): anime PT dublado/legendado MP4
      // direto; só roda p/ idioma original japonês (ver provider).
      { name: 'AnimesOnline', fresh: true, run: () => animesonline.getStreams(tmdbId, mediaType, season, episode, { title: display.title, originalTitle: info.originalTitle, originalLanguage: info.originalLanguage, year: display.year, imdbId }) },
      // Otakulogia + Animy (v0.9.44): anime PT dub+leg MP4 direto,
      // cobertura 10/12 + probe Render (2026-12-14); só japonês.
      { name: 'Otakulogia', fresh: true, run: () => otakulogia.getStreams(tmdbId, mediaType, season, episode, { title: display.title, originalTitle: info.originalTitle, originalLanguage: info.originalLanguage, year: display.year, imdbId }) },
      { name: 'Animy', fresh: true, run: () => animy.getStreams(tmdbId, mediaType, season, episode, { title: display.title, originalTitle: info.originalTitle, originalLanguage: info.originalLanguage, year: display.year, imdbId }) },
      // NovelasFlix (v0.9.46): novelas BR/mexicanas via novelascdn
      // (família FSHD, TMDB direto, capítulo=episódio); só série.
      { name: 'NovelasFlix', fresh: true, run: gate(['pt', 'es'], () => novelasflix.getStreams(tmdbId, mediaType, season, episode, { imdbId })) },
      // ZAYRO (v0.9.47): catálogo Next.js -> MP4 Wasabi 1080p
      // filme / 720p episódio, dub+leg; 412 Turnstile sem bypass.
      { name: 'ZAYRO', fresh: true, run: () => zayro.getStreams(tmdbId, mediaType, season, episode, { title: display.title, originalTitle: info.originalTitle, originalLanguage: info.originalLanguage, year: display.year, imdbId }) },
      // LikePlay (v0.9.50): índice público 30.676 títulos ->
      // MP4 direto dub+leg, sem qualidade declarada.
      { name: 'LikePlay', fresh: true, run: () => likeplay.getStreams(tmdbId, mediaType, season, episode, { title: display.title, originalTitle: info.originalTitle, originalLanguage: info.originalLanguage, year: display.year, imdbId }) },
      // AnimeZeY (v0.9.52): índice Drive/Workers, MKV direto até
      // 2160p dual, casamento título/ano/SxxExx rigoroso.
      { name: 'AnimeZeY', fresh: true, run: () => animezey.getStreams(tmdbId, mediaType, season, episode, { title: display.title, originalTitle: info.originalTitle, originalLanguage: info.originalLanguage, year: display.year, imdbId }) },
      // Homura (v0.9.60): anime+dorama dub+leg (qualidade
      // medida por episodio desde v0.9.61), indice
      // singleton; gate ja/ko/zh/th (dorama junto).
      { name: 'Homura', fresh: true, run: gate(['ja', 'ko', 'zh', 'th'], () => homura.getStreams(tmdbId, mediaType, season, episode, { title: display.title, originalTitle: info.originalTitle, originalLanguage: info.originalLanguage, year: display.year, imdbId })) },
      // BetterAnime (v0.9.60): anime 720p dub+leg via Blogspot/
      // googlevideo; so japones.
      { name: 'BetterAnime', fresh: true, run: gate(['ja'], () => betteranime.getStreams(tmdbId, mediaType, season, episode, { title: display.title, originalTitle: info.originalTitle, originalLanguage: info.originalLanguage, year: display.year, imdbId })) },
      // AnimesFHD (v0.9.70): anime dub+leg 720p medido via API
      // JSON sem login; fonte validada c/ fallback (s5 502).
      { name: 'AnimesFHD', fresh: true, run: gate(['ja'], () => animesfhd.getStreams(tmdbId, mediaType, season, episode, { title: display.title, originalTitle: info.originalTitle, originalLanguage: info.originalLanguage, year: display.year, imdbId })) },
      // SeeYou (v0.9.74): catalogo PT por TMDB id (filme/serie/
      // anime/dorama/novela), MP4 direto validado, sem qualidade.
      { name: 'SeeYou', fresh: true, run: () => seeyou.getStreams(tmdbId, mediaType, season, episode, { title: display.title, originalTitle: info.originalTitle, originalLanguage: info.originalLanguage, year: display.year, imdbId }) },
      // SuperAnimes (v0.9.74): anime dub+leg MP4 direto, gate ja.
      { name: 'SuperAnimes', fresh: true, run: gate(['ja'], () => superanimes.getStreams(tmdbId, mediaType, season, episode, { title: display.title, originalTitle: info.originalTitle, originalLanguage: info.originalLanguage, year: display.year, imdbId })) },
      // AniBunker (2026-12-20, sem bump): anime so legendado
      // MP4 direto url_hd (IP BR destravou; gate ja, breaker
      // 403 CF 2 h, qualidade medida — providers/anibunker.js).
      { name: 'AniBunker', fresh: true, run: gate(['ja'], () => anibunker.getStreams(tmdbId, mediaType, season, episode, { title: display.title, originalTitle: info.originalTitle, originalLanguage: info.originalLanguage, year: display.year, imdbId })) },
      // Anikoto (v0.9.97): anime sub/dub, legenda PT-BR parcial,
      // midia Referer-gated (padrao NovelasFlix, go Davi).
      { name: 'Anikoto', fresh: true, run: gate(['ja'], () => anikoto.getStreams(tmdbId, mediaType, season, episode, { title: display.title, originalTitle: info.originalTitle, originalLanguage: info.originalLanguage, year: display.year, imdbId })) },
      // Vizer (v0.9.76): TMDB direto dub 720p cross-IP; leg so
      // com legenda PT provada.
      { name: 'Vizer', fresh: true, run: () => vizer.getStreams(tmdbId, mediaType, season, episode, { title: display.title, originalTitle: info.originalTitle, originalLanguage: info.originalLanguage, year: display.year, imdbId }) },
      // Overflix (v0.9.76): busca videobox, ficha confere TMDB
      // id, so Byse (lib/byse) dub/leg pela etiqueta do site.
      { name: 'Overflix', fresh: true, run: () => overflix.getStreams(tmdbId, mediaType, season, episode, { title: display.title, originalTitle: info.originalTitle, originalLanguage: info.originalLanguage, year: display.year, imdbId }) },
      // Lemovie (v0.9.76): EN PT-parcial, gate audio/legenda PT
      // provados; s2+s3 paralelo c/ breaker.
      { name: 'Lemovie', fresh: true, run: () => lemovie.getStreams(tmdbId, mediaType, season, episode, { title: display.title, originalTitle: info.originalTitle, originalLanguage: info.originalLanguage, year: display.year, imdbId }) },
      // VidRift (v0.9.76): EN PT-parcial, gate idem; dublado so
      // com faixa PT no master.
      { name: 'VidRift', fresh: true, run: () => vidrift.getStreams(tmdbId, mediaType, season, episode, { title: display.title, originalTitle: info.originalTitle, originalLanguage: info.originalLanguage, year: display.year, imdbId }) },
      // PowerSinema (v0.9.94): filmes direto por IMDb, dual
      // tr/en (+pt em alguns), sem gate de idioma.
      { name: 'PowerSinema', fresh: true, run: () => powersinema.getStreams(tmdbId, mediaType, season, episode, { title: display.title, originalTitle: info.originalTitle, originalLanguage: info.originalLanguage, year: display.year, imdbId }) },
      // Punkflix (v0.9.99): filme/serie direto por TMDB, Original
      // ate 2160p, midia Referer-gated (padrao Apatita/NovelasFlix).
      { name: 'Punkflix', fresh: true, run: () => punkflix.getStreams(tmdbId, mediaType, season, episode, { title: display.title, originalTitle: info.originalTitle, originalLanguage: info.originalLanguage, year: display.year, imdbId }) },
      // VidBolt (v0.9.102): embed->token runtime->resolve,
      // midia Referer-gated, PT ocasional + 4K Legendado.
      { name: 'VidBolt', fresh: true, run: () => vidbolt.getStreams(tmdbId, mediaType, season, episode, { title: display.title, originalTitle: info.originalTitle, originalLanguage: info.originalLanguage, year: display.year, imdbId }) },
      // Netcine (v0.9.108): app guest UA forcado, ficha confere
      // IMDb, DUB/LEG PT, proxyHeaders UA (play Davi provou).
      { name: 'Netcine', fresh: true, run: () => netcine.getStreams(tmdbId, mediaType, season, episode, { title: display.title, originalTitle: info.originalTitle, originalLanguage: info.originalLanguage, year: display.year, imdbId }) },
      // AnimeFire (v0.9.109): anime dub/leg PT, HLS direto sem
      // Referer, geo BR (VPS resolve, fora do BR 403 no play).
      { name: 'AnimeFire', fresh: true, run: gate(['ja'], () => animefire.getStreams(tmdbId, mediaType, season, episode, { title: display.title, originalTitle: info.originalTitle, originalLanguage: info.originalLanguage, year: display.year, imdbId })) },
      // AnimesDigital (v0.9.121): anime dub/leg PT, HLS Referer
      // raiz (padrao Apatita), qualidade medida SPS/RESOLUTION.
      { name: 'AnimesDigital', fresh: true, run: gate(['ja'], () => animesdigital.getStreams(tmdbId, mediaType, season, episode, { title: display.title, originalTitle: info.originalTitle, originalLanguage: info.originalLanguage, year: display.year, imdbId })) },
    ].filter((job) => !DISABLED_PROVIDERS.has(job.name) && applicable.has(job.name));
    const jobs = cacheJobs.filter((job) => applicable.has(job.name))
      .concat(makeFreshJobs());
    logAmostrado('providers-aplicaveis',
      '[stream] ' + cacheKey + ': ' + jobs.length +
      ' providers aplicaveis (tipo=' + type + ' idioma=' + (lang || '?') + ')');
    // Deadline parcial (v0.9.127): todos os jobs comecam
    // agora, em paralelo; a resposta espera so ate o
    // deadline (ver waitJobsWithDeadline). Quem chama libera
    // a vaga do semaforo ao receber o parcial — e isso que
    // sobe a capacidade. Vale tambem p/ o refresh SWR em
    // background, que passa por aqui: ele solta a vaga de
    // background mais cedo, os jobs terminam e cacheiam, e o
    // cooldown existente impede virar loop de refresh.
    const jobPromises = startJobs(jobs);
    const outcome = await waitJobsWithDeadline(
      jobPromises, LIST_DEADLINE_MS, LIST_HARD_DEADLINE_MS);
    const allResults = outcome.results;
    const flat = allResults.flatMap((r) => r.streams);
    if (!outcome.complete) {
      // Jobs restantes continuam em background sem cancelar:
      // cada um grava o cache por provider ao terminar e a
      // reabertura pega a lista completa. O registro
      // anti-enumeracao so acontece com o resultado completo
      // (totais reais) — parcial nunca conta como vazio
      // provado.
      const background = Promise.allSettled(jobPromises)
        .then((settled) => {
          if (type !== 'series') return;
          const full = settled.map((s) => (s.status === 'fulfilled'
            && s.value && Array.isArray(s.value.streams))
            ? s.value : { streams: [], provenEmpty: false });
          recordSeriesOutcome({
            imdbId, season, episode, lang,
            totalStreams: full.reduce((n, r) => n + r.streams.length, 0),
            applicableCount: jobs.length,
            provenEmptyCount: full.filter((r) => r.provenEmpty).length,
          });
        }).catch(() => {});
      let bgSet = deadlineBackgroundTitles.get(cacheKey);
      if (!bgSet) {
        bgSet = new Set();
        deadlineBackgroundTitles.set(cacheKey, bgSet);
      }
      bgSet.add(background);
      background.finally(() => {
        bgSet.delete(background);
        if (!bgSet.size &&
            deadlineBackgroundTitles.get(cacheKey) === bgSet) {
          deadlineBackgroundTitles.delete(cacheKey);
        }
      }).catch(() => {});
      // 1 linha de log por lista parcial: vai no label do
      // resumo que finalizeStreams ja emite sempre.
      const label = (outcome.kind === 'hard-deadline'
        ? 'deadline teto ' + Math.round(LIST_HARD_DEADLINE_MS / 1000) +
          's sem stream'
        : 'deadline parcial ' + Math.round(LIST_DEADLINE_MS / 1000) + 's') +
        ' prontos=' + outcome.readyCount + '/' + jobs.length +
        ' pendentes=' + outcome.pendingCount +
        ' streams=' + flat.length;
      // cacheMaxAge curto p/ o cliente re-perguntar e pegar
      // o que o background cacheou; teto sem stream = 60 s.
      return finalizeStreams(flat, display, cacheKey, started, {
        cacheMaxAge: outcome.kind === 'hard-deadline' ? 60 : 30,
        label,
      });
    }
    // Anti-enumeracao (v0.9.66): alimenta o cache negativo da
    // serie com o desfecho provado deste episodio.
    if (type === 'series') {
      recordSeriesOutcome({
        imdbId, season, episode, lang,
        totalStreams: flat.length,
        applicableCount: jobs.length,
        provenEmptyCount: allResults.filter((r) => r.provenEmpty).length,
      });
    }
    // cacheMaxAge dinamico (v0.9.65): ate 480 s, limitado pelo
    // fim da graca da stream nao-vazia mais curta (WatchPlay
    // assinatura 10 min); lista so com card Discord = 120 s.
    let cacheMaxAge = flat.length ? 480 : 120;
    if (flat.length) {
      const now = Date.now();
      let minRemainingMs = Infinity;
      for (const name of applicable) {
        const hit = providerCache.get(name + ':' + cacheKey);
        if (hit && hit.streams.length) {
          const remaining = (hit.staleUntil || (hit.at + hit.ttl)) - now;
          if (remaining < minRemainingMs) minRemainingMs = remaining;
        }
      }
      if (Number.isFinite(minRemainingMs)) {
        cacheMaxAge = Math.max(60, Math.min(480,
          Math.floor(minRemainingMs / 1000)));
      }
    }
    return finalizeStreams(flat, display, cacheKey, started, { cacheMaxAge });
  }

  // Resolução da lista compartilhada entre os handlers stream e
  // subtitles (v0.9.39): valida o id, faz o dedupe de requisições
  // simultâneas (v0.9.23) e respeita o semáforo de listas. Devolve
  // null p/ id/tipo inválido.
  async function resolveStreamsList(type, id, opts) {
    const m = /^(tt\d+)(?::(\d+):(\d+))?$/.exec(String(id || ''));
    if (!m || (type !== 'movie' && type !== 'series')) return null;
    const imdbId = m[1];
    const season = m[2] ? parseInt(m[2], 10) : undefined;
    const episode = m[3] ? parseInt(m[3], 10) : undefined;
    const key = type + ':' + id;
    // Anti-enumeracao (v0.9.66): serie com zero total repetido
    // responde vazio cacheado na hora — sem fila, meta ou rede.
    // So arma apos 6 episodios distintos provados vazios e
    // desarma se qualquer provider achar stream na serie.
    if (type === 'series' && season != null && episode != null &&
        seriesNegativeBlocked(imdbId)) {
      const metaHit = metaCache.get(type + ':' + imdbId);
      const info = metaHit && metaHit.info;
      return finalizeStreams([], {
        title: info ? info.title : imdbId,
        year: info ? info.year : undefined,
        type, season, episode,
        originalLanguage: info ? (info.originalLanguage || null) : null,
      }, key, Date.now(), {
        cacheMaxAge: 1800, label: 'anti-enumeracao: vazio cacheado',
        sampleLog: 'anti-enumeracao-' + imdbId,
      });
    }
    // SWR/fast-path (v0.9.65, amplia o fast-path v0.9.63):
    // cache fresco completo ou stale com cobertura serve na
    // hora, sem vaga/rede/parse; stale agenda 1 refresh em
    // background. Vem ANTES do dedupe: quem tem stale nao
    // espera o refresh de outro pedido terminar.
    const cached = inspectCachedList(type, id, imdbId, season, episode);
    if (cached) {
      const label = cached.completeFresh ? 'cache fresco completo'
        : (cached.stale > 0 ? 'SWR stale' : 'cache parcial sob carga');
      logAmostrado('cache-serve',
        '[stream] ' + key + ': ' + label + ' (' +
        cached.usable + '/' + cached.applicable + ' providers, ' +
        cached.fresh + ' frescos, ' + cached.stale + ' stale' +
        (cached.oldestStaleAgeMs
          ? ', stale mais velho=' + Math.round(cached.oldestStaleAgeMs / 1000) + 's' : '') +
        ', fila=0ms exec=0ms total=0ms streams=' + cached.streams.length + ')');
      if (cached.needsRefresh) {
        scheduleBackgroundRefresh(type, id, imdbId, season, episode);
      }
      return finalizeStreams(cached.streams, cached.display, key, Date.now(), {
        cacheMaxAge: cached.cacheMaxAge, label,
      });
    }
    const inflightKey = key + '|' + currentConfig().key;
    const pending = inflight.get(inflightKey);
    if (pending) {
      console.log('[stream] ' + key + ': dedupe (aguardando requisição em andamento)');
      return pending;
    }
    // Parcial imediato (v0.9.129): fila de usuarios longa o
    // bastante p/ a espera estourar o corte de 12 s e parcial
    // de cache utilizavel = responde na hora + background,
    // sem ocupar lugar na fila. Fila curta nao entra aqui:
    // o pedido pode pegar vaga e voltar completo.
    const filaUsuarios = filaListas.filter((x) => !x.background).length;
    if (filaUsuarios >= FILA_USUARIOS_PARCIAL_IMEDIATO) {
      const parcial = inspectCachedList(type, id, imdbId, season, episode,
        { forcePartial: true });
      if (parcial) {
        const background = parcial.needsRefresh
          ? scheduleBackgroundRefresh(type, id, imdbId, season, episode,
            { motivo: 'parcial-imediato' })
          : false;
        const result = finalizeStreams(parcial.streams, parcial.display,
          key, Date.now(), { cacheMaxAge: 30,
            label: 'parcial imediato fila longa',
            sampleLog: 'parcial-imediato-total' });
        console.log('[stream] ' + key + ': parcial imediato fila=0ms ' +
          'exec=0ms total=0ms streams=' + result.streams.length +
          ' parcial=' + parcial.streams.length + ' streams (' +
          parcial.usable + '/' + parcial.applicable + ' providers) ' +
          'filaUsuarios=' + filaUsuarios + ' background=' +
          (background ? 'agendado' : 'adiado'));
        return result;
      }
    }
    const promise = (async () => {
      const vaga = await adquirirVagaLista(key, opts);
      if (!vaga.ok) {
        // Sem vaga (v0.9.129): parcial de cache qualquer com
        // stream + background; sem parcial, vazia rapida COM
        // computacao em background — a reabertura pega cache
        // em vez de recomecar do zero. cacheMaxAge curto
        // (30 s, como o parcial de deadline) p/ o cliente
        // re-perguntar depois que o background gravar.
        const parcial = inspectCachedList(type, id, imdbId, season, episode,
          { forcePartial: true });
        if (parcial) {
          const background = parcial.needsRefresh
            ? scheduleBackgroundRefresh(type, id, imdbId, season, episode,
              { motivo: 'sem-vaga', ignoreInflightKey: inflightKey })
            : false;
          const result = finalizeStreams(parcial.streams, parcial.display,
            key, Date.now(), { cacheMaxAge: 30, label: 'parcial sem vaga' });
          console.log('[stream] ' + key + ': sem vaga (' +
            (vaga.motivo || 'sem-vaga') + ') fila=' + vaga.waitMs +
            'ms exec=0ms total=' + vaga.waitMs + 'ms streams=' +
            result.streams.length + ' parcial=' + parcial.streams.length +
            ' streams (' + parcial.usable + '/' + parcial.applicable +
            ' providers) background=' + (background ? 'agendado' : 'adiado'));
          return result;
        }
        const background = scheduleBackgroundRefresh(type, id, imdbId,
          season, episode,
          { motivo: 'sem-vaga-sem-cache', ignoreInflightKey: inflightKey });
        console.log('[stream] ' + key + ': sem vaga (' +
          (vaga.motivo || 'sem-vaga') + ') fila=' + vaga.waitMs +
          'ms exec=0ms total=' + vaga.waitMs + 'ms streams=0 background=' +
          (background ? 'agendado' : 'adiado'));
        return { streams: [], cacheMaxAge: 30 };
      }
      const execStarted = Date.now();
      try {
        const result = await computeStreams(type, id, imdbId, season, episode);
        const execMs = Date.now() - execStarted;
        console.log('[stream] ' + key + ': fila=' + vaga.waitMs +
          'ms exec=' + execMs + 'ms total=' + (vaga.waitMs + execMs) +
          'ms streams=' + result.streams.length);
        return result;
      } finally {
        liberarVagaLista({ ipBucket: vaga.ipBucket });
      }
    })();
    inflight.set(inflightKey, promise);
    try {
      return await promise;
    } finally {
      if (inflight.get(inflightKey) === promise) inflight.delete(inflightKey);
    }
  }

  // ---- TV ao vivo (v0.9.41) ----
  // Canais do ZappTV (todos, go do Davi em 2026-12-14). Lista com
  // cache de 12 h e stale em erro; EPG por canal com cache de
  // 30 min e teto de entradas (instância já morreu por >512 MB —
  // nada de EPG dos 460). Stream resolve fresco por play: linhas
  // diretas validadas, https preferido, zero vídeo pelo servidor.
  const TV_LIST_TTL_MS = 12 * 60 * 60 * 1000;
  const TV_EPG_TTL_MS = 60 * 60 * 1000; // v0.9.57 banda
  const TV_EPG_CACHE_MAX = 200;
  const TV_PAGE_SIZE = 100;
  let tvListCache = null;
  let tvListPromise = null;
  const tvEpgCache = new Map();

  async function withDeadline(ms, fn) {
    const controller = new AbortController();
    const deadline = setTimeout(() => controller.abort(), ms);
    try {
      return await runWithSignal(controller.signal, fn);
    } finally {
      clearTimeout(deadline);
      controller.abort();
    }
  }

  // https provado nos hosts de logo (2026-12-14), exceto cxtv
  // (403 da VM) — lá mantém o http original, pode carregar no
  // celular.
  const tvLogo = (logo) => {
    const url = String(logo || '');
    if (!url) return undefined;
    if (url.startsWith('http://') && !url.startsWith('http://www.cxtv.com.br/')) {
      return 'https://' + url.slice('http://'.length);
    }
    return url;
  };
  const normalizeText = (s) => String(s || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const tvTime = (epoch) => new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo',
  }).format(new Date(epoch * 1000));

  async function getTvChannels() {
    if (tvListCache && Date.now() - tvListCache.at < TV_LIST_TTL_MS) return tvListCache;
    if (!tvListPromise) {
      tvListPromise = (async () => {
        // ZappTV + multicanais (v0.9.71) em paralelo; uma fonte
        // fora nao derruba a outra.
        const [zapp, mc] = await Promise.allSettled([
          withDeadline(20000, () => zapptv.getLiveChannels()),
          withDeadline(20000, () => multicanais.getChannels()),
        ]);
        if (zapp.status === 'rejected' && mc.status === 'rejected') {
          throw zapp.reason;
        }
        const categories = zapp.status === 'fulfilled' ? zapp.value.categories : [];
        const channels = zapp.status === 'fulfilled' ? zapp.value.channels : [];
        // Dedupe por nome normalizado: canal nos dois vira um
        // meta so, com a linha do multicanais como alternativa
        // no play (mcSlug). So-multicanais entra com id mc-<slug>.
        const chaveCanal = (nome) => normalizeText(nome)
          .replace(/[^a-z0-9]/g, '').replace(/hd$/, '');
        const porNome = new Map(channels.map((c) => [chaveCanal(c.name), c]));
        let mcNovos = 0;
        let mcFundidos = 0;
        if (mc.status === 'fulfilled') {
          for (const c of mc.value) {
            const existente = porNome.get(chaveCanal(c.name));
            if (existente) {
              if (!existente.mcSlug) existente.mcSlug = c.slug;
              for (const cat of c.categories) {
                if (!existente.categories.includes(cat)) existente.categories.push(cat);
              }
              mcFundidos += 1;
            } else {
              const novo = {
                id: 'mc-' + c.slug, name: c.name, logo: c.logo,
                number: null, categories: c.categories, mcSlug: c.slug,
              };
              channels.push(novo);
              porNome.set(chaveCanal(c.name), novo);
              mcNovos += 1;
            }
          }
        } else {
          console.error('[tv] multicanais lista falhou: ' +
            (mc.reason && mc.reason.message ? mc.reason.message : mc.reason));
        }
        // Ordem de guia de TV: número do canal, depois nome.
        channels.sort((a, b) =>
          ((a.number || 99999) - (b.number || 99999)) ||
          a.name.localeCompare(b.name, 'pt-BR'));
        tvListCache = {
          at: Date.now(), categories, channels,
          byId: new Map(channels.map((c) => [String(c.id), c])),
        };
        siteStats.canaisTv = channels.length;
        console.log('[tv] lista atualizada: ' + channels.length + ' canais, ' +
          categories.length + ' categorias (multicanais: +' + mcNovos +
          ' novos, ' + mcFundidos + ' fundidos)');
        return tvListCache;
      })().finally(() => { tvListPromise = null; });
    }
    try {
      return await tvListPromise;
    } catch (err) {
      console.error('[tv] lista falhou: ' + (err && err.message ? err.message : err));
      if (tvListCache) return tvListCache; // stale melhor que vazio
      throw err;
    }
  }

  async function getTvEpg(channelId) {
    const hit = tvEpgCache.get(channelId);
    if (hit && Date.now() - hit.at < TV_EPG_TTL_MS) return hit.programs;
    try {
      const programs = await withDeadline(10000, () => zapptv.getLiveEpg(channelId));
      cacheSet(tvEpgCache, channelId, { at: Date.now(), programs }, TV_EPG_CACHE_MAX);
      return programs;
    } catch (err) {
      console.error('[tv] epg ' + channelId + ' falhou: ' +
        (err && err.message ? err.message : err));
      return hit ? hit.programs : [];
    }
  }

  const tvMetaPreview = (ch) => ({
    id: 'kc-tv:' + ch.id,
    type: 'tv',
    name: ch.name,
    poster: tvLogo(ch.logo),
    posterShape: 'landscape',
    genres: ch.categories,
    description: ch.categories.join(' · '),
  });

  builder.defineCatalogHandler(async ({ type, id, extra }) => {
    if (type !== 'tv' || (id !== 'kingcine-tv' &&
        id !== 'kingcine-tv-estado' && !TV_CATALOGOS[id])) return { metas: [] };
    // Catalogo desativado na config (v0.9.137 rows=/legado
    // tv=): rota responde vazio limpo, igual ao manifest sem
    // a fileira. Estado so com uf e algum catalogo ligado.
    if (!kcConfig.catalogEnabled(currentConfig(), id)) {
      return { metas: [] };
    }
    try {
      const { channels } = await getTvChannels();
      let list = channels;
      const genre = extra && extra.genre;
      const search = extra && extra.search;
      const internas = TV_CATALOGOS[id] ? TV_CATALOGOS[id].internas
        : (genre ? (TV_GENERO_INTERNO[genre] || [genre]) : null);
      if (internas) list = list.filter((c) =>
        c.categories.some((cat) => internas.includes(cat)));
      if (id === 'kingcine-tv-estado') {
        const uf = currentConfig().uf;
        const nomeEstado = uf ? kcConfig.ESTADOS[uf] : null;
        if (!nomeEstado) return { metas: [] };
        const alvoNome = normalizeText(nomeEstado);
        const alvoUf = new RegExp('\\b' + uf + '\\b', 'i');
        list = list.filter((c) => normalizeText(c.name).includes(alvoNome) ||
          alvoUf.test(c.name));
      }
      if (search) {
        const q = normalizeText(search).trim();
        if (q) list = list.filter((c) => normalizeText(c.name).includes(q));
      }
      const skip = Math.max(0, parseInt(extra && extra.skip, 10) || 0);
      const page = list.slice(skip, skip + TV_PAGE_SIZE);
      console.log('[tv] catalogo genre=' + (genre || '-') + ' search=' + (search || '-') +
        ' skip=' + skip + ': ' + page.length + '/' + list.length);
      return { metas: page.map(tvMetaPreview), cacheMaxAge: 3600 };
    } catch (err) {
      console.error('[tv] catalogo falhou: ' + (err && err.message ? err.message : err));
      return { metas: [] };
    }
  });

  builder.defineMetaHandler(async ({ type, id }) => {
    const m = /^kc-tv:(\d+|mc-[a-z0-9-]+)$/.exec(String(id || ''));
    if (type !== 'tv' || !m) {
      // 404 limpo via noHandler do SDK (next -> 404), sem o
      // stack trace que o throw comum imprimia no log (v0.9.66).
      logAmostrado('meta-nao-encontrada',
        '[meta] ' + type + ':' + id + ': meta nao encontrada (404)');
      const err = new Error('meta nao encontrada');
      err.noHandler = true;
      throw err;
    }
    const channelId = m[1];
    let channel = null;
    try {
      channel = (await getTvChannels()).byId.get(channelId) || null;
    } catch { /* segue sem a lista; playback abaixo resolve */ }
    let name = channel && channel.name;
    let logo = channel && channel.logo;
    let nowFromPlayback = null;
    if (!name && channelId.startsWith('mc-')) {
      // Canal so-multicanais sem lista em cache: nome do slug.
      name = channelId.slice(3).replace(/-/g, ' ');
    }
    if (!name) {
      const play = await withDeadline(12000, () => zapptv.getLivePlayback(channelId))
        .catch(() => null);
      if (!play || !play.name) {
        logAmostrado('meta-nao-encontrada',
          '[meta] ' + id + ': canal nao encontrado (404)');
        const err = new Error('canal nao encontrado');
        err.noHandler = true;
        throw err;
      }
      name = play.name;
      logo = play.logo;
      nowFromPlayback = play.now;
    }
    const programs = /^\d+$/.test(channelId) ? await getTvEpg(channelId) : [];
    const nowEpoch = Math.floor(Date.now() / 1000);
    const current = programs.find((p) => p.start <= nowEpoch && nowEpoch < p.end) ||
      nowFromPlayback;
    const next = programs.find((p) => p.start > nowEpoch) || null;
    const lines = [];
    if (current) {
      lines.push('🔴 Agora: ' + current.title + ' (' +
        tvTime(current.start) + '–' + tvTime(current.end) + ')');
    }
    if (next) {
      lines.push('⏭️ A seguir: ' + next.title + ' (' +
        tvTime(next.start) + '–' + tvTime(next.end) + ')');
    }
    const cats = channel ? channel.categories : [];
    if (cats.length) {
      lines.push('📺 ' + cats.join(' · ') +
        (channel.number ? ' · Canal ' + channel.number : ''));
    }
    if (!lines.length) lines.push('📺 ' + name + ' — ao vivo');
    return {
      meta: {
        id, type: 'tv', name,
        poster: tvLogo(logo), posterShape: 'landscape',
        background: tvLogo(logo), logo: tvLogo(logo),
        genres: cats,
        description: lines.join('\n'),
        releaseInfo: 'Ao vivo',
        videos: [{
          id, title: '🔴 Ao vivo',
          released: new Date().toISOString(), available: true,
        }],
      },
      cacheMaxAge: 900, // v0.9.57 banda (EPG agora/a seguir tolera)
    };
  });

  // Valida uma linha: tenta https antes do http original (host
  // vivo.myzapptv.com só tem http; live3 responde https). 404/410
  // na última candidata = linha morta (descarta). Outro erro
  // (403/5xx/rede) mantém a linha original sem validar — pode ser
  // bloqueio ao IP do servidor e tocar no celular.
  async function validateTvLine(line) {
    const candidates = [];
    if (line.url.startsWith('http://')) candidates.push('https://' + line.url.slice(7));
    candidates.push(line.url);
    for (let i = 0; i < candidates.length; i++) {
      const url = candidates[i];
      const isLast = i === candidates.length - 1;
      try {
        const res = await fetch(url, {
          headers: { 'User-Agent': BROWSER_UA, Range: 'bytes=0-4095' },
          signal: AbortSignal.timeout(6000),
        });
        const text = await res.text().catch(() => '');
        if ((res.status === 200 || res.status === 206) &&
            text.trimStart().startsWith('#EXTM3U')) {
          return { ...line, url, validated: true };
        }
        if ((res.status === 404 || res.status === 410) && isLast) return null;
        if (isLast) return { ...line, url: line.url, validated: false };
      } catch {
        if (isLast) return { ...line, url: line.url, validated: false };
      }
    }
    return null;
  }

  const tvQualityRank = (q) => {
    const m = /(\d{3,4})p/i.exec(String(q || ''));
    if (m) return parseInt(m[1], 10);
    return /4k/i.test(String(q || '')) ? 2160 : 0;
  };

  async function tvStreams(id) {
    const m = /^kc-tv:(\d+|mc-[a-z0-9-]+)$/.exec(String(id || ''));
    if (!m) return { streams: [] };
    const started = Date.now();
    const channelId = m[1];
    // Canal da lista diz se tem linha multicanais (fundido) ou
    // se e so-multicanais; sem lista, mc-<slug> resolve direto.
    let channel = null;
    try { channel = (await getTvChannels()).byId.get(channelId) || null; } catch { /* segue */ }
    const mcSlug = (channel && channel.mcSlug) ||
      (channelId.startsWith('mc-') ? channelId.slice(3) : null);
    const [zappRes, mcUrl] = await Promise.all([
      /^\d+$/.test(channelId)
        ? withDeadline(15000, () => zapptv.getLivePlayback(channelId))
            .catch((err) => {
              console.error('[tv] playback ' + id + ' falhou: ' +
                (err && err.message ? err.message : err));
              return null;
            })
        : Promise.resolve(null),
      mcSlug
        ? withDeadline(15000, () => multicanais.resolveStream(mcSlug))
            .catch(() => null)
        : Promise.resolve(null),
    ]);
    const play = zappRes || {
      name: (channel && channel.name) || mcSlug, lines: [], now: null,
    };
    const validated = await Promise.all(play.lines.map(validateTvLine));
    const seenLineUrls = new Set();
    const usable = validated.filter((line) => {
      if (!line || seenLineUrls.has(line.url)) return false;
      seenLineUrls.add(line.url);
      return true;
    });
    if (mcUrl) {
      // Alternativa premium (v0.9.71): playlist validada na
      // resolucao; .txt ganha sufixo #video.m3u8 p/ o player
      // decidir o tipo. Qualidade sem rotulo (varia por canal;
      // SporTV 720p medido nao generaliza).
      usable.push({
        url: mcUrl + '#video.m3u8', quality: '', label: displayName('Multicanais'),
        validated: true, servidor: displayName('Multicanais'), mc: true,
      });
    }
    // https validado primeiro, depois qualidade declarada maior.
    usable.sort((a, b) =>
      (b.validated - a.validated) ||
      (b.url.startsWith('https://') - a.url.startsWith('https://')) ||
      (tvQualityRank(b.quality) - tvQualityRank(a.quality)));
    const streams = usable.map((line) => {
      const label = String(line.label || '').replace(/-\d{3,4}p$/i, '') || 'Linha';
      const title = [
        '📺 ' + (play.name || 'Canal'),
        '🔴 Ao vivo' + (play.now ? ' · ' + play.now.title : ''),
        // Qualidade é a declarada pela fonte (Linha2 "1080p" pode
        // ser 720p real — medido em 2026-12-14).
        '⚡ Servidor: ' + (line.servidor || displayName('ZappTV')) + ' · ' + label +
          (line.quality ? ' · ' + line.quality + ' declarado' : ''),
      ].join('\n');
      const headers = { 'User-Agent': BROWSER_UA };
      const card = {
        name: '👑 King Cine' + (line.quality ? ' ' + line.quality : ''),
        title,
        url: line.url,
        headers,
        behaviorHints: { proxyHeaders: { request: headers } },
      };
      // Lote 4 (v0.9.141): linha https sem Referer tokeniza
      // atras de GO_REDIRECT_TV (lib/goredirect.js); http e
      // flag desligada = cartao direto como hoje. Catalogo/
      // meta/rows nao mudam.
      return goRedirect.maybeWrapTv(
        card, line.mc ? 'Multicanais' : 'ZappTV');
    });
    console.log('[tv] stream ' + id + ' (' + (play.name || '?') + '): ' +
      streams.length + ' linha(s) em ' + (Date.now() - started) + 'ms');
    return { streams, cacheMaxAge: 120 }; // v0.9.57 banda
  }

  builder.defineStreamHandler(async ({ type, id }) => {
    if (type === 'tv') return tvStreams(id);
    const result = await resolveStreamsList(type, id);
    if (!result) return { streams: [], cacheMaxAge: 60 };
    // cacheMaxAge dinamico (v0.9.65): fresco ate 480 s (abaixo
    // da assinatura WatchPlay de 10 min e limitado pela graca
    // da stream mais curta), stale/parcial 60 s, vazio 120 s.
    return {
      streams: result.streams.slice(),
      cacheMaxAge: result.cacheMaxAge || 240,
    };
  });

  // v0.9.37: resource subtitles — responde do cache da lista
  // (ver subtitleCache). v0.9.39: em miss/expirado resolve a lista
  // na hora (mesmo caminho do handler stream, com dedupe e
  // semáforo) e extrai as legendas dela — o plano free da Render
  // dorme após 15 min e apaga a memória, e o Nuvio pode servir a
  // lista de streams do cache dele pedindo legendas a uma
  // instância recém-acordada: responder [] aí escondia TODAS as
  // legendas externas (só a embutida do GoodVideos aparecia).
  // Teto de 35 s na espera (meta 16 s + providers 12 s + folga):
  // se estourar/falhar, devolve a entrada vencida se houver, senão
  // [] — a resolução segue em segundo plano e popula o cache p/ a
  // próxima requisição.
  builder.defineSubtitlesHandler(async ({ type, id }) => {
    const key = type + ':' + id + '|' + currentConfig().key;
    // Lote 4 (v0.9.141): legenda da allowlist sai tokenizada
    // (token fresco na entrega, campo interno removido);
    // Referer/fora da allowlist/flag desligada = direta.
    const entregar = (subs) =>
      subs.map((c) => goRedirect.maybeWrapSubtitle(c));
    const hit = subtitleCache.get(key);
    if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
      console.log('[subtitles] ' + key + ': ' + hit.subtitles.length + ' legenda(s) do cache');
      return { subtitles: entregar(hit.subtitles), cacheMaxAge: 1800 };
    }
    console.log('[subtitles] ' + key + ': cache ' + (hit ? 'vencido' : 'vazio') + ', resolvendo a lista');
    try {
      const result = await withTimeout(resolveStreamsList(type, id, { baixaPrioridade: true }), 35000, 'subtitles');
      if (!result) return { subtitles: [] };
    } catch (err) {
      console.error('[subtitles] ' + key + ': resolução fresca falhou: ' +
        (err && err.message ? err.message : err));
    }
    const fresh = subtitleCache.get(key);
    if (fresh && fresh.subtitles.length) {
      console.log('[subtitles] ' + key + ': ' + fresh.subtitles.length + ' legenda(s) da resolução fresca');
      return { subtitles: entregar(fresh.subtitles), cacheMaxAge: 1800 };
    }
    if (hit && hit.subtitles.length) {
      console.log('[subtitles] ' + key + ': devolvendo ' + hit.subtitles.length + ' legenda(s) vencidas (resolução fresca sem resultado)');
      return { subtitles: entregar(hit.subtitles) };
    }
    return { subtitles: [] };
  });

  return builder;
}

module.exports = { buildAddon, MANIFEST };
// Só p/ testes locais (não usado pelo addon).
module.exports._test = {
  cacheSet, providerCache, metaCache, subtitleCache,
  backgroundRefreshCooldown, PROVIDER_CACHE_MAX, META_CACHE_MAX,
  adquirirVagaLista, liberarVagaLista, escolherIndiceFila,
  filaStats: () => ({ rodando: listasRodando, fila: filaListas.length,
    filaUsuarios: filaListas.filter((x) => !x.background).length,
    filaBackground: filaListas.filter((x) => x.background).length,
    rodandoBackground: listasBackgroundRodando,
    rodandoPorIp: Object.fromEntries(listasRodandoPorIp),
    filaPorIp: Object.fromEntries(filaPorIp) }),
  MAX_LISTAS_SIMULTANEAS, MAX_FILA_LISTAS, ESPERA_FILA_MS,
  MAX_FILA_POR_IP,
  // v0.9.129 fila curta + parcial de cache + background
  ESPERA_FILA_BACKGROUND_MS, FILA_USUARIOS_PARCIAL_IMEDIATO,
  BACKGROUND_AGING_MS, MAX_FILA_BACKGROUND,
  MAX_BACKGROUND_SIMULTANEOS,
  applicableProviderNames, providerStaleGraceMs, PROVIDER_TTL_MS,
  ACTIVE_PROVIDER_NAMES,
  // v0.9.66 anti-enumeracao / fairness / log amostrado
  recordSeriesOutcome, seriesNegativeBlocked,
  seriesNegativeState, seriesPositiveState,
  NEGATIVE_SERIES_MIN_EPISODES,
  logAmostrado, sampledLogState, clientIpBucket,
  // v0.9.127 deadline parcial
  waitJobsWithDeadline, LIST_DEADLINE_MS, LIST_HARD_DEADLINE_MS,
  providerJobInflight, deadlineBackgroundTitles,
  PROVIDER_TIMEOUT_OVERRIDES_MS,
};

// A URL pública do manifest é derivada do host da requisição (ver
// serveLanding): a landing mostra o link do host onde o addon está
// rodando (Render, BeamUp, ...) e o botão "Instalar no Stremio" usa
// o mesmo link. Nada de URL fixa — trocar de host não exige mexer aqui.

// Landing / página de configuração (rotas "/" e "/configure"), no estilo
// da página do King VOD: logo, nome, descrição, caixa com o link do
// manifest para copiar, botão "Instalar no Stremio" e os marcadores.
// O SDK já serviria uma landing padrão em "/", mas ela é genérica demais;
// por isso o servidor é montado aqui com Express + getRouter do SDK,
// e a landing é servida antes do router (o manifest e as streams
// continuam no router, sem mudança).
if (require.main === module) {
  const port = Number(process.env.PORT) || 7000;
  const builder = buildAddon();
  const app = express();
  // Registra o host público p/ as URLs do proxy (lib/proxy.js):
  // sem isso, num host novo (Render) as URLs do Abyss/PobreFlix/
  // legendas apontariam p/ o fallback antigo da BeamUp.
  app.use((req, res, next) => {
    const host = req.get('host') || '';
    if (host && !/^(localhost|127\.)/.test(host)) {
      setPublicBaseUrl('https://' + host);
    }
    // Fairness por IP (v0.9.66): bucket hasheado do
    // X-Forwarded-For (Render) atravessa o router do SDK via
    // AsyncLocalStorage ate a fila de listas.
    const ipBucket = clientIpBucket(req);
    // Config na URL (v0.9.104): /<config>/(manifest.json|
    // stream|catalog|meta|subtitles/...) — segmento validado
    // pela allowlist de lib/config.js; invalido = padrao, mas
    // o prefixo so e removido se o resto for rota do addon.
    // Rewrite antes do anti-bot: limites iguais aos da rota
    // normal, sem rota nova p/ abusar.
    let config = kcConfig.DEFAULT_CONFIG;
    const cm = /^\/([^/]+)\/(manifest\.json|configure|(?:stream|catalog|meta|subtitles)\/.*)$/
      .exec(req.path || '');
    // _probe-nefrita: probe removido 2027-01-01; isencao mantida
    // p/ a rota morta responder 404 em vez de cair no rewrite de
    // config e servir o manifest publico.
    if (cm && cm[1] !== 'configure' && cm[1] !== '_probe-nefrita') {
      config = kcConfig.parseConfig(cm[1],
        Object.keys(TV_CATALOGOS).map((id) => id.replace(/^kingcine-tv-/, '')));
      req.url = '/' + cm[2] + (req.url.includes('?')
        ? req.url.slice(req.url.indexOf('?')) : '');
    }
    // v0.9.97: usuarios unicos/dia (so contagem, hash rotativo).
    if ((req.path || '').startsWith('/stream/')) usuarios.contar(ipBucket);
    clientIpContext.run({ ipBucket, config }, () => next());
  });
  // Anti-bot (v0.9.67, lib/antibot.js): token bucket por IP
  // hasheado por rota + rajada de ids + episodios sequenciais.
  // Antes de qualquer rota (manifest/catalogo/stream), sem
  // allowlist — limites generosos p/ checker e cliente real.
  app.use(createAntiBot().middleware);
  // Estatico pre-serializado (v0.9.64): manifest/landing sao
  // constantes por host — buffer + ETag forte montados 1x, request
  // so compara If-None-Match (304) ou entrega o buffer. Zero
  // stringify/template por request no caminho quente sob carga.
  const staticCache = new Map(); // chave -> { body: Buffer, etag }
  const serveStatic = (req, res, key, contentType, build) => {
    let hit = staticCache.get(key);
    if (!hit) {
      const body = Buffer.from(build(), 'utf8');
      const etag = '"' + crypto.createHash('sha1').update(body).digest('base64url') + '"';
      hit = { body, etag };
      if (staticCache.size > 8) staticCache.clear(); // host forjado nao vaza memoria
      staticCache.set(key, hit);
    }
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('ETag', hit.etag);
    const inm = req.get('if-none-match');
    if (inm && inm.replace(/^W\//, '') === hit.etag) return res.status(304).end();
    return res.end(hit.body);
  };
  const hostProto = (req) => {
    const host = req.get('host') || '';
    const proto = /^(localhost|127\.)/.test(host) ? 'http' : 'https';
    return { host, proto };
  };
  // Landing antes do router do SDK: "/" e "/configure" servem a página;
  // o manifest e as streams continuam no router, sem mudança.
  const serveLanding = (req, res) => {
    const { host, proto } = hostProto(req);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=60');
    return res.end(landingHTML(proto + '://' + host + '/manifest.json',
      MANIFEST.version, fontesStats()));
  };

  app.get('/', serveLanding);
  // Pagina de configuracao (v0.9.104): escolhas geram o link
  // /<config>/manifest.json em tempo real, sem conta.
  app.get('/configure', (req, res) => {
    const { host, proto } = hostProto(req);
    // /<config>/configure (v0.9.106): mesma pagina ja com as
    // escolhas da URL marcadas; invalido = padrao.
    const cfg = currentConfig();
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=60');
    return res.end(configureHTML(proto + '://' + host,
      // v0.9.137: os 14 catalogos do manifest, nomes como o
      // usuario ve (geral primeiro), um liga/desliga por fileira.
      [{ slug: kcConfig.CATALOG_GERAL, rotulo: 'King Cine TV' },
        ...Object.entries(TV_CATALOGOS).map(([id, { rotulo }]) => ({
          slug: id.replace(/^kingcine-tv-/, ''),
          rotulo: 'King Cine TV — ' + rotulo,
        }))], MANIFEST.version, cfg, kcConfig.ESTADOS, fontesStats()));
  });
  // Logo do próprio addon (v0.9.37): antes o manifest apontava pro
  // raw do GitHub, expondo o repositório. Arquivo local, cache longo.
  // v0.9.48: logo JPEG 256px ~7 KB (lib/logo.js) no lugar do PNG
  // 512px de 142 KB — era o maior item dos HTTP Responses. A rota
  // continua /logo.png (manifests ja instalados apontam p/ ca);
  // o Content-Type diz a verdade e cliente de imagem fareja.
  const logoBuffer = require('./lib/logo');
  const serveLogo = (req, res) => {
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=2592000, immutable');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.send(logoBuffer); // ETag do Express -> 304 no revalidate
  };
  app.get('/logo.png', serveLogo);
  app.get('/logo.jpg', serveLogo);
  // Manifest com logo no host atual (trocar de host não expõe repo
  // nem quebra o logo). Resto idêntico ao MANIFEST do SDK.
  app.get('/manifest.json', (req, res) => {
    const { host, proto } = hostProto(req);
    const cfg = currentConfig();
    // Manifest configurado = manifest normal (logo do host,
    // catalogos filtrados); nada de fonte/segredo a mais.
    // Sem config, byte a byte o de sempre. Sem nenhum
    // catalogo (v0.9.137), o resource catalog sai junto.
    return serveStatic(req, res,
      'manifest|' + proto + '|' + host + '|' + cfg.key,
      'application/json; charset=utf-8',
      () => {
        const catalogs = kcConfig.filterCatalogs(MANIFEST.catalogs, cfg);
        return JSON.stringify({
          ...MANIFEST,
          logo: proto + '://' + host + '/logo.jpg',
          resources: kcConfig.filterResources(MANIFEST.resources, catalogs),
          catalogs,
        });
      });
  });
  // Legenda .vtt do ZappTV com content-type certo (lib/subtitle.js).
  // Texto pequeno, não é vídeo — /proxy continua desmontado.
  app.get('/subtitle/pt.vtt', require('./lib/subtitle').serveSubtitle);
  // Probes EN de 2026-12-14 (/_probe-en fprime/lemovie/VidRift e
  // /_probe-bikini) removidas: nenhum dos quatro portado — lemovie e
  // VidRift challenge Cloudflare na Render, bikiniflix exige Referer
  // em tudo (morre no bug de proxyHeaders do Nuvio) e o host de mídia
  // do fprime derruba a conexão também no celular do Davi.
  // Probe AnimesFHD de 2026-12-16 removida: passou na Render
  // (Kimetsu/One Piece dub+leg playlist+segmento 206 sem Referer,
  // cross-IP ok, 720p real; Jujutsu dub s5 502, s13 MP4 direto).
  // Probes Homura/betteranime de 2026-12-15 removidas: Homura passou
  // tudo na Render + cross-IP; betteranime passou Kimetsu dub ponta a
  // ponta + cross-IP, Blogspot 429 intermitente do IP da Render.
  // Probe multicanaishd de 2026-12-16 removida: passou na Render
  // (sportv/espn/premiere/globosp pagina+playlist+segmento 206 sem
  // Referer, cross-IP ok). Aguardando go p/ portar como TV complementar.
  // Probe temporario da Nefrita (2027-01-01) removido apos o
  // play confirmado no celular do Davi nos 3 titulos fixos
  // (CdD, Demon Slayer S1E1, Round 6 S1E1). Nefrita segue
  // desativada; reativacao e decisao separada dele.
  // Redirecionador assinado (v0.9.136, lib/goredirect.js):
  // GET/HEAD /go/<token>[.mp4|.m3u8] -> 302 p/ a URL real,
  // pagina protegida p/ navegador confirmado, 410 p/ player
  // com token invalido/expirado. Antes do router do SDK e
  // fora do semaforo/fila de listas (redirect barato); bucket
  // proprio no anti-bot (300/min). Rota fica no ar mesmo com
  // a emissao desligada (rollback nao mata link vivo). Zero
  // video pelo servidor: so o redirect sai daqui.
  const goHandler = goRedirect.createHandler(
    () => protectedHTML(MANIFEST.version));
  app.get('/go/:token', goHandler);
  app.head('/go/:token', goHandler);
  app.use(getRouter(builder.getInterface()));
  // Monitor de lag do event loop (v0.9.64): deriva do timer de 1 s
  // = tempo que o loop ficou bloqueado (parse/build/CPU 0.15 sob
  // carga). So loga pico > 750 ms, teto 1/min — evidencia p/
  // distinguir cold start x saturacao sem gastar banda/CPU.
  let lagExpected = Date.now() + 1000;
  let lagLastLog = 0;
  setInterval(() => {
    const now = Date.now();
    const lag = now - lagExpected;
    lagExpected = now + 1000;
    if (lag > 750 && now - lagLastLog > 60000) {
      lagLastLog = now;
      console.log('[lag] event loop bloqueado ~' + lag + 'ms');
    }
  }, 1000).unref();
  app.listen(port, () => {
    console.log('[king-cine] rodando em http://localhost:' + port + '/manifest.json');
    // Estado do redirecionador sem segredo/base no log.
    console.log('[go] emissao=' +
      (goRedirect.status.emissionOn ? 'allowlist' : 'off') +
      ' motivo=' + goRedirect.status.reason +
      ' rota=' + (goRedirect.status.routeOn ? 'on' : 'sem-segredo') +
      ' tv=' + (goRedirect.status.tvOn ? 'on' : 'off') +
      ' legendas=' + (goRedirect.status.subsOn ? 'on' : 'off'));
    console.log('[king-cine] TMDB_API_KEY: ' + (process.env.TMDB_API_KEY ? 'definida (env)' : 'ausente — usando só Cinemeta'));
  });
}
