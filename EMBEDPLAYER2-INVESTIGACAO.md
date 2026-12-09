# Investigação: `embedplayer2.xyz` — dá para portar para o piloto?

Data: 2026-12-06 · Testes feitos da VM (curl, sem navegador, sem login).
Título de controle com hash conhecido: Breaking Bad 1x1 (`tt0903747:1:1`),
hash do embed `6886b171c52cf3718ffd531ef71fb066` (o mesmo nos dois addons —
FrostStream "MyEmbed" e Veyra "Veyra Embed Movies 720p", ver
`ADDONS-ANALISE.md` seções 1 e 5). Cidade de Deus (`tt0317248`): nenhum
hash de embed conhecido — os dois addons só devolveram Xtream para ele.

**Veredito: NÃO PORTÁVEL como provider geral — a entrega do vídeo funciona
perfeitamente do servidor, mas não existe nenhuma forma pública de descobrir
o hash de um título. Sem o hash, o piloto não consegue resolver nenhum
título novo.**

---

## 1. O que é o host

- `embedplayer2.xyz` não é um site de catálogo nem um buscador: a homepage
  é só a página padrão de instalação do painel aaPanel ("Congratulations,
  the site is created successfully!"). Não há busca, catálogo, docs nem API
  pública no domínio.
- Por trás é um file host com o script FirePlayer (o playlist traz o
  comentário `[ FirePlayer ] by Neron (c) 2018~ | firevideoplayer.com`).
  Atrás do Cloudflare (`Server: cloudflare` nos headers).
- O conteúdo é identificado por um hash de 32 hexadecas (formato md5):
  `/cdn/hls/<hash>/master.m3u8`. Hash errado → HTTP 404.
- Nenhuma busca na web encontrou documentação, repo ou menção a
  `embedplayer2.xyz` fora dos dois addons. É um host obscuro, usado como
  CDN de terceiros.

## 2. Cadeia de resolução (provada passo a passo, BB 1x1)

Tudo com curl simples, sem JavaScript, sem cookie, sem login e sem
Referer — o host não impõe Cloudflare/Turnstile, JS pesado nem token por
IP na entrega:

| Passo | Requisição | Resultado |
|---|---|---|
| 1. Master | `GET https://embedplayer2.xyz/cdn/hls/<hash>/master.m3u8` | HTTP 200 em ~0,9 s, `Content-Type: application/x-mpegURL`. Também existe a variante `master.txt` (mesmo conteúdo, caminhos `/m3/` em vez de `/hls/`). Funciona até sem User-Agent. |
| 2. Variantes | O master lista **1 única variante**: 720p, 2 Mbps, `avc1.4D401F,mp4a.40.2`, + 1 faixa de áudio (`TYPE=AUDIO`, ver §3). Os URIs são tokens base64 opacos (`/hls/<token>`), duplamente codificados e cifrados (o segundo decode devolve bytes binários, não um caminho legível). | HTTP 200 em ~1,7 s. |
| 3. Segmentos | O playlist da variante tem **860 segmentos** e o do áudio **351**, totalizando **3501,9 s = 58,4 min** (a duração real de BB 1x1). Os segmentos vivem em 5 hosts rotativos `eloialu11.xyz` … `eloialu15.xyz`, com extensões falsas `.js` / `.css` / `.woff` em rotação (287/287/286). | HTTP 200, ~1,5 MB por segmento de ~10 s. |
| 4. Conteúdo do segmento | Primeiro byte `0x47` (sync MPEG-TS), assinatura `FFmpeg` no PMT. **É vídeo TS de verdade** — a extensão `.js` e o `Content-Type: application/javascript` (com `nosniff`) são só disfarce. | Toca em tese em qualquer player HLS que leia pelo sync byte (ExoPlayer), mas **não foi provado no celular**. |

Outros padrões testados e descartados:

- `GET /embed/<hash>` → HTTP 200 com página de erro "Video not found" —
  **não** é o padrão de embed; só `/cdn/hls/<hash>/master.m3u8` (e
  `master.txt`) funcionam.
- `GET /api/search?q=breaking+bad` e `/search?q=breaking+bad` → HTTP 404.
- `robots.txt` → só o boilerplate de content-signals do Cloudflare, sem
  nenhum caminho útil.
- A URL do Veyra tinha query string depois de `master.m3u8` — **não é
  necessária**: sem ela o master resolve igual.

## 3. Áudio e qualidade

- **Qualidade: só 720p.** Uma única variante (1280×720, 2 Mbps). Nada de
  1080p/4K nem múltiplas qualidades.
- **Áudio: 1 única faixa, sem rótulo.** O master declara
  `LANGUAGE="und"`, `NAME="Undefined"` — o playlist não diz o idioma.
  O FrostStream rotulava esse mesmo stream de BB 1x1 como "Português"
  (BB é inglês no original, então o áudio é dublado PT-BR), mas **o
  piloto não conseguiria distinguir dublado/original/legendado a partir
  do embed** — teria que herdar o rótulo de quem forneceu o hash.
- **Cidade de Deus:** sem hash conhecido, nada a dizer sobre áudio ou
  qualidade para esse título.
- O master não traz legenda nem segunda faixa de áudio.

## 4. Barreiras — o que é e o que não é problema

**Não é problema (entrega):**

- Sem login, sem credencial, sem cookie de sessão, sem token por IP.
- Sem JavaScript, sem headless, sem Cloudflare/Turnstile (da VM).
- Sem Referer obrigatório (testado sem Referer e sem User-Agent).
- Tempo total da cadeia: ~1 s (master) + ~2 s (variantes) — cabe folgado
  no timeout de 30 s do piloto.

**É problema (descoberta do hash) — o bloqueador:**

- O hash é um ID opaco do file host. Testado md5 de `tt0903747`,
  `tt0903747:1:1`, `tt0903747-1-1`, `Breaking Bad`,
  `Breaking Bad S01E01` e `breaking-bad-s01e01` — **nenhum bate** com
  `6886b171c52cf3718ffd531ef71fb066`. Não é derivável do IMDb id nem do
  título por nenhuma fórmula pública.
- Não há índice público: sem busca, sem catálogo, sem API, homepage
  vazia. O único lugar onde o mapeamento título → hash existe é o
  backend dos dois addons (FrostStream/Veyra).
- E esse mapeamento está se fechando: hoje os endpoints de stream dos
  dois addons devolveram **"Não autenticado"** (FrostStream) e
  **"Instalação necessária"** (Veyra) — na análise anterior, no mesmo
  dia, eles devolviam streams. Ou seja, mesmo garimpar hashes na mão,
  título a título, depende do serviço dos autores e já está instável.
- Conclusão: um provider precisa resolver **qualquer título** que o
  usuário abrir. Com o embedplayer2, o piloto só tocaria os títulos
  cujo hash alguém já garimpou antes — não é um provider, é uma lista
  manual que apodrece.

**Ressalvas menores (se um dia o hash fosse conhecido):**

- Segmentos com extensão e Content-Type errados (`.js` /
  `application/javascript` + `nosniff`): o ExoPlayer do Nuvio
  provavelmente lê pelo sync byte TS, mas **só o celular prova**.
- `Cache-Control: no-store` nos playlists de variante: cada abertura
  baixa tudo de novo (sem cache do CDN no meio do caminho).
- O áudio sem rótulo impede selo "Dublado/Legendado" confiável.

## 5. É fonte pública de terceiro?

Sim, no sentido de **entrega**: o vídeo é servido abertamente, sem conta,
sem chave e sem assinatura por IP — no mesmo nível de abertura do
PrimeFlix (site público) e do MovieBox (API pública). Não há credencial
embutida, token pessoal ou login para usar o embed.

Mas **não é um catálogo público**: não há como descobrir o que existe lá
nem buscar por título. A parte "pública" é só a entrega de um arquivo
cujo ID alguém já conhece. O risco de dono é baixo (não é código de
nenhum autor — é um file host de terceiro usado por dois addons
independentes), porém o uso prático depende do mapeamento dos addons,
que é serviço deles.

## 6. Compatibilidade com o piloto

- **Modelo:** caberia perfeitamente — bastaria devolver a URL
  `https://embedplayer2.xyz/cdn/hls/<hash>/master.m3u8` como stream
  (talvez com `behaviorHints.proxyHeaders` vazio; nenhum header
  especial foi necessário). Sem fetch extra, sem JS.
- **Timeout:** folgado (~3 s para a cadeia toda, quando o hash é
  conhecido).
- **O que falta:** o passo anterior — **título → hash**. Sem ele, não
  há provider. Não há endpoint no host para implementar esse passo.

## 7. O que seria preciso para portar (sem implementar)

1. Uma fonte pública do mapeamento título → hash — **não existe**
   (procurado: API, busca, catálogo, derivação por md5, embed page).
2. Ou garimpar hashes título a título nos backends do FrostStream/Veyra
   — **não recomendado**: depende do serviço dos autores (que já
   passou a exigir autenticação/chave de instalação), é frágil e
   reintroduz o problema de dono que o Davi quer evitar.
3. Se um dia (1) aparecer, a implementação seria: resolver o hash,
   devolver o `master.m3u8` como stream 720p, rotular o áudio com o
   rótulo da fonte do hash (o playlist não rotula), e testar no
   celular se o ExoPlayer aceita os segmentos `.js` com Content-Type
   errado.

## Próximo passo sugerido

Arquivar o `embedplayer2.xyz` como **não portável por falta de índice**
e investigar a segunda pista, `watchplay.shop` (MyPlayer via KingVod):
lá existe um **site público com busca por título** — o problema passa
a ser reproduzir a assinatura da URL, não descobrir o conteúdo.
