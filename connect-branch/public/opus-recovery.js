import {OpusCounterWatchdog} from './opus-watchdog.js';
import {collectOutbound,collectInbound,validateCounterMessage} from './opus-stream-counters.js';
// Private candidate. Call once per periodic tick. A peer must explicitly
// announce capability; unsupported clients continue the existing audio path.
export class OpusRecoveryCoordinator {
 constructor({now=()=>performance.now(),current,active,localSources,remoteSources,mounts,request,report=()=>{}}){Object.assign(this,{now,current,active,localSources,remoteSources,mounts,request,report});this.peers=new WeakMap();}
 clear(){this.peers=new WeakMap();}
 state(peer){let s=this.peers.get(peer);if(!s){s={busy:false,seq:0,incoming:null,watches:new Map()};this.peers.set(peer,s)}return s}
 usable(peer){return this.active()&&this.current(peer)&&peer.pc?.connectionState==='connected'&&peer.control?.readyState==='open'&&peer.opusRecoverySupported===true}
 receive(peer,value){if(!this.current(peer)||peer.opusRecoverySupported!==true)return false;const message=validateCounterMessage(value),state=this.state(peer),now=this.now();if(!message||!Number.isFinite(now)||message.sequence<=(state.incoming?.message.sequence??-1))return false;state.incoming={message,at:now};return true}
 async poll(peer){
  const state=this.state(peer);if(!this.usable(peer)){state.incoming=null;state.watches.clear();return false}if(state.busy)return false;state.busy=true;
  try{
   const outbound=await collectOutbound(this.localSources(),peer.pc.getSenders());if(!this.usable(peer))return false;
   if(peer.control.bufferedAmount>4096)return false;
   peer.control.send(JSON.stringify({type:'opus-counter-v1',sequence:++state.seq,sources:outbound}));
   const initialSources=this.remoteSources(peer),initialMounts=this.mounts(peer);const inbound=await collectInbound(initialSources,initialMounts);if(!this.usable(peer))return false;const currentSources=this.remoteSources(peer),currentMounts=this.mounts(peer);
   const incoming=state.incoming,age=incoming?this.now()-incoming.at:undefined,current=new Set();
   for(const row of inbound){
    const eligible=s=>s.stream===row.stream&&s.mode==='speech'&&!s.muted&&!s.unavailable;
    const beforeSource=initialSources.filter(eligible),afterSource=currentSources.filter(eligible),before=initialMounts.filter(m=>m.stream===row.stream&&m.track?.readyState==='live'),after=currentMounts.filter(m=>m.stream===row.stream&&m.track?.readyState==='live');
    if(beforeSource.length!==1||afterSource.length!==1||before.length!==1||after.length!==1||before[0].track!==after[0].track||before[0].transceiver?.receiver!==after[0].transceiver?.receiver)continue;
    current.add(row.stream);let watch=state.watches.get(row.stream);
    if(watch&&(watch.observedTrack!==before[0].track||watch.observedReceiver!==before[0].transceiver?.receiver)){state.watches.delete(row.stream);watch=null;}
    if(!watch){watch=new OpusCounterWatchdog({now:this.now,recover:()=>{if(!this.usable(peer))return false;const ok=this.request(peer,row.stream)===true;this.report({kind:'requested',ok});return ok}});watch.observedTrack=before[0].track;watch.observedReceiver=before[0].transceiver?.receiver;state.watches.set(row.stream,watch)}
    const sent=incoming?.message.sources.find(s=>s.stream===row.stream)?.packets;
    watch.observe({active:true,connected:true,controlOpen:true,sourceEligible:true,sent,received:row.packets,senderAgeMs:age});
   }
   for(const id of state.watches.keys())if(!current.has(id))state.watches.delete(id);
   return true;
  }catch{return false}finally{state.busy=false}
 }
}
