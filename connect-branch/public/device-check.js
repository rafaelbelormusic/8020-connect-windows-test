import {captureAudioConstraints} from './audio-capture-policy.js';
import {outputTargets} from './output-targets.js';
import {connectOutputChannels} from './output-channels.js';
import {validChannelSelection,channelIndices} from './channel-selection.js';
// Local-only diagnostics. No stream or node is attached to a room/peer.
import {nativeAudioInputs,nativeInputFor,captureVerifiedAudioInput} from './native-audio-input.js';
export function diagnosticAudioContext(Context=AudioContext){
 // Microphone analysis has no playback destination. Output tests explicitly
 // select their real sink before producing a tone.
 return new Context('setSinkId' in Context.prototype?{sinkId:{type:'none'}}:undefined);
}
export class DeviceCheck {
 constructor({media=navigator.mediaDevices,nativeInputs=nativeAudioInputs,context=()=>diagnosticAudioContext(),element=()=>new Audio(),onLevel=()=>{},onState=()=>{},timer=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id)}={}){Object.assign(this,{media,nativeInputs,context,element,onLevel,onState,timer,cancel});this.inputs=new Map();this.outputs=new Map();this.outputAliases=new Map();this.generation=0;this.outputGeneration=0;this.microphoneTimer=null;}
 async microphones(ids,{continuous=false,inputChannels={}}={}){
  this.stopMicrophones();const generation=this.generation;
  if(!ids.length)throw Error('Bitte mindestens ein Mikrofon auswählen.');if(ids.length>8)throw Error('Bitte höchstens acht Mikrofone gleichzeitig prüfen.');
  if(!continuous)this.microphoneTimer=this.timer(()=>{this.stopMicrophones();this.onState('input','*','Mikrofontest nach 60 Sekunden beendet.');},60000);
  const results=await Promise.allSettled([...new Set(ids)].map(async id=>{
   const owned={context:null,stream:null,node:null,analyser:null,acquire:new AbortController()};this.inputs.set(id,owned);
   try{
    if(generation!==this.generation)throw Error('Test beendet.');
    const supported=this.media.getSupportedConstraints?.()??{};
    const captured=await captureVerifiedAudioInput(this.media,id,{inputs:this.nativeInputs,channel:inputChannels[id]??null,audio:captureAudioConstraints(id,'opus',supported)},{mode:'opus',current:()=>generation===this.generation,signal:owned.acquire.signal}),stream=captured.stream;
    if(generation!==this.generation){captured.cleanup();stream.getTracks().forEach(t=>t.stop());throw Error('Test beendet.');}
    owned.stream=stream;owned.cleanup=captured.cleanup;const track=stream.getAudioTracks()[0];if(!track||track.readyState==='ended')throw Error('Mikrofon nicht verfügbar.');
    const native=nativeInputFor(stream);if(native?.fault)throw native.fault;owned.channelCount=native?.channelCount??track.getSettings?.().channelCount??1;owned.channel=native?.channel??captured.selectedChannel??null;
    // Native capture already measures its exact selected channels off the UI
    // thread. Do not open another output-backed AudioContext just to meter it.
    owned.nativeMeter=!!native?.takeMeter;
    if(!owned.nativeMeter){
    const ctx=owned.context=this.context();await ctx.resume();if(generation!==this.generation)throw Error('Test beendet.');
    owned.node=ctx.createMediaStreamSource(stream);owned.analyser=ctx.createAnalyser();owned.analyser.fftSize=2048;owned.samples=new Float32Array(2048);owned.meterAnalysers=[owned.analyser];
    if(!native&&owned.channelCount>1){
     if(!Number.isInteger(owned.channelCount)||owned.channelCount>32)throw Error('Die Pegelprüfung unterstützt bis zu 32 Browserkanäle.');
     owned.splitter=ctx.createChannelSplitter(owned.channelCount);owned.node.connect(owned.splitter);
     for(let channel=0;channel<owned.channelCount;channel++){const analyser=channel===0?owned.analyser:ctx.createAnalyser();analyser.fftSize=2048;if(channel)owned.meterAnalysers.push(analyser);owned.splitter.connect(analyser,channel,0);}
    }else owned.node.connect(owned.analyser);
    }
    this.watchNative(id,owned);
    // Deliberately no connection to destination: no microphone monitoring/feedback.
    track.onended=()=>{if(this.inputs.get(id)===owned){this.releaseInput(id);this.onState('input',id,'Mikrofon getrennt.');}};
    this.onState('input',id,'Pegelprüfung läuft · nur lokal');return id;
   }catch(error){if(this.inputs.get(id)===owned)this.releaseInput(id);if(generation===this.generation)this.onState('input',id,'Nicht verfügbar: '+error.message);throw error;}
  }));
  return results;
 }
 sample(){for(const [id,value]of this.inputs){const native=nativeInputFor(value.stream);if(native?.takeMeter){this.onLevel(id,native.takeMeter());continue;}if(!value.analyser)continue;const meters=value.channel===null?value.meterAnalysers:channelIndices(value.channel,value.channelCount).map(index=>value.meterAnalysers[index]);let sum=0,peak=0;for(const analyser of meters){analyser.getFloatTimeDomainData(value.samples);for(const x of value.samples){sum+=x*x;peak=Math.max(peak,Math.abs(x));}}const rms=Math.sqrt(sum/(value.samples.length*meters.length));this.onLevel(id,{rms,peak,db:rms>0?20*Math.log10(rms):-Infinity});}}
 selectChannel(id,channel=null){const value=this.inputs.get(id);if(!value?.analyser&&!value?.nativeMeter)throw Error('Mikrofon ist noch nicht geöffnet.');const native=nativeInputFor(value.stream);if(!validChannelSelection(channel,Math.min(value.channelCount,native?64:32)))throw Error('Dieser Kanal ist im aktuellen Aufnahmeweg nicht verfügbar.');if(native){if(channel===value.channel)return;return this.selectNativeChannel(id,value,channel);}value.channel=channel;}
 async selectNativeChannel(id,value,channel){
  if(value.changing)throw Error('Kanalwechsel läuft bereits.');value.changing=true;let captured,node,committed=false;
  try{
   captured=await this.nativeInputs.open(id,{channel});
   if(nativeInputFor(captured.stream)?.fault)throw nativeInputFor(captured.stream).fault;
   if(this.inputs.get(id)!==value)throw Error('Mikrofontest wurde beendet.');
   if(!value.nativeMeter){node=value.context.createMediaStreamSource(captured.stream);node.connect(value.analyser);}
   value.nativeOff?.();value.nativeIssueOff?.();value.node?.disconnect();for(const track of value.stream.getTracks()){track.onended=null;track.stop();}value.cleanup?.();
   value.stream=captured.stream;value.node=node;value.cleanup=captured.cleanup;value.channel=channel;committed=true;
   this.watchNative(id,value);
  }finally{value.changing=false;if(!committed&&captured){node?.disconnect();captured.cleanup();for(const track of captured.stream.getTracks())track.stop();}}
 }
 watchNative(id,value){const stream=value.stream,native=nativeInputFor(stream),current=()=>this.inputs.get(id)===value&&value.stream===stream;
  value.nativeOff=native?.onFault(error=>{if(current()){this.releaseInput(id);this.onState('input',id,'Nicht verfügbar: '+error.message);}});
  value.nativeIssueOff=native?.onIssue(()=>{if(current()&&performance.now()-(value.issueNoticeAt??-Infinity)>10000){value.issueNoticeAt=performance.now();this.onState('input',id,'Verzögert: Audiodaten ausgelassen.');}});
 }
 // Detach local diagnostic ownership only; room authorization happens later.
 takeInputs(ids,{nativeInfo=nativeInputFor}={}){
  const captures=[];
  for(const id of new Set(ids)){
   const value=this.inputs.get(id),stream=value?.stream,native=nativeInfo(stream);
   if(!native||native.fault||value.changing||!stream?.getAudioTracks?.().length||stream.getAudioTracks().some(track=>track.readyState!=='live'))continue;
   this.inputs.delete(id);value.nativeOff?.();value.nativeIssueOff?.();
   for(const track of stream.getTracks())track.onended=null;
   value.node?.disconnect();value.splitter?.disconnect();for(const analyser of value.meterAnalysers??[])analyser.disconnect();void value.context?.close().catch(()=>{});
   captures.push({deviceId:id,stream,cleanup:value.cleanup,selectedChannel:value.channel});
  }
  return captures;
 }
 releaseInput(id){const value=this.inputs.get(id);if(!value)return;this.inputs.delete(id);value.acquire?.abort();value.nativeOff?.();value.nativeIssueOff?.();value.cleanup?.();if(value.stream)for(const track of value.stream.getTracks()){track.onended=null;track.stop();}value.node?.disconnect();value.splitter?.disconnect();for(const analyser of value.meterAnalysers??[])analyser.disconnect();void value.context?.close().catch(()=>{});this.onLevel(id,{rms:0,peak:0,db:-Infinity,stopped:true});}
 stopMicrophones(){this.generation++;this.cancel(this.microphoneTimer);this.microphoneTimer=null;for(const id of [...this.inputs.keys()])this.releaseInput(id);}
 async outputChannelCount(id){const ctx=this.context();try{if(ctx.setSinkId)await ctx.setSinkId(id==='default'?'':id);else if(id!=='default')return 1;return Math.min(32,ctx.destination.maxChannelCount??2);}finally{await ctx.close();}}
 async tones(ids,{outputChannels={},outputCatalog=[]}={}){
  this.stopTones();const generation=this.outputGeneration;
  if(!ids.length)throw Error('Bitte mindestens ein Ausgabegerät auswählen.');if(ids.length>8)throw Error('Bitte höchstens acht Ausgabegeräte gleichzeitig prüfen.');
  const plan=outputTargets([...new Set(ids)],outputChannels,outputCatalog);this.outputAliases=plan.aliases;
  const state=(id,text)=>{for(const [alias,target]of plan.aliases)if(target===id)this.onState('output',alias,text);};
  return Promise.allSettled(plan.ids.map(async id=>{
   const owned={context:null,oscillator:null,gain:null,timer:null};this.outputs.set(id,owned);
   try{
    const ctx=owned.context=this.context();let destination=ctx.destination;
    if(ctx.setSinkId)await ctx.setSinkId(id==='default'?'':id);else if(id!=='default'||ids.length!==1){const element=owned.element=this.element();if(!element.setSinkId||!ctx.createMediaStreamDestination)throw Error('Dieser Browser kann dieses Ausgabegerät nicht gezielt auswählen.');destination=owned.destination=ctx.createMediaStreamDestination();element.srcObject=destination.stream;await element.setSinkId(id==='default'?'':id);await element.play();}
    if(generation!==this.outputGeneration)throw Error('Test beendet.');await ctx.resume();if(generation!==this.outputGeneration)throw Error('Test beendet.');
    const oscillator=owned.oscillator=ctx.createOscillator(),gain=owned.gain=ctx.createGain();oscillator.frequency.value=440;const t=ctx.currentTime;gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(.06,t+.03);gain.gain.setValueAtTime(.06,t+1.1);gain.gain.linearRampToValueAtTime(0,t+1.2);oscillator.connect(gain);owned.channelRoute=connectOutputChannels(ctx,gain,destination,outputChannels[id]??null);oscillator.start();oscillator.stop(t+1.21);
    state(id,'Testton läuft · 440 Hz');owned.timer=this.timer(()=>{if(this.outputs.get(id)===owned){this.releaseOutput(id);state(id,'Testton beendet · Hörbarkeit selbst prüfen');}},1400);return id;
   }catch(error){if(this.outputs.get(id)===owned)this.releaseOutput(id);if(generation===this.outputGeneration)state(id,'Nicht verfügbar: '+error.message);throw error;}
  }));
 }
 releaseOutput(id){const value=this.outputs.get(id);if(!value)return;this.outputs.delete(id);this.cancel(value.timer);value.element?.pause();if(value.element)value.element.srcObject=null;value.destination?.disconnect();try{value.oscillator?.stop();}catch{}value.oscillator?.disconnect();value.channelRoute?.dispose();value.gain?.disconnect();void value.context?.close().catch(()=>{});}
 hasOutput(id){return this.outputs.has(this.outputAliases.get(id)??id);}
 stopTones(){this.outputGeneration++;for(const id of [...this.outputs.keys()])this.releaseOutput(id);this.outputAliases.clear();}
 stop(){this.stopMicrophones();this.stopTones();}
}
