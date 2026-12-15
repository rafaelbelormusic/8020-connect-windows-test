// ICE-only messages reuse authenticated room signaling, but deliberately omit
// PeerRecovery's legacy boolean `request`, so old clients ignore this extension.
const epoch=peer=>peer.link??'initial';
const nonceValid=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
const iceIdentity=description=>[...new Set([...(description?.sdp??'').slice(0,262144).matchAll(/^a=ice-ufrag:([^\r\n]+)\r?$/gm)].map(m=>m[1]))].sort().join('\n');
function primarySetup(description){
 const sdp=description?.sdp;if(typeof sdp!=='string'||sdp.length>262144)return null;
 const sections=sdp.split(/(?=^m=)/m),session=sections[0].startsWith('m=')?'':sections.shift(),groups=[...session.matchAll(/^a=group:BUNDLE ([^\r\n]+)\r?$/gm)];if(groups.length!==1)return null;
 const tag=groups[0][1].trim().split(/\s+/)[0],section=sections.find(s=>/^a=mid:([^\r\n]+)/m.exec(s)?.[1]===tag);if(!section)return null;
 return /^a=setup:(active|passive|actpass)\r?$/m.exec(section)?.[1]??/^a=setup:(active|passive|actpass)\r?$/m.exec(session)?.[1]??null;
}
export function negotiatedDtlsRole(pc){const local=primarySetup(pc.currentLocalDescription),remote=primarySetup(pc.currentRemoteDescription);if(local==='active'&&remote!=='active')return'client';if(local==='passive'&&remote!=='passive')return'server';if(local==='actpass'&&remote==='active')return'server';if(local==='actpass'&&remote==='passive')return'client';return null;}
export class IceRestartCoordinator{
 constructor({ready,get,send,refresh=async()=>{},onEvent=()=>{},now=()=>performance.now(),nonce=()=>crypto.randomUUID(),schedule=(fn,delay)=>setTimeout(fn,delay),cancel=id=>clearTimeout(id),timeoutMs=6000}={}){if(!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>15000)throw Error('Ungültige ICE-Koordinationsfrist.');Object.assign(this,{ready,get,send,refresh,onEvent,now,nonce,schedule,cancel,timeoutMs});this.pending=new Map();this.serving=new Map();this.recent=new Map();this.localAt=new Map();this.outgoing=new Map();this.incoming=new Map();this.requestTimes=new Map();}
 current(peer,pc=peer.pc,link=epoch(peer)){return this.ready()&&this.get(peer.id)===peer&&!peer.removing&&peer.pc===pc&&epoch(peer)===link&&pc.signalingState!=='closed';}
 event(id,reason){try{this.onEvent({id,kind:'ice-coordination',reason});}catch{}}
 message(peer,value){return this.send(peer,{kind:'restart',scope:'ice-v1',link:epoch(peer),...value});}
 local(peer,{force=false}={}){if(!this.current(peer))return false;if(!force&&this.serving.has(peer.id))return true;const previous=this.localAt.get(peer.id);if(!force&&previous?.pc===peer.pc&&previous.link===epoch(peer)&&this.now()-previous.at<2000){this.event(peer.id,'coalesced');return true;}this.localAt.set(peer.id,{pc:peer.pc,link:epoch(peer),at:this.now()});try{peer.pc.restartIce();this.event(peer.id,'local-offer');return true;}catch(error){this.localAt.delete(peer.id);throw error;}}
 restart(peer,{dtlsRole=negotiatedDtlsRole(peer.pc)}={}){
  if(!this.current(peer))return false;if(this.serving.has(peer.id))return true;
  if(dtlsRole!=='client'||peer.pc.connectionState!=='connected'||!iceIdentity(peer.pc.currentRemoteDescription)){this.dropPending(peer.id);return this.local(peer);}
  const old=this.pending.get(peer.id);if(old&&old.peer===peer&&old.pc===peer.pc&&old.link===epoch(peer)){this.event(peer.id,'coalesced');return true;}this.dropPending(peer.id);
  const operation=this.nonce();if(!nonceValid(operation))return this.local(peer);const sequence=(this.outgoing.get(peer.id)??0)+1;if(!Number.isSafeInteger(sequence))return this.local(peer);this.outgoing.set(peer.id,sequence);
  const entry={peer,pc:peer.pc,link:epoch(peer),operation,sequence,before:iceIdentity(peer.pc.currentRemoteDescription),timer:null,listen:null};
  entry.listen=()=>{if(!this.current(peer,entry.pc,entry.link)){this.dropPending(peer.id);return;}const remote=entry.pc.pendingRemoteDescription??entry.pc.remoteDescription;if(remote?.type==='offer'&&iceIdentity(remote)&&iceIdentity(remote)!==entry.before){this.dropPending(peer.id);this.event(peer.id,'remote-offer');}};
  this.pending.set(peer.id,entry);entry.pc.addEventListener('signalingstatechange',entry.listen);
  entry.timer=this.schedule(()=>this.fallback(entry),this.timeoutMs);
  let sent=false;try{sent=this.message(peer,{phase:'request',operation,sequence})===true;}catch{}
  if(!sent){this.fallback(entry);return true;}this.event(peer.id,'delegated');return true;
 }
 dropPending(id){const e=this.pending.get(id);if(!e)return;this.pending.delete(id);if(e.timer!==null)this.cancel(e.timer);e.pc.removeEventListener('signalingstatechange',e.listen);}
 fallback(entry){if(this.pending.get(entry.peer.id)!==entry)return;this.dropPending(entry.peer.id);if(!this.current(entry.peer,entry.pc,entry.link)){this.event(entry.peer.id,'retired');return;}this.event(entry.peer.id,'fallback');try{this.local(entry.peer,{force:true});}catch{this.event(entry.peer.id,'failed');}}
 receive(id,payload){
  const peer=this.get(id);if(!peer||!this.current(peer)||payload?.kind!=='restart'||payload.scope!=='ice-v1'||payload.link!==epoch(peer)||!nonceValid(payload.operation)||!Number.isSafeInteger(payload.sequence)||payload.sequence<1||!['request','ack'].includes(payload.phase))return false;
  if(payload.phase==='ack'){const e=this.pending.get(id);if(!e||e.peer!==peer||e.pc!==peer.pc||e.operation!==payload.operation||e.sequence!==payload.sequence)return false;if(payload.accepted===true)this.event(id,'acknowledged');else if(payload.accepted===false)this.fallback(e);return true;}
  const seen=this.incoming.get(id);if(seen?.pc===peer.pc&&seen.link===epoch(peer)&&(payload.sequence<seen.sequence||payload.sequence===seen.sequence&&payload.operation!==seen.operation))return true;
  const cached=this.recent.get(id);if(cached?.pc===peer.pc&&cached.link===epoch(peer)&&cached.operation===payload.operation){try{this.message(peer,{phase:'ack',operation:payload.operation,sequence:payload.sequence,accepted:cached.accepted});}catch{}return true;}
  const active=this.serving.get(id);if(active){if(active.operation!==payload.operation)try{this.message(peer,{phase:'ack',operation:payload.operation,sequence:payload.sequence,accepted:false});}catch{}return true;}
  if(negotiatedDtlsRole(peer.pc)!=='server'){try{this.message(peer,{phase:'ack',operation:payload.operation,sequence:payload.sequence,accepted:false});}catch{}return true;}
  const times=(this.requestTimes.get(id)??[]).filter(at=>this.now()-at<10000);if(times.length>=8)return true;times.push(this.now());this.requestTimes.set(id,times);this.incoming.set(id,{pc:peer.pc,link:epoch(peer),operation:payload.operation,sequence:payload.sequence});
  const entry={peer,pc:peer.pc,link:epoch(peer),operation:payload.operation,sequence:payload.sequence};this.serving.set(id,entry);void this.serve(entry);return true;
 }
 async serve(entry){let accepted=false;const{peer}=entry;try{await this.refresh(peer);if(this.serving.get(peer.id)!==entry||!this.current(peer,entry.pc,entry.link))return;accepted=this.local(peer,{force:true});}catch{this.event(peer.id,'failed');}finally{if(this.serving.get(peer.id)===entry){this.serving.delete(peer.id);if(this.current(peer,entry.pc,entry.link)){this.recent.set(peer.id,{pc:entry.pc,link:entry.link,operation:entry.operation,sequence:entry.sequence,accepted,at:this.now()});try{this.message(peer,{phase:'ack',operation:entry.operation,sequence:entry.sequence,accepted});}catch{}}}}}
 drop(id){this.dropPending(id);this.serving.delete(id);this.recent.delete(id);this.localAt.delete(id);this.outgoing.delete(id);this.incoming.delete(id);this.requestTimes.delete(id);}
 clear(){for(const id of this.pending.keys())this.dropPending(id);this.serving.clear();this.recent.clear();this.localAt.clear();this.outgoing.clear();this.incoming.clear();this.requestTimes.clear();}
}
