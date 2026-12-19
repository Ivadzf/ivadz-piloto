// providers/lemovie.js — provider Lemovie (v0.9.76, go Davi 2026-12-19)
//
// Fonte EN com PT parcial (RETESTE-DATACENTER-IPBR-2026-12-19.md):
// sources 2+3 próprias, JSON por TMDB sem token/credencial:
//   GET segments{n}.lemovie.site/source{n}/movie/<tmdb>
//       ?title=&year=&format=png   (e /tv/<tmdb>/<s>/<e>)
//     -> {url:<master HLS>, captions:[{label,language,url:.vtt}]}
// Master/variante/segmento sem Referer, cross-IP provado.
// GATE PT (sem exceção EN nova; frameXTV segue a única): só serve
// quando o master prova áudio PT (LANGUAGE=pt) ou legenda PT
// (captions pt / faixa SUBTITLES pt) — lib/hlsmaster ptGateLabel.
// Duna 2/Ultimato/Interestelar só en = fora; Oppenheimer áudio pt +
// legenda pt, CdD áudio pt = dentro. Qualidade pela RESOLUTION da
// variante (360/720/1080; SPS 1920x1080 provado), nunca bitrate.
//
// Risco: título frio lento (até ~24 s) e 502 intermitente — s2/s3
// em paralelo com timeout próprio, uma cobre a outra; breaker
// por source (5 falhas seguidas = 5 min fora). Sources 1/4 fora
// (mortas/Referer — bikiniflix fechado).

const { parseMaster, ptGateLabel, isPtLang } = require('../lib/hlsmaster');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const RESOLVE_TIMEOUT_MS = 9000;
const MASTER_TIMEOUT_MS = 6000;
const BREAKER_MS = 5 * 60 * 1000;
// Breaker POR SOURCE (v0.9.77): título frio 502 nas duas é comum
// e não pode derrubar o provider inteiro p/ título quente —
// source que falha 5x seguidas descansa 5 min, a outra segue.
const sourceState = {
  2: { streak: 0, until: 0 },
  3: { streak: 0, until: 0 },
};

async function fetchTimeout(url, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      headers: { 'User-Agent': UA, Accept: 'application/json, text/plain, */*' },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function resolveSource(n, tmdbId, isTv, season, episode, info) {
  const title = String((info && (info.originalTitle || info.title)) || '');
  const year = info && info.year ? String(info.year) : '';
  const path = isTv
    ? '/source' + n + '/tv/' + tmdbId + '/' + season + '/' + episode
    : '/source' + n + '/movie/' + tmdbId;
  const url = 'https://segments' + n + '.lemovie.site' + path +
    '?title=' + encodeURIComponent(title) +
    '&year=' + encodeURIComponent(year) + '&format=png';
  const res = await fetchTimeout(url, RESOLVE_TIMEOUT_MS);
  if (!res.ok) throw new Error('Lemovie s' + n + ' HTTP ' + res.status);
  const data = await res.json();
  if (!data || typeof data.url !== 'string' || !data.url.startsWith('https://')) return null;
  const captions = Array.isArray(data.captions) ? data.captions : [];
  const ptCaptions = captions.filter((c) => c && typeof c.url === 'string' &&
    (isPtLang(c.language) || isPtLang(c.label)));
  const masterRes = await fetchTimeout(data.url, MASTER_TIMEOUT_MS);
  if (masterRes.status !== 200) return null;
  const masterText = await masterRes.text();
  if (!masterText.startsWith('#EXTM3U')) return null;
  const parsed = parseMaster(masterText);
  const label = ptGateLabel(parsed, ptCaptions.length > 0, info && info.originalLanguage);
  if (!label) return null; // sem PT provado: fora (PT-only)
  return {
    name: 'Lemovie',
    title: label,
    url: data.url,
    quality: parsed.quality || '',
    headers: {},
    ...(ptCaptions.length
      ? { subtitles: ptCaptions.slice(0, 2).map((c) => ({ url: c.url, lang: 'pt' })) }
      : {}),
  };
}

async function getStreams(tmdbId, mediaType, season, episode, info) {
  if (!/^\d+$/.test(String(tmdbId || ''))) return [];
  const isTv = mediaType === 'tv';
  const s = Number(season) || 1;
  const e = Number(episode) || 1;
  // s2/s3 em paralelo; se uma já entregou stream, a outra tem
  // 2,5 s de graça — título frio de um lado (até ~24 s/502) não
  // segura a lista quando o outro já resolveu.
  const settled = await new Promise((resolve) => {
    const results = [null, null];
    let done = 0;
    let graceTimer = null;
    const finish = () => { clearTimeout(graceTimer); resolve(results); };
    [2, 3].forEach((n, i) => {
      const st = sourceState[n];
      const job = Date.now() < st.until
        ? Promise.resolve(null)
        : resolveSource(n, tmdbId, isTv, s, e, info);
      job.then(
        (value) => {
          st.streak = 0;
          results[i] = { status: 'fulfilled', value };
        },
        (reason) => {
          st.streak++;
          if (st.streak >= 5) {
            st.until = Date.now() + BREAKER_MS;
            st.streak = 0;
            console.error('[Lemovie] source' + n + ' falhando: breaker 5 min');
          }
          results[i] = { status: 'rejected', reason };
        },
      ).then(() => {
        done++;
        if (done === 2) finish();
        else if (results[i].status === 'fulfilled' && results[i].value) {
          graceTimer = setTimeout(finish, 2500);
        }
      });
    });
  });
  const out = [];
  let errors = 0;
  let firstError = null;
  for (const r of settled) {
    if (!r) continue; // ainda pendente após a graça
    if (r.status === 'fulfilled' && r.value) out.push(r.value);
    else if (r.status === 'rejected') { errors++; if (!firstError) firstError = r.reason; }
  }
  if (errors === 2) throw firstError;
  if (out.length) {
    console.log('[Lemovie] tmdb=' + tmdbId + ' ' +
      out.map((x) => x.title + ' ' + (x.quality || '?')).join(', '));
  }
  return out;
}

module.exports = { getStreams };
