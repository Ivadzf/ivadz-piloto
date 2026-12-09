# Verificação de todos os "não portáveis" — funcionam de verdade?

Data: 2026-12-08 · Re-testes ao vivo feitos da VM nesta data (curl/Node, sem
navegador, sem login). Títulos de controle: Cidade de Deus TMDB 598 /
tt0317248 e Breaking Bad 1x1 tt0903747 (doramas: Pousando no Amor TMDB 94796).

**A distinção que decide tudo** (pedido do Davi): "não portável" até aqui
quase sempre significou "o servidor não consegue extrair a URL do vídeo".
Mas **repo de plugins (Nuvio)** roda DENTRO do app, NO CELULAR do Davi — o
fetch sai do IP residencial/móvel dele, então gate de IP NÃO barra.
**Addon King Cine** roda NO SERVIDOR BeamUp (IP de datacenter) — gate de IP
barra de verdade. A pergunta desta verificação foi: **o source FUNCIONA de
verdade (o vídeo toca) quando acessado do contexto certo?**

**Resultado em uma frase: 2 viram candidatos ao plugin repo (Rivo, Netcine),
2 viram candidatos ao addon (doramasonline legendado, Seekee), 9 precisam de
um teste exato, o resto fecha.**

| Classificação | Quantidade | Itens |
|---|---|---|
| **PLUGIN** (funciona do celular — candidato ao repo de plugins) | 2 | Rivo, Netcine |
| **ADDON** (funciona do BeamUp — candidato ao addon) | 2 | doramasonline (legendado), Seekee |
| **PRECISA TESTE** (teste exato especificado) | 9 | SeuSeriaDoTV, RedeCanais, Doramogo, Mega Filmes HD, GoFlix, cineveo, megaembed, vaqueirofilmes, dooplay |
| **FECHADO** | 24 | Ver tabela |
| **DUPLICADO** (já coberto) | 3 | Vizer (FSHD), ComandoPlay, FirePlayer (leg playerflix) |

## Tabela master (40 itens)

| Item | Bloqueador original | Evidência (celular / IP residencial) | Classificação nova | Teste que falta |
|---|---|---|---|---|
| **Rivo** (`rivo.st`) | `/api/source` 403 nos 5 servidores, da VM e do BeamUp (probe já rodou) | Plugin funciona no celular do Davi (IP residencial); sem login/token/captcha na cadeia | **PLUGIN** | Nenhum p/ decidir — escrever o provider e testar no Nuvio |
| **Netcine** (`netcine.bid`, player `zorel`) | Player 200 com 0 bytes da VM e do BeamUp (probe) | Player carrega no celular (quadro + botões Dub/Leg); curl no Termux: 200 com **3.302 bytes** | **PLUGIN** | Confirmar a extração: curl no Termux salvando o corpo, procurar `.m3u8`/`.mp4` |
| **SeuSeriaDoTV** (`myembed.biz`) | myembed com gate por IP (página estacionada p/ datacenter) | Vídeo TOCA no celular do Davi via myembed, após timers de anúncio | **PRECISA TESTE** | Termux: curl em `myembed.biz/serie/1396/1/1`, procurar `.m3u8`/`.mp4` no corpo |
| **RedeCanais** (TV e VOD) | Espelhos com challenge Cloudflare; probe no BeamUp fechou | Nenhuma evidência de celular registrada | **PRECISA TESTE** | Abrir `www10.redecanaistv.in` no celular; se carregar, cadeia DooPlayer por curl no Termux |
| **Doramogo** (`doramogo.net`) | Todo `.ts` é o mesmo decoy de 2 s (md5 `e660ca41…`); probe no BeamUp confirmou | Nenhuma evidência de celular registrada | **PRECISA TESTE** | Abrir o ep 2 de Conspiração do Amor no celular e ver se toca o vídeo real |
| **Mega Filmes HD** (`megafilmeshdonline.art`) | myembed.biz devolve página estacionada; probe no BeamUp confirmou | Nenhuma deste site; precedente do SeuSeriaDoTV (mesmo myembed serve p/ IP móvel) | **PRECISA TESTE** | Mesmo teste do myembed do SeuSeriaDoTV + abrir BB 1x1 no celular |
| **GoFlix** (`goflix50.lol`) | Cloudflare bloqueia 100% dos requests da VM (403 duro) | Davi abriu no celular: servidores SuperFlix, MyEmbed, Embedplay anotados; nenhuma URL de vídeo capturada | **PRECISA TESTE** | DevTools/rede no celular: capturar o iframe de cada servidor + a URL final do vídeo |
| **HypeTV BR** | Turnstile obrigatório + servidor Xtream e credenciais escondidos no servidor | Nenhuma | **FECHADO** | Nenhum |
| **RedeMovies** | Playback exige login (401) | Nenhuma | **FECHADO** | Nenhum |
| **RedeToons** | Login obrigatório | O celular já foi o teste — Davi confirmou o login no celular (2026-11-10) | **FECHADO** | Nenhum |
| **CineJoy** (`cinejoy.pk`) | FEM exige token por usuário (login); fallbacks com selo ECDH + AES-GCM | Nenhuma (não é gate de IP) | **FECHADO** | Nenhum |
| **watched.cx** | Turnstile + fingerprint + confirmação humana cross-device | Nenhuma | **FECHADO** | Nenhum (o 503 segue sem confirmação, irrelevante) |
| **freekz.to** | Embed `1embed.lol` exige Turnstile + PoW + shield + POST assinado | Nenhuma | **FECHADO** | Nenhum |
| **ucinema.so** | Embeds exigem Turnstile por desenho; tudo em inglês, sem dublado | Nenhuma | **FECHADO** | Nenhum |
| **encontrei.me** | Não é streaming: fórum fechado atrás de login + hCaptcha | Nenhuma | **FECHADO** | Nenhum |
| **Superstream** | Upstream `auth.dnskode.com` sumiu do DNS | Nenhuma — NXDOMAIN global (re-checado 2026-12-08, serial SOA inalterado) | **FECHADO** | Nenhum (só o autor ressuscita) |
| **embedplayer2.xyz** | Entrega o vídeo, mas sem índice público título → hash | Entrega viva (master do hash conhecido → 200); falta o índice | **FECHADO** | Só a hipótese do atalho GStream (ver §4) |
| **SuperflixAPI / TopFlix antigo / WarezCDN** | Só iframe, sem endpoint de vídeo; `start` 419; WarezCDN 403 WAF + HLS `IP_LOCKED` + sem índice | Nenhuma (warezcdn/superflixapi seguem 403; `topflix2.cyou` vivo, cadeia trava no `start`) | **FECHADO** | Nenhum |
| **Streamverde** | Só lista players que o repo já tem; só abre como Googlebot | Nenhuma (403 UA normal, 200 Googlebot — igual a antes) | **FECHADO** | Nenhum |
| **Vizer (a) `vizer.makeup`** | Front white-label; backends warezcdn + superflixapi (frames 403) | Nenhuma | **FECHADO** | Nenhum |
| **Vizer (b) plugin `vizer.courses`** | 403 em tudo (Cloudflare) | Nenhuma (raiz segue 403) | **FECHADO** | Nenhum |
| **Vizer (c) `vizer.love`/FSHD** | — | Já portado no King Cine (v0.5.0–v0.6.0, confirmado no celular) | **DUPLICADO** | Nenhum |
| **Leva Telegram Superflix (6 sites)** | Frontends white-label; backends warezcdn + superflixapi (NÃO PODE); `start` 419 em 3 dos 6 | Nenhuma nova; evidência CONTRA o 419 ser gate de IP (mesmo IP passa em 3 dos 6 hosts) | **FECHADO** (grupo) | Testes condicionais A (celular) e B (probe BeamUp) — ver §4 |
| **Overflix** | Byse PoW 16 (18–87 s); MixDrop/DoodStream 403 | Nenhuma | **FECHADO** | Nenhum |
| **NoveFlix** | Site mudou de tema, 0 episódios; só novelas | Nenhuma | **FECHADO** | Nenhum |
| **PobreFlixTV** | Plenoflu/VaiQueCol/SuperFlix/Warez todos 403; resto é WebView | Nenhuma | **FECHADO** | Nenhum |
| **BluDVPlay2** | Site 403 WAF, `mgeb.lat` morto, `embedplayapi.top` em challenge | Nenhuma | **FECHADO** | Nenhum |
| **ReiDosEmbeds** | JS ofuscado, só TV ao vivo (fora do escopo VOD) | N/A | **FECHADO** | Nenhum |
| **ComandoPlay** | Funciona parcialmente, mas duplicata | BrStream S1E1 720p provado | **DUPLICADO** | Nenhum |
| **AmyFlix** (fork) | Nicho GL; CdD sem resultado | Cadeia DooPlay funciona no nicho dela | **FECHADO** | Nenhum |
| **FirePlayer** (fork) | playerflix = duplicata do EmbedMovies; GStream morre no embedplayer2; plenoflu sem URL | Nenhuma | **DUPLICADO + FECHADO** | Só o atalho GStream (ver §4) |
| **TokyVideo** (fork) | Portal de vídeos de usuários, não catálogo | Nenhuma | **FECHADO** | Nenhum |
| **Pobreflix-NixPlay** (fork) | Morto — nixplay virou Xtream (401) | Morte confirmada 2026-12-07 | **FECHADO** | Nenhum |
| **cineveo** (`cineveo.cfd`, fork) | Cloudflare 403 na raiz, na API e no secundário | Fork: filme 5/5, tv 4/5 (2026-11-23); API JSON limpa | **PRECISA TESTE** (viés PLUGIN) | Celular: abrir a API no navegador; ou probe BeamUp |
| **megaembed** (`megaembed.com`, fork) | Cloudflare "Just a moment..." 403 nos 2 espelhos; `mgeb.lat` morto | Fork: filme 3/5, tv 5/5 (2026-11-20); cadeia HTTP pura | **PRECISA TESTE** (viés PLUGIN) | Celular: abrir `/embed/598`; ou probe BeamUp |
| **vaqueirofilmes** (`vaqueirofilmes.com`, fork) | `embedplayapi.top/embed/598` → 403 com challenge; tudo antes funciona da VM | Fork: filme 3/5 (2026-11-20); fluxo Byse já provado no addon (Pomfy) | **PRECISA TESTE** (viés PLUGIN) | Celular: abrir o embed; ou probe BeamUp (embed + `ajax/get_stream_link`) |
| **dooplay** (meta, 5 sites, fork) | **MUDOU:** plenoflu agora dá 403 "Acesso proibido." (16 B) da VM (era 200); cadeia até ele segue provada; 3/5 morrem no myembed | Fork: filme 4/5, tv 2/5 (2026-11-23) | **PRECISA TESTE** | Celular: abrir o plenoflu; ou probe BeamUp no plenoflu (decide o addon) |
| **doramasonline** (`doramasonline.net`, fork) | **BLOQUEADOR CAIU:** episódios renderizam; ajax + booonceivu JSON 200; master e segmento 0 do LEGENDADO 200 (744 KB) — só o DUBLADO dá 403 Akamai no segmento | Master LEG 200 + segmento 0 **200, 744.104 B, `video/MP2T`**; 15 legendas PT no LEG | **ADDON** (legendado; PLUGIN também) | Só o DUBLADO precisa de teste no celular |
| **Seekee** (Cuevana/Onfilom) | **BLOQUEADOR CAIU:** busca assinada reimplementada em Node (200, `code=00000`); master 200 + segmento 0 **200, 822.312 B, `video/MP2T`** (CdD dublado, 3 qualidades) | Espelho `es.cuevana4br.com` 200; fork 5/5 + 5/5 | **ADDON** (provado; PLUGIN também) | Probe de confirmação no BeamUp antes de portar |
| **UltraCineTV** (Abyss) | **SITE MORTO:** `ultracinetv.lat` e `painel-aso.sbs` sem registros A nem AAAA (DNS vazio) | Abyss vivo, mas já portado via FSHD/FilmeFlix — nada de novo | **FECHADO** | Nenhum |

## 1. Candidatos ao repo de plugins (2)

### Rivo — PLUGIN
Cadeia: `GET /api/servers?v=7` e `GET /api/source/movie/<tmdbId>?server=<id>`
(séries: `/api/source/tv/<tmdbId>?s=<s>&e=<e>&server=<id>`) com UA Chrome 137,
`Accept: application/json, text/plain, */*`, `X-Requested-With: XMLHttpRequest`,
`Referer: https://f.rivo.st/`, `Origin: https://f.rivo.st` (o `Referer` certo tem
o `f.`). Parse de `{sources, subtitles}`; HLS com master validado (`#EXTM3U`),
MP4 direto; legendas com prioridade PT-BR (0); fresco por request. Re-teste da
VM hoje: `/api/servers` 200/153 bytes, `/api/source` 403/21 bytes p/ CdD e BB
1x1 — o 403 é gate de IP no endpoint de fonte, não muro por desenho. **Regras:**
EN-first, mas o Davi aprovou o inglês como exceção para um substituto do
MovieBox; o código prevê PT (`"(Portuguese Brazil)"` → Dublado, legenda PT-BR
= 0), a provar por título depois do port. Não é provider removido — não se
aplica a regra de não republicar. Ver `RIVO-REVISAO.md`.

### Netcine — PLUGIN
Cadeia: busca `?s=<título>` (ou WP API) → página do título → iframe
`hlsarchive.php?n=<CODE>&p=zorel` (cookie fixo `XCRF=XCRF`) → extrair a URL do
vídeo do corpo do player. Re-teste da VM hoje: home 200/8.477 bytes, player
200/0 bytes — o muro continua igual. Evidência de celular: o player CARREGA no
navegador (quadro + botões Dublado/Legendado) e o curl no Termux deu 200 com
**3.302 bytes**. Ponto não provado: se a URL do vídeo está dentro desses 3.302
bytes — o blob `janela11.min.js` (51 KB, ofuscado, URLs em runtime) nunca foi
destrinchado; se o stream só nascer em runtime, cai para FECHADO. **Regras:**
PT-BR, sem login/captcha/credencial. O Netcine já foi provider do repo e foi
removido na v2.11.4 por motivo técnico (fonte de busca morta), não por ordem do
dono — mesmo assim, o reingresso deve ser confirmado com o Davi. Ver
`NETCINE-INVESTIGACAO.md`.

## 2. Candidatos ao addon (2) — bloqueador caiu nesta verificação

### doramasonline — ADDON (legendado provado da VM; PLUGIN também)
Provas (VM, 2026-12-08): ficha 200/217.085 B com 16 links de episódio; página
do ep 1 200/201.929 B, opções DUBLADO (post 974, nume 1) e LEGENDADO (post 974,
nume 2); `doo_player_ajax` 200/138 B nos dois, `embed_url` =
`hhttps://lara151wqe5113115das.booonceivu.shop/?id=...` (**cortar um `h`**);
booonceivu JSON 200 (3 mídias HLS + 15 legendas PT no LEG); master LEG 200 +
**segmento 0 LEG 200, 744.104 B, `video/MP2T`**. DUBLADO: master 200, mas
segmento 0 → 403 Akamai (gate de IP). Provider: `providers/doramasonline.js`
(busca → ficha → ep → ajax → booonceivu JSON com `Accept: application/json`,
HLS pelo proxy + `.vtt`, fresco por request — URLs assinadas `hdnts`). Teste
que falta (só p/ o DUBLADO): abrir o ep 1 de Pousando no Amor no celular,
opção DUBLADO, dar play. Probe BeamUp opcional de confirmação.

### Seekee — ADDON (provado da VM; PLUGIN também)
Provas (VM, 2026-12-08): busca assinada **reimplementada em Node** (RSA-1024
raw + AES-128-ECB + MD5) → 200, `code=00000`; CdD → 5 hits, incluindo `[Áudio
Português-BR] Cidade de Deus`; espelho `es.cuevana4br.com` 200,
`__NEXT_DATA__` com `mediaInfoList` (CdD-dub: 3 — GROOT_SD/LD/FD); **master SD
CdD-dub 200, 161.658 B, #EXTM3U; segmento 0 200, 822.312 B, `video/MP2T`**
(LD 538.620 B, FD 377.504 B — todos 200). Host da mídia mudou desde a análise
anterior (era `delivery-limit.cuevana19.com` 403 Akamai, agora
`c4-limit.cuevana4br.com` 200 — o 403 pode voltar se o host rotacionar).
Provider: `providers/seekee.js` (busca assinada com `node:crypto` RSA raw +
AES-128-ECB, espelho `es.cuevana4br.com`, fresco por request — URLs assinadas
`hdnts`, ~3 h). Teste que falta: **probe de confirmação no BeamUp antes de
portar** (busca assinada CdD → espelho → master SD → segmento 0; esperar 200
em todos). Celular opcional.

## 3. PRECISA TESTE (9) — testes exatos

### O teste do myembed (decide 3 de uma vez: SeuSeriaDoTV + Mega Filmes + GoFlix/MyEmbed)
No Termux do Davi:
`curl -s -A "<UA Android>" -H "Referer: https://seuseriadotv.xyz/episodios/breaking-bad-a-quimica-do-mal-1x1/" "https://myembed.biz/serie/1396/1/1" -o /sdcard/myembed-player.html`
e depois `grep` por `.m3u8`/`.mp4` no corpo. Se houver URL → **PLUGIN (os
três)**; se só após JS/timer → FECHADO. Complemento p/ Mega Filmes: abrir BB
1x1 no celular e ver se o player carrega o vídeo.

### RedeCanais (2 passos)
(1) Abrir `https://www10.redecanaistv.in/` no navegador do celular — se cair no
challenge também lá → FECHADO em todos os contextos. (2) Se carregar, curl no
Termux da página do canal → procurar `player_api`/`data-post` → chamar a API
DooPlayer e ver se devolve `embed_url`. Só com (1)+(2) positivos vira PLUGIN —
e ainda depende da decisão de escopo do Davi (TV ao vivo no repo de plugins;
a rota Vulgata com sessão não vale p/ plugin porque o sandbox do Nuvio não
persiste cookies).

### Doramogo (celular)
Abrir `https://www.doramogo.net/series/conspiracao-do-amor-2025-legendado/temporada-1/episodio-02`
no navegador do celular e ver se o episódio toca com o vídeo real (~30 min).
Se tocar → PLUGIN; se tocar só o clipe de 2 s ou falhar → FECHADO.

### GoFlix (celular, DevTools/rede)
Abrir `https://goflix50.lol/`, buscar CdD e BB 1x1, anotar a URL da página do
título, a URL real do iframe de cada servidor (SuperFlix, MyEmbed, Embedplay)
e a URL final do vídeo (`.m3u8`/`.mp4`) de ao menos um servidor. Se o MyEmbed
entregar URL → PLUGIN via myembed (mesmo resolvedor do teste acima); se só o
SuperFlix entregar → investigar o host real dele antes de classificar. Para o
addon, faltaria ainda um probe no BeamUp (rota temporária `/_probe-goflix`, só
com aprovação do Davi).

### cineveo (celular ou probe)
Celular: abrir `https://cineveo.cfd/api?action=details&type=movie&id=598` →
JSON com `servers.dub`/`leg` = PLUGIN. Probe BeamUp (a aprovar): GET na mesma
URL com `Referer: https://cineveo.cfd/` → 200 + `"servers"` = ADDON.

### megaembed (celular ou probe)
Celular: abrir `https://megaembed.com/embed/598` → página com `var sources` =
PLUGIN. Probe BeamUp (a aprovar): GET em `megaembed.com/embed/598` e
`mgb.space/embed/598` → 200 + `file` = ADDON.

### vaqueirofilmes (celular ou probe)
Celular: abrir `https://embedplayapi.top/embed/598` → player com
`data-movie-id` + servidor = PLUGIN. Probe BeamUp (a aprovar): GET no mesmo
embed (Referer `?video=1`) e depois
`GET /ajax/get_stream_link?id=<server>&movie=<id>&is_init=false&captcha=&ref=`
→ `success: true` + `link` = ADDON.

### dooplay (celular ou probe)
Celular: abrir `https://plenoflu.com/movie/598` → player com vídeo = PLUGIN
(leg plenoflu). Probe BeamUp (a aprovar — e é o teste mais barato e decisivo
aqui): GET `https://plenoflu.com/movie/598` → 200 com vídeo extraível = ADDON;
403 = addon fechado.

### doramasonline — só o DUBLADO (celular)
Abrir `https://doramasonline.net/br/episodio/pousando-no-amor-temporada-1-episodio-1/`,
opção DUBLADO, play → se tocar, o dublado também vale (o 403 é gate de IP).
Legendado já provado (ver §2).

## 4. Condicionais (só se o Davi insistir)

### Atalho GStream → embedplayer2 (único com potencial de reabrir algo no grupo C)
Reler o provider fireplayer da fork (`brunosoares9/nuvio-fontes-ptbr-plugin`,
`src/providers/fireplayer*`) para extrair o endpoint GStream e o `POST /stream`
com `idS`; resolver o hash de BB 1x1 (`tt0903747:1:1`) pelo GStream;
`GET https://embedplayer2.xyz/cdn/hls/<hash>/master.m3u8` — se der 200 com
`#EXTM3U` e variante 720p, o leg GStream vira candidato (com ressalvas: áudio
sem rótulo, dependência do backend GStream de terceiro).

### Leva Telegram — teste A (celular) e B (probe BeamUp)
- **A:** no Chrome do celular, abrir `https://primeflix.lat/filme/cidade-de-deus`
  e `https://vizer.makeup/filmes/online/cidade-de-deus-dublado-403`, tocar o
  play, anotar se o seletor de fontes aparece, se o vídeo toca e qual fonte
  tocou; repetir com BB 1x1. Prova só que o front funciona num navegador real
  — NÃO reabre o port sozinho.
- **B:** probe no BeamUp (só com aprovação do Davi): dentro dos 180 s de um
  `start`, `GET` as duas URLs de frame (`warezcdn.sbs/__siteplay/frame/pg_…`
  e `superflixapi.boats/__siteplay/frame/pg_…`) a partir do BeamUp.
- **Só reabriria se:** A e B positivos **e** extração de URL direta de vídeo
  de dentro do frame **e** reversão explícita do Davi da entrada NÃO PODE
  para estes backends. Sem os três juntos, continua FECHADO.

## 5. FECHADO — por motivo (uma linha cada)

- **HypeTV BR:** Turnstile obrigatório + servidor Xtream e credenciais escondidos no servidor — nem sem o gate haveria fonte pública.
- **RedeMovies:** `/api/play/` 401 "Faça login para assistir" sem sessão; catálogo aberto, mas sem vídeo.
- **RedeToons:** login obrigatório — o celular já foi o teste (Davi confirmou o login no celular, 2026-11-10).
- **CineJoy:** FEM exige token por usuário (login); fallbacks exigem selo ECDH + AES-GCM; não é gate de IP. MovieBox FICA.
- **watched.cx:** Turnstile + fingerprint + confirmação humana cross-device; o 503 segue sem confirmação, irrelevante. MovieBox FICA.
- **freekz.to:** embed `1embed.lol` exige Turnstile + PoW + shield + POST assinado; provedor beech nem é usado pelo player.
- **ucinema.so:** embeds exigem Turnstile por desenho; todas as fontes em inglês, sem dublado (PT-only).
- **encontrei.me:** nem é streaming — fórum fechado atrás de login + hCaptcha.
- **Superstream:** NXDOMAIN global (re-checado 2026-12-08, serial SOA inalterado) — só o autor ressuscita.
- **embedplayer2.xyz:** entrega viva (master 200), mas sem índice público título → hash.
- **SuperflixAPI / TopFlix antigo / WarezCDN:** só iframe, sem endpoint de vídeo; `start` 419; WarezCDN 403 + HLS `IP_LOCKED` + sem índice. (O TopFlix NOVO `topflix.actor` já está portado na v0.9.0 — outro site.)
- **Streamverde:** só lista players que o repo já tem; só abre como Googlebot.
- **Vizer (a) `vizer.makeup`:** front white-label sobre warezcdn + superflixapi, ambos fechados.
- **Vizer (b) plugin `vizer.courses`:** 403 em tudo, antes de qualquer passo.
- **Overflix:** Byse PoW 16 (18–87 s) + MixDrop/DoodStream 403; nada provado ponta a ponta.
- **NoveFlix:** site mudou de tema, 0 episódios; só novelas.
- **PobreFlixTV:** Plenoflu/VaiQueCol/SuperFlix/Warez todos 403; resto é WebView.
- **BluDVPlay2:** site 403 WAF, `mgeb.lat` morto, `embedplayapi.top` em challenge.
- **ReiDosEmbeds:** JS ofuscado, só TV ao vivo — fora do escopo VOD.
- **AmyFlix:** nicho GL; CdD sem resultado — não é fonte geral.
- **TokyVideo:** portal de vídeos de usuários, não catálogo.
- **Pobreflix-NixPlay:** morto — nixplay virou Xtream (401).
- **UltraCineTV:** front e painel sem DNS (sem A nem AAAA); o Abyss já está portado via FSHD/FilmeFlix.

## 6. DUPLICADO (já coberto — nenhum teste muda)

- **Vizer (c) `vizer.love`/FSHD:** já no King Cine como FSHD (v0.5.0–v0.6.0). Não existe fonte "Vizer" portável fora dele.
- **ComandoPlay:** BrStream = CineAgora, FirePlayer = EmbedMovies.
- **FirePlayer (leg playerflix):** duplicata exata do EmbedMovies (o resto do meta-provider está fechado).

## 7. O que mudou na `LISTA-PORTAR.md` com esta verificação

- **Seekee (§2 → §1):** bloqueador caiu — busca assinada + master + segmento 0 200 da VM. Portável, falta o "vai" do Davi + probe de confirmação no BeamUp.
- **doramasonline (§2 → §1):** bloqueador caiu — legendado provado ponta a ponta da VM. Portável, falta o "vai" do Davi (dublado precisa de teste no celular).
- **UltraCineTV (§2 → §3):** morto no DNS — FECHADO.
- **dooplay (§2):** bloqueador mudou — plenoflu agora dá 403 "Acesso proibido." da VM (era 200 sem URL extraível).
- **Rivo e Netcine (§3):** anotação de que são candidatos ao **repo de plugins** (o veredito p/ o addon não muda — continuam fechados lá).

## Fontes desta verificação

- Relatórios originais (relidos + re-testados da VM em 2026-12-08): `RIVO-REVISAO.md`, `NETCINE-INVESTIGACAO.md`, `SEUSERIADOTV-INVESTIGACAO.md`, `GUIREPO-REDECANAIS-ANALISE.md`, `LEVA-5-SITES.md`, `GOFIX50-INVESTIGACAO.md`, `HYPETV-INVESTIGACAO.md`, `REDEMOVIES-INVESTIGACAO.md`, `CINEJOY-INVESTIGACAO.md`, `FREEKZ-INVESTIGACAO.md`, `SUPERSTREAM-INVESTIGACAO.md`, `EMBEDPLAYER2-INVESTIGACAO.md`, `SUPERFLIX-INVESTIGACAO.md`, `VIZER-INVESTIGACAO.md`, `TELEGRAM-SUPERFLIX-LEVA.md`, `GUIREPO-PROVIDERS-ANALISE.md`, `BRUNOSOARES-FORK-ANALISE.md`.
