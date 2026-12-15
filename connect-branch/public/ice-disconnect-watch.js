// A link that stays 'disconnected' (Wi-Fi hiccup, network switch, laptop sleep) is
// ICE-restarted in the same session instead of waiting ~30 s for 'failed' or for the
// student to leave and re-enter. Pure timing: the actual restart goes through the
// IceRestartCoordinator, the last step through PeerRecovery (full link rebuild).
// States: 'down' (disconnected/failed), 'up' (connected), 'hold' (connecting/checking,
// i.e. a restart may be in flight: neither cancels nor triggers), 'closed'.
export function iceLinkState(pc){
 const c=pc?.connectionState,i=pc?.iceConnectionState;
 if(!pc||c==='closed'||i==='closed'||pc.signalingState==='closed')return'closed';
 if(['disconnected','failed'].includes(c)||['disconnected','failed'].includes(i))return'down';
 if(c==='connected'&&(i===undefined||['connected','completed'].includes(i)))return'up';
 return'hold';
}
export class IceDisconnectWatch{
 constructor({restart,escalate=()=>false,active=()=>true,onEvent=()=>{},now=()=>performance.now(),schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id),graceMs=3000,backoffMs=[4000,7000],escalateAfterMs=16000,retryMs=1000,windowMs=60000,maxPerWindow=6}={}){
  if(typeof restart!=='function'||!Array.isArray(backoffMs)||![graceMs,escalateAfterMs,retryMs,windowMs,...backoffMs].every(v=>Number.isFinite(v)&&v>=0)||!Number.isInteger(maxPerWindow)||maxPerWindow<1)throw Error('Ungültige ICE-Überwachung.');
  Object.assign(this,{restart,escalate,active,onEvent,now,schedule,cancel,graceMs,backoffMs,escalateAfterMs,retryMs,windowMs,maxPerWindow});this.max=backoffMs.length+1;this.entries=new Map();this.history=new Map();
 }
 event(entry,phase,extra={}){const now=this.now();try{this.onEvent({id:entry.id,phase,state:entry.label,attempt:entry.attempts,downMs:Math.round(now-entry.since),...(entry.lastAt===null?{}:{sinceRestartMs:Math.round(now-entry.lastAt)}),...extra});}catch{}}
 arm(entry,ms){if(entry.timer!==null)this.cancel(entry.timer);entry.timer=this.schedule(()=>{entry.timer=null;this.fire(entry);},ms);}
 // Restarts of one link are counted across outages, so a flapping link is not restarted endlessly.
 times(entry){const h=this.history.get(entry.id),now=this.now();if(h?.token!==entry.token){const fresh={token:entry.token,at:[]};this.history.set(entry.id,fresh);return fresh.at;}h.at=h.at.filter(at=>now-at<this.windowMs);return h.at;}
 count(entry,source){entry.attempts++;entry.lastAt=this.now();this.times(entry).push(entry.lastAt);this.event(entry,'restart',{source});this.arm(entry,entry.attempts<this.max?this.backoffMs[entry.attempts-1]:this.escalateAfterMs);}
 update(id,token,state,{label=state,lateMs=0}={}){
  let entry=this.entries.get(id);
  // A late event of a retired connection must not touch the watch of its replacement.
  if(entry&&entry.token!==token){if(!this.active(id,token))return;this.end(entry,'replaced');entry=undefined;}
  if(state==='closed'){if(entry)this.end(entry,'closed');return;}
  if(state==='up'){if(!entry)return;if(entry.attempts>0)this.event(entry,'recovered',{escalated:entry.escalated});this.forget(entry);return;}
  if(state!=='down'){if(entry)entry.state='hold';return;}
  if(entry){entry.state='down';entry.label=label;return;}
  if(!this.active(id,token))return;
  entry={id,token,state:'down',label,since:this.now(),lastAt:null,attempts:0,escalated:false,limited:false,timer:null};this.entries.set(id,entry);this.arm(entry,this.graceMs+(Number.isFinite(lateMs)&&lateMs>0?lateMs:0));
 }
 // A restart someone else already started for this outage (the existing 'failed' handler)
 // counts as an attempt, so the watch does not fire a second one on top of it.
 restarted(id,token,source='failed'){const entry=this.entries.get(id);if(!entry||entry.token!==token||entry.escalated||entry.attempts>=this.max)return false;this.count(entry,source);return true;}
 fire(entry){
  if(this.entries.get(entry.id)!==entry)return;
  if(!this.active(entry.id,entry.token)){this.forget(entry);return;}
  if(entry.state!=='down'){this.arm(entry,this.retryMs);return;}
  if(entry.attempts>=this.max){if(entry.escalated)return;entry.escalated=true;let ok=false;try{ok=this.escalate(entry.id)===true;}catch{}this.event(entry,'escalated',{ok});return;}
  const times=this.times(entry);
  if(times.length>=this.maxPerWindow){if(!entry.limited){entry.limited=true;this.event(entry,'limited');}this.arm(entry,Math.max(this.retryMs,times[0]+this.windowMs-this.now()));return;}
  let ok=false;try{ok=this.restart(entry.id)===true;}catch{}
  if(this.entries.get(entry.id)!==entry)return;
  // Not possible right now (room service away): try again shortly without using up an attempt.
  if(!ok){this.arm(entry,this.retryMs);return;}
  entry.limited=false;this.count(entry,'watch');
 }
 forget(entry){if(entry.timer!==null){this.cancel(entry.timer);entry.timer=null;}if(this.entries.get(entry.id)===entry)this.entries.delete(entry.id);}
 end(entry,reason){if(entry.attempts>0&&!entry.escalated)this.event(entry,'ended',{reason});this.forget(entry);}
 drop(id){const entry=this.entries.get(id);if(entry)this.end(entry,'removed');this.history.delete(id);}
 clear(){for(const entry of [...this.entries.values()])this.forget(entry);this.history.clear();}
}
