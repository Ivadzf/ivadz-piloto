// lib/h264.js — extrai a resolução (width/height) do SPS H.264 dentro de
// um segmento .ts, sem ffprobe (não existe no BeamUp).
//
// Uso: baixa os primeiros 64 KB do segmento com Range e chama
// resolutionFromTs(buf) — o SPS vem no primeiro keyframe, então 64 KB
// bastam (provado: CdD 1324×720, BB dub 640×360, BB leg 1280×720, todos
// batendo com o ffprobe). Devolve {width, height} ou null se não achar
// (o chamador cai para 'Auto' — nunca quebra o provider).
//
// Passos: PAT (PID 0) -> PMT -> PID do vídeo (stream_type 0x1B) ->
// concatena os payloads do PID -> procura o NAL SPS (tipo 7) -> parse
// Exp-Golomb do SPS (largura/altura em macroblocos, menos o crop).

function findVideoPid(buf) {
  let pmtPid = null;
  let videoPid = null;
  for (let off = 0; off + 188 <= buf.length; off += 188) {
    if (buf[off] !== 0x47) continue;
    const pid = ((buf[off + 1] & 0x1f) << 8) | buf[off + 2];
    const pusi = (buf[off + 1] & 0x40) !== 0;
    const afc = (buf[off + 3] >> 4) & 3;
    let p = off + 4;
    if (afc === 2 || afc === 3) p += 1 + buf[p]; // adaptation_field_length
    if (afc !== 1 && afc !== 3) continue;
    if (!pusi) continue;
    p += 1 + buf[p]; // pointer_field
    if (pid === 0 && pmtPid === null) {
      const sectionLength = ((buf[p + 1] & 0x0f) << 8) | buf[p + 2];
      const n = Math.floor((sectionLength - 9) / 4);
      for (let i = 0; i < n; i++) {
        const program = (buf[p + 8 + i * 4] << 8) | buf[p + 9 + i * 4];
        if (program !== 0) {
          pmtPid = ((buf[p + 10 + i * 4] & 0x1f) << 8) | buf[p + 11 + i * 4];
          break;
        }
      }
    } else if (pmtPid !== null && pid === pmtPid && videoPid === null) {
      const sectionLength = ((buf[p + 1] & 0x0f) << 8) | buf[p + 2];
      const programInfoLength = ((buf[p + 10] & 0x0f) << 8) | buf[p + 11];
      let q = p + 12 + programInfoLength;
      const end = p + 3 + sectionLength - 4; // -4 CRC
      while (q + 5 <= end) {
        const stype = buf[q];
        const epid = ((buf[q + 1] & 0x1f) << 8) | buf[q + 2];
        const esInfoLen = ((buf[q + 3] & 0x0f) << 8) | buf[q + 4];
        if (stype === 0x1b) { videoPid = epid; break; }
        q += 5 + esInfoLen;
      }
    }
    if (videoPid !== null) break;
  }
  return videoPid; // null -> fallback 0x100 no chamador
}

function extractVideoPayload(buf, videoPid) {
  const chunks = [];
  for (let off = 0; off + 188 <= buf.length; off += 188) {
    if (buf[off] !== 0x47) continue;
    const pid = ((buf[off + 1] & 0x1f) << 8) | buf[off + 2];
    if (pid !== videoPid) continue;
    const afc = (buf[off + 3] >> 4) & 3;
    let p = off + 4;
    if (afc === 2 || afc === 3) p += 1 + buf[p];
    if (afc === 1 || afc === 3) chunks.push(buf.subarray(p, off + 188));
  }
  return Buffer.concat(chunks);
}

class BitReader {
  constructor(buf) { this.buf = buf; this.pos = 0; }
  bit() {
    const byte = this.buf[this.pos >> 3] || 0;
    const b = (byte >> (7 - (this.pos & 7))) & 1;
    this.pos++;
    return b;
  }
  bits(n) { let v = 0; for (let i = 0; i < n; i++) v = (v << 1) | this.bit(); return v; }
  ue() {
    let zeros = 0;
    while (this.bit() === 0) { zeros++; if (zeros > 31) throw new Error('ue overflow'); }
    return (1 << zeros) - 1 + this.bits(zeros);
  }
  se() {
    const v = this.ue();
    return (v & 1) ? (v + 1) / 2 : -(v / 2);
  }
}

function parseSps(rbsp) {
  const r = new BitReader(rbsp);
  const profileIdc = r.bits(8);
  r.bits(8); // constraint flags + reserved
  r.bits(8); // level_idc
  r.ue(); // seq_parameter_set_id
  let chromaFormatIdc = 1;
  if ([100, 110, 122, 244, 44, 83, 86, 118, 128, 138, 139, 134, 135].includes(profileIdc)) {
    chromaFormatIdc = r.ue();
    if (chromaFormatIdc === 3) r.bit(); // separate_colour_plane_flag
    r.ue(); // bit_depth_luma_minus8
    r.ue(); // bit_depth_chroma_minus8
    r.bit(); // qpprime_y_zero_transform_bypass_flag
    if (r.bit()) { // seq_scaling_matrix_present_flag
      const n = chromaFormatIdc !== 3 ? 8 : 12;
      for (let i = 0; i < n; i++) {
        if (!r.bit()) continue;
        const size = i < 6 ? 16 : 64;
        let lastScale = 8, nextScale = 8;
        for (let j = 0; j < size; j++) {
          if (nextScale !== 0) {
            const delta = r.se();
            nextScale = (lastScale + delta + 256) % 256;
          }
          lastScale = nextScale === 0 ? lastScale : nextScale;
        }
      }
    }
  }
  r.ue(); // log2_max_frame_num_minus4
  const pocType = r.ue();
  if (pocType === 0) r.ue(); // log2_max_pic_order_cnt_lsb_minus4
  else if (pocType === 1) {
    r.bit(); // delta_pic_order_always_zero_flag
    r.se(); r.se(); // offset_for_non_ref_pic, offset_for_top_to_bottom_field
    const n = r.ue();
    for (let i = 0; i < n; i++) r.se(); // offset_for_ref_frame
  }
  r.ue(); // max_num_ref_frames
  r.bit(); // gaps_in_frame_num_value_allowed_flag
  const picWidthInMbsMinus1 = r.ue();
  const picHeightInMapUnitsMinus1 = r.ue();
  const frameMbsOnlyFlag = r.bit();
  if (!frameMbsOnlyFlag) r.bit(); // mb_adaptive_frame_field_flag
  r.bit(); // direct_8x8_inference_flag
  let cropLeft = 0, cropRight = 0, cropTop = 0, cropBottom = 0;
  if (r.bit()) { // frame_cropping_flag
    cropLeft = r.ue(); cropRight = r.ue(); cropTop = r.ue(); cropBottom = r.ue();
  }
  const subW = [1, 2, 2, 1][chromaFormatIdc] || 1;
  const subH = [1, 2, 1, 1][chromaFormatIdc] || 1;
  const cropUnitX = subW;
  const cropUnitY = subH * (2 - frameMbsOnlyFlag);
  const width = (picWidthInMbsMinus1 + 1) * 16 - (cropLeft + cropRight) * cropUnitX;
  const height = (2 - frameMbsOnlyFlag) * (picHeightInMapUnitsMinus1 + 1) * 16 - (cropTop + cropBottom) * cropUnitY;
  return { width, height };
}

function removeEmulationPrevention(data) {
  const out = [];
  for (let i = 0; i < data.length; i++) {
    if (i + 2 < data.length && data[i] === 0 && data[i + 1] === 0 && data[i + 2] === 3) {
      out.push(0, 0);
      i += 2;
    } else out.push(data[i]);
  }
  return Buffer.from(out);
}

// buf: primeiros ~64 KB de um segmento .ts (Range). Devolve
// {width, height} ou null.
function resolutionFromTs(buf) {
  try {
    let videoPid = findVideoPid(buf);
    if (videoPid === null) videoPid = 0x100;
    const payload = extractVideoPayload(buf, videoPid);
    for (let i = 0; i + 4 < payload.length; i++) {
      let nalStart = -1;
      if (payload[i] === 0 && payload[i + 1] === 0 && payload[i + 2] === 0 && payload[i + 3] === 1 && (payload[i + 4] & 0x1f) === 7) nalStart = i + 4;
      else if (payload[i] === 0 && payload[i + 1] === 0 && payload[i + 2] === 1 && (payload[i + 3] & 0x1f) === 7) nalStart = i + 3;
      if (nalStart < 0) continue;
      let end = payload.length;
      for (let j = nalStart + 1; j + 3 < payload.length; j++) {
        if (payload[j] === 0 && payload[j + 1] === 0 && (payload[j + 2] === 1 || (payload[j + 2] === 0 && payload[j + 3] === 1))) { end = j; break; }
      }
      const nal = payload.subarray(nalStart + 1, end); // sem o byte do header do NAL
      try {
        const res = parseSps(removeEmulationPrevention(nal));
        if (res.width > 0 && res.height > 0 && res.width <= 8192 && res.height <= 8192) return res;
      } catch (_) { /* tenta o próximo SPS */ }
    }
  } catch (_) { /* sem resolução — o chamador usa 'Auto' */ }
  return null;
}

module.exports = { resolutionFromTs, parseSps, removeEmulationPrevention };
