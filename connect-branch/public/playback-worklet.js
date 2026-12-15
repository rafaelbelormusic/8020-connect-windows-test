class Playback extends AudioWorkletProcessor {
  constructor() {
    super();
    this.allowDispatchReserve=false;this.lowLatency=false;this.dispatchReserve=false;this.dispatchBurstCount=0;this.lastDispatchBurst=-Infinity;
    this.queue=[];this.offset=0;this.frames=0;this.started=false;this.lastSequence=null;this.lateFilledFrames=0;
    this.empty=0;this.underrunFrames=[];this.stopped=false;this.transportPort=null;
    this.maximumMs=80;this.burstMs=0;this.recentOverflows=[];this.lastOverflowFrame=-Infinity;this.lastBurstChangeFrame=-Infinity;this.packetMs=0;this.targetMs=30;this.startMs=20;this.recentUnderruns=[];this.lastUnderrunFrame=-Infinity;this.lastReserveChangeFrame=0;this.pendingUnderrun=false;
    this.peakMs=0;this.discardedMs=0;this.maxResidenceMs=0;this.lastStatsFrame=-Infinity;
    this.peakArrivalMs=0;this.overflowDiscardedMs=0;this.staleDiscardedMs=0;
    this.renderedAudioMs=0;this.renderedGapMs=0;this.startupWaitMs=0;this.underrunMs=0;
    this.seenPacket=false;this.hasStarted=false;this.emptyTimelineMs=0;this.gapCoveredByUnderrunMs=0;
    this.recoveryDebtMs=0;this.catchupDiscardedMs=0;
    this.lastIngressFrame=null;this.ingressMeasuredPackets=0;this.dispatchDelayedPackets=0;this.maxForwardGapMs=0;this.maxArrivalRenderGapMs=0;this.maxDispatchExcessMs=0;this.ingressGaps=[];
    const accept=({data})=>{
      if(data.dispose){this.stopped=true;this.reset();this.transportPort?.close();this.transportPort=null;this.port.close?.();return;}
      if(this.stopped)return;
      if(data.reset){this.reset();this.report(true);return;}
      if(data.fillQueuedGap){this.fillQueuedGap(data);return;}
      this.seenPacket=true;
      if(data.discontinuity){this.reset();this.notify('timeline-reset');}
      this.measureIngress(data);
      if(this.lastSequence!==null && data.sequence!==((this.lastSequence+1)>>>0))this.notify('gap');
      this.lastSequence=data.sequence;this.sourceChannels=data.channels;this.sourceRate=data.rate;this.packetMs=data.samples.length/data.channels/data.rate*1000;this.updateTarget();
      const gap=Number.isSafeInteger(data.gapFrames)&&data.gapFrames>0&&data.gapFrames<=data.rate*.08?data.gapFrames:0;
      if(this.pendingUnderrun){if(!gap&&!data.discontinuity)this.noteUnderrun();this.pendingUnderrun=false;}
      // Empty output already occupied real render time. Do not replay that same
      // known source hole as silence again when its next packet finally arrives.
      const covered=Math.min(gap,Math.floor(this.emptyTimelineMs*data.rate/1000+1e-6));
      this.gapCoveredByUnderrunMs+=covered/data.rate*1000;this.emptyTimelineMs=0;
      // A real source hole explains empty output; it is not delayed original
      // audio to shed later. Never charge known missing music twice.
      this.recoveryDebtMs=Math.max(0,this.recoveryDebtMs-gap/data.rate*1000);
      if(gap>covered){this.queue.push({source:data.source,revision:data.revision,frame:data.frame-gap+covered,rate:data.rate,channels:data.channels,silenceFrames:gap-covered,receivedFrame:currentFrame});this.frames+=gap-covered;}
      this.queue.push({...data,receivedFrame:currentFrame});this.frames+=data.samples.length/data.channels;
      this.peakArrivalMs=Math.max(this.peakArrivalMs,this.queueMs());
      // Retain a bounded live window; never turn an arrival burst into a long replay.
      if(this.frames>data.rate*this.ceilingMs()/1000){
        this.noteOverflow();
        this.trimTo(data.rate*this.targetMs/1000);
        this.recoveryDebtMs=0;
        this.started=false;this.notify('overflow');this.report(true);
      }
      // Only repay actual post-start empty output, retaining the restart
      // reserve plus the existing live target. This intentionally omits old
      // original samples: report it
      // separately from packet loss, residence expiry and overflow.
      const catchup=Math.min(Math.floor(this.recoveryDebtMs*data.rate/1000+1e-6),Math.max(0,Math.floor(this.frames-data.rate*this.targetMs/1000)));
      if(catchup>0){
        this.trimTo(this.frames-catchup,'catchup');this.recoveryDebtMs=Math.max(0,this.recoveryDebtMs-catchup/data.rate*1000);
        this.notify('catchup');this.report(true);
      }
      this.peakMs=Math.max(this.peakMs,this.queueMs());
    };
    this.port.onmessage=event=>{
      const hasReserve=typeof event.data.allowDispatchReserve==='boolean',hasLatency=typeof event.data.lowLatency==='boolean';
      if(hasReserve){this.allowDispatchReserve=event.data.allowDispatchReserve;if(!this.allowDispatchReserve)this.releaseDispatchReserve();}
      if(hasLatency)this.setLowLatency(event.data.lowLatency);
      if(hasReserve||hasLatency)return;
      if(event.data.bind){this.transportPort=event.data.bind;this.transportPort.onmessage=accept;this.transportPort.start?.();}
      else accept(event);
    };
  }
  // Fill only original source intervals that are still queued as silence.
  // Never append old audio, move the playhead, or lengthen the live buffer.
  fillQueuedGap(data){
    if(!data.samples?.length||!Number.isSafeInteger(data.frame)||data.frame<0||!Number.isInteger(data.channels)||data.channels<1||data.samples.length%data.channels)return;
    const end=data.frame+data.samples.length/data.channels;
    for(let i=0;i<this.queue.length;i++){
      let packet=this.queue[i];
      if(!packet.silenceFrames||packet.source!==data.source||packet.revision!==data.revision||packet.rate!==data.rate||packet.channels!==data.channels||(currentFrame-packet.receivedFrame)/sampleRate*1000>this.maximumMs)continue;
      if(i===0&&this.offset>=1){const consumed=Math.floor(this.offset);packet=this.queue[i]={...packet,frame:packet.frame+consumed,silenceFrames:packet.silenceFrames-consumed};this.offset-=consumed;}
      const from=Math.max(packet.frame,data.frame),to=Math.min(packet.frame+packet.silenceFrames,end);if(to<=from)continue;
      const pieces=[];
      if(from>packet.frame)pieces.push({...packet,silenceFrames:from-packet.frame});
      pieces.push({source:data.source,revision:data.revision,sequence:data.sequence,frame:from,rate:data.rate,channels:data.channels,samples:data.samples.slice((from-data.frame)*data.channels,(to-data.frame)*data.channels),receivedFrame:packet.receivedFrame});
      if(to<packet.frame+packet.silenceFrames)pieces.push({...packet,frame:to,silenceFrames:packet.frame+packet.silenceFrames-to});
      this.queue.splice(i,1,...pieces);i+=pieces.length-1;this.lateFilledFrames+=to-from;
    }
  }
  // Compare adjacent local intervals, not clock origins or one-way latency.
  // This observes scheduling before/after the local MessagePort only.
  measureIngress(data){
    const previous=this.lastIngressFrame;this.lastIngressFrame=currentFrame;
    const forward=data.forwardGapMs,render=previous===null?null:(currentFrame-previous)/sampleRate*1000;
    if(!Number.isFinite(forward)||forward<0||forward>60000||render===null||!Number.isFinite(render)||render<0||render>60000)return;
    const excess=Math.max(0,render-forward);this.ingressMeasuredPackets++;
    this.maxForwardGapMs=Math.max(this.maxForwardGapMs,forward);this.maxArrivalRenderGapMs=Math.max(this.maxArrivalRenderGapMs,render);this.maxDispatchExcessMs=Math.max(this.maxDispatchExcessMs,excess);
    if(excess>=20)this.dispatchDelayedPackets++;
    // Smooth delivery to the port followed by repeated render-clock bursts
    // identifies local scheduling delay independently of the network route.
    if(this.allowDispatchReserve && render>=80 && render<=105 && forward<=25 && excess>=55){
      this.dispatchBurstCount=currentFrame-this.lastDispatchBurst<=sampleRate*.4?this.dispatchBurstCount+1:1;
      this.lastDispatchBurst=currentFrame;
      if(!this.dispatchReserve&&this.dispatchBurstCount>=3){
        this.dispatchReserve=true;
        this.startMs=96;
        this.maximumMs=112;
        this.recoveryDebtMs=0;
        this.started=false;
        this.updateTarget();
      }
    }
    if(forward>=40||render>=40){this.ingressGaps.push({renderFrame:currentFrame,sequence:data.sequence,forwardGapMs:forward,renderGapMs:render,excessMs:excess});if(this.ingressGaps.length>16)this.ingressGaps.shift();}
  }
  notify(kind){(this.transportPort??this.port).postMessage({kind,renderFrame:currentFrame,outputRate:sampleRate,sequence:this.lastSequence,queuedMs:this.queueMs(),reserveMs:this.startMs});}
  reset(){this.lastIngressFrame=null;this.queue=[];this.offset=0;this.frames=0;this.started=false;this.lastSequence=null;this.emptyTimelineMs=0;this.recoveryDebtMs=0;this.pendingUnderrun=false;}
  // Catch-up targets are measured just after packet arrival. Keep one packet
  // period above the learned reserve so normal consumption cannot erase it
  // before the next packet, always within the existing80ms residence ceiling.
  // UX171: arrival bursts larger than the live ceiling made the queue overflow several
  // times per second; each overflow discarded audio and restarted playback (audible
  // "machine gun"). Repeated overflows now widen a burst allowance on top of the
  // ceiling (max +80 ms); it shrinks again after 30 s without overflow so latency
  // returns to the low default on a calm connection. Pitch is unaffected (no varispeed).
  ceilingMs(){return this.maximumMs+this.burstMs;}
  noteOverflow(){
   this.lastOverflowFrame=currentFrame;
   this.recentOverflows=this.recentOverflows.filter(frame=>currentFrame-frame<=sampleRate*10);this.recentOverflows.push(currentFrame);
   if(this.recentOverflows.length>=2&&this.burstMs<80){this.burstMs=Math.min(80,this.burstMs+20);this.lastBurstChangeFrame=currentFrame;this.recentOverflows=[];}
  }
  setLowLatency(enabled){
    this.lowLatency=enabled===true;
    if(this.lowLatency){if(!this.dispatchReserve&&currentFrame-this.lastUnderrunFrame>=sampleRate*10)this.startMs=Math.min(this.startMs,10);}
    else this.startMs=Math.max(20,this.startMs);
    this.updateTarget();
  }
  updateTarget(){this.targetMs=Math.min(this.ceilingMs(),Math.max(this.lowLatency?14:30,this.startMs+this.packetMs));}
  noteUnderrun(){
    this.lastUnderrunFrame=currentFrame;this.recentUnderruns=this.recentUnderruns.filter(frame=>currentFrame-frame<=sampleRate*60);this.recentUnderruns.push(currentFrame);
    if(this.recentUnderruns.length>=3&&this.startMs<60){this.startMs=Math.min(60,this.startMs+10);this.updateTarget();this.recentUnderruns=[];this.lastReserveChangeFrame=currentFrame;}
    // Arrival gaps longer than the 60 ms reserve keep emptying the queue; each refill
    // then discards audio to repay the gap (catch-up storm). Widen the burst
    // allowance and let the reserve follow it instead of chopping.
    else if(this.recentUnderruns.length>=3&&this.burstMs<80){this.burstMs=Math.min(80,this.burstMs+20);this.startMs=Math.min(60+this.burstMs,this.startMs+20);this.lastBurstChangeFrame=currentFrame;this.updateTarget();this.recentUnderruns=[];this.lastReserveChangeFrame=currentFrame;}
  }
  releaseDispatchReserve(){
    this.dispatchBurstCount=0;this.lastDispatchBurst=-Infinity;
    if(!this.dispatchReserve)return;
    this.dispatchReserve=false;
    this.startMs=60;
    this.maximumMs=80;
    this.lastReserveChangeFrame=currentFrame;
    this.updateTarget();
    if(this.queue.length&&this.queueMs()>this.ceilingMs())this.trimTo(this.queue[0].rate*this.targetMs/1000,'catchup');
    this.report(true);
  }
  relaxReserve(){
    if(this.dispatchReserve){
      if(currentFrame-this.lastDispatchBurst<sampleRate*30)return;
      this.releaseDispatchReserve();
    }
    const floor=this.lowLatency?10:20;
    if(this.burstMs>0&&currentFrame-this.lastOverflowFrame>=sampleRate*30&&currentFrame-this.lastBurstChangeFrame>=sampleRate*10){this.burstMs=Math.max(0,this.burstMs-10);this.startMs=Math.min(this.startMs,60+this.burstMs);this.lastBurstChangeFrame=currentFrame;this.updateTarget();}
    if(this.startMs>floor&&currentFrame-this.lastUnderrunFrame>=sampleRate*30&&currentFrame-this.lastReserveChangeFrame>=sampleRate*5){this.startMs--;this.updateTarget();this.lastReserveChangeFrame=currentFrame;}
  }
  emptyOutput(frames){const ms=frames/sampleRate*1000;this.underrunMs+=ms;if(this.hasStarted)this.recoveryDebtMs=Math.min(this.maximumMs,this.recoveryDebtMs+ms);if(!this.queue.length)this.emptyTimelineMs=Math.min(this.maximumMs,this.emptyTimelineMs+ms);}
  renderWaitingGap(frames){
    // A known missing interval can pass while fresh audio is still below the
    // restart threshold. Consume only that silence now, not again on restart.
    let rendered=0;
    while(rendered<frames && this.queue[0]?.silenceFrames){
      const packet=this.queue[0],step=packet.rate/sampleRate;
      this.offset+=step;this.frames=Math.max(0,this.frames-step);rendered++;
      if(this.offset>=packet.silenceFrames){this.offset-=packet.silenceFrames;this.queue.shift();}
    }
    return rendered;
  }
  queueMs(){return this.queue.length?Math.max(0,this.frames)/this.queue[0].rate*1000:0;}
  discard(duration,reason){this.discardedMs+=duration;if(reason==='stale')this.staleDiscardedMs+=duration;else if(reason==='catchup')this.catchupDiscardedMs+=duration;else this.overflowDiscardedMs+=duration;}
  dropFirst(reason='overflow'){const packet=this.queue.shift();if(!packet)return;
    const remaining=Math.max(0,(packet.silenceFrames??packet.samples.length/packet.channels)-this.offset);
    this.frames=Math.max(0,this.frames-remaining);this.discard(remaining/packet.rate*1000,reason);this.offset=0;
  }
  trimTo(target,reason='overflow'){
    while(this.queue.length && this.frames>target){
      const packet=this.queue[0],remaining=(packet.silenceFrames??packet.samples.length/packet.channels)-this.offset,excess=this.frames-target;
      if(excess>=remaining && this.queue.length>1)this.dropFirst(reason);
      else{const discard=Math.min(remaining,excess);this.offset+=discard;this.frames=Math.max(0,this.frames-discard);this.discard(discard/packet.rate*1000,reason);break;}
    }
  }
  report(force=false){
    if(!force && currentFrame-this.lastStatsFrame<sampleRate)return;
    this.lastStatsFrame=currentFrame;
    (this.transportPort??this.port).postMessage({type:'playout-stats',dispatchReserve:this.dispatchReserve,lateFilledFrames:this.lateFilledFrames,ingressMeasuredPackets:this.ingressMeasuredPackets,dispatchDelayedPackets:this.dispatchDelayedPackets,maxForwardGapMs:this.maxForwardGapMs,maxArrivalRenderGapMs:this.maxArrivalRenderGapMs,maxDispatchExcessMs:this.maxDispatchExcessMs,ingressGaps:this.ingressGaps.map(e=>({...e})),targetMs:this.targetMs,burstMs:this.burstMs,reportedFrame:currentFrame,underrunEpisodes:this.empty,underrunFrames:this.underrunFrames.map(e=>({...e})),reserveMs:this.startMs,queuedMs:this.queueMs(),peakMs:this.peakMs,discardedMs:this.discardedMs,maxResidenceMs:this.maxResidenceMs,peakArrivalMs:this.peakArrivalMs,overflowDiscardedMs:this.overflowDiscardedMs,catchupDiscardedMs:this.catchupDiscardedMs,staleDiscardedMs:this.staleDiscardedMs,renderedAudioMs:this.renderedAudioMs,renderedGapMs:this.renderedGapMs,gapCoveredByUnderrunMs:this.gapCoveredByUnderrunMs,startupWaitMs:this.startupWaitMs,underrunMs:this.underrunMs,sourceChannels:this.sourceChannels??0,sourceRate:this.sourceRate??0,outputChannels:this.outputChannels??0,outputRate:sampleRate});
  }
  process(inputs,outputs){
    try{return this.render(inputs,outputs);}
    catch(error){this.stopped=true;this.reset();(this.transportPort??this.port).postMessage({type:'player-fault',error:String(error?.message??error).slice(0,200)});return false;}
  }
  render(_,outputs){
    if(this.stopped)return false;this.relaxReserve();
    const output=outputs[0];if(!output?.[0])return true;this.outputChannels=output.length;
    // Measured in this receiver's render clock; this is not sender capture age.
    let expired=false;
    while(this.queue.length){
      const residence=Math.max(0,(currentFrame-this.queue[0].receivedFrame)/sampleRate*1000);
      this.maxResidenceMs=Math.max(this.maxResidenceMs,residence);
      if(residence<=this.ceilingMs())break;
      this.dropFirst('stale');expired=true;
    }
    if(expired){this.started=false;this.recoveryDebtMs=0;this.notify('stale-playout');this.report(true);}
    if(!this.started && this.queue.length && this.frames>=this.queue[0].rate*this.startMs/1000){this.started=true;this.hasStarted=true;}
    let audioFrames=0,gapFrames=!this.started&&this.hasStarted?this.renderWaitingGap(output[0].length):0;
    if(!this.started&&this.seenPacket){if(this.hasStarted)this.emptyOutput(output[0].length-gapFrames);else this.startupWaitMs+=output[0].length/sampleRate*1000;}
    if(this.started)for(let i=0;i<output[0].length;i++){
      const packet=this.queue[0];
      if(!packet){this.pendingUnderrun=true;this.lastUnderrunFrame=currentFrame;this.started=false;this.emptyOutput(output[0].length-i);this.underrunFrames.push({renderFrame:currentFrame+i,sequence:this.lastSequence,reserveMs:this.startMs});if(this.underrunFrames.length>8)this.underrunFrames.shift();if(++this.empty%10===1)this.notify('underrun');break;}
      const count=packet.silenceFrames??packet.samples.length/packet.channels,at=Math.min(count-1,Math.floor(this.offset));
      // Fixed-ratio read keeps pitch constant regardless of transmission speed:
      // clock drift is absorbed by dropping/inserting whole frames, never by
      // varying playback rate. Linear interpolation smooths a source/output rate
      // mismatch (frac=0 when rates match, so the common path is unchanged).
      const frac=this.offset-at,next=Math.min(count-1,at+1);
      for(let c=0;c<output.length;c++){
        if(packet.silenceFrames){output[c][i]=0;continue;}
        const ch=Math.min(c,packet.channels-1),a=packet.samples[at*packet.channels+ch];
        output[c][i]=frac>0?a+(packet.samples[next*packet.channels+ch]-a)*frac:a;
      }
      if(packet.silenceFrames)gapFrames++;else audioFrames++;
      const step=packet.rate/sampleRate;this.offset+=step;this.frames=Math.max(0,this.frames-step);
      if(this.offset>=count){this.offset-=count;this.queue.shift();}
    }
    this.renderedAudioMs+=audioFrames/sampleRate*1000;this.renderedGapMs+=gapFrames/sampleRate*1000;
    this.report();return true;
  }
}
registerProcessor('pcm-playback',Playback);
