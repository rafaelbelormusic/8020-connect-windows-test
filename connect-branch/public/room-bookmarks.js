import {parseRoomTarget} from './room-target.js';
export class RoomBookmarks {
 constructor({store,pendingStorage,url,fetcher=(...args)=>fetch(...args),uuid=()=>crypto.randomUUID()}){Object.assign(this,{store,pendingStorage,url,fetcher,uuid});this.key='8020-room-bookmark-request';}
 async save({target,name='',password='',ownerKey}){
  target=parseRoomTarget(target,{origins:[this.store.origin]});
  const key=this.key+':'+encodeURIComponent(this.store.origin)+':'+target;
  const read=key=>{try{return JSON.parse(this.pendingStorage.getItem(key));}catch{return null;}};
  const matches=value=>value?.origin===this.store.origin&&value?.target===target&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value?.id??'');
  let pending=read(key);
  if(!matches(pending)){
   const legacy=read(this.key);pending=matches(legacy)?legacy:{origin:this.store.origin,target,id:this.uuid()};
   // Keep other unfinished room creations recoverable; fail before the request
   // if the private retry receipt cannot be persisted. Never store passwords.
   this.pendingStorage.setItem(key,JSON.stringify(pending));
  }
  const response=await this.fetcher(this.url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({room:target,password,requestId:pending.id,...(ownerKey?{ownerKey}:{})}),signal:AbortSignal.timeout(5000)}),value=await response.json();
  if(!response.ok)throw Error(value.error??'Raum konnte nicht gespeichert werden.');
  if(!/^[a-f0-9]{24}$/.test(value.room)||!['host','guest'].includes(value.role)||value.role==='host'&&!/^[A-Za-z0-9_-]{43}$/.test(value.ownerKey??''))throw Error('Speicherung wurde nicht bestätigt.');
  const saved=this.store.save({room:value.room,slug:value.slug,name,...(value.role==='host'?{ownerKey:value.ownerKey}:{}),favorite:true},{used:false});
  // Clear only after the owner credential/favorite is durably saved, and only
  // our receipt: an older completion must not erase a newer concurrent attempt.
  for(const receiptKey of [key,this.key])try{const current=read(receiptKey);if(matches(current)&&current.id===pending.id){if(this.pendingStorage.removeItem)this.pendingStorage.removeItem(receiptKey);else this.pendingStorage.setItem(receiptKey,'null');}}catch{}
  return saved;
 }
}
