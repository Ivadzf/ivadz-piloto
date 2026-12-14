const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const BASE='https://novelascdn.link';
async function req(url,opts={}){const c=new AbortController();const t=setTimeout(()=>c.abort(),12000);try{const r=await fetch(url,{signal:c.signal,headers:{'User-Agent':UA,...(opts.headers||{})},method:opts.method||'GET',body:opts.body});return{status:r.status,text:await r.text(),headers:r.headers};}finally{clearTimeout(t);}}
function base62(n,a){return(n<a?'':base62(Math.floor(n/a),a))+((n%a)>35?String.fromCharCode((n%a)+29):(n%a).toString(36));}
function unpack(p,a,count,dict){let c=count;while(c--){if(dict[c])p=p.replace(new RegExp('\\b'+base62(c,a)+'\\b','g'),()=>dict[c]);}return p;}
function masterPath(html,url){const m=html.match(/eval\(function\(p,a,c,k,e,d\)\{[\s\S]*?\}\('((?:[^'\\]|\\.)*)',(\d+),(\d+),'((?:[^'\\]|\\.)*)'\.split\('\|'\),0,\{\}\)\)/);if(m){try{const u=unpack(m[1],+m[2],+m[3],m[4].split('|')).replace(/\\+\//g,'/').replace(/\\/g,'');const v=u.match(/"videoUrl"\s*:\s*"([^"]+)"/);if(v)return v[1];}catch(e){}}try{const d=new URL(url).searchParams.get('data');if(d)return '/hls/'+d+'/master.txt';}catch(e){}return null;}
async function statusOnly(url,headers){const c=new AbortController();const t=setTimeout(()=>c.abort(),12000);try{const r=await fetch(url,{signal:c.signal,headers:{'User-Agent':UA,...headers}});const st=r.status;try{await r.body.cancel();}catch(e){}return st;}finally{clearTimeout(t);}}
async function chain(tmdb,s,e){
 const pageUrl=`${BASE}/serie/${tmdb}/${s}/${e}`;
 const page=await req(pageUrl,{headers:{Referer:BASE+'/'}});
 if(page.status!==200)return{stage:'page',status:page.status};
 const cid=page.text.match(/episodeOption active"[^>]*data-contentid="(\d+)"/)?.[1]||page.text.match(/data-contentid="(\d+)"/)?.[1];
 if(!cid)return{stage:'contentid',status:200};
 const sh={'Content-Type':'application/json',Referer:pageUrl,Origin:BASE,'X-Requested-With':'XMLHttpRequest',Accept:'application/json, text/javascript, */*; q=0.01'};
 const opt=await req(BASE+'/api/options',{method:'POST',headers:sh,body:JSON.stringify({content_id:+cid,content_type:'2'})});
 if(opt.status!==200)return{stage:'options',status:opt.status};
 const options=JSON.parse(opt.text).options||[];
 if(!options.length)return{stage:'options-empty',status:200};
 const o=options[0];
 const pl=await req(BASE+'/api/players',{method:'POST',headers:sh,body:JSON.stringify({content_info:+cid,content_type:'2',video_id:+o.ID})});
 if(pl.status!==200)return{stage:'players',status:pl.status,types:options.map(x=>x.type)};
 const vu=JSON.parse(pl.text).video_url;
 const vp=await req(vu,{headers:{Referer:pageUrl}});
 const redir=vp.text.match(/window\.location\.href\s*=\s*["']([^"']+)["']/)?.[1]||vp.text.match(/location\.replace\(["']([^"']+)["']\)/)?.[1];
 if(!redir)return{stage:'redirect',status:vp.status,types:options.map(x=>x.type)};
 const pp=await req(redir,{headers:{Referer:vu}});
 const mp=masterPath(pp.text,redir);
 if(!mp)return{stage:'masterpath',status:pp.status};
 const masterUrl=new URL((mp.startsWith('http')?mp:new URL(redir).origin+mp).replace(/\\/g,'/')).href;
 const master=await req(masterUrl,{headers:{Referer:redir}});
 let res=null,segStatus=null,segNoRef=null;
 if(master.status===200&&master.text.startsWith('#EXTM3U')){
   res=master.text.match(/RESOLUTION=(\d+x\d+)/)?.[1]||null;
   // variant -> segment
   let pl2=master.text, base=masterUrl;
   const variant=pl2.split('\n').find(l=>l.trim()&&!l.startsWith('#'));
   if(variant&&!/#EXTINF/.test(pl2)){const vu2=new URL(variant.trim(),base).href;const v=await req(vu2,{headers:{Referer:redir}});pl2=v.text;base=vu2;}
   const seg=pl2.split('\n').find(l=>l.trim()&&!l.startsWith('#'));
   if(seg){const su=new URL(seg.trim(),base).href;
     segStatus=await statusOnly(su,{Referer:redir,Range:'bytes=0-0'});
     segNoRef=await statusOnly(su,{Range:'bytes=0-0'});}
 }
 return{stage:'ok',types:options.map(x=>x.type),master:master.status,res,seg:segStatus,segNoRef,playerHost:new URL(redir).host};
}

async function handler(req,res){
 const out={};
 for(const [name,tmdb,s,e] of [['velhoChico',84580,1,2],['avenidaBrasil',45815,1,50]]){
  try{out[name]=await chain(tmdb,s,e);}catch(err){out[name]={erro:String(err&&err.message||err)};}
 }
 res.setHeader('Content-Type','application/json');res.end(JSON.stringify(out));
}
module.exports={handler};
