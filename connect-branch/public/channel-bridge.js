// RTCDataChannel must transfer immediately, before yielding or using send().
export class ChannelBridge {
  constructor({now=()=>performance.timeOrigin+performance.now(),allowChannelTransfer=true,packetDetails=false,workerFactory=()=>new Worker(new URL('./channel-worker.js',import.meta.url),{type:'module'}),onFailure=()=>{},onCapture=()=>{},onSource=()=>{},onCaptureStats=()=>{}}={}) {
    this.now=now;this.fallbackExpiredPackets=0;this.fallbackExpiredMs=0;this.fallbackMaxQueueMs=0;
    this.allowChannelTransfer=allowChannelTransfer; this.onCapture=onCapture; this.onSource=onSource; this.onCaptureStats=onCaptureStats;
    this.entries=new Map(); this.failed=false; this.onFailure=onFailure;
    try {
      this.worker=workerFactory();
      this.worker.onmessage=({data})=>this.receive(data);
      this.worker.onerror=event=>this.fail({message:event?.message??'Unbekannter Worker-Fehler',line:event?.lineno??0});
      this.worker.onmessageerror=()=>this.fail({message:'Audio-Worker-Nachricht konnte nicht gelesen werden.',line:0});
      if(packetDetails===true)this.worker.postMessage({type:'capture-trace',enabled:true});
    } catch { this.failed=true; }
  }
  attach(channel,callbacks,{realtime=false}={}) {
    if(this.failed || !this.worker || !this.allowChannelTransfer) return null;
    const id=crypto.randomUUID();
    const view={id,readyState:'connecting',bufferedAmount:0,peakBuffered:0,skipped:0,
      send:(data,budget=Infinity)=>{if(this.failed||!this.entries.has(id))return false;this.worker.postMessage({type:'send',id,data,budget});return true;},
      close:()=>this.detach(id)};
    this.entries.set(id,{view,callbacks});
    try { this.worker.postMessage({type:'attach',id,channel,realtime},[channel]); }
    catch { this.entries.delete(id); return null; }
    return view;
  }
  bindCapture(source,capturePort,enabled,clockOrigin,revisionBase) {
    if(this.failed || !this.worker) return false;
    const ports=new MessageChannel();
    try {
      this.worker.postMessage({type:'source-attach',source,port:ports.port1,clockOrigin,revisionBase},[ports.port1]);
      capturePort.postMessage({bind:ports.port2,enabled},[ports.port2]); return true;
    } catch {
      this.worker.postMessage({type:'source-detach',source}); ports.port2.close(); return false;
    }
  }
  detachCapture(source){if(!this.failed)this.worker?.postMessage({type:'source-detach',source});}
  audioControl(id,data){if(!this.failed&&this.entries.has(id))this.worker.postMessage({type:'audio-control',id,data});}
  controlOpen(id){if(!this.failed&&this.entries.has(id))this.worker.postMessage({type:'control-open',id});}
  enableProbe(id) { if(!this.failed && this.entries.has(id)) this.worker.postMessage({type:'probe-enable',id}); }
  // HD held on one link (pcm-link-gate.js).
  setPcmHold(id,hold){if(!this.failed&&this.entries.has(id))this.worker.postMessage({type:'pcm-hold',id,hold:hold===true});}
  enableRepairSend(id,enabled){if(!this.failed&&this.entries.has(id))this.worker.postMessage({type:'repair-send',id,enabled});}
  setFallbackNeeded(needed,realtime=false) { if(!this.failed) this.worker?.postMessage({type:'fallback-needed',needed,realtime}); }
  resetCaptureClocks(enabled=true){if(!this.failed)this.worker?.postMessage({type:'capture-clock-reset',enabled});}
  // HD wire format wish (pcm.js, pcm-opus.js): {want:'f32'|'s16'|'opus', bitrate, frameMs}.
  setWire(value){if(!this.failed)this.worker?.postMessage({type:'wire',...value});}
  setPeerLink(id,info){if(!this.failed&&this.entries.has(id))this.worker.postMessage({type:'peer-link',id,...info});}
  setAudioActive(enabled) { if(!this.failed) this.worker?.postMessage({type:'audio-active',enabled}); }
  bindPlayback(id,source,request,nodePort) {
    if(this.failed || !this.entries.has(id)) return false;
    const ports=new MessageChannel();
    try {
      this.worker.postMessage({type:'bind-player',id,source,request,port:ports.port1},[ports.port1]);
      nodePort.postMessage({bind:ports.port2},[ports.port2]); return true;
    } catch { ports.port2.close(); this.worker.postMessage({type:'cancel-player',id,source,request}); return false; }
  }
  receive(message) {
    if(this.failed)return;
    if(message.type==='fallback-packet') {
      // timeOrigin + now is comparable between this document and its Worker.
      // A fresh capture can still sit in the UI message queue for seconds.
      if(Number.isFinite(message.forwardedAt)){
        const queuedMs=Math.max(0,this.now()-message.forwardedAt);
        this.fallbackMaxQueueMs=Math.max(this.fallbackMaxQueueMs,queuedMs);
        const captureMs=Number.isFinite(message.captureLowerMs)?Math.max(0,message.captureLowerMs):0;
        if(captureMs+queuedMs>80){this.fallbackExpiredPackets++;if(Number.isFinite(message.sourceMs))this.fallbackExpiredMs+=Math.max(0,message.sourceMs);return;}
      }
      this.onCapture(message); return;
    }
    if(message.type==='fallback-state') { this.onSource(message.data); return; }
    if(message.type==='capture-error') { this.onCaptureStats({error:true}); return; }
    if(message.type==='capture-stats') { this.onCaptureStats({...message,fallbackExpiredPackets:this.fallbackExpiredPackets,fallbackExpiredMs:this.fallbackExpiredMs,fallbackMaxQueueMs:this.fallbackMaxQueueMs,expiredPackets:(message.expiredPackets??0)+this.fallbackExpiredPackets,expiredMs:(message.expiredMs??0)+this.fallbackExpiredMs}); return; }
    const entry=this.entries.get(message.id); if(!entry) return;
    const {view,callbacks}=entry;
    if(message.type==='state') {
      const was=view.readyState; view.readyState=message.state;
      if(message.state==='open' && was!=='open') callbacks.open();
      if(message.state==='closed') { callbacks.close(); this.entries.delete(message.id); }
    } else if(message.type==='message') callbacks.message(message.data);
    else if(message.type==='audio-control')callbacks.controlSend?.(message.data,message.optional);
    else if(message.type==='player-needed') callbacks.playerNeeded?.(message);
    else if(message.type==='player-removed') callbacks.playerRemoved?.(message);
    else if(message.type==='player-fault') callbacks.playerFault?.(message);
    else if(message.type==='player-issue') callbacks.playerIssue?.(message.kind);
    else if(message.type==='fast-loss'){view.fastLoss={hold:message.hold,holds:message.holds,holdMs:message.holdMs,loss:message.loss};if(callbacks.fastLoss)callbacks.fastLoss(message);else globalThis.connectSessionLog?.event('fast-loss',{hold:message.hold,holds:message.holds,holdMs:message.holdMs,loss:message.loss??null});}
    else if(message.type==='fast-bitrate'){view.fastBitrate={bitrate:message.bitrate,effectiveBitrate:message.effectiveBitrate,red:message.red,step:message.step,baseBitrate:message.baseBitrate,reason:message.reason};callbacks.fastBitrate?.(message);}
    else if(message.type==='stats') {
      view.bufferedAmount=message.buffered;view.wire=message.wire??null;view.peerWire=message.peerWire??[];view.held=message.held===true;view.fastLoss=message.fastLoss??null;view.fastBitrate=message.fastBitrate??null;view.redRecovered=message.redRecovered??0;view.rxDiag=message.rxDiag??null;view.lateAfterGap=message.lateAfterGap??0; view.peakBuffered=message.peak; view.skipped=message.skipped; view.lastStats={received:message.received,waiting:message.waiting,prerollDropped:message.prerollDropped,blocked:message.protocol?.blocked??null,playout:message.playout?Object.fromEntries(Object.entries(message.playout).filter(([k])=>!/events|ranges/i.test(k)).slice(0,24)):null,at:Date.now()}; callbacks.stats?.(message);
    } else if(message.type==='connection-event') callbacks.connection?.(message.event);
    else if(message.type==='packet-error') callbacks.packetError?.(message.error);
  }
  fail(error={}) {if(this.failed)return;this.failed=true;for(const {view}of this.entries.values())view.readyState='closed';this.entries.clear();if(this.worker){this.worker.onmessage=null;this.worker.onerror=null;this.worker.onmessageerror=null;this.worker.terminate();}this.onFailure({message:String(error.message??'Unbekannter Worker-Fehler').slice(0,500),line:Number.isSafeInteger(error.line)?error.line:0});}
  detach(id) { const entry=this.entries.get(id);if(entry)entry.view.readyState='closed';this.entries.delete(id); if(!this.failed) this.worker?.postMessage({type:'detach',id}); }
  close() { for(const id of [...this.entries.keys()]) this.detach(id); if(!this.failed)this.worker?.terminate(); this.failed=true; }
}
