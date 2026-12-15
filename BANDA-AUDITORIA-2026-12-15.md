# Auditoria de banda — 2026-12-15 (v0.9.57)

Render mês (print Davi 09:23): **2,75 GB/5** — HTTP Responses
1,03 GB, Service-Initiated 1,72 GB. Era 2,3 GB em 2026-12-14
20:01 → **+450 MB em ~13 h** (HTTP +60 MB, Service-Initiated
+360 MB). Restam 2,25 GB p/ ~16 dias = ~140 MB/dia; ritmo
recente ≈ 830 MB/dia. **O vilão é Service-Initiated** (buscas
nas fontes), não as respostas.

## Medido

Respostas (gzip da borda, fio): manifest 0,8 KB, logo 6,8 KB,
lista CdD 3,1 KB (23 streams), lista BB 3,7 KB (24), catálogo
TV página 100/460 = 3,1 KB, landing 1,3 KB. HTTP Responses é
volume de requisições, não tamanho.

Custo por título novo (VM, fio estimado por recompressão;
decodificado entre parênteses onde engana):

| Provider | Fio/título novo | Obs |
|---|---|---|
| CineAgora | ~114 KB (723 KB dec) | busca+ficha+player DLE/brstream |
| VisionCine | ~122 KB (657 KB dec) | idem, mesma família |
| Cinegratis | ~148 KB (446 KB dec) | idem + playlist variante inteira |
| TopFlix | ~247 KB | playlist 169 KB identity + probe segmento 64 KB |
| frameXTV | ~134 KB | playlist variante identity por fonte (BB: 5 fontes) |
| LikePlay | página filme ~71 KB dec; série ~230 KB fio | + índice 1,58 MB por acordada |
| Seekee | ~46 KB | 2 fichas Cuevana gzip |
| PrimeFlix | ~23 KB | probe cancela corpo |
| ZappTV/GoodVideos/ZAYRO/Carnaval | 15–40 KB dec | APIs |
| AnimeZeY | ~22 KB dec | buscas (429 nos 2 pares na VM) |
| WatchPlay/FSHD/OnePlayer | 3–6 KB | |
| PtFilmes | erro 502 repetido | erro NÃO cacheava |

Total ≈ **0,6–1,1 MB de fio por título/episódio novo** (filme
CdD no topo). 450 MB/13 h ≈ 400–700 listas novas no período.

## Cortes v0.9.57 (sem perder fonte)

- **Probes de playlist com Range**: frameXTV (134→~10 KB medido),
  Cinegratis, TopFlix, VisionCine — liam a lista de segmentos
  inteira só p/ validar/qualidade. Servidor que ignora Range:
  fetchguard corta a leitura no fim do Range e cancela.
- **TTL maior**: estáveis 60→180 min; PrimeFlix 6 h (URL /vvv
  resolve fresca no play); brstream (CineAgora/VisionCine/
  Cinegratis/NovelasFlix) 5→15; frameXTV/TopFlix 90 (assinatura
  ~3 h); ZAYRO 45 (expira 1 h); AnimeZeY 30; TopFilmes 30;
  padrão 30→60. Curtos mantidos: WatchPlay 4, FSHD 5.
- **Vazio 5→15 min; erro/timeout cacheia vazio 2 min** (fonte
  502/429/timeout não repete busca+páginas a cada lista).
- **cacheMaxAge lista 120→240 s**; TV meta 300→900, EPG
  30→60 min, stream TV cacheMaxAge 120 (catálogo já 3600,
  lista de canais já 12 h).
- LikePlay: LRU de páginas 4→8, cache de item 6→24 h (índice
  já era singleton lazy + ETag 304).
- providerCache 1500→2500 entradas (TTL maior).

## Projeção honesta

Primeira vez num título: ~1,0 MB → ~0,75 MB (-25%, Range).
Repetição dentro de 3 h: quase zero nos estáveis; trio
brstream repete após 15 min (~350 KB). Se o tráfego for
majoritariamente título novo (navegação), economia total
~25–35% → ritmo ~550–620 MB/dia, ainda acima dos 140 MB/dia
que restam. **Corte seguro sozinho não fecha o mês se o uso
seguir crescendo** — decisão do Davi entre candidatos abaixo
ou host pago/BR.

## Candidatos a corte (precisam go do Davi)

1. **Família DLE/brstream duplicada**: CineAgora + VisionCine
   + Cinegratis buscam o mesmo catálogo/player (~385 KB/título
   juntos). Manter 1–2 economiza ~120–230 KB/título novo
   (~15–25% do Service-Initiated), perdendo redundância quando
   um domínio cai.
2. **Probe de segmento TopFlix/DoramaOnline 64 KB** por
   versão (probecache 24 h): reduzir p/ 16 KB ou pular quando
   qualidade já declarada — economia até ~100 KB/título frio,
   risco rótulo de qualidade.
3. **LikePlay índice 1,58 MB por acordada**: só some
   desativando ou com host que não dorme; a 10 acordadas/dia
   ≈ 16 MB/dia.
4. **AnimeZeY buscas em 2 pares** quando 429: breaker estilo
   FSHD (pausa após 429) economiza ~22 KB/lista durante o
   limite.
5. TTL vazio/erro ainda maiores (30/5 min): título novo demora
   mais p/ aparecer.

## Depois (verificação)

Ver seção no resumo da entrega v0.9.57.

## Cortes v0.9.58 (go do Davi 2026-12-15, "tudo, inclusive brstream")

1. **Cinegratis desativado** (DISABLED_PROVIDERS, código intacto):
   trio brstream medido nos controles ao vivo — CdD/BB/Oppenheimer
   os três presentes e duplicados (720p dublado); Demon Slayer e
   Casa do Dragão só VisionCine; Oppenheimer sem VisionCine mas
   com CineAgora. Ficam **VisionCine** (casamento por IMDb,
   série/anime forte, presença única) + **CineAgora** (mais
   barato do trio ~114 KB, variantes 720/480/240 e Dual Áudio).
   Sai o **Cinegratis**: mais caro (~148 KB/título), busca por
   título (frágil), 1 espelho, só duplicava nos controles.
   Economia ≈148 KB/título novo (~20% do Service-Initiated
   pós-v0.9.57). Perda: redundância se um domínio brstream cair
   (reativa tirando da lista).
2. **Probe de segmento 64→16 KB** (TopFlix/DoramaOnline): SPS
   fica nos primeiros pacotes TS. Validado da VM: TopFlix CdD
   720p e BB 360p corretos com 16 KB. DoramaOnline tomou 403
   datacenter antes do probe (não validado ao vivo; mesmo parser
   do TopFlix + fallback por rótulo SD/LD/FD se falhar).
   Economia: 48 KB por versão em título frio (TopFlix até
   2 versões = ~96 KB), probecache 24 h já limitava repetição.
3. **Breaker 429 AnimeZeY** estilo FSHD: 429 em todas as buscas
   (nenhum par respondeu) pausa 10 min sem rede, depois 1 prova;
   sucesso parcial não pausa. Testado com fetch mockado
   (abre/pula/prova/fecha/reabre). Economia ~22 KB/lista durante
   o limite (vigia 2026-12-15: 429 nos dois workers).

Projeção: título novo ~0,75 MB → ~0,55–0,60 MB. Ainda acima dos
~140 MB/dia restantes se o uso seguir no ritmo de 2026-12-14 —
próximas alavancas: LikePlay índice, TTL vazio/erro, host pago/BR.
