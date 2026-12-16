const fs=require('node:fs'),path=require('node:path');
// Remembers size, position, screen, full screen and zoom of each window, separately for
// every screen setup, so a docked and an undocked Mac each come back as they were left.
const LIMIT=8,round=b=>({x:Math.round(b.x),y:Math.round(b.y),width:Math.round(b.width),height:Math.round(b.height)});
const bounded=b=>b&&['x','y','width','height'].every(k=>Number.isInteger(b[k])&&Math.abs(b[k])<100000)&&b.width>=200&&b.height>=150;
const validEntry=e=>e&&typeof e==='object'&&bounded(e.bounds)&&typeof e.fullScreen==='boolean'&&typeof e.maximized==='boolean';
function signature(displays){return displays.map(d=>[d.bounds.x,d.bounds.y,d.bounds.width,d.bounds.height].join(',')).sort().join(';');}
// Enough of the title bar must be reachable on a connected screen.
function reachable(bounds,displays){return displays.some(d=>{const a=d.workArea,w=Math.min(bounds.x+bounds.width,a.x+a.width)-Math.max(bounds.x,a.x),h=Math.min(bounds.y+bounds.height,a.y+a.height)-Math.max(bounds.y,a.y);return w>=120&&h>=80&&bounds.y>=a.y-2;});}
function fitted(bounds,displays){if(!reachable(bounds,displays))return null;return round(bounds);}
function windowState({file,displays,read=()=>{try{return JSON.parse(fs.readFileSync(file,'utf8'));}catch{return null;}},write=value=>{const temporary=file+'.tmp';fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(temporary,JSON.stringify(value),{mode:0o600});fs.renameSync(temporary,file);},schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id)}){
 const raw=read();let setups=raw?.version===1&&Array.isArray(raw.setups)?raw.setups.filter(s=>typeof s?.screens==='string'&&s.windows&&typeof s.windows==='object').slice(0,LIMIT):[],timer=null;
 const here=()=>signature(displays());
 function get(name){const now=displays(),exact=setups.find(s=>s.screens===here())?.windows[name];for(const entry of [exact,...setups.map(s=>s.windows[name])]){if(!validEntry(entry))continue;const bounds=fitted(entry.bounds,now);if(bounds)return{...entry,bounds};}return null;}
 function flush(){if(timer!==null){cancel(timer);timer=null;try{write({version:1,setups});}catch(error){console.error('Fensterposition:',error.message);}}}
 function set(name,entry){if(!validEntry(entry))return;const screens=here(),old=setups.find(s=>s.screens===screens);setups=[{screens,windows:{...(old?.windows??{}),[name]:entry}},...setups.filter(s=>s!==old)].slice(0,LIMIT);if(timer!==null)cancel(timer);timer=schedule(flush,400);}
 // own(fn): size changes made by the app itself are not a wish of the user.
 function track(window,name,{now=Date.now}={}){
  let quiet=0;const label=()=>typeof name==='function'?name():name;
  // A name function may return null: that window state is not remembered (the compact start window).
  const save=()=>{const name=label();if(!name||window.isDestroyed()||window.isMinimized?.()||now()<quiet)return;const fullScreen=!!window.isFullScreen?.(),maximized=!!window.isMaximized?.(),old=get(name);
   const bounds=round(fullScreen||maximized?(window.getNormalBounds?.()??old?.bounds??window.getBounds()):window.getBounds());set(name,{bounds,fullScreen,maximized});};
  for(const event of ['resize','move','enter-full-screen','leave-full-screen','maximize','unmaximize'])window.on(event,save);
  window.on('close',()=>{save();flush();});
  return{save,own(fn,ms=700){quiet=now()+ms;return fn();}};
 }
 return{get,set,track,flush};
}
module.exports={windowState,signature,reachable};
