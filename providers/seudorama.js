// Seudorama (serv01.meusdoramas.club) — doramas/séries legendados,
// API JSON pública sem chave, vídeo via Blogger/Google Video (MP4
// progressivo direto, sem proxy do addon).
// Ver BRUNOSOARES-FORK-ANALISE.md §2 (prova ponta a ponta).
//
// Cadeia (provada ao vivo na VM, Pousando no Amor e Round 6 s1e1):
//   1. GET serv01.meusdoramas.club/posts/get-video.php
//      ?episode_number=<e>&season_number=<s>&tmdb=<id> (sem chave)
//      -> {"success":true,"videoUrl":"https://www.blogger.com/video.g?token=..."}
//   2. GET video.g -> a página publica `streamingData` com URLs
//      googlevideo.com/videoplayback por itag (18=360p, 22=720p,
//      37=1080p). O fluxo `sabr` fragmentado é descartado: só entram
//      os itags progressivos 18/22/37.
//   3. Desescape NA ORDEM CERTA (\uXXXX, \/, &quot;, &amp;) — sem ele
//      o `itag` não aparece (a primeira tentativa da análise falhou
//      por isso; confirmado na VM: /itag=18/ não casa no HTML bruto
//      e casa depois do desescape).
//   4. Cada itag é validado com HEAD + Range (bytes=0-65535): só entra
//      quem devolve 206 video/mp4.
//
// FRESCO por request (fora do cache de 10 min, como WatchPlay/FSHD/
// FilmeFlix/Pomfy/TopFlix): o token do Blogger e as URLs do Google
// Video são assinadas por request (o `expire=` visto na VM expira em
// horas) — uma URL guardada no cache pode expirar antes do uso.
// => ENTRAR NO freshJobs DO index.js (fiação de outro agente).
//
// Séries/doramas só (filmes ❌ na tabela da fork — a API é por
// episode/season). Áudio original (coreano) legendado — a página do
// Blogger não publica captionTracks, então não há legenda separada
// (.vtt/.srt) para devolver; o vídeo sai como "Legendado" e a legenda
// é a embutida no próprio arquivo (a confirmar no celular).

const API_BASE = 'https://serv01.meusdoramas.club/posts/get-video.php';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const FETCH_TIMEOUT_MS = 10000;

// Itags progressivos do Blogger/YouTube (o resto é adaptativo/sabr).
const ITAG_QUALITY = { 18: '360p', 22: '720p', 37: '1080p' };

async function fetchTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs || FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { signal: controller.signal, ...options });
  } finally {
    clearTimeout(timer);
  }
}

// Desescape do `streamingData` do Blogger — A ORDEM IMPORTA:
//   1. \uXXXX (ex.: \u003d -> =, \u0026 -> &) — o HTML traz as URLs
//      com = e & escapados assim, então sem este passo o `itag=18`
//      continua invisível;
//   2. \/ -> / (ex.: https:\/\/www.blogger.com);
//   3. &quot; -> " (a camada HTML escapa as aspas do JSON);
//   4. &amp; -> & (por último, senão um &amp;quot; viraria " cedo
//      demais e quebraria a camada seguinte).
// Testado com os dados reais: /itag=18/ NÃO casa antes, casa depois.
function unescapeBlogger(s) {
  return String(s || '')
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\\//g, '/')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&');
}

// Extrai as URLs videoplayback com itag progressivo (18/22/37),
// uma por itag (a primeira ocorrência de cada).
function extractItags(html) {
  const clean = unescapeBlogger(html);
  const urls = [...clean.matchAll(/https:\/\/[^\s"\\<>]*googlevideo\.com\/videoplayback\?[^\s"\\<>]*/g)]
    .map((m) => m[0]);
  const byItag = {};
  for (const url of urls) {
    const itag = Number((url.match(/[?&]itag=(\d+)/) || [])[1]);
    if (ITAG_QUALITY[itag] && !byItag[itag]) byItag[itag] = url;
  }
  return byItag;
}

// HEAD + Range: só entra o itag que devolve 206 video/mp4.
// Um retry: na investigação o itag 18 do Round 6 falhou 1x por erro
// transitório de fetch — erro transitório não pode matar o stream.
async function probeItag(url) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetchTimeout(url, {
        method: 'HEAD',
        headers: { 'User-Agent': UA, Range: 'bytes=0-65535' },
      }, FETCH_TIMEOUT_MS);
      if (res.status === 206 && String(res.headers.get('content-type') || '').startsWith('video/mp4')) {
        return { ok: true, totalBytes: res.headers.get('content-range') || null };
      }
      return { ok: false, status: res.status };
    } catch (err) {
      if (attempt === 1) return { ok: false, error: err && err.message ? err.message : String(err) };
    }
  }
  return { ok: false };
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  try {
    // Doramas/séries só: a API é por episode/season, filmes fora.
    if (mediaType !== 'tv') return [];
    if (!tmdbId) return [];
    const s = Number(season) || 1;
    const e = Number(episode) || 1;
    const t0 = Date.now();

    // 1. API pública -> videoUrl do Blogger.
    const apiUrl = API_BASE + '?' + new URLSearchParams({
      episode_number: String(e), season_number: String(s), tmdb: String(tmdbId),
    }).toString();
    const ares = await fetchTimeout(apiUrl, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
    const atext = await ares.text();
    if (!ares.ok) throw new Error(`API seudorama HTTP ${ares.status}`);
    let data = null;
    try { data = JSON.parse(atext); } catch (_) { /* não-JSON */ }
    if (!data || data.success !== true || typeof data.videoUrl !== 'string' || !data.videoUrl) return [];
    const videoUrl = data.videoUrl;

    // 2. Página video.g do Blogger -> streamingData.
    const bres = await fetchTimeout(videoUrl, { headers: { 'User-Agent': UA } });
    const bhtml = await bres.text();
    if (!bres.ok) throw new Error(`video.g HTTP ${bres.status}`);
    const byItag = extractItags(bhtml);
    const itags = Object.keys(byItag).map(Number).sort((a, b) => b - a);
    if (!itags.length) return [];

    // 3. Valida cada itag com HEAD + Range (em paralelo).
    const probed = await Promise.all(itags.map(async (itag) => {
      const probe = await probeItag(byItag[itag]);
      if (!probe.ok) {
        console.log(`[Seudorama] tmdb=${tmdbId} S${s}E${e} itag ${itag} descartado (${probe.status || probe.error || 'sem 206'})`);
        return null;
      }
      console.log(`[Seudorama] tmdb=${tmdbId} S${s}E${e} itag ${itag} ${ITAG_QUALITY[itag]} 206 video/mp4 (${probe.totalBytes || '?'}) em ${Date.now() - t0}ms`);
      return {
        name: 'Seudorama',
        title: 'Legendado',
        url: byItag[itag],
        quality: ITAG_QUALITY[itag],
        headers: { 'User-Agent': UA },
      };
    }));
    return probed.filter(Boolean);
  } catch (error) {
    console.error('[Seudorama] Erro:', error && error.message ? error.message : error);
    return [];
  }
}

module.exports = { getStreams };

// Exportado só para testes em Node (não usado pelo addon).
module.exports._test = { unescapeBlogger, extractItags, ITAG_QUALITY };
