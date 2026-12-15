// lib/probecache.js — cache de qualidade dos probes de segmento (v0.9.23; 64 KB -> 16 KB na v0.9.58, banda).
//
// Economia de banda na Render (teto grátis 5 GB/mês): TopFlix,
// DoramaOnline e RedeCanaisBuilders liam a qualidade baixando os 1ºs
// 16 KB do vídeo (SPS H.264) a CADA lista. A qualidade de um título/
// episódio/versão não muda — então o resultado do probe fica cacheado
// por chave estável (itemId+áudio, episodeUrl+áudio+rótulo, vid+áudio)
// por 24 h. A validação barata continua: master #EXTM3U (TopFlix/
// DoramaOnline) ou Range de 1 byte (RedeCanaisBuilders); só o download
// de 16 KB é pulado. Só qualidade de verdade entra (nunca 'Auto' de
// falha — falha pode ser transitória e o próximo request tenta de novo).

const TTL_MS = 24 * 60 * 60 * 1000; // 24 h — qualidade do arquivo não muda
const MAX_ENTRIES = 1000; // v0.9.29: era 2000 (OOM na Render)
const cache = new Map(); // chave -> { at, quality }

function get(key) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at >= TTL_MS) {
    cache.delete(key);
    return null;
  }
  return hit.quality;
}

function set(key, quality) {
  if (!key || !quality || quality === 'Auto') return;
  if (cache.size >= MAX_ENTRIES) {
    // Poda simples: remove as entradas mais antigas (ordem de inserção).
    for (const k of cache.keys()) {
      cache.delete(k);
      if (cache.size < MAX_ENTRIES / 2) break;
    }
  }
  cache.set(key, { at: Date.now(), quality });
}

module.exports = { get, set };
