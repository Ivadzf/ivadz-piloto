# Análise: Netcine (domínio novo `netcine.bid`) — virou portável para o King Cine?

Data: 2026-12-06 · Testes feitos da VM (curl, sem navegador, sem login).
Alvo: `https://netcine.bid/` (domínio novo enviado pelo Davi no MegaThread).

**Veredito: NÃO PORTÁVEL DO BEAMUP (fechado 2026-12-06, após o probe) — o site está no
ar e o catálogo é acessível, mas o player só serve o vídeo para IP móvel/residencial
(como o do celular do Davi): do servidor BeamUp, o probe `/_probe-netcine` (2026-12-06
19:40 UTC) devolveu as duas páginas de player com HTTP 200 e 0 bytes, `hasPlayerLink:
false`. O gate é o IP, não o JS — e o IP do BeamUp não passa. Mesmo modo de falha de
2026-11-10 ("frames de player vazios"), agora com a causa provada. Não é o Abyss — o
player é o `zorel`, próprio do site (`media-player/hlsarchive.php`) — e o problema não
é blob cifrado, é resposta vazia para IP de datacenter. A rota `/_probe-netcine` foi
removida do código logo após o teste (commit `7ae661e`). Só voltaria a ser portável se
o Netcine passasse a servir o player para IP de datacenter.**

Nenhuma credencial, token ou URL assinada está colada neste relatório.

## Atualização 2026-12-06 — teste do Davi no celular + gate de bot

**O Davi confirmou no celular: o player CARREGA no navegador dele** — a página de
"Homem-Aranha: Um Novo Dia" (`netcine.bid/homem-aranha-um-novo-dia/`) mostra o quadro
do vídeo e os botões "Dublado (HD) 1" e "Legendado (HD) 2". O gate de bot previsto
na §5 se confirmou: é navegador × servidor, não site fora do ar.

**O que o navegador faz de diferente — o mecanismo encontrado:** a página do título
traz um bloco JS ofuscado embutido (base64, idêntico byte a byte em filme, série e
episódio — CdD, Homem-Aranha e BB 1x1) que, ao rodar no navegador, **seta o cookie
`XCRF=XCRF`** (validade 4 h, `path=/`, `domain=<hostname>`, `secure`). A cadeia de
decodificação foi resolvida estaticamente, sem executar o script: embaralhamento por
permutação determinística (`MKH`, semente 997730 — prova: `MKH(seed)[:11]` =
`"constructor"`, o que destrava o `Function` constructor) → decodificador por
substituição de palavras → payload final, que só faz `document.cookie =
"XCRF=XCRF; expires=<agora+4h>; path=/; domain=<host>; secure"`. O `iframe` já vem
pronto no HTML (`media-player/hlsarchive.php?n=<CÓDIGO>&p=zorel`, códigos estáveis
entre fetches: `COGOD2002DUB`, `HARANHAUNDIA2026DUBREFIX` / `...LEGREFIX`,
`BBADS01E01DUB`); os botões são só âncoras `#play-1` / `#play-2`, sem JS e sem
parâmetro extra. Os demais scripts da página são benignos (Umami analytics,
limpeza de localStorage, menu mobile, banner Windice); o único blob não destrinchado
é o `janela11.min.js` (51 KB, ofuscado, com anti-tamper e URLs computadas em
runtime — não executado nesta análise).

**O cookie NÃO basta — testado e refutado:** `hlsarchive.php` com
`Cookie: XCRF=XCRF` continua devolvendo **HTTP 200 com 0 bytes**, em todas as
variantes: com/sem `Referer`, com headers completos de navegador (`Sec-Fetch-Dest:
iframe`, `Sec-CH-UA`, etc.), com página fresca + player imediato, com
`PHPSESSID` + `XCRF` juntos, via POST, e com o código LEG. Resposta idêntica com e
sem o cookie (mesmos headers, mesmo `PHPSESSID` novo). Ou seja: o `XCRF` é um
marcador que o navegador seta, mas **não é (sozinho) o que destrava o player**.

**O que falta descobrir (duas hipóteses restantes):**
1. O `janela11.min.js` faz um `fetch` para uma URL computada em runtime e usa
   `localStorage`/`sessionStorage` — pode registrar a sessão do navegador no
   servidor antes do iframe carregar. Destrinchar isso estaticamente exigiria
   emular a VM de strings dele (51 KB, anti-tamper); executá-lo está fora de
   questão.
2. **Reputação de IP / bot score do Cloudflare:** o IP da VM é de datacenter; o
   do celular do Davi é móvel/residencial. O PHP (ou o Cloudflare na frente
   dele) pode liberar o player só para IP "de gente". Isso explicaria tudo —
   inclusive por que nenhum header/cookie replicou o navegador.

**Teste decisivo (1 comando no Termux do Davi):** `curl` para o player COM o
cookie, a partir do IP do celular dele — sem navegador, só o IP muda:
`curl -s -o /dev/null -w "%{http_code} %{size_download}\n" -A "Mozilla/5.0
(Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko)
Chrome/142.0.0.0 Mobile Safari/537.36" -H "Referer:
https://netcine.bid/cidade-de-deus/" -H "Cookie: XCRF=XCRF"
"https://netcine.bid/media-player/hlsarchive.php?n=COGOD2002DUB&p=zorel"`.
- Se voltar **200 com tamanho > 0**: o gate é o IP. Aí o próximo passo seria
  testar o IP do BeamUp (probe como o do RedeCanais) — se passar, o port vira
  possível (página → cookie `XCRF=XCRF` fixo → player).
- Se voltar **200 com 0 bytes**: o gate é o JS do navegador (`janela11` ou
  challenge Cloudflare) — **não replicável em Node sem navegador headless
  (barrado), NÃO PORTÁVEL, ponto final.**

**Veredito atualizado: NÃO PORTÁVEL** — o mecanismo do navegador foi identificado
(cookie `XCRF`) e replicado, mas provou-se insuficiente; sem o resultado do teste
do celular não há cadeia implementável em Node puro.

## 0. Histórico (por que já foi removido)

- O Netcine JÁ foi provider do Ivadz Nuvio Repo e foi **removido na v2.11.4
  (2026-11-09/10)**: fonte de busca morta.
- O Davi mandou o domínio novo `netcinety.lat` em 2026-11-09; testado em 2026-11-10:
  o site estava no ar, mas um dos dois (Ultracine/Netcine) usava um player impossível
  de decifrar (**AbyssPlayer**) e o outro não servia lista de episódios (frames de
  player vazios) — os dois foram removidos mesmo assim.
- O domínio que o Davi manda agora é outro: `netcine.bid`.

## 1. O site está no ar, sem challenge, sem login

| Teste | Resultado |
|---|---|
| `GET https://netcine.bid/` | **200**, 8.477 bytes, título "NetCine: Filmes e Séries Online Grátis", sem marca de challenge |
| `GET /?s=Cidade+de+Deus` (busca WordPress) | **200**, 174.007 bytes — acha `https://netcine.bid/cidade-de-deus/` |
| `GET /?s=Breaking+Bad` | **200** — acha `https://netcine.bid/tvshows/breaking-bad/` |
| `GET /wp-json/` | **200**, API REST do WordPress aberta (`wp/v2`, `oembed/1.0`) |
| Login / captcha / Turnstile | **Nenhum** em nenhuma página testada |

- Site WordPress (tema `wpmovies4`), categorias de filmes e séries, `/tvshows/` para
  séries, `/episode/<slug>-<S>x<EE>/` para episódios.
- Resolução de título → slug é trivial: busca `?s=<título>` ou a REST API
  (`/wp/v2/posts?slug=<slug>`, `/wp/v2/search?search=<título>`). Não há índice
  título → IMDb — a busca é por texto, o que exigiria casar título+ano do lado do
  provider (como o BRFlix já faz).

## 2. A cadeia (onde ela quebra)

### 2.1 Filme — Cidade de Deus

1. Busca `?s=Cidade+de+Deus` → `https://netcine.bid/cidade-de-deus/` (**200**).
2. A página do filme tem **um único player**: menu "Dublado (HD) 1" →
   `<iframe src="media-player/hlsarchive.php?n=COGOD2002DUB&p=zorel">`.
   (O Batman, testado como controle, tem dois: `DUB` e `LEG` —
   `n=BAPCAGOTHAM2023DUB` / `n=BAPCAGOTHAM2023LEG`, ambos `p=zorel`.)
3. `GET https://netcine.bid/media-player/hlsarchive.php?n=COGOD2002DUB&p=zorel`
   → **HTTP 200, corpo 0 bytes**.

### 2.2 Série — Breaking Bad 1x1

1. `https://netcine.bid/tvshows/breaking-bad/` (**200**) → lista de episódios
   (`/episode/bb-1x01/`, `/episode/bb-1x02/` … por temporada).
2. `https://netcine.bid/episode/bb-1x01/` (**200**) → player único
   `<iframe src="media-player/hlsarchive.php?n=BBADS01E01DUB&p=zorel">`.
3. O player → **HTTP 200, corpo 0 bytes**. Igual ao filme.

### 2.3 Tudo que foi tentado para o player devolver alguma coisa (nada funcionou)

| Tentativa | Resultado |
|---|---|
| GET simples com UA de navegador | 200, 0 bytes |
| Com `Referer` da página do título | 200, 0 bytes |
| Com cookies da página do filme (nenhum setado) + `PHPSESSID` do próprio player | 200, 0 bytes |
| Headers completos de navegador (`Accept`, `Accept-Language`, `Sec-Fetch-Dest: iframe`, `Sec-Fetch-Mode: navigate`, `Sec-Fetch-Site: same-origin`, `Upgrade-Insecure-Requests`) | 200, 0 bytes (5 bytes no fio = só o terminador do chunked) |
| `Sec-CH-UA` (Chromium 142, Android) | 200, 0 bytes |
| POST com `n` + `p` no corpo | 200, 0 bytes |
| `hlsarchive.php` sem parâmetros / com `n` inválido | 200, 0 bytes (indistinguível do código válido) |

- O PHP **executa**: a resposta traz `Set-Cookie: PHPSESSID=...`, `Cache-Control:
  no-store`, `CF-RAY` — mas não escreve nada no corpo.
- O diretório `media-player/` responde **200 com o corpo `test`** (4 bytes) — o
  diretório existe, mas o player não entrega conteúdo.
- Nenhum host externo de vídeo aparece nas páginas (só `cdn.bcdn.zip`,
  `fonts.googleapis.com` etc.): não há embed de terceiros para onde fugir.
- O conteúdo do post via WP API (`/wp/v2/posts?slug=cidade-de-deus`, 272 chars)
  **não contém o iframe** — o player é injetado pelo template do tema, não está no
  conteúdo do post.

## 3. Por que não é o Abyss (e por que isso não ajuda)

- O player do Netcine aqui é o **`zorel`** (`p=zorel`), player próprio do site
  servido por `hlsarchive.php`. Não há `abyssplayer.com`, blob `datas` cifrado
  nem AES-CTR nesta cadeia — o bloqueio do FSHD (ver `VIZER-INVESTIGACAO.md`)
  **não se aplica** aqui.
- O problema é pior de diagnosticar: em vez de um blob cifrado (que ao menos
  prova que o vídeo existe atrás de uma cifra), o servidor devolve **nada**.
  Sem a URL do vídeo em nenhuma resposta, não há o que decifrar, proxear ou
  assinar.
- Hipóteses para o vazio (não provadas, todas dariam no mesmo: não portável do
  servidor): o PHP confere algo que só o navegador tem (fingerprint/JS —
  o que seria um gate de bot, fora do escopo: não furar captcha/Turnstile);
  o backend do player não foi migrado para o domínio novo (o `test` no índice
  do diretório sugere instalação incompleta); ou os códigos `n=` expiram e a
  página serve códigos mortos.

## 4. Comparação com o veredito de 2026-11-10

| | 2026-11-10 (domínio antigo) | 2026-12-06 (`netcine.bid`) |
|---|---|---|
| Site no ar | Sim | Sim |
| Busca/catálogo | Fonte de busca morta na época | Busca `?s=` + WP API funcionam |
| Player | Um dos dois com Abyss; o outro com frames de player vazios | Um player só (`zorel`), frame vazio |
| URL do vídeo obtida | Não | Não |
| Veredito | Removido (v2.11.4) | **NÃO PORTÁVEL (mantido)** |

O que mudou: o domínio e a busca (que voltou a funcionar). O que não mudou: o
essencial — **o player não entrega a URL do vídeo para um cliente sem navegador**.

## 5. O que faltaria para portar (e por que não há passo)

- Não há cadeia para implementar: sem a URL do vídeo, não existe provider.
- O único teste que falta é o do **celular do Davi**: se o player carregar no
  navegador do celular, o problema é um gate de bot (navegador x servidor) —
  e aí o port continuaria inviável do BeamUp sem furar o gate. Se nem no celular
  carregar, o player do domínio novo está quebrado de vez.
- Se um dia o `hlsarchive.php` passar a devolver o player (HTML com a URL do
  `.m3u8`/`.mp4` ou um JSON), os passos seriam: busca `?s=` (ou WP API) →
  página do título → iframe `hlsarchive.php?n=<CODE>&p=zorel` → extrair a URL
  → devolver com `proxyHeaders` (UA + Referer), fresco por request (a URL
  provavelmente expira, como nos outros providers). Até lá, nada a fazer.

## 6. Resumo

- **Veredito: NÃO PORTÁVEL.**
- Site no ar, sem login, sem challenge, busca funcionando — mas o player
  (`zorel`, `media-player/hlsarchive.php`) devolve HTTP 200 com corpo vazio
  em todas as variantes testadas, para filme e para episódio de série.
- Não é Abyss: não há blob cifrado — há ausência total de conteúdo.
- Nada implementado, nada subido ao GitHub.
