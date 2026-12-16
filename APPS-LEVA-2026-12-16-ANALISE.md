# Leva 2026-12-16 — 7 APKs + 2 sites

## Resumo
0/7 APKs portáveis (todos o mesmo template IPTV VibeOne, painel Xtream com credencial provisionada). Sites: Multicanais portável e provado na VM (pendente celular + probe Render com go); KE TV não vale como provider.

## APKs VOD — Cine Pipoca, Filmes e Séries em português, MegaFlix, NetCine
Mesmo app white-label VibeOne (`devplay.vibeone`), 1616 entradas, 26.943 strings comuns; difere logo/package/cert/`libvxsec.so`. Host do painel + chave de assinatura só ofuscados no nativo; API assinada HMAC (`X-VX-Signature`), autorização por dispositivo/package, entrega de usuário/senha Xtream, `player_api.php`. Disfarce negativo: sem NETCINEVAR/dg10.tv/pp_hlsProtected, sem duplicata de fonte conhecida. NetCine app ≠ site Netcine candidato a plugin. **Não portáveis** — se toca sem conta é credencial Xtream compartilhada provisionada; se pede código é conta do usuário. Ambos barrados.

## APKs TV Express Premium / CANAIS E PLAYER / Canais
Mesmo template VibeOne, slugs `tvexpresspremium`/`tvecanais`/`tvexpresscanais` em `strapps.appsystem.store`, chave HMAC embutida distinta por app, trava pacote/certificado, PairIP. Conteúdo Xtream após login/registro de dispositivo; sem credencial literal, sem guest; GET sem assinatura 404. Não é duplicata do ZappTV. **Não portáveis** — conta/assinatura Xtream via painel com API assinada.

## multicanaishd.bayern — portável e provado na VM
145 canais, densidade premium (ESPN 1–6, SporTV 1–4, Premiere 1–8, HBO, Telecine, Combate, bloco Portugal) que complementa o ZappTV (460). Cadeia: `/canal/<slug>` → `e.ebtv2.lat/<slug>` → HLS `error.txt` sem Referer, segmentos 200 sem Referer; 8 canais testados, SporTV 1280×720 medido. Hash rotaciona por fetch → resolve na hora do play (~66 KB/play). Pendente: play no celular (extensão `.txt` no Nuvio) e probe IP Render (com go). Opções 2–4 bloqueadas/inconclusivas (403 Cloudflare VM, RedeCanais timeout) e desnecessárias.

## ketv.com.br — não portar como provider
269 canais FAST/regional/gospel, 242 m3u8 diretos embutidos no SSR (1,35 MB), 23 YouTube, zero pay-TV premium, links assinados expirados no próprio SSR, 145 hosts com churn alto. Tecnicamente aberto, valor baixo vs ZappTV; no máximo garimpar canais pontuais.

## Probe multicanaishd na Render (2026-12-16, go Davi) — PASSOU
Rota temporária fixa sportv/espn/premiere/globosp: página `e.ebtv2.lat/<slug>` 200 (~66 KB), playlist `error.txt` 200 `#EXTM3U` (~350 B), segmento 206 `video/mp2t` TS válido sem Referer — 4/4 do IP da Render. Cross-IP provado: playlist gerada na Render tocou da VM com UA ExoPlayer (playlist 200, segmento 206 nos 4). Rota removida, 404 verificado. Hash da playlist rotaciona por fetch → resolver na hora do play; custo ~66 KB/play (página do player), sem vídeo pelo servidor. Pendente: play no celular Nuvio (extensão `.txt`; sufixo `#video.m3u8` provável) e go pra portar.
Desenho integração: fonte TV complementar ao ZappTV no mesmo catálogo `kingcine-tv` (ids próprios `kc-mc:<slug>` ou unificados), dedupe por nome normalizado de canal (SporTV/ESPN/Premiere/Globo existem nos dois → 2 streams no mesmo meta, multicanais como alternativa premium), categorias mapeadas pras 13 fileiras PT-BR existentes (Esportes absorve ESPN/SporTV/Premiere/Combate; bloco pt-* em Variedades/Portugal), resolve-on-play com cache curto da página, breaker se e.ebtv2.lat cair.
