# AnimeZeY — análise p/ King Cine (2026-12-14)

**Veredito: PORTÁVEL, candidato forte — próximo passo probe na Render** (rota temporária, remover depois e confirmar 404). Não portado/commitado nesta análise.

## O que é

- Não é P2P/torrent/WebTorrent: é um **índice Google Drive** (template Bhadoo `@googledrive/index` v2.3.7) atrás de **Cloudflare Workers**, com 2 drives: `AnimeZeY - Animes e Desenhos` e `AnimeZeY - Filmes e Séries`. Site dado pelo Davi: `1.animezeydl.workers.dev` (200 da VM, sem login).
- Provider de referência: `providers/animezey.js` do repo `NuvioPlugin/All-in-One-Nuvio` (manifest: id `animezey`, "Movies via AnimeZeY, indexed by TMDB", movie+tv). Código **ofuscado** (47,8 KB, 1 linha) — usado só como referência de leitura/execução local p/ mapear a cadeia; porte deve ser implementação própria da fonte.
- Addon do Saimuel (`saimuelptbr-how6fvsx.manus.space`, manifest v2.0.0) já serve AnimeZeY server-side: CdD e BB T1E1 retornaram os mesmos 2 streams cada (6,8 s / 3,0 s) — prova extra de que busca+assinatura funcionam de IP de datacenter (Manus), não só da VM.

## Cadeia título → mídia (provada da VM, sem login)

1. TMDB (provider busca título EN + ano; King Cine já tem TMDB próprio — **não usar a chave embutida do provider**, que existe no código ofuscado).
2. Busca no worker: `POST https://1.animezey23112022.workers.dev/1:search` com JSON `{"q":"<título>"}` → `{data:{files:[{name,mimeType,size,link}]}}` (máx. ~100 arquivos/resposta). O host do Davi (`1.animezeydl.workers.dev`) responde igual à mesma busca — mesmo backend, domínios rotativos de worker. Drive `0:` = Animes, `1:` = Filmes e Séries, mas a busca parece varrer o conjunto (Demon Slayer retornou idêntico nos dois).
3. Cada arquivo traz `link` relativo `/download.aspx?file=<id cifrado>&expiry=<blob>&mac=<hmac>`; o provider monta a URL final no domínio de download `animezey16082023.animezey16082023.workers.dev`. **Assinatura vem do próprio worker** — nenhuma credencial/login/token de sessão nosso; sem `mac` → 401, sem `expiry` → 500. TTL do `expiry` desconhecido (URL reusada OK após ~4 min; falta teste 30–60 min).
4. Mídia: **HTTPS direto, Range 206 sem nenhum header** (testado sem Referer/UA), `Content-Type: video/x-matroska`, magic EBML `1a45dfa3`, `Content-Range` com tamanho total batendo o declarado. Primeiro Range (64 KB) em 1,5–2,8 s. Zero proxy de vídeo necessário; `proxyHeaders` que o provider declara é dispensável (mas inofensivo manter).

## Qualidade e áudio reais (ffprobe na URL entregue, não rótulo)

| Título | Declarado | Real (ffprobe) | Áudios |
|---|---|---|---|
| Cidade de Deus (2ª opção) | 1080p, 2,67 GB, MKV H.264 | 1920×1032, 2,95 Mbps, 7767 s | AC3 5.1 `por` |
| Breaking Bad T1E1 (1ª) | 2160p, 5,38 GB, MKV HEVC | **3840×2160 HEVC** | EAC3 5.1 `por` + `eng`, legenda subrip `por` embutida |
| Avenida Brasil T1E1 | 720p, 1,73 GB | 1280×720, 3,87 Mbps | AC3 `por` |

Rótulos do nome de arquivo são confiáveis nas amostras. Arquivos são **MKV grandes** (filme 2,7–18,7 GB; episódio 0,5–6,9 GB) — qualidade alta de verdade, mas pesado p/ internet fraca e HEVC/2160p pode exceder decoder do celular. Ordenar preferindo 1080p H.264 e deixar 2160p HEVC abaixo (ou rotular claro).

## Cobertura

Provider como está (só título EN do TMDB, 8 buscas sequenciais, 4,5–8,4 s/título sozinho):

- Controle: CdD **2** (1080p PT), Breaking Bad T1E1 **2** (2160p dual + 1080p PT), Your Name **1** (1080p PT), Avenida Brasil T1E1 **1** (720p PT) e T1E10 **1**; Demon Slayer T1E1 **0**, Pousando no Amor T1E1 **0**, Duna 2 **0**.
- Leva ampla (20 títulos filme/série/anime/dorama/novela, em paralelo — tempos inflados p/ ~40 s por contenção no worker): **12/20** com stream (Matrix 2160p dual, Interestelar/Coringa/Parasita/Tropa de Elite/Duna 1 1080p, Stranger Things, The Last of Us dual, Naruto/Jujutsu/Death Note, Avenida Brasil). Zeros: Ultimato, Homem-Aranha 3, Round 6, Wandinha, One Piece, Attack on Titan, Pousando no Amor.

Os zeros são **nome de arquivo em PT/romaji**, não ausência no acervo — busca direta no worker achou: `Vingadores Ultimato` (1080p, 14,6 GB), `Homem-Aranha Sem Volta Para Casa` (2× 1080p dual), `Round 6` (`Round.6.S01E01…1080p…DUAL`), `Pousando no Amor` (S01E01 1080p dual), `One Piece` (81 vídeos), `Shingeki no Kyojin` (84 vídeos). Ausências reais nas amostras: Duna 2 (nenhuma variante) e Wandinha/Wednesday S01E01. Demon Slayer: acervo tem filme Mugen Train e S05; T1E1 não apareceu com esse nome (numeração de arco, risco conhecido de anime).

Conclusão: com título **PT-BR + EN + original/romaji** (King Cine já resolve TMDB), cobertura tende a ser bem maior que os 12/20 do provider cru — é fonte "todo PT, todos os tipos" como o Davi descreveu: filme, série, anime, dorama e novela BR no mesmo acervo.

## Gate / riscos

- **Datacenter**: VM (US) e Manus passaram busca e mídia; Render (AWS Virgínia) ainda não provada → probe obrigatório antes de portar. Cloudflare Worker não mostrou challenge/403.
- **Mapa**: não é TMDB/IMDb direto — é **busca por nome de arquivo + casamento título/ano/SxxExx**. Busca é fuzzy (ex.: `Kimetsu no Yaiba S01E01` devolveu S05E01): o casamento precisa validar temporada/episódio e ano com rigor p/ não entregar episódio errado.
- **Extensão**: URL termina em `/download.aspx?...` sem `.mkv` — Nuvio deve farejar pelo `Content-Type`; **AOTV decide tipo pela extensão** → testar sufixo `#video.mkv` (mesmo truque do `#video.m3u8` do FSHD) no celular.
- **Expiry**: TTL desconhecido × cache de 30 min do King Cine — se expirar antes, link morto no cache. Mitigar com cache curto p/ este provider ou re-resolução; medir no probe.
- **Custo**: busca ~0,3–1,9 s e até ~50 KB/resposta; 8 buscas do provider = lento e ~200–400 KB/título. Desenho próprio com 2–3 buscas em paralelo (PT, EN, original) → ~1–2 s e ≤150 KB/título; com cache, banda Render ok. Mídia não passa pela Render.
- **Fragilidade**: domínios de worker rotativos (já há ≥3: `animezeydl`, `animezey23112022`, download `animezey16082023`) — lista de hosts com fallback, como Carnaval. Acervo é Drive de terceiros: pode cair/ser derrubado sem aviso.
- Sem credencial embutida nossa, sem login, sem Pix/VIP na cadeia. Única chave no provider de referência é a do TMDB (não reutilizar).

## Desenho de provider (se aprovado após probe Render)

1. Entrada: TMDB id já resolvido pelo King Cine → títulos pt-BR, en, original (+romaji p/ anime quando houver), ano, S/E e episódio absoluto p/ anime.
2. 2–3 buscas paralelas `POST /1:search` (e `/0:search` p/ anime) nos hosts conhecidos com fallback; timeout próprio ~6 s dentro dos 12 s do provider.
3. Filtro: só vídeo (mkv/mp4), casamento título normalizado (sem acento/pontuação) + ano (filme) ou SxxExx exato / absoluto (série/anime) / capítulo numerado (novela, ex. `Avenida Brasil - 001`).
4. Áudio pelo nome: DUAL → Dublado; PT único → Dublado/Original conforme idioma original; sem marca PT e sem dual → descartar (regra PT do King Cine) ou Legendado só se houver marca de legenda. Qualidade do nome (2160/1080/720) — provada confiável; cartão `👑 King Cine <qualidade>` + servidor AnimeZeY, tamanho no título.
5. Ordenação: áudio primeiro (regra da casa), dentro dele 1080p H.264 antes de 2160p HEVC e de arquivos >10 GB; máx. 2–3 streams (provider de referência: 5 filme / 2 episódio — demais p/ MKV pesado).
6. URL direta como entregue + `#video.mkv` se o teste AOTV pedir; cache curto (≤15 min) até medir o TTL do expiry.

## Probe na Render (2026-12-14, aprovado Davi) — PASSOU

Rota temporária `/_probe-animezey` (commits `83f6050`/`17f0d55` sobe, `91c8f0c` remove; 404 verificado, manifest 0.9.51 saudável, `/proxy` 404). Busca no host do Davi (`1.animezeydl.workers.dev`), Range `bytes=0-1023` sem Referer:

| Título | Busca | Resposta | Range |
|---|---|---|---|
| Cidade de Deus 2002 | 200, 1.105 ms | 1.924 B, 1 vídeo (1080p NACIONAL 2,86 GB) | **206** 606 ms, `video/x-matroska`, EBML, total bate |
| Breaking Bad S01E01 | 200, 604 ms | 16.395 B, 33 arquivos/22 vídeos | **206** 793 ms (1080p 3,79 GB; 2160p DUAL 5,78 GB na lista) |
| Jujutsu Kaisen S01E01 (drive 0) | 200, 561 ms | 572 B, 1 vídeo | **206** 890 ms — mas era **S02E01** (fuzzy confirmado; casamento SxxExx rigoroso obrigatório) |

**Descoberta de pareamento (1ª rodada deu 500):** o link assinado só vale no deployment que assinou — busca em `animezeydl` + download em `animezey16082023` = 500 "Decryption failed"; download no **mesmo host da busca** = 206. O par do provider de referência é busca `animezey23112022` → download `animezey16082023` (mesma chave). No porte: pares (busca, download) fixos com fallback entre pares, nunca misturar.

**TTL do expiry: desconhecido.** Blob binário de 16 bytes (base64, cifrado — não decodificável sem a chave), idêntico p/ todos os arquivos de uma resposta, diferente a cada busca (IV aleatório). Reuso imediato da 1ª URL após 2ª busca: 206 nos 3 títulos. Sem medir 30–60 min: **cache curto (≤15 min)** p/ este provider até prova, como no desenho.

## Testes que faltam

1. Celular: play no Nuvio e no AOTV (extensão .aspx/`#video.mkv`, MKV HEVC 2160p vs 1080p H.264, seek, áudio PT selecionado por padrão no dual).
2. TTL real do expiry (reuso após 30–60 min) — só se o cache curto incomodar.

## Correções v0.9.53 (teste celular Davi, 2026-12-14 noite)

- BB 1080p sem marca de áudio é **dual EN+PT 5.1** (print das faixas) — regra trocada: sem marca = **Dublado** (acervo PT), salvo LEGENDADO/LEG explícito. 4K HEVC não rodou no celular dele; mantido, atrás do 1080p.
- Ordenação: no servidor a lista já saía certa (4K Dublado nº 1); quem enterrava o cartão era o "Best match" do Nuvio, que lê metadados do texto. Correções do lado do addon: demotion do 2160p HEVC preservada na ordenação global (`sortQuality` 1079, antes o sort global desfazia a interna) + linha `💾 tamanho · MKV · codec · PT-BR` no cartão AnimeZeY, estilo Saimuel.
- Faixa marcada "Português (portugal)" no player: metadado embutido do MKV (código `por`, sem região) — **não dá p/ corrigir do addon**; o áudio é PT-BR.

## Rate limit 1027 + consumo reduzido (v0.9.59, 2026-12-15)

Davi confirmou no celular: Cloudflare **Error 1027** em `1.animezeydl.workers.dev` (dono estourou o limite do plano Workers — quota diária; cada chamada nossa conta nela). Checagem 1x cada da VM:

| Host | Busca `POST /1:search` |
|---|---|
| `1.animezeydl.workers.dev` | **429 `error code: 1027`** |
| `1.animezey23112022.workers.dev` | **429 `error code: 1027`** |
| `animezey16082023.animezey16082023.workers.dev` (host de download, outra conta) | **200** — busca funciona nele e o link assinado toca no mesmo host (Range 206, CdD 1080p NACIONAL) |

Mudanças v0.9.59:
- Par principal novo: busca+download em `animezey16082023` (vivo). Pares limitados = fallback com **cooldown 60 min** após 429 (não queimar quota deles a cada título).
- **Busca em etapas**: 1 busca principal; fallback (original, absoluto/ano) só se nenhum candidato casar. Antes: 2–3 buscas paralelas por título (× pares em falha). Acerto típico: **3 → 1 chamada**; ausência: até 3, num par só.
- Erro abandona o par na hora (não insiste nas queries); par que respondeu sem achar = ausência, não repete nos outros.
- Breaker global 429: pausa **10 → 60 min**, prova = 1 busca (etapas). Todos limitados/cooldown = vazio limpo sem rede.
- Dedupe simultâneo por título no provider.
- Cache de resultado 30 → **60 min** (não 120: TTL do expiry do link segue sem prova além de minutos; cartão morto por 2 h é risco real — medir reuso 60–120 min antes de subir).
- Testes locais mockados: CdD/BB 1 chamada cada; miss 3 etapas 1 par; dedupe 2 listas = 1 chamada; tudo-429 = 1 chamada/par, breaker abre e segura sem rede.
