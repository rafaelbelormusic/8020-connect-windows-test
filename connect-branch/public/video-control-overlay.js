import {mountParticipantModeChoice} from './participant-mode-choice.js';
import {showOverlay} from './overlay-fade.js';
import {mountSourceSendControl} from './source-send-control.js';
import {setControlIcon} from './control-icons.js';
import {decorateVolumeFader} from './volume-fader.js';

export class OverlayVisibility {
 constructor({changed,schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id),milliseconds=5000}){Object.assign(this,{changed,schedule,cancel,milliseconds});this.visible=false;this.locked=false;this.held=new Set();}
 update(){this.cancel(this.timer);this.timer=null;this.changed(this.visible);if(this.visible&&!this.locked&&!this.held.size)this.timer=this.schedule(()=>this.set(false),this.milliseconds);}
 set(visible){this.visible=visible;if(!visible)for(const key of this.held)if(key.startsWith('hover:'))this.held.delete(key);this.update();}
 toggle(){if(this.locked){this.interact();return;}this.set(!this.visible);}
 interact(){if(this.visible)this.update();}
 hold(key,active){if(active===this.held.has(key))return;active?this.held.add(key):this.held.delete(key);this.update();}
 lock(locked){this.locked=locked;if(locked)this.visible=true;this.update();}
 close(){this.cancel(this.timer);this.timer=null;this.held.clear();this.visible=false;this.changed(false);}
}

export function holdOverlayOnHover(visibility,nodes){
 const cleanups=nodes.filter(Boolean).map((node,index)=>{const key='hover:'+index;
  const enter=event=>{if(event.pointerType!=='touch'&&visibility.visible)visibility.hold(key,true);};
  const leave=()=>visibility.hold(key,false);
  node.addEventListener('pointerenter',enter);node.addEventListener('pointerleave',leave);node.addEventListener('pointercancel',leave);
  return()=>{node.removeEventListener('pointerenter',enter);node.removeEventListener('pointerleave',leave);node.removeEventListener('pointercancel',leave);leave();};
 });return()=>cleanups.forEach(cleanup=>cleanup());
}

// This component owns presentation and timers only. Every action resolves its
// current participant/source again through the caller's live descriptor.
export function mountVideoControlOverlays({views,onError,document:doc=document,schedule,cancel}){
 const entries=new Map();let locked=false,disposed=false;
 const controlsFor=view=>{const presented=view?.presentation?.();return[...(presented?[{id:'fullscreen',icon:'fullscreen',label:'Vollbild',disabled:presented.canPresent?.()===false,run:()=>presented.presentFullscreen()},{id:'pip',icon:'pip',label:'Bild-in-Bild',disabled:presented.canPresent?.()===false,run:()=>presented.presentPictureInPicture()}]:[]),...(()=>{const hq=presented?.hqAction?.();return hq?[{id:'hq',icon:'hq',label:hq.active?'HQ-Bild aus':'HQ-Bild an (höchste Qualität für mich)',pressed:hq.active,run:()=>presented.hqAction?.()?.run()}]:[];})(),...(view?.controls()??[])];};
 const error=(entry,value)=>{if(onError)onError(value);else entry.status.textContent=value.message;};
 const current=entry=>views().find(view=>view.key===entry.key&&view.card===entry.card&&view.peer===entry.peer);
 function mount(view){
  const panel=doc.createElement('div');panel.className='participant-video-controls';panel.hidden=true;panel.setAttribute('aria-label','Bedienung '+view.name);
  const buttons=doc.createElement('div'),mix=doc.createElement('div'),status=doc.createElement('p');buttons.className='participant-control-buttons';mix.className='participant-control-mix';status.setAttribute('role','alert');panel.append(buttons,mix,status);view.card.append(panel);
  const entry={...view,panel,buttons,mix,status,controls:new Map(),sources:new Map(),busy:new Set()};
  entry.visibility=new OverlayVisibility({changed:visible=>{showOverlay(panel,visible);view.card.classList.toggle('controls-visible',visible);},schedule,cancel});
  entry.releaseHover=holdOverlayOnHover(entry.visibility,[panel]);
  const activity=()=>entry.visibility.interact();panel.addEventListener('pointerdown',activity);panel.addEventListener('keydown',activity);panel.addEventListener('input',activity);
  entry.click=event=>{if(event.target.closest?.('button,input,select,textarea,summary,a,.participant-video-controls,.video-source-menu,.video-heading'))return;entry.visibility.toggle();refreshEntry(entry);};view.card.addEventListener('click',entry.click);
  entry.outside=event=>{if((event.composedPath?.()??[]).includes(view.card)||view.card.contains(event.target))return;for(const detail of panel.querySelectorAll('details[open]'))detail.open=false;entry.visibility.hold('submenu',false);if(!entry.visibility.locked)entry.visibility.set(false);};doc.addEventListener('click',entry.outside);
  entry.visibility.lock(locked);return entry;
 }
 function remove(entry){for(const node of entry.controls.values())node.modeChoice?.dispose();for(const row of entry.sources.values())row.sendControl?.dispose();entry.releaseHover();entry.visibility.close();entry.card.removeEventListener('click',entry.click);doc.removeEventListener('click',entry.outside);entry.panel.remove();}
 function lockAll(value){locked=value;for(const entry of entries.values()){entry.visibility.lock(value);refreshEntry(entry);}}
 function refreshEntry(entry){
  const view=current(entry);if(!view)return;
  if(!entry.visibility.visible&&!entry.visibility.held.has('submenu'))return;
  entry.visibility.hold('submenu',!!entry.card.querySelector('.video-source-menu:not([hidden]),details[open],.volume-number:not([hidden])'));
  if(!entry.visibility.visible)return;
  const controls=[...controlsFor(view).filter(control=>control.id!=='remove-source'),{id:'overlay-lock',icon:'lock',label:locked?'Bedienelemente lösen':'Bedienelemente für alle Gäste fixieren',pressed:locked,run:()=>lockAll(!locked)},...controlsFor(view).filter(control=>control.id==='remove-source')];
  const ids=new Set(controls.map(item=>item.id));for(const [id,b]of entry.controls)if(!ids.has(id)){b.modeChoice?.dispose();b.remove();entry.controls.delete(id);}
  for(const control of controls){if(control.mode){let root=entry.controls.get(control.id);if(!root){root=doc.createElement('div');entry.controls.set(control.id,root);entry.buttons.append(root);root.modeChoice=mountParticipantModeChoice({root,current:()=>controlsFor(current(entry)).find(c=>c.id===control.id)?.mode,hold:value=>entry.visibility.hold('mode',value),error:value=>error(entry,value),document:doc});}root.modeChoice.refresh();continue;}let button=entry.controls.get(control.id);if(!button){button=doc.createElement('button');button.type='button';button.className='secondary icon-control';entry.controls.set(control.id,button);entry.buttons.append(button);button.onclick=async event=>{
    event.stopPropagation();if(entry.busy.has(control.id))return;const latest=current(entry),action=control.id==='overlay-lock'?{run:()=>lockAll(!locked)}:controlsFor(latest).find(item=>item.id===control.id);if(!action||action.disabled)return;
    entry.busy.add(control.id);entry.visibility.hold(control.id,true);entry.status.textContent='';button.disabled=true;button.setAttribute('aria-busy','true');
    try{await action.run(event);}catch(error){if(current(entry)){if(onError)onError(error);else entry.status.textContent=error.message;}}finally{entry.busy.delete(control.id);entry.visibility.hold(control.id,false);button.setAttribute('aria-busy','false');refreshEntry(entry);}
   };}
   const signature=JSON.stringify([control.icon,control.label,!!control.off,control.pressed]);if(button.dataset.state!==signature){setControlIcon(button,control.icon,control.label,{off:control.off});button.dataset.state=signature;if(control.pressed===undefined)button.removeAttribute('aria-pressed');else button.setAttribute('aria-pressed',String(control.pressed));}
   if(control.id==='remove-source'&&[...entry.buttons.children].at(-1)!==button)entry.buttons.append(button);if(control.workspacePane)button.dataset.workspacePane=control.workspacePane;else delete button.dataset.workspacePane;
   button.classList.toggle('remove-participant',control.icon==='leave');const disabled=!!control.disabled||entry.busy.has(control.id);if(button.disabled!==disabled)button.disabled=disabled;
  }
  const modeRoot=[...entry.controls.values()].find(node=>node.modeChoice),microphone=entry.controls.get('microphone');
  if(modeRoot&&microphone){if(microphone.parentNode!==modeRoot)modeRoot.prepend(microphone);}else if(microphone&&microphone.parentNode!==entry.buttons)entry.buttons.prepend(microphone);
  const sources=view.mix?.()??[],sourceIds=new Set(sources.map(source=>source.id));for(const [id,row]of entry.sources)if(!sourceIds.has(id)){row.sendControl?.dispose();row.root.remove();entry.sources.delete(id);}
  for(const source of sources){let row=entry.sources.get(source.id);if(!row){const root=doc.createElement('div'),name=doc.createElement('span'),meter=doc.createElement('meter'),gain=doc.createElement('input'),mute=doc.createElement('button');root.className='participant-source-row';name.textContent=source.name+' · IN';name.title='IN · Empfangener Mikrofonkanal · '+source.name;meter.min=-60;meter.max=0;meter.setAttribute('aria-label','Pegel '+view.name+' · '+source.name);gain.type='range';gain.min=-60;gain.max=20;gain.step=1;gain.setAttribute('aria-label','IN · Empfangener Mikrofonkanal '+view.name+' · '+source.name);mute.type='button';mute.className='secondary icon-control';root.append(name,meter,gain,mute);const fader=decorateVolumeFader(gain,{document:doc});entry.mix.append(root);row={root,name,meter,gain,mute,fader,peak:0};entry.sources.set(source.id,row);
    gain.oninput=()=>{entry.visibility.interact();const latest=current(entry)?.mix?.().find(item=>item.id===source.id);if(!latest||latest.allowed===false)return;try{latest.gain(Number(gain.value));}catch(value){error(entry,value);}};
    mute.onclick=event=>{event.stopPropagation();entry.visibility.interact();const latest=current(entry)?.mix?.().find(item=>item.id===source.id);if(!latest||(latest.muteAllowed??latest.allowed)===false)return;try{latest.mute();refreshEntry(entry);}catch(value){error(entry,value);}};
   }
   row.root.classList.toggle('has-send',!!source.send);if(source.send&&!row.sendControl){const sendRoot=doc.createElement('div');row.root.append(sendRoot);row.sendControl=mountSourceSendControl({root:sendRoot,document:doc,name:view.name+' · '+source.name,get:()=>current(entry)?.mix?.().find(item=>item.id===source.id)?.send,hold:value=>entry.visibility.hold('send:'+source.id,value),error:message=>error(entry,Error(message))});}row.sendControl?.refresh();
   if(doc.activeElement!==row.gain)row.gain.value=source.db;row.fader.refresh();const disabled=source.allowed===false;if(row.gain.disabled!==disabled)row.gain.disabled=disabled;const muteDisabled=(source.muteAllowed??source.allowed)===false;if(row.mute.disabled!==muteDisabled)row.mute.disabled=muteDisabled;
   if(row.muted!==source.muted){setControlIcon(row.mute,'speaker',(source.muted?'Ton einschalten: ':'Stummschalten: ')+source.name,{off:source.muted});row.mute.setAttribute('aria-pressed',String(source.muted));row.muted=source.muted;}
   row.peak=Math.max(source.peak||0,row.peak*.78);row.meter.value=row.peak>0?Math.max(-60,Math.min(0,20*Math.log10(row.peak))):-60;
  }
 }
 function refresh(){if(disposed)return;const list=views(),keys=new Set(list.map(view=>view.key));for(const [key,entry]of entries)if(!keys.has(key)||!current(entry)){remove(entry);entries.delete(key);}for(const view of list){let entry=entries.get(view.key);if(!entry){entry=mount(view);entries.set(view.key,entry);}refreshEntry(entry);}}
 return{refresh,toggle(card){refresh();const entry=[...entries.values()].find(entry=>entry.card===card);if(!entry)return false;entry.visibility.toggle();refreshEntry(entry);return true;},close(){for(const entry of entries.values())remove(entry);entries.clear();locked=false;},dispose(){this.close();disposed=true;}};
}
