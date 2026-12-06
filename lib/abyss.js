// lib/abyss.js — decrypt do player Abyss (abyssplayer.com).
//
// Replicado do `AbyssResolver`/`AbyssProtocol` do GuiRepo (ver
// GUIREPO-PROVIDERS-ANALISE.md §8) e do probe temporário `/_probe-abyss`
// (commit 4ea8d23, removido em d5dabfd — provado no BeamUp em 2026-12-06:
// 3 de 3 casos com 206 e MP4 válido):
//
//   - Chave = MD5-hex de `{user_id}:{slug}:{md5_id}` (32 bytes ASCII),
//     AES-256-CTR, IV = primeiros 16 bytes da chave.
//   - Só o 1º bloco de 64 KB do MP4 é cifrado (seed = nome do arquivo);
//     o resto é MP4 puro — o player baixa o resto direto.
//   - Rota nativa (legacy, PREFERIDA desde v0.5.2): `/mp4/<md5_id>/<res_id>/<size>?v=<slug>`
//     com token = legacyToken (MD5 dos dígitos do tamanho) — serve o MP4
//     puro, sem cifra no 1º bloco.
//   - Rota direta (fallback): o `media` traz `path` + `url` (host efêmero);
//     o 1º bloco vem cifrado, então o player não lê o container.
//
// Nada de credencial: a chave deriva de campos públicos da própria
// página do player (`datas`). Só `node:crypto`, sem dependência nova.

const crypto = require('node:crypto');

// Decrypt do AbyssProtocol.decrypt: chave = MD5(seed) em hex ASCII
// (32 bytes), AES-256-CTR, IV = primeiros 16 bytes da chave.
function abyssDecrypt(bytes, seed) {
  const keyHex = crypto.createHash('md5').update(seed, 'utf8').digest('hex');
  const key = Buffer.from(keyHex, 'ascii');
  const d = crypto.createDecipheriv('aes-256-ctr', key, key.subarray(0, 16));
  return Buffer.concat([d.update(bytes), d.final()]);
}

// LegacyToken do AbyssProtocol.legacyToken: chave = MD5 dos dígitos
// do tamanho (cada dígito como um byte com o valor do dígito).
function abyssLegacyToken(path, size) {
  const digits = Buffer.from(String(size).split('').map((c) => Number(c)));
  const keyHex = crypto.createHash('md5').update(digits).digest('hex');
  const key = Buffer.from(keyHex, 'ascii');
  const c = crypto.createCipheriv('aes-256-ctr', key, key.subarray(0, 16));
  const first = Buffer.concat([c.update(Buffer.from(path, 'utf8')), c.final()]).toString('base64').replace(/=+$/, '');
  return Buffer.from(first, 'ascii').toString('base64').replace(/=+$/, '');
}

// Extrai o blob `datas` da página do player Abyss e decifra o `media`.
// Devolve {data, media, seed}. Lança se o blob não existir ou não decifrar.
function resolveAbyssMedia(html) {
  const m = String(html || '').match(/(?:const|var|let)\s+datas\s*=\s*["']([^"']+)/);
  if (!m) throw new Error('datas não encontrado na página do player');
  const data = JSON.parse(Buffer.from(m[1], 'base64').toString('latin1'));
  const seed = `${data.user_id}:${data.slug}:${data.md5_id}`;
  let media = data.media;
  if (typeof media === 'string') {
    media = JSON.parse(abyssDecrypt(Buffer.from(media, 'latin1'), seed).toString('utf8'));
  }
  return { data, media, seed };
}

// Escolhe a fonte 720p ativa (ou a maior disponível) e monta a URL da
// mídia. Rota nativa (legacy) PRIMEIRO, sempre que computável — a URL
// direta (`path` + `url`) serve o MP4 com os primeiros 64 KB cifrados
// (AES-CTR) e nenhum player lê o container (ftyp cifrado; provado com
// bytes em 2026-12-06). A legacy (`/sora/<size>/<token>`) serve o MP4
// puro, sem cifra no 1º bloco (probe no BeamUp 2026-12-06: 206, ftyp
// cru). Sem legacy computável, cai para a direta. Devolve
// {kind, quality, size, url, seedName}.
function buildAbyssMediaUrl(media, data) {
  const sources = (media.mp4 && Array.isArray(media.mp4.sources) ? media.mp4.sources : [])
    .filter((s) => s && s.status === true);
  if (!sources.length) throw new Error('nenhuma fonte ativa no media');
  const pick = sources.find((s) => /^720p?$/i.test(String(s.label || ''))) ||
    sources.slice().sort((a, b) => (Number(b.size) || 0) - (Number(a.size) || 0))[0];
  const label = String(pick.label || 'MP4');
  // Legacy primeiro: precisa de domains + sub + res_id + size + md5_id + slug.
  const domains = Array.isArray(media.mp4.domains) ? media.mp4.domains : [];
  const legacyOk = domains.length > 0 && pick.sub && pick.res_id &&
    pick.size && data && data.md5_id && data.slug;
  if (legacyOk) {
    const domain = domains.find((d) => typeof d === 'string' && String(pick.sub || '') && d.includes(String(pick.sub))) || domains[0];
    const route = `/mp4/${data.md5_id}/${pick.res_id}/${pick.size}?v=${data.slug}`;
    const token = abyssLegacyToken(route, Number(pick.size));
    return { kind: 'legacy-sora', quality: label, size: Number(pick.size) || 0, url: `https://${domain}/sora/${pick.size}/${token}`, seedName: token };
  }
  // Sem legacy computável: rota direta (1º bloco cifrado — o player não
  // lê o container; só como último recurso).
  if (pick.path && pick.url) {
    const base = String(pick.url).replace(/\/$/, '');
    const path = String(pick.path).replace(/^\//, '');
    return { kind: 'direct', quality: label, size: Number(pick.size) || 0, url: `${base}/${path}`, seedName: path.split('/').pop() };
  }
  throw new Error('nenhuma rota computável para a mídia (sem legacy nem path/url)');
}

// O 1º bloco do MP4 do Abyss vem cifrado com seed = nome do arquivo:
// decifra os primeiros 64 KB e diz se vira MP4 válido (`ftyp`).
function firstBlockIsMp4(buf, seedName) {
  if (!buf || buf.length < 8 || !seedName) return false;
  if (buf.toString('ascii', 4, 8) === 'ftyp') return true;
  try {
    const dec = abyssDecrypt(buf.subarray(0, Math.min(65536, buf.length)), seedName);
    return dec.toString('ascii', 4, 8) === 'ftyp';
  } catch (_) {
    return false;
  }
}

function isMp4Buffer(buf) {
  return !!buf && buf.length >= 8 && buf.toString('ascii', 4, 8) === 'ftyp';
}

module.exports = { abyssDecrypt, abyssLegacyToken, resolveAbyssMedia, buildAbyssMediaUrl, firstBlockIsMp4, isMp4Buffer };
