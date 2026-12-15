import {parseRoomTarget} from './room-target.js';
import {setControlIcon} from './control-icons.js';
import {copyBrowserText} from './invitation.js';

export function publicRoomLink(origin,target){
 const base=new URL(origin);if(!['https:','http:'].includes(base.protocol)||base.username||base.password||base.pathname!=='/'||base.search||base.hash)throw Error('Ungültige Einladungsadresse.');
 return base.origin+'/room/'+parseRoomTarget(target,{origins:[base.origin]});
}

export function mountRoomCopy({button,field,status,value,copy=copyBrowserText,manualField=false,label='Namenslink kopieren',schedule=setTimeout,cancel=clearTimeout}){
 let busy=false,revision=0,expiry=null;
 function reset(){cancel(expiry);expiry=null;revision++;setControlIcon(button,'copy',label);button.dataset.state='idle';button.disabled=busy;}
 reset();button.onclick=async()=>{
  if(busy)return;cancel(expiry);expiry=null;busy=true;const serial=++revision;button.disabled=true;button.dataset.state='pending';button.setAttribute('aria-busy','true');setControlIcon(button,'refresh','Wird kopiert');if(status)status.textContent='';if(manualField&&field){field.hidden=true;field.value='';}
  let timer;try{const link=await value();if(serial!==revision)return;if(field)field.value=link;await Promise.race([copy(link),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Kopieren nicht bestätigt.')),5000);})]);if(serial===revision){setControlIcon(button,'check','Kopiert');button.dataset.state='saved';expiry=schedule(()=>{if(serial===revision)reset();},3000);expiry?.unref?.();}}
  catch(error){if(serial===revision){setControlIcon(button,'copy','Erneut kopieren');button.dataset.state='error';if(status)status.textContent=error.message||'Kopieren nicht bestätigt.';if(field?.value){field.hidden=false;field.focus?.();field.select?.();}}}
  finally{clearTimeout(timer);busy=false;button.disabled=false;button.setAttribute('aria-busy','false');}
 };
 return {reset};
}

export function mountSavedRoomInvitations({root,origin,copy,document:doc=root.ownerDocument}){
 const rows=[];root.className='saved-room-invitations';
 for(const [key,label]of [['named','Namenslink'],['fixed','ID-Link']]){
  const row=doc.createElement('div'),field=doc.createElement('input'),button=doc.createElement('button'),status=doc.createElement('p');row.className='saved-invitation-row';field.readOnly=true;field.setAttribute('aria-label',label);button.type='button';button.className='secondary';status.setAttribute('role','status');
  const control=mountRoomCopy({button,field,status,value:()=>field.value,copy,label:label+' kopieren'});row.append(field,button,status);root.append(row);rows.push({key,field,control});
 }
 return {render(room){for(const row of rows){row.field.value=publicRoomLink(origin,row.key==='fixed'?room.room:room.slug??room.room);row.control.reset();}}};
}
