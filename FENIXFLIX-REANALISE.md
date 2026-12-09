# FenixFlix — re-análise (2026-12-09)

## Veredito: NÃO PORTÁVEL — o 504 resolveu, mas as fontes ficam atrás do proxy próprio do autor (mesmo caso do FastCine)

## O que mudou vs. a análise anterior (`ADDONS-ANALISE.md` §3)

- **Antes:** manifest e catálogo respondiam 200, mas os 2 endpoints de stream
  davam **504** (3 tentativas, ~32 s cada); as fontes não puderam ser
  verificadas. Veredito da época: retestar outro dia.
- **Agora:** os endpoints de stream respondem **200 em ~2–10 s**. CdD 8
  streams, Matrix 12, GoT 1x1 7, Round 6 1x1 11, TLOU 1x1 7. Manifest
  continua **v1.3.2**, mesmo id `com.fenixflix`, mesmos 6 catálogos.
- **BB é gap de catálogo:** 0 streams em 3 tentativas (1x1, 1x2 e via tmdb
  `1396:1:1`).

## A cadeia (VM, 2026-12-09)

- Homepage `https://fenixflix.fenixhub.online/` → **200, 75.700 B, 2,4 s**
  (HTML PT-BR, mesma SPA; `/configure` devolve o mesmo HTML, 75.700 B).
- Manifest `/manifest.json` → **200, 1.248 B, 2,1 s** — `id: com.fenixflix`,
  v1.3.2, `types: [movie, series, anime]`, 6 catálogos, descrição PT-BR
  dublado/legendado HD e 4K.
- Catálogo `/catalog/movie/populares_fenix.json` → **200, 14.447 B, 1,6 s**,
  metas com pôster `image.tmdb.org`.
- `/stream/movie/tt0317248.json` (CdD) → **200, 3.073 B, 2,7 s**,
  8 streams, `cacheMaxAge: 3600`. Todos `FenixFlix 1080p`, Dublado, fontes
  Zeus, Hypex, Badger, Atlas, Crown, Claudinha, Black, Farah.
- `/stream/movie/tt0133093.json` (Matrix) → **200, 4.600 B, 3,9 s**,
  12 streams (6 Dublado + 6 Legendado, todos 1080p), `cacheMaxAge: 300`.
- `/stream/series/tt0944947:1:1.json` (GoT) → **200, 2.932 B, 4,3 s**,
  7 streams. `/stream/series/tt10919420:1:1.json` (Round 6) → **200,
  5.202 B, 9,9 s**, 11 streams (inclui `Dorama Life`).
  `/stream/series/tt3581920:1:1.json` (TLOU) → **200, 2.926 B, 6,2 s**,
  7 streams.
- `/stream/series/tt0903747:1:1.json` (BB) → **200, 31 B**,
  `{"streams":[],"cacheMaxAge":60}`; 1x2 e tmdb `1396:1:1` idem, 0 streams.
- **Todas as URLs de stream têm o mesmo formato:**
  `https://stream.fenixhub.online/ff/r/hf_<token opaco>`, com
  `"_from_hf": true` e
  `behaviorHints: {notWebReady: true, bingeGroup: "fenixflix-<fonte>",
  filename: "1080p"}`. Nenhum `.m3u8`/`.mp4` visível, nenhum host de
  mídia — só o proxy do autor.
- **O token NÃO resolve da VM, nem imediatamente:**
  - Re-fetch da lista + GET Range 0–1023 no token no mesmo shell
    (1,8 s depois, curl padrão) → **404, 45 B, application/json:**
    `{"detail":"Link expirado ou token inválido"}`.
  - Segunda tentativa no mesmo token → 404 idem.
  - GET com UA de navegador + `Referer: https://fenixflix.fenixhub.online/`
    → **403, 274 B:** `{"error":"Você foi banido do servidor por violar
    as regras. Se acredita que houve um engano, entre em contato com a
    equipe de moderação pelo canal oficial de recurso. Nunca informe sua
    senha nem faça login em links enviados por mensagem.",
    "code":"SUSPENDED_ANTI_ATTACK"}`.
  - Os tokens são determinísticos por título (o mesmo token volta em
    fetches separados por minutos), mas o proxy só serve o player real
    e tem anti-ataque ativo. **Não tentei furar:** evadir o anti-ataque
    está fora das regras, como captcha/Turnstile.
- Homepage/configure: nenhuma pista de upstream (só `/api/supporter`,
  3 ocorrências); nenhum nome de fonte no HTML.

## Por que não é portável

- O upstream fica atrás do proxy próprio do autor
  (`stream.fenixhub.online/ff/r/`) com tokens opacos — **o mesmo caso do
  FastCine**: o proxy esconde o upstream e nada é identificável de fora.
  Reusar essas URLs seria depender do proxy do autor, não portar uma
  fonte — e o token nem resolve do servidor.
- Os nomes (Zeus, Hypex, Badger, Atlas, Crown, Claudinha, Black, Farah,
  Dorama Life) são rótulos internos do addon, não hosts resolvíveis.
  "Zeus" também aparece nos `idPrefixes` do manifest (`zeusanime…`),
  mas isso não revela host nenhum.

## Prova que (não) falta

- **Nenhuma prova muda o veredito.** O teste opcional no celular
  (instalar o addon FenixFlix no Nuvio/Stremio e dar play no CdD) só
  confirmaria que o addon funciona para o usuário — o upstream
  continuaria oculto atrás do proxy.
- **Não pedir probe no BeamUp:** o proxy já baniu o padrão de fetch da
  VM (`SUSPENDED_ANTI_ATTACK`) e a probe não revelaria o upstream.
- O Davi pode instalar o addon como está (manifest público em
  `https://fenixflix.fenixhub.online/manifest.json`), se quiser usá-lo
  — isso não é porte, é uso do addon alheio.

## Não observado

- O que cada fonte (Zeus etc.) é por trás; se o token resolve no player
  do celular; legendas (nenhum stream declara legenda); qualidades além
  de 1080p (o configure oferece 4k/sd/cam, mas os testes só devolveram
  1080p).
