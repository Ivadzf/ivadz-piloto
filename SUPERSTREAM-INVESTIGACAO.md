# Superstream — por que parou de devolver streams

Data: 2026-12-06 · Testes feitos da VM (curl + DNS-over-HTTPS público) e busca web.

**Veredito: MORTO — o upstream único do addon (`auth.dnskode.com`) sumiu do DNS público; o servidor do addon está no ar, mas não tem para onde buscar.**

---

## Resumo em 1 parágrafo

O Superstream não é um scraper: ele é um cliente fino de um backend próprio do
autor, `auth.dnskode.com` — a própria landing page do addon lista esse host 4
vezes como os "4 servidores" dele. Hoje esse host **não existe no DNS público**
(NXDOMAIN no Cloudflare 1.1.1.1 e no Google 8.8.8.8, via DNS-over-HTTPS), assim
como `www.dnskode.com` e `api.dnskode.com`, e o domínio `dnskode.com` não tem
nenhum registro A. O servidor do addon continua no ar e saudável (manifest 200,
`/test-cors` 200, stream 200 em ~1–1,8 s), mas toda busca falha na resolução do
upstream e o addon engole o erro, devolvendo `{"streams":[]}`. A zona DNS
`dnskode.com` foi alterada pela última vez em **30/10/2026** (serial SOA
`2026103000`) — exatamente a janela em que o Davi diz que o addon parou
("por volta de outubro de 2026"). Não é geobloqueio da VM: um nome que não
existe no DNS não resolve em lugar nenhum, nem no celular. Só o autor pode
ressuscitar o addon, recriando os registros DNS / subindo o backend de novo.
Do lado do piloto não há conserto: o upstream era um serviço privado do autor,
não uma fonte pública — não há o que trocar.

## O que o Superstream usa por baixo

- **Addon:** `com.superstream.addon` v1.0.2, hospedado na Baby BeamUp em
  `https://da5f663b4690-superstream.baby-beamup.club/` — mesmo hash de deployer
  do KingVod (`da5f663b4690`), provavelmente mesmo autor. Manifest:
  "🎬 Busca por Título + Ano - Com Detecção de Legendado", só resource
  `stream`, tipos `movie`/`series`, `idPrefixes: [tt, tmdb]`, sem catálogos.
  `contactEmail: support@superstream.com` (genérico, sem evidência de uso).
- **Upstream (único): `auth.dnskode.com`**, declarado na landing page do
  próprio addon (`/`): o card "🖥️ Servidores Conectados" lista "Servidor 1–4",
  todos com o detalhe `auth.dnskode.com`, e o texto promete "Busca em 4
  servidores diferentes" — na prática, um único host repetido 4 vezes. Nenhum
  outro host aparece no manifest, no HTML nem no `script.js` da landing page
  (o JS só tem instalar/copiar URL, checagem de `/manifest.json` e
  `/test-cors`). Não há nome de site de streaming, de API pública nem de
  painel Xtream em lugar nenhum do addon.
- **O que era o `dnskode.com`?** Não apurado — e provavelmente não apurável
  de fora: nenhum repo público (busca na API do GitHub: 0 resultados para
  `dnskode` e para `superstream stremio addon`), nenhuma captura no Wayback
  Machine (0 snapshots do domínio e do manifest do addon), nenhum certificado
  TLS jamais emitido para `*.dnskode.com` (crt.sh vazio), nenhuma menção na
  web (busca por `"dnskode"` só traz homônimos sem relação). DNS do domínio
  em nameservers da Njalla (registrar focado em privacidade:
  `1-you.njalla.no`, `2-can.njalla.in`, `3-get.njalla.fo`). Tudo indica um
  serviço privado do autor (o subdomínio `auth.` sugere um gateway de
  autenticação/API próprio), não uma fonte pública de terceiro.
- **Idade do addon:** footer da landing page diz © 2024 e o selo da página
  marca v1.0.0 (manifest v1.0.2) — addon antigo, que funcionou por ~2 anos
  antes de parar.

## Quando parou — evidência de data

- **Serial SOA da zona `dnskode.com`: `2026103000`** — no formato data
  (`AAAAMMDDNN`), última alteração da zona em **30/10/2026**. Confirmado por
  dois resolvers independentes (Cloudflare DoH e Google DoH devolvem o mesmo
  serial na seção Authority). É a única data objetiva disponível, e bate com
  o relato do Davi ("parou de um dia para o outro, por volta de outubro").
  Ressalva: o serial é um número de versão da zona, não um carimbo de
  "registros apagados" — mas a leitura mais simples é que em 30/10 a zona foi
  mexida e os registros do upstream sumiram (ou o domínio mudou de mãos/DNS
  e os registros não foram recriados).
- **Estado atual (2026-12-06):** o addon já está morto há pelo menos 5
  semanas. Nenhum sinal de retorno: sem snapshots, sem posts, sem repo, sem
  nova versão no diretório stremio-addons.net (continua listado como v1.0.2
  com a mesma descrição).

## Por que não é geobloqueio da VM

- O bloqueio regional foi a hipótese deixada em aberto na análise dos 13
  addons, por analogia com o MovieBox (403 regional na VM). **Aqui ela não
  se sustenta:** `auth.dnskode.com` dá **NXDOMAIN** em resolvers públicos
  independentes (Cloudflare e Google). Um nome inexistente não resolve em
  rede nenhuma — nem na VM, nem no celular do Davi, nem no próprio servidor
  do addon na Baby BeamUp (que usa DNS real, não o da VM). O teste no
  celular é **desnecessário para este veredito**: ele só repetiria o mesmo
  `{"streams":[]}`.
- O comportamento do endpoint confirma falha rápida no servidor, não
  bloqueio de conteúdo: todos os títulos devolvem `{"streams":[]}` em
  ~0,9–1,8 s (rápido demais para timeout de upstream; compatível com falha
  imediata de DNS), inclusive um ID inexistente (`tt0000000`) e IDs TMDB —
  ou seja, a falha acontece antes de qualquer busca por título.

## Evidências (probes de 2026-12-06)

| Probe | Resultado |
|---|---|
| `GET /manifest.json` | 200, 1,5 s — `com.superstream.addon` v1.0.2, só `stream` |
| `GET /stream/movie/tt0317248.json` (Cidade de Deus) | 200, `{"streams":[],"cacheMaxAge":1800}` |
| `GET /stream/series/tt0903747:1:1.json` (Breaking Bad 1x1) | 200, `{"streams":[]}` |
| `GET /stream/movie/tt0111161.json` (Shawshank) | 200, `{"streams":[]}` |
| `GET /stream/movie/tt0133093.json` (Matrix) | 200, `{"streams":[]}` |
| `GET /stream/series/tt0944947:1:1.json` (GoT 1x1) | 200, `{"streams":[]}` |
| `GET /stream/movie/tt0000000.json` (ID inexistente) | 200, `{"streams":[]}` em 1,6 s |
| `GET /stream/movie/tmdb:27205.json` | 200, `{"streams":[]}` |
| `GET /test-cors` | 200 `{"status":"ok",...}` — servidor do addon saudável |
| Landing page `/` | 200 — card "Servidores Conectados": 4× `auth.dnskode.com` |
| DoH Cloudflare `auth.dnskode.com` A | **Status 3 NXDOMAIN** |
| DoH Google `auth.dnskode.com` A | **Status 3 NXDOMAIN** |
| DoH Cloudflare `www.dnskode.com` / `api.dnskode.com` A | **Status 3 NXDOMAIN** |
| DoH Cloudflare `dnskode.com` A | Status 0, **sem resposta (NODATA)** — nenhum registro A |
| DoH Cloudflare `dnskode.com` NS | `1-you.njalla.no`, `2-can.njalla.in`, `3-get.njalla.fo` |
| SOA `dnskode.com` | `2026103000` (última alteração ~30/10/2026) |
| Wayback: `dnskode.com` e manifest do addon | 0 snapshots |
| crt.sh `%.dnskode.com` | `[]` — nenhum certificado emitido |
| GitHub API: `dnskode` / `superstream stremio addon` | 0 repositórios |
| Busca web `"dnskode"` / `"auth.dnskode.com"` | só homônimos, nada sobre o addon |
| stremio-addons.net | SuperStream listado, v1.0.2, mesma descrição — sem versão nova |
| Hash de deployer `da5f663b4690` | não bate com sha256 de `kingvod`, `superstream`, `dnskode`, `king`, `vod` etc. — autor não identificado |

## Tem conserto do lado do piloto?

**Não.** O que morreu foi o backend privado do autor, não um componente
trocável:

- Não há upstream público identificável para apontar no lugar — o
  `auth.dnskode.com` era o serviço do autor, e nada no addon revela qual
  site/API ele consultava por trás.
- Não há código-fonte público do addon para forkar nem para ver o que ele
  chamava (o deploy na Baby BeamUp é o binário/servidor dele; a landing page
  só entrega HTML/CSS/JS estáticos).
- Se o autor recriar os registros DNS e subir o backend de novo, o addon
  volta sozinho, sem mudar nada — o servidor do addon está no ar e o código
  não mudou (manifest continua v1.0.2). Vale re-checar o DNS de
  `auth.dnskode.com` daqui a algumas semanas; se voltar a resolver, retestar
  1 título.
- **Não tentar "ressuscitar" apontando o piloto para outro host com o nome
  do addon** — o Superstream é projeto de terceiro; o que se pode aproveitar
  dele é zero, porque as fontes dele nunca foram públicas.

## O que ficou sem apurar (e por quê não muda o veredito)

- O conteúdo exato do que o `auth.dnskode.com` servia quando estava no ar
  (qual API/site por trás): sem DNS, sem certificado, sem arquivo e sem repo,
  não há como saber — e não faz diferença para o piloto, porque era serviço
  privado do autor.
- A data exata da morte: só se sabe a última alteração da zona (30/10/2026)
  e que em 06/12/2026 já está morto. O Davi pode confirmar se o dia em que
  parou no celular dele foi ~30/10.

## Nota de metodologia (resolver da VM)

O resolver local da VM **fabrica respostas**: `getent hosts` devolve
`198.18.198.x` para qualquer nome — inclusive `example.com` e domínios
certamente inexistentes — e o teste de TCP direto também é interceptado pelo
proxy de egresso (porta 1 "aberta" num IP de teste prova isso). Por isso
**todas** as conclusões de DNS acima vêm de DNS-over-HTTPS público
(Cloudflare e Google), não do resolver local, e os testes de porta/TCP
contra `198.18.198.15` foram descartados como inválidos.
