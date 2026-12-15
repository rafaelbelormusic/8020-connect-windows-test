// Dynamic WebRTC audio jitterBufferTarget controller for Blitz mode (opus & speech).
const HOLD_MS=15000,MIN_MS=14,MAX_IDEAL_MS=45,MAX_MS=80,STEP_DOWN_MS=6;
function fallbackMetric(metrics){
 if(!Array.isArray(metrics)||!metrics.length)return null;
 const avg=key=>{
  let sum=0,count=0;
  for(const row of metrics){const v=row?.[key];if(Number.isFinite(v)){sum+=v;count++;}}
  return count?sum/count:undefined;
 };
 return{jitterMs:avg('jitterMs'),concealedPercent:avg('concealedPercent'),packetsLost:avg('packetsLost')};
}
function metricFor(receiver,mid,metrics){
 if(!Array.isArray(metrics)||!metrics.length)return null;
 const trackId=receiver.track?.id;
 const matched=metrics.find(row=>(trackId!=null&&row?.trackId===trackId)||(mid!==null&&row?.mid===mid));
 return matched??fallbackMetric(metrics);
}
function activeAudioReceivers(peer){
 const seen=new Set(),list=[];
 const collect=(receiver,mid=null)=>{
  if(!receiver||seen.has(receiver))return;
  seen.add(receiver);
  if(receiver.track?.kind==='audio'&&receiver.track.readyState==='live')list.push({receiver,mid});
 };
 if(typeof peer?.pc?.getTransceivers==='function')for(const t of peer.pc.getTransceivers()??[])collect(t?.receiver,t?.mid??null);
 if(typeof peer?.pc?.getReceivers==='function')for(const r of peer.pc.getReceivers()??[])collect(r,null);
 return list;
}
function applyTarget(receiver,value){
 try{receiver.jitterBufferTarget=value;return true;}catch{return false;}
}
export class AudioJitterTarget{
 constructor(){this.peers=new Map();this.applied=new WeakMap();}
 appliedFor(receiver){return this.applied.has(receiver)?this.applied.get(receiver):null;}
 syncPeer(peer,{blitz=false,metrics=[],now=performance.now()}={}){
  if(!peer)return;
  if(!blitz){this.forget(peer);return;}
  let states=this.peers.get(peer);
  if(!states){states=new Map();this.peers.set(peer,states);}
  const active=activeAudioReceivers(peer),liveSet=new Set(active.map(x=>x.receiver));
  for(const [receiver,state]of states)if(!liveSet.has(receiver)){
   if(state.target!=null)applyTarget(receiver,null);
   this.applied.delete(receiver);states.delete(receiver);
  }
  for(const {receiver,mid}of active){
   let state=states.get(receiver);
   if(!state){state={target:undefined,holdUntil:0,lastLost:null};states.set(receiver,state);}
   const row=metricFor(receiver,mid,metrics);
   const lost=Number.isFinite(row?.packetsLost)&&row.packetsLost>=0?row.packetsLost:null;
   const lostDelta=lost!==null&&state.lastLost!==null?Math.max(0,lost-state.lastLost):0;
   if(lost!==null)state.lastLost=lost;
   const concealed=Number.isFinite(row?.concealedPercent)?row.concealedPercent:0;
   const jitter=Number.isFinite(row?.jitterMs)?row.jitterMs:8;
   const ideal=Math.max(MIN_MS,Math.min(MAX_IDEAL_MS,Math.round(jitter*2+8)));
   let next;
   if(concealed>3||lostDelta>=3){next=null;state.holdUntil=now+HOLD_MS;}
   else if(concealed>.5||lostDelta>0){
    next=state.target===null&&now<state.holdUntil?null:Math.min(MAX_MS,(state.target??ideal)+20);
    state.holdUntil=now+HOLD_MS;
   }else{
    if(state.target===undefined)next=ideal;
    else if(state.target===null)next=now<state.holdUntil?null:Math.max(ideal,MAX_MS-STEP_DOWN_MS);
    else if(ideal>=state.target)next=ideal;
    else next=now<state.holdUntil?state.target:Math.max(ideal,state.target-STEP_DOWN_MS);
   }
   const changed=state.target===undefined||(next===null)!==(state.target===null)||(typeof next==='number'&&typeof state.target==='number'&&Math.abs(next-state.target)>=1);
   if(changed&&applyTarget(receiver,next)){state.target=next;this.applied.set(receiver,next);}
  }
 }
 forget(peer){
  const states=this.peers.get(peer);
  if(!states)return;
  for(const [receiver,state]of states){
   if(state.target!=null)applyTarget(receiver,null);
   this.applied.delete(receiver);
  }
  this.peers.delete(peer);
 }
 clear(){for(const peer of [...this.peers.keys()])this.forget(peer);}
}