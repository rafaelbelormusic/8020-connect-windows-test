// Signaling elects one reset leader for each pair. An epoch fences delayed SDP
// and candidates from the retired connection without touching other peers.
const epoch=value=>value??'initial';
const validEpoch=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(value);
const reasons=new Set(['audio-stalled','channel-closed','manual','remote-request','negotiation-failed']);
export class PeerRecovery {
 constructor({self,ready,get,send,rebuild,onEvent=()=>{},now=()=>performance.now(),nonce=()=>crypto.randomUUID(),schedule=(fn,ms)=>globalThis.setTimeout(fn,ms),cancel=id=>globalThis.clearTimeout(id)}){Object.assign(this,{self,ready,get,send,rebuild,onEvent,now,nonce,schedule,cancel});this.entries=new Map();}
 event(kind,id,reason){this.onEvent({kind,id,reason});}
 accepts(peer,payload){return epoch(payload?.link)===epoch(peer?.link);}
 request(id,reason='manual'){
  const peer=this.get(id),self=this.self(),now=this.now();
  if(!this.ready()||!peer||peer.removing||typeof self!=='string'||self===id||!Number.isFinite(now)||!reasons.has(reason))return false;
  let entry=this.entries.get(id);if(!entry){if(this.entries.size>=32){const oldest=this.entries.keys().next().value;this.drop(oldest);}entry={at:-Infinity,tries:[],timer:null,pendingLink:null};this.entries.set(id,entry);}
  entry.tries=entry.tries.filter(at=>now<at||now-at<300000);
  if(reason!=='manual'&&entry.tries.length>=3){this.event('limited',id,reason);return false;}
  const wait=10000-(now-entry.at);
  if(wait>0){if(entry.timer===null)entry.timer=this.schedule(()=>{entry.timer=null;if(this.get(id)===peer)this.request(id,reason);},wait);return true;}
  if(entry.timer!==null){this.cancel(entry.timer);entry.timer=null;}
  const leader=self<id,next=leader?this.nonce():null;
  if(leader&&!validEpoch(next)){this.event('failed',id,reason);return false;}
  const payload={kind:'restart',link:epoch(peer.link),request:!leader,...(leader?{nextLink:next}:{})};
  if(!this.send(peer,payload)){this.event('failed',id,reason);return false;}
  entry.at=now;entry.tries.push(now);entry.pendingLink=leader?null:epoch(peer.link);this.event('requested',id,reason);
  if(leader)return this.replace(peer,next,reason);
  return true;
 }
 receive(id,payload){
  const peer=this.get(id),self=this.self();if(!this.ready()||!peer||peer.removing||!this.accepts(peer,payload)||payload?.kind!=='restart'||typeof payload.request!=='boolean'||typeof self!=='string'||self===id)return false;
  if(payload.request)return self<id&&payload.nextLink===undefined?this.request(id,'remote-request'):false;
  if(self<id||!validEpoch(payload.nextLink)||payload.nextLink===epoch(peer.link))return false;
  const now=this.now();if(!Number.isFinite(now))return false;let entry=this.entries.get(id);if(!entry){if(this.entries.size>=32)this.drop(this.entries.keys().next().value);entry={at:-Infinity,tries:[],timer:null,pendingLink:null};this.entries.set(id,entry);}entry.tries=entry.tries.filter(at=>now<at||now-at<300000);const reply=entry.pendingLink===epoch(peer.link);if(!reply&&(now-entry.at<10000||entry.tries.length>=3)){this.event('limited',id,'remote-request');return false;}if(!reply)entry.tries.push(now);entry.at=now;entry.pendingLink=null;return this.replace(peer,payload.nextLink,'remote-reset');
 }
 replace(peer,link,reason){try{this.rebuild(peer,link);this.event('rebuilt',peer.id,reason);return true;}catch{this.event('failed',peer.id,reason);return false;}}
 drop(id){const entry=this.entries.get(id);if(entry?.timer!==null&&entry?.timer!==undefined)this.cancel(entry.timer);this.entries.delete(id);}
 clear(){for(const id of this.entries.keys())this.drop(id);}
}
