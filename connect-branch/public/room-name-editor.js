import {normalizeRoomName} from './room-name.js';
export function mountRoomNameEditor({title,status,current,allowed,save,changed}){
 let busy=false,original=title.textContent;
 const refresh=()=>{title.contentEditable=allowed()&&!busy?'plaintext-only':'false';title.setAttribute('aria-label',allowed()?'Raumname bearbeiten':'Raumname');title.title=allowed()?'Direkt ändern und mit Enter speichern. Escape verwirft die Änderung.':'';};
 const commit=async()=>{
  if(busy||!allowed())return;const previous=current()??null;let name;
  try{name=normalizeRoomName(title.textContent);}catch(error){status.textContent=error.message;title.textContent=previous??original;return;}
  if(name===previous){title.textContent=name;return;}
  busy=true;refresh();status.textContent='Raumname wird gespeichert …';
  try{const result=await save({name,previous});if(!allowed())return;changed(result);original=title.textContent;status.textContent='Raumname gespeichert. Der Namenslink ist aktualisiert; bisherige Links und die feste Raum-ID bleiben gültig.';}
  catch(error){title.textContent=current()??previous??'';status.textContent='Raumname nicht gespeichert: '+error.message;}
  finally{busy=false;refresh();}
 };
 title.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();void commit();}else if(event.key==='Escape'){event.preventDefault();title.textContent=current()??original;original=title.textContent;status.textContent='Änderung verworfen.';title.blur();}});
 title.addEventListener('focus',()=>{original=title.textContent;});title.addEventListener('blur',()=>{if(title.textContent!==original)void commit();});refresh();return {refresh};
}
