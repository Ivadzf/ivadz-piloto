// lib/abyss.js — decrypt do player Abyss (abyssplayer.com).
//
// Replicado do `AbyssResolver`/`AbyssProtocol` do GuiRepo (ver
// GUIREPO-PROVIDERS-ANALISE.md §8) e do probe temporário `/_probe-abyss`
// (commit 4ea8d23, removido em d5dabfd — provado no BeamUp em 2026-12-06:
// 3 de 3 casos com 206 e MP4 válido):
//
//   - Chave = MD5-hex de um seed (32 bytes ASCII), AES-256-CTR, IV =
//     primeiros 16 bytes da chave. DOIS seeds diferentes, não confundir:
//       a) o blob `datas.media`: seed = `{user_id}:{slug}:{md5_id}`
//          (resolveAbyssMedia) — decifra o JSON com as fontes;
//       b) o 1º bloco de 64 KB do MP4 direto: seed = NOME DO ARQUIVO
//          (último segmento do path da URL direta — o `seedName` de
//          buildAbyssMediaUrl e o 2º argumento de firstBlockIsMp4).
//          Provado com bytes em 2026-12-06: o seed (a) dá lixo no 1º
//          bloco, o seed (b) devolve `0000002066747970` (ftyp válido).
//   - Só o 1º bloco de 64 KB do MP4 é cifrado; o resto é MP4 puro —
//     o player baixa o resto direto.
//   - Rota nativa (legacy, PREFERIDA desde v0.5.2): `/mp4/<md5_id>/<res_id>/<size>?v=<slug>`
//     com token = legacyToken (MD5 dos dígitos do tamanho) — serve o MP4
//     puro, sem cifra no 1º bloco.
//   - Rota direta (fallback): o `media` traz `path` + `url` (host efêmero);
//     o 1º bloco vem cifrado, então o player não lê o container.
//
// Nada de credencial: a chave deriva de campos públicos da própria
// página do player (`datas`). Só `node:crypto`, sem dependência nova.

const crypto = require('node:crypto');

// Tamanho do 1º bloco cifrado do MP4 do Abyss (64 KB).
const ENCRYPTED_LEN = 65536;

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

// Decrypt de um trecho do 1º bloco cifrado, a partir de um offset absoluto
// (p/ streaming com Range no proxy, lib/proxy.js): contador CTR = IV +
// floor(offset/16) (IV como inteiro BE de 128 bits) e os primeiros
// (offset % 16) bytes do keystream são descartados — eles correspondem a
// posições anteriores ao offset. Com offset 0 é idêntico a abyssDecrypt.
function decryptRange(buf, seed, startOffset) {
  const keyHex = crypto.createHash('md5').update(seed, 'utf8').digest('hex');
  const key = Buffer.from(keyHex, 'ascii');
  const iv = Buffer.from(key.subarray(0, 16));
  const block = Math.floor(startOffset / 16);
  if (block > 0) {
    const ctr = BigInt('0x' + iv.toString('hex')) + BigInt(block);
    iv.set(Buffer.from(ctr.toString(16).padStart(32, '0'), 'hex'));
  }
  // Offset não-múltiplo de 16: o 1º byte do buffer usa o byte (offset%16)
  // do keystream do bloco — avançar o keystream com bytes zero antes e
  // descartar a saída correspondente (o keystream do CTR não depende do
  // ciphertext, então zeros servem).
  const skip = startOffset % 16;
  const d = crypto.createDecipheriv('aes-256-ctr', key, iv);
  const input = skip ? Buffer.concat([Buffer.alloc(skip), buf]) : buf;
  const out = Buffer.concat([d.update(input), d.final()]);
  return skip ? out.subarray(skip) : out;
}

// Escolhe a fonte 720p ativa (ou a maior disponível) e computa AS DUAS
// rotas da mídia (sem escolher): legacy (`/sora/<size>/<token>`, MP4 puro)
// e direta (`path` + `url`, 1º bloco cifrado). Devolve
// {label, legacy, direct, legacyToken, size, seed}. O `seed` é o NOME DO
// ARQUIVO da URL direta (último segmento do path) — é ele que decifra o
// 1º bloco do MP4 (ver comentário no topo do arquivo); sem rota direta,
// é null. Lança sem fonte ativa.
function pickAbyssSource(media, data) {
  const sources = (media.mp4 && Array.isArray(media.mp4.sources) ? media.mp4.sources : [])
    .filter((s) => s && s.status === true);
  if (!sources.length) throw new Error('nenhuma fonte ativa no media');
  const pick = sources.find((s) => /^720p?$/i.test(String(s.label || ''))) ||
    sources.slice().sort((a, b) => (Number(b.size) || 0) - (Number(a.size) || 0))[0];
  const label = String(pick.label || 'MP4');
  const size = Number(pick.size) || 0;
  // Legacy: precisa de domains + sub + res_id + size + md5_id + slug.
  const domains = Array.isArray(media.mp4.domains) ? media.mp4.domains : [];
  const legacyOk = domains.length > 0 && pick.sub && pick.res_id &&
    pick.size && data && data.md5_id && data.slug;
  let legacy = null;
  let legacyToken = null;
  if (legacyOk) {
    const domain = domains.find((d) => typeof d === 'string' && String(pick.sub || '') && d.includes(String(pick.sub))) || domains[0];
    const route = `/mp4/${data.md5_id}/${pick.res_id}/${pick.size}?v=${data.slug}`;
    legacyToken = abyssLegacyToken(route, Number(pick.size));
    legacy = `https://${domain}/sora/${pick.size}/${legacyToken}`;
  }
  // Direta: path + url (1º bloco cifrado — só via proxy com decrypt).
  let direct = null;
  let seed = null;
  if (pick.path && pick.url) {
    const base = String(pick.url).replace(/\/$/, '');
    const path = String(pick.path).replace(/^\//, '');
    direct = `${base}/${path}`;
    seed = path.split('/').pop();
  }
  // Atalho `fristDatas` (v0.7.0, FilmeFlix): alguns `media` não trazem
  // path/url nas sources — a URL direta vive em `media.mp4.fristDatas`
  // ([{res_id, size, url .fd, ...}]). O entry do res_id da fonte
  // escolhida (ou do mesmo size) é a direta; o seed do 1º bloco é o
  // nome do arquivo .fd. Provado com bytes no CdD 2026-12-06: Range
  // 0-99 na .fd 720p dá 206 e o decrypt com o nome do arquivo devolve
  // `ftyp` válido. Só entra quando não há path/url (não muda o FSHD).
  if (!direct && media.mp4 && Array.isArray(media.mp4.fristDatas)) {
    const fd = media.mp4.fristDatas.find((f) => f && Number(f.res_id) === Number(pick.res_id) && typeof f.url === 'string') ||
      media.mp4.fristDatas.find((f) => f && Number(f.size) === size && typeof f.url === 'string');
    if (fd) {
      direct = String(fd.url);
      seed = direct.split('/').pop() || null;
    }
  }
  return { label, legacy, direct, legacyToken, size, seed };
}

// As duas URLs da mídia (legacy + direta), p/ o proxy decidir em runtime
// qual serve (legacy primeiro, direta com decrypt como fallback).
// Devolve {legacy, direct, size, quality, seed}. O `seed` é o nome do
// arquivo da URL direta (decifra o 1º bloco); null sem rota direta.
// Lança sem rota computável.
function buildAbyssMediaUrls(media, data) {
  const { label, legacy, direct, size, seed } = pickAbyssSource(media, data);
  if (!legacy && !direct) throw new Error('nenhuma rota computável para a mídia (sem legacy nem path/url)');
  return { legacy, direct, size, quality: label, seed };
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
  const { label, legacy, direct, legacyToken, size } = pickAbyssSource(media, data);
  if (legacy) {
    return { kind: 'legacy-sora', quality: label, size, url: legacy, seedName: legacyToken };
  }
  if (direct) {
    return { kind: 'direct', quality: label, size, url: direct, seedName: direct.split('/').pop() };
  }
  throw new Error('nenhuma rota computável para a mídia (sem legacy nem path/url)');
}

// O 1º bloco do MP4 do Abyss vem cifrado com seed = nome do arquivo:
// decifra os primeiros 64 KB e diz se vira MP4 válido (`ftyp`).
function firstBlockIsMp4(buf, seedName) {
  if (!buf || buf.length < 8 || !seedName) return false;
  if (buf.toString('ascii', 4, 8) === 'ftyp') return true;
  try {
    const dec = abyssDecrypt(buf.subarray(0, Math.min(ENCRYPTED_LEN, buf.length)), seedName);
    return dec.toString('ascii', 4, 8) === 'ftyp';
  } catch (_) {
    return false;
  }
}

function isMp4Buffer(buf) {
  return !!buf && buf.length >= 8 && buf.toString('ascii', 4, 8) === 'ftyp';
}

module.exports = { ENCRYPTED_LEN, abyssDecrypt, decryptRange, abyssLegacyToken, resolveAbyssMedia, buildAbyssMediaUrl, buildAbyssMediaUrls, firstBlockIsMp4, isMp4Buffer };
