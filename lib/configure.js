// lib/configure.js — landing (/) e painel /configure
// (v0.9.142: redesign visual do amigo designer do Davi —
// azul-marinho/dourado, icones SVG, ingresso de instalacao;
// auditoria funcional 2027-01-01: exports, ids, presets e
// montagem do link identicos ao anterior. Unica correcao:
// Google Fonts removido — sem requisicao externa/tracking,
// tipografia cai p/ fonte do sistema nos fallbacks do CSS.)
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

// Icones SVG (traco do mesmo conjunto, estilo Lucide).
const ICONS = {
  crown: '<path d="M11.56 3.27a.5.5 0 0 1 .88 0L15.39 8.87a1 1 0 0 0 1.52.29l4.27-3.66a.5.5 0 0 1 .8.52l-2.83 10.25a1 1 0 0 1-.96.73H5.81a1 1 0 0 1-.96-.73L2.02 6.02a.5.5 0 0 1 .8-.52l4.27 3.66a1 1 0 0 0 1.52-.29z"/><path d="M5 21h14"/>',
  message: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
  ticket: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2M13 11v2M13 17v2"/>',
  film: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M7 3v18M17 3v18M3 12h18M3 7h4M3 17h4M17 7h4M17 17h4"/>',
  tv: '<rect width="20" height="14" x="2" y="7" rx="2"/><path d="m17 2-5 5-5-5"/>',
  monitor: '<rect width="20" height="14" x="2" y="3" rx="2"/><path d="M8 21h8M12 17v4"/>',
  play: '<polygon points="6 3 20 12 6 21 6 3"/>',
  bolt: '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
  sparkles: '<path d="M9.94 15.5A2 2 0 0 0 8.5 14.06l-6.14-1.58a.5.5 0 0 1 0-.96L8.5 9.94A2 2 0 0 0 9.94 8.5l1.58-6.14a.5.5 0 0 1 .96 0l1.58 6.14A2 2 0 0 0 15.5 9.94l6.14 1.58a.5.5 0 0 1 0 .96L15.5 14.06a2 2 0 0 0-1.44 1.44l-1.58 6.14a.5.5 0 0 1-.96 0z"/><path d="M20 3v4M22 5h-4"/>',
  grid: '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>',
  sliders: '<line x1="4" x2="4" y1="21" y2="14"/><line x1="4" x2="4" y1="10" y2="3"/><line x1="12" x2="12" y1="21" y2="12"/><line x1="12" x2="12" y1="8" y2="3"/><line x1="20" x2="20" y1="21" y2="16"/><line x1="20" x2="20" y1="12" y2="3"/><line x1="1" x2="7" y1="14" y2="14"/><line x1="9" x2="15" y1="8" y2="8"/><line x1="17" x2="23" y1="16" y2="16"/>',
  volume: '<path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  layout: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18M9 21V9"/>',
};

function svg(name, cls) {
  return '<svg class="ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (ICONS[name] || '') + '</svg>';
}

const CSS = String.raw`
*{box-sizing:border-box}
:root{
--bg:#060b18;--surface:#0b1428;--surface2:#101c36;--line:#1b2948;--line2:#2a3d68;
--text:#eaf1ff;--muted:#9db0d0;--dim:#7a8cae;
--blue:#3f8cff;--blue-soft:rgba(63,140,255,.14);--blue-line:rgba(63,140,255,.45);
--gold:#f5c518;--gold-soft:rgba(245,197,24,.10);--gold-line:rgba(245,197,24,.55);--gold-text:#ffd951;
--ok:#63e08f;
--display:"Big Shoulders Display","Big Shoulders","Roboto Condensed",Impact,"Arial Narrow",sans-serif;
--body:"Manrope",-apple-system,"Segoe UI",Roboto,Arial,sans-serif;
--mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;
}
html{-webkit-text-size-adjust:100%}
body{margin:0;min-height:100vh;background:var(--bg);background-image:radial-gradient(860px 400px at 50% -140px,rgba(63,140,255,.16),transparent 70%);background-repeat:no-repeat;color:var(--text);font-family:var(--body);font-size:15px;line-height:1.55;padding:0 14px calc(104px + env(safe-area-inset-bottom));-webkit-font-smoothing:antialiased}
.wrap{width:100%;max-width:960px;margin:0 auto}
a{color:var(--blue)}
:focus-visible{outline:2px solid var(--gold);outline-offset:2px}
button,input,select{font:inherit;color:inherit}
h1,h2{font-family:var(--display);font-weight:800;letter-spacing:.015em}
h1{margin:0;font-size:clamp(38px,10vw,60px);line-height:.92}
h1 span{color:var(--blue)}
h2{margin:0;font-size:24px;line-height:1}
.ic{width:18px;height:18px;flex:none;display:inline-block;vertical-align:-3px}
.hero{padding:22px 2px 0}
.hero.compact h1{font-size:clamp(34px,9vw,50px)}
.lede{margin:10px 0 0;color:var(--muted);font-size:15px;line-height:1.55;max-width:640px}
.hint{margin:0;color:var(--muted);font-size:12.5px;line-height:1.5}
.hint.pad{margin:10px 2px 0}
.top{position:sticky;top:0;z-index:30;margin:0 -14px;background:var(--bg);border-bottom:1px solid var(--line)}
.topin{max-width:960px;margin:0 auto;padding:0 14px;height:60px;display:flex;align-items:center;gap:10px}
.brand{display:inline-flex;align-items:center;gap:9px;text-decoration:none;color:inherit;min-height:44px;min-width:0}
.mark{position:relative;width:34px;height:34px;border-radius:10px;overflow:hidden;border:1px solid var(--line2);background:linear-gradient(160deg,#172a52,#0c1630);display:grid;place-items:center;color:var(--gold);flex:none}
.mark .ic{width:20px;height:20px}
.mark .logo{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.brand b{font-family:var(--display);font-size:23px;font-weight:800;letter-spacing:.02em;line-height:1;white-space:nowrap}
.ver{font-size:11px;font-weight:700;color:var(--muted);border:1px solid var(--line);border-radius:999px;padding:2px 7px;white-space:nowrap}
.spacer{flex:1}
.status{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;color:#8fe6ae;background:rgba(99,224,143,.08);border:1px solid rgba(99,224,143,.28);border-radius:999px;padding:5px 10px;white-space:nowrap}
.status i{width:7px;height:7px;border-radius:50%;background:var(--ok);display:block}
.disc{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:44px;padding:0 14px;border-radius:999px;background:var(--surface);border:1px solid var(--line2);color:#dbe6ff;text-decoration:none;font-weight:700;font-size:13px;white-space:nowrap}
.disc:hover{border-color:var(--blue-line);color:#fff}
@media(max-width:600px){.status{display:none}}
@media(max-width:430px){.disc span{display:none}.disc{padding:0;width:44px}.ticket-serial{display:none}}
.ticket{margin:16px 0 0;background:var(--surface);border:1px solid var(--line2);border-radius:20px;position:relative;overflow:hidden}
.ticket-main{padding:16px 18px 18px}
.ticket-main .hint{margin-top:12px}
.tk-top{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
.tk-kicker{margin:0;display:inline-flex;align-items:center;gap:8px;font-family:var(--display);font-size:14px;font-weight:800;letter-spacing:.16em;text-transform:uppercase;color:var(--gold-text)}
.tk-kicker .ic{width:16px;height:16px}
.ticket-serial{font-family:var(--mono);font-size:10.5px;letter-spacing:.16em;color:var(--dim);white-space:nowrap}
.tk-label{display:block;font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--dim);margin-bottom:7px}
.linkrow{display:flex;gap:8px}
.linkrow input{flex:1;min-width:0;min-height:48px;background:#070f20;border:1px solid var(--line2);border-radius:12px;padding:0 12px;font-family:var(--mono);font-size:12px;color:#d9e4fb}
.btn-copy{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:48px;padding:0 16px;border-radius:12px;background:var(--surface2);border:1px solid var(--line2);color:#e8efff;font-weight:700;font-size:13.5px;cursor:pointer;white-space:nowrap}
.btn-copy:hover{border-color:var(--blue-line);color:#fff}
.copied{display:none;margin-top:8px;font-size:12.5px;color:var(--ok);font-weight:700}
.copied .ic{width:15px;height:15px;margin-right:4px}
.perf{position:relative;border-top:2px dashed var(--line2);margin:0 18px;height:0}
.perf::before,.perf::after{content:"";position:absolute;top:-12px;width:22px;height:22px;border-radius:50%;background:var(--bg)}
.perf::before{left:-31px}
.perf::after{right:-31px}
.ticket-stub{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:13px 18px;font-size:12.5px;color:var(--muted);background:linear-gradient(180deg,rgba(63,140,255,0),rgba(63,140,255,.06))}
.ticket-stub b{color:#e6eeff;font-weight:700}
.tk-badge{font-family:var(--mono);font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;color:var(--gold-text);border:1px solid var(--gold-line);background:var(--gold-soft);padding:4px 9px;border-radius:999px;white-space:nowrap}
.stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:14px 0 0}
@media(min-width:760px){.stats{grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}}
.stat{border:1px solid var(--line);border-radius:14px;padding:11px 13px;background:rgba(11,20,40,.55);min-width:0}
.stat b{display:block;font-family:var(--display);font-size:25px;font-weight:800;line-height:1;color:#f3f7ff}
.stat span{display:block;margin-top:4px;color:var(--muted);font-size:11.5px;line-height:1.35}
.plain{margin:22px 2px 0}
.plain .steps{margin-top:14px}
.tabs{display:flex;gap:2px;margin:12px 0 0;border-bottom:1px solid var(--line);overflow-x:auto;scrollbar-width:none}
.tabs::-webkit-scrollbar{display:none}
.tab{appearance:none;background:none;border:0;border-bottom:2px solid transparent;margin-bottom:-1px;min-height:44px;padding:0 12px;display:inline-flex;align-items:center;gap:7px;color:var(--muted);font-weight:700;font-size:13.5px;cursor:pointer;white-space:nowrap}
.tab[aria-selected="true"]{color:#fff;border-bottom-color:var(--blue)}
.tab .ic{width:16px;height:16px}
.panel{padding:16px 0 0}
.panel[hidden]{display:none}
.steps{list-style:none;margin:0;padding:0;display:grid;gap:12px;counter-reset:st}
.steps li{counter-increment:st;position:relative;padding-left:40px;min-height:26px;color:#c3d1ec;font-size:14px;line-height:1.55}
.steps li::before{content:counter(st);position:absolute;left:0;top:0;display:grid;place-items:center;width:26px;height:26px;border-radius:9px;background:var(--blue-soft);border:1px solid var(--blue-line);color:#9fc4ff;font-family:var(--display);font-weight:800;font-size:14px;line-height:1}
.steps b{color:#fff;font-weight:700}
.feats{list-style:none;display:flex;flex-wrap:wrap;gap:6px 16px;padding:0;margin:22px 0 0;color:var(--muted);font-size:12.5px}
.feats li{display:inline-flex;align-items:center;gap:6px}
.feats .ic{width:14px;height:14px;color:var(--blue)}
.note{color:var(--dim);font-size:12.5px;text-align:center;margin:16px 0 0;line-height:1.6}
.lnk{color:var(--gold-text);font-weight:700;text-decoration:none;border-bottom:1px solid var(--gold-line)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:48px;padding:0 18px;border-radius:14px;font-family:var(--body);font-weight:800;font-size:14.5px;text-decoration:none;cursor:pointer;border:1px solid transparent;white-space:nowrap}
.btn-gold{background:var(--gold);color:#171106;border-color:var(--gold)}
.btn-gold:hover{background:#ffd534}
.btn-ghost{background:var(--surface);color:#e6eeff;border-color:var(--line2)}
.btn-ghost:hover{border-color:var(--blue-line)}
.sticky{position:fixed;left:0;right:0;bottom:0;z-index:30;background:var(--bg);border-top:1px solid var(--line);padding:10px 14px calc(10px + env(safe-area-inset-bottom))}
.stickyin{max-width:960px;margin:0 auto;display:flex;gap:10px}
.stickyin .btn-gold{flex:1;min-width:0}
.stickyin .btn-ghost{flex:none}
@media(max-width:420px){.stickyin .btn{font-size:13.5px;padding:0 12px}.stickyin .btn-ghost{width:48px;padding:0}.stickyin .btn-ghost span{display:none}}
.presetswrap{margin:20px 0 0}
.presetswrap .hint{margin-top:4px}
.small-h{font-size:20px;line-height:1}
.presets{display:grid;grid-template-columns:1fr;gap:8px;margin-top:10px}
@media(min-width:680px){.presets{grid-template-columns:repeat(3,minmax(0,1fr))}}
.preset{position:relative;display:flex;align-items:center;gap:11px;text-align:left;min-height:62px;padding:11px 14px;background:var(--surface);border:1px solid var(--line);border-radius:16px;cursor:pointer;color:var(--text);font-family:var(--body)}
.preset:hover{border-color:var(--line2)}
.preset .pi{width:36px;height:36px;border-radius:10px;background:var(--surface2);border:1px solid var(--line);display:grid;place-items:center;color:#9fc4ff;flex:none}
.preset b{display:block;font-size:14px;font-weight:800;line-height:1.25}
.preset small{display:block;font-size:11.5px;color:var(--muted);line-height:1.3;margin-top:1px}
.preset.on{border-color:var(--gold-line);background:var(--gold-soft)}
.preset.on .pi{color:var(--gold);border-color:var(--gold-line);background:rgba(245,197,24,.10)}
.preset.on::after{content:"✓";margin-left:auto;color:var(--gold);font-weight:800;font-size:13px}
.acc{margin:10px 0;background:var(--surface);border:1px solid var(--line);border-radius:18px;overflow:hidden}
.acc summary{list-style:none;display:flex;align-items:center;gap:12px;min-height:62px;padding:12px 14px;cursor:pointer}
.acc summary::-webkit-details-marker{display:none}
.acc summary:hover{background:rgba(63,140,255,.04)}
.acc .si{width:38px;height:38px;border-radius:11px;background:var(--surface2);border:1px solid var(--line);display:grid;place-items:center;color:#9fc4ff;flex:none}
.acc .st{flex:1;min-width:0}
.acc .st b{display:block;font-family:var(--display);font-size:19px;font-weight:800;line-height:1.1;letter-spacing:.015em}
.acc .sv{display:block;font-size:12px;color:var(--muted);margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.acc .chev{color:var(--dim);display:block;transition:transform .18s ease}
.acc[open] .chev{transform:rotate(180deg)}
.acc .body{padding:14px;border-top:1px solid var(--line)}
.chips{display:flex;flex-wrap:wrap;gap:8px}
.chip{position:relative;display:inline-flex;align-items:center;gap:7px;min-height:48px;padding:7px 14px;background:var(--surface2);border:1px solid var(--line2);border-radius:12px;color:#c9d6ef;font-family:var(--body);font-size:14px;font-weight:700;cursor:pointer;text-align:left;line-height:1.2}
.chip .ct{display:flex;flex-direction:column;min-width:0}
.chip small{display:block;font-size:11px;font-weight:500;color:var(--dim);margin-top:1px}
.chip:hover{border-color:#3a5083}
.chip.on{background:var(--gold-soft);border-color:var(--gold-line);color:var(--gold-text)}
.chip.on small{color:#d8b551}
.chip.on::after{content:"✓";color:var(--gold);font-size:12px;margin-left:2px}
.sub-l{margin:16px 0 0;font-size:13px;font-weight:800;color:#e7eeff}
.sub-l + .chips{margin-top:8px}
.row{display:flex;align-items:center;justify-content:space-between;gap:14px;margin-top:14px;padding-top:14px;border-top:1px solid var(--line)}
.row strong{display:block;font-size:13.5px;font-weight:700;color:#e7eeff;line-height:1.35}
.row .hint{margin-top:3px}
.switch{position:relative;width:52px;height:32px;flex:none}
.switch input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;z-index:2;cursor:pointer}
.track{position:absolute;inset:0;border-radius:999px;background:#24345a;border:1px solid var(--line2);transition:background .16s ease,border-color .16s ease}
.track::after{content:"";position:absolute;top:3px;left:3px;width:24px;height:24px;border-radius:50%;background:#eaf1ff;transition:left .16s ease}
.switch input:checked + .track{background:var(--blue);border-color:var(--blue)}
.switch input:checked + .track::after{left:23px}
.switch input:focus-visible + .track{outline:2px solid var(--gold);outline-offset:2px}
.cats{display:grid;grid-template-columns:1fr;gap:8px}
@media(min-width:540px){.cats{grid-template-columns:repeat(2,minmax(0,1fr))}}
.cat{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:50px;padding:6px 8px 6px 13px;background:var(--surface2);border:1px solid var(--line);border-radius:12px;color:#d5e0f8;font-size:13px;cursor:pointer}
.cat span{min-width:0;line-height:1.3}
.tvcat{appearance:none;-webkit-appearance:none;position:relative;flex:none;width:44px;height:26px;margin:0;border-radius:999px;background:#24345a;border:1px solid var(--line2);cursor:pointer;transition:background .16s ease,border-color .16s ease}
.tvcat::after{content:"";position:absolute;top:2px;left:2px;width:20px;height:20px;border-radius:50%;background:#eaf1ff;transition:left .16s ease}
.tvcat:checked{background:var(--blue);border-color:var(--blue)}
.tvcat:checked::after{left:20px}
.tvcat:focus-visible{outline:2px solid var(--gold);outline-offset:2px}
.catbtns{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.mini{min-height:44px;padding:0 14px;border-radius:999px;background:var(--surface2);border:1px solid var(--line2);color:#c9d6ef;font-weight:700;font-size:12.5px;cursor:pointer;font-family:var(--body)}
.mini:hover{border-color:var(--blue-line);color:#fff}
.field{margin-top:16px;padding-top:14px;border-top:1px solid var(--line)}
.field-l{display:block;font-size:13px;font-weight:800;color:#e7eeff;margin-bottom:4px}
select{width:100%;min-height:48px;margin-top:9px;padding:0 12px;background:var(--surface2);border:1px solid var(--line2);border-radius:12px;color:#e7eeff;font-size:14px}
select:disabled{opacity:.45}
.preview{margin-top:14px;padding:12px;border:1px dashed var(--line2);border-radius:14px;background:#070f20}
.pv-k{margin:0 0 9px;font-size:10.5px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--dim)}
.pv{display:flex;align-items:center;gap:11px;min-width:0}
.pvi{width:36px;height:36px;border-radius:10px;background:var(--surface2);border:1px solid var(--line);display:grid;place-items:center;color:#9fc4ff;flex:none}
.pvt{min-width:0;flex:1}
.pvt b{display:block;font-size:13.5px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pvs{display:flex;flex-wrap:wrap;gap:5px;margin-top:5px}
.pvs span{display:inline-flex;align-items:center;gap:4px;font-size:11px;color:var(--muted);background:var(--surface2);border:1px solid var(--line);border-radius:6px;padding:2px 6px;line-height:1.3}
.pvs .ic{width:12px;height:12px}
.summary{display:grid;grid-template-columns:1fr auto;gap:0 14px;margin:2px 0 16px;font-size:13px}
.summary span{padding:7px 0;color:var(--muted);border-top:1px dashed var(--line)}
.summary b{padding:7px 0;color:#eef3ff;font-weight:600;text-align:right;border-top:1px dashed var(--line)}
.protect{min-height:calc(100vh - 210px);display:flex;align-items:center;justify-content:center;padding:18px 0}
.protect-in{max-width:460px;margin:0 auto;text-align:center}
.shield{width:92px;height:92px;margin:0 auto 18px;border-radius:28px;display:grid;place-items:center;color:#9fc4ff;background:radial-gradient(circle at 50% 30%,rgba(63,140,255,.28),rgba(11,20,40,.9));border:1px solid var(--blue-line)}
.shield .ic{width:46px;height:46px;color:#cfe1ff}
.protect h1{font-size:clamp(38px,11vw,54px)}
.protect .lede{margin-left:auto;margin-right:auto}
.protect .btn{margin-top:20px}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{transition:none!important;animation:none!important;scroll-behavior:auto!important}}
`;

// Sem fonte externa (v0.9.142): o redesign pedia Google Fonts
// (Big Shoulders Display + Manrope); removido p/ nao expor
// IP/UA do visitante a terceiro nem depender de CDN — os
// stacks --display/--body caem p/ fonte do sistema.
function head(title) {
  return '<!DOCTYPE html>\n<html lang="pt-BR">\n<head>\n<meta charset="utf-8">\n' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    '<meta name="color-scheme" content="dark">\n' +
    '<title>' + esc(title) + '</title>\n' +
    '<style>' + CSS + '</style>\n</head>\n<body>\n';
}

function topbar(version) {
  return '<header class="top"><div class="topin">' +
    '<a class="brand" href="/" aria-label="King Cine — início">' +
    '<span class="mark">' + svg('crown') +
    '<img src="/logo.png" alt="" class="logo" onerror="this.remove()"></span>' +
    '<b>King Cine</b><span class="ver">v' + esc(version) + '</span></a>' +
    '<span class="spacer"></span>' +
    '<span class="status"><i></i>Online</span>' +
    '<a class="disc" href="' + DISCORD_URL + '" target="_blank" rel="noopener" aria-label="Discord do King Cine">' +
    svg('message') + '<span>Discord</span></a>' +
    '</div></header>\n';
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

function ticket(version, kicker, main, stubLeft, stubRight) {
  return '<section class="ticket" aria-label="' + esc(kicker) + '">' +
    '<div class="ticket-main">' +
    '<div class="tk-top"><p class="tk-kicker">' + svg('ticket') + esc(kicker) + '</p>' +
    '<span class="ticket-serial">KING CINE · V' + esc(version) + '</span></div>' +
    main + '</div>' +
    '<div class="perf" aria-hidden="true"></div>' +
    '<div class="ticket-stub"><span>' + stubLeft + '</span>' +
    '<span class="tk-badge">' + stubRight + '</span></div>' +
    '</section>\n';
}

function landingHTML(manifestUrl, version, stats) {
  const install = 'stremio://' + String(manifestUrl).replace(/^https?:\/\//, '');
  const ticketMain =
    '<label class="tk-label" for="manifestUrl">Link do addon (manifest.json)</label>' +
    '<div class="linkrow"><input id="manifestUrl" type="text" readonly value="' + esc(manifestUrl) + '">' +
    '<button type="button" class="btn-copy" onclick="copyText(\'manifestUrl\',\'copied\')">' +
    svg('copy') + '<span>Copiar</span></button></div>' +
    '<div class="copied" id="copied">' + svg('check') + 'Link copiado!</div>';

  const tabBtn = (id, panelId, iconName, label, selected) =>
    '<button type="button" class="tab" role="tab" id="tab-' + id + '" aria-controls="' + panelId + '" aria-selected="' +
    (selected ? 'true' : 'false') + '"' + (selected ? '' : ' tabindex="-1"') + '>' +
    svg(iconName) + label + '</button>';
  const tabPanel = (panelId, tabId, items, hidden) =>
    '<div class="panel" id="' + panelId + '" role="tabpanel" aria-labelledby="' + tabId + '"' +
    (hidden ? ' hidden' : '') + '><ol class="steps">' +
    items.map((it) => '<li>' + it + '</li>').join('') + '</ol></div>';

  const tabs =
    '<div class="tabs" role="tablist" aria-label="Como instalar">' +
    tabBtn('stremio', 'pn-stremio', 'tv', 'Stremio', true) +
    tabBtn('nuvio', 'pn-nuvio', 'play', 'Nuvio', false) +
    tabBtn('tv', 'pn-tv', 'monitor', 'TV ou sem o app', false) +
    '</div>' +
    tabPanel('pn-stremio', 'tab-stremio', [
      '<b>Toque em Instalar no Stremio</b> e confirme no app.',
      'Se não abrir, copie o link acima e cole em <b>Addons › Add addon</b>.',
      'Abra o addon na tela inicial.',
    ], false) +
    tabPanel('pn-nuvio', 'tab-nuvio', [
      'Copie o link acima.',
      'Abra <b>Addons › Instalar por URL</b> e cole o link.',
      'Confirme a instalação.',
    ], true) +
    tabPanel('pn-tv', 'tab-tv', [
      'Instale o addon no celular ou no computador.',
      'Use a mesma conta do Stremio na TV.',
      'O addon aparece disponível na TV.',
    ], true);

  const tabsJS = String.raw`
var tabs=Array.prototype.slice.call(document.querySelectorAll('[role="tab"]'));
function pickTab(t){tabs.forEach(function(x){var on=x===t;x.setAttribute("aria-selected",on?"true":"false");x.tabIndex=on?0:-1;var p=document.getElementById(x.getAttribute("aria-controls"));if(p)p.hidden=!on;});}
tabs.forEach(function(t,i){
 t.addEventListener("click",function(){pickTab(t)});
 t.addEventListener("keydown",function(e){var d=e.key==="ArrowRight"?1:(e.key==="ArrowLeft"?-1:0);if(!d)return;e.preventDefault();var n=tabs[(i+d+tabs.length)%tabs.length];n.focus();pickTab(n);});
});
`;

  return head('King Cine — Filmes, séries e TV ao vivo') + topbar(version) + '<div class="wrap">\n' +
    '<section class="hero"><h1>Seu cinema, <span>do seu jeito.</span></h1>' +
    '<p class="lede">Filmes e séries dublados e legendados, TV ao vivo e qualidade até 4K — ' +
    'direto no Stremio e no Nuvio, sem depender de torrent.</p></section>\n' +
    ticket(version, 'Ingresso de instalação', ticketMain,
      'Válido para <b>Stremio</b> e <b>Nuvio</b>', 'Sem conta') +
    statsHTML(stats) +
    '<p class="hint pad">Quer só o que você assiste? Personalize qualidade, áudio, limite de fontes ' +
    'e canais antes de instalar — suas escolhas vão só no link.</p>\n' +
    '<section class="plain" aria-labelledby="como-instalar"><h2 id="como-instalar">Como instalar</h2>' +
    tabs + '</section>\n' +
    '<ul class="feats">' +
    '<li>' + svg('check') + 'Filmes dublados</li>' +
    '<li>' + svg('check') + 'Séries dubladas</li>' +
    '<li>' + svg('check') + 'TV ao vivo</li>' +
    '<li>' + svg('check') + 'Alta qualidade</li></ul>\n' +
    '<p class="note">Dúvidas e novidades no <a class="lnk" href="' + DISCORD_URL + '" target="_blank" rel="noopener">Discord do King Cine</a>.</p>\n' +
    '</div>\n' +
    '<nav class="sticky" aria-label="Ações"><div class="stickyin">' +
    '<a class="btn btn-gold" href="' + esc(install) + '">' + svg('crown') + 'Instalar no Stremio</a>' +
    '<a class="btn btn-ghost" href="/configure">' + svg('sliders') + '<span>Personalizar</span></a>' +
    '</div></nav>\n' +
    '<script>\n' + COPY_JS + tabsJS + '</script>\n</body>\n</html>\n';
}

// categorias: [{ slug, rotulo }]; initial: config parseada;
// estados: { uf: nome }; stats: ver statsHTML.
function configureHTML(baseUrl, categorias, version, initial, estados, stats) {
  const cfg = initial || {};
  const on = (list, v) => !list || list.includes(v);

  const chip = (group, v, label, sub, active) =>
    '<button type="button" class="chip' + (active ? ' on' : '') + '" data-group="' + group +
    '" data-value="' + esc(v) + '" aria-pressed="' + (active ? 'true' : 'false') + '">' +
    '<span class="ct">' + label + (sub ? '<small>' + sub + '</small>' : '') + '</span></button>';

  const preset = (id, iconName, title, sub) =>
    '<button type="button" class="preset" data-preset="' + id + '" aria-pressed="false">' +
    '<span class="pi">' + svg(iconName) + '</span>' +
    '<span><b>' + title + '</b><small>' + sub + '</small></span></button>';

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
  // "King Cine TV — " se repete em todos; na tela fica so a categoria.
  const catLabel = (rotulo) => {
    const s = String(rotulo || '').replace(/^\s*King Cine TV\s*[—–-]\s*/, '').trim();
    return s || String(rotulo || '');
  };
  const cats = (categorias || []).map((c) =>
    '<label class="cat"><span>' + esc(catLabel(c.rotulo)) + '</span>' +
    '<input type="checkbox" class="tvcat" value="' + esc(c.slug) + '"' +
    (catOn(c.slug) ? ' checked' : '') + '></label>'
  ).join('');

  const ufOptions = '<option value="">Não escolher</option>' +
    Object.entries(estados || {}).map(([uf, nome]) =>
      '<option value="' + uf + '"' + (cfg.uf === uf ? ' selected' : '') +
      '>' + esc(nome) + ' (' + uf.toUpperCase() + ')</option>').join('');

  const acc = (iconName, titulo, valueId, body, open) =>
    '<details class="acc"' + (open ? ' open' : '') + '><summary>' +
    '<span class="si">' + svg(iconName) + '</span>' +
    '<span class="st"><b>' + titulo + '</b><span class="sv" id="' + valueId + '"></span></span>' +
    '<span class="chev">' + svg('chevron') + '</span></summary>' +
    '<div class="body">' + body + '</div></details>\n';

  const switchRow = (id, titulo, hint, checked) =>
    '<div class="row"><div><strong>' + titulo + '</strong>' +
    '<p class="hint">' + hint + '</p></div><span class="switch">' +
    '<input type="checkbox" id="' + id + '"' + (checked ? ' checked' : '') +
    '><span class="track"></span></span></div>';

  const limitInit = String(cfg.limit != null ? cfg.limit : '0');
  const priorityInit = cfg.priority || 'dublado';
  const cardInit = cfg.card || 'padrao';

  const presetsSection =
    '<section class="presetswrap" aria-labelledby="atalhos">' +
    '<h2 id="atalhos" class="small-h">Atalhos</h2>' +
    '<p class="hint">Um toque ajusta qualidade, quantidade e áudio.</p>' +
    '<div class="presets" role="group" aria-label="Atalhos">' +
    preset('equilibrado', 'bolt', 'Equilibrado', 'Full HD · até 6 fontes') +
    preset('alta', 'sparkles', 'Alta qualidade', '4K e Full HD · sem limite') +
    preset('tudo', 'grid', 'Mostrar tudo', 'Todas as qualidades e áudios') +
    '</div></section>\n';

  const bodyQualidade =
    '<div class="chips">' +
    chip('qualities', '4k', '4K', '2160p', on(cfg.qualities, '4k')) +
    chip('qualities', '1080p', '1080p', 'Full HD', on(cfg.qualities, '1080p')) +
    chip('qualities', '720p', '720p', 'HD', on(cfg.qualities, '720p')) +
    chip('qualities', '480p', '480p', 'SD', on(cfg.qualities, '480p')) +
    chip('qualities', 'sem', 'Sem qualidade', 'fonte não declara', on(cfg.qualities, 'sem')) +
    '</div>' +
    switchRow('fallback', 'Se não houver na qualidade escolhida, mostrar as outras',
      'Ligado: nunca fica sem opção havendo fonte.', cfg.fallback !== false);

  const bodyResultados =
    '<div class="chips">' +
    chip('limit', '3', '3', 'Rápido', limitInit === '3') +
    chip('limit', '6', '6', 'Equilibrado', limitInit === '6') +
    chip('limit', '12', '12', 'Completo', limitInit === '12') +
    chip('limit', '0', '∞', 'Sem limite', limitInit === '0') +
    '</div>';

  const bodyAudio =
    '<div class="chips">' +
    chip('audio', 'dublado', 'Dublado', '', on(cfg.audios, 'dublado')) +
    chip('audio', 'dual', 'Dual Áudio', '', on(cfg.audios, 'dual')) +
    chip('audio', 'legendado', 'Legendado', '', on(cfg.audios, 'legendado')) +
    chip('audio', 'original', 'Original', '', on(cfg.audios, 'original')) +
    '</div>' +
    '<p class="sub-l">Prioridade na lista</p>' +
    '<div class="chips">' +
    chip('priority', 'dublado', 'Dublado primeiro', '', priorityInit === 'dublado') +
    chip('priority', 'legendado', 'Legendado primeiro', '', priorityInit === 'legendado') +
    '</div>';

  const bodyCatalogos =
    '<div class="cats" id="cats">' + cats + '</div>' +
    '<div class="catbtns"><button type="button" class="mini" id="catsOff">Desativar todos</button>' +
    '<button type="button" class="mini" id="catsOn">Reativar todos</button></div>' +
    '<div class="field"><label class="field-l" for="uf">Meu estado</label>' +
    '<p class="hint">Cria a fileira extra “Canais do meu estado” com canais cujo nome cita o estado ou a UF. ' +
    'Com todos os catálogos desligados, ela desliga junto.</p>' +
    '<select id="uf" aria-label="Meu estado">' + ufOptions + '</select></div>';

  const bodyCartao =
    '<div class="chips">' +
    chip('card', 'compacto', 'Compacto', 'áudio + servidor', cardInit === 'compacto') +
    chip('card', 'padrao', 'Padrão', 'título, áudio e servidor', cardInit === 'padrao') +
    chip('card', 'detalhado', 'Detalhado', 'padrão + qualidade', cardInit === 'detalhado') +
    '</div>' +
    '<div class="preview" aria-label="Prévia do cartão"><p class="pv-k">Prévia na lista do Stremio</p>' +
    '<div class="pv"><span class="pvi">' + svg('film') + '</span><div class="pvt">' +
    '<b id="pvTitle">Filme dublado — Fonte 01</b>' +
    '<div class="pvs"><span>' + svg('volume') + 'Dublado</span><span>Servidor A</span>' +
    '<span id="pvQual">4K · 2160p</span></div></div></div></div>';

  const ticketMain =
    '<div class="summary" id="summary"></div>' +
    '<label class="tk-label" for="manifestUrl">Link do addon (manifest.json)</label>' +
    '<div class="linkrow"><input id="manifestUrl" type="text" readonly>' +
    '<button type="button" class="btn-copy" id="copy">' + svg('copy') + '<span>Copiar</span></button></div>' +
    '<div class="copied" id="copied">' + svg('check') + 'Link copiado!</div>' +
    '<p class="hint">Mudou de ideia? Volte aqui, escolha de novo e reinstale, ' +
    'ou use a engrenagem Configurar do addon.</p>';

  const single = 'var single={limit:' + JSON.stringify(limitInit) +
    ',priority:' + JSON.stringify(priorityInit) + ',card:' + JSON.stringify(cardInit) + '};\n';

  const CLIENT = String.raw`
var CARDLABEL={compacto:"Compacto",padrao:"Padrão",detalhado:"Detalhado"};
var AUDIOLABEL={dublado:"Dublado",dual:"Dual",legendado:"Legendado",original:"Original"};
function selected(g){var o=[];document.querySelectorAll('.chip[data-group="'+g+'"].on').forEach(function(b){o.push(b.dataset.value)});return o;}
function all(g){return document.querySelectorAll('.chip[data-group="'+g+'"]').length;}
function setChips(g,vals){document.querySelectorAll('.chip[data-group="'+g+'"]').forEach(function(b){var on=vals.indexOf(b.dataset.value)>=0;b.classList.toggle("on",on);b.setAttribute("aria-pressed",on?"true":"false");});}
function build(){
 var parts=[],resumo=[];
 var q=selected("qualities");
 if(q.length&&q.length<all("qualities"))parts.push("qualities="+q.join(","));
 var qtxt=q.length===all("qualities")?"Todas":(q.length?q.join(", ").toUpperCase():"Nenhuma");
 resumo.push(["Qualidade",qtxt]);
 var el=document.getElementById("vQuality");if(el)el.textContent=qtxt;
 var a=selected("audio");
 if(a.length&&a.length<all("audio"))parts.push("audio="+a.join(","));
 var atxt=a.length===all("audio")?"Todos":(a.length?a.map(function(x){return AUDIOLABEL[x]||x}).join(", "):"Nenhum");
 resumo.push(["Áudio",atxt]);
 el=document.getElementById("vAudio");if(el)el.textContent=atxt+(single.priority==="legendado"?" · Legendado primeiro":" · Dublado primeiro");
 var fb=document.getElementById("fallback").checked;
 if(!fb)parts.push("fallback=0");
 resumo.push(["Fallback",fb?"Ligado":"Desligado"]);
 if(single.limit!=="0")parts.push("limit="+single.limit);
 resumo.push(["Fontes por título",single.limit==="0"?"Sem limite":single.limit]);
 el=document.getElementById("vResults");if(el)el.textContent=single.limit==="0"?"Sem limite":single.limit+" por título";
 if(single.priority==="legendado")parts.push("priority=legendado");
 resumo.push(["Prioridade",single.priority==="legendado"?"Legendado":"Dublado"]);
 if(single.card!=="padrao")parts.push("card="+single.card);
 resumo.push(["Cartão",CARDLABEL[single.card]||single.card]);
 el=document.getElementById("vCard");if(el)el.textContent=CARDLABEL[single.card]||single.card;
 var cats=document.querySelectorAll(".tvcat"),on=[];
 cats.forEach(function(c){if(c.checked)on.push(c.value)});
 if(!on.length)parts.push("rows=0");
 else if(on.length<cats.length)parts.push("rows="+on.join(","));
 var catTxt=!on.length?"Só streams":on.length===cats.length?"Todas as "+cats.length+" fileiras":on.length+" de "+cats.length+" fileiras";
 resumo.push(["Catálogos",!on.length?"Nenhum — só streams":on.length===cats.length?"Todas as "+cats.length+" fileiras":on.length+" de "+cats.length+" fileiras"]);
 var ufSel=document.getElementById("uf");ufSel.disabled=!on.length;
 var uf=ufSel.value;
 if(uf&&on.length)parts.push("uf="+uf);
 if(uf)catTxt+=" · "+uf.toUpperCase();
 el=document.getElementById("vCats");if(el)el.textContent=catTxt;
 resumo.push(["Meu estado",uf?(on.length?uf.toUpperCase():uf.toUpperCase()+" (desligado com os catálogos)"):"—"]);
 var cfgUrl=parts.join("|");
 var url=BASE+(cfgUrl?"/"+encodeURIComponent(cfgUrl):"")+"/manifest.json";
 document.getElementById("manifestUrl").value=url;
 document.getElementById("install").href="stremio://"+url.replace(/^https?:\/\//,"");
 document.getElementById("summary").innerHTML=resumo.map(function(r){return "<span>"+r[0]+"</span><b>"+r[1]+"</b>"}).join("");
 var qk=q.slice().sort().join(","),active="";
 if(qk==="1080p,720p"&&single.limit==="6")active="equilibrado";
 else if(qk==="1080p,4k"&&single.limit==="0")active="alta";
 else if(qk==="1080p,480p,4k,720p,sem"&&a.length===all("audio")&&single.limit==="0")active="tudo";
 document.querySelectorAll(".preset").forEach(function(b){var m=b.dataset.preset===active;b.classList.toggle("on",m);b.setAttribute("aria-pressed",m?"true":"false");});
 var pvT=document.getElementById("pvTitle"),pvQ=document.getElementById("pvQual");
 if(pvT)pvT.style.display=single.card==="compacto"?"none":"block";
 if(pvQ)pvQ.style.display=single.card==="detalhado"?"block":"none";
}
document.querySelectorAll(".chip[data-group]").forEach(function(b){b.addEventListener("click",function(){var g=b.dataset.group;if(single.hasOwnProperty(g)){single[g]=b.dataset.value;setChips(g,[b.dataset.value]);}else{b.classList.toggle("on");b.setAttribute("aria-pressed",b.classList.contains("on")?"true":"false");}build();});});
document.querySelectorAll(".preset").forEach(function(b){b.addEventListener("click",function(){var p=b.dataset.preset;if(p==="equilibrado"){setChips("qualities",["1080p","720p"]);single.limit="6";setChips("limit",["6"]);}else if(p==="alta"){setChips("qualities",["4k","1080p"]);single.limit="0";setChips("limit",["0"]);}else{setChips("qualities",["4k","1080p","720p","480p","sem"]);setChips("audio",["dublado","dual","legendado","original"]);single.limit="0";setChips("limit",["0"]);}build();});});
document.querySelectorAll("input,select").forEach(function(i){i.addEventListener("change",build)});
function setCats(v){document.querySelectorAll(".tvcat").forEach(function(c){c.checked=v});build();}
document.getElementById("catsOff").addEventListener("click",function(){setCats(false)});
document.getElementById("catsOn").addEventListener("click",function(){setCats(true)});
document.getElementById("copy").addEventListener("click",function(){copyText("manifestUrl","copied")});
document.getElementById("copy2").addEventListener("click",function(){copyText("manifestUrl","copied")});
build();
`;

  return head('King Cine — Personalizar instalação') + topbar(version) + '<div class="wrap">\n' +
    '<section class="hero compact"><h1>Personalize<span>.</span></h1>' +
    '<p class="lede">Escolha o que aparece no seu addon. O link muda na hora — ' +
    'sem conta, sem cadastro: suas escolhas vão só no link.</p></section>\n' +
    presetsSection +
    acc('sliders', 'Qualidade do vídeo', 'vQuality', bodyQualidade, true) +
    acc('list', 'Resultados', 'vResults', bodyResultados, false) +
    acc('volume', 'Áudio', 'vAudio', bodyAudio, false) +
    acc('tv', 'Catálogos', 'vCats', bodyCatalogos, false) +
    acc('layout', 'Estilo do cartão', 'vCard', bodyCartao, false) +
    ticket(version, 'Seu link de instalação', ticketMain,
      'Suas escolhas vão só no link', 'Stremio · Nuvio') +
    '<section class="plain" aria-labelledby="como-instalar"><h2 id="como-instalar">Como instalar</h2>' +
    '<ol class="steps">' +
    '<li><b>Stremio:</b> toque em Instalar e confirme. Se não abrir, copie o link em Addons › Add addon.</li>' +
    '<li><b>Nuvio:</b> copie o link e adicione em Addons › Instalar por URL.</li>' +
    '<li><b>TV ou sem o app:</b> instale pelo celular/PC na mesma conta; aparece na TV.</li>' +
    '</ol></section>\n' +
    '<p class="note">Suas escolhas vão só no link — sem conta, sem cadastro. ' +
    'O link padrão continua funcionando. King Cine v' + esc(version) + ' · ' +
    '<a class="lnk" href="' + DISCORD_URL + '" target="_blank" rel="noopener">Discord</a></p>\n' +
    '</div>\n' +
    '<nav class="sticky" aria-label="Ações"><div class="stickyin">' +
    '<a class="btn btn-gold" id="install" href="#">' + svg('crown') + 'Instalar no Stremio</a>' +
    '<button type="button" class="btn btn-ghost" id="copy2">' + svg('copy') + '<span>Copiar link</span></button>' +
    '</div></nav>\n' +
    '<script>\nvar BASE=' + JSON.stringify(baseUrl) + ';\n' + COPY_JS + single + CLIENT + '</script>\n</body>\n</html>\n';
}

// Pagina "Transmissao Protegida" (v0.9.136, lote 1 do
// redirecionador assinado): navegador que abre um link /go ve
// esta pagina em vez do redirect. Mesma identidade da
// landing/configure, sem nome/host da fonte e sem titulo do
// conteudo. Token invalido/expirado ve a mesma pagina (nao
// confirma se o token existiu).
function protectedHTML(version) {
  return head('King Cine — Transmissão Protegida') + topbar(version) + '<div class="wrap">\n' +
    '<main class="protect"><div class="protect-in">' +
    '<span class="shield">' + svg('shield') + '</span>' +
    '<h1>Transmissão <span>Protegida</span></h1>' +
    '<p class="lede">Este link é temporário e só funciona dentro do addon. ' +
    'Use o addon no <b>Stremio</b> ou no <b>Nuvio</b> para assistir.</p>' +
    '<p class="lede">Se o link expirou, abra o título de novo no addon para gerar um link novo.</p>' +
    '<a class="btn btn-gold" href="' + DISCORD_URL + '" target="_blank" rel="noopener">' +
    svg('message') + 'Entrar no Discord</a>' +
    '</div></main>\n' +
    '<p class="note">King Cine</p>\n' +
    '</div>\n</body>\n</html>\n';
}

module.exports = { configureHTML, landingHTML, protectedHTML, DISCORD_URL };
