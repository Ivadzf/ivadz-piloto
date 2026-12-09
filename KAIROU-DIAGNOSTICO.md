# Diagnóstico: Kairou devolve 0 streams no addon

Data: 2026-12-08 · Provider: `providers/kairou.js` · Site: https://www.kairou.space/
Testes feitos da VM (curl + Node, sem navegador, sem login).

**Sintoma:** o provider Kairou não devolve nenhuma stream no addon (0 streams
para qualquer título). Validado FUNCIONANDO a partir da VM em nov/2026
(BB 1x1 kingvod 1080p dublado, Inception 4 streams, Fight Club 2 streams) —
então algo mudou no site/API desde então.

## 1. Causa raiz (em uma linha)

**Dupla:** (1) o `/api/extract` passou a exigir um cookie de sessão de
playback — sem ele, 403 `playback_session_required`, e o provider (fetch
sem cookie jar, erro em qualquer status não-OK) nunca cria a sessão;
(2) o schema da resposta mudou de `streams[]` para `sources[]` — o
provider testa `Array.isArray(data.streams)` e devolveria `[]` mesmo
com a sessão criada.

## 2. Provas (VM, 2026-12-08)

| Teste | Resultado |
|---|---|
| Homepage `https://www.kairou.space/` | **200**, 18925 bytes — site no ar, HTML server-rendered (`/filme/<tmdb>-<slug>`, `/serie/...`, `/anime/...`) |
| `GET kairou.space/api/extract?tmdbId=598&type=movie&season=1&episode=1&title=Cidade%20de%20Deus` | **301** → `https://www.kairou.space/api/extract?...` (apex → www; o `fetch` do provider segue redirect por padrão, então o 301 sozinho não é o problema) |
| `GET www.kairou.space/api/extract?...` (UA navegador + Referer) | **403**, 36 bytes, `{"code":"playback_session_required"}` — nginx/1.24.0 + `X-Powered-By: Express`, `Content-Type: application/json` |
| `POST /api/playback/session` SEM header `Origin` (só `X-Kairou-Playback: 1`) | **403**, 33 bytes, `{"code":"playback_origin_denied"}` |
| `POST /api/playback/session` COM `Origin: https://www.kairou.space` + `X-Kairou-Playback: 1` | **204**, 0 bytes + `Set-Cookie` (sessão criada) |
| `GET /api/extract?...` COM o cookie da sessão | **200**, CdD 10104 bytes, `{"ok":true,"cached":false,"totalLatencyMs":2700,"sources":[4]}`; BB 1x1 200, 7265 bytes, 5 sources |
| Desambiguação: extract COM cookie, SEM `Origin` | **200** — funciona |
| Desambiguação: extract COM `Origin`, SEM cookie | **403** `playback_session_required` |
| Desambiguação: extract SEM cookie, SEM `Origin` (controle) | **403** `playback_session_required` |

Conclusão da desambiguação: **o COOKIE é o que destrava o extract**; o
header `Origin` só é exigido no POST que cria a sessão, não no extract.

## 3. Como o frontend resolve (bundle `/assets/index-5n5XDLJ-.js`, lido da VM)

```js
function Uf(){ // cria a sessão (singleton por página, timeout 5 s)
  if(!Hf){
    Hf = fetch(`/api/playback/session`, {method:`POST`,
      headers:{"X-Kairou-Playback":`1`}, cache:`no-store`, ...})
      .then(e=>{if(!e.ok) throw Error(`Playback session error ${e.status}`)})
  }
  return Hf
}
async function Wf(e,t){ // fetch com retry de sessão
  let i = await fetch(e, {signal:t, cache:`no-store`, headers: ...});
  if (i.status!==403 || (await i.json())?.code !== `playback_session_required`) return i;
  await Uf(); // cria a sessão (o navegador passa a mandar o cookie)
  return fetch(e, r); // repete o request original, 1x
}
```

O `POST /api/playback/session` devolve 204 e seta o cookie; o navegador
o manda automaticamente nos requests seguintes. O `fetch` do Node **não
tem cookie jar** — o provider precisa capturar o `Set-Cookie` e repassar
como header `Cookie` manualmente. O mesmo `Wf` cobre também
`/api/channels/<id>/playback` (TV ao vivo). O `Kf` (extract do frontend)
usa mais parâmetros que o provider (`tmdbId, anilistId, imdbId, title,
romajiTitle, nativeTitle, year, season, episode, animeLang,
episodesCount, format, early, refresh`), mas os parâmetros antigos do
provider (`tmdbId, type, season, episode, title`) **continuam aceitos**
— o teste acima usou exatamente eles e deu 200.

## 4. O que o extract devolve hoje (novo schema)

`{"ok":true,"cached":false,"totalLatencyMs":<ms>,"sources":[...],"subtitles":[...],"errors":[...]}`

Cada source: `{id, provider, serverLabel, title, url, proxiedUrl,
kind: "mp4"|"hls"|"dash", resolution, height, latencyMs, needsProxy,
qualities: [], audioTracks: [{label, language}], subtitles: []}`.
Não existem mais `isDub/isHls/alive/status/rank/server` — o áudio vem
de `audioTracks[].language` + `serverLabel`, a qualidade de
`resolution`, o tipo de `kind`.

CdD (4 sources): **arara** 1080p Dub, MP4 direto
(`ancient-frost-48de.2fmveytafak3.workers.dev/...`, `needsProxy:
false`); **jade** HLS via `/api/proxy?url=<embedplayer2.xyz/.../master.m3u8>&referer=...&mediaToken=...`;
**coruja** 720p HLS via `/api/proxy` (watchplay `vid7102402.hclod.qzz.io`);
**solstice** 1080p HLS via `/api/proxy` (totallyacdn `m3u8-proxy`).
BB 1x1 (5 sources): as 4 acima + **zephyr** DASH
(`/api/proxy?url=<proxy.yenime.net/manifest.mpd?...>`).
`errors[]`: Obsidian/Aether/Vortex `http_403`, Koi/Velvet
`cached_miss`, Lyra/Polaris/Orion `skipped`, Aurora/Zeus `http_0`,
Sabiá `http_404`. Legendas: 16 PT-BR via `/api/subtitle?url=...&referer=...&mediaToken=...`
(SRT) — o formato de stream do addon não carrega legenda separada
(como no Pomfy, seria via rota `file` do proxy; fora do escopo do fix).

As URLs são assinadas e de vida curta (`mediaToken=<epoch>.<token>` no
`/api/proxy`; `md5` + `expires` no upstream do embedplayer2) — o
provider deveria rodar **fresco por request**, fora do cache de 10 min,
como FSHD/Pomfy/WatchPlay/FilmeFlix (hoje o Kairou está no cache).

## 5. Fix especificado (`providers/kairou.js` — NÃO aplicado)

1. **Sessão** (em `fetchJson` ou num wrapper, antes do extract — ou no
   403, como o frontend): `POST MAIN_URL + '/api/playback/session'`
   com headers `{X-Kairou-Playback: '1', Origin: MAIN_URL,
   Referer: MAIN_URL + '/', User-Agent: UA}`; capturar o `Set-Cookie`
   da resposta 204 e repetir o request original com header `Cookie:
   <valor>`. Repetir no máximo 1x. Guardar o cookie em módulo para
   reutilizar entre chamadas e renovar no próximo 403
   `playback_session_required`. Detalhe: trocar `MAIN_URL` para
   `https://www.kairou.space` (evita o 301 apex → www).
2. **Schema**: ler `data.sources` (fallback para `data.streams` se o
   antigo voltar); mapear: `name` = `provider`; `title` = `serverLabel`;
   `url` = absoluta, ou `MAIN_URL + url` quando começa com `/api/proxy`;
   `quality` = `normalizeQuality(resolution)`; áudio: dublado se
   `serverLabel` ou `audioTracks` indicam PT-BR Dub (`label` com
   "Dub" / `language` `pt-BR`), senão legendado/original conforme
   `audioTracks`; `headers` = UA + Referer (e `Cookie` da sessão — ver
   §6). A ordenação por `alive`/`status` morre com o schema antigo —
   ordenar por `latencyMs` (menor primeiro) ou manter a ordem do
   backend.
3. **`kind === 'dash'`** (zephyr): o ExoPlayer toca DASH, mas o formato
   de stream do addon não distingue — manter ou filtrar; decidir no
   teste no celular.
4. **Fresco**: mover o Kairou para `freshJobs` em `index.js` (URLs
   assinadas de vida curta, como os outros 4).

## 6. O que falta provar (só o celular/deploy prova)

- Se o `/api/proxy` do Kairou exige o cookie de sessão no playback: o
  player busca a URL do stream com os `headers` do stream — se o proxy
  exigir a sessão, o `Cookie` precisa ir nos headers do stream (e
  sobreviver ao cache de 10 min) ou o addon precisa servir pelo proxy
  próprio (`lib/proxy.js`).
- Se o `POST /api/playback/session` passa do IP do BeamUp (da VM passou
  com `Origin`; o BeamUp provavelmente passa, mas só o deploy prova).
- Duração da sessão (se cobre o cache de 10 min ou se cada request
  precisa de sessão nova).
