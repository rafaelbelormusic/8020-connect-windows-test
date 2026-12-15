import {joinRequirementOptions} from './join-requirements.js';
import {settingLabel} from './setting-option.js';
import {groupSettings,settingFeatures} from './settings-groups.js';
import {guestFeatures} from './room-policy.js';
export function mountPolicyUI({root,policy,member,save,media,onAutoLeveler=()=>{}}){
 const options=document.createElement('div'),status=document.createElement('p'),participants=document.createElement('div');options.className='room-settings-options';status.setAttribute('role','status');status.setAttribute('aria-live','polite');root.append(options,status,participants);
 const pending=new Set(),fields=new Map();for(const [key,label]of [['waitingRoom','Warteraum'],['autoLeveler','Auto-Leveler'],['mobileMultiCamera','Mehrere Kameras auf Mobilgeräten'],['multipleCrowns','Mehrere Kronen gleichzeitig'],...Object.entries(joinRequirementOptions),...settingFeatures(guestFeatures)]){const row=document.createElement('label');row.className='setting-switch';settingLabel(row,key,label);const check=document.createElement('input');check.type='checkbox';check.setAttribute('role','switch');check.setAttribute('aria-label',label);check.checked=true;check.onchange=()=>{if(pending.has(key)||member()?.role!=='host'){refresh();return;}const value=check.checked;pending.add(key);check.disabled=true;check.setAttribute('aria-busy','true');return write(key==='waitingRoom'||key==='autoLeveler'||key==='mobileMultiCamera'||key==='multipleCrowns'||Object.hasOwn(joinRequirementOptions,key)?{[key]:value}:{permissions:{[key]:value}}).then(value=>{if(key==='autoLeveler'&&value)onAutoLeveler();return value;}).finally(()=>{pending.delete(key);check.setAttribute('aria-busy','false');refresh();});};fields.set(key,check);row.append(check);options.append(row);}
 async function write(input){status.textContent='';try{const value=await save(typeof input==='function'?input:{...input,version:input.version??policy.state.version});policy.update(value.policy);refresh();return value;}catch(error){status.textContent='Nicht gespeichert: '+error.message;}finally{refresh();}}
 // The server replaces a guest's whole override. Make the patch from the
 // acknowledged state when the queued write runs, not when the control changed.
 function writeParticipant(id,edit){
  return write(()=>{
   const current=policy.state.participants[id];
   const update={participant:id,locked:current?.locked===true,permissions:{...current?.permissions}};
   edit(update);
   return update;
  });
 }
 const participantCards=new Map();
 function saveIndividual(id,control,edit){
  if(control.disabled||member()?.role!=='host')return;
  control.disabled=true;
  return writeParticipant(id,edit).finally(()=>{control.disabled=false;refresh();});
 }
 function createParticipant(id){
  const card=document.createElement('section'),name=document.createElement('h3');
  card.className='source';card.append(name);
  const advanced=document.createElement('details'),summary=document.createElement('summary'),individual=document.createElement('div');
  individual.className='participant-permissions';advanced.append(summary,individual);card.append(advanced);
  const lockRow=document.createElement('label'),lock=document.createElement('input');
  lockRow.className='setting-switch';settingLabel(lockRow,'guestLock','Bedienung sperren');
  lock.type='checkbox';lock.setAttribute('role','switch');
  lock.onchange=()=>{const checked=lock.checked;return saveIndividual(id,lock,update=>{update.locked=checked;});};
  lockRow.append(lock);individual.append(lockRow);
  const selects=new Map();
  for(const [feature,label]of settingFeatures(guestFeatures)){
   const field=document.createElement('label'),select=document.createElement('select');settingLabel(field,feature,label);
   for(const [value,text]of [['inherit','Wie im Raum'],['true','Erlaubt'],['false','Gesperrt']]){
    const option=document.createElement('option');option.value=value;option.textContent=text;select.append(option);
   }
   select.onchange=()=>{const value=select.value;return saveIndividual(id,select,({permissions})=>{
    if(value==='inherit')delete permissions[feature];else permissions[feature]=value==='true';
   });};
   field.append(select);individual.append(field);selects.set(feature,select);
  }
  groupSettings(individual);
  return {card,name,summary,lock,selects};
 }
 let latestPeers=[];
 function refresh(peers=latestPeers){
  latestPeers=peers;root.hidden=member()?.role!=='host';
  if(root.hidden){participants.replaceChildren();participantCards.clear();return;}
  for(const [key,check]of fields){
   if(!pending.has(key))check.checked=key==='autoLeveler'?policy.state.autoLeveler!==false:key==='waitingRoom'?policy.state.waitingRoom!==false:key==='multipleCrowns'?policy.state.multipleCrowns!==false:key==='mobileMultiCamera'||Object.hasOwn(joinRequirementOptions,key)?policy.state[key]===true:policy.state.permissions[key]!==false;
   check.disabled=pending.has(key);
  }
  const active=new Set(peers.map(peer=>peer.id));
  for(const [id,entry]of participantCards)if(!active.has(id)){entry.card.remove();participantCards.delete(id);}
  for(const [index,peer]of peers.entries()){
   let entry=participantCards.get(peer.id);
   if(!entry){entry=createParticipant(peer.id);participantCards.set(peer.id,entry);}
   const {card,name,summary,lock,selects}=entry;
   if(name.textContent!==peer.name){
    name.textContent=peer.name;summary.textContent='Einzelrechte für '+peer.name;
    lock.setAttribute('aria-label','Bedienung sperren: '+peer.name);
   }
   const personal=policy.state.participants[peer.id];
   if(!lock.disabled)lock.checked=personal?.locked===true;
   for(const [feature,select]of selects){
    if(select.disabled)continue;
    const value=Object.hasOwn(personal?.permissions??{},feature)?String(personal.permissions[feature]):'inherit';
    if(select.value!==value)select.value=value;
   }
   const at=participants.children[index];
   if(at!==card){if(at)at.before(card);else participants.append(card);}
  }
 }
 return {refresh,status,options,fields,group:()=>groupSettings(options)};
}
