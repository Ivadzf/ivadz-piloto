# Leva lietbr #3 — 6 sites (2026-12-09)

Data: 2026-12-09 ~00:23–00:45 -03. Método: só curl da VM, sem navegador, sem login, sem furar captcha/Turnstile. Títulos de referência: Cidade de Deus (TMDB 598) e Breaking Bad 1x1 (TMDB 1396). Um investigador por site; relatórios parciais em `/tmp/leva3/`.

## Resumo

| Site | Veredito |
|---|---|
| `filmesgratishd.net` | **PRECISA DE PROVA** — curl 52 + 403 CF no redirect p/ playseries2.site; nada visível da VM |
| `filmesonlinex.wf` (+ `filmeseries.online` estacionado) | **CANDIDATO A PLUGIN (prioridade baixa); NÃO p/ o addon** — cadeia provada, mas HLS OK.ru IP-bound + challenge CF + CdD/BB ausentes |
| `playseries2.site` | **PRECISA DE PROVA** — 403 Cloudflare em 100% das rotas da VM; catálogo grande, kit desconhecido |
| `cinegratis.tv` | **NÃO PORTÁVEL** — domínio estacionado (redirect farm); **mas `cinegratis.co` é PORTÁVEL p/ addon** (cadeia provada ponta a ponta) |
| `superflixapi.one` | **NÃO PORTÁVEL** — mesmo SuperflixAPI (rotação .one → .monster → .fun → .boats), iframe + Turnstile por desenho |
| `filmeseries.online` | Domínio estacionado (ParkLogic) — o site real é o `filmesonlinex.wf` (ver §2) |

## §1. Filmes Grátis HD (`filmesgratishd.net`) — PRECISA DE PROVA

- **O que foi visto:** nada. `GET https://filmesgratishd.net/` → TLS 1.3 OK, certificado válido, GET enviado → "Empty reply from server" (**curl 52, 0 bytes**, 7+ tentativas; `http://` timeout 20 s; `www` e `/robots.txt` iguais). A 1ª execução com `-L` devolveu uma página de bloqueio Cloudflare de **4.551 bytes cujo texto diz "You are unable to access playseries2.site"** — redirect p/ `playseries2.site` indicado, não provado por header (o `Location` nunca foi capturado).
- **`playseries2.site` (destino aparente):** **403 duro da Cloudflare, 4.551–4.552 B**, em desktop, mobile, sem UA, www, http e IPv6; `/?s=cidade+de+deus` e `/sitemap.xml` idem. Página "Attention Required! / Sorry, you have been blocked", sem código de erro numérico, sem script de challenge JS nem widget Turnstile — bloqueio duro estilo 1020 (regra de firewall), não challenge interativo. Só o `/robots.txt` passa (**200, 2.676 B**, boilerplate gerenciado pela Cloudflare, sem sitemap nem pista de kit).
- **Kit, catálogo, CdD/BB, player/embed e URL de vídeo: todos DESCONHECIDOS.** Nenhuma credencial/token/chave vista (nada foi devolvido além do bloqueio).
- **Prova que falta (em ordem):** (1) **Termux no celular do Davi** (IP residencial/móvel) — `curl -sS -L -A '<UA mobile>' -o ~/fg.html -w 'HTTP %{http_code} size %{size_download} final %{url_effective}\n' https://filmesgratishd.net/`; se der 200 com HTML real, seguir p/ a ficha de CdD e o player; se também der 403/52, abrir no navegador do celular e dizer o que carrega. (2) Alternativa: **probe no BeamUp** (só com aprovação dele); se o BeamUp também levar 403/52, o veredito vira NÃO PORTÁVEL.

## §2. Filmes Online X (`filmesonlinex.wf`) — CANDIDATO A PLUGIN (prioridade baixa); NÃO p/ o addon

- **O que é:** WordPress + tema **ToroFlix**, PHP 8.3.37, LiteSpeed Cache, Yoast SEO, PT-BR (`og:locale pt_BR`). **11.410 filmes + 246 séries** (sitemaps Yoast). Espelho `filmesonlinex.me`. Sem login, sem paywall, sem credencial embutida (só nonce WP do `admin-ajax.php`, valor não reproduzido).
- **Cadeia provada da VM (filme):** ficha `/movies/<slug>/` → `POST /wp-admin/admin-ajax.php` (`action=action_player_change`, `id=<postid>`, `key`, `typ=movie`) → `GET /?trembed=<key>&trid=<postid>&trtype=1` (200, 1.735 B) → iframe **`ok.ru/videoembed/<id>`** (opção "OK") ou **`player.abyssplayer.com/<id>`** (opção "PLAYER"). Ex.: "Como Roubar um Banco 2" (postid 45786), "Viva Marília" (46494). **OK.ru:** página do embed 200 (40.505 B) → HLS assinado em `vd489.okcdn.ru` → **GET 200, 1.663 B, `application/x-mpegURL`** (playlist-mestre válida, 6 renditions até 1080p) + **Range 206**. **Abyss:** player 200 (9.817 B), JWPlayer via `iamcdn.net`, sem URL estática no HTML — a extração NÃO foi provada p/ este embed específico (o King Cine já decifra Abyss em geral).
- **Série (CdD: A Luta Não Para 1x1):** ficha → temporada → episódio `/episode/<slug>-1x1/` → só 1 opção (`PORTUGUÊS HD • ABYSSPLAYER`, `?trembed=0&trid=136808&trtype=2`) → iframe `abyssplayer.com/oXQovNmI3`. Episódios = só Abyss neste teste.
- **CdD (filme 2002) e Breaking Bad: AUSENTES** (só a série CdD: A Luta Não Para e o filme El Camino). Busca do site funciona (`action_search_suggest`, POST, 200). Não há TMDB id nas fichas — mapeamento por busca de título.
- **Bloqueio:** Cloudflare **managed challenge intermitente** ("One moment, please...", reload JS em 5 s; ou 403, 1.675 B, openresty). Homepage 3/3 challenge; páginas/sitemaps/AJAX passam em ~50–70% das tentativas, quase sempre dentro de 1–4 retries com sleep. Não é Turnstile (nenhum marcador em nenhuma resposta).
- **Por que NÃO p/ o addon:** (1) o challenge atinge IP de datacenter — o BeamUp sofreria o mesmo que a VM; (2) o HLS do OK.ru é assinado, expira em ~24 h e é **amarrado ao IP de quem extraiu (`srcIp`)** — gerado no servidor, daria 403 no celular sem proxy de vídeo; (3) o outro host, Abyss, já é coberto por FSHD/FilmeFlix/Pomfy; (4) CdD e BB ausentes do catálogo.
- **Por que candidato a plugin (prioridade baixa):** cadeia pública, sem login, client-side — no celular o IP residencial tende a passar o challenge e o `srcIp` bate com o IP do player; o host OK.ru é novo no repo; catálogo grande. Baixa prioridade porque metade do conteúdo (Abyss) duplica providers existentes e os títulos de referência faltam.
- **Provas que faltam:** (1) **Termux no celular do Davi** — repetir a cadeia com o IP residencial (ficha → trembed → embed OK.ru → `.m3u8` + Range 206; comandos exatos no relatório parcial `/tmp/leva3/filmesonlinex.md` §6); se o challenge aparecer no Termux, o veredito cai p/ PRECISA DE PROVA (ou NÃO PORTÁVEL, se permanente até no residencial). (2) **Extração do Abyss p/ os embeds deste site** (`player.abyssplayer.com/8oaTIp1bS`, `abyssplayer.com/oXQovNmI3`) com o código Abyss do King Cine. (3) Não recomendado: probe no BeamUp p/ o addon — o veredito p/ o addon já está fechado.
- **`filmeseries.online`: ver §6** (domínio estacionado da mesma marca).

## §3. PlaySeries2 (`playseries2.site`) — PRECISA DE PROVA

- **O que é:** PlaySeries, PT-BR dublado, catálogo grande — **11.839 filmes** só na lista indexada (`/filmes?pagina=555`), mais séries por temporada/episódio (ex.: 958 séries de comédia). **Kit INDETERMINADO** (nenhum byte de HTML real da VM). Esquema de URLs `/filme/<slug>`, `/serie/<slug>` (não é DooPlay nem busca WP) sugere app próprio/custom, sem prova.
- **Bloqueio:** **Cloudflare 403 "Attention Required!" em 100% das rotas de conteúdo** (4.551–4.552 B), uniforme em UA desktop, mobile, sem UA, www, http e IPv6, estável em re-teste — 27 requisições documentadas (home, busca, ficha, sitemap, favicon, wp-json, `/api/search`, URLs reais do índice). Só o `/robots.txt` responde 200 (2.676 B, genérico CF). Não é Turnstile com challenge visível — bloqueio direto (WAF/bot fight).
- **CdD/BB NÃO CONFIRMADOS:** busca no índice retorna 0 resultados no domínio p/ os dois; slugs adivinhados dão 403 (não provam ausência nem presença).
- **Promo "CineSocial"** (R$ 7,99 + 4 h grátis, PIX) em TODAS as páginas indexadas — **não comprovado** que seja paywall do PlaySeries; só dá p/ saber abrindo uma ficha ao vivo.
- **Domínios parecidos não são espelhos:** `playseries.site` é estacionado à venda (200, 1.010 B); `playseries1/3.site`, `playseries.app`, `playseries2.com` dão curl 52 (empty reply).
- **Prova que falta (ordem):** (1) **Termux no celular do Davi (prioridade)** — `curl` na home com UA móvel; se 200, ficha `/filme/entrando-numa-fria` + grep por `embed|player|m3u8|mp4|myembed|vidmoly|abyss|...`; depois CdD (`/filme/cidade-de-deus`) e BB (`/serie/breaking-bad`); o dado decisivo é o host do player na aba Rede do navegador do celular. Se o Termux também der 403, o veredito tende a NÃO PORTÁVEL. (2) **Probe no BeamUp (só com aprovação dele)** — IP de servidor pode dar 403 igual (precedente Rivo), por isso o Termux vem primeiro.

## §4. CineGratis — `.tv` NÃO PORTÁVEL; `.co` PORTÁVEL p/ addon

### §4.1 `cinegratis.tv` — domínio estacionado, não existe mais site

- Toda requisição devolve **302, 11 bytes, corpo `Redirecting`**, p/ um domínio de redirect de anúncios que **rotaciona a cada hit** (`backtorr.com`, `adeli-msh.com`, `phara-tlb.com`, `plarclck.com`, `junimedclk.com`, `survey-twist.com`, `ww19.cinegratis.tv`). Testado em `/`, `/filmes`, `/series`, busca, UA desktop/mobile/sem UA, com Referer e cookie — sempre 302 (uma única vez `/?s=` deu 200, 492 B, não reproduzível — artefato da rotação). `ww19.cinegratis.tv` serve só página de parking (200, 27.670 B). Servidor `Cowboy`, cookie `sid` com expiração 2094, cert Let's Encrypt renovado 2026-12-08. Gridinsoft 4/100. Não há login/captcha/Turnstile/Cloudflare — o bloqueio é o próprio parking. **Nenhuma prova muda o veredito** (não há catálogo, ficha, player ou URL de vídeo p/ portar).

### §4.2 `cinegratis.co` — o site vivo (mesma marca, novo domínio) — PORTÁVEL p/ addon

- **O que é:** **DataLife Engine (DLE)** (`engine/classes/js/dle_js.js`, busca POST `do=search`, rotas `/xfsearch/`), PT-BR, dublado e legendado, homepage **200, 177.247 B**. Não é duplicata de nenhum provider do King Cine (nenhum provider atual usa o host de embed `brstream.cc`).
- **Catálogo:** filmes e séries; fichas `/filmes-hd-gratis/<id>-<slug>.html` e `/series-hd-online/<id>-<slug>.html` (sem TMDB id na URL — slug por título). **Cidade de Deus PRESENTE** (`/filmes-hd-gratis/1306-cidade-de-deus.html`, 200, 142.596 B, Dublado). **Breaking Bad PRESENTE** (`/series-hd-online/2959-breaking-bad.html`, 200, 128.660 B, Dublado/Legendado).
- **Cadeia provada ponta a ponta da VM** (filme + série, até o segmento):
  - Filme (Manas 2025; CdD idem): ficha → `data-link="https://watch.brstream.cc/watch?v=<slug>"` → embed 200 (49.203 B) com objeto `video` (`id`, `uid`, `md5`, `status`) → master `https://watch.brstream.cc/m3u8/<uid>/<md5>/master.txt?s=1&id=<id>&cache=<status>` → **200, 480 B**, variantes **720p/480p/240p** → variante 720p 200 (110.484 B, `#EXTM3U`) → segmento → **200, 3.361.816 B, `video/mp2t`**.
  - Série (BB 1x1): ficha → `data-link="https://watch.brstream.cc/tv/breaking-bad"` → hub 200 → `GET fetch_series_data.php?seriesSlug=breaking-bad` → **200, 7.646 B, JSON** (temporadas/episódios, `video_slug` por episódio; S01E01 = `UC0E4X7G`) → embed → master 200 (801 B) com **faixa de áudio `LANGUAGE="por"`** + variante 720p.
  - Host do player/embed: **`watch.brstream.cc`** (JWPlayer 8, HLS); segmentos em **`s1.brsosiskablack.site`**. Caminho alternativo `/alternative_stream/…/master.m3u8` está morto (503). Nenhum login, captcha/Turnstile, paywall ou geo/IP da VM; `brstream.cc` responde atrás de Cloudflare mas serve normalmente, sem challenge. Nenhuma credencial embutida (só `jwplayer.key` pública de licença do player).
  - **Padrão construtível sem token:** ficha DLE → `data-link` brstream → `video {id, uid, md5, status}` → master → variantes → segmentos. Séries: + `fetch_series_data.php` (JSON aberto, sem auth).
- **Ressalvas p/ o porte:** (1) qualidade máx. observada **720p** (arquivos-fonte 1080p, mas o master só lista 720p/480p/240p nos 3 títulos testados); (2) **busca DLE instável** (POST falhou p/ BB, GET achou — preferir slug direto ou busca GET + fallback por listagem); (3) sem TMDB id nas URLs — resolver título → slug (busca por nome); (4) host de segmentos pode rotacionar (`s1…`) — sempre ler o master, nunca fixar o host; (5) `Referer` usado em todos os fetches — validar no porte se o master/segmento exige; (6) dublado vs legendado: 1 único vídeo por ficha com faixa PT no master — checar se há 2 embeds por título; (7) domínio-base configurável (o `.tv` pode voltar; o `.co` é o atual em 2026-12-09).
- **Não precisa de prova** (tudo validado da VM, incluindo CdD e BB). Falta só o "vai" do Davi — ver `LISTA-PORTAR.md` §4 item 7.

## §5. SuperflixAPI `.one` (`superflixapi.one`) — NÃO PORTÁVEL

- **Mesmo backend, novo alias na rotação:** `.one` (HTTPS 000 — fecha a conexão após o TLS; HTTP 301 → `superflixapi.monster`) → `.monster` 301 → `.fun` 301 → **`.boats` (host vivo atual, atrás de Cloudflare)**. O `.boats` devolve **403 seco "Your request was blocked." (25 B)** em `/`, `/api`, `/embed/tt0111161`, `/filme/tt0111161` e `/player/tt0111161` — nenhum HTML/JSON/player observável. O `.com` antigo morreu (estacionado GoDaddy à venda).
- **Corroboração (o 403 da VM não é o único fundamento):** (1) histórico do projeto — NÃO PODE prévio por challenge/419/IP_LOCKED por desenho; (2) GoAnime CHANGELOG v2.0.1 (2026-11-20): o SuperFlix "moveu o domínio cinco vezes" (`.pro` → `.sbs` → `.beer` → `.baby` → `.monster`) e exigia **solver Turnstile headless via Playwright** + endpoint `/player/bootstrap`; na v2.0.0 o SuperFlix foi removido do GoAnime; (3) o serviço se descreve como **embed por iframe** ("incorporate a modern player into their sites via a simple iframe link") — modelo iframe-only por desenho, sem índice título→hash nem API pública de busca.
- **Nenhuma prova muda o veredito:** mesmo no celular, continuaria iframe + Turnstile, sem URL de vídeo direta nem índice p/ o addon consumir. Nem addon, nem plugin. Registrar `.one` → `.monster` → `.fun` → `.boats` como a rotação atual (host vivo: `superflixapi.boats`).

## §6. Filmes Séries Online (`filmeseries.online`) — domínio estacionado; o site real é o `filmesonlinex.wf`

- **O domínio pedido está morto:** HTTPS 000 (×3, empty reply); 1× com `-L` devolveu 200, 4.551 B — página Cloudflare citando `playseries2.site`; HTTP 200, 5.516 B — **parking ParkLogic** (JS faz POST de fingerprint p/ `router.parklogic.com`). Não há catálogo, busca, player ou WordPress nesse domínio.
- **O site real da marca é `filmesonlinex.wf`** (ver §2): cadeia de **filmes provada** (OK.ru HLS 1080p 6 renditions + Abyss), **episódios não provados** (challenge Cloudflare 3/3 na VM), CdD filme e BB **ausentes** do catálogo, OK.ru com URL vinculada ao IP do requisitante.
- **Veredito único: PRECISA DE PROVA** — (1) episódio no Termux (`curl` em `https://filmesonlinex.wf/episode/cidade-de-deus-a-luta-nao-para-1x1/`; passa se 200 com `trembed=…&trid=…`); (2) playback no celular de uma URL OK.ru gerada no servidor (se falhar, só o Abyss serviria no addon); (3) probe no BeamUp como alternativa (só com aprovação do Davi).
- **Deduplicação:** uma só linha no `LISTA-PORTAR.md` (Filmes Online X), com o domínio estacionado anotado — não duas entradas p/ o mesmo site.

## O que precisa de prova (resumo)

1. **Filmes Grátis HD** — Termux: home 200 → ficha → player (ou probe no BeamUp, só com aprovação).
2. **PlaySeries2** — Termux: home 200 → ficha `/filme/entrando-numa-fria` → host do player na aba Rede (ou probe no BeamUp, só com aprovação).
3. **Filmes Online X** — Termux: cadeia completa com IP residencial (ficha → trembed → OK.ru `.m3u8` + Range 206) + extração Abyss deste embed.
4. **Cinegratis (.co)** — nenhuma prova (portável; falta só o "vai").
5. **SuperflixAPI `.one` / cinegratis.tv** — nenhuma prova muda o veredito.

## Mudanças no `LISTA-PORTAR.md`

- §1: + **Cinegratis (.co)** — PORTÁVEL p/ addon.
- §2: + **Filmes Grátis HD**, **PlaySeries2**, **Filmes Online X** (candidato a plugin, prioridade baixa).
- §3: + **CineGratis .tv** (parking), **SuperflixAPI .one** (mesmo backend).
- §4: item 7 — **Cinegratis (.co)**, aguardando o "vai" do Davi.
