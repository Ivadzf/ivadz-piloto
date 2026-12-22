// lib/configure.js — pagina /configure (v0.9.104): escolhas
// viram link personalizado /<config>/manifest.json em tempo
// real (modelo FenixFlix). Pagina estatica leve, mobile-first,
// sem conta/token: nada sai do navegador alem do link gerado.

function esc(s) {
  return String(s || '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

// categorias: [{ slug, rotulo }]; initial: config ja parseada
// (lib/config.js) p/ /<config>/configure abrir pre-marcado.
function configureHTML(baseUrl, categorias, version, initial) {
  const cfg = initial || {};
  const on = (list, v) => !list || list.includes(v);
  const chips = (group, items, list) => items.map(([v, label]) => {
    const ativo = on(list, v);
    return '<button type="button" class="chip' + (ativo ? ' on' : '') +
      '" data-group="' + group + '" data-value="' + v +
      '" aria-pressed="' + ativo + '">' + label + (ativo ? ' ✓' : '') + '</button>';
  }).join('');
  const tvOn = !Array.isArray(cfg.tv) || cfg.tv.length > 0;
  const cats = categorias.map((c) =>
    '<label class="cat"><input type="checkbox" class="tvcat" value="' +
    esc(c.slug) + '"' + (on(Array.isArray(cfg.tv) ? cfg.tv : null, c.slug)
      ? ' checked' : '') + '> ' + esc(c.rotulo) + '</label>'
  ).join('');
  return '<!DOCTYPE html>\n<html lang="pt-BR">\n<head>\n' +
    '<meta charset="utf-8">\n' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    '<title>King Cine — Configurar addon</title>\n<style>\n' +
    '*{box-sizing:border-box}body{margin:0;background:#141414;color:#f5f5f5;' +
    'font-family:-apple-system,"Segoe UI",Roboto,Arial,sans-serif;padding:20px 14px 40px}' +
    '.wrap{width:100%;max-width:560px;margin:0 auto}' +
    '.head{text-align:center;margin-bottom:18px}.logo{width:84px;height:84px;border-radius:18px}' +
    'h1{margin:10px 0 4px;font-size:30px;color:#f5c518}' +
    '.desc{color:#ccc;margin:0;font-size:15px;line-height:1.5}' +
    '.card{background:#1f1f1f;border:1px solid #333;border-radius:20px;padding:20px 18px;margin-bottom:14px}' +
    'h2{margin:0 0 4px;font-size:18px}.hint{color:#aaa;font-size:13px;margin:0 0 12px}' +
    '.chips{display:flex;flex-wrap:wrap;gap:8px}' +
    '.chip{background:#262626;color:#bbb;border:1px solid #444;border-radius:999px;' +
    'padding:10px 14px;font-size:15px;font-weight:700;cursor:pointer}' +
    '.chip.on{background:#f5c518;color:#111;border-color:#f5c518}' +
    '.row{display:flex;align-items:center;justify-content:space-between;gap:12px}' +
    '.switch{position:relative;width:54px;height:30px;flex:none}' +
    '.switch input{opacity:0;width:100%;height:100%;position:absolute;margin:0;cursor:pointer}' +
    '.track{position:absolute;inset:0;background:#444;border-radius:999px;pointer-events:none}' +
    '.track::after{content:"";position:absolute;top:3px;left:3px;width:24px;height:24px;' +
    'background:#fff;border-radius:50%;transition:left .15s}' +
    '.switch input:checked + .track{background:#f5a623}' +
    '.switch input:checked + .track::after{left:27px}' +
    '.cats{display:grid;grid-template-columns:1fr 1fr;gap:8px 12px;margin-top:10px}' +
    '.cat{font-size:15px;color:#ddd;display:flex;gap:8px;align-items:center}' +
    '.cat input{width:18px;height:18px;accent-color:#f5c518}' +
    'label.link{display:block;font-size:12px;font-weight:700;letter-spacing:1px;color:#f5c518;margin-bottom:8px}' +
    '.linkrow{display:flex;gap:8px}.linkrow input{flex:1;min-width:0;background:#141414;color:#eee;' +
    'border:1px solid #444;border-radius:8px;padding:10px;font-size:12px}' +
    '.linkrow button{background:#f5c518;color:#111;border:0;border-radius:8px;padding:10px 14px;font-weight:700;cursor:pointer}' +
    '.copied{display:none;margin-top:8px;font-size:13px;color:#7ee081}' +
    '.install{display:block;margin-top:16px;background:#f5a623;color:#111;text-align:center;' +
    'text-decoration:none;font-weight:800;font-size:17px;padding:15px;border-radius:999px}' +
    '.note{color:#999;font-size:13px;text-align:center;line-height:1.5}' +
    '</style>\n</head>\n<body>\n<div class="wrap">\n' +
    '<div class="head"><img class="logo" src="/logo.png" alt="King Cine">' +
    '<h1>👑 King Cine</h1><p class="desc">Escolha qualidade, idioma e catálogos. ' +
    'O link de instalação é gerado na hora, sem conta.</p></div>\n' +
    '<div class="card"><h2>Qualidade de vídeo</h2>' +
    '<p class="hint">Resoluções que você quer encontrar.</p><div class="chips">' +
    chips('qualities', [['4k', '4K'], ['1080p', '1080p'], ['720p', '720p'],
      ['480p', '480p'], ['sem', 'Sem qualidade']], cfg.qualities) +
    '</div></div>\n' +
    '<div class="card"><h2>Idioma e áudio</h2>' +
    '<p class="hint">Pode selecionar mais de uma opção.</p><div class="chips">' +
    chips('audio', [['dublado', '🇧🇷 Dublado'], ['dual', 'Dual Áudio'],
      ['legendado', 'Legendado'], ['original', 'Original']], cfg.audios) +
    '</div><div class="row" style="margin-top:16px"><div>' +
    '<strong>Fallback automático</strong><p class="hint" style="margin:2px 0 0">' +
    'Mostra alternativas se a sua preferência não estiver disponível.</p></div>' +
    '<span class="switch"><input type="checkbox" id="fallback"' +
    (cfg.fallback === false ? '' : ' checked') + '>' +
    '<span class="track"></span></span></div></div>\n' +
    '<div class="card"><div class="row"><div><h2>📺 TV ao vivo</h2>' +
    '<p class="hint" style="margin:2px 0 0">Catálogos de canais na tela inicial.</p></div>' +
    '<span class="switch"><input type="checkbox" id="tv"' +
    (tvOn ? ' checked' : '') + '>' +
    '<span class="track"></span></span></div>' +
    '<div class="cats" id="cats">' + cats + '</div></div>\n' +
    '<div class="card"><label class="link" for="manifestUrl">LINK PERSONALIZADO</label>' +
    '<div class="linkrow"><input id="manifestUrl" type="text" readonly>' +
    '<button type="button" id="copy">Copiar</button></div>' +
    '<div class="copied" id="copied">Link copiado!</div>' +
    '<a class="install" id="install" href="#">👑 Instalar no Stremio</a></div>\n' +
    '<p class="note">Suas escolhas vão só no link — sem conta, sem cadastro. ' +
    'O link padrão continua funcionando. King Cine v' + esc(version) + '</p>\n' +
    '</div>\n<script>\n' +
    'var BASE=' + JSON.stringify(baseUrl) + ';\n' +
    'function selected(group){var out=[];document.querySelectorAll(' +
    '".chip[data-group=\\""+group+"\\"].on").forEach(function(b){out.push(b.dataset.value)});return out;}\n' +
    'function all(group){return document.querySelectorAll(".chip[data-group=\\""+group+"\\"]").length;}\n' +
    'function build(){\n' +
    ' var parts=[];\n' +
    ' var q=selected("qualities");\n' +
    ' if(q.length&&q.length<all("qualities"))parts.push("qualities="+q.join(","));\n' +
    ' var a=selected("audio");\n' +
    ' if(a.length&&a.length<all("audio"))parts.push("audio="+a.join(","));\n' +
    ' if(!document.getElementById("fallback").checked)parts.push("fallback=0");\n' +
    ' var cats=document.querySelectorAll(".tvcat");\n' +
    ' var on=[];cats.forEach(function(c){if(c.checked)on.push(c.value)});\n' +
    ' document.getElementById("cats").style.opacity=document.getElementById("tv").checked?"1":".35";\n' +
    ' if(!document.getElementById("tv").checked||!on.length)parts.push("tv=0");\n' +
    ' else if(on.length<cats.length)parts.push("catalogs="+on.join(","));\n' +
    ' var cfg=parts.join("|");\n' +
    ' var url=BASE+(cfg?"/"+encodeURIComponent(cfg):"")+"/manifest.json";\n' +
    ' document.getElementById("manifestUrl").value=url;\n' +
    ' document.getElementById("install").href="stremio://"+url.replace(/^https?:\\/\\//,"");\n' +
    '}\n' +
    'document.querySelectorAll(".chip").forEach(function(b){b.addEventListener("click",function(){' +
    'b.classList.toggle("on");b.setAttribute("aria-pressed",b.classList.contains("on"));' +
    'b.textContent=b.textContent.replace(/ ✓$/,"")+(b.classList.contains("on")?" ✓":"");build();});});\n' +
    'document.querySelectorAll("input").forEach(function(i){i.addEventListener("change",build)});\n' +
    'document.getElementById("copy").addEventListener("click",function(){' +
    'var input=document.getElementById("manifestUrl");' +
    'var done=function(){document.getElementById("copied").style.display="block"};' +
    'if(navigator.clipboard&&navigator.clipboard.writeText){' +
    'navigator.clipboard.writeText(input.value).then(done,function(){input.select();document.execCommand("copy");done();});' +
    '}else{input.select();document.execCommand("copy");done();}});\n' +
    'build();\n</script>\n</body>\n</html>\n';
}

module.exports = { configureHTML };
