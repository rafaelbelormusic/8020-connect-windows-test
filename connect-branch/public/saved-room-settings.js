import {mountControlLockSettings} from './control-lock-settings.js';
import {mountHostPasswordSettings} from './host-password-settings.js';
import {mountRoomAccountSettings} from './room-account-settings.js';
import {joinRequirementOptions} from './join-requirements.js';
import {mountSavedRoomInvitations} from './room-invitation-controls.js';
import {setControlIcon} from './control-icons.js';
import {groupSettings,settingFeatures} from './settings-groups.js';
import {guestFeatures,defaultPermissions,validatePermissions} from './room-policy.js';
import {settingLabel} from './setting-option.js';
export function mountSavedRoomSettings({dialog,url,fetcher=fetch,invitationOrigin,copy,hostAccessURL,roomAccountURL,accountSession,brandingURL,logoURL}){
 const doc=dialog.ownerDocument,make=tag=>doc.createElement(tag),head=make('div'),title=make('h2'),close=make('button'),options=make('div'),status=make('p');
 head.className='permanent-rooms-head';title.id='saved-settings-title';dialog.setAttribute('aria-labelledby',title.id);close.type='button';setControlIcon(close,'close','Raumeinstellungen schließen');close.className='secondary room-gear';close.setAttribute('aria-label','Raumeinstellungen schließen');head.append(title,close);options.className='saved-settings-options';status.setAttribute('role','status');status.setAttribute('aria-live','polite');dialog.append(head,options,status);
 const links=invitationOrigin?make('div'):null,invitations=links?mountSavedRoomInvitations({root:links,origin:invitationOrigin,copy,document:doc}):null;if(links)head.after(links);
 const passwordRoot=hostAccessURL?make('div'):null,passwordSettings=passwordRoot?mountHostPasswordSettings({root:passwordRoot,url:hostAccessURL,fetcher}):null;if(passwordRoot)options.before(passwordRoot);
 // Connect Pro: only visible while the server has it switched on, and only here, for the room's owner.
 const accountRoot=roomAccountURL&&accountSession?make('div'):null,accountSettings=accountRoot?mountRoomAccountSettings({root:accountRoot,url:roomAccountURL,session:accountSession,fetcher,brandingURL,logoURL}):null;if(accountRoot)options.before(accountRoot);
 let current=null,version=null,epoch=0,ack=null,tail=Promise.resolve();const fields=new Map(),pending=new Set();let lockSettings=null;
 for(const [key,label]of [['roomLocked','Raum sperren'],['waitingRoom','Warteraum'],...Object.entries(joinRequirementOptions),['audioPriority','Audio priorisieren'],['autoLeveler','Auto-Leveler'],['mobileMultiCamera','Mehrere Kameras auf Mobilgeräten'],['multipleCrowns','Mehrere Kronen gleichzeitig'],...settingFeatures(guestFeatures)]){const row=make('label'),check=make('input');row.className='setting-switch';settingLabel(row,key,label,doc);check.type='checkbox';check.setAttribute('role','switch');check.setAttribute('aria-label',label);row.append(check);options.append(row);fields.set(key,check);check.onchange=()=>{
  if(!current||version===null||pending.has(key)){sync();return Promise.resolve();}const serial=epoch,room=current,value=check.checked;pending.add(key);sync();
  const job=tail.then(async()=>{if(serial!==epoch)return;const patch=['roomLocked','waitingRoom','audioPriority','autoLeveler','mobileMultiCamera','multipleCrowns',...Object.keys(joinRequirementOptions)].includes(key)?{[key]:value}:{permissions:{[key]:value}};await request('save',{version,...patch},serial,room);}).finally(()=>{if(serial===epoch){pending.delete(key);sync();}});tail=job.catch(()=>{});return job;
 };}
 lockSettings=mountControlLockSettings({root:options,policy:{get state(){return ack??{lockExceptions:[]};}},member:()=>current&&version!==null?{id:current.room,role:'host'}:null,document:doc,save:input=>{const serial=epoch,room=current;const job=tail.then(async()=>{if(serial!==epoch||!room)throw Error('Raumzugang wurde geändert.');const patch=typeof input==='function'?input():input;await request('save',{version,...patch},serial,room);if(serial!==epoch||status.dataset.saved!=='true')throw Error('Sperrausnahmen nicht gespeichert.');return{policy:ack};});tail=job.catch(()=>{});return job;}});
 groupSettings(options,doc);
 function sync(){lockSettings?.refresh();for(const [key,check]of fields){check.disabled=version===null||pending.has(key);check.setAttribute('aria-busy',String(pending.has(key)));if(ack&&!pending.has(key))check.checked=key==='autoLeveler'?ack.autoLeveler!==false:key==='multipleCrowns'?ack.multipleCrowns!==false:key==='roomLocked'?ack.roomLocked:key==='waitingRoom'?ack.waitingRoom:key==='audioPriority'||key==='mobileMultiCamera'||Object.hasOwn(joinRequirementOptions,key)?ack[key]===true:ack.permissions[key];}}
 async function request(action,draft={},serial=epoch,room=current){if(!room)return;status.dataset.saved='false';status.textContent='';try{const response=await fetcher(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({room:room.room,ownerKey:room.ownerKey,action,...draft}),signal:AbortSignal.timeout(5000)}),value=await response.json();if(serial!==epoch)return;if(!response.ok)throw Error(value.error??'Einstellungen nicht bestätigt.');if(value.room!==room.room||!Number.isSafeInteger(value.policy?.version)||typeof value.policy.waitingRoom!=='boolean')throw Error('Ungültige Raumeinstellungen.');ack={...value.policy,roomLocked:value.locked===true,permissions:{...defaultPermissions,...validatePermissions(value.policy.permissions)}};version=ack.version;status.dataset.saved=String(action==='save');}catch(error){if(serial===epoch)status.textContent='Nicht gespeichert: '+error.message;}finally{if(serial===epoch)sync();}}
 close.onclick=async()=>{
  const serial=epoch;
  if(passwordSettings&&!(await passwordSettings.flush()))return;
  let saving;
  // Other controls remain usable while an earlier write is pending.
  do{if(serial!==epoch)return;saving=tail;await saving;}while(saving!==tail);
  if(serial!==epoch)return;
  epoch++;current=null;pending.clear();void passwordSettings?.close();accountSettings?.close();dialog.close();
 };
 dialog.addEventListener('cancel',event=>{event.preventDefault();void close.onclick();});dialog.addEventListener('close',()=>{epoch++;current=null;pending.clear();void passwordSettings?.close();accountSettings?.close();});
 return{fields,async open(room){if(!room.ownerKey)throw Error('Nur der Gastgeber kann Einstellungen ändern.');epoch++;current=room;version=null;ack=null;pending.clear();tail=Promise.resolve();title.textContent=room.slug??room.room;invitations?.render(room);dialog.showModal();sync();await Promise.all([request('get'),passwordSettings?.open(room),accountSettings?.open(room)]);}};
}
