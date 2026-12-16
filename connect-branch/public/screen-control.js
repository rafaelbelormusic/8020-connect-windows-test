// Peer identity comes from the authenticated room, never from packet-provided names.
export class ScreenControl {
 constructor({native,send,onState=()=>{},now=()=>performance.now(),shareForControl=null,unshareForControl=null}){Object.assign(this,{native,send,onState,now,shareForControl,unshareForControl});this.owner=null;this.remote=new Map();this.pending=new Map();this.epoch=0;this.share=false;this.preparing=null;}
 setShare(active){this.share=active;if(!active){this.epoch++;return this.revoke();}return Promise.resolve();}
 async receive(peer,value){
  if(!value || typeof value!=='object')return;
  if(value.type==='control-request'){
   if(!this.native){this.send(peer.id,{type:'control-denied',reason:'Steuerung setzt eine freigegebene Desktop-App und einen ganzen Bildschirm voraus.'});return;}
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
    if(epoch!==this.epoch || this.pending.get(peer.id)!==request){if(result.ok)await this.native.revoke();return;}
    if(result.ok){this.owner={peer:peer.id,id:result.id};this.send(peer.id,{type:'control-granted',id:result.id});this.onState({kind:'owner',peer:peer.id,name:peer.name});void this.pulse();}
    else{this.send(peer.id,{type:'control-denied',reason:result.reason});if(shared)void this.unshareForControl?.();}
   }catch{this.send(peer.id,{type:'control-denied',reason:'Steuerungsfreigabe konnte nicht gestartet werden.'});}
   finally{if(this.pending.get(peer.id)===request)this.pending.delete(peer.id);}
  }else if(value.type==='control-granted' && this.requested===peer.id && /^[a-f0-9]{32}$/.test(value.id)){
   this.remote.clear();this.remote.set(peer.id,{id:value.id,seq:0,lease:null,until:0,since:this.now()});this.requested=null;this.onState({kind:'controller',peer:peer.id,name:peer.name});
  }else if(value.type==='control-lease'){
   const state=this.remote.get(peer.id);if(state && state.id===value.id && /^[a-f0-9]{32}$/.test(value.lease)){state.lease=value.lease;state.until=this.now()+1000;state.since=this.now();this.input(peer.id,{kind:'heartbeat'});}
  }else if(value.type==='control-input'){
   if(this.owner?.peer===peer.id && value.id===this.owner.id)this.native.input(peer.id,{id:value.id,lease:value.lease,seq:value.seq,event:value.event});
  }else if(value.type==='control-revoke'){
   if(this.preparing?.peer===peer.id)this.preparing.cancelled=true;
   this.remote.delete(peer.id);if(this.requested===peer.id)this.requested=null;
   const pending=this.pending.has(peer.id);this.pending.delete(peer.id);if(pending || this.owner?.peer===peer.id)await this.revoke();this.onState({kind:'ended',peer:peer.id});
  }else if(value.type==='control-denied' && this.requested===peer.id){this.requested=null;this.onState({kind:'denied',peer:peer.id,reason:String(value.reason??'Nicht erlaubt').slice(0,200)});}
 }
 request(peer){if(this.requested || this.remote.size)return false;if(!this.send(peer,{type:'control-request'}))return false;this.requested=peer;this.requestedAt=this.now();this.onState({kind:'requesting',peer});return true;}
 input(peer,event){const state=this.remote.get(peer);if(!state?.lease || this.now()>=state.until)return false;return this.send(peer,{type:'control-input',id:state.id,lease:state.lease,seq:++state.seq,event});}
 // Leases arrive twice per second; only a longer gap means the link is gone.
 stalled(peer){const state=this.remote.get(peer);return !state||this.now()-state.since>=6000;}
 // Asked, deciding or controlling, in either direction.
 engaged(peer){return this.requested===peer||this.remote.has(peer)||this.owner?.peer===peer||this.pending.has(peer);}
 async pulse(){
  if(this.requested && this.now()-this.requestedAt>=60000){const peer=this.requested;this.stopRemote(peer);this.onState({kind:'denied',peer,reason:'Keine rechtzeitige Antwort. Bitte erneut anfragen.'});}
  const owner=this.owner;if(!owner)return;
  try{const lease=await this.native.lease(owner.peer);if(this.owner!==owner)return;if(!lease){await this.revoke();return;}this.send(owner.peer,{type:'control-lease',...lease});}catch{await this.revoke();}
 }
 async revoke(){this.epoch++;const owner=this.owner;this.owner=null;this.pending.clear();await this.native?.revoke();if(owner){this.send(owner.peer,{type:'control-revoke'});this.onState({kind:'ended',peer:owner.peer});}}
 stopRemote(peer){if(this.remote.delete(peer)){this.send(peer,{type:'control-revoke'});this.onState({kind:'ended',peer});}if(this.requested===peer){this.requested=null;this.send(peer,{type:'control-revoke'});this.onState({kind:'ended',peer});}}
 // A request still waiting for its answer survives a rebuilt connection (the guest's app starting a screen share
 // reconnects); it expires after 60 s like any unanswered request (16.12.2026).
 disconnected(peer){if(this.pending.has(peer))void this.native?.revoke();this.pending.delete(peer);if(this.remote.delete(peer))this.onState({kind:'ended',peer});if(this.owner?.peer===peer)void this.revoke();}
 nativeState(value){if(!value.active && this.owner){const owner=this.owner;this.owner=null;this.send(owner.peer,{type:'control-revoke'});this.onState({kind:'ended',peer:owner.peer,reason:value.reason});}}
}
export function normalizedPoint(rect,width,height,clientX,clientY){
 if(!width || !height || rect.width<=0 || rect.height<=0)return null;
 const scale=Math.min(rect.width/width,rect.height/height),w=width*scale,h=height*scale;
 const x=(clientX-rect.left-(rect.width-w)/2)/w,y=(clientY-rect.top-(rect.height-h)/2)/h;
 return x>=0 && x<=1 && y>=0 && y<=1?{x,y}:null;
}
