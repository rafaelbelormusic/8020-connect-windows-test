const actions=new Set(['camera-on','screen-request','camera-repair']);
const repairTarget=value=>(value?.renewReceiver===undefined||value.renewReceiver===true)&&typeof value?.mid==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(value.mid)&&typeof value?.source==='string'&&/^[a-zA-Z0-9_{}.:-]{1,128}$/.test(value.source);
const requestId=value=>typeof value==='string'&&/^[a-f0-9-]{36}$/i.test(value);
// Peer roles come from authenticated signaling, never from the message body.
export class PeerMediaRequests {
 constructor({current,peer,send,perform,uuid=()=>crypto.randomUUID(),schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id),milliseconds=30000}){Object.assign(this,{current,peer,send,perform,uuid,schedule,cancel,milliseconds});this.outgoing=new Map();this.incoming=new Map();this.retired=new Set();}
 deliver(id,value){try{return this.send(id,value)===true;}catch{return false;}}
 request(id,action,target){
  const access=this.current(),peer=this.peer(id);
  if(access?.role!=='host'||peer?.member?.role!=='guest'||!actions.has(action))return Promise.reject(Error('Medienanfrage ist für diesen Teilnehmer nicht erlaubt.'));
  if(!peer.mediaRequests)return Promise.reject(Error('Bitte die App beim Gast neu laden.'));
  if(action==='camera-repair'&&(!peer.videoRepair||!repairTarget(target)))return Promise.reject(Error('Gezielte Kamerareparatur ist nicht verfügbar.'));
  if([...this.outgoing.values()].some(entry=>entry.peer===peer))return Promise.reject(Error('Eine Medienanfrage an diesen Gast läuft bereits.'));
  const request=this.uuid(),token=access.token;
  return new Promise((resolve,reject)=>{
   const finish=(error)=>{const entry=this.outgoing.get(request);if(!entry)return;this.outgoing.delete(request);this.cancel(entry.timer);error?reject(error):resolve(true);};
   const timer=this.schedule(()=>{this.deliver(id,{type:'host-media-cancel',request});finish(Error('Der Gast hat die Medienanfrage nicht rechtzeitig bestätigt.'));},this.milliseconds);
   this.outgoing.set(request,{peer,token,finish,timer});
   if(!this.deliver(id,{type:'host-media-request',request,action,...(action==='camera-repair'?{mid:target.mid,source:target.source,...(target.renewReceiver?{renewReceiver:true}:{})}:{})}))finish(Error('Der Gast ist nicht erreichbar.'));
  });
 }
 receive(peer,value){
  if(!value||!requestId(value.request)||this.peer(peer.id)!==peer)return false;
  const access=this.current();
  if(value.type==='host-media-result'){
   const pending=this.outgoing.get(value.request);
   if(!pending||pending.peer!==peer||access?.role!=='host'||access.token!==pending.token)return false;
   pending.finish(value.ok===true?null:Error(String(value.reason||'Medienanfrage wurde nicht ausgeführt.').slice(0,180)));return true;
  }
  if(access?.role!=='guest'||peer.member?.role!=='host')return false;
  const key=peer.id+':'+value.request;
  if(value.type==='host-media-cancel'){this.incoming.get(key)?.finish(false,'Medienanfrage wurde beendet.');return true;}
  if(value.type!=='host-media-request'||!actions.has(value.action)||this.retired.has(key)||this.incoming.has(key))return false;
  if(value.action==='camera-repair'&&!repairTarget(value))return false;
  if(this.incoming.size){this.deliver(peer.id,{type:'host-media-result',request:value.request,ok:false,reason:'Eine Geräteanfrage läuft bereits.'});return false;}
  const controller=new AbortController(),token=access.token;
  const finish=(ok,reason='')=>{
   const entry=this.incoming.get(key);if(!entry)return;
   this.incoming.delete(key);this.cancel(entry.timer);this.retired.add(key);if(this.retired.size>64)this.retired.delete(this.retired.values().next().value);
   controller.abort();
   if(this.current()?.token===token&&this.peer(peer.id)===peer)this.deliver(peer.id,{type:'host-media-result',request:value.request,ok,reason:String(reason).slice(0,180)});
  };
  const timer=this.schedule(()=>finish(false,'Medienanfrage ist abgelaufen.'),this.milliseconds);
  this.incoming.set(key,{peer,finish,timer,controller});
  Promise.resolve().then(()=>{if(controller.signal.aborted)return false;return this.perform(value.action,{peer,signal:controller.signal,...(value.action==='camera-repair'?{mid:value.mid,source:value.source,...(value.renewReceiver?{renewReceiver:true}:{})}:{})});}).then(ok=>finish(ok===true,ok===true?'':'Medienanfrage wurde nicht ausgeführt.'),error=>finish(false,error.message));return true;
 }
 disconnected(id){for(const entry of [...this.outgoing.values()])if(entry.peer.id===id)entry.finish(Error('Verbindung zum Gast wurde beendet.'));for(const entry of [...this.incoming.values()])if(entry.peer.id===id)entry.finish(false,'Verbindung wurde beendet.');}
 close(){for(const entry of [...this.outgoing.values()])entry.finish(Error('Raumzugang wurde beendet.'));for(const entry of [...this.incoming.values()])entry.finish(false,'Raumzugang wurde beendet.');this.retired.clear();}
}
