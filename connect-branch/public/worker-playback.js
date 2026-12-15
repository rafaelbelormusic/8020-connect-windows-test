import {AudioEvents} from './audio-events.js';
import {RevisionReceiver} from './realtime-audio.js';
import {PlayoutMetrics} from './playout-metrics.js';
import {PCMReceiver} from './source-state.js';
import {OpusSourceDecoder} from './pcm-opus.js';
// Receives channel data and feeds AudioWorklet ports without an intervening UI task.
export class WorkerPlayback {
  constructor(id,emit,enabled=false,{realtime=false,now=()=>performance.now(),reorder={}}={}) {
    this.id=id; this.emit=emit; this.enabled=enabled; this.slots=new Map(); this.serial=0;
    this.received=0; this.waiting=0; this.prerollDropped=0;this.playout=new PlayoutMetrics();
    this.events=new AudioEvents(32,{fairKinds:true});this.now=now;this.setupMaximumMs=80;this.setupExpiredPackets=0;this.setupExpiredMs=0;
    this.registry=new (realtime?RevisionReceiver:PCMReceiver)(packet=>this.audio(packet),source=>this.stop(source),8,{now,...reorder,onError:error=>this.emit({type:'packet-error',id:this.id,error:error.message}),onLate:packet=>this.fillQueuedGap(packet)});
    if(realtime)this.registry.enableRepair(true);
    this.decoders=new Map();this.wireCounts={f32:0,s16:0,opus:0};this.opusErrors=0;
  }
  receive(data) { this.registry.receive(data); }
  // Opus over the HD channel (pcm-opus.js): decoded here, after reordering, strictly in sequence order; the
  // decoded packet then takes the same way as PCM. One decoder per source, replaced with a new player.
  audio(packet) {
    if(!this.enabled) { this.waiting++; return; }
    this.wireCounts[packet.format??'f32']=(this.wireCounts[packet.format??'f32']??0)+1;
    if(packet.opus){
      let decoder=this.decoders.get(packet.source);
      if(decoder&&(decoder.rate!==packet.rate||decoder.channels!==packet.channels)){decoder.close();decoder=null;}
      if(!decoder){decoder=new OpusSourceDecoder({rate:packet.rate,channels:packet.channels,onPacket:decoded=>{if(this.decoders.get(packet.source)===decoder&&this.enabled)this.pcm(decoded);},onError:error=>{this.opusErrors++;this.emit({type:'packet-error',id:this.id,error:'Opus: '+error.message});}});this.decoders.set(packet.source,decoder);}
      decoder.decode(packet);return;
    }
    this.pcm(packet);
  }
  pcm(packet) {
    this.received++;
    let slot=this.slots.get(packet.source);
    if(slot && (slot.rate!==packet.rate || slot.channels!==packet.channels)){this.stop(packet.source);slot=null;}
    if(!slot) {
      slot={request:++this.serial,port:null,pending:[],rate:packet.rate,channels:packet.channels}; this.slots.set(packet.source,slot);
      this.emit({type:'player-needed',id:this.id,source:packet.source,request:slot.request,rate:packet.rate,channels:packet.channels});
    }
    if(slot.port) this.forward(slot,packet);
    else { slot.pending.push({packet,receivedAt:this.now()}); if(slot.pending.length>2) { slot.pending.shift(); this.prerollDropped++; } }
  }
  fillQueuedGap(packet){
    const slot=this.slots.get(packet.source);
    // A late original must never create or reactivate a player.
    if(!this.enabled||!slot?.port||slot.rate!==packet.rate||slot.channels!==packet.channels||packet.opus)return;
    slot.port.postMessage({...packet,fillQueuedGap:true},[packet.samples.buffer]);
  }
  forward(slot,packet){
    const at=this.now(),gap=at-slot.forwardedAt;
    packet.forwardGapMs=Number.isFinite(gap)&&gap>=0&&gap<=60000?gap:null;
    slot.forwardedAt=at;slot.port.postMessage(packet,[packet.samples.buffer]);
  }
  bind(source,request,port) {
    const slot=this.slots.get(source);
    if(!slot || slot.request!==request || !this.enabled || !this.registry.accepts(source)) { port.postMessage({dispose:true}); port.close(); return; }
    slot.port=port;
    port.onmessage=({data})=>{
      if(this.slots.get(source)!==slot)return;
      if(data.type==='player-fault'){this.setEnabled(false);this.emit({type:'player-fault',id:this.id,source,error:data.error});}
      else if(data.type==='playout-stats'){
        this.playout.update(source+':'+slot.request,data);
      }else if(data.kind){this.events.record(data.kind,source,this.now(),{renderFrame:data.renderFrame,outputRate:data.outputRate,sequence:data.sequence,queuedMs:data.queuedMs,reserveMs:data.reserveMs});this.emit({type:'player-issue',id:this.id,kind:data.kind});}
    };
    port.start?.();
    const boundAt=this.now();
    for(const {packet,receivedAt} of slot.pending){
      // The worklet stamps its own arrival time. Expire earlier setup residence
      // here, using only this Worker's monotonic clock, before forwarding.
      const age=boundAt-receivedAt;
      if(!Number.isFinite(age)||age<0||age>this.setupMaximumMs){
        this.prerollDropped++;this.setupExpiredPackets++;
        this.setupExpiredMs+=packet.samples.length/packet.channels/packet.rate*1000;
      }else this.forward(slot,packet);
    }
    slot.pending=[];
  }
  stop(source) {
    this.decoders.get(source)?.close();this.decoders.delete(source);
    const slot=this.slots.get(source); if(!slot) return;
    this.slots.delete(source);this.playout.retire(source+':'+slot.request); slot.pending=[];
    if(slot.port) { slot.port.postMessage({dispose:true}); slot.port.onmessage=null; slot.port.close(); }
    this.emit({type:'player-removed',id:this.id,source,request:slot.request});
  }
  setEnabled(enabled) { this.enabled=enabled; if(!enabled) for(const source of [...this.slots.keys()]) this.stop(source); }
  metrics(){return {...this.playout.snapshot(),wire:{...this.wireCounts,opusErrors:this.opusErrors,opus:[...this.decoders.values()].map(d=>d.snapshot()).reduce((a,d)=>({decoded:a.decoded+d.decoded,concealedFrames:a.concealedFrames+d.concealedFrames,errors:a.errors+d.errors}),{decoded:0,concealedFrames:0,errors:0}),opusPackets:this.wireCounts.opus},events:this.events.snapshot(),setupExpiredPackets:this.setupExpiredPackets,setupExpiredMs:this.setupExpiredMs};}
  close() { this.registry.clear(); for(const source of [...this.slots.keys()]) this.stop(source); }
}
