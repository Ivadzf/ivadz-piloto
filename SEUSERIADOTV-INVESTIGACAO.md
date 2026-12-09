# Investigação: SeuSeriadoTV (`seuseriadotv.xyz`) — dá para portar ao King Cine?

Data: 2026-12-06 · Testes feitos da VM (curl, sem navegador, sem login).
Alvo: `https://seuseriadotv.xyz/` (achado pelo Davi no MegaThread).

## Atualização 2026-12-06 — screenshots do Davi: o vídeo é EmbedMovies (myembed.biz)

**Veredito atualizado: continua NÃO PORTÁVEL do servidor — mas o motivo agora é
outro, e o adendo anterior estava parcialmente errado.** O Davi mandou 2
screenshots: o vídeo TOCA dentro de `iframeonline.com/?id=faeb4c572c8c21ad`
(episódio de 46:55, logo "prime" no quadro, **`embedmovies.org` escrito no
canto superior direito do player**). O único site antes do iframeonline foi
`https://dicionariobrasil.com/azeitariam`. Re-investigado com o código real:

**1. O `?id=` NÃO vira vídeo — provado com o código.** A página do
`iframeonline.com` devolve o **mesmo HTML byte a byte (47.210 bytes) para
qualquer `id`** — testado com os dois ids do Davi (`2920cc83b7270a6f`,
`faeb4c572c8c21ad`) e sem query nenhuma. O JS inteiro da ferramenta
(`handleUrlParams`) **só lê `?url=`** (base64 de uma URL qualquer → carrega
num iframe + tela cheia); não há `params.get('id')`, `fetch`, API,
`localStorage` ou `service worker` em lugar nenhum. Com headers completos
de navegador, a única diferença é o beacon de analytics do Cloudflare; com
Referer + cookie vindos do `dicionariobrasil.com`, o HTML é idêntico. O
`id` (16 hex) não aparece nenhuma vez no HTML — é, quase certamente, um
id de rastreamento da cadeia de anúncios (a página carrega
`mypopads.com/requests/l1.php`).

**2. Então como o vídeo tocou na captura?** O que se vê no screenshot é o
**preview iframe da ferramenta em modo tela cheia** (o modo esconde o
chrome da ferramenta e só o iframe aparece). O preview iframe só é
carregado via `?url=` (base64) ou digitação manual — ou seja, a URL do
embed chegou ao preview por um link `?url=` em algum ponto da cadeia de
anúncios que o Davi não copiou (ou por entrada manual), e NÃO pelo `?id=`
que ele colou. O `?id=` como foi passado não produz vídeo em nenhum fetch,
em nenhuma variante. O estado exato da aba do Davi não é reproduzível da
VM — mas o `?id=` está descartado como mecanismo.

**3. O vídeo que toca é o myembed.biz — e o `embedmovies.org` é o front
desse mesmo serviço.** A cadeia real, conferida de ponta a ponta:
`seuseriadotv.xyz` → iframe `myembed.biz/serie/<tmdb>/<s>/<e>` (filme:
`myembed.biz/filme/<imdb>`) → o player do myembed, cuja interface se
identifica como `embedmovies.org` (é o que aparece no topo do player nos
screenshots). O `embedmovies.org` é o catálogo/API do mesmo serviço:
`POST /inc/Ajax.php` (só CSRF da página, sem auth) devolve **17.508
filmes em 584 páginas**; cada item traz `embed: https://myembed.biz/...`
(busca funciona com o parâmetro `search=`; ex.: Breaking Bad →
`myembed.biz/serie/1396`). O botão "Assistir" abre o embed numa aba nova
com iframe em tela cheia (`openEmbed`). O hop
`dicionariobrasil.com/azeitariam` é só uma página de dicionário ("O que
significa Azeitariam"), 200, sem redirect e sem papel no vídeo — só um
ponto da cadeia de anúncios.

**4. Por que a VM vê o myembed morto e o celular do Davi vê o vídeo:**
`GET myembed.biz/serie/1396/1/1` da VM devolve a página estacionada
"Investidor.blog" (95 KB) em **todas** as variantes (curl simples,
headers completos de navegador, Referer `embedmovies.org`). O domínio
resolve para um único IP (`198.18.74.251`) atrás de Cloudflare. Ou seja:
o domínio serve o player para o IP móvel/residencial do Davi e a página
estacionada para IPs de datacenter — **gate por IP, o mesmo padrão do
bot-gate do Netcine**. Do servidor (BeamUp incluído, que é datacenter
como a VM), o embed não resolve.

**5. Comparação com o provider EmbedMovies que o King Cine JÁ tem: NÃO é
duplicata — mas também não adiciona nada usável.** O provider do King Cine
resolve via `playerflix.ink/inc/Ajax.php` e devolve embeds
`embedplayer2.xyz` (VIP) e `watchplay.shop` (filmes) — testado ao vivo
para BB 1x1 (retorna os dois, pt-br). Ele **não resolve `myembed.biz`**, e
o `Ajax.php` do `embedmovies.org` **não responde ao formato do provider**
(`GET ...?type=tv&id=1396&season=1&episode=1` → 200, 0 bytes): são
backends diferentes. O `myembed.biz` seria uma fonte nova em princípio —
mas inalcançável do servidor, então portar o SeuSeriaDoTV adicionaria um
provider que devolve zero streams do BeamUp.

**Veredito atualizado: NÃO PORTÁVEL do servidor.** A cadeia é real, o
vídeo existe e toca no celular do Davi, mas o `myembed.biz` devolve página
estacionada para o servidor — sem furar o gate por IP não há stream para
portar. Reabriria se: (a) um probe no BeamUp (mesmo padrão do probe do
RedeCanais, rota temporária) mostrasse o `myembed.biz` respondendo o
player de lá — improvável, pois VM e BeamUp são ambos datacenter; ou (b)
o `myembed.biz` voltar a servir o player para qualquer IP.

## Atualização 2026-12-06 — teste do Davi + iframeonline

**Veredito atualizado: continua NÃO PORTÁVEL.** O Davi testou no celular e
reproduziu o conteúdo, mas só depois de passar por **2 anúncios com tempo de
espera**, e o link que ele passou como sendo o do player foi
`https://iframeonline.com/?id=2920cc83b7270a6f`. Investigado de novo — esse
link **não é um player e não contém vídeo**:

- `GET https://iframeonline.com/?id=2920cc83b7270a6f` (UA de navegador) →
  **HTTP 200, 47 KB, título "Free Online Iframe Tester - Test Any URL in
  Iframe Instantly | IframeOnline"**. É uma ferramenta genérica de teste de
  iframe (dev tool), não um host de vídeo: zero ocorrências de `m3u8`,
  `.mp4`, `video`, `player` ou `sources` com vídeo no HTML.
- O JS da ferramenta **ignora o parâmetro `?id=` por completo**: `handleUrlParams`
  só lê `?url=` (base64 de uma URL qualquer, carregada num iframe + tela
  cheia). O `id=2920cc83b7270a6f` **não aparece nenhuma vez** no HTML
  devolvido — não há resolução server-side do id, não há redirect, e uma
  segunda requisição com o cookie de sessão falhou (HTTP 000). O id tem 16
  caracteres hex e decodifica para bytes sem sentido — é só um identificador,
  não uma URL codificada.
- **Nenhuma página do site menciona `iframeonline`**: BB 1x1, BB 1x2 e o
  filme Palau (URL certa, via busca) têm **um único player cada, sempre o
  `myembed.biz` morto** (re-confirmado hoje: 94.951 bytes, página estacionada
  "Investidor.blog"), e 0 menções a iframeonline no HTML.

**Os 2 anúncios são o MyPopAds.** Todas as páginas de player carregam o
"protector" do MyPopAds (`mypopads.com/requests/display.php?r=protector`,
script `developersone.com.br/load.php` de fallback) e o iframe tem a classe
`mypopads_protector_link` — o clique no player abre os anúncios/popunders
com timer antes do conteúdo. O próprio `iframeonline.com` também carrega
MyPopAds (`l1.php`), o que é consistente com o link ter vindo da cadeia de
anúncios, não do site.

**O que provavelmente aconteceu no celular do Davi:** o vídeo que tocou não
veio do player do site (morto) nem do link colado (ferramenta sem vídeo) —
veio de **outra URL da cadeia de anúncios** que não ficou registrada. O addon
não tem como reproduzir um humano clicando em anúncios com timer, e não há
nenhuma URL de vídeo estável e extraível em nenhum ponto da cadeia
alcançável do servidor.

**O que falta para reabrir:** se o Davi conseguir dizer a URL exata onde o
vídeo estava tocando (ex.: o endereço da aba do vídeo, ou "copiar link" no
player), dá para investigar aquele host específico. Com o link como foi
passado, não há nada para portar. A cadeia até o iframe continua trivial
(busca → página → iframe), mas o iframe aponta para um domínio morto.

**Veredito: NÃO PORTÁVEL — o site está no ar e aberto, mas o único player dele
(`myembed.biz`) está morto: o domínio devolve uma página estacionada de um blog
de finanças ("Investidor.blog") em qualquer caminho, sem vídeo, sem player, sem
`.m3u8` e sem `.mp4`. O site é só um índice que aponta para um embed que não
existe mais. Portar o código dele adicionaria um provider que não devolve
nenhuma stream. Só voltaria a ser portável se o site trocasse de host de embed
(ou o `myembed.biz` voltasse), e mesmo assim o provider seria só um resolvedor
do novo host — não uma fonte própria.**

Nenhuma credencial, token ou URL assinada está colada neste relatório.

## 1. O que é o site

- **Seu Seriado** — "Assistir Séries Online Grátis", PT-BR, WordPress com o
  tema DooPlay 4.0.12 (`dooplay20`). Apesar do nome, tem **filmes também**
  (`/filmes/` além de `/series/`), todos com o selo de dublado (bandeira BR).
- Home responde **HTTP 200** sem challenge (Cloudflare presente, mas não
  bloqueia fetch com UA de navegador). Catálogo aberto, sem login para
  navegar nem para ver as páginas de episódio/filme (há link de
  `/account/?action=sign-in`, mas nada no fluxo de playback pede login).
- Busca funciona por API pública: `GET /wp-json/dooplay/search/?keyword=...&nonce=<nonce da home>`
  devolve JSON `{id: {title, url, img (TMDB), extra: {date, imdb}}}`. O nonce
  vem embutido na home (`dtGonza.nonce`, ex.: `8f9b41b9b8`) — é o mesmo
  padrão DooPlay dos outros sites.
- **Catálogo pequeno**: listagem de séries e de filmes com 3 páginas cada
  (~48 itens/página em séries, ~40 em filmes → **~130 séries e ~120 filmes**,
  estimativa). Para comparar: o Pomfy tem 1.047 filmes + 258 séries.

## 2. A cadeia (Breaking Bad 1x1 e filme)

Testado com Breaking Bad 1x1 e com o filme "Palau: Um Homem de Fé"
(`tt8109800`). Os dois seguem o mesmo caminho:

1. **Busca** — `GET /wp-json/dooplay/search/?keyword=breaking%20bad&nonce=...`
   → 200, JSON com `35406: {title: "Breaking Bad: A Química do Mal",
   url: ".../series/assistir-breaking-bad-a-quimica-do-mal-online-gratis/"}`.
2. **Página da série** — 200. Lista de episódios embutida no HTML:
   `/episodios/breaking-bad-a-quimica-do-mal-1x1/` ("Piloto").
3. **Página do episódio** — 200. **Um único player**:
   `data-type='tv' data-post='35413' data-nume='1'`, título **HD-DUBLADO**,
   bandeira BR. A lista é `no_ajax` — o iframe já vem no HTML:
   `<iframe src='https://myembed.biz/serie/1396/1/1'>` (1396 = TMDB id de
   Breaking Bad; padrão `/serie/<tmdb>/<temporada>/<episodio>`).
4. **Filme** — o mesmo, com IMDb id: `<iframe
   src='https://myembed.biz/filme/tt8109800'>`, título "Principal HD".
5. **O embed** — `GET https://myembed.biz/serie/1396/1/1` (com Referer da
   página do episódio) → **HTTP 200, 94.951 bytes, título
   "Investidor.blog — FIIs, Ações e Educação Financeira"**. Zero ocorrências
   de `m3u8`, `.mp4`, `video`, `player`, `iframe`, `jwplayer` ou `sources`
   no HTML. O mesmo acontece com `/filme/tt8109800`, com a raiz `/` e com
   `www.myembed.biz` — todas as respostas têm o mesmo tamanho (94.951 bytes)
   e o mesmo título. É uma página estacionada genérica (catch-all): o
   domínio foi reaproveitado para outro conteúdo e não serve mais vídeo.

Detalhe de implementação do site: o `dtAjax` da página traz
`player_api: ".../wp-json/dooplayer/v2/"` e `play_method: "admin_ajax"`,
mas como a lista de players é `no_ajax`, a API do DooPlayer nem é chamada
— o iframe já está no HTML. (As tentativas de chamar a API v2 no padrão
v1, `GET .../v2/{post}/{type}/{nume}`, dão 404 `rest_no_route`, o que é
consistente com o modo `admin_ajax`.)

## 3. O que foi testado (resumo)

| Teste | Resultado |
|---|---|
| Home `/` | 200, sem challenge, sem login |
| Busca `breaking bad` (API dooplay/search) | 200, JSON, BB encontrado (id 35406) |
| Busca `cidade de deus` | 200 — só a série "Cidade de Deus: A Luta Não Para" (2024); o filme não está no catálogo |
| Série BB → episódio 1x1 | 200, 1 player: HD-DUBLADO → `myembed.biz/serie/1396/1/1` |
| Episódio recente (Percy Jackson 3x6) | 200, mesmo padrão: 1 player → `myembed.biz/serie/103540/3/6` |
| Filme (Palau, tt8109800) | 200, 1 player: Principal HD → `myembed.biz/filme/tt8109800` |
| `myembed.biz/serie/1396/1/1` | 200, página estacionada "Investidor.blog", sem vídeo |
| `myembed.biz/filme/tt8109800` | 200, idem |
| `myembed.biz/` e `www.myembed.biz/serie/...` | 200, idem (mesmo tamanho) |
| Login / captcha / Turnstile | Nenhum no fluxo (não há fluxo — o embed morreu antes) |

## 4. Por que não é portável

1. **O único host de vídeo está morto.** Todos os títulos do site (filmes e
   séries) apontam para `myembed.biz`, que hoje serve conteúdo alheio. Não
   há segundo player, nem fallback, nem player próprio no site.
2. **O site não agrega nada que o King Cine já não tenha.** Mesmo se o
   `myembed.biz` voltasse, o "provider" seria um resolvedor de embed de
   terceiros — e o `myembed` como serviço de embed já consta no histórico
   do repo como quebrado (auditoria 2026-11-09: `playerflix.ink` devolvendo
   página "Loading" vazia; o `embedmovies` já cobria o mesmo
   `embedplayer2.xyz`). Nada de novo aqui.
3. **Catálogo pequeno e sem o filme-teste.** O filme Cidade de Deus nem
   existe no catálogo (só a série de 2024).

## 5. O que mudaria o veredito

- Se o site trocar o `myembed.biz` por outro host de embed que funcione, a
  análise teria de ser refeita para esse host (a cadeia até o iframe é
  trivial: busca → página do episódio/filme → iframe). O trabalho seria
  resolver o novo embed, não o site.
- Se o `myembed.biz` voltar a servir vídeo, valeria testar de novo — mas o
  domínio hoje resolve para conteúdo estacionado, o que sugere
  expiração/troca de dono, não uma queda transitória.

## 6. Conclusão

**NÃO PORTÁVEL.** O SeuSeriadoTV está vivo e aberto, mas é um índice sem
fonte: o vídeo de tudo passa por um domínio morto. Não há cadeia de vídeo
para portar, e o catálogo (~250 títulos) é pequeno. Não vale nem como
resolvedor de embed. Arquivar e seguir para os próximos do MegaThread.
