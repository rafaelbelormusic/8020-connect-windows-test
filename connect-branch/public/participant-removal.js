import {setControlIcon} from './control-icons.js';

export class ParticipantRemoval {
 constructor({current,target,send,onStatus=()=>{},document:doc=document}){Object.assign(this,{current,target,send,onStatus,doc});this.active=null;}
 cancel(){this.active?.finish(false);}
 confirm(id,event){
  this.cancel();const access=this.current(),person=this.target(id);
  if(access?.role!=='host'||!person||person.role!=='guest'||id===access.id)return Promise.resolve(false);
  const token=access.token,room=access.room;
  const doc=this.doc,view=doc.defaultView,dialog=doc.createElement('dialog'),question=doc.createElement('p'),actions=doc.createElement('div'),yes=doc.createElement('button'),no=doc.createElement('button'),status=doc.createElement('p');
  dialog.className='remove-confirm';dialog.setAttribute('aria-label','Teilnehmer entfernen');question.textContent=person.name+' wirklich entfernen?';actions.className='buttons';yes.type=no.type='button';yes.className='remove-confirm-yes';no.className='secondary';setControlIcon(yes,'leave','Entfernen bestätigen: '+person.name);no.textContent='Abbrechen';status.setAttribute('role','alert');actions.append(yes,no);dialog.append(question,actions,status);
  const anchor=event?.currentTarget?.getBoundingClientRect?.(),point=Number.isFinite(event?.clientX)&&event.clientX>0?{x:event.clientX,y:event.clientY}:{x:anchor?.left??view.innerWidth/2,y:anchor?.bottom??view.innerHeight/2};
  return new Promise(resolve=>{
   const entry={busy:false,finish:value=>{if(this.active!==entry)return;this.active=null;view.removeEventListener('resize',place);if(dialog.open)dialog.close();dialog.remove();resolve(value);}};
   const valid=()=>{const now=this.current(),person=this.target(id);return now?.role==='host'&&now.token===token&&now.room===room&&person?.role==='guest'&&person.id===id;};
   const place=()=>{const viewport=view.visualViewport,w=viewport?.width??view.innerWidth,h=viewport?.height??view.innerHeight,x=viewport?.offsetLeft??0,y=viewport?.offsetTop??0;dialog.style.width=Math.min(320,w-16)+'px';const box=dialog.getBoundingClientRect();dialog.style.left=Math.max(x+8,Math.min(point.x,x+w-box.width-8))+'px';dialog.style.top=Math.max(y+8,Math.min(point.y,y+h-box.height-8))+'px';};
   this.active=entry;no.onclick=()=>entry.finish(false);dialog.addEventListener('cancel',event=>{event.preventDefault();if(!entry.busy)entry.finish(false);});
   dialog.addEventListener('click',event=>{event.stopPropagation();if(event.target!==dialog||entry.busy)return;const box=dialog.getBoundingClientRect();if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)entry.finish(false);});
   yes.onclick=async()=>{if(entry.busy||this.active!==entry)return;if(!valid()){entry.finish(false);this.onStatus('Teilnehmer ist nicht mehr in diesem Raum.');return;}entry.busy=true;yes.disabled=no.disabled=true;yes.setAttribute('aria-busy','true');status.textContent='Entfernen wird angefragt …';try{if(await this.send(id)!==true)throw Error('Entfernen konnte nicht angefragt werden.');if(this.active===entry&&valid())this.onStatus('Entfernen angefragt.');entry.finish(true);}catch(error){if(this.active===entry)status.textContent=error.message;}finally{entry.busy=false;yes.disabled=no.disabled=false;yes.setAttribute('aria-busy','false');}};
   doc.body.append(dialog);dialog.showModal();place();view.addEventListener('resize',place);no.focus();
  });
 }
}
