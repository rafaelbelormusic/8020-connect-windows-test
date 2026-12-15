import{decodePCM,pcmIdentity,readPCMHeader}from'./pcm.js';
import {PCMRangeTrace} from './pcm-range-trace.js';
import{RepairReceiver,isRepairPacket,repairHeader}from'./pcm-repair.js';
const validRevision=value=>Number.isSafeInteger(value)&&value>=1;
const validId=value=>Number.isInteger(value)&&value>=0&&value<=0xffffffff;
export function audioState(source,enabled,revision){if(!validId(source)||typeof enabled!=='boolean'||!validRevision(revision))throw new Error('Ungültiger Audioquellenstatus');return {type:'source-state',source,enabled,revision};}
function stateMessage(value){
 const state=audioState(value.source,value.enabled,value.revision);
 if(value.capturedThrough!==undefined||value.rate!==undefined){
  if(!state.enabled||!Number.isSafeInteger(value.capturedThrough)||value.capturedThrough<0||!Number.isInteger(value.rate)||value.rate<8000||value.rate>192000)throw new Error('Ungültiger Audiofortschritt');
  state.capturedThrough=value.capturedThrough;state.rate=value.rate;
 }
 return state;
}
export class RevisionReceiver{
 constructor(onAudio,onRemove=()=>{},limit=8,{now=()=>performance.now(),schedule=(fn,delay)=>setTimeout(fn,delay),cancel=id=>clearTimeout(id),onError=()=>{},onLate=()=>{},reorderMs=8,maxPending=4}={}){
  if(!Number.isFinite(reorderMs)||reorderMs<0||reorderMs>8||!Number.isInteger(maxPending)||maxPending<1||maxPending>4)throw new Error('Ungültiges Audio-Sortierfenster');
  Object.assign(this,{onAudio,onRemove,limit,now,schedule,cancel,onError,onLate,reorderMs,maxPending});this.active=new Map();this.revisions=new Map();this.late=0;this.wrongRevision=0;this.gaps=0;this.reordered=0;this.reorderExpired=0;this.reorderPressure=0;this.reorderStale=0;this.reorderStaleMs=0;
  this.packetRanges=new PCMRangeTrace();this.originalPackets=0;this.originalSourceMs=0;this.sourceStale=0;this.sourceStaleMs=0;this.repair=null;this.reconstructed=0;this.repairedDelivered=0;this.repairParityReceived=0;
 }
 enableRepair(enabled=true){if(enabled){this.repair??=new RepairReceiver(this.now);}else{this.repair?.clear();this.repair=null;}}
 cancelWait(state){if(state.timer!==null)this.cancel(state.timer);state.timer=null;state.deadline=null;}
 retire(state){if(!state)return;this.cancelWait(state);state.pending.clear();}
 update(message){
  const state=stateMessage(message);if(message.type!=='source-state')throw new Error('Ungültiger Audioquellenstatus');
  const previous=this.revisions.get(state.source)??0;if(state.revision===previous&&state.enabled!==this.active.has(state.source))throw new Error('Widersprüchliche Audioquellen-Version');if(state.revision<previous)return;
  if(state.revision===previous){this.progress(state);return;}
  if(state.enabled&&!this.active.has(state.source)&&this.active.size>=this.limit)throw new Error('Zu viele Audioquellen');
  const old=this.active.get(state.source);this.repair?.forget(state.source);this.retire(old);this.active.delete(state.source);if(old||!state.enabled)this.onRemove(state.source);
  this.revisions.set(state.source,state.revision);if(state.enabled)this.active.set(state.source,{revision:state.revision,pending:new Map(),timer:null,deadline:null});
  this.progress(state);
  if(this.revisions.size>128)for(const id of this.revisions.keys())if(!this.active.has(id)){this.revisions.delete(id);if(this.revisions.size<=64)break;}
 }
 progress(message){
  const state=this.active.get(message.source);if(!state||state.revision!==message.revision||message.capturedThrough===undefined)return;
  const previous=state.watermark;if(!previous||previous.rate!==message.rate||message.capturedThrough>previous.frame){
   const now=this.now();if(!previous||previous.rate!==message.rate){state.firstProgressAt=now;state.freshAt=undefined;}
   state.progressAt=now;state.watermark={frame:message.capturedThrough,rate:message.rate};
  }
  this.expirePending(state);
 }
 stale(state,packet){
  // A later captured frame is causal evidence even without shared clocks.
  // Do not extrapolate a delayed/missing watermark into an invented packet age.
  const mark=state.watermark,end=packet.frame+packet.samples.length/packet.channels;
  if(!mark||mark.rate!==packet.rate||mark.frame-end<=packet.rate*.08)return false;
  state.issueAt=this.now();this.sourceStale++;this.sourceStaleMs+=packet.samples.length/packet.channels/packet.rate*1000;return true;
 }
 flow(){
  const now=this.now(),stalledSources=[],interruptedSources=[];
  for(const [source,state]of this.active){
   const issueAge=now-state.issueAt;if(Number.isFinite(issueAge)&&issueAge>=0&&issueAge<=2000)interruptedSources.push(source);
   const base=state.freshAt??state.firstProgressAt,progressAge=now-state.progressAt,freshAge=now-base;
   if(Number.isFinite(now)&&Number.isFinite(progressAge)&&Number.isFinite(freshAge)&&progressAge>=0&&progressAge<=2000&&freshAge>=2000)stalledSources.push(source);
  }
  return{stalledSources,interruptedSources,ranges:this.packetRanges.snapshot()};
 }
 accepts(source){return this.active.has(source);}
 deliver(state,packet){
  this.packetRanges.record(packet,'delivered',this.now());
  state.freshAt=this.now();
  if(state.sequence!==undefined){const missing=((packet.sequence-state.sequence)>>>0)-1;this.gaps+=missing;if(missing>0){state.issueAt=this.now();
   // late vs lost (fast-loss.js): remember what was skipped; an original arriving later was reordered, not lost
   state.skipped??=new Set();for(let k=1;k<=Math.min(missing,32);k++)state.skipped.add((state.sequence+k)>>>0);if(state.skipped.size>128)for(const q of state.skipped){state.skipped.delete(q);if(state.skipped.size<=96)break;}}}
  const end=state.end,rate=state.rate;state.sequence=packet.sequence;state.end=packet.frame+packet.samples.length/packet.channels;state.rate=packet.rate;
  if(end!==undefined&&rate===packet.rate){const missing=packet.frame-end;if(missing>0&&missing<=packet.rate*.08)packet.gapFrames=missing;else if(missing!==0)packet.discontinuity=true;}
  if(packet.repaired)this.repairedDelivered++;this.onAudio(packet);
 }
 expirePending(state){
  const now=this.now();for(const [sequence,entry]of state.pending){const age=now-entry.at;if(this.stale(state,entry.packet)){state.pending.delete(sequence);continue;}if(!Number.isFinite(age)||age<0||age>20){state.pending.delete(sequence);state.issueAt=this.now();this.reorderStale++;this.reorderStaleMs+=entry.packet.samples.length/entry.packet.channels/entry.packet.rate*1000;}}
 }
 drain(source,state){
  this.expirePending(state);
  while(this.active.get(source)===state&&state.pending.has((state.sequence+1)>>>0)){
   const next=(state.sequence+1)>>>0,entry=state.pending.get(next);state.pending.delete(next);this.reordered++;this.deliver(state,entry.packet);
  }
  if(this.active.get(source)===state)this.arm(source,state);
 }
 release(source,state,pressure=false){
  if(this.active.get(source)!==state)return;this.cancelWait(state);this.expirePending(state);if(!state.pending.size)return;
  const entry=[...state.pending.values()].sort((a,b)=>((a.packet.sequence-state.sequence)>>>0)-((b.packet.sequence-state.sequence)>>>0))[0];state.pending.delete(entry.packet.sequence);
  if(pressure)this.reorderPressure++;else this.reorderExpired++;this.deliver(state,entry.packet);this.drain(source,state);
 }
 arm(source,state){
  this.cancelWait(state);if(!state.pending.size)return;
  const deadline=Math.min(...[...state.pending.values()].map(entry=>entry.at))+this.reorderMs;
  if(deadline<=this.now()){this.release(source,state);return;}
  state.deadline=deadline;state.timer=this.schedule(()=>{if(this.active.get(source)!==state)return;state.timer=null;try{this.release(source,state);}catch(error){this.retire(state);this.onError(error);}},deadline-this.now());
 }
 receive(data){
  if(typeof data==='string'){if(data.length>256)throw new Error('Audioquellenstatus zu groß');this.update(JSON.parse(data));return;}
  if(isRepairPacket(data)){
   if(!this.repair)throw new Error('PCM-Paketrekonstruktion nicht freigegeben');const header=repairHeader(data),state=this.active.get(header.source);
   if(!state||state.revision!==header.revision){this.wrongRevision++;return;}this.repairParityReceived++;
   const recovered=this.repair.parity(data);if(recovered){this.reconstructed++;this.accept({...decodePCM(recovered.data),repaired:true});}return;
  }
  const packet=decodePCM(data),state=this.active.get(packet.source);this.originalPackets++;this.originalSourceMs+=packet.samples.length/packet.channels/packet.rate*1000;
  this.packetRanges.record(packet,'received',this.now());
  if(!state||packet.revision!==state.revision){this.wrongRevision++;return;}
  const recovered=this.repair?.remember(packet,data),restored=recovered?{...decodePCM(recovered.data),repaired:true}:null;
  if(restored)this.reconstructed++;
  // Initial activation has no previous sequence: still deliver a reconstructed
  // even packet before its surviving odd partner, never in reversed order.
  if(restored&&!(restored.sequence&1))this.accept(restored);
  // Opus with redundancy (pcm.js, byte 7): the packet also carries the previous frame. If that one is missing
  // (gap right before this packet, not waiting in the sorting window), rebuild it before this packet.
  if(packet.red&&state.sequence!==undefined){const prev=(packet.sequence-1)>>>0,missing=(packet.sequence-state.sequence)>>>0,frames=packet.samples.length/packet.channels;
   if(missing>=2&&missing<0x7fffffff&&!state.pending.has(prev)&&packet.frame>=frames){this.redRecovered=(this.redRecovered??0)+1;const{red,...rest}=packet;this.accept({...rest,sequence:prev,frame:packet.frame-frames,opus:red,samples:new Float32Array(packet.samples.length),redundant:true});}}
  this.accept(packet);if(restored&&(restored.sequence&1))this.accept(restored);
 }
 accept(packet){
  const state=this.active.get(packet.source);
  if(!state||packet.revision!==state.revision){this.wrongRevision++;return;}
  if(this.stale(state,packet))return;
  // A delayed event loop must not extend the advertised sorting deadline.
  if(state.deadline!==null&&this.now()>=state.deadline)this.release(packet.source,state);
  if(this.active.get(packet.source)!==state)return;
  if(state.sequence===undefined){this.deliver(state,packet);this.drain(packet.source,state);return;}
  let delta=(packet.sequence-state.sequence)>>>0;
  if(!delta||delta>0x7fffffff||state.pending.has(packet.sequence)){this.late++;if(state.skipped?.delete(packet.sequence))this.lateAfterGap=(this.lateAfterGap??0)+1;if(delta>0x7fffffff)this.onLate(packet);return;}
  if(delta===1){this.deliver(state,packet);this.drain(packet.source,state);return;}
  if(state.pending.size>=this.maxPending){this.release(packet.source,state,true);delta=(packet.sequence-state.sequence)>>>0;if(!delta||delta>0x7fffffff){this.late++;if(delta>0x7fffffff)this.onLate(packet);return;}}
  if(delta===1){this.deliver(state,packet);this.drain(packet.source,state);return;}
  state.pending.set(packet.sequence,{packet,at:this.now()});this.arm(packet.source,state);
 }
 clear(){for(const [id,state]of this.active){this.retire(state);this.onRemove(id);}this.active.clear();this.revisions.clear();this.repair?.clear();}
}
// wireOffer: the HD wire formats this receiver decodes beyond f32 (pcm.js), told to the sender as an optional field of
// every source-ack ('s16' or 's16,opus'). Earlier clients ignore it there. peerWire: what the other side offered.
export class SourceProtocol{
 constructor(sendControl,acceptState,{now=()=>performance.now(),wireOffer=''}={}){this.now=now;this.wireOffer=wireOffer;this.peerWire=new Set();this.progressAt=new Map();this.sendControl=sendControl;this.acceptState=acceptState;this.local=new Map();this.acked=new Map();this.blocked=0;}
 publish(value){const state=audioState(value.source,value.enabled,value.revision),old=this.local.get(state.source);if(old&&old.revision===state.revision&&old.enabled!==state.enabled)throw new Error('Widersprüchliche Audioquellen-Version');if(old&&old.revision>state.revision)return;
  this.local.set(state.source,state);if(old?.revision!==state.revision){this.acked.delete(state.source);this.progressAt.delete(state.source);}this.sendControl(JSON.stringify(state));
  if(this.local.size>128)for(const [id,item]of this.local)if(!item.enabled){this.local.delete(id);this.acked.delete(id);this.progressAt.delete(id);if(this.local.size<=64)break;}
 }
 progress(packet){
  // Publish independently of PCM admission, at most ten times/sec/source.
  // Optional fields on source-state remain ignorable by earlier clients.
  const header=readPCMHeader(packet),state=this.local.get(header.source),now=this.now(),last=this.progressAt.get(header.source);
  if(!state?.enabled||state.revision!==header.revision||!Number.isFinite(now)||last!==undefined&&now>=last&&now-last<100)return false;
  const capturedThrough=header.frame+header.frames;if(!Number.isSafeInteger(capturedThrough))throw new Error('Ungültiger Audiofortschritt');
  if(this.sendControl(JSON.stringify({...state,capturedThrough,rate:header.rate}),true)===false)return false;
  this.progressAt.set(header.source,now);return true;
 }
 announce(){for(const state of this.local.values())this.sendControl(JSON.stringify(state));}
 // Tell the sender a changed offer now (fast-loss.js hold/retry): one ack per known source revision of the other side.
 reoffer(revisions){for(const [source,revision] of revisions)if(validId(source)&&validRevision(revision))this.sendControl(JSON.stringify({type:'source-ack',source,revision,wire:this.wireOffer}));}
 receive(raw){
  if(typeof raw!=='string'||raw.length>256)throw new Error('Ungültige Audio-Steuernachricht');const value=JSON.parse(raw);
  if(value.type==='source-state'){const state=stateMessage(value);this.acceptState(JSON.stringify(state));this.sendControl(JSON.stringify({type:'source-ack',source:state.source,revision:state.revision,...(this.wireOffer?{wire:this.wireOffer}:{})}));}
  else if(value.type==='source-ack'&&validId(value.source)&&validRevision(value.revision)){if(typeof value.wire==='string'&&value.wire.length<=32)this.peerWire=new Set(value.wire.split(',').filter(f=>['s16','opus','red','fast','hold'].includes(f)));if(this.local.get(value.source)?.revision===value.revision)this.acked.set(value.source,value.revision);}
  else throw new Error('Ungültige Audio-Steuernachricht');
 }
 canSend(packet){const identity=pcmIdentity(packet),state=this.local.get(identity.source);const okay=!!state?.enabled&&state.revision===identity.revision&&this.acked.get(identity.source)===identity.revision;if(!okay)this.blocked++;return okay;}
 clear(){this.local.clear();this.acked.clear();this.progressAt.clear();}
}
