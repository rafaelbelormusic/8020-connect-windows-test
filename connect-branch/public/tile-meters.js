// UX177: every audio source of a participant has its own name, level, volume and
// mute in one strip directly below that participant's picture. The strip takes its
// own space: it never covers the video, and there is no second place for volume.
import {decorateVolumeFader} from './volume-fader.js';
import {mountSourceSendControl} from './source-send-control.js';
import {setControlIcon} from './control-icons.js';
export function peakToFraction(peak){
 if(!(peak>0))return 0;
 const db=20*Math.log10(peak);
 return Math.max(0,Math.min(1,(db+60)/60));
}
// The strips refresh ten times a second (app.js). Only values that changed are written: every
// unchanged style, data or ARIA write still costs style work and, with an assistive or remote
// tool attached, an accessibility tree update (efficiency review 5.12.2026).
const put=(target,key,value)=>{if(target[key]!==value)target[key]=value;};
// A slider shows the source's level unless the user holds it; compared with the live element,
// because input, clamping and rounding change its value behind our back.
function showValue(row,gain,db){
 if(!Number.isFinite(db)||row.shownDb===db&&gain.value===row.shownValue)return false;
 gain.value=db;row.shownDb=db;row.shownValue=gain.value;return true;
}
export function mountTileMeters({root,sourcesFor,listenFor=()=>null,document:doc=root.ownerDocument,onError=()=>{},decorate=decorateVolumeFader,icon=setControlIcon,send=mountSourceSendControl}){
 const panels=new WeakMap(),shown=new Set();
 // Drag-to-reorder, video menus and double-click layouts belong to the picture.
 const own=event=>event.stopPropagation();
 function panelFor(card){
  let panel=panels.get(card);
  if(!panel||panel.parentElement!==card){panel=doc.createElement('div');panel.className='tile-meters';panel.rows=new Map();for(const type of ['pointerdown','click','dblclick'])panel.addEventListener?.(type,own);card.append(panel);panels.set(card,panel);}
  return panel;
 }
 function rowFor(panel,id){
  let row=panel.rows.get(id);
  if(!row){
   row=doc.createElement('div');row.className='tile-meter';
   const label=doc.createElement('span');label.className='tile-meter-name';
   const bar=doc.createElement('span');bar.className='tile-meter-bar';
   const fill=doc.createElement('span');fill.className='tile-meter-fill';fill.setAttribute('aria-hidden','true');bar.append(fill);
   row.append(label,bar);row.label=label;row.fill=fill;row.bar=bar;row.level=0;
   panel.append(row);panel.rows.set(id,row);
  }
  return row;
 }
 function controls(row,get){
  const source=get();
  if(source.gain&&!row.gain){
   const gain=doc.createElement('input');gain.type='range';gain.min=-60;gain.max=20;gain.step=1;
   row.bar.append(gain);row.gain=gain;row.fader=decorate(gain,{document:doc});
   gain.oninput=()=>{const now=row.get();if(!now?.gain||now.allowed===false)return;try{now.gain(Number(gain.value));}catch(error){onError(error);}};
  }
  if(source.mute&&!row.mute){
   const mute=doc.createElement('button');mute.type='button';mute.className='secondary icon-control tile-meter-mute';
   row.prepend(mute);row.mute=mute;
   mute.onclick=()=>{const now=row.get();if(!now?.mute||(now.muteAllowed??now.allowed)===false)return;try{now.mute();}catch(error){onError(error);}};
  }
  if(source.send&&!row.sendControl){
   const box=doc.createElement('div');row.prepend(box);
   row.sendControl=send({root:box,document:doc,name:source.name,caption:source.sendCaption??'OUT',get:()=>row.get()?.send,error:message=>{if(message)onError(Error(message));}});
  }
  if(row.gain){
   put(row.gain,'hidden',!source.gain);const disabled=!source.gain||source.allowed===false;if(row.gain.disabled!==disabled)row.gain.disabled=disabled;
   const name='Lautstärke '+source.name;if(row.gainName!==name){row.gain.setAttribute('aria-label',name);row.gainName=name;}
   if(doc.activeElement!==row.gain&&showValue(row,row.gain,source.db))row.fader?.refresh?.();
  }
  if(row.mute){
   const disabled=!source.mute||(source.muteAllowed??source.allowed)===false;if(row.mute.disabled!==disabled)row.mute.disabled=disabled;
   const muted=source.controlMuted??source.muted,key=muted+source.name;
   if(row.muteKey!==key){icon(row.mute,'speaker',(muted?'Ton einschalten: ':'Stummschalten: ')+source.name,{off:muted});row.mute.setAttribute('aria-pressed',String(!!muted));row.muteKey=key;}
  }
  row.sendControl?.refresh();
  row.classList?.toggle?.('has-controls',!!(row.gain||row.mute));
 }
 return{shows:id=>shown.has(String(id)),refresh(){
  shown.clear();const members=new Set();
  for(const card of root.querySelectorAll?.(':scope > .video-card')??[]){
   const member=card.dataset?.member;if(!member)continue;
   // Several pictures of one person: one strip, below the first visible picture.
   const visible=!card.hidden&&!card.classList?.contains?.('video-collapsed'),first=visible&&!members.has(member);if(visible)members.add(member);
   const list=first?sourcesFor(member,card)??[]:[],panel=panelFor(card),seen=new Set();
   put(panel,'hidden',!list.length);
   for(const source of list){
    const id=String(source.id);seen.add(id);shown.add(id);const row=rowFor(panel,id);
    row.get=()=>sourcesFor(member,card)?.find(item=>String(item.id)===id);
    const silent=source.muted||source.unavailable,overloaded=!silent&&source.inputOverload===true;
    const text=source.caption?source.caption+' · '+source.name:source.name,title=overloaded?text+' · Gain am Schüler-Gerät zu hoch':text;
    if(row.label.textContent!==text)row.label.textContent=text;
    if(row.label.title!==title)row.label.title=title;
    put(row.dataset,'state',source.unavailable?'unavailable':source.muted?'muted':overloaded?'overload':'live');
    // Short visual hold keeps speech peaks readable without inventing level.
    row.level=silent?0:Math.max(peakToFraction(source.peak),row.level*.82);
    // Cached on the row: a browser reads '0.0%' back as '0%'.
    const width=(row.level*100).toFixed(1)+'%';if(row.meterWidth!==width){row.fill.style.width=width;row.meterWidth=width;}
    put(row.bar.dataset,'zone',overloaded||row.level>=.95?'clip':row.level>=.8?'hot':'ok');
    const aria=source.name+(source.unavailable?' · nicht verfügbar':source.muted?' · stumm':overloaded?' · Gain am Schüler-Gerät zu hoch':'');if(row.aria!==aria){row.setAttribute('aria-label',aria);row.aria=aria;}
    if(source.gain||source.mute||source.send||row.gain||row.mute)controls(row,()=>source);
   }
   for(const [id,row]of panel.rows)if(!seen.has(id)){row.sendControl?.dispose?.();row.remove?.();panel.rows.delete(id);}
   // "My Volume": how loud this one participant hears me. One row per person, after their sources.
   const listen=first&&list.length?listenFor(member):null;
   if(listen&&!panel.listenRow){const row=doc.createElement('div');row.className='tile-meter has-controls tile-meter-listen';const label=doc.createElement('span');label.className='tile-meter-name';label.textContent='Me To Guest';const bar=doc.createElement('span');bar.className='tile-meter-bar';const gain=doc.createElement('input');gain.type='range';gain.min=-60;gain.max=20;gain.step=1;gain.setAttribute('aria-label','Me To Guest · so laut hört mich nur dieser Gast');bar.append(gain);row.append(label,bar);panel.append(row);panel.listenRow=row;row.gain=gain;row.fader=decorate(gain,{document:doc});gain.oninput=()=>{const now=listenFor(member);if(!now)return;try{now.set(Number(gain.value));}catch(error){onError(error);}};}
   if(panel.listenRow){put(panel.listenRow,'hidden',!listen);if(listen&&doc.activeElement!==panel.listenRow.gain&&showValue(panel.listenRow,panel.listenRow.gain,listen.db))panel.listenRow.fader?.refresh?.();}
  }
 }};
}
