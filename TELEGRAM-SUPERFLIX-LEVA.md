# Leva Telegram do Superflix — 6 sites para o King Cine

Data: 2026-12-06 · Testes feitos da VM (curl + Node, sem navegador, sem login).
Títulos de controle: Cidade de Deus (TMDB 598 / `tt0317248`) e Breaking Bad 1x1
(`tt0903747`). O Davi achou os 6 no Telegram do Superflix e apostou que nenhum
vira provider — provavelmente todos usam o Superflix como backend/player.

**Hipótese do Davi: CONFIRMADA.** Os 6 são frontends white-label da mesma rede:
todas as fontes provadas resolvem para exatamente 2 hosts —
`warezcdn.sbs` e `superflixapi.boats` — os mesmos da investigação fechada
`SUPERFLIX-INVESTIGACAO.md` (SuperflixAPI/TopFlix/WarezCDN: só iframe,
WarezCDN 403 + HLS `IP_LOCKED`). Nenhum dos 6 é fonte nova; 3 deles nem são
o site que o nome sugere (ver §1–§6).

## Vereditos

| Site | Veredito | Motivo em uma linha |
|---|---|---|
| `primeflix.lat` | **NÃO PORTÁVEL** | Front Superflix; fontes = warezcdn.sbs + superflixapi.boats (frames 403 da VM). **Não é** o `primeflix.sh` do provider PrimeFlix — outro serviço, mesmo nome. |
| `overflixhd.sbs` | **NÃO PORTÁVEL** | Mesmo kit Vizer; `start` dá 419 da VM; fontes inferidas iguais (não provadas neste host). **Não é** o `overflix.cafe` do GuiRepo (VideoBox/Byse). |
| `pobreflixhd.sbs` | **NÃO PORTÁVEL** | Idem overflixhd.sbs (mesmo kit, `start` 419). **Não é** o PobreFlixTV (`pobreflixtvfilmes.com`). |
| `vizer.makeup` | **NÃO PORTÁVEL** | Front Vizer; fontes provadas = warezcdn + superflixapi (frames 403). **Não é** duplicata do FSHD (outro front, mesmos backends fechados). |
| `boraflix.rest` | **NÃO PORTÁVEL** | Byte-idêntico ao primeflix.lat (só muda a marca); mesmos 2 backends; frames 403. |
| `youcine.quest` | **NÃO PORTÁVEL** | Mesmo kit Vizer; `start` 419; fontes inferidas iguais. Não é a versão web do app YouCine (nenhuma evidência liga os dois). |

## 0. O que os 6 têm em comum (mecanismo único)

Dois kits white-label, mesmo backend:

- **Kit 1 — "Superflix"** (`primeflix.lat`, `boraflix.rest`): homepage ~459 KB,
  Alpine.js + Tailwind, título `<nome> - Filmes Online - Series Online -
  Animes Online`. O rodapé linka `https://superflixonline.lat/` como
  "SuperFlix" e o JS global se chama `window.__SFLIX_CSRF_TOKEN__`.
  As duas homepages são **byte-idênticas exceto a marca** (nome, cor, ícone).
- **Kit 2 — "Vizer"** (`overflixhd.sbs`, `pobreflixhd.sbs`, `vizer.makeup`,
  `youcine.quest`): homepage ~137 KB, player com classe
  `overflix-vizer-player`, rodapé com links cruzados entre os 4 sites
  (sites-irmãos). As 4 homepages são **byte-idênticas exceto a marca**.
- **Mecanismo de reprodução (idêntico nos 2 kits):** a página do título traz
  `data-playbackhandle="ph_..."`; o JS busca o token em `GET /csrf-token`
  e faz `POST /__siteplay/start` com `{handle}` + `X-CSRF-TOKEN`; a
  resposta é `{"ok":true,"sources":[{"label":"Fonte 1","url":"https://
  warezcdn.sbs/__siteplay/frame/pg_..."},{"label":"Fonte 2","url":"https://
  superflixapi.boats/__siteplay/frame/pg_..."}],"expires_in":180}`. O
  player é um `<iframe>` com a URL do frame (expira em **180 s**).
  Áudio Dublado/Legendado aparece nas páginas (CdD tem os dois).
- **Onde a cadeia morre (em todos os 6):** o frame. `warezcdn.sbs` e
  `superflixapi.boats` devolvem **403 "Your request was blocked." (25
  bytes)** a partir da VM — inclusive com headers completos de navegador
  (UA + Accept + Accept-Language + Referer da página do título +
  Sec-Fetch-*). É bloqueio por IP na borda dos hosts de embed, não falta
  de header. Nenhum `.m3u8`/`.mp4` foi alcançado em nenhum site.

## 1. primeflix.lat — NÃO PORTÁVEL

- Homepage 200, 459.671 bytes. Busca funciona: `GET /pesquisar?s=cidade+de
  +deus` → 200, acha `/filme/cidade-de-deus`.
- Filme CdD: página 200 → `start` 200 → Fonte 1 `warezcdn.sbs/__siteplay/
  frame/pg_...`, Fonte 2 `superflixapi.boats/__siteplay/frame/pg_...`.
- Série BB 1x1 (`/episodio/breaking-bad-1x1`): mesmo fluxo, `start` 200,
  as mesmas 2 fontes.
- Frames: 403 (25 bytes) nos 2 hosts, com UA de navegador e com headers
  completos.
- **Não é duplicata do provider PrimeFlix:** o provider do King Cine usa
  `primeflix.sh` (`providers/primeflix.js`) — outro site (Playerjs 21.0.5,
  endpoint `/vvv?id=...&get=video` que dá 302 para o `.m3u8` real,
  busca `/live-search?q=`; homepage sem nenhuma ocorrência de
  `__siteplay`). O `.lat` só reaproveita o nome.

## 2. boraflix.rest — NÃO PORTÁVEL

- Homepage 200, 459.658 bytes — **byte-idêntica à do primeflix.lat** exceto
  marca/cor/ícone (diff: só nome, theme-color, sitemap, author).
- Filme CdD: `start` 200 → Fonte 1 warezcdn.sbs, Fonte 2 superflixapi.boats;
  frames 403 (25 bytes) nos 2 hosts. Mesmo veredito do primeflix.lat.

## 3. overflixhd.sbs — NÃO PORTÁVEL

- Homepage 200, 137.222 bytes (kit 2). `/filme/cidade-de-deus` 200, com
  `data-playbackhandle` e "Dual Audio - Multi Server" (Servidor Principal +
  alternativo), `data-content-restricted="0"` (sem login para este título).
- **Busca não funciona da VM:** `GET /buscar?q=cidade+de+deus` → 200, mas
  0 ocorrências de "Cidade de Deus" — devolve o catálogo sem filtrar
  (paginação até 1558 páginas). Índice título → ID existe via slug
  (`/filme/<slug>`), mas a busca por título não foi provada neste kit.
- **`start` sempre 419:** `{"error":"Sessão de reprodução expirada."}` em
  4 tentativas (ordem página→token→start e token→página→start, e simulando
  sessão completa homepage→página→token→start). A página e a homepage não
  setam cookie; só o `/csrf-token` cria a sessão — e mesmo assim o handle
  é rejeitado. Causa exata não identificada (possível vínculo do handle à
  sessão/IP que a VM não reproduz); não é falta de login
  (`content-restricted=0`).
- **Fontes não provadas diretamente neste host** — inferidas iguais às do
  vizer.makeup (§5): mesmo kit, mesmo `__siteplay`, mesmos sites-irmãos.
- **Não é o Overflix do GuiRepo:** o `overflix.cafe` investigado lá era
  VideoBox (busca AJAX, `playerData` → MixDrop/DoodStream/Byse PoW 16).
  O `.sbs` é outro backend com o mesmo nome.

## 4. pobreflixhd.sbs — NÃO PORTÁVEL

- Homepage 200, 137.403 bytes — byte-idêntica à do overflixhd.sbs exceto a
  marca. Filme CdD: página 200 com handle, `start` 419 (mesmo erro do
  overflix). Fontes inferidas iguais (não provadas neste host).
- **Não é o PobreFlixTV:** o investigado no GuiRepo era
  `pobreflixtvfilmes.com` → Plenoflu/VaiQueCol + WebView. O `.sbs` é outro
  backend com o mesmo nome.

## 5. vizer.makeup — NÃO PORTÁVEL

- Homepage 200, 126.156 bytes (kit 2). O título usa outro esquema de URL:
  `/filmes/online/cidade-de-deus-dublado-403` (o overflix linka essa mesma
  URL no rodapé como site-irmão).
- Filme CdD: `start` **200** → Fonte 1 `warezcdn.sbs/__siteplay/frame/
  pg_...`, Fonte 2 `superflixapi.boats/__siteplay/frame/pg_...`. Frames
  403 (25 bytes) nos 2 hosts. **É o único kit-2 onde o `start` funcionou
  da VM** — e prova que os 4 sites do kit 2 devolvem os mesmos 2 backends.
- **Não é duplicata do FSHD:** o FSHD do King Cine vem do modelo
  Vizer/`fshd.link` (HLS direto + Abyss, provado ponta a ponta). O
  `vizer.makeup` é outro front (white-label `__siteplay`) sobre os
  backends fechados WarezCDN/SuperflixAPI. Nome igual, fonte diferente.
- **Não é o Vizer do plugin do GuiRepo** (`vizer.courses`, 403 em tudo).

## 6. youcine.quest — NÃO PORTÁVEL

- Homepage 200, 137.041 bytes — byte-idêntica à do overflixhd.sbs exceto a
  marca. Filme CdD: página 200 com handle, `start` 419 (mesmo erro).
  Fontes inferidas iguais (não provadas neste host).
- O YouCine é um app conhecido (YouCine TV), mas **nada liga este site ao
  app**: a homepage é o mesmo kit white-label dos outros 3, sem menção ao
  app. Tratar como mais um front da rede, não como versão web do YouCine.

## 7. O que falta (para fechar de vez)

1. **Probe no BeamUp (só com aprovação do Davi — rota temporária
   `/_probe-*` + 1 deploy):** os frames (`warezcdn.sbs` e
   `superflixapi.boats`) são o único passo não provado — se o IP do BeamUp
   passar no WAF deles, o frame carrega e aí se vê o que há dentro (o
   player HLS ou outro iframe).
2. **Mesmo que o probe passe, o port continua bloqueado:** os backends são
   os da entrada "SuperflixAPI/TopFlix/WarezCDN" do NÃO PODE
   (SuperflixAPI só-iframe; WarezCDN HLS `IP_LOCKED`). Reabrir exigiria
   reversão explícita do Davi **e** a prova do vídeo final (master `.m3u8`
   200 + `#EXTM3U` ou MP4 com `ftyp`) a partir do BeamUp — não só o frame.
3. **Teste no celular do Davi** (opcional): os 6 abrem no navegador e o
   player toca lá — mas isso só prova o front para IP residencial, como
   no Netcine; o addon roda no BeamUp, então o celular não destrava nada
   sozinho.

## 8. Arquivos e comandos desta investigação

- Scripts (descartáveis, em `/tmp/leva6/`): `siteplay.js` (só o `start`),
  `siteplay2.js` (start + segue os frames na hora — expira em 180 s).
  O fluxo que funciona: página → `GET /csrf-token` → `POST
  /__siteplay/start` com `{handle}` + `X-CSRF-TOKEN` + cookies da sessão
  do `/csrf-token`, tudo no mesmo `fetch` (curl com cookie-jar falhou com
  419 mesmo no primeflix.lat — a sessão tem que ser a do `/csrf-token`).
- Homepages salvas em `/tmp/leva6/*.html` (não commitadas).
