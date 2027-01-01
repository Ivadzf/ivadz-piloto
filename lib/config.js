// lib/config.js — configuracao do addon na URL (v0.9.104,
// ideia de membro do Discord, modelo FenixFlix): escolhas da
// pagina /configure viram um segmento na URL do manifest
// (/<config>/manifest.json). Sem conta, sem token, sem banco,
// sem dado pessoal: a config e so preferencias de exibicao
// (qualidade/idioma/fallback/catalogos TV) e o manifest
// configurado e o manifest normal — nao expoe fonte nem
// segredo. Parser estrito: allowlist de chaves/valores, teto
// de tamanho; qualquer desvio = config padrao (nunca erro).
//
// v0.9.137 (go Davi 2027-01-01, pedido de usuario relayado:
// desativar catalogos): chave nova rows=<slug,...> = conjunto
// EXATO de fileiras ligadas, incluindo 'geral' (catalogo
// "King Cine TV", que antes entrava sempre que havia subset);
// rows=0 = nenhum catalogo (addon so como fonte de streams).
// As chaves antigas tv=/catalogs= seguem com a semantica de
// sempre (catalogs=esportes = geral + esportes) p/ link ja
// instalado nao mudar; rows junto de tv/catalogs e conflito
// = config padrao. Todos os catalogos do addon sao fileiras
// de TV ao vivo (filme/serie nao tem catalogo, vem de stream),
// entao nao ha controle VOD x TV separado: a secao Catalogos
// do /configure e a secao de TV, sem duplicar.

const QUALITIES = ['4k', '1080p', '720p', '480p', 'sem'];
const AUDIOS = ['dublado', 'dual', 'legendado', 'original'];
const LIMITS = [3, 6, 12, 20];
const PRIORITIES = ['dublado', 'legendado'];
const CARDS = ['compacto', 'padrao', 'detalhado'];
// UF -> nome p/ catalogo "canais do meu estado" (busca no nome
// do canal, ex.: "Globo SP", "TV Bahia"). Sem dado pessoal: a UF
// escolhida vai so na URL, como o resto da config.
const ESTADOS = {
  ac: 'Acre', al: 'Alagoas', ap: 'Amapá', am: 'Amazonas', ba: 'Bahia',
  ce: 'Ceará', df: 'Distrito Federal', es: 'Espírito Santo', go: 'Goiás',
  ma: 'Maranhão', mt: 'Mato Grosso', ms: 'Mato Grosso do Sul',
  mg: 'Minas Gerais', pa: 'Pará', pb: 'Paraíba', pr: 'Paraná',
  pe: 'Pernambuco', pi: 'Piauí', rj: 'Rio de Janeiro',
  rn: 'Rio Grande do Norte', rs: 'Rio Grande do Sul', ro: 'Rondônia',
  rr: 'Roraima', sc: 'Santa Catarina', sp: 'São Paulo', se: 'Sergipe',
  to: 'Tocantins',
};
const MAX_CONFIG_LEN = 512;
// Slug do catalogo geral ("King Cine TV", id kingcine-tv) na
// chave rows=; as categorias usam o slug sem prefixo.
const CATALOG_GERAL = 'geral';

const DEFAULT_CONFIG = Object.freeze({
  qualities: null, // null = todas
  audios: null,
  fallback: true,
  tv: null, // legado: null = todos; [] = nenhum; [categoria..] (+geral)
  rows: null, // v0.9.137: null = todas; [] = nenhuma; [geral|categoria..] exato
  limit: 0, // 0 = sem limite de fontes por titulo
  priority: 'dublado',
  card: 'padrao',
  uf: null,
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
  const out = { qualities: null, audios: null, fallback: true, tv: null,
    rows: null, limit: 0, priority: 'dublado', card: 'padrao', uf: null };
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
      if (seen.has('rows')) return DEFAULT_CONFIG;
      if (v === '0') out.tv = [];
      else if (v === '1') out.tv = null;
      else return DEFAULT_CONFIG;
    } else if (k === 'catalogs') {
      if (seen.has('rows')) return DEFAULT_CONFIG;
      const slugs = Array.isArray(tvSlugs) ? tvSlugs : [];
      const c = parseList(v, slugs);
      if (c === undefined) return DEFAULT_CONFIG;
      out.tv = c; // null = todas
    } else if (k === 'rows') {
      // Conjunto exato de fileiras (v0.9.137): rows=0 nenhuma;
      // rows=geral,esportes so essas; todas = padrao (null).
      if (seen.has('tv') || seen.has('catalogs')) return DEFAULT_CONFIG;
      if (v === '0') out.rows = [];
      else {
        const slugs = Array.isArray(tvSlugs) ? tvSlugs : [];
        const r = parseList(v, [CATALOG_GERAL, ...slugs]);
        if (r === undefined) return DEFAULT_CONFIG;
        out.rows = r; // null = todas
      }
    } else if (k === 'limit') {
      const n = parseInt(v, 10);
      if (!LIMITS.includes(n) || String(n) !== v) return DEFAULT_CONFIG;
      out.limit = n;
    } else if (k === 'priority') {
      if (!PRIORITIES.includes(v)) return DEFAULT_CONFIG;
      out.priority = v;
    } else if (k === 'card') {
      if (!CARDS.includes(v)) return DEFAULT_CONFIG;
      out.card = v;
    } else if (k === 'uf') {
      if (!ESTADOS[v]) return DEFAULT_CONFIG;
      out.uf = v;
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
  if (Array.isArray(cfg.rows)) {
    parts.push(cfg.rows.length
      ? 'rows=' + cfg.rows.slice().sort().join(',') : 'rows=0');
  }
  if (cfg.limit) parts.push('lim=' + cfg.limit);
  if (cfg.priority === 'legendado') parts.push('pri=legendado');
  if (cfg.card && cfg.card !== 'padrao') parts.push('card=' + cfg.card);
  if (cfg.uf) parts.push('uf=' + cfg.uf);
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
  let out = (!filtered.length && cfg.fallback) ? streams.slice() : filtered;
  // Prioridade legendado: reordena estavel (qualidade dentro do
  // grupo preservada da ordenacao honesta) p/ legendado/original
  // antes de dublado/dual. Dublado e o padrao historico.
  if (cfg.priority === 'legendado') {
    const rank = (s) => {
      const a = audioClass(s.title);
      return (a === 'legendado' || a === 'original') ? 0 : 1;
    };
    out = out.map((s, i) => [rank(s), i, s])
      .sort((x, y) => x[0] - y[0] || x[1] - y[1]).map((x) => x[2]);
  }
  if (cfg.card === 'compacto' || cfg.card === 'detalhado') {
    out = out.map((s) => {
      const lines = String(s.title || '').split('\n');
      if (cfg.card === 'compacto') {
        // So audio + servidor; nome ja traz qualidade.
        return { ...s, title: lines.filter((l) =>
          l.startsWith('🎞️') || l.startsWith('⚡')).join('\n') || s.title };
      }
      const q = qualityBucket(s.name);
      const label = q === 'sem' ? 'sem qualidade declarada' : q.toUpperCase();
      return { ...s, title: s.title + '\n📺 Qualidade: ' + label };
    });
  }
  if (cfg.limit) out = out.slice(0, cfg.limit);
  return out;
}

// Um catalogo esta ligado nesta config? Fonte unica p/
// manifest e rota de catalogo (desligado = fora do manifest
// e rota responde vazio). rows (v0.9.137) = conjunto exato;
// tv legado = geral + categorias; estado (uf) e fileira extra
// opt-in: entra com qualquer subset, mas "nenhum catalogo"
// (rows=0/tv=0) desliga ela tambem — so streams e so streams.
function catalogEnabled(cfg, id) {
  if (!cfg) return true;
  const none = (Array.isArray(cfg.rows) && !cfg.rows.length) ||
    (Array.isArray(cfg.tv) && !cfg.tv.length);
  if (id === 'kingcine-tv-estado') {
    return !none && !!(cfg.uf && ESTADOS[cfg.uf]);
  }
  if (none) return false;
  const slug = id === 'kingcine-tv' ? CATALOG_GERAL
    : String(id || '').replace(/^kingcine-tv-/, '');
  if (Array.isArray(cfg.rows)) return cfg.rows.includes(slug);
  if (Array.isArray(cfg.tv)) {
    return slug === CATALOG_GERAL || cfg.tv.includes(slug);
  }
  return true;
}

// Catalogos do manifest configurado (ordem original; estado
// no fim quando escolhido e ha catalogo ligado).
function filterCatalogs(catalogs, cfg) {
  if (!cfg) return catalogs;
  let out = catalogs;
  if (cfg.uf && ESTADOS[cfg.uf]) {
    out = [...catalogs, {
      type: 'tv', id: 'kingcine-tv-estado',
      name: 'King Cine TV — ' + ESTADOS[cfg.uf],
      extra: [{ name: 'search', isRequired: false },
        { name: 'skip', isRequired: false }],
    }];
  }
  return out.filter((c) => c.type !== 'tv' || catalogEnabled(cfg, c.id));
}

// Sem nenhum catalogo, o resource catalog sai do manifest
// configurado (cliente nao pede fileira que nao existe).
// meta/stream/subtitles ficam: stream de filme/serie intacto
// e canal ja conhecido segue abrindo por meta/stream tv.
function filterResources(resources, catalogs) {
  if (!Array.isArray(resources) || (catalogs && catalogs.length)) {
    return resources;
  }
  return resources.filter((r) => r.name !== 'catalog');
}

module.exports = {
  QUALITIES, AUDIOS, LIMITS, PRIORITIES, CARDS, ESTADOS, CATALOG_GERAL,
  DEFAULT_CONFIG, parseConfig, configKey,
  qualityBucket, audioClass, filterStreamsByConfig,
  catalogEnabled, filterCatalogs, filterResources,
};
