# Próximos providers do addon piloto — lista curta

Data: 2026-12-06 · Repo do addon: `Ivadzf/ivadz-piloto` · Repo dos providers: `Ivadzf/ivadz-nuvio-repo` v2.17.1 (48 providers)

Decisão do Davi: **não portar os 48 — só alguns poucos, de boa qualidade.** Portar
todos deixaria a busca lenta demais e traria fonte ruim junto.

## Já no ar (fora da disputa)

- **MovieBox** — API, 1080p/720p, dublado + original. Celular: Cidade de Deus 13 streams, BB 1x1 13 streams.
- **VenoPlay** — dublado, HLS 480p. No servidor ainda não devolveu nada (embed `mgeb.lat` inalcançável da VM; do servidor, sem evidência).
- **PrimeFlix** — dublado + legendado, até 1080p. Celular: BB 1x1, 1 stream 720p Dublado.

## O ponto que decide quase tudo: a chave TMDB

O addon hoje roda **sem `TMDB_API_KEY`** (só Cinemeta, título em inglês). A maioria
dos bons providers do repo **exige a chave** — sem ela, o provider joga erro e
devolve 0 streams. O `index.js` do piloto já repassa a variável de ambiente para
`globalThis.TMDB_API_KEY`, então basta **um comando** no servidor para destravar
todos eles de uma vez (a chave nunca vai para o código nem para o repo):

```bash
ssh dokku@a.baby-beamup.club config:set cf2d369ae40b/ivadz-piloto TMDB_API_KEY=<sua-chave>
```

Por isso o Tier 1 abaixo marca quem precisa da chave. Sem ela, só 2 dos 5
funcionam (EmbedMovies e RedeFlix).

## Tier 1 — entrar já (5)

| Provider | Por quê (evidência) | Precisa da chave? |
|---|---|---|
| **BRFlix** | **A evidência mais forte do repo.** Davi testou no celular em 2026-11-10: BB 1x1, todas as 6 fontes retornaram stream ("funcionando perfeitamente"). Até 4K, dublado + legendado, MP4/HLS. Validado ao vivo na VM em 2026-11-10. | **Sim** |
| **Kairou** | API direta e rápida (`/api/extract`, ~5 s por título na VM). Ao vivo na VM em 2026-11-08: BB 1x1 kingvod 1080p dublado + zunder 1080p; A Origem 4 streams (3 dublados + 1 legendado). Davi confirmou no celular em 2026-11-08 ("funcionando perfeitamente"). | **Sim** |
| **CineAgora** | HLS dublado/legendado. Auditoria 2026-11-09 na VM (após correção do bug de séries): BB 1x1 → 1 stream 720p, Clube da Luta 3 streams, A Origem 3 streams. | **Sim** (teste no celular pendente) |
| **EmbedMovies** | **Funciona sem a chave.** Extração direta do watchplay. Auditoria 2026-11-09 na VM: filmes 550 e 27205 → 1 stream 720p (probe 200); BB 1x1 → 1 stream 720p. | Não |
| **RedeFlix** | API direta, 1080p, dublado + legendado. Davi confirmou no Nuvio em 2026-11-08 que os 40 providers da época funcionavam, incluindo o RedeFlix. Risco: a API dá 403 Cloudflare a partir da VM — do servidor BeamUp, sem evidência (como o MovieBox, pode passar). | Não |

## Tier 2 — vale um teste antes de decidir (3)

| Provider | Por quê testar | O que falta saber |
|---|---|---|
| **FSHD** | API 1080p, sem chave. Auditoria 2026-11-09 na VM: BB 1x1 → 1 stream 1080p (probe 200). | Só serve para **séries** (filmes não implementados — exigiriam o crack do Abyss). Vale se o foco for série. |
| **MegaEmbedAPI** | Filmes, 360p/720p, dublado ou original. Auditoria 2026-11-09 na VM: A Origem → 2 streams (probe 206). Funciona sem a chave (tem fallback quando ela falta). | Só filmes, qualidade máxima 720p. |
| **VaiQueCol** | Dublado, HLS. Funcionou no celular após o fix v2.9.3 (2026-11-09), mas o vídeo travava a cada ~4 s porque o CDN era lento/instável. Na auditoria do mesmo dia o CDN estava rápido (~290 ms) — pode ter melhorado. | Retestar no celular: o buffering sumiu ou continua? |

## Depois / fora (1 linha cada)

- **frameXTV** — funciona sem chave e foi confirmado no celular (2026-11-08), mas o áudio é **em inglês** (exceção aprovada pelo Davi; legendas PT-BR existem na API). Entra depois, se ele quiser fonte EN.
- **MegaEmbed / Peachify** — APIs sem chave, mas **sem evidência** de teste bom; Peachify dá 403 Cloudflare/WAF na VM. Só com teste no servidor.
- **CineGratis / VisionCine** — precisam da chave; **teste no celular pendente** desde 2026-11-09, sem evidência de que funcionam. VisionCine ainda menciona Turnstile no código.
- **PobreFlixTVFree** — confirmado no celular em 2026-11-08 (dublado + legendado), mas qualidade máxima **480p**. Só se faltar cobertura.
- **PobreFlix** — precisa da chave; Streamtape com token ligado ao IP (não validável da VM) e **teste no celular pendente** desde a reescrita v1.9.1.
- **TopFilmes** — precisa da chave; scrape pesado (1.325 linhas), **sem evidência** de teste bom. Não vale o custo antes dos Tier 1.
- **OverFlix** — hoje é só **duplicata do FSHD** (fallback); o OverflixDate (Byse/PoW) falhou no celular e foi removido do repo. Fora.
- **BraFlix** — candidato da lista PODE, mas **não existe provider no repo**: embed por TMDB id (`braflix.dev/embed/...?audio=dub`), stream via JWPlayer em runtime — precisaria criar o provider do zero e testar se o áudio é PT. Só se sobrar fôlego.
- **Anime (~20 providers: AnimesHD, AnimeFire, AniZone etc.)** — outro lote. Não avaliado aqui; anime é um grupo separado, com catálogo e público próprios.
- **SeuDorama, NoveFlix, CPlayApp** — testes de celular pendentes, **sem veredito**. Não entram nem como descartados até o Davi testar.
- **Já descartados (não reabrir sem fato novo):** meuvod (credenciais Xtream embutidas), Stalker, ZappTV (quase tudo pago), EveryCine (APK cifrado), RedeCanais (instável), CineVS (token de aparelho), VyseTV/Saimo TV/SaimoCell (extractors EN ou credenciais), CineflixTV (anon key do Supabase), Flixer (WASM + inglês), SuperFlix/TopFlix (Turnstile), MendigoFlix/StreamFlix/Vizer (fora do ar), gfilmes (falha até no celular), Vidbox, OneFlix/StartFlix/Donflix/RoboxFilme4k, MegaFlix/VidSrc (removidos do repo).

## O que muda no tempo de busca

Medido no `TESTE.md` (VM, 2026-12-06): hoje, com 3 providers em paralelo, o
pior caso é **~31 s** — o teto é o timeout de 30 s por provider (o MovieBox
sozinho come os 30 s quando falha). Os providers rodam **em paralelo**, então
somar providers **não soma os tempos**: o total continua limitado pelo provider
mais lento (30 s).

- **+ Tier 1 (5):** o pior caso continua ~31 s. Sem a chave TMDB, 3 dos 5
  devolvem 0 em menos de 1 s (erro imediato), então o tempo típico quase não
  muda. Com a chave, Kairou responde em ~5 s; BRFlix, CineAgora e RedeFlix
  ainda **não têm tempo medido no servidor** — só o teste ao vivo diz.
- **+ Tier 2 (3):** mesma lógica — o teto continua 30 s, mas cada provider
  lento que falha ocupa uma conexão por até 30 s. FSHD e MegaEmbedAPI são
  API direta e devem responder rápido; VaiQueCol depende do CDN.
- **Se um dia portasse os 48:** o teto continuaria 30 s por pedido, mas 48
  chamadas paralelas ao mesmo tempo (muitas lentas, com retries e HTML
  pesado) sobrecarregam o servidor e a resposta piora — além de trazer as
  fontes ruins que o Davi quer evitar. É por isso que a lista é curta.

Repetição de um título já aberto continua instantânea (cache de 10 min no
servidor, medido: 0,003 s).

## Próximo passo

1. Davi escolhe quais entram (sugestão: os 5 do Tier 1).
2. Se entrar algum que precisa da chave, rodar o `config:set` da TMDB_API_KEY
   no servidor **antes** do deploy (um comando, ver acima).
3. Portar: copiar o `providers/<nome>.js` do repo para
   `providers/` do piloto + 1 linha de `require` no `index.js` (o caminho
   `globalThis.TMDB_API_KEY` já está pronto) — depois `git push beamup main`.
4. Testar no celular: Cidade de Deus e BB 1x1, conferindo se as fontes novas
   aparecem e se alguma some (regressão).
