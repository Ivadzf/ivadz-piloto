// providers/megaembed.js — provider MegaEmbed (mgeb.lat) (v0.9.12, 2026-12-09)
//
// Fonte: mgeb.lat (família MegaEmbed — o player "MGEB" do site do Iracema
// Flix), PT-BR, sem login/captcha/Turnstile — investigação completa em
// MEGAEMBED-ANALISE.md. Cadeia provada ponta a ponta da VM (CdD e Duna 2,
// até o segmento):
//
//   1. GET https://mgeb.lat/embed/<tmdb> (200, ~15 KB, token novo a cada
//      fetch) -> `var sources = [...]` no HTML. O <tmdb> é o id do TMDB
//      (598 = CdD, 693134 = Duna 2) — o id numérico do IMDb NÃO resolve
//      (embed/15239678 devolve `var sources = []`).
//   2. Cada fonte é um HLS direto (`direct: true`) ou o proxy `hls.php`
//      (sem `direct`). SÓ A DIRETA ENTRA: o proxy hls.php dá 403 da VM
//      e a probe no BeamUp (2026-12-09, lida no vivo) deu
//      verdict proxy-blocked em 220 ms (embed 200, playlist HEAD 404 e
//      GET 404) — o proxy está FECHADO p/ o addon.
//
// REFERER POR FONTE — as duas fontes diretas observadas têm regras
// OPOSTAS, e o objeto da fonte declara qual vale (`noReferrer`):
//
//   - uqload (`strm<N>.uqload.vc`, ex.: CdD): a fonte traz
//     `"noReferrer": true`. O master EXIGE sem Referer (ou Referer do
//     próprio host): sem Referer -> master COMPLETO (#EXT-X-MEDIA pt+es,
//     variante absoluta com query); com Referer de terceiro (o embed)
//     -> master DEGRADADO (sem #EXT-X-MEDIA, variante relativa
//     `index.m3u8` — que dá 403 sem a query de auth). Por isso essa
//     fonte vai por URL DIRETA + proxyHeaders só com UA (sem Referer):
//     master, variante e segmento provados 200 SEM Referer (segmento
//     743.352 B, sync 0x47). O proxy do addon NÃO serve aqui: ele sempre
//     manda Referer (o do embed) e receberia o master degradado.
//     (A URL direta termina em .m3u8, então o player do AOTV detecta
//     o HLS — ver v0.8.1. Uma fonte `noReferrer` sem .m3u8 não tem
//     caminho provado e é descartada com warn, fail-closed.)
//   - marketforecasting (`<sub>.marketforecasting.cfd`, ex.: Duna 2):
//     sem `noReferrer`. O master EXIGE Referer (404 sem, 200 com
//     Referer do embed). Vai pelo PROXY do addon (lib/proxy.js, rotas
//     /proxy/megaembed/hls/*, mesmo padrão do Cinegratis/HypeFlixVIP):
//     o Referer é resolvido no servidor, o player do celular não
//     precisa mandar nada nos segmentos, e a URL sai com o sufixo
//     .m3u8 (o master direto termina em .txt — o AOTV não detectaria
//     o HLS sem o sufixo).
//
// FILMES SÓ: na amostra, as séries só têm o proxy hls.php (BB 1x1/1x2,
// Round 6 S1E1: embed 200, nenhuma fonte direta) — mediaType 'tv'
// devolve [].
//
// COBERTURA PARCIAL: ~2 de 7 filmes da amostra têm fonte direta (CdD e
// Duna 2); o resto só tem o proxy, que é bloqueado. O provider retorna
// a fonte direta quando ela existe, e nada quando não existe. A fonte
// direta também ROTACIONA (o embed da Duna já devolveu `var sources`
// vazio numa leva) — [] temporário não é bug, é o site.
//
// ÁUDIO (a partir da playlist, nunca inventado):
//   - A faixa de áudio DEFAULT do master manda: pt/por/pt-BR (ou NAME
//     "Português") -> "Dublado" (CdD: pt DEFAULT=YES — é o que o usuário
//     ouve). Qualquer outro idioma default -> "Original" (é o áudio
//     original do título — a fonte direta toca o default do site).
//   - Sem #EXT-X-MEDIA nenhum (Duna 2: áudio muxado, sem tag) -> title
//     vazio: o formatador (lib/streams.js) mostra só "🎞️ Filme", sem
//     rótulo de áudio, e o stream cai p/ o fim da ordenação. Não dá p/
//     saber se é dublado ou original sem ouvir — teste no celular.
//
// QUALIDADE: da RESOLUTION da variante do master, arredondada p/ o
// padrão mais próximo (720p/1080p/4K...): 1280x720 -> "720p"; 1920x800
// -> "720p" (altura 800, padrão mais próximo, conservador — nunca
// superestima). O master declara a resolução; não precisa de SPS.
//
// FRESCO POR REQUEST (fora do cache de 10 min): as URLs diretas trazem
// ?t=&s=&e=14400 (vida curta, ~4 h) e o token do embed muda a cada
// fetch — mesmo raciocínio do TopFlix/HypeFlixVIP.
//
// Sem credencial embutida, sem rota de probe, sem login, sem captcha.
// Os hosts diretos são efêmeros (strm<N>.uqload.vc,
// <sub>.marketforecasting.cfd) — o provider sempre lê o embed, nunca
// fixa o host; o gate fail-closed (isProxiableHlsUrl) devolve [] se o
// host sair da allowlist do proxy (só vale p/ o caminho via proxy).

const { proxyHlsMasterUrl, isProxiableHlsUrl } = require('../lib/proxy');

const BASE = 'https://mgeb.lat';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const FETCH_TIMEOUT_MS = 8000; // embed (15 KB) + master + variante cabem no teto de 12 s do job
const MAX_DIRECT_SOURCES = 3;

async function fetchTimeout(url, { headers = {}, method = 'GET' } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { headers, method, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchText(url, headers) {
  const res = await fetchTimeout(url, { headers: { 'User-Agent': UA, Accept: 'text/html,application/json,*/*', ...(headers || {}) } });
  if (!res.ok) return null;
  return await res.text();
}

// --- embed: var sources -----------------------------------------------------
// var sources = [{"file":"...","type":"hls","label":"Opção 1","direct":true,...}, ...];
// O JSON é um literal JS válido (sem `}` dentro de string que quebre o
// regex — as URLs não têm chaves); JSON.parse direto no grupo capturado.

function parseSources(html) {
  const m = String(html || '').match(/var sources\s*=\s*(\[[\s\S]*?\])\s*;/);
  if (!m) return [];
  try {
    const arr = JSON.parse(m[1]);
    return Array.isArray(arr) ? arr : [];
  } catch (_) {
    return [];
  }
}

// Só a fonte direta (`direct: true`, type hls, URL https). O proxy
// hls.php (sem `direct`) fica de fora — bloqueado do BeamUp (probe
// 2026-12-09: playlist 404). Sem `direct`, não é fonte direta.
function directSources(sources) {
  return sources.filter((s) => s && s.direct === true &&
    typeof s.file === 'string' && s.file.startsWith('https://') &&
    String(s.type || 'hls').toLowerCase() === 'hls');
}

// --- master HLS --------------------------------------------------------------

function parseAttrs(s) {
  const out = {};
  const re = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`,]+))/g;
  let m;
  while ((m = re.exec(String(s || '')))) {
    out[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
  }
  return out;
}

// Resolve a URL da variante contra o master, PRESERVANDO a query do
// master quando a variante é relativa e não traz query própria: o
// uqload autentica por ?t=&s=&e= e a variante relativa sem query dá 403
// (provado 2026-12-09: index.m3u8 sem query -> 403; com query -> 200).
// A resolução padrão (new URL) descarta a query da base.
function resolveVariantUrl(rel, master) {
  let abs;
  try { abs = new URL(rel, master); } catch (_) { return null; }
  if (!abs.search) {
    try { abs.search = new URL(master).search; } catch (_) { /* sem query no master */ }
  }
  return abs.toString();
}

// Lê o master: altura da melhor variante + idioma da faixa de áudio
// DEFAULT (ou da única faixa, se só houver uma). Sem faixa de áudio,
// defaultLang fica '' (áudio desconhecido — ver audioLabel).
function parseMaster(text, master) {
  let bestH = 0;
  let bestVariant = null;
  let defaultLang = '';
  let onlyLang = '';
  let audioCount = 0;
  const lines = String(text || '').split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.startsWith('#EXT-X-MEDIA:')) {
      const a = parseAttrs(line.slice(13));
      if (String(a.type || '').toUpperCase() !== 'AUDIO') continue;
      audioCount++;
      const lang = String(a.language || a.name || '').toLowerCase();
      if (String(a.default || '').toUpperCase() === 'YES') defaultLang = lang;
      onlyLang = lang;
    } else if (line.startsWith('#EXT-X-STREAM-INF:')) {
      const a = parseAttrs(line.slice(18));
      const hm = String(a.resolution || '').match(/^(\d+)x(\d+)$/);
      const h = hm ? Number(hm[2]) : 0;
      const next = (lines[i + 1] || '').trim();
      if (next && !next.startsWith('#') && h > bestH) {
        bestVariant = resolveVariantUrl(next, master);
        bestH = h;
      }
    }
  }
  if (!defaultLang && audioCount === 1) defaultLang = onlyLang;
  return { bestH, bestVariant, defaultLang };
}

// Áudio a partir da faixa DEFAULT do master: pt -> Dublado; outro idioma
// -> Original (é o áudio original — a fonte direta toca o default do
// site). Sem declaração -> '' (o formatador não inventa idioma).
function audioLabel(parsed) {
  const l = String(parsed.defaultLang || '').trim();
  if (!l) return '';
  if (/^(pt|por|pt-br)$/.test(l) || /portugu[eê]s/.test(l)) return 'Dublado';
  return 'Original';
}

// Qualidade: altura da variante arredondada p/ o padrão mais próximo
// (nunca superestima: 800 -> 720p). Sem altura -> '' (sem rótulo).
const LADDER = [2160, 1440, 1080, 720, 480, 360, 240];
function qualityLabel(height) {
  const h = Number(height) || 0;
  if (h <= 0) return '';
  let best = LADDER[0];
  for (const q of LADDER) {
    if (Math.abs(h - q) < Math.abs(h - best)) best = q;
  }
  return best + 'p';
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  try {
    // Filmes só: séries só têm o proxy hls.php (bloqueado do BeamUp).
    if (mediaType !== 'movie') return [];
    const id = Number(tmdbId);
    if (!id) return [];
    const t0 = Date.now();

    // 1) Embed -> var sources.
    const embedUrl = `${BASE}/embed/${id}`;
    const html = await fetchText(embedUrl);
    if (!html) return [];
    const sources = directSources(parseSources(html));
    if (!sources.length) return [];

    // 2) Uma stream por fonte direta que validar (na prática, 1).
    const out = [];
    for (const src of sources.slice(0, MAX_DIRECT_SOURCES)) {
      const master = src.file;
      const noReferrer = src.noReferrer === true;
      // O master é validado com o MESMO Referer que a entrega vai usar:
      // sem Referer p/ noReferrer (o master completo), com Referer do
      // embed p/ as demais (o master exige Referer).
      const masterHeaders = noReferrer ? {} : { Referer: embedUrl };
      const masterText = await fetchText(master, masterHeaders);
      if (!masterText || !masterText.startsWith('#EXTM3U')) continue;
      const parsed = parseMaster(masterText, master);
      if (!parsed.bestVariant) continue;
      const variantRes = await fetchTimeout(parsed.bestVariant, { headers: { 'User-Agent': UA, ...(noReferrer ? {} : { Referer: master }) } });
      if (variantRes.status !== 200) continue;
      const variantText = await variantRes.text();
      if (!variantText.startsWith('#EXTM3U')) continue;

      const audio = audioLabel(parsed);
      const quality = qualityLabel(parsed.bestH);
      // 3) Entrega por fonte (ver o cabeçalho do arquivo):
      //   - noReferrer + master .m3u8 -> URL DIRETA, sem Referer.
      //   - demais -> PROXY do addon (Referer do embed no servidor).
      //   - noReferrer sem .m3u8 -> sem caminho provado, descarta.
      let url;
      let headers;
      let via;
      if (noReferrer) {
        let isM3u8 = false;
        try { isM3u8 = new URL(master).pathname.toLowerCase().endsWith('.m3u8'); } catch (_) { isM3u8 = false; }
        if (!isM3u8) {
          console.warn('[MegaEmbed] fonte noReferrer sem .m3u8, sem caminho provado — descartada');
          continue;
        }
        url = master;
        headers = { 'User-Agent': UA };
        via = 'direta';
      } else {
        // Gate do proxy: sem a entrada `megaembed` no HLS_PROVIDERS, [].
        if (!isProxiableHlsUrl(master, 'megaembed')) {
          let host = '';
          try { host = new URL(master).hostname; } catch (_) { host = ''; }
          console.warn('[MegaEmbed] master fora da allowlist do proxy: ' + host);
          continue;
        }
        url = proxyHlsMasterUrl(master, embedUrl, 'megaembed', UA);
        headers = { 'User-Agent': UA, Referer: embedUrl };
        via = 'proxy';
      }
      console.log(`[MegaEmbed] filme tmdb=${id} ${quality || '?'} ${audio || 'sem-audio'} via ${via} em ${Date.now() - t0}ms`);
      out.push({
        name: 'MegaEmbed',
        title: audio,
        url,
        quality,
        headers,
      });
    }
    return out;
  } catch (err) {
    console.warn('[MegaEmbed] erro:', err && err.message ? err.message : err);
    return [];
  }
}

module.exports = { getStreams };
module.exports._test = { parseSources, directSources, parseMaster, audioLabel, qualityLabel, resolveVariantUrl };
