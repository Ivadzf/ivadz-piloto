// lib/config.js — configuracao do addon na URL (v0.9.104,
// ideia de membro do Discord, modelo FenixFlix): escolhas da
// pagina /configure viram um segmento na URL do manifest
// (/<config>/manifest.json). Sem conta, sem token, sem banco,
// sem dado pessoal: a config e so preferencias de exibicao
// (qualidade/idioma/fallback/catalogos TV) e o manifest
// configurado e o manifest normal — nao expoe fonte nem
// segredo. Parser estrito: allowlist de chaves/valores, teto
// de tamanho; qualquer desvio = config padrao (nunca erro).

const QUALITIES = ['4k', '1080p', '720p', '480p', 'sem'];
const AUDIOS = ['dublado', 'dual', 'legendado', 'original'];
const MAX_CONFIG_LEN = 512;

const DEFAULT_CONFIG = Object.freeze({
  qualities: null, // null = todas
  audios: null,
  fallback: true,
  tv: null, // null = todos os catalogos TV; [] = nenhum; [slug..]
  key: '',
});

function parseList(value, allow) {
  if (!value) return undefined;
  const parts = value.split(',').map((p) => p.trim().toLowerCase()).filter(Boolean);
  if (!parts.length || parts.length > allow.length) return undefined;
  if (parts.some((p) => !allow.includes(p))) return undefined;
  const uniq = [...new Set(parts)];
  return uniq.length === allow.length ? null : uniq;
}

// tvSlugs: slugs validos das categorias TV (sem prefixo).
function parseConfig(segment, tvSlugs) {
  const raw = String(segment || '');
  if (!raw || raw.length > MAX_CONFIG_LEN) return DEFAULT_CONFIG;
  let decoded;
  try { decoded = decodeURIComponent(raw); } catch { return DEFAULT_CONFIG; }
  if (decoded.length > MAX_CONFIG_LEN || /[\s<>"'\\]/.test(decoded)) {
    return DEFAULT_CONFIG;
  }
  const out = { qualities: null, audios: null, fallback: true, tv: null };
  const seen = new Set();
  for (const pair of decoded.split('|')) {
    const eq = pair.indexOf('=');
    if (eq <= 0) return DEFAULT_CONFIG;
    const k = pair.slice(0, eq).trim().toLowerCase();
    const v = pair.slice(eq + 1).trim();
    if (seen.has(k)) return DEFAULT_CONFIG;
    seen.add(k);
    if (k === 'qualities') {
      const q = parseList(v, QUALITIES);
      if (q === undefined) return DEFAULT_CONFIG;
      out.qualities = q;
    } else if (k === 'audio') {
      const a = parseList(v, AUDIOS);
      if (a === undefined) return DEFAULT_CONFIG;
      out.audios = a;
    } else if (k === 'fallback') {
      if (v !== '0' && v !== '1') return DEFAULT_CONFIG;
      out.fallback = v === '1';
    } else if (k === 'tv') {
      if (v === '0') out.tv = [];
      else if (v === '1') out.tv = null;
      else return DEFAULT_CONFIG;
    } else if (k === 'catalogs') {
      const slugs = Array.isArray(tvSlugs) ? tvSlugs : [];
      const c = parseList(v, slugs);
      if (c === undefined) return DEFAULT_CONFIG;
      out.tv = c; // null = todas
    } else {
      return DEFAULT_CONFIG;
    }
  }
  out.key = configKey(out);
  return out.key ? Object.freeze(out) : DEFAULT_CONFIG;
}

function configKey(cfg) {
  if (!cfg) return '';
  const parts = [];
  if (cfg.qualities) parts.push('q=' + cfg.qualities.slice().sort().join(','));
  if (cfg.audios) parts.push('a=' + cfg.audios.slice().sort().join(','));
  if (cfg.fallback === false) parts.push('fb=0');
  if (Array.isArray(cfg.tv)) {
    parts.push(cfg.tv.length ? 'tv=' + cfg.tv.slice().sort().join(',') : 'tv=0');
  }
  return parts.join('|');
}

// Bucket de qualidade pelo nome do cartao ("👑 King Cine 4K").
function qualityBucket(name) {
  const n = String(name || '');
  if (/4K\s*$/.test(n)) return '4k';
  const m = n.match(/(\d+)\s*p\s*$/);
  if (!m) return 'sem';
  const v = parseInt(m[1], 10);
  if (v >= 2160) return '4k';
  if (v >= 1080) return '1080p';
  if (v >= 720) return '720p';
  return '480p';
}

// Classe de audio pela linha do cartao. Dual (PT ou nao) e
// classe propria; outro idioma ("Hindi Dub") cai em original.
function audioClass(title) {
  const m = String(title || '').match(/🎞️[^\n]*·\s*([^\n]+)/);
  const audio = (m ? m[1] : '').toLowerCase();
  if (/dual/.test(audio)) return 'dual';
  if (/dublado|dubbed|portugu[eê]s/.test(audio)) return 'dublado';
  if (/legendado|subbed|legenda/.test(audio)) return 'legendado';
  return 'original';
}

// Filtro pos-ordenacao honesta. Fallback ligado: filtro que
// zera a lista devolve as alternativas (nunca deixa sem nada
// havendo stream). Sem config = lista intacta.
function filterStreamsByConfig(streams, cfg) {
  if (!cfg || !cfg.key || !Array.isArray(streams) || !streams.length) {
    return streams;
  }
  const filtered = streams.filter((s) => {
    if (cfg.qualities && !cfg.qualities.includes(qualityBucket(s.name))) {
      return false;
    }
    if (cfg.audios && !cfg.audios.includes(audioClass(s.title))) return false;
    return true;
  });
  if (!filtered.length && cfg.fallback) return streams;
  return filtered;
}

// Catalogos TV do manifest configurado: tv null = todos;
// [] = nenhum; [slug..] = geral + categorias escolhidas.
function filterCatalogs(catalogs, cfg) {
  if (!cfg || !Array.isArray(cfg.tv)) return catalogs;
  if (!cfg.tv.length) return catalogs.filter((c) => c.type !== 'tv');
  return catalogs.filter((c) => {
    if (c.type !== 'tv') return true;
    if (c.id === 'kingcine-tv') return true;
    const slug = String(c.id).replace(/^kingcine-tv-/, '');
    return cfg.tv.includes(slug);
  });
}

module.exports = {
  QUALITIES, AUDIOS, DEFAULT_CONFIG, parseConfig, configKey,
  qualityBucket, audioClass, filterStreamsByConfig, filterCatalogs,
};
