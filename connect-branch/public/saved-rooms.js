import {setControlIcon} from './control-icons.js';
import {parseRoomTarget} from './room-target.js';
import {mountRoomCopy,publicRoomLink} from './room-invitation-controls.js';
import {copyBrowserText} from './invitation.js';
import * as endpointConfig from './service-config.js';
// Local private bookmarks. Public invitations never contain the owner credential.
export class SavedRooms {
 constructor(storage,origin){this.storage=storage;this.origin=origin;this.key='8020-saved-rooms';this.data={rooms:[],last:null};try{const raw=JSON.parse(storage.getItem(this.key));if(Array.isArray(raw?.rooms))this.data={rooms:raw.rooms.filter(r=>r.origin===origin&&/^[a-f0-9]{24}$/.test(r.room)&&typeof r.name==='string').slice(0,100),last:raw.last};}catch{}}
 list(){return this.data.rooms.map(r=>({...r}));}
 selected(){return this.list().find(r=>r.room===this.data.last)??this.list()[0]??null;}
 find(target){if(typeof target!=='string'||!target)return null;return this.list().find(r=>r.room===target||r.slug?.toLowerCase()===target?.toLowerCase())??null;}
 write(data){this.storage.setItem(this.key,JSON.stringify(data));this.data=data;}
 save(session,{used=true}={}){if(session.permanent!==true&&session.favorite!==true||!session.room||typeof session.name!=='string')throw Error('Dieser Raum ist noch nicht dauerhaft gespeichert.');const old=this.find(session.room),room={origin:this.origin,room:session.room,...(session.slug?{slug:session.slug}:{}),name:session.name,...(session.ownerKey?{ownerKey:session.ownerKey}:old?.ownerKey?{ownerKey:old.ownerKey}:{})};this.write({rooms:[room,...this.list().filter(r=>r.room!==session.room)].slice(0,100),last:used?room.room:this.data.last??room.room});return room;}
 touch(session){if(this.find(session.room))this.save({...session,favorite:true});}
 remove(room){const rooms=this.list().filter(r=>r.room!==room);this.write({rooms,last:this.data.last===room?rooms[0]?.room??null:this.data.last});}
}
export async function copySavedRoomLink(link,{native=globalThis.window?.connectDesktop,copy=copyBrowserText,origins=[]}={}){
 if(!native?.copyInvitation)return copy(link);
 const target=parseRoomTarget(link,{origins}),result=await native.copyInvitation(target);
 if(result?.ok!==true||result.link!==link)throw Error('Zwischenablage nicht bestätigt.');
}
export function mountSavedRooms({store,list,add,input,name,onChange,onError=()=>{},star,onSettings=()=>{},invitationOrigin=endpointConfig.INVITATION_ORIGIN??store.origin,copy=link=>copySavedRoomLink(link,{origins:[store.origin,invitationOrigin]})}){
 let selected=store.selected()?.room??null,choices=[];
 function paint(){for(const {button,room} of choices)button.setAttribute('aria-pressed',String(room===selected));if(star){let target;try{target=parseRoomTarget(input.value,{origins:[store.origin]});}catch{}const saved=!!store.find(target);setControlIcon(star,'star',saved?'Raum gespeichert':'Raum speichern');star.setAttribute('aria-pressed',String(saved));star.title=saved?'Raum gespeichert':'Raum speichern';star.disabled=saved||star.dataset.busy==='true';}}
 function choose(id=selected){selected=store.find(id)?.room??null;const room=store.find(selected);input.value=room?(room.slug??room.room):'';if(room?.name)name.value=room.name;paint();onChange();}
 function render(){const rooms=store.list();if(selected&&!store.find(selected))selected=store.selected()?.room??null;list.replaceChildren();choices=[];for(const room of rooms){const row=list.ownerDocument.createElement('li'),button=list.ownerDocument.createElement('button');button.type='button';button.className='permanent-room';button.textContent='⌂ '+(room.slug??room.room);button.setAttribute('aria-label','Dauerraum '+(room.slug??room.room));button.onclick=()=>choose(room.room);row.className='permanent-room-row';const copyButton=list.ownerDocument.createElement('button'),copyStatus=list.ownerDocument.createElement('span');copyButton.type='button';copyButton.className='secondary room-copy';copyStatus.className='room-copy-status';copyStatus.setAttribute('role','status');mountRoomCopy({button:copyButton,status:copyStatus,label:'Namenslink kopieren: '+(room.slug??room.room),value:()=>publicRoomLink(invitationOrigin,room.slug??room.room),copy});const gear=list.ownerDocument.createElement('button');gear.type='button';gear.className='secondary room-gear';setControlIcon(gear,'settings','Einstellungen für '+(room.slug??room.room));gear.setAttribute('aria-label','Einstellungen für '+(room.slug??room.room));gear.title=room.ownerKey?'Raumeinstellungen':'Nur der Gastgeber kann Einstellungen ändern';gear.disabled=!room.ownerKey;gear.onclick=()=>{if(room.ownerKey)onSettings(room);};const remove=list.ownerDocument.createElement('button');remove.type='button';remove.className='secondary room-remove';setControlIcon(remove,'trash','Raum aus Liste entfernen: '+(room.slug??room.room));remove.setAttribute('aria-label','Raum aus Liste entfernen: '+(room.slug??room.room));remove.title='Aus Liste entfernen';remove.onclick=()=>{try{const wasSelected=selected===room.room;store.remove(room.room);if(wasSelected)selected=store.selected()?.room??null;render();if(wasSelected)choose();}catch(error){onError(error);}};row.append(button);row.append(copyButton);row.append(gear);row.append(remove);row.append(copyStatus);list.append(row);choices.push({button,room:room.room});}paint();}
 input.addEventListener('input',()=>{let target;try{target=parseRoomTarget(input.value,{origins:[store.origin]});}catch{}selected=store.find(target)?.room??null;paint();});
 add.onclick=()=>{choose(null);input.focus();};
 render();return {render,choose,refresh:paint};
}
