// Peer identity comes from the authenticated room, never from packet-provided names.
// Given consent ends only by a stop button (either side), the student's hotkey or leaving the call (Rafael, 16.12.2026).
// A stopped share, a lost link or a quiet teacher only pause it; it continues by itself without a new question.
export class ScreenControl {
 constructor({native,send,onState=()=>{},now=()=>performance.now(),shareForControl=null,unshareForControl=null,memory=null}){Object.assign(this,{native,send,onState,now,shareForControl,unshareForControl,memory});this.resuming=null;this.owner=null;this.remote=new Map();this.pending=new Map();this.epoch=0;this.share=false;this.preparing=null;}
 setShare(active){this.share=active;if(!active){this.epoch++;if(!this.owner)return this.revoke();}return Promise.resolve();}
 async receive(peer,value){
  if(!value || typeof value!=='object')return;
  if(value.type==='control-resume'){
   // A teacher page that was reloaded or reconnected picks up the running consent. Only the same participant with the
   // id of a grant that is still running gets it; nothing new is ever granted here and no question is shown.
   const id=typeof value.id==='string'&&/^[a-f0-9]{32}$/.test(value.id)?value.id:null;
   if(id&&this.owner?.peer===peer.id&&this.owner.id===id){this.send(peer.id,{type:'control-granted',id});return;}
   // This page was reloaded itself: the app may still hold that grant for exactly this participant.
   if(id&&!this.owner&&!this.pending.size&&!this.preparing&&typeof this.native?.lease==='function'){
    let lease=null;try{lease=await this.native.lease(peer.id);}catch{}
    if(lease?.id===id&&!this.owner){this.owner={peer:peer.id,id};this.send(peer.id,{type:'control-granted',id});this.onState({kind:'owner',peer:peer.id,name:peer.name});void this.pulse();return;}
   }
   this.send(peer.id,{type:'control-revoke'});return;
  }
  if(value.type==='control-request'){
   if(!this.native){this.send(peer.id,{type:'control-denied',reason:'Steuerung setzt eine freigegebene Desktop-App und einen ganzen Bildschirm voraus.'});return;}
   // The teacher's page lost the control (reload, rebuilt connection): the consent given still holds.
   if(this.owner?.peer===peer.id){this.send(peer.id,{type:'control-granted',id:this.owner.id});return;}
   if(this.pending.size || this.owner || this.preparing){if(this.owner?.peer!==peer.id&&!this.pending.has(peer.id)&&this.preparing?.peer!==peer.id)this.send(peer.id,{type:'control-denied',reason:'Eine andere Person hat die Steuerung bereits angefragt.'});return;}
   let shared=false;
   // Asked while nothing (or only a window) is shared: the app shares the whole screen itself, so the
   // student cannot pick the wrong thing. Refusing ends this share again (16.12.2026).
   if(!this.share){const preparing={peer:peer.id,cancelled:false};this.preparing=preparing;
    // Consent first: the teacher sees nothing of this screen unless the student allows it.
    let consent=false;try{consent=typeof this.native.askControl==='function'&&!!await this.native.askControl({id:peer.id,name:peer.name});}catch{}
    if(!consent||preparing.cancelled){if(this.preparing===preparing)this.preparing=null;if(!preparing.cancelled)this.send(peer.id,{type:'control-denied',reason:typeof this.native.askControl==='function'?'Der Gast hat die Bildschirmkontrolle abgelehnt.':'Steuerung setzt eine freigegebene Desktop-App und einen ganzen Bildschirm voraus.'});return;}
    try{shared=!!await this.shareForControl?.(peer.id);}catch(error){this.send(peer.id,{type:'control-denied',reason:String(error?.message??'Bildschirm konnte nicht geteilt werden.').slice(0,200)});return;}
    finally{if(this.preparing===preparing)this.preparing=null;}
    if(preparing.cancelled||!this.share){if(shared)void this.unshareForControl?.();if(!preparing.cancelled)this.send(peer.id,{type:'control-denied',reason:'Steuerung setzt eine freigegebene Desktop-App und einen ganzen Bildschirm voraus.'});return;}}
   const request=Symbol();this.pending.set(peer.id,request);
   const epoch=this.epoch;
   try{const result=await this.native.requestControl({id:peer.id,name:peer.name});
    // Withdrawn while the app decided (teacher left, stopped or the share changed): a screen shared only for this
    // request is unshared again, so nobody keeps seeing it.
    if(epoch!==this.epoch || this.pending.get(peer.id)!==request){if(result.ok)await this.native.revoke();if(shared)void this.unshareForControl?.();return;}
    if(result.ok){this.owner={peer:peer.id,id:result.id,shared};this.send(peer.id,{type:'control-granted',id:result.id});this.onState({kind:'owner',peer:peer.id,name:peer.name});void this.pulse();}
    else{this.send(peer.id,{type:'control-denied',reason:result.reason});if(shared)void this.unshareForControl?.();}
   }catch{this.send(peer.id,{type:'control-denied',reason:'Steuerungsfreigabe konnte nicht gestartet werden.'});if(shared)void this.unshareForControl?.();}
   finally{if(this.pending.get(peer.id)===request)this.pending.delete(peer.id);}
  }else if(value.type==='control-granted' && (this.requested===peer.id||this.resuming?.peer===peer.id&&this.resuming.id===value.id) && /^[a-f0-9]{32}$/.test(value.id)){
   const resumed=this.resuming?.peer===peer.id;this.resuming=null;this.memory?.set(peer.id,value.id);
   this.remote.clear();this.remote.set(peer.id,{id:value.id,name:peer.name,seq:0,lease:null,until:0,since:this.now(),paused:null,releases:new Map()});this.requested=null;this.onState({kind:'controller',peer:peer.id,name:peer.name,resumed});
  }else if(value.type==='control-lease'){
   const state=this.remote.get(peer.id);if(state && state.id===value.id && /^[a-f0-9]{32}$/.test(value.lease)){state.lease=value.lease;state.until=this.now()+1000;state.since=this.now();this.input(peer.id,{kind:'heartbeat'});
    // Releases that could not be sent go out first, so nothing stays held at the guest.
    for(const [key,event] of [...state.releases])this.input(peer.id,event,key);
    if(state.paused){state.paused=null;this.onState({kind:'controller',peer:peer.id,name:peer.name});}}
  }else if(value.type==='control-pause'){
   const state=this.remote.get(peer.id),reason=String(value.reason??'').slice(0,120);
   if(state && state.id===value.id && reason && state.paused!==reason){state.lease=null;state.until=0;state.since=this.now();state.paused=reason;this.onState({kind:'paused',peer:peer.id,name:peer.name,reason});}
  }else if(value.type==='control-input'){
   if(this.share && this.owner?.peer===peer.id && value.id===this.owner.id)this.native.input(peer.id,{id:value.id,lease:value.lease,seq:value.seq,event:value.event});
  }else if(value.type==='control-revoke'){
   if(this.preparing?.peer===peer.id)this.preparing.cancelled=true;
   if(this.resuming?.peer===peer.id)this.resuming=null;this.memory?.delete(peer.id);
   this.remote.delete(peer.id);if(this.requested===peer.id)this.requested=null;
   const pending=this.pending.has(peer.id);this.pending.delete(peer.id);if(pending || this.owner?.peer===peer.id)await this.revoke();this.onState({kind:'ended',peer:peer.id});
  }else if(value.type==='control-granted' && /^[a-f0-9]{32}$/.test(value.id) && !this.remote.has(peer.id)){
   // A grant nobody here waits for any more (request withdrawn or expired while the link was down, so the guest never
   // got the revoke): hand it back at once instead of leaving the guest's computer granted to no one (16.12.2026).
   this.send(peer.id,{type:'control-revoke'});
  }else if(value.type==='control-denied' && this.requested===peer.id){this.requested=null;this.onState({kind:'denied',peer:peer.id,reason:String(value.reason??'Nicht erlaubt').slice(0,200)});}
 }
 // Teacher side after a reload or reconnect: ask to continue a control that was never ended (no student dialog).
 resume(peer){
  const id=this.memory?.get(peer);if(!id||this.requested||this.remote.size||this.resuming&&this.resuming.peer!==peer)return false;
  if(!this.send(peer,{type:'control-resume',id}))return false;this.resuming={peer,id};this.onState({kind:'resuming',peer});return true;
 }
 request(peer){if(this.requested || this.remote.size)return false;if(!this.send(peer,{type:'control-request'}))return false;this.requested=peer;this.requestedAt=this.now();this.onState({kind:'requesting',peer});return true;}
 input(peer,event,key=releaseKey(event)){
  const state=this.remote.get(peer);if(!state)return false;
  const sent=!!state.lease && this.now()<state.until && this.send(peer,{type:'control-input',id:state.id,lease:state.lease,seq:++state.seq,event});
  // A lost release would leave a key or button held while heartbeats keep the guest from letting go by itself.
  if(key){if(sent || !isRelease(event))state.releases.delete(key);else state.releases.set(key,event);}
  return sent;
 }
 // Leases arrive twice per second; a longer gap is a pause (link, busy page), never an end.
 stalled(peer){const state=this.remote.get(peer);return !!state&&(!!state.paused||this.now()-state.since>=6000);}
 // Asked, deciding or controlling, in either direction.
 engaged(peer){return this.requested===peer||this.remote.has(peer)||this.owner?.peer===peer||this.pending.has(peer);}
 async pulse(){
  if(this.requested && this.now()-this.requestedAt>=60000){const peer=this.requested;this.stopRemote(peer);this.onState({kind:'denied',peer,reason:'Keine rechtzeitige Antwort. Bitte erneut anfragen.'});}
  const owner=this.owner;if(!owner)return;
  let lease;try{lease=await this.native.lease(owner.peer);}catch{return;}
  if(this.owner!==owner)return;
  // No grant left in the app (emergency hotkey, indicator button): that was an active stop.
  if(!lease){await this.revoke();return;}
  if(lease.paused||!this.share)this.send(owner.peer,{type:'control-pause',id:owner.id,reason:lease.paused??'kein ganzer Bildschirm geteilt'});
  else this.send(owner.peer,{type:'control-lease',id:lease.id,lease:lease.lease});
 }
 // Every active end (stop button on either side, emergency hotkey, indicator, leaving the call) comes here or to
 // nativeState. A screen the app shared only for this control is unshared with it; a share the student started
 // before stays. Pauses (lost link, reload) never get here, so they keep the share (16.12.2026). The revoke goes out
 // first: stopping a share can rebuild the connection, and a lost revoke would leave the teacher paused for good.
 async revoke(){this.epoch++;const owner=this.owner;this.owner=null;this.pending.clear();try{await this.native?.revoke();}finally{if(owner){this.send(owner.peer,{type:'control-revoke'});this.onState({kind:'ended',peer:owner.peer});}if(owner?.shared)void this.unshareForControl?.();}}
 stopRemote(peer){this.memory?.delete(peer);if(this.resuming?.peer===peer)this.resuming=null;if(this.remote.delete(peer)){this.send(peer,{type:'control-revoke'});this.onState({kind:'ended',peer});}if(this.requested===peer){this.requested=null;this.send(peer,{type:'control-revoke'});this.onState({kind:'ended',peer});}}
 // The participant left the call: there is nobody left to steer or to be steered. A screen still being prepared for
 // that participant is not shared (or is unshared again once its share returns).
 disconnected(peer){if(this.preparing?.peer===peer)this.preparing.cancelled=true;if(this.pending.has(peer))void this.native?.revoke();this.pending.delete(peer);this.stopRemote(peer);if(this.owner?.peer===peer)void this.revoke();}
 // Only the link broke (network, rebuilt connection, page replaced): given consent pauses. An open question survives:
 // the guest's app starting the screen share for this very request rebuilds the connection itself (Cloud-Mac run
 // 49679562283), so the request (teacher), the consent dialog and the share being prepared (guest) all go on. An
 // unanswered request still expires after 60 s (pulse); only a stop button or leaving the call ends it (16.12.2026).
 interrupted(peer){
  const state=this.remote.get(peer);if(state){state.lease=null;state.until=0;if(!state.paused){state.paused='Verbindung unterbrochen';this.onState({kind:'paused',peer,name:state.name??'',reason:state.paused});}}
 }
 // The participant left the room (peer-left, page reload): an open question for or from them is withdrawn at once, so
 // nothing gets shared for somebody who is gone. A rebuilt connection never comes this way (removePeer 'rebuild').
 withdraw(peer){
  if(this.preparing?.peer===peer)this.preparing.cancelled=true;
  if(this.pending.has(peer)){this.pending.delete(peer);if(!this.owner)void this.native?.revoke();}
  if(this.requested===peer){this.requested=null;this.onState({kind:'ended',peer});}
 }
 // Authoritative member list after joining again: whoever is no longer in the room has left.
 members(ids,left=peer=>this.disconnected(peer)){const present=new Set(ids);for(const peer of new Set([this.owner?.peer,this.requested,this.preparing?.peer,...this.remote.keys(),...this.pending.keys()]))if(peer&&!present.has(peer))left(peer);}
 nativeState(value){if(!value.active && this.owner){const owner=this.owner;this.owner=null;this.send(owner.peer,{type:'control-revoke'});this.onState({kind:'ended',peer:owner.peer,reason:value.reason});if(owner.shared)void this.unshareForControl?.();}}
}
const isRelease=event=>event?.kind==='key'?event.down===false:event?.kind==='pointer'&&event.action==='up';
const releaseKey=event=>event?.kind==='key'?'key:'+event.code:event?.kind==='pointer'&&event.action!=='move'?'button:'+event.button:null;
export function normalizedPoint(rect,width,height,clientX,clientY){
 if(!width || !height || rect.width<=0 || rect.height<=0)return null;
 const scale=Math.min(rect.width/width,rect.height/height),w=width*scale,h=height*scale;
 const x=(clientX-rect.left-(rect.width-w)/2)/w,y=(clientY-rect.top-(rect.height-h)/2)/h;
 return x>=0 && x<=1 && y>=0 && y<=1?{x,y}:null;
}
