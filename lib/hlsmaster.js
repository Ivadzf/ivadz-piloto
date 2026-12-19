// lib/hlsmaster.js — leitura de master HLS + rótulo de áudio (v0.9.76).
//
// Usado pelos providers EN com PT parcial (Lemovie, VidRift).
// v0.9.79 (decisão Davi): Lemovie e VidRift viram exceção de idioma
// tipo frameXTV — servem também sem PT. O cartão continua honesto:
// Dublado/Dual só com áudio PT provado (faixa LANGUAGE=pt/por/pt-br
// ou NAME Portuguese/Português), Legendado só com legenda PT provada
// (faixa SUBTITLES pt ou legenda externa PT validada por quem chama),
// sem prova de PT = Original. Qualidade pela RESOLUTION da maior
// variante (lib/mp4probe qualityFromMaster), nunca por nome/bitrate.

const { qualityFromMaster } = require('./mp4probe');

function parseAttrs(s) {
  const out = {};
  const re = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`,]+))/g;
  let m;
  while ((m = re.exec(String(s || '')))) {
    out[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
  }
  return out;
}

function parseMaster(text) {
  const audio = [];
  const subtitles = [];
  const variants = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith('#EXT-X-STREAM-INF:')) {
      const a = parseAttrs(line.slice('#EXT-X-STREAM-INF:'.length));
      const r = String(a.resolution || '').match(/^(\d+)x(\d+)$/);
      variants.push({
        width: r ? Number(r[1]) : 0,
        height: r ? Number(r[2]) : 0,
        bandwidth: Number(a.bandwidth) || 0,
      });
    } else if (line.startsWith('#EXT-X-MEDIA:')) {
      const a = parseAttrs(line.slice('#EXT-X-MEDIA:'.length));
      const entry = {
        type: String(a.type || '').toUpperCase(),
        language: String(a.language || '').toLowerCase(),
        name: a.name || '',
        isDefault: String(a.default || '').toUpperCase() === 'YES',
        uri: a.uri || '',
      };
      if (entry.type === 'AUDIO') audio.push(entry);
      else if (entry.type === 'SUBTITLES') subtitles.push(entry);
    }
  }
  return { audio, subtitles, variants, quality: qualityFromMaster(text) };
}

function isPtLang(lang) {
  return /^(pt|por)([-_].*)?$/.test(String(lang || '').toLowerCase());
}
function isPtName(name) {
  return /portuguese|portugu[eê]s/i.test(String(name || ''));
}
function isPtTrack(t) {
  return !!t && (isPtLang(t.language) || isPtName(t.name));
}

// Rótulo do cartão pela prova no master (nunca descarta: exceção
// de idioma Lemovie/VidRift v0.9.79). externalPtSub: legenda PT
// externa já provada por quem chama (listada como pt e validada).
// Áudio PT + outra faixa = dual (ordena junto dos dublados); só PT
// em conteúdo já PT = Original; só legenda PT = Legendado; sem PT
// provado = Original. Nome estranho único sem PT não vira Dublado
// (VidRift filme: Chinese/Ukrainian/English [CC] = Original).
function audioLabel(parsed, externalPtSub, originalLanguage) {
  const audio = (parsed && parsed.audio) || [];
  const ptAudio = audio.some(isPtTrack);
  const otherAudio = audio.some((t) => !isPtTrack(t));
  if (ptAudio && otherAudio) return 'dual';
  if (ptAudio) return originalLanguage === 'pt' ? 'Original' : 'Dublado';
  const ptSub = ((parsed && parsed.subtitles) || []).some(isPtTrack);
  if (ptSub || externalPtSub) return 'Legendado';
  return 'Original';
}

module.exports = { parseMaster, parseAttrs, isPtLang, isPtName, isPtTrack, audioLabel };
