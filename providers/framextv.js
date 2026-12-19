// providers/framextv.js — provider frameXTV (v0.9.26, 2026-12-12)
//
// Fonte: API do framextv.cc, resolve direto pelo TMDB id (filmes e
// séries), sem busca e sem chave:
//   GET https://api.framextv.tech/api/stream?type=movie|tv&id=<tmdb>
//       [&season=<s>&episode=<e>]
//   -> { success, sources: [{url, quality, server}], subtitles:
//      [{url, lang, label}], alternates: [...] }
// HLS direto até 1080p. Áudio ORIGINAL em inglês — exceção histórica
// do Davi (única fonte EN do repo de plugins; go p/ o addon em
// 2026-12-12 sabendo que nem todo título traz legenda PT: no probe
// na Render, Cidade de Deus veio 1080p sem legenda PT). Quando a
// API traz legenda pt/por/pt-br, ela vai anexada em subtitles;
// sem ela, a stream emite como Original mesmo assim.
//
// Cobertura no teste PLUGINS-COBERTURA.md: 20/20, 1080p na maioria.
// Probe na Render aprovado em 2026-12-12 (API 200, mídia 206).
//
// A resposta repete a mesma fonte em várias rotas (proxy da API,
// Relay/Worker, Direct assinado) e traz servidores de outro idioma
// (ex.: "(Hindi)"). Aqui: fora servidor rotulado de outro idioma;
// por grupo de servidor, fica a 1ª rota + a Direct (se houver);
// dedupe final por URL. Sem fontes no backend padrão, tenta os
// `alternates` (outros backends) via &provider=<nome>, e o espelho
// api.framextv.cc se o .tech falhar.
//
// Qualidade lida da playlist (RESOLUTION); sem leitura, a declarada
// ("Auto" não vira qualidade inventada — cartão sem qualidade).
// URL Direct assinada expira em ~3 h (Expires observado) e a rota
// da API embute a mesma assinatura — TTL curto no cache por
// provider (ver index.js).
//
// Falha transitória (rede/429/5xx nos dois espelhos) LANÇA p/ não
// cachear como vazio (lição FSHD v0.9.25); API respondendo sem
// fontes (mesmo após alternates) é vazio legítimo -> [].
// Sem login, sem captcha, sem credencial.

// 2026-12-19: domínios velhos (.tech/.cc/.xyz) só devolvem o vídeo
// "Unavailable here, watch on framextv.fun" (bumper.m3u8); os vivos
// são .fun/.app/.pro E exigem headers Sec-Fetch-* de navegador —
// sem eles, até o .fun devolve o bumper (provado na VPS).
const API_BASES = ['https://api.framextv.fun', 'https://api.framextv.app', 'https://api.framextv.pro'];
const REFERER = 'https://framextv.fun/';
const TIMEOUT_MS = 8000;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
// Servidor rotulado de outro idioma (áudio dublado que não é o
// original EN da exceção) fica fora.
const OTHER_LANG_RE = /\((hindi|tamil|telugu|malayalam|kannada|bengali|marathi|punjabi|urdu|arabic|spanish|latino)\)/i;

async function fetchTimeout(url, extraHeaders) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, {
      headers: {
        'User-Agent': UA, Referer: REFERER,
        'Sec-Fetch-Site': 'same-site', 'Sec-Fetch-Mode': 'cors', 'Sec-Fetch-Dest': 'empty',
        ...(extraHeaders || {}),
      },
      signal: controller.signal, redirect: 'follow',
    });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJson(url) {
  const res = await fetchTimeout(url);
  if (!res.ok) throw new Error('frameXTV API HTTP ' + res.status);
  return res.json();
}

function normalizeQuality(q) {
  const s = String(q || '').trim();
  const m = /(\d{3,4})p/i.exec(s);
  if (m) return m[1] + 'p';
  if (/4k/i.test(s)) return '2160p';
  return ''; // "Auto" e afins: sem qualidade declarada utilizável
}

// Legendas PT da resposta (pt/por/pt-br), no formato do addon.
function ptSubtitles(data) {
  const subs = Array.isArray(data && data.subtitles) ? data.subtitles : [];
  const seen = new Set();
  const out = [];
  for (const s of subs) {
    const lang = String((s && (s.lang || s.language)) || '').toLowerCase();
    if (!/^(pt|por|pt-br|pt_br)$/.test(lang)) continue;
    if (!s.url || seen.has(s.url)) continue;
    seen.add(s.url);
    out.push({ url: s.url, lang: 'pt' });
  }
  return out;
}

// Fontes úteis da resposta: sem outro idioma, sem repetir a mesma
// fonte em toda rota (1ª rota do grupo + Direct), dedupe por URL.
// Desembrulha rota de proxy deles (api/proxy, workers.dev) p/ a URL
// direta do parâmetro url=; bumper/banner é o aviso, nunca stream.
function unwrap(s) {
  let url = s.url;
  let referer = REFERER;
  try {
    const u = new URL(url);
    const inner = u.searchParams.get('url');
    if (inner && /^https?:\/\//.test(inner) &&
        (/\/api\/proxy$/.test(u.pathname) || u.hostname.endsWith('workers.dev'))) {
      url = inner;
      const ref = u.searchParams.get('referer') || u.searchParams.get('ref') || u.searchParams.get('origin');
      if (ref) referer = ref.endsWith('/') ? ref : ref + '/';
    }
  } catch (_) { /* url crua */ }
  if (/bumper|banner/i.test(url)) return null;
  return { ...s, url, referer };
}

function pickSources(data) {
  const sources = (data && Array.isArray(data.sources)) ? data.sources : [];
  const groups = new Map();
  for (const raw of sources) {
    if (!raw || typeof raw.url !== 'string' || !raw.url) continue;
    const s = unwrap(raw);
    if (!s) continue;
    const server = String(s.server || '');
    if (OTHER_LANG_RE.test(server)) continue;
    const group = server.replace(/\s*·\s*(Direct|Relay|Worker|VPS)\s*$/i, '').trim() || 'padrao';
    const isDirect = /·\s*Direct\s*$/i.test(server);
    if (!groups.has(group)) groups.set(group, []);
    const list = groups.get(group);
    if (list.length === 0 || (isDirect && list.length === 1)) list.push(s);
  }
  const seen = new Set();
  const out = [];
  for (const list of groups.values()) {
    for (const s of list) {
      if (seen.has(s.url)) continue;
      seen.add(s.url);
      out.push(s);
    }
  }
  return out;
}

// Qualidade pela maior RESOLUTION da playlist; falha de leitura
// não derruba a stream (volta null e vale a declarada).
async function probeQuality(url) {
  try {
    // Range: RESOLUTION mora no cabecalho do master; ler a
    // playlist de segmentos inteira custava ~130 KB/fonte
    // (v0.9.57 banda). fetchguard corta no fim do Range.
    const res = await fetchTimeout(url, { Range: 'bytes=0-8191' });
    if (!res.ok && res.status !== 206) return null;
    const text = await res.text();
    let best = 0;
    const re = /RESOLUTION=\d+x(\d+)/g;
    let m;
    while ((m = re.exec(text)) !== null) best = Math.max(best, parseInt(m[1], 10) || 0);
    if (best >= 2160) return '2160p';
    if (best >= 1440) return '1440p';
    if (best >= 1080) return '1080p';
    if (best >= 720) return '720p';
    if (best >= 480) return '480p';
    if (best > 0) return '360p';
  } catch (_) { /* qualidade declarada cobre */ }
  return null;
}

async function getStreams(tmdbId, mediaType, season, episode) {
  const id = String(tmdbId || '').trim();
  if (!/^\d+$/.test(id)) return [];
  const isTv = mediaType === 'tv';
  const params = 'type=' + (isTv ? 'tv' : 'movie') + '&id=' + encodeURIComponent(id) +
    (isTv ? '&season=' + (Number(season) || 1) + '&episode=' + (Number(episode) || 1) : '');

  // Espelhos em cascata: só lança se os dois falharem (transitório).
  let data = null;
  let base = API_BASES[0];
  let lastError = null;
  for (const b of API_BASES) {
    try {
      data = await fetchJson(b + '/api/stream?' + params);
      base = b;
      // Sucesso só com bumper = espelho morto; tenta o próximo.
      if (data && data.success && pickSources(data).length) break;
    } catch (err) {
      lastError = err;
      data = null;
    }
  }
  if (!data) throw lastError || new Error('frameXTV sem resposta');

  let picked = pickSources(data);
  let subtitles = ptSubtitles(data);

  // Sem fontes no backend padrão: tenta os alternates da resposta.
  if (!picked.length && Array.isArray(data.alternates)) {
    for (const alt of data.alternates.slice(0, 4)) {
      if (typeof alt !== 'string' || !alt) continue;
      try {
        const altData = await fetchJson(
          base + '/api/stream?' + params + '&provider=' + encodeURIComponent(alt));
        picked = pickSources(altData);
        if (picked.length) {
          if (!subtitles.length) subtitles = ptSubtitles(altData);
          break;
        }
      } catch (_) { /* tenta o próximo alternate */ }
    }
  }
  if (!picked.length) return [];

  const streams = await Promise.all(picked.map(async (s) => ({
    name: 'frameXTV',
    title: 'Original',
    url: s.url,
    quality: (await probeQuality(s.url)) || normalizeQuality(s.quality),
    headers: { Referer: s.referer || REFERER },
    subtitles,
  })));
  return streams;
}

module.exports = { getStreams };
