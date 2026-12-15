// Transport recovery retains current room authority and local capture ownership.
// Only consecutive, recently observed faults justify an automatic restart.
export class MediaRecovery {
 constructor({now=()=>performance.now(),onRecover=()=>{}}={}){this.now=now;this.onRecover=onRecover;this.owner=null;this.active=false;this.bad=new Map();this.tries=[];this.lastTry=-Infinity;this.observedAt=null;this.lastReason=null;this.failed=false;this.repaired=new Map();this.useless=new Map();this.stall=new Map();this.starts=new Map();}
 begin(owner){if(typeof owner!=='string'||!owner)return;if(owner!==this.owner){this.owner=owner;this.repaired.clear();this.useless.clear();this.stall.clear();this.starts.clear();this.tries=[];this.lastTry=-Infinity;this.lastReason=null;this.failed=false;this.bad.clear();this.observedAt=null;}this.active=true;}
 stop(){this.active=false;this.bad.clear();this.stall.clear();this.observedAt=null;}
 prune(now){this.tries=this.tries.filter(at=>now<at||now-at<300000);}
 snapshot(){const now=this.now();this.prune(now);return{active:this.active,attempts:this.tries.length,automaticLimited:this.tries.length>=3,waitMs:Number.isFinite(now)?Math.max(0,this.lastTry+10000-now):10000,lastReason:this.lastReason,failed:this.failed};}
 request({ready=false}={}){const now=this.now();if(!this.active||!ready||!Number.isFinite(now)||now-this.lastTry<10000)return false;return this.recover('manual',now);}
 // A link that never carried HD cleanly since it connected. Healthy links are clean after
 // at most 3.5 s (measured); weak and far ones never were. Judged once per participant.
 // The far-route shortcut is for 60 ms channels only: with the 250 ms PCM lifetime a 150 ms route
 // carries HD after 1.2-1.3 s of empty playout (4.12.2026, run 47228148294) while this shortcut moved
 // it to Opus after 3 s (run 47226467858, 4 of 4 calls); there the standstill rule and hd-degrade.js decide.
 begun(peer,now,gap){
  if(typeof peer.id!=='string')return;let s=this.starts.get(peer.id);
  if(!s){if(!peer.connected)return;if(this.starts.size>=32)this.starts.delete(this.starts.keys().next().value);s={at:now,dead:0,far:new Set(),done:false,hopeless:false};this.starts.set(peer.id,s);}
  if(s.done)return;const age=now-s.at;if(!peer.connected||age<0||age>15000||gap>2500){s.done=true;return;}
  const dead=peer.audioUnresponsive===true||peer.audioStarved===true,bad=dead||peer.audioInterrupted===true;
  if(dead)s.dead+=gap;if(peer.longLifetime!==true&&Number.isFinite(peer.rtt)&&peer.rtt>=180&&Number.isFinite(peer.rttAt)&&peer.rttAt>=s.at)s.far.add(peer.rttAt);
  if(!peer.expectedAudio&&!peer.audioStarved)return;
  if(age>=3600&&!bad){s.done=true;return;}
  if(bad&&age>=1500&&s.far.size>=2||age>=5000&&bad&&s.dead>=1500){s.done=true;s.hopeless=true;}
 }
 // Music that stood still for ten seconds where a rebuild cannot help, or never started.
 hopeless(){const now=this.now();return[...new Set([...[...this.starts].filter(([,s])=>s.hopeless).map(([id])=>id),...[...this.stall].filter(([,value])=>value.hopeless&&now-value.at>=10000).map(([id])=>id)])];}
 // The fallback has dealt with it.
 handled(id){const s=this.starts.get(id);if(s)s.hopeless=false;}
 recover(reason,now,ids=[]){this.lastTry=now;this.tries.push(now);this.bad.clear();this.lastReason=reason;this.failed=false;try{this.failed=this.onRecover(reason,ids)===false;}catch{this.failed=true;}return !this.failed;}
 update({ready=false,enabled=false,watch=enabled,start=true,peers=[]}={}){
  const now=this.now(),gap=this.observedAt===null?0:now-this.observedAt;this.observedAt=Number.isFinite(now)?now:null;
  if(!Number.isFinite(now)||gap<0||gap>2500||!this.active||!ready||!enabled&&!watch){this.bad.clear();this.stall.clear();return false;}
  if(!enabled)this.bad.clear();
  if(start)for(const peer of peers.slice(0,8))this.begun(peer,now,gap);
  this.prune(now);const current=new Set(),known=new Map(peers.map(peer=>[peer.id,peer]));
  // The clock keeps running while a rebuilt link reconnects; only an answer on the music
  // channel, or a participant who left, ends the stall.
  for(const [id,stall] of this.stall){
   const peer=known.get(id);stall.hopeless=false;
   if(!peer||!peer.connected){stall.down=true;if((stall.gone??=now)+8000<=now)this.stall.delete(id);continue;}
   stall.gone=undefined;if(stall.down||stall.link!==peer.link){stall.link=peer.link;stall.down=false;stall.rebuilt=true;stall.since=now;}
   const faulty=peer.audioStarved||peer.audioUnresponsive;
   if(!faulty&&peer.replied!==false)this.stall.delete(id);
  }
  for(const [id,at] of this.useless)if(now<at||now-at>=300000)this.useless.delete(id);
  for(const peer of peers.slice(0,8)){
   if(typeof peer.id!=='string'||!peer.connected||!(peer.audioStarved||peer.audioUnresponsive&&(peer.backlog||peer.expectedAudio)))continue;
   // Timed for the Opus fallback even where a rebuild is pointless or must wait.
   const stall=this.stall.get(peer.id)??{at:now,since:now,link:peer.link};
   stall.hopeless=peer.farRoute===true||peer.engaged===true||!enabled||this.useless.has(peer.id)||this.tries.length>=3||stall.rebuilt===true&&now-stall.since>=3500;this.stall.set(peer.id,stall);
   if(!enabled)continue;
   // Rebuilding ends screen control; it waits until that is over.
   if(peer.engaged)continue;
   // Too far for lossless music: only the route itself could change that.
   if(peer.farRoute)continue;
   if(this.useless.has(peer.id))continue;
   current.add(peer.id);if(!this.bad.has(peer.id))this.bad.set(peer.id,now);
  }
  for(const id of this.bad.keys())if(!current.has(id))this.bad.delete(id);
  if(this.tries.length>=3||now-this.lastTry<30000)return false;
  const stalled=[...this.bad].filter(([,at])=>now-at>=10000).map(([id])=>id),ids=[];
  // Stalled again soon after a rebuild: the route is too slow, another one would only interrupt.
  for(const id of stalled){const at=this.repaired.get(id);if(at!==undefined&&now>=at&&now-at<60000){this.useless.set(id,now);this.bad.delete(id);}else ids.push(id);}
  if(ids.length){for(const id of ids)this.repaired.set(id,now);return this.recover('automatic',now,ids);}
  return false;
 }
}
