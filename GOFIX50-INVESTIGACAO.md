# Investigação: `goflix50.lol` (GO FLIX) — dá para portar para o King Cine?

Data: 2026-12-06 · Testes feitos da VM (curl + Node, sem navegador, sem login).
Títulos de controle: Cidade de Deus (TMDB 598 / `tt0317248`) e Breaking Bad 1x1
(`tt0903747`) — os mesmos das outras investigações. O Davi achou o site num
Subreddit (provavelmente via MegaThread do r/pirataria) e não lembrava se já
tinha sido analisado: **nunca foi** — a única menção anterior a "goflix" é de
2026-11-08, "GoFlix" como o rótulo do servidor "English" do VidSrc (áudio
original, não dublado), coisa diferente deste site. Não havia arquivo de
investigação nem linha em `LISTA-PORTAR.md` para ele.

**Veredito: NÃO PORTÁVEL DO SERVIDOR (PENDENTE DE PROVA) — o Cloudflare
bloqueia 100% dos requests a partir de IP de datacenter (403 duro, sem
challenge para resolver), e nenhuma parte da cadeia pôde ser provada da VM.
Não é "impossível": usuários reais carregam o site normalmente (dados do
Chrome UX Report + vídeos de navegação), então o muro é quase certamente
gate de IP, como o Netcine — mas só o teste no celular do Davi e/ou um
probe no BeamUp decide. Sem essa prova, não há port.**

---

## 1. O que é o site

- **GO FLIX** — plataforma de streaming de filmes, séries e animes, em
  PT-BR, sem menção a login ou cadastro em nenhuma fonte consultada.
  Marca "GO FLIX" na homepage; seções "Lançamentos" e "Séries"; catálogo
  com anime (One Piece entre os destaques) e lançamentos recentes.
- **Áudio PT-BR de verdade (por vídeo):** a página de episódio mostra as
  opções **Dublado e Legendado** (vídeo do Instagram, 2026-09-02, série
  "LANTERNAS" da DC Studios); outro vídeo (2026-11-16, espelho
  `goflix.art`) mostra o player com qualidades **360p / 720p / 1080p**.
- **Vários servidores por título:** a MegaThread do r/pirataria
  (`sp3c01/megathread_pirata`, `docs/filmes-tv.md`, seção "Dublados",
  item com 🌟) lista o GoFlix como:
  > "Lançamentos com resolução 1080p, 720p, ou até em FHD para
  > blockbusters. Em caso de anti-adblock, use o nuMatrix. Altere para
  > outros servidores se o servidor padrão não funcionar."
  Ou seja: lançamentos em 1080p/720p/FHD e **mais de um servidor por
  título** — o perfil exato que o King Cine procura.
- **Tráfego real (HypeStat, 2026-12-06):** rank global ~#195.852,
  ~5,6 mil visitantes/dia, ~18,2 mil pageviews/dia, **97,48% Brasil**,
  76,92% mobile, tráfego +241% no último mês, 73,36% direto. Chrome UX
  Report (usuários reais do Chrome): mobile passa nos Core Web Vitals,
  LCP 1,4 s, TTFB 1 s — **gente de verdade carrega o site**.
- **Rede de espelhos (domínios que mudam):** `goflix50.lol` (o que o
  Davi mandou), `goflixy.lol` (o link da MegaThread), `goflix3.site`
  (indexado pelo Google), `goflix.art` (visto em vídeo em 2026-11-16),
  `goflix.lol` (domínio base). Todos da mesma rede; ver §2 para o
  estado de cada um a partir da VM.

## 2. O bloqueio — tudo 403 a partir da VM

| Tentativa | Resultado |
|---|---|
| Homepage `https://goflix50.lol/`, UA navegador | **403**, 4557 bytes, `Attention Required!` (Cloudflare) |
| Homepage, sem UA (curl padrão) | **403**, 4557 bytes |
| Homepage, UA Android | **403**, 4557 bytes |
| Homepage, UA Googlebot | **403**, 4557 bytes |
| Homepage, headers completos de navegador (Accept, Accept-Language, Sec-Fetch-*, Upgrade-Insecure-Requests) | **403**, 1846 bytes (mesma página de bloqueio, variante curta) |
| Homepage, IPv6 | **403**, 4557 bytes |
| `www.goflix50.lol` | **403**, 4558 bytes |
| Paths: `/filmes`, `/series`, `/search`, `/buscar`, `/assistir`, `/filme/cidade-de-deus`, `/pesquisar?q=cidade+de+deus` | **403**, ~4556–4558 bytes (todos) |
| Leitor de texto `r.jina.ai/https://goflix50.lol/` (IP de outro datacenter) | **403** também ("Target URL returned error 403: Forbidden") |
| `goflix3.site/` e `/serie/the-drops-of-god` (espelho indexado) | **403**, 4548 bytes (mesmo bloqueio) |
| `goflixy.lol` (link da MegaThread) | **000**, 0 bytes (não conecta) |
| `goflix.art` | **000**, 0 bytes (não conecta) |
| `goflix.lol` (domínio base) | 302 → `https://ww17.goflix.lol/` (estacionamento de domínio) |
| `robots.txt` | 200 — mas é o `robots.txt` gerenciado do próprio Cloudflare (template de content-signals), não o do site |
| `sitemap.xml` | 403 (página de bloqueio) |
| Wayback Machine (CDX + availability) | **0 snapshots** — nunca arquivado |
| urlscan.io (`domain:goflix50.lol`) | **0 scans** |
| Google `site:goflix50.lol` | **0 resultados** (nada indexado) |
| GitHub (`"goflix50"`, scraper/cloudstream) | **0 resultados** — nenhum código público do site |
| crt.sh (certificados) | só `goflix50.lol`, `www` e `*.goflix50.lol` — nenhum subdomínio de API/app/CDN |
| DNS | IPs do Cloudflare (172.67.143.13, 104.21.79.92, IPv6) — origem escondida |

Detalhe importante: a página de bloqueio diz **"Sorry, you have been
blocked"** e **não traz formulário de challenge** — sem `challenge-form`,
sem `cf_chl`, sem Turnstile, sem hCaptcha. Não há nada para "resolver":
é um bloqueio duro por reputação de IP (Bot Fight Mode / WAF) na borda
do Cloudflare, não um desafio. Ferramentas de contorno (cloudscraper,
TLS-mimic, headless) **não foram usadas** — furar a proteção anti-bot
está fora das regras do Davi, e não faria sentido de qualquer forma: o
addon roda no servidor, e o servidor precisa passar limpo, com HTTP
normal.

## 3. O que se sabe sem acesso ao site

- **Estrutura de URL (via índice do Google, espelho `goflix3.site`):**
  `/serie/<slug>` (ex.: `/serie/the-drops-of-god`), com seletores de
  temporada e episódio ("Escolha para assistir — Selecione a temporada
  e depois o episódio"), sinopse e "Recomendado para você". Por simetria,
  filmes devem ser `/filme/<slug>` (não confirmado — nenhuma página de
  filme apareceu no índice).
- **Busca:** o HypeStat descreve "streamlined search function"
  (busca direta); a URL do endpoint de busca é desconhecida (nenhum
  caminho pôde ser testado por causa do 403).
- **Player/servidores:** desconhecidos. A MegaThread diz que há
  "outros servidores" para trocar; quais hosts (embeds? HLS próprio?
  MP4?) é impossível saber sem abrir uma página de título.
- **Login/cadastro:** nenhuma fonte menciona login obrigatório; a
  MegaThread não cita cadastro, e os vídeos mostram navegação direta.
  Não dá para afirmar sem abrir o site.
- **Legendas:** não há informação (a página de episódio mostra
  Dublado/Legendado, mas não se sabe se há legenda PT separada).

## 4. Por que não dá para afirmar nem "portável" nem "impossível"

O precedente é o **Netcine** (`NETCINE-INVESTIGACAO.md`): da VM e do
BeamUp, o player devolvia 200 com 0 bytes; no celular do Davi, o mesmo
player servia a página real (3302 bytes) e o vídeo tocava. O muro era
gate de IP — e só o probe no BeamUp provou que o IP do servidor não
passava. O GoFlix está na mesma situação, com um agravante: aqui nem a
homepage passa da VM (403 duro em tudo), enquanto o Netcine ao menos
servia a página vazia. Os dados de tráfego real (Chrome UX, 5,6 mil
visitas/dia, 97% Brasil) provam que o site funciona para IP
residencial/móvel — o bloqueio é da borda contra datacenter, não do
site estar fora do ar. Mas **o addon roda no BeamUp, não no celular**:
mesmo que o celular do Davi abra o site, o servidor precisa passar
também. Só o probe no BeamUp responde isso.

## 5. O que falta (nesta ordem)

1. **Teste no celular do Davi (sem deploy, sem probe):** abrir
   `https://goflix50.lol/` no navegador do celular e confirmar que
   carrega; buscar Cidade de Deus e Breaking Bad; abrir a página do
   título e a do episódio 1x1; anotar (ou printar): a URL da página do
   título, os nomes dos servidores do player, e se há Dublado e
   Legendado. Se o DevTools do navegador permitir, a URL do vídeo
   (master `.m3u8` ou `.mp4`) resolve metade da investigação.
2. **Probe no BeamUp (só com aprovação do Davi — exige rota temporária
   `/_probe-*` no addon + 1 deploy):** mesmo padrão dos probes de
   Netcine/RedeCanais/Abyss — o servidor busca, em paralelo e com
   timeout curto: homepage → busca CdD → página do título → página do
   player → URL final do vídeo (master 200 + `#EXTM3U`, ou MP4 com
   `ftyp` + Range) → 1 segmento 200. Se o BeamUp passar, a cadeia pode
   ser provada e o port desenhado; se der 403/0 bytes como o Netcine,
   o site fecha para o addon (só reabre se o Cloudflare sair do
   caminho ou o addon mudar de IP). Rota removida logo após o probe,
   como nas outras vezes.

## 6. Se o probe passar — caminho do port (esboço, não validado)

Busca por título/ano → página `/filme/<slug>` ou `/serie/<slug>` →
servidores do player → embed/host do vídeo → master HLS ou MP4. Como
os segmentos de outros providers exigem `Referer`, o esperado é usar
o `lib/proxy.js` (v0.6.0+, generalizado por provider na v0.8.0) para
servir o HLS pelo BeamUp, e resolver fresco por request (fora do cache
de 10 min) se as URLs forem assinadas. Riscos a validar no port:
expiração das URLs, IP-bound do master, estabilidade dos espelhos
(numerados, rotacionam — `goflixy.lol` já está morto da VM), e o fato
de que **o Cloudflare pode voltar a bloquear o IP do BeamUp a
qualquer momento**, como já aconteceu com outros sites da rede.

## 7. Atualização — servidores no celular do Davi (2026-12-06 20:51)

O Davi abriu o site no celular (onde o Cloudflare deixa passar) e anotou os
servidores do player:

- **Principal: SuperFlix** — a MegaThread lista o Superflix como fonte
  ("Fonte online para muitos filmes e séries do Betterflix, com mídia
  dublada e legendada"); é da mesma família do SuperflixAPI, já investigado
  e fechado (`SUPERFLIX-INVESTIGACAO.md`: serviço só-iframe). O host exato
  do player SuperFlix usado pelo GoFlix ainda é desconhecido — precisa da
  URL real do iframe.
- **Secundário: MyEmbed** — o `myembed.biz`, o mesmo serviço do player do
  SeuSeriaDoTV (`SEUSERIADOTV-INVESTIGACAO.md`: player com gate por IP —
  página estacionada p/ datacenter). Checagem 2026-12-06 20:51: a RAIZ
  `myembed.biz/` agora devolve 200 com 95 KB da VM — mas isso é a homepage,
  não o player; o endpoint do player continua sem prova a partir de IP de
  datacenter.
- **Secundário: Embedplay** — provavelmente da família embedplayer2; a raiz
  `embedplayer2.xyz/` hoje devolve 200 com a página padrão de hospedagem
  ("Site is created successfully!"), ou seja, o serviço pode ter mudado de
  host ou morrido. O host exato usado pelo GoFlix precisa da URL real do
  iframe.

**O veredito não muda:** conhecer os servidores não destrava o port — o
addon ainda precisa buscar a página do título no `goflix50.lol` (403 do
servidor) para obter o link do player de cada título, e os embeds precisam
do ID por título que só o site dá. O que destravaria: a URL real do iframe
de cada servidor (DevTools no celular do Davi) para testar o alcance de
cada host a partir da VM/BeamUp, ou o probe no BeamUp (§5.2).
