import {browserProcessingRepair,confirmCaptureProcessing,noteBrowserProcessingReopen} from './audio-capture-policy.js';
import{nativeAudioFaultCode}from'./native-audio-fault.js';
import {validChannelSelection} from './channel-selection.js';
import {openNativeAudioWorker} from './native-audio-worker-client.js';
const metadata=new WeakMap();
export const nativeInputFor=stream=>metadata.get(stream)??null;
export const inputDeviceId=stream=>nativeInputFor(stream)?.deviceId??stream.getAudioTracks?.()[0]?.getSettings?.().deviceId;
export const inputSourceKey=stream=>nativeInputFor(stream)?.nativeId??inputDeviceId(stream);
export function captureSelection(stream,captured={},inputChannels={},previousId){
 const native=nativeInputFor(stream),deviceId=captured.deviceId??inputDeviceId(stream)??previousId;
 return{deviceId,selectedChannel:Object.hasOwn(captured,'selectedChannel')?captured.selectedChannel:native?native.channel:inputChannels[deviceId]??null};
}
export const nativeDeviceIdentityLabel=value=>String(value??'').replace(/\s+\((?:Built-in|Virtual|USB)\)$/i,'').trim();
const identityLabel=nativeDeviceIdentityLabel;
export class NativeAudioInputs{
 constructor({bridge=globalThis.connectDesktop,runtime=globalThis,now=()=>performance.now(),onCatalogEvent=()=>{},gapConcealment=false}={}){if(typeof gapConcealment!=='boolean')throw Error('Ungültige lokale Audiokaschierung.');Object.assign(this,{bridge,runtime,now,onCatalogEvent,gapConcealment});this.catalog=new Map();this.aliases=new Map();this.catalogSerial=0;this.catalogFault=null;this.catalogTimeoutMs=10000;}
 get supported(){return typeof this.bridge?.nativeAudioStart==='function'&&typeof this.runtime.MediaStreamTrackGenerator==='function'&&typeof this.runtime.AudioData==='function'&&typeof this.runtime.MediaStream==='function';}
 catalogEvent(phase,index){try{this.onCatalogEvent({phase,index,result:phase==='confirmed'?'ready':phase==='failed'?'error':'pending'});}catch{}}
 async devices(browserDevices,{onError}={}){
  const serial=++this.catalogSerial,current=()=>serial===this.catalogSerial;let retried=false;
  const read=async()=>{let active=true,timer;try{return await Promise.race([this.readDevices(browserDevices,{current:()=>active&&current()}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Audio-Geräteabfrage antwortet nicht.')),this.catalogTimeoutMs);})]);}finally{active=false;clearTimeout(timer);}};
  try{
   let devices;
   try{devices=await read();}
   catch(error){
    if(!this.supported||!current())throw error;
    // Block unverified new acquisitions while one bounded recovery read runs.
    this.catalogFault=error;retried=true;this.catalogEvent('intent',2);
    if(!current())throw error;
    devices=await read();
    if(current())this.catalogEvent('confirmed',2);
   }
   if(current())this.catalogFault=null;return devices;
  }catch(error){
   if(current()){this.catalogFault=error;if(retried)this.catalogEvent('failed',2);}
   if(typeof onError!=='function')throw error;
   // Keep camera/output enumeration and the real audio fault after both reads.
   onError(error);return browserDevices;
  }
 }
 async readDevices(browserDevices,{current=()=>true}={}){
  if(!this.supported||!(await this.bridge.capabilities()).nativeAudio){if(current()){this.catalog.clear();this.aliases.clear();}return browserDevices;}
  if(!current())return browserDevices;
  const native=await this.bridge.nativeAudioList(),matched=new Set(),result=[];
  const catalog=new Map(native.filter(d=>d.captureSupported).map(d=>[d.id,d]));
  // Separate prejoin/call enumerations can finish out of order. Keep other
  // already verified aliases while that physical UID still exists; invalidate
  // aliases observed as ambiguous/changed in this enumeration, not newer IDs.
  const aliases=new Map([...this.aliases].filter(([,id])=>catalog.has(id)));
  for(const device of browserDevices){
   if(device.kind!=='audioinput'||!device.deviceId||['default','communications'].includes(device.deviceId)){result.push(device);continue;}
   aliases.delete(device.deviceId);
   const label=identityLabel(device.label),matches=native.filter(d=>d.captureSupported&&identityLabel(d.name)===label);
   const browserMatches=browserDevices.filter(d=>d.kind==='audioinput'&&!['default','communications'].includes(d.deviceId)&&identityLabel(d.label)===label);
   if(label&&matches.length===1&&browserMatches.length===1){
    aliases.set(device.deviceId,matches[0].id);matched.add(matches[0].id);
    result.push({kind:'audioinput',deviceId:device.deviceId,groupId:device.groupId??'',label:device.label,nativeDeviceId:matches[0].id,nativeChannels:matches[0].channels});
   }else result.push(device);
  }
  for(const device of catalog.values())if(!matched.has(device.id))result.push({kind:'audioinput',deviceId:device.id,label:device.name,nativeChannels:device.channels});
  while(aliases.size>512)aliases.delete(aliases.keys().next().value);
  if(current()){this.catalog=catalog;this.aliases=aliases;}return result;
 }
 handles(id){return this.catalog.has(this.aliases.get(id)??id);}
 async setMediaActive(active){
  if(typeof active!=='boolean')throw Error('Ungültige Medienaktivität.');
  if(typeof this.bridge?.mediaActivity!=='function'||this.mediaActive===active)return;
  this.mediaActive=active;
  try{return await this.bridge.mediaActivity(active);}catch(error){if(this.mediaActive===active)this.mediaActive=undefined;throw error;}
 }
 async open(deviceId,{channel=null,nativeOpus=false,network=null}={}){
  if(network!==null&&!nativeOpus)throw Error('Netzkonfiguration gehört zum nativen Opus-Weg.');
  if(typeof nativeOpus!=='boolean')throw Error('Ungültiger nativer Audioweg.');
  if(this.catalogFault)throw this.catalogFault;
  const device=this.catalog.get(this.aliases.get(deviceId)??deviceId);
  if(!this.supported||!device)throw Error('Dieser native Audioeingang ist nicht verfügbar.');
  if(!validChannelSelection(channel,device.channels))throw Error('Dieser Eingangskanal ist nicht verfügbar.');
  if(typeof this.bridge.nativeAudioPort==='function'&&typeof this.runtime.Worker==='function'&&(await this.bridge.capabilities()).nativeAudioWorker){
   return openNativeAudioWorker({device,deviceId,channel,nativeOpus,network,gapConcealment:this.gapConcealment,bridge:this.bridge,runtime:this.runtime,now:this.now,attach:(stream,info)=>metadata.set(stream,info)});
  }
  if(nativeOpus)throw Error('Der native Opus-Weg benötigt die direkte Audioverarbeitung.');
  let track,writer,id,unsubscribe,disposed=false,fault=null,queued=0,chain=Promise.resolve(),firstTicks=null,baseMicros=0,bestArrivalOffset=Infinity,bestServiceOffset=Infinity,bestPortOffset=Infinity;
  let meterPeak=0,meterSquares=0,meterSamples=0,meterSince=this.now(),lastMeterFrame=-Infinity;
  const listeners=new Set(),issueListeners=new Set(),bridge=this.bridge,runtime=this.runtime;
  const gapRepair=this.gapConcealment?new (await import('./native-gap-concealer.js')).NativeGapConcealer():null;
  const stats={concealedFrames:0,concealmentEvents:0,maxConcealmentMs:0,expiredPackets:0,expiredFrames:0,expiredMs:0,maxExcessMs:0,maxQueueMs:0,sourceMissingBlocks:0,sourceMissingFrames:0n,nativeQueueDroppedBlocks:0,deliveryDroppedBlocks:0,deliveryDroppedFrames:0,receivedPackets:0,receivedFrames:0,writtenPackets:0,writtenFrames:0,silentInputPackets:0,silentInputFrames:0,maxWriteMs:0,nativeMeasuredPackets:0,nativeCallbackLatePackets:0,nativeQueueLatePackets:0,nativePipeLatePackets:0,maxNativeCallbackMs:0,maxNativeWriterQueueMs:0,maxNativePipeWriteMs:0,maxNativeWriterLoopMs:0,maxNativeServiceBatchMs:0,nativeRingLatePackets:null,nativeOutputWaitLatePackets:null,maxNativeRingResidenceMs:null,maxNativeOutputWaitMs:null,stageMeasuredPackets:0,maxServiceExcessMs:0,maxPortExcessMs:0,serviceLatePackets:0,portLatePackets:0};
  const issue=value=>{for(const callback of issueListeners)try{callback(Object.freeze({...value}));}catch{}};
  const cleanup=()=>{
   if(disposed)return;disposed=true;unsubscribe?.();listeners.clear();issueListeners.clear();
   try{track?.stop();}catch{}
   try{Promise.resolve(writer?.abort()).catch(()=>{});}catch{}
   if(id)void Promise.resolve(bridge.nativeAudioStop(id)).catch(()=>{});
  };
  const fail=error=>{
   if(disposed)return;fault=error instanceof Error?error:Error(String(error));
   const callbacks=[...listeners];cleanup();for(const callback of callbacks)try{callback(fault);}catch{}
  };
  try{
   track=new runtime.MediaStreamTrackGenerator({kind:'audio'});writer=track.writable.getWriter();
   const stream=new runtime.MediaStream([track]);
   const info={deviceId,nativeId:device.id,name:device.name,channel,channelCount:device.channels,get fault(){return fault;},onFault(callback){if(fault){callback(fault);return()=>{};}listeners.add(callback);return()=>listeners.delete(callback);}};
   Object.defineProperty(info,'stats',{get:()=>({...stats,faultCode:nativeAudioFaultCode(fault),sourceMissingFrames:String(stats.sourceMissingFrames),clockScope:'owned-queue-and-relative-delivery-minus-block-duration',initialAbsoluteDelayKnown:false,stageClockScope:'relative-to-best-observed-service-and-port-delivery'})});
   info.onIssue=callback=>{issueListeners.add(callback);return()=>issueListeners.delete(callback);};
   info.takeMeter=()=>{
    const current=!disposed&&this.now()-lastMeterFrame<=250,rms=current&&meterSamples?Math.sqrt(meterSquares/meterSamples):0,peak=current?meterPeak:0;
    meterPeak=0;meterSquares=0;meterSamples=0;meterSince=this.now();
    return{peak,rms,db:rms>0?20*Math.log10(rms):-Infinity,channelCount:device.channels};
   };
   metadata.set(stream,info);
   writer.closed.then(()=>{if(!disposed)fail(Error('Native Audiospur wurde beendet.'));},error=>{if(!disposed)fail(error);});
   unsubscribe=bridge.onNativeAudio(value=>{
    if(disposed||!id||value.id!==id)return;
    if(value.type==='fault'){fail(Error(value.message));return;}
    if(value.type!=='frame')return;
    let delta,arrived;
    try{
     if(!(value.samples instanceof Float32Array)||!Number.isInteger(value.frames)||value.frames<1||value.frames>4096||value.samples.length!==value.frames*value.channels||value.channels!==(channel===null?Math.min(device.channels,8):typeof channel==='string'?2:1)||value.sampleRate!==device.sampleRate||typeof value.hostTicks!=='bigint')throw Error('Native Audiodaten passen nicht zur gewählten Quelle.');
     arrived=Math.round(this.now()*1000);
     if(firstTicks===null){firstTicks=value.hostTicks;baseMicros=Math.max(0,arrived-Math.round(value.frames/value.sampleRate*1e6));}
     delta=Number((value.hostTicks-firstTicks)*BigInt(info.format.clockNumer)/(BigInt(info.format.clockDenom)*1000n));
     if(!Number.isSafeInteger(delta)||delta<0||!Number.isSafeInteger(arrived))throw Error('Die native Audiozeit ist ungültig.');
     bestArrivalOffset=Math.min(bestArrivalOffset,arrived-delta);
    }catch(error){fail(error);return;}
    // Each process has its own monotonic origin. Remove only the best observed
    // offset per boundary; these are excess-delay observations, never absolute
    // capture latency, and they never alter the existing freshness decision.
    const service=value.serviceReceivedMicros;
    if(Number.isSafeInteger(service)&&service>=0){
     bestServiceOffset=Math.min(bestServiceOffset,service-delta);
     bestPortOffset=Math.min(bestPortOffset,arrived-service);
     const sourceExcess=Math.max(0,(service-delta-bestServiceOffset)/1000-value.frames/value.sampleRate*1000);
     const portExcess=Math.max(0,(arrived-service-bestPortOffset)/1000);
     stats.stageMeasuredPackets++;
     stats.maxServiceExcessMs=Math.max(stats.maxServiceExcessMs,sourceExcess);
     stats.maxPortExcessMs=Math.max(stats.maxPortExcessMs,portExcess);
     if(sourceExcess>80)stats.serviceLatePackets++;
     if(portExcess>80)stats.portLatePackets++;
    }
    const timing=value.nativeTiming;
    if(timing&&typeof timing==='object')for(const key of ['nativeMeasuredPackets','nativeCallbackLatePackets','nativeQueueLatePackets','nativePipeLatePackets','maxNativeCallbackMs','maxNativeWriterQueueMs','maxNativePipeWriteMs','maxNativeWriterLoopMs','maxNativeServiceBatchMs','nativeRingLatePackets','nativeOutputWaitLatePackets','maxNativeRingResidenceMs','maxNativeOutputWaitMs']){
     const measured=timing[key];if(Number.isFinite(measured)&&measured>=0&&measured<=1e12&&(!key.startsWith('native')||Number.isSafeInteger(measured)))stats[key]=Math.max(stats[key],measured);
    }
    stats.receivedPackets++;stats.receivedFrames+=value.frames;
    if(++queued>8){fail(Error('Native Audiodaten können nicht rechtzeitig verarbeitet werden.'));return;}
    chain=chain.then(async()=>{
     if(disposed)return;
     const missingBlocks=Number.isInteger(value.missingBlocks)&&value.missingBlocks>0?value.missingBlocks:0,missingFrames=typeof value.missingSourceFrames==='bigint'&&value.missingSourceFrames>0n?value.missingSourceFrames:0n;
     const queueDropped=Number.isInteger(value.droppedBlocks)&&value.droppedBlocks>0?value.droppedBlocks:0;
     if(Number.isSafeInteger(value.deliveryDroppedBlocks)&&value.deliveryDroppedBlocks>stats.deliveryDroppedBlocks){
      stats.deliveryDroppedBlocks=value.deliveryDroppedBlocks;stats.deliveryDroppedFrames=Number.isSafeInteger(value.deliveryDroppedFrames)&&value.deliveryDroppedFrames>=0?value.deliveryDroppedFrames:stats.deliveryDroppedFrames;
      issue({kind:'delivery-gap',droppedBlocks:stats.deliveryDroppedBlocks,droppedFrames:stats.deliveryDroppedFrames});
     }
     if(missingBlocks||missingFrames||queueDropped>stats.nativeQueueDroppedBlocks){stats.sourceMissingBlocks+=missingBlocks;stats.sourceMissingFrames+=missingFrames;stats.nativeQueueDroppedBlocks=Math.max(stats.nativeQueueDroppedBlocks,queueDropped);issue({kind:'source-gap',missingBlocks,missingFrames:String(missingFrames),queueDropped});}
     // Account for the current complete hardware block before treating relative
     // host-clock/arrival drift as extra queuing. A valid4096-frame callback must
     // not expire just because earlier callbacks contained fewer frames. Our own
     // serial queue residence is measured separately without that subtraction.
     // Initial absolute capture/driver and browser render latency remain unknown.
     const processing=Math.round(this.now()*1000),queuedMs=Math.max(0,(processing-arrived)/1000);
     let framePeak=0,frameSquares=0;for(const sample of value.samples){framePeak=Math.max(framePeak,Math.abs(sample));frameSquares+=sample*sample;}
     if(framePeak<1e-7){stats.silentInputPackets++;stats.silentInputFrames+=value.frames;}
     const excessMs=Math.max(queuedMs,(processing-delta-bestArrivalOffset)/1000-value.frames/value.sampleRate*1000,0);
     stats.maxQueueMs=Math.max(stats.maxQueueMs,queuedMs);
     stats.maxExcessMs=Math.max(stats.maxExcessMs,excessMs);
     if(excessMs>80){stats.expiredPackets++;stats.expiredFrames+=value.frames;stats.expiredMs+=value.frames/value.sampleRate*1000;issue({kind:'expired',excessMs,queuedMs,frames:value.frames});bridge.nativeAudioAck(id,value.delivery);return;}
     const now=this.now();if(now-meterSince>250){meterPeak=0;meterSquares=0;meterSamples=0;meterSince=now;}
     meterPeak=Math.max(meterPeak,framePeak);meterSquares+=frameSquares;meterSamples+=value.samples.length;lastMeterFrame=now;
     const timestamp=baseMicros+delta;
     if(!Number.isSafeInteger(timestamp)||timestamp<0)throw Error('Die native Audiozeit ist ungültig.');
     let audio;
     try{
      const repairAt=this.now(),packet=gapRepair?gapRepair.process(value,timestamp):{samples:value.samples,frames:value.frames,timestamp,concealedFrames:0};
      if(packet.concealedFrames){stats.concealedFrames+=packet.concealedFrames;stats.concealmentEvents++;stats.maxConcealmentMs=Math.max(stats.maxConcealmentMs,this.now()-repairAt);}
      audio=new runtime.AudioData({format:'f32',sampleRate:value.sampleRate,numberOfFrames:packet.frames,numberOfChannels:value.channels,timestamp:packet.timestamp,data:packet.samples});
      const writeAt=this.now();await writer.write(audio);stats.maxWriteMs=Math.max(stats.maxWriteMs,this.now()-writeAt);stats.writtenPackets++;stats.writtenFrames+=packet.frames;
      if(!disposed)bridge.nativeAudioAck(id,value.delivery);
     }finally{audio?.close();}
    }).catch(fail).finally(()=>queued--);
   });
   const opened=await bridge.nativeAudioStart({deviceId:device.id,channel});id=opened.id;info.format=opened.format;
   if(disposed){void Promise.resolve(bridge.nativeAudioStop(id)).catch(()=>{});throw fault??Error('Native Audioquelle wurde beendet.');}
   await bridge.nativeAudioActivate(id);
   if(disposed)throw fault??Error('Native Audioquelle wurde beendet.');
   // Track stop also closes the generator's writable. Explicit source cleanup
   // remains synchronous; no native helper survives a closed generated track.
   return{stream,cleanup,deviceId,selectedChannel:channel};
  }catch(error){cleanup();throw error;}
 }
}
export const nativeAudioInputs=new NativeAudioInputs();
export async function captureAudioInput(media,deviceId,{audio={},channel=null,nativeOpus=false,network=null,inputs=nativeAudioInputs}={}){
 if(inputs.catalogFault)throw inputs.catalogFault;
 if(nativeOpus){if((audio.echoCancellation===true||audio.echoCancellation?.exact===true)||channel===null||!inputs.handles(deviceId))throw Error('Nativer Opus-Weg benötigt einen gewählten Mono-/Stereokanal ohne Echofilter.');return inputs.open(deviceId,{channel,nativeOpus:true,...(network===null?{}:{network})});}
 // Only a unique browser alias of a known physical mono/stereo device can
 // avoid the native pipe. Multichannel devices and native-only IDs keep their
 // complete native channel map; never substitute a truncated browser stream.
 const alias=inputs.aliases?.get(deviceId),device=alias?inputs.catalog?.get(alias):null;
 if(device&&Number.isInteger(device.channels)&&device.channels>=1&&device.channels<=2){
  if(!validChannelSelection(channel,device.channels))throw Error('Dieser Eingangskanal ist nicht verfügbar.');
  let stream;
  try{
   stream=await media.getUserMedia({audio:{...audio,deviceId:{exact:deviceId},channelCount:{exact:device.channels},sampleRate:audio.sampleRate??{ideal:device.sampleRate}},video:false});
   const tracks=stream.getAudioTracks?.()??[];
   if(tracks.length===1&&tracks[0].readyState==='live'&&tracks[0].getSettings?.().channelCount===device.channels)return{stream,cleanup:()=>{},deviceId,selectedChannel:channel};
  }catch(error){if(!['OverconstrainedError','NotSupportedError','NotFoundError'].includes(error?.name)){for(const track of stream?.getTracks?.()??[])track.stop();throw error;}}
  for(const track of stream?.getTracks?.()??[])track.stop();
 }
 if(inputs.handles(deviceId)||deviceId?.startsWith('coreaudio:')){if((audio.echoCancellation===true||audio.echoCancellation?.exact===true))throw Error('Echofilter für diesen Audioeingang nicht verfügbar. Anderen Eingang wählen.');return inputs.open(deviceId,{channel});}
 const constraints={...audio,deviceId:deviceId?{exact:deviceId}:undefined};
 let stream;
 try{
  stream=await media.getUserMedia({audio:constraints,video:false});
 }catch(error){
  if(error?.name!=='OverconstrainedError'||error.constraint!=='echoCancellation'||constraints.echoCancellation?.exact!==false)throw error;
  // WebKit can reject the required form even when it supplies a raw stream.
  stream=await media.getUserMedia({audio:{...constraints,echoCancellation:false},video:false});
  if(stream.getAudioTracks()[0]?.getSettings().echoCancellation!==false){
   for(const track of stream.getTracks())track.stop();
   throw error;
  }
 }
 return{stream,cleanup:()=>{},deviceId};
}

// Prejoin and call capture share the verified acquisition path. Some browser
// processing options cannot change on a live microphone; reopen only that
// same device once, and never adopt an unconfirmed track.
export async function captureVerifiedAudioInput(media,deviceId,options,{mode,current=()=>true,signal}={}){
 const supported=media.getSupportedConstraints?.()??{};
 const released=new WeakSet();
 const release=captured=>{
  if(released.has(captured))return;
  released.add(captured);
  captured.cleanup();
  for(const track of captured.stream.getTracks())track.stop();
 };
 const active=()=>!signal?.aborted&&current();
 const ensureCurrent=()=>{if(!active())throw Error('Mikrofonprüfung beendet.');};
 const verify=async captured=>{
  const abort=()=>release(captured);
  signal?.addEventListener('abort',abort,{once:true});
  try{
   ensureCurrent();
   if(!nativeInputFor(captured.stream))await confirmCaptureProcessing(captured.stream.getAudioTracks()[0],mode,{supported});
   ensureCurrent();
   return captured;
  }finally{signal?.removeEventListener('abort',abort);}
 };
 ensureCurrent();
 const first=await captureAudioInput(media,deviceId,options);
 try{return await verify(first);}
 catch(error){
  const track=first.stream.getAudioTracks?.()[0];
  const repair=browserProcessingRepair(track);
  let sameDevice;
  try{if(repair?.outcome==='failed'&&active())sameDevice=track?.getSettings?.().deviceId??deviceId;}
  finally{release(first);}
  if(!sameDevice)throw error;
  const retry=await captureAudioInput(media,sameDevice,options);
  try{
   await verify(retry);
   if(!nativeInputFor(retry.stream))noteBrowserProcessingReopen(retry.stream.getAudioTracks()[0]);
   return retry;
  }catch(error){release(retry);throw error;}
 }
}
