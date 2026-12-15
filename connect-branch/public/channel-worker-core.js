import {AudioEvents} from './audio-events.js';
import {PCMRangeTrace} from './pcm-range-trace.js';
import {PCMSendMetrics} from './pcm-send-metrics.js';
import {RepairTransport} from './pcm-repair.js';
import {CaptureClock} from './capture-clock.js';
import {CaptureHandoff} from './capture-handoff.js';
import {SourceProtocol,audioState} from './realtime-audio.js';
import {channelEvent} from './channel-lifecycle.js';
import {ChannelProbe} from './channel-probe.js';
import {WorkerPlayback} from './worker-playback.js';
import {encodePCM} from './pcm.js';
import {pcmQueueBudget,opusQueueBudget} from './transport-budget.js';
import {sourceState} from './source-state.js';
import {PcmLinkGate} from './pcm-link-gate.js';
import {OpusSourceEncoder,opusSupport,OPUS_DEFAULTS} from './pcm-opus.js';
import {FastLossGuard} from './fast-loss.js';
import {FastBitrateAdapt,linkFastBitrateCap} from './fast-bitrate.js';
// HD wire format per link (experiments A/B, 6.12.2026, pcm.js): the main page sets the wish ('wire' command from
// localStorage 8020-hd-wire, default f32); a link uses it only when its receiver offered it in a source-ack.
// 'fast' in the receiver's offer: it wants the fast way even if this side's own wish is f32 (switch 8020-fast-way on the
// receiver, e.g. the host). 'hold' is not a format: the receiver asks to hold the link (fast-loss.js), see holdFor().
export function linkWire(want,peerWire,{opusReady=false}={}){
 if(peerWire?.has('fast')&&opusReady&&peerWire.has('opus'))return'opus';
 if(want==='s16'&&peerWire?.has('s16'))return's16';
 if(want==='opus'&&opusReady&&peerWire?.has('opus'))return'opus';
 return'f32';
}
// No DOM, microphone or signaling access. This owns only transferred PCM channels.
export class ChannelWorkerCore {
  constructor(emit, now=()=>performance.timeOrigin+performance.now(),{reorder={},codecs=globalThis}={}) {this.codecs=codecs;this.wire={want:'f32',bitrate:OPUS_DEFAULTS.bitrate,frameMs:OPUS_DEFAULTS.frameMs,red:true,lossGuard:true,adapt:true};this.wireOffer='s16';this.opusEncode=false;this.opusDecode=false;this.wireReady=opusSupport(codecs).then(support=>{this.opusEncode=support.encode;this.opusDecode=support.decode;this.refreshOffers();}).catch(()=>{}); this.captureTrace=null;this.captureEvents=new AudioEvents(32,{fairKinds:true});this.reorder=reorder; this.channels = new Map(); this.sources=new Map(); this.emit = emit; this.now=now; this.audioEnabled=false; this.fallbackNeeded=false; this.sourceStates=new Map();this.graphRevision=0;this.fallbackRealtime=false;this.captureClockEnabled=true;this.rawMaxCaptureDelay=0;this.maxCaptureDelay=0; this.lateCaptureBlocks=0;this.delayedCapturePackets=0;this.delayedCaptureMs=0;this.expiredCapturePackets=0;this.expiredCaptureMs=0; }
  offerFor(peer){return['s16',...(this.opusDecode?['opus','red']:[]),...(this.opusDecode&&this.wire.fast?['fast']:[]),...(peer?.lossGuard?.hold?['hold']:[])].join(',');}
  refreshOffers(){for(const peer of this.channels.values())if(peer.protocol){const offer=this.offerFor(peer);if(offer!==peer.protocol.wireOffer){peer.protocol.wireOffer=offer;peer.protocol.reoffer(peer.playback.registry.revisions??new Map());}}}
  // A link is held only by the main page (pcm-hold): group tiers, or the receiver's loss guard ('hold' in its offer) once
  // RTP runs (link-handover.js). Holding here at once left a hole until the page had built the RTP way.
  applyHold(peer){if(!peer?.protocol)return;const hold=peer.mainHold===true;for(const state of peer.gate.setHold(hold)){peer.repairTx.forget(state.source);if(peer.channel.readyState==='open')peer.protocol.publish(state);}this.syncOpusBitrate();}
  effectiveOpusBitrate(){
    let min=this.wire.bitrate;
    let found=false;
    for(const peer of this.channels.values()){
      if(!peer.realtime||peer.gate?.hold||peer.channel.readyState!=='open'||linkWire(this.wire.want,peer.protocol?.peerWire,{opusReady:this.opusEncode})!=='opus')continue;
      if(peer.fastBitrate){min=found?Math.min(min,peer.fastBitrate.current().bitrate):peer.fastBitrate.current().bitrate;found=true;}
    }
    return min;
  }
  syncOpusBitrate(){
    const target=this.effectiveOpusBitrate();
    for(const source of this.sources.values())source.opus?.setBitrate?.(target);
    return target;
  }
  emitFastBitrate(id,peer,snap){
    this.emit({type:'fast-bitrate',id,...snap,effectiveBitrate:this.effectiveOpusBitrate(),probeRttMs:peer.probe?.latest??null,backlog:peer.skipped});
  }
  command(message) {
    const timing=this.captureHandoff,from=timing?this.now():0;
    if(timing&&message.type==='stats')timing.heartbeat(from);
    try{return this.processCommand(message);}finally{timing?.task(message.type,from,this.now());}
  }
  sendChannel(channel,data){
    const timing=this.captureHandoff,from=timing?this.now():0;
    try{return channel.send(data);}finally{timing?.task('rtc-send',from,this.now());}
  }
  processCommand(message) {
    const {type, id} = message;
    if(type==='capture-trace')this.captureTrace=message.enabled===true?new PCMRangeTrace(64):null;
    else if(type==='wire'){const want=['s16','opus'].includes(message.want)?message.want:'f32';this.wire={want,fast:message.fast===true,red:message.red!==false,lossGuard:message.lossGuard!==false,adapt:message.adapt!==false,bitrate:Number.isInteger(message.bitrate)&&message.bitrate>=16000&&message.bitrate<=256000?message.bitrate:OPUS_DEFAULTS.bitrate,frameMs:[5,10,20].includes(message.frameMs)?message.frameMs:OPUS_DEFAULTS.frameMs};if(want!=='opus'){for(const source of this.sources.values()){source.opus?.close();source.opus=null;}}for(const peer of this.channels.values())peer.fastBitrate?.reconfigure({baseBitrate:this.wire.bitrate,baseRed:this.wire.red,enabled:this.wire.adapt});this.syncOpusBitrate();this.refreshOffers();}
    else if(type==='peer-link'){const peer=this.channels.get(id);if(peer?.fastBitrate){const cap=linkFastBitrateCap({cap:message.cap,outgoingKbit:message.outgoingKbit,video:message.video===true});const changed=peer.fastBitrate.update({cap});if(changed){this.syncOpusBitrate();this.emitFastBitrate(id,peer,changed);}}}
    else if(type==='probe-enable') this.channels.get(id)?.probe.enable();
    else if(type==='repair-send'){const peer=this.channels.get(id);if(peer?.realtime)peer.repairTx.setEnabled(message.enabled);}
    else if(type==='fallback-needed'){this.fallbackNeeded=message.needed;this.fallbackRealtime=!!message.realtime;if(this.fallbackNeeded)for(const state of this.sourceStates.values())this.emit({type:'fallback-state',data:this.fallbackRealtime?JSON.stringify(state):sourceState(state.source,state.enabled)});}
    else if(type==='audio-control'){const peer=this.channels.get(id);if(peer?.protocol)try{peer.protocol.receive(message.data);}catch(error){this.emit({type:'packet-error',id,error:error.message});}}
    else if(type==='control-open'){const peer=this.channels.get(id);if(peer?.protocol){for(const state of this.sourceStates.values())peer.protocol.publish(peer.gate.state(state));peer.protocol.announce();}}
    // HD held on this link only (pcm-link-gate.js, group-tier.js): its sources are published again with a new revision.
    else if(type==='pcm-hold'){const peer=this.channels.get(id);if(peer?.protocol){peer.mainHold=message.hold===true;this.applyHold(peer);}}
    else if(type==='capture-clock-reset'){this.captureClockEnabled=message.enabled!==false;for(const source of this.sources.values())source.clock.invalidate();}
    else if(type==='audio-active') { this.audioEnabled=message.enabled; for(const p of this.channels.values()) p.playback.setEnabled(message.enabled); }
    else if(type==='cancel-player') { const p=this.channels.get(id); if(p?.playback.slots.get(message.source)?.request===message.request) p.playback.stop(message.source); }
    else if(type==='bind-player') { const p=this.channels.get(id); if(p) p.playback.bind(message.source,message.request,message.port); else { message.port.postMessage({dispose:true}); message.port.close(); } }
    else if(type==='source-attach') {
      this.removeSource(message.source);
      const source={id:message.source,port:message.port,muted:true,channels:2,sequence:0,revisionBase:message.revisionBase??(++this.graphRevision*1048576),transitions:0,stateKnown:false,clockOrigin:message.clockOrigin,clock:new CaptureClock(this.now)};
      this.sources.set(source.id,source);
      source.port.onmessage=({data})=>this.capture(source,data);
      source.port.start?.();
    } else if(type==='source-detach') this.removeSource(message.source);
    else if (type === 'attach') {
      this.detach(id);
      const channel=message.channel;
      const peer={gate:new PcmLinkGate(),repairTx:new RepairTransport(this.now),sendMetrics:new PCMSendMetrics(this.now),channel, peakBuffered:0, skipped:0,lastSkippedForAdapt:0,lastOpusBudget:0,playback:new WorkerPlayback(id,this.emit,this.audioEnabled,{realtime:!!message.realtime,now:this.now,reorder:this.reorder}),realtime:!!message.realtime};
      if(peer.realtime)peer.protocol=new SourceProtocol((data,optional)=>this.emit({type:'audio-control',id,data,optional}),data=>peer.playback.receive(data),{now:this.now,wireOffer:this.offerFor(null)});if(peer.realtime){peer.lossGuard=new FastLossGuard({now:this.now});peer.fastBitrate=new FastBitrateAdapt({baseBitrate:this.wire.bitrate,baseRed:this.wire.red,enabled:this.wire.adapt,now:this.now});} peer.probe=new ChannelProbe(data=>{if(channel.readyState==='open')this.sendChannel(channel,data);},{now:this.now}); this.channels.set(id,peer);
      try{if(channel.binaryType!=='arraybuffer')channel.binaryType='arraybuffer';}catch{}
      const state=()=>{ if(channel.readyState==='open'){if(peer.protocol){for(const state of this.sourceStates.values())peer.protocol.publish(peer.gate.state(state));}else for(const source of this.sources.values())this.sendChannel(channel,sourceState(source.id,!source.muted));} this.emit({type:'state',id,state:channel.readyState}); };
      channel.onopen=state;
      channel.onclose=()=>{ peer.probe.close(); peer.playback.close(); state(); if(this.channels.get(id)===peer) this.channels.delete(id); };
      channel.onerror=event=>this.emit({type:'connection-event',id,event:channelEvent(event)});
      channel.onmessage=event=>{const timing=this.captureHandoff,from=timing?this.now():0;try{if(!peer.probe.receive(event.data)){if(peer.realtime&&typeof event.data==='string')throw new Error('Audio-Steuerdaten auf falschem Kanal');peer.playback.receive(event.data);}}catch(error){this.emit({type:'packet-error',id,error:error.message});}finally{timing?.task('receive',from,this.now());}};
      state();
    } else if (type === 'detach') this.detach(id);
    else if (type === 'send') {
      const peer=this.channels.get(id); if(!peer || peer.channel.readyState!=='open') return;
      const {channel}=peer;
      let data=message.data;
      if(peer.protocol){if(typeof data==='string'){const state=JSON.parse(data);peer.repairTx.forget(state.source);peer.protocol.publish(peer.gate.state(state));return;}data=peer.gate.packet(data);if(data===null)return;peer.protocol.progress(data);if(!peer.protocol.canSend(data)){peer.sendMetrics.record(data,'blocked');return;}}
      peer.peakBuffered=Math.max(peer.peakBuffered,channel.bufferedAmount);
      // Read the actual channel queue here, not an asynchronously mirrored value.
      if (typeof data !== 'string' && channel.bufferedAmount > message.budget) {
        peer.skipped++;peer.sendMetrics.record(data,'backlog'); return;
      }
      try { this.sendChannel(channel,data);peer.sendMetrics.record(data,'accepted');if(typeof data!=='string')peer.repairTx.afterSend(data,channel,message.budget); }
      catch (error) { peer.sendMetrics.record(data,'error');this.emit({type:'connection-event',id,event:channelEvent(error)}); }
    } else if(type==='stats') {
      for(const [key,p] of this.channels) { if(p.channel.readyState==='open')p.probe.tick();if(p.lossGuard&&this.wire.lossGuard!==false){const was=p.lossGuard.hold,opus=p.playback.wireCounts?.opus??0,arriving=(p.playback.registry.originalPackets??0)>0;
        // with the fast-way switch also a link where packets arrive but (almost) none can be played: relay over TCP, 290 ms
        if(opus>0||was||this.wire.fast&&arriving){{const now=this.now(),dt=p.lossAt?Math.min(1000,Math.max(0,now-p.lossAt)):0;p.lossAt=now;p.lossExpected=(p.lossExpected??0)+(p.gate?.hold?0:(p.playback.registry.active?.size??0)*dt/10*.9);p.lossGuard.update({packets:opus>0?opus:(p.playback.received??0),gaps:p.playback.registry.gaps??0,expected:p.lossExpected});}if(was!==p.lossGuard.hold){this.emit({type:'fast-loss',id:key,...p.lossGuard.snapshot()});this.refreshOffers();}}}
        if(p.fastBitrate&&p.realtime&&!p.gate?.hold&&p.channel.readyState==='open'&&linkWire(this.wire.want,p.protocol?.peerWire,{opusReady:this.opusEncode})==='opus'){
          const backlogDelta=Math.max(0,p.skipped-(p.lastSkippedForAdapt??0));p.lastSkippedForAdapt=p.skipped;
          const bufferedRatio=p.lastOpusBudget>0?p.channel.bufferedAmount/p.lastOpusBudget:0;
          const pm=p.probe.metrics();
          const changed=p.fastBitrate.update({backlogDelta,bufferedRatio,probeRttMs:pm.rtt??null,unresponsive:pm.unresponsive===true});
          if(changed){this.syncOpusBitrate();this.emitFastBitrate(key,p,changed);}
        }
        this.emit({type:'stats',id:key,send:p.sendMetrics.snapshot(),repair:p.repairTx.snapshot(),buffered:p.channel.bufferedAmount,peak:p.peakBuffered,skipped:p.skipped,received:p.playback.received,waiting:p.playback.waiting,prerollDropped:p.playback.prerollDropped,playout:p.playback.metrics(),wire:p.realtime?linkWire(this.wire.want,p.protocol?.peerWire,{opusReady:this.opusEncode}):'f32',peerWire:p.protocol?[...p.protocol.peerWire]:[],held:p.gate?.hold===true,fastLoss:p.lossGuard?.snapshot()??null,fastBitrate:p.fastBitrate?{...p.fastBitrate.snapshot(),effectiveBitrate:this.effectiveOpusBitrate()}:null,redRecovered:p.playback.registry.redRecovered??0,lateAfterGap:p.playback.registry.lateAfterGap??0,rxDiag:(r=>({orig:r.originalPackets??0,gaps:r.gaps??0,late:r.late??0,stale:r.sourceStale??0,staleMs:Math.round(r.sourceStaleMs??0),wrongRev:r.wrongRevision??0,reorderStale:r.reorderStale??0,active:r.active?.size??0,opus:p.playback.wireCounts?.opus??0,f32:p.playback.wireCounts?.f32??0}))(p.playback.registry),protocol:p.protocol?{blocked:p.protocol.blocked,late:p.playback.registry.late,wrongRevision:p.playback.registry.wrongRevision,gaps:p.playback.registry.gaps,reordered:p.playback.registry.reordered,reorderExpired:p.playback.registry.reorderExpired,reorderPressure:p.playback.registry.reorderPressure,reorderStale:p.playback.registry.reorderStale,reorderStaleMs:p.playback.registry.reorderStaleMs,...p.playback.registry.flow(),originalPackets:p.playback.registry.originalPackets,originalSourceMs:p.playback.registry.originalSourceMs,sourceStale:p.playback.registry.sourceStale,sourceStaleMs:p.playback.registry.sourceStaleMs,repairParityReceived:p.playback.registry.repairParityReceived,reconstructed:p.playback.registry.reconstructed,repairedDelivered:p.playback.registry.repairedDelivered}:null,probe:p.probe.metrics()}); }
      if(this.captureClockEnabled)for(const source of this.sources.values())source.clock.probe(value=>source.port.postMessage?.(value));
      const clocks=[...this.sources.values()].map(source=>source.clock.metrics());
      this.emit({type:'capture-stats',at:this.now(),delayedPackets:this.delayedCapturePackets,delayedSourceMs:this.delayedCaptureMs,maxDelay:this.maxCaptureDelay,rawMaxDelay:this.rawMaxCaptureDelay,late:this.lateCaptureBlocks,expiredPackets:this.expiredCapturePackets,expiredMs:this.expiredCaptureMs,events:this.captureEvents.snapshot(),...(this.captureTrace?{expiredRanges:this.captureTrace.snapshot()}:{}),...(this.captureHandoff?{handoff:this.captureHandoff.snapshot()}:{}),clocks});
    }
  }
  capture(source,data) {
    if(this.sources.get(source.id)!==source) return;
    if(Object.hasOwn(data,'emittedAt'))this.captureHandoff??=new CaptureHandoff();
    const timing=this.captureHandoff,from=timing?this.now():0;
    try{return this.processCapture(source,data);}finally{timing?.task('capture',from,this.now());}
  }
  processCapture(source,data) {
    if(data.type==='capture-clock'){if(this.captureClockEnabled)source.clock.receive(data);return;}
    if(data.type==='state') {
      if(source.stateKnown&&source.muted===!data.enabled)return;source.clock.invalidate();source.stateKnown=true;source.muted=!data.enabled;this.broadcastSource(source.id,data.enabled);return;
    }
    if(data.dispose) { this.removeSource(source.id); return; }
    if(source.muted) return;
    try {
      source.channels=data.channels;
      const delay=Math.max(0,this.now()-source.clockOrigin-(data.frame+data.samples.length/data.channels)/data.rate*1000);
      this.rawMaxCaptureDelay=Math.max(this.rawMaxCaptureDelay,delay);
      const age=source.clock.observe(data);if(age){this.maxCaptureDelay=Math.max(this.maxCaptureDelay,age.upperMs);if(age.lowerMs>100)this.lateCaptureBlocks++;}
      const sequence=source.sequence++;
      if(Object.hasOwn(data,'emittedAt')){this.captureHandoff??=new CaptureHandoff();this.captureHandoff.record({...data,source:source.id,sequence},this.now(),age?.lowerMs);}
      // The receiver cannot see pre-send residence on the sender. Expire only
      // when a fresh local clock model establishes even the lower bound >80ms.
      if(age?.lowerMs>80){
        this.captureTrace?.record({source:source.id,revision:this.sourceStates.get(source.id)?.revision??0,sequence,frame:data.frame,rate:data.rate,frames:data.samples.length/data.channels},'expired',this.now());
        // Keep expiring the suspect packet. Independently recheck the render
        // clock now so a hardware-clock pause cannot suppress fresh capture
        // until the next periodic stats tick. One pending probe, at most 20/s.
        if(this.captureClockEnabled)source.clock.probe(value=>source.port.postMessage?.(value),{urgent:true});
        this.captureEvents.record('capture-expired',source.id,this.now(),{sequence,frame:data.frame,lowerMs:age.lowerMs,upperMs:age.upperMs});this.expiredCapturePackets++;this.expiredCaptureMs+=data.samples.length/data.channels/data.rate*1000;return;}
      if(age?.lowerMs>20){this.captureEvents.record('capture-delayed',source.id,this.now(),{sequence,frame:data.frame,lowerMs:age.lowerMs,upperMs:age.upperMs});this.delayedCapturePackets++;this.delayedCaptureMs+=data.samples.length/data.channels/data.rate*1000;}
      const packets=new Map(),budget=pcmQueueBudget(this.sources.values(),data.rate);
      const encoded=(realtime,format='f32')=>{const key=realtime+format;if(!packets.has(key))packets.set(key,encodePCM({...data,source:source.id,sequence,format,...(realtime?{revision:this.sourceStates.get(source.id)?.revision}:{})}));return packets.get(key);};
      let opusLinks=null;
      for(const [id,peer]of this.channels){const format=peer.realtime?linkWire(this.wire.want,peer.protocol?.peerWire,{opusReady:this.opusEncode}):'f32';
       if(format==='opus'){(opusLinks??=[]).push(id);continue;}
       this.command({type:'send',id,data:encoded(peer.realtime,format),budget});}
      // Opus links: one encoder per source; its frames go out as they come (asynchronously, in order).
      if(opusLinks)this.encodeOpus(source,data);else if(source.opus){source.opus.close();source.opus=null;}
      if(this.fallbackNeeded){const packet=encoded(this.fallbackRealtime);this.emit({type:'fallback-packet',packet,budget,forwardedAt:this.now(),captureLowerMs:age?.lowerMs??null,sourceMs:data.samples.length/data.channels/data.rate*1000},[packet]);}
    } catch { this.emit({type:'capture-error'}); }
  }
  // the channel queue is shared by all sources of this side
  opusSources(){let n=0;for(const source of this.sources.values())if(source.opus&&!source.muted)n++;return Math.max(1,n);}
  encodeOpus(source,data){
   if(!source.opus||source.opus.rate!==data.rate||source.opus.channels!==data.channels){
    source.opus?.close();source.opusSequence??=0;
    const encoder=source.opus=new OpusSourceEncoder({scope:this.codecs,rate:data.rate,channels:data.channels,bitrate:this.effectiveOpusBitrate(),frameMs:this.wire.frameMs,
     onFrame:({opus,frame,frames})=>{if(source.opus!==encoder||this.sources.get(source.id)!==source||source.muted)return;const revision=this.sourceStates.get(source.id)?.revision;if(!revision)return;
      // the previous frame rides along as redundancy for receivers that offered 'red' (and only if it is the direct predecessor)
      const prev=source.opusPrev&&source.opusPrev.frame+source.opusPrev.frames===frame?source.opusPrev.opus:null;source.opusPrev={opus,frame,frames};
      const sequence=source.opusSequence=(source.opusSequence+1)>>>0,packets={};
      for(const [id,peer]of this.channels){if(!peer.realtime||linkWire(this.wire.want,peer.protocol?.peerWire,{opusReady:this.opusEncode})!=='opus')continue;
       const peerRed=peer.fastBitrate?peer.fastBitrate.current().red:this.wire.red;
       const red=this.wire.red&&peerRed&&prev&&peer.protocol.peerWire.has('red')?'red':'plain';
       packets[red]??=encodePCM({source:source.id,sequence,rate:data.rate,channels:data.channels,frame,revision,format:'opus',opus,frames,...(red==='red'?{red:prev}:{})});
       const budget=opusQueueBudget(packets[red].byteLength,frames/data.rate*1000)*this.opusSources();
       peer.lastOpusBudget=budget;
       this.command({type:'send',id,data:packets[red],budget});}},
     onError:error=>{this.opusEncode=false;this.emit({type:'capture-error',error:'Opus: '+error.message});}});
   }
   source.opus.feed(data.samples,data.frame);
  }
  broadcastSource(id,enabled) {
    const source=this.sources.get(id);if(!source)return;
    if(++source.transitions>=1048576)throw new Error('Audioquellen-Version erschöpft');
    const state=audioState(id,enabled,source.revisionBase+source.transitions);this.sourceStates.set(id,state);
    for(const [key,peer]of this.channels)this.command({type:'send',id:key,data:peer.realtime?JSON.stringify(state):sourceState(id,enabled)});
    if(this.fallbackNeeded)this.emit({type:'fallback-state',data:this.fallbackRealtime?JSON.stringify(state):sourceState(id,enabled)});
    if(this.sourceStates.size>128)for(const [source,item]of this.sourceStates)if(!item.enabled){this.sourceStates.delete(source);if(this.sourceStates.size<=64)break;}
  }
  removeSource(id) {
    const source=this.sources.get(id); if(!source) return;
    this.broadcastSource(id,false); this.sources.delete(id);
    source.port.onmessage=null; source.port.close();source.opus?.close();source.opus=null;
  }
  detach(id) {
    const peer=this.channels.get(id); if(!peer) return;
    this.channels.delete(id);peer.repairTx.clear();peer.protocol?.clear(); peer.probe.close(); peer.playback.close(); const c=peer.channel;
    c.onopen=null; c.onmessage=null; c.onclose=null; c.onerror=null;
    c.close();
    this.syncOpusBitrate();
  }
  close() { for(const id of [...this.sources.keys()]) this.removeSource(id); for(const id of [...this.channels.keys()]) this.detach(id); }
}
