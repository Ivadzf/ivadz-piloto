// lib/configure.js — landing (/) e painel /configure
// (v0.9.116, redesign pedido pelo Davi com refs Veyra/BestCine,
// identidade dourada propria). Escolhas viram link
// /<config>/manifest.json em tempo real, sem conta/token/sync.
// Estatisticas honestas: fontes com sucesso recente medido no
// servidor, canais da lista TV em cache, catalogos do manifest.
// Sem numero inventado: sem medicao, mostra "medindo".

const DISCORD_URL = 'https://discord.gg/MSRnMBA6Cr';

function esc(s) {
  return String(s || '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

const CSS =
  '*{box-sizing:border-box}body{margin:0;background:#101010;color:#f5f5f5;' +
  'font-family:-apple-system,"Segoe UI",Roboto,Arial,sans-serif;padding:0 14px 110px}' +
  '.wrap{width:100%;max-width:980px;margin:0 auto}' +
  '.top{position:sticky;top:0;z-index:5;background:rgba(16,16,16,.94);' +
  'display:flex;align-items:center;gap:12px;padding:12px 2px;border-bottom:1px solid #2a2a2a}' +
  '.top img{width:46px;height:46px;border-radius:12px}.top .brand{font-weight:900;font-size:21px;color:#f5c518}' +
  '.ver{background:#262626;border:1px solid #3a3a3a;border-radius:999px;padding:3px 10px;font-size:12px;color:#ccc}' +
  '.online{margin-left:auto;color:#7ee081;font-size:13px;font-weight:700}' +
  '.discord{background:#5865F2;color:#fff;text-decoration:none;font-weight:800;' +
  'border-radius:999px;padding:10px 16px;font-size:14px;white-space:nowrap}' +
  '.hero{padding:34px 4px 8px}.hero h1{margin:0;font-size:clamp(30px,6vw,46px);line-height:1.1}' +
  '.hero h1 span{color:#f5c518}.hero p{color:#bbb;font-size:16px;line-height:1.55;max-width:680px}' +
  '.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:20px 0}' +
  '.stat{background:#1c1c1c;border:1px solid #333;border-radius:16px;padding:16px}' +
  '.stat b{display:block;font-size:26px;color:#f5c518}.stat span{color:#aaa;font-size:13px}' +
  '.card{background:#1c1c1c;border:1px solid #333;border-radius:20px;padding:20px;margin:14px 0}' +
  'details.card{padding:0}details.card summary{cursor:pointer;list-style:none;padding:20px}' +
  'details.card summary::-webkit-details-marker{display:none}' +
  '.cardbody{padding:0 20px 20px}h2{margin:0 0 4px;font-size:19px}' +
  '.num{display:inline-flex;width:26px;height:26px;border-radius:50%;background:#f5c518;color:#111;' +
  'align-items:center;justify-content:center;font-size:14px;margin-right:8px;vertical-align:-4px}' +
  '.hint{color:#aaa;font-size:13px;margin:0;line-height:1.5}' +
  '.chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}' +
  '.chip{background:#262626;color:#bbb;border:1px solid #444;border-radius:999px;' +
  'padding:11px 16px;font-size:15px;font-weight:700;cursor:pointer;text-align:left}' +
  '.chip small{display:block;font-weight:400;font-size:12px;color:#999;margin-top:2px}' +
  '.chip.on{background:#f5c518;color:#111;border-color:#f5c518}.chip.on small{color:#444}' +
  '.row{display:flex;align-items:center;justify-content:space-between;gap:14px;margin-top:16px}' +
  '.switch{position:relative;width:54px;height:30px;flex:none}' +
  '.switch input{opacity:0;width:100%;height:100%;position:absolute;margin:0;cursor:pointer;z-index:2}' +
  '.track{position:absolute;inset:0;background:#444;border-radius:999px}' +
  '.track::after{content:"";position:absolute;top:3px;left:3px;width:24px;height:24px;' +
  'background:#fff;border-radius:50%;transition:left .15s}' +
  '.switch input:checked + .track{background:#f5a623}' +
  '.switch input:checked + .track::after{left:27px}' +
  '.cats{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:9px;margin-top:14px}' +
  '.cat{font-size:15px;color:#ddd;display:flex;gap:9px;align-items:center;background:#242424;' +
  'border:1px solid #383838;border-radius:12px;padding:11px}' +
  '.cat input{width:18px;height:18px;accent-color:#f5c518}' +
  '.catbtns{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}' +
  '.catbtns button{background:#262626;color:#f5c518;border:1px solid #f5c518;' +
  'border-radius:999px;padding:10px 16px;font-size:14px;font-weight:800;cursor:pointer}' +
  'select{width:100%;margin-top:12px;background:#242424;color:#eee;border:1px solid #444;' +
  'border-radius:12px;padding:13px;font-size:15px}' +
  'label.link{display:block;font-size:12px;font-weight:800;letter-spacing:1px;color:#f5c518;margin-bottom:8px}' +
  '.linkrow{display:flex;gap:8px}.linkrow input{flex:1;min-width:0;background:#141414;color:#eee;' +
  'border:1px solid #444;border-radius:10px;padding:12px;font-size:12px}' +
  '.linkrow button,.copybtn{background:#f5c518;color:#111;border:0;border-radius:10px;' +
  'padding:12px 16px;font-weight:800;cursor:pointer}' +
  '.summary{display:grid;grid-template-columns:1fr auto;gap:7px 16px;color:#bbb;font-size:14px;margin:14px 0}' +
  '.summary b{color:#eee;text-align:right;font-weight:600}' +
  '.copied{display:none;margin-top:8px;font-size:13px;color:#7ee081}' +
  '.sticky{position:fixed;left:0;right:0;bottom:0;background:rgba(16,16,16,.96);' +
  'border-top:1px solid #333;padding:12px 14px;z-index:6}' +
  '.stickyin{max-width:980px;margin:0 auto;display:flex;gap:10px}' +
  '.install{flex:1;background:#f5a623;color:#111;text-align:center;text-decoration:none;' +
  'font-weight:900;font-size:16px;padding:15px;border-radius:14px;border:0;cursor:pointer}' +
  '.ghost{background:#262626;color:#f5c518;border:1px solid #f5c518;text-align:center;' +
  'text-decoration:none;font-weight:800;font-size:15px;padding:15px 18px;border-radius:14px}' +
  '.note{color:#999;font-size:13px;text-align:center;line-height:1.6;margin:22px 0}' +
  '.steps{color:#ccc;line-height:1.7;font-size:15px}.steps b{color:#f5c518}' +
  '@media(max-width:560px){.online{display:none}.discord{padding:9px 12px}}';

function head(title) {
  return '<!DOCTYPE html>\n<html lang="pt-BR">\n<head>\n<meta charset="utf-8">\n' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    '<title>' + esc(title) + '</title>\n<style>' + CSS + '</style>\n</head>\n<body>\n<div class="wrap">\n';
}

function topbar(version) {
  return '<header class="top"><img src="/logo.png" alt="King Cine">' +
    '<span class="brand">King Cine</span><span class="ver">v' + esc(version) + '</span>' +
    '<span class="online">● Online</span>' +
    '<a class="discord" href="' + DISCORD_URL + '" target="_blank" rel="noopener">💬 Discord</a></header>\n';
}

function statsHTML(stats) {
  const st = stats || {};
  const fontes = st.fontesTotal
    ? (st.fontesMedidas ? st.fontesNoAr + '/' + st.fontesTotal : '—/' + st.fontesTotal)
    : '—';
  const canais = st.canaisTv ? String(st.canaisTv) : 'medindo';
  return '<section class="stats" aria-label="Estatísticas do addon">' +
    '<div class="stat"><b>' + esc(fontes) + '</b><span>Fontes no ar' +
    (st.fontesMedidas ? ' (sucesso recente)' : ' (medindo)') + '</span></div>' +
    '<div class="stat"><b>' + esc(canais) + '</b><span>Canais de TV ao vivo</span></div>' +
    '<div class="stat"><b>' + esc(st.catalogos || '—') + '</b><span>Catálogos no addon</span></div>' +
    '<div class="stat"><b>4K</b><span>Qualidade máxima quando a fonte prova</span></div></section>\n';
}

const COPY_JS =
  'function copyText(id,msgId){var input=document.getElementById(id);' +
  'var done=function(){var m=document.getElementById(msgId);if(m)m.style.display="block"};' +
  'if(navigator.clipboard&&navigator.clipboard.writeText){' +
  'navigator.clipboard.writeText(input.value).then(done,function(){input.select();document.execCommand("copy");done();});' +
  '}else{input.select();document.execCommand("copy");done();}}\n';

function landingHTML(manifestUrl, version, stats) {
  const install = 'stremio://' + String(manifestUrl).replace(/^https?:\/\//, '');
  return head('King Cine — Filmes, séries e TV ao vivo') + topbar(version) +
    '<section class="hero"><h1>Seu cinema, <span>do seu jeito.</span></h1>' +
    '<p>Filmes e séries dublados e legendados, TV ao vivo e qualidade até 4K — ' +
    'direto no Stremio e no Nuvio, sem depender de torrent.</p></section>\n' +
    statsHTML(stats) +
    '<section class="card"><label class="link" for="manifestUrl">📦 LINK DO MANIFEST</label>' +
    '<div class="linkrow"><input id="manifestUrl" type="text" readonly value="' +
    esc(manifestUrl) + '"><button type="button" onclick="copyText(\'manifestUrl\',\'copied\')">Copiar</button></div>' +
    '<div class="copied" id="copied">Link copiado!</div>' +
    '<p class="hint" style="margin-top:14px">Quer só o que você assiste? Personalize qualidade, ' +
    'áudio, limite de fontes e canais antes de instalar — suas escolhas vão só no link, sem conta.</p></section>\n' +
    '<section class="card"><h2>Como instalar</h2><div class="steps">' +
    '<p><b>Stremio:</b> toque em Instalar e confirme no app. Se não abrir, copie o link e cole em Addons › Add addon.</p>' +
    '<p><b>Nuvio:</b> copie o link e adicione em Addons › Instalar por URL.</p>' +
    '<p><b>TV ou sem o app:</b> instale pelo celular/PC na mesma conta; o addon aparece na TV.</p></div></section>\n' +
    '<p class="note">✓ Filmes dublados &nbsp; ✓ Séries dubladas &nbsp; ✓ TV ao vivo &nbsp; ✓ Alta qualidade<br>' +
    'Dúvidas e novidades no <a href="' + DISCORD_URL + '" style="color:#f5c518">Discord do King Cine</a>.</p>\n' +
    '</div><nav class="sticky"><div class="stickyin">' +
    '<a class="install" href="' + esc(install) + '">👑 Instalar no Stremio</a>' +
    '<a class="ghost" href="/configure">⚙️ Personalizar</a></div></nav>\n' +
    '<script>\n' + COPY_JS + '</script>\n</body>\n</html>\n';
}

// categorias: [{ slug, rotulo }]; initial: config parseada;
// estados: { uf: nome }; stats: ver statsHTML.
function configureHTML(baseUrl, categorias, version, initial, estados, stats) {
  const cfg = initial || {};
  const on = (list, v) => !list || list.includes(v);
  const chips = (group, items, list, single) => items.map(([v, label, sub]) => {
    const ativo = single ? String(cfg[group] ?? '') === String(v) : on(list, v);
    return '<button type="button" class="chip' + (ativo ? ' on' : '') +
      '" data-group="' + group + '" data-value="' + esc(v) +
      '" aria-pressed="' + ativo + '">' + label +
      (sub ? '<small>' + sub + '</small>' : '') + '</button>';
  }).join('');
  // v0.9.137: uma caixa por catalogo do manifest (geral +
  // categorias, nomes como o usuario ve). Estado inicial vem
  // de rows (exato) ou do legado tv/catalogs (geral+categorias;
  // tv=0 nenhuma) p/ /<config>/configure abrir fiel ao link.
  const catOn = (slug) => {
    if (Array.isArray(cfg.rows)) return cfg.rows.includes(slug);
    if (Array.isArray(cfg.tv)) {
      return cfg.tv.length > 0 && (slug === 'geral' || cfg.tv.includes(slug));
    }
    return true;
  };
  const cats = categorias.map((c) =>
    '<label class="cat"><input type="checkbox" class="tvcat" value="' +
    esc(c.slug) + '"' + (catOn(c.slug) ? ' checked' : '') + '> ' +
    esc(c.rotulo) + '</label>'
  ).join('');
  const ufOptions = '<option value="">Não escolher</option>' +
    Object.entries(estados || {}).map(([uf, nome]) =>
      '<option value="' + uf + '"' + (cfg.uf === uf ? ' selected' : '') +
      '>' + esc(nome) + ' (' + uf.toUpperCase() + ')</option>').join('');
  const card = (n, titulo, hint, body) =>
    '<details class="card" open><summary><h2><span class="num">' + n + '</span>' +
    titulo + '</h2><p class="hint">' + hint + '</p></summary>' +
    '<div class="cardbody">' + body + '</div></details>\n';
  const switchRow = (id, titulo, hint, checked) =>
    '<div class="row"><div><strong>' + titulo + '</strong>' +
    '<p class="hint">' + hint + '</p></div><span class="switch">' +
    '<input type="checkbox" id="' + id + '"' + (checked ? ' checked' : '') +
    '><span class="track"></span></span></div>';

  return head('King Cine — Personalizar instalação') + topbar(version) +
    '<section class="hero"><h1>Personalize <span>sua instalação.</span></h1>' +
    '<p>Escolha o que aparece no seu addon. O link é atualizado na hora — ' +
    'sem conta, sem cadastro: suas escolhas vão só no link.</p></section>\n' +
    statsHTML(stats) +
    card(0, 'Comece por aqui', 'Um toque ajusta qualidade, quantidade e áudio.', '<div class="chips">' +
      '<button type="button" class="chip preset" data-preset="equilibrado">Equilibrado<small>Full HD · até 6 fontes</small></button>' +
      '<button type="button" class="chip preset" data-preset="alta">Alta qualidade<small>4K e Full HD · sem limite</small></button>' +
      '<button type="button" class="chip preset" data-preset="tudo">Mostrar tudo<small>Todas as qualidades e áudios</small></button></div>') +
    card(1, 'Qualidade do vídeo', 'Marque as qualidades que você quer receber.', '<div class="chips">' +
      chips('qualities', [['4k', '4K', '2160p'], ['1080p', '1080p', 'Full HD'],
        ['720p', '720p', 'HD'], ['480p', '480p', 'SD'],
        ['sem', 'Sem qualidade', 'fonte não declara']], cfg.qualities) + '</div>' +
      switchRow('fallback', 'Se não houver na qualidade escolhida, mostrar as outras',
        'Ligado: nunca fica sem opção havendo fonte.', cfg.fallback !== false)) +
    card(2, 'Resultados', 'Quantas fontes por título o addon devolve.', '<div class="chips">' +
      chips('limit', [['3', '3', 'Rápido'], ['6', '6', 'Equilibrado'],
        ['12', '12', 'Completo'], ['0', '∞', 'Sem limite']],
        null, true) + '</div>') +
    card(3, 'Áudio', 'Dublado, legendado ou os dois — e o que vem primeiro.', '<div class="chips">' +
      chips('audio', [['dublado', '🇧🇷 Dublado'], ['dual', 'Dual Áudio'],
        ['legendado', 'Legendado'], ['original', 'Original']], cfg.audios) +
      '</div><p class="hint" style="margin-top:16px"><strong>Prioridade na lista</strong></p><div class="chips">' +
      chips('priority', [['dublado', 'Dublado primeiro'], ['legendado', 'Legendado primeiro']],
        null, true) + '</div>') +
    card(4, 'Catálogos', 'Fileiras na tela inicial. Todas as fileiras do King Cine são de TV ao vivo — ' +
      'filmes e séries vêm dos streams. Desligue as que não quer, ou todas: o addon vira só fonte de streams.',
      '<div class="cats" id="cats">' + cats + '</div>' +
      '<div class="catbtns"><button type="button" id="catsOff">Desativar todos</button>' +
      '<button type="button" id="catsOn">Reativar todos</button></div>' +
      '<p class="hint" style="margin-top:16px"><strong>Meu estado</strong> — cria a fileira extra ' +
      '“Canais do meu estado” com canais cujo nome cita o estado ou a UF. ' +
      'Com todos os catálogos desligados, ela desliga junto.</p>' +
      '<select id="uf" aria-label="Meu estado">' + ufOptions + '</select>') +
    card(5, 'Estilo do cartão', 'Quanto detalhe cada fonte mostra na lista.', '<div class="chips">' +
      chips('card', [['compacto', 'Compacto', 'áudio + servidor'],
        ['padrao', 'Padrão', 'título, áudio e servidor'],
        ['detalhado', 'Detalhado', 'padrão + qualidade']], null, true) + '</div>') +
    '<section class="card"><h2>Seu link de instalação</h2>' +
    '<div class="summary" id="summary"></div>' +
    '<label class="link" for="manifestUrl">LINK DO ADDON (MANIFEST.JSON)</label>' +
    '<div class="linkrow"><input id="manifestUrl" type="text" readonly>' +
    '<button type="button" id="copy">Copiar</button></div>' +
    '<div class="copied" id="copied">Link copiado!</div>' +
    '<p class="hint" style="margin-top:12px">Mudou de ideia? Volte aqui, escolha de novo e ' +
    'reinstale, ou use a engrenagem Configurar do addon.</p></section>\n' +
    '<section class="card"><h2>Como instalar</h2><div class="steps">' +
    '<p><b>Stremio:</b> toque em Instalar e confirme. Se não abrir, copie o link em Addons › Add addon.</p>' +
    '<p><b>Nuvio:</b> copie o link e adicione em Addons › Instalar por URL.</p>' +
    '<p><b>TV ou sem o app:</b> instale pelo celular/PC na mesma conta; aparece na TV.</p></div></section>\n' +
    '<p class="note">Suas escolhas vão só no link — sem conta, sem cadastro. ' +
    'O link padrão continua funcionando. King Cine v' + esc(version) + ' · ' +
    '<a href="' + DISCORD_URL + '" style="color:#f5c518">Discord</a></p>\n' +
    '</div><nav class="sticky"><div class="stickyin">' +
    '<a class="install" id="install" href="#">👑 Instalar no Stremio</a>' +
    '<button type="button" class="ghost" id="copy2">Copiar link</button></div></nav>\n' +
    '<script>\nvar BASE=' + JSON.stringify(baseUrl) + ';\n' + COPY_JS +
    'var single={limit:"' + (cfg.limit || 0) + '",priority:"' +
    (cfg.priority || 'dublado') + '",card:"' + (cfg.card || 'padrao') + '"};\n' +
    'function selected(g){var o=[];document.querySelectorAll(".chip[data-group=\\""+g+"\\"].on")' +
    '.forEach(function(b){o.push(b.dataset.value)});return o;}\n' +
    'function all(g){return document.querySelectorAll(".chip[data-group=\\""+g+"\\"]").length;}\n' +
    'function setChips(g,vals){document.querySelectorAll(".chip[data-group=\\""+g+"\\"]")' +
    '.forEach(function(b){var on=vals.includes(b.dataset.value);b.classList.toggle("on",on);' +
    'b.setAttribute("aria-pressed",on)});}\n' +
    'function build(){\n var parts=[],resumo=[];\n' +
    ' var q=selected("qualities");\n' +
    ' if(q.length&&q.length<all("qualities"))parts.push("qualities="+q.join(","));\n' +
    ' resumo.push(["Qualidade",q.length===all("qualities")?"Todas":q.join(", ").toUpperCase()]);\n' +
    ' var a=selected("audio");\n' +
    ' if(a.length&&a.length<all("audio"))parts.push("audio="+a.join(","));\n' +
    ' resumo.push(["Áudio",a.length===all("audio")?"Todos":a.join(", ")]);\n' +
    ' if(!document.getElementById("fallback").checked)parts.push("fallback=0");\n' +
    ' resumo.push(["Fallback",document.getElementById("fallback").checked?"Ligado":"Desligado"]);\n' +
    ' if(single.limit!=="0")parts.push("limit="+single.limit);\n' +
    ' resumo.push(["Fontes por título",single.limit==="0"?"Sem limite":single.limit]);\n' +
    ' if(single.priority==="legendado")parts.push("priority=legendado");\n' +
    ' resumo.push(["Prioridade",single.priority==="legendado"?"Legendado":"Dublado"]);\n' +
    ' if(single.card!=="padrao")parts.push("card="+single.card);\n' +
    ' resumo.push(["Cartão",single.card]);\n' +
    ' var cats=document.querySelectorAll(".tvcat"),on=[];\n' +
    ' cats.forEach(function(c){if(c.checked)on.push(c.value)});\n' +
    ' if(!on.length)parts.push("rows=0");\n' +
    ' else if(on.length<cats.length)parts.push("rows="+on.join(","));\n' +
    ' resumo.push(["Catálogos",!on.length?"Nenhum — só streams":' +
    'on.length===cats.length?"Todas as "+cats.length+" fileiras":' +
    'on.length+" de "+cats.length+" fileiras"]);\n' +
    ' var ufSel=document.getElementById("uf");ufSel.disabled=!on.length;\n' +
    ' var uf=ufSel.value;\n' +
    ' if(uf&&on.length)parts.push("uf="+uf);\n' +
    ' resumo.push(["Meu estado",uf?(on.length?uf.toUpperCase():' +
    'uf.toUpperCase()+" (desligado com os catálogos)"):"—"]);\n' +
    ' var cfg=parts.join("|");\n' +
    ' var url=BASE+(cfg?"/"+encodeURIComponent(cfg):"")+"/manifest.json";\n' +
    ' document.getElementById("manifestUrl").value=url;\n' +
    ' document.getElementById("install").href="stremio://"+url.replace(/^https?:\\/\\//,"");\n' +
    ' document.getElementById("summary").innerHTML=resumo.map(function(r){' +
    'return "<span>"+r[0]+"</span><b>"+r[1]+"</b>"}).join("");\n}\n' +
    'document.querySelectorAll(".chip[data-group]").forEach(function(b){' +
    'b.addEventListener("click",function(){var g=b.dataset.group;' +
    'if(single.hasOwnProperty(g)){single[g]=b.dataset.value;setChips(g,[b.dataset.value]);}' +
    'else{b.classList.toggle("on");b.setAttribute("aria-pressed",b.classList.contains("on"));}build();});});\n' +
    'document.querySelectorAll(".preset").forEach(function(b){b.addEventListener("click",function(){' +
    'var p=b.dataset.preset;' +
    'if(p==="equilibrado"){setChips("qualities",["1080p","720p"]);single.limit="6";setChips("limit",["6"]);}' +
    'else if(p==="alta"){setChips("qualities",["4k","1080p"]);single.limit="0";setChips("limit",["0"]);}' +
    'else{setChips("qualities",["4k","1080p","720p","480p","sem"]);' +
    'setChips("audio",["dublado","dual","legendado","original"]);single.limit="0";setChips("limit",["0"]);}' +
    'build();});});\n' +
    'document.querySelectorAll("input,select").forEach(function(i){i.addEventListener("change",build)});\n' +
    // Desativar/reativar todos (v0.9.137); presets acima nao
    // mexem nos catalogos de proposito.
    'function setCats(v){document.querySelectorAll(".tvcat")' +
    '.forEach(function(c){c.checked=v});build();}\n' +
    'document.getElementById("catsOff").addEventListener("click",function(){setCats(false)});\n' +
    'document.getElementById("catsOn").addEventListener("click",function(){setCats(true)});\n' +
    'document.getElementById("copy").addEventListener("click",function(){copyText("manifestUrl","copied")});\n' +
    'document.getElementById("copy2").addEventListener("click",function(){copyText("manifestUrl","copied")});\n' +
    'build();\n</script>\n</body>\n</html>\n';
}

// Pagina "Transmissao Protegida" (v0.9.136, lote 1 do
// redirecionador assinado): navegador que abre um link /go ve
// esta pagina em vez do redirect. Mesma identidade dourada da
// landing/configure, sem nome/host da fonte e sem titulo do
// conteudo. Token invalido/expirado ve a mesma pagina (nao
// confirma se o token existiu).
function protectedHTML(version) {
  return head('King Cine — Transmissão Protegida') + topbar(version) +
    '<section class="hero" style="text-align:center;padding-top:64px">' +
    '<div style="font-size:56px;line-height:1">🛡️</div>' +
    '<h1 style="margin-top:18px">Transmissão <span>Protegida</span></h1>' +
    '<p style="margin:16px auto 0">Este link é temporário e só funciona ' +
    'dentro do addon. Utilize o addon no <b>Stremio</b> ou no ' +
    '<b>Nuvio</b> para assistir.</p>' +
    '<p style="margin:12px auto 0">Se o link expirou, abra o título ' +
    'de novo no addon para gerar um link novo.</p></section>\n' +
    '<section class="card" style="text-align:center">' +
    '<p class="hint" style="margin-bottom:14px">Dúvidas ou problemas? ' +
    'Fale com a gente no servidor do King Cine.</p>' +
    '<a class="discord" href="' + DISCORD_URL + '" target="_blank" ' +
    'rel="noopener">💬 Entrar no Discord</a></section>\n' +
    '<p class="note">👑 King Cine</p>\n</div>\n</body>\n</html>\n';
}

module.exports = { configureHTML, landingHTML, protectedHTML, DISCORD_URL };
