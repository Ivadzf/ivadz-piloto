# King Cine — addon Stremio/Nuvio (stream-only)

Addon do Davi, para testar se o modelo addon resolve os problemas dos
plugins (nem todos aparecem, instáveis, lentos). Repo público no GitHub:
**`Ivadz/ivadz-piloto`**. Deploy: **Baby BeamUp** (processo longo, sem o teto
de ~10s do Vercel Hobby — o pedido pode levar até ~31s com o timeout de 30s
por provider; ver `TESTE.md`).

> **Correção 2026-12-06:** o BeamUp antigo morreu — `beamup.stremio.com`
> não resolve DNS (confirmado no navegador em nuvem, `DNS_PROBE_STARTED`) e
> `*.beamup.dev` também não. O BeamUp atual é a **Baby BeamUp**, painel em
> https://baby-beamup.club (HTTP 200) e addons em
> `https://<hash12>-<nome>.baby-beamup.club`. A URL final esperada deste
> piloto é `https://cf2d369ae40b-ivadz-piloto.baby-beamup.club/manifest.json`
> (`cf2d369ae40b` = primeiros 12 caracteres do sha256 de `ivadzf`, em
> minúsculo — o script beamup faz tolower no username antes do hash).
> Nada com `beamup.dev` ou `beamup.stremio.com`
> funciona mais — as referências antigas foram removidas deste README.

## O que é

Addon no protocolo Stremio, só com o recurso `stream` (sem catálogo):

- `id`: `org.ivadz.kingcine` · `versão`: `0.2.0` · nome: **King Cine** — o `id` mudou na v0.2.0 (era `org.ivadz.nuvio-pilot`): quem instalou o piloto precisa **reinstalar** o addon pela URL do manifest, pois o Stremio/Nuvio trata o id novo como um addon diferente. O Davi aprovou a troca em 2026-12-06 (o protótipo nunca foi publicado, só ele tinha instalado).
- Tipos: `movie` e `series` · `idPrefixes`: `["tt"]`
- Providers, nesta ordem na resposta: **1) VenoPlay, 2) MovieBox, 3) PrimeFlix**
- Fluxo por pedido: o Stremio/Nuvio pede
  `/stream/<movie|series>/<tt-id>[:temporada:episódio>].json` → o addon busca
  o título/ano no Cinemeta (sem chave) → roda os 3 providers em paralelo com
  timeout de 30s cada → devolve as streams no formato Stremio.
- Cache em memória de 10 minutos por id. Provider que falha devolve `[]` e não
  derruba os outros; o erro é logado com o nome do provider.

## Formatador de streams

Cada stream chega ao Nuvio/Stremio com o título em 3 linhas (ver
`lib/streams.js`) — só com dados que já existem, nada inventado:

```
MovieBox · 1080p
🎬 City of God (2002)
🎞️ Filme · Original Audio
```

Linha 1 = provider + qualidade; linha 2 = título + ano (+ `— SxE` em séries);
linha 3 = tipo + áudio. O `name` da stream continua sendo o nome do
provider. Sem `TMDB_API_KEY`, o título vem em inglês (Cinemeta); com a
chave, em PT-BR.

## Regra dura: nenhuma chave embutida

- Não há `TMDB_API_KEY` nem nenhuma outra credencial no código.
- O título/ano é resolvido via **Cinemeta** (`v3-cinemeta.strem.io`, sem chave).
  O Cinemeta também devolve o `moviedb_id` (TMDB id numérico) que os providers
  usam — ver `lib/meta.js`.
- Se a variável de ambiente `TMDB_API_KEY` existir, ela é usada como melhoria
  opcional: o título vem em PT-BR do TMDB (ver `.env.example`). Sem ela, o
  addon funciona só com o Cinemeta.
- As 2 chaves HMAC do MovieBox são as do app oficial, já públicas no
  CinemaOS e no repo de plugins, com uso aprovado pelo Davi em 2026-12-04
  (assinam como o app oficial e podem ser revogadas). Nenhuma outra credencial
  é usada.

## Limitação conhecida (sem TMDB_API_KEY)

O Cinemeta devolve o título em inglês. Providers que buscam por título PT-BR
no site (PrimeFlix) podem não achar títulos cujo nome PT-BR difere do
original — ex.: **Cidade de Deus** (Cinemeta: "City of God"). Com
`TMDB_API_KEY`, esse caso passa a funcionar. O MovieBox não sofre com isso:
ele busca pelo título em inglês, como o app oficial.

## Arquivos

| Arquivo | O quê |
|---|---|
| `index.js` | Manifest, stream handler, cache, timeouts, servidor local |
| `api/index.js` | Entrypoint p/ Vercel (serverless) — só p/ deploy futuro |
| `lib/meta.js` | Título/ano/runtime/TMDB id via Cinemeta (+ TMDB opcional via env) |
| `lib/streams.js` | Formato do plugin Nuvio → formato Stremio (`behaviorHints.proxyHeaders`) |
| `providers/venoplay.js` | Cópia verbatim do repo de plugins (159 linhas) |
| `providers/primeflix.js` | Cópia do repo + 1 adaptação: `getStreams(..., infoOverride)` |
| `providers/moviebox.js` | Baixado do repo (`raw.githubusercontent.com/Ivadzf/ivadz-nuvio-repo/main/providers/moviebox.js`, 1067 linhas, bytes do remoto) + 1 adaptação: `getStreams(..., infoOverride)` |
| `vercel.json` | Reescreve tudo p/ `api/index.js` (alternativa não usada — ver "Por que não Vercel") |
| `beamup.json` | `{"projectName": "ivadz-piloto", "lastCommit": ""}` (deploy Baby BeamUp; `lastCommit` é atualizado no deploy, como no exemplo do WebStreamr) |
| `beamup-host.json` | `{"host": "cf2d369ae40b-ivadz-piloto.baby-beamup.club"}` (domínio público do app na Baby BeamUp — gerado no deploy nos addons de exemplo; aqui já vai commitado para o push incluir) |
| `.env.example` | `TMDB_API_KEY` opcional |
| `TESTE.md` | Resultado dos testes locais (números reais) |

Headers: o Referer do PrimeFlix e os headers do MovieBox (Referer,
User-Agent e o Cookie assinado de curta duração da própria API) vão em
`behaviorHints.proxyHeaders.request`, o campo do protocolo Stremio para
headers do player. O VenoPlay **não** manda Referer (o uqload serve promo
com Referer) e devolve `headers: {}`.

## Rodar local

```bash
cd nuvio-addon-pilot
npm install
node index.js
# [king-cine] rodando em http://localhost:7000/manifest.json
```

Com TMDB opcional:

```bash
TMDB_API_KEY=sua-chave node index.js
```

## Testar com curl

```bash
# Manifest
curl http://localhost:7000/manifest.json

# Filme — Cidade de Deus
curl http://localhost:7000/stream/movie/tt0317248.json

# Série — Breaking Bad 1x1
curl http://localhost:7000/stream/series/tt0903747:1:1.json
```

Resultado dos testes feitos nesta VM: ver **`TESTE.md`**.

## Instalar no Stremio / Nuvio

URL do manifest (depois do deploy na Baby BeamUp):

```
https://cf2d369ae40b-ivadz-piloto.baby-beamup.club/manifest.json
```

1. No Stremio: Addons → colar a URL do manifest na busca → Instalar.
2. No Nuvio: Addons → adicionar a mesma URL do manifest.
3. No AOTV: colar a URL manualmente na tela de addons (o botão "Abrir com"
   do stremio-addons.net não reconhece o AOTV).

Depois é só abrir um filme/série: as streams do addon aparecem junto com as
dos outros addons. Atualizações do addon não pedem reinstalação — é só o
servidor que muda — **exceto a v0.2.0, que trocou o `id` do manifest
(`org.ivadz.nuvio-pilot` → `org.ivadz.kingcine`): quem tinha o piloto
instalado precisa remover o antigo e instalar o King Cine pela URL acima**.

## Deploy na Baby BeamUp (só o Davi pode fazer — exige a chave SSH dele)

O deploy da Baby BeamUp é por **git push via SSH para o deployer**, não por
botão num painel. Painel web existe (https://baby-beamup.club, "BeamUp Dev
Panel", login com GitHub), mas o deploy em si é o push abaixo.

Como funciona (confirmado no repo Stremio/stremio-beamup, no gist do script
beamup e no workflow de deploy do WebStreamr, addon vivo na Baby BeamUp):

- **Deployer (host SSH):** `a.baby-beamup.club` (SSH na porta 22, usuário
  `dokku` — `ssh-keyscan` respondeu da VM em 2026-12-06).
- **Slug do app:** `cf2d369ae40b/ivadz-piloto` — `cf2d369ae40b` são os 12
  primeiros caracteres do sha256 de `ivadzf` (minúsculo, com quebra de
  linha — o script beamup faz tolower no username antes do hash, então
  `echo ivadzf | shasum -a 256 | cut -c1-12`).
- **Remote git:** `dokku@a.baby-beamup.club:cf2d369ae40b/ivadz-piloto`
- **Push:** `git push beamup main` — o Dokku compila com o buildpack
  Herokuish a partir do `package.json` e roda `npm start`. O linter do
  BeamUp confere que o app serve um manifest Stremio válido e recusa o
  deploy se não servir.
- **Domínio público:** `cf2d369ae40b-ivadz-piloto.baby-beamup.club`
  (em `beamup-host.json`, já commitado neste repo).
- **Variáveis de ambiente e logs:** por SSH, com a mesma chave:
  `ssh dokku@a.baby-beamup.club config:set cf2d369ae40b/ivadz-piloto TMDB_API_KEY=<chave>`
  e `ssh dokku@a.baby-beamup.club logs cf2d369ae40b/ivadz-piloto`.

Pré-requisitos já prontos neste repo: `package.json` com
`"start": "node index.js"`, servidor ouvindo `process.env.PORT`
(`index.js`), `beamup.json` e `beamup-host.json`.

### Passo a passo no Termux (comandos prontos, na ordem)

**1. Criar a chave SSH (se ainda não tiver uma) e subir a pública no GitHub.**
Em 2026-12-06 o Davi tinha **zero chaves SSH públicas** na conta
(`api.github.com/users/Ivadzf/keys` vazio) — sem isso o push não autentica.

```bash
pkg install git openssh
ssh-keygen -t ed25519 -C "Ivadzf"
# apertar Enter 3 vezes (sem senha, para o push não pedir nada)
cat ~/.ssh/id_ed25519.pub
```

Copiar a linha que o `cat` mostrou (começa com `ssh-ed25519`) e colar em
https://github.com/settings/keys → **New SSH key** → colar → **Add SSH key**.
A chave **privada** (`id_ed25519`, sem `.pub`) nunca sai do celular, nunca
vai para o GitHub nem para o chat.

**2. Baixar o script beamup (do Stremio, chave de controle pública dele) e
sincronizar as chaves do GitHub no deployer.**

```bash
cd ~
curl -s -o beamup https://gist.githubusercontent.com/Ivshti/ead827b3b853a63e84a4ef821e96258a/raw/beamup
chmod +x beamup
./beamup a.baby-beamup.club sync-github-keys Ivadzf
```

O script usa uma chave de controle do próprio Stremio (publicada no gist
de propósito) só para pedir ao deployer que baixe as chaves públicas do
GitHub do Davi. Tem que mostrar algo como chaves sincronizadas, sem erro.
Se der erro de conexão, tentar de novo (o Termux às vezes cai no meio).

**3. Clonar o repo e apontar o remote do BeamUp.**

```bash
git clone https://github.com/Ivadzf/ivadz-piloto.git
cd ivadz-piloto
./beamup a.baby-beamup.club add-remote Ivadzf ivadz-piloto
# ou, sem o script:
# git remote add beamup dokku@a.baby-beamup.club:cf2d369ae40b/ivadz-piloto
git remote -v
# tem que listar origin (github) e beamup (dokku@a.baby-beamup.club)
```

(O `add-remote` também roda o `sync-github-keys` de novo.)

**4. Deploy — o push.**

```bash
git push beamup main
```

O primeiro push demora (build: `npm install` + linter do manifest). O log
tem que terminar com o app no ar. Se o push pedir senha ou der
`Permission denied (publickey)`, voltar ao passo 1/2: a chave pública não
está no GitHub ou o sync não rodou.

**5. Conferir.**

```bash
curl https://cf2d369ae40b-ivadz-piloto.baby-beamup.club/manifest.json
# tem que devolver o manifest JSON ("id":"org.ivadz.kingcine")
```

Ou abrir a mesma URL no navegador do celular.

**6. Opcional — TMDB_API_KEY:** depois do deploy, com a chave SSH
funcionando:

```bash
ssh dokku@a.baby-beamup.club config:set cf2d369ae40b/ivadz-piloto TMDB_API_KEY=<sua-chave>
```

Sem ela o addon funciona só com o Cinemeta (título em inglês); com ela, o
PrimeFlix acerta títulos cujo nome PT-BR difere do original (ex.: Cidade
de Deus). A chave NUNCA vai para o código nem para o repo — só na variável
de ambiente do servidor. Depois de definir, o Dokku reinicia o app
sozinho. Logs, se precisar: `ssh dokku@a.baby-beamup.club logs
cf2d369ae40b/ivadz-piloto`.

### Por que não Vercel

O `vercel.json` + `api/index.js` continuam no repo, mas o plano Hobby da
Vercel limita a função serverless a ~10s e tem cold start. O piloto usa
timeout de 30s por provider (pedido até ~31s) — na prática, a Vercel não
serve para este piloto. Baby BeamUp (processo longo) é o caminho. Ver
`TESTE.md` para os tempos medidos.

## Testar no celular (depois do deploy)

1. Abrir no navegador do celular:
   `https://cf2d369ae40b-ivadz-piloto.baby-beamup.club/manifest.json` — tem que mostrar o manifest.
2. Instalar o addon no Nuvio (Addons → colar a URL) e no Stremio, se quiser.
3. **Cidade de Deus** (filme, `tt0317248`): esperar até ~30s na primeira
   abertura. Esperado: MovieBox com fontes PT-BR (na VM deu 0 por 403 de
   região — no celular é o teste que vale). Sem `TMDB_API_KEY`, o PrimeFlix
   pode não achar este título; com a chave, deve achar.
4. **Breaking Bad 1x1** (`tt0903747:1:1`): esperado PrimeFlix 720p Dublado
   (foi o que voltou no teste local) + VenoPlay/MovieBox se o celular
   alcançar os hosts.
5. Repetir um título já aberto: a segunda vez deve ser instantânea (cache
   de 10 min no servidor).

## Próximos passos (depois do teste no celular)

1. Retestar no celular do Davi (a VM dá 403 de região no MovieBox — esperado).
2. Se o piloto provar melhor que os plugins: portar os demais providers e,
   só então, pensar em aposentar o repo de plugins.
