import {AudioClockRecovery} from './audio-clock-recovery.js';
import {callContextOptions} from './audio-context-rate.js';
import {connectOutputChannels} from './output-channels.js';
import {CallAudioFocus} from './call-audio-focus.js';
import {createPeakGuard,disposePeakGuard} from './peak-guard.js';
import {preloadAutoLeveler} from './auto-leveler.js';
import {outputTargets,outputAvailability} from './output-targets.js';
// Preparing worklets does not grant output activation. Resume stays in the user gesture.
export class AudioSession {
  constructor(factory=()=>new AudioContext(callContextOptions({latencyHint:'interactive'})),element=()=>new Audio(),outputFactory=typeof globalThis.AudioContext==='function'?options=>new AudioContext(options):null){this.callFocus=new CallAudioFocus();this.guardFactory=createPeakGuard;this.factory=factory;this.element=element;this.outputFactory=outputFactory;this.context=null;this.ready=false;this.preparing=null;this.outputDevice='default';this.extraOutputDevices=[];this.outputChannels={};this.extraOutputs=new Map();this.pendingOutputs=new Set();this.outputErrors=new Map();this.runtimeMissingOutputs=new Set();this.outputEpoch=0;this.outputQueue=Promise.resolve();this.outputTransitions=new Set();this.outputTimeoutMs=4000;this.onOutputState=()=>{};this.onOutputError=()=>{};this.clockRecovery=new AudioClockRecovery({onStuck:value=>{try{globalThis.connectSessionLog?.event('output-clock-stuck',value);}catch{}},owned:()=>this.ready?[this.context,this.primaryRoute?.context,...[...this.extraOutputs.values()].filter(route=>!route.released).map(route=>route.context)].filter(Boolean):[]});}
  prepare(){
    if(this.context?.state==='closed'){disposePeakGuard(this.guard);this.guard=null;this.clearOutput();this.context=null;this.preparing=null;this.ready=false;}
    if(!this.preparing){
      const context=this.factory();this.context=context;this.ready=false;
      this.preparing=Promise.all(['./capture-worklet.js','./playback-worklet.js','./peak-guard-worklet.js'].map(file=>{
          try{if(typeof context.audioWorklet?.addModule!=='function')throw new Error('Dieser Browser unterstützt die benötigte Audioverarbeitung nicht (AudioWorklet).');return Promise.resolve(context.audioWorklet.addModule(new URL(file,import.meta.url).href));}
          catch(error){return Promise.reject(error);}
        }))
        .then(()=>{if(this.context!==context)throw new Error('Audioinitialisierung wurde ersetzt.');this.guard=this.guardFactory(context,{stereo:true,ceiling:1,intersample:true,autoRelease:true});if(this.outputMuted)this.guard.port.postMessage({muted:true});this.guard.connect(context.destination);this.guard.onprocessorerror=()=>{if(this.context===context){this.ready=false;void context.close().catch(()=>{});}};this.ready=true;void preloadAutoLeveler(context);return context;})
        .catch(async error=>{
          if(this.context===context){this.preparing=null;this.ready=false;this.context=null;try{disposePeakGuard(this.guard);}catch{}this.guard=null;}
          try{if(context.state!=='closed')await context.close();}
          catch(cleanupError){const failure=new Error('Audioinitialisierung fehlgeschlagen; Audiogerät konnte nicht vollständig beendet werden.');failure.cause=error;failure.cleanupError=cleanupError;throw failure;}
          throw error;
        });
    }
    return this.preparing;
  }
  async activate(){
    const prepared=this.prepare(),context=this.context;let resumed;
    try{resumed=context.resume();}catch(error){resumed=Promise.reject(error);}
    await this.outputDeadline(Promise.all([prepared,resumed]));
    if(context!==this.context)throw new Error('Audioinitialisierung wurde ersetzt.');
    await this.selectOutput(context);
    // Switching a hardware sink can briefly suspend an already resumed context.
    // Resume the settled route once; preserve the first resume in the user gesture.
    if(context===this.context&&context.state!=='running'&&context.state!=='closed')await this.outputDeadline(context.resume());
    if(context!==this.context || context.state!=='running')throw new Error('Tonausgabe bleibt unterbrochen. Audiogerät prüfen und erneut aktivieren.');
    this.callFocus.activate();return context;
  }
  observeClocks(options){return this.clockRecovery.observe(options);}
  clockRepairPending(context=this.context){return this.clockRecovery.pendingFor(context);}
  clockSnapshot(){return this.clockRecovery.snapshot();}
  setOutputs(ids,channels={}){this.outputChannels={...channels};const unique=[...new Set((ids??[]).filter(id=>typeof id==='string'&&id))].slice(0,8);this.outputDevice=unique[0]??'default';this.extraOutputDevices=unique.slice(1);}
  outputPlan(){
    if(this.qaVirtualOnly){
      const matches=(this.outputCatalog??[]).filter(device=>device.deviceId&&device.deviceId!=='default'&&device.deviceId!=='communications'&&/^Virtual 1-16 - 8020 Music School(?: \(Virtual\))?$/.test(device.label??'')&&!this.runtimeMissingOutputs.has(device.deviceId));
      const id=matches.length===1&&matches[0].deviceId===this.outputDevice&&!this.extraOutputDevices.length?matches[0].deviceId:null;
      if(!id)return{ids:[],aliases:new Map(),missing:[],fallback:false};
    }
    let catalog=(this.outputCatalog??[]).filter(device=>!this.runtimeMissingOutputs.has(device.deviceId));if(!catalog.length&&this.runtimeMissingOutputs.size)catalog=[{kind:'audiooutput',deviceId:'default'}];const availability=outputAvailability([this.outputDevice,...this.extraOutputDevices.slice(0,7)],catalog);return{...outputTargets(availability.ids.map(id=>id==='default'?'':id),availability.fallback?{...this.outputChannels,default:null}:this.outputChannels,catalog),missing:availability.missing,fallback:availability.fallback};}
  setOutputCatalog(devices){const previous=this.outputPlan().ids;this.runtimeMissingOutputs.clear();this.outputCatalog=(Array.isArray(devices)?devices:[]).filter(device=>device?.kind==='audiooutput').map(device=>({kind:'audiooutput',deviceId:device.deviceId,groupId:device.groupId,label:device.label}));return JSON.stringify(previous)!==JSON.stringify(this.outputPlan().ids);}
  resolvedOutput(id){return this.outputPlan().aliases.get(id==='default'?'':id);}
  outputContext(id){const key=this.resolvedOutput(id);if(key===undefined)return undefined;return key===(this.outputApplied??'')?(this.primaryRoute?this.primaryRoute.context:this.context):this.extraOutputs.get(key)?.context;}
  hasOutput(id){const key=this.resolvedOutput(id);if(key===undefined||!this.running||this.outputErrors.has(key))return false;return key===(this.outputApplied??'')?(!this.primaryRoute||this.outputRouteRunning(this.primaryRoute)):this.outputRouteRunning(this.extraOutputs.get(key));}
  selectOutput(context){
    const epoch=this.outputEpoch,plan=this.outputPlan(),transition={context,epoch},restoreRunning=context.state==='running';this.outputTransitions.add(transition);
    const result=this.outputQueue.catch(()=>{}).then(async()=>{let current=plan;for(;;){const [selected,...remaining]=current.ids;if(this.qaVirtualOnly&&(!selected||typeof context.setSinkId!=='function'))throw Error('Prüfausgabe benötigt ausschließlich Virtual 1-16 - 8020 Music School.');try{if(this.qaNativeMirrorOnly)return await this.applyNativeMirrorOutput(context,selected,remaining,epoch);return await this.applyOutputs(context,selected,remaining,epoch,current.fallback,current.missing);}catch(error){if(error?.name!=='NotFoundError'||!selected||this.runtimeMissingOutputs.has(selected)||this.context!==context||this.outputEpoch!==epoch)throw error;this.runtimeMissingOutputs.add(selected);current=this.outputPlan();}}}).then(async value=>{this.assertOutput(context,epoch);if(restoreRunning&&context.state!=='running'){await this.outputDeadline(context.resume());this.assertOutput(context,epoch);if(context.state!=='running')throw Error('Tonausgabe bleibt unterbrochen.');}return value;}).finally(()=>this.outputTransitions.delete(transition));this.outputQueue=result;return result;
  }
  outputChangePending(context=this.context){if(context!==this.context)return false;for(const change of this.outputTransitions)if(change.context===context&&change.epoch===this.outputEpoch)return true;return false;}
  async setNativeMirrorOnly(value){
    if(typeof value!=='boolean'||!(this.qaVirtualOnly||this.qaSelectedMacOutput===true||this.nativeSelectedOutput===true)||!this.context||!this.ready)throw Error('QA_NATIVE_MIRROR_TRANSITION_SCOPE');
    this.qaNativeMirrorOnly=value;this.outputApplied=undefined;
    await this.selectOutput(this.context);
    if(this.context.state!=='running')await this.outputDeadline(this.context.resume());
    if(this.context.state!=='running')throw Error('QA_NATIVE_MIRROR_CONTEXT_NOT_RUNNING');
  }
  // Private owned-device receive experiment: the native helper owns the
  // hardware. Keep Web Audio running for recording, never spoof its sinkId.
  async applyNativeMirrorOutput(context,id,extras,epoch){
    this.assertOutput(context,epoch);
    const selectedDevice=(this.outputCatalog??[]).find(d=>d.kind==='audiooutput'&&d.deviceId===id);
    // An explicit prejoin ID may precede the browser catalog. This path only
    // silences Web Audio; the broker still resolves/authorizes native hardware.
    const selectedMac=this.qaSelectedMacOutput===true&&(!selectedDevice||/^(?:MacBook Pro-Lautsprecher(?: \(Built-in\))?|Virtual 1-16 - 8020 Music School(?: \(Virtual\))?)$/.test(selectedDevice.label??''));
    const normalSelected=this.nativeSelectedOutput===true;
    const isolatedClock=(selectedMac||normalSelected)&&!!this.outputFactory;
    if(!(this.qaVirtualOnly||selectedMac||normalSelected)||!id&&!normalSelected||extras.length||!isolatedClock&&(this.primaryRoute||this.extraOutputs.size)||typeof context.setSinkId!=='function')throw Error('QA_NATIVE_MIRROR_OUTPUT_SCOPE');
    this.outputState(id,'pending');
    try{
      if(!isolatedClock||context.sinkId?.type!=='none')await this.outputDeadline(context.setSinkId({type:'none'}));this.assertOutput(context,epoch);
      if(context.sinkId?.type!=='none')throw Error('QA_NATIVE_MIRROR_SINK_UNCONFIRMED');
      if(isolatedClock){
        if(this.primaryRoute){this.releaseOutputRoute(this.primaryRoute);this.primaryRoute=null;this.outputElement=this.outputNode=null;this.guard.connect(context.destination);}
        for(const route of this.extraOutputs.values())this.releaseOutputRoute(route);
        this.extraOutputs.clear();this.outputErrors.clear();
      }
      this.outputApplied=id;this.outputState(id,'ready');
    }catch(error){if(this.context===context&&this.outputEpoch===epoch)this.outputState(id,'error',error);throw error;}
  }
  assertOutput(context,epoch){if(this.context!==context||this.outputEpoch!==epoch||context.state==='closed')throw Error('Audioauswahl wurde beendet.');}
  outputDeadline(operation){let timer;return Promise.race([operation,new Promise((_,reject)=>{timer=globalThis.setTimeout(()=>reject(Error('Die Audioausgabe antwortet nicht. Gerät prüfen und erneut auswählen.')),this.outputTimeoutMs);})]).finally(()=>globalThis.clearTimeout(timer));}
  outputState(id,state,error){const key=id==='default'?'':id;this.onOutputState(key||'default',state,error);for(const [alias,target]of this.outputPlan().aliases)if(alias!==key&&target===key)this.onOutputState(alias||'default',state,error);}
  async makeOutputRoute(context,id,epoch){
    if(!context.createMediaStreamDestination)throw Error('Dieser Browser kann das gewählte Ausgabegerät für die Session nicht gezielt ansprechen.');
    const node=context.createMediaStreamDestination(),route={node,guard:this.guard,released:false};this.pendingOutputs.add(route);
    const current=()=>{this.assertOutput(context,epoch);if(route.released)throw Error('Audioauswahl wurde beendet.');};
    try{
      if(context.setSinkId&&this.outputFactory){
        // Keep additional sinks on Web Audio's render path. An HTML media
        // element adds its own stream playout scheduler and clock correction.
        const sink=route.context=this.outputFactory({sampleRate:context.sampleRate,latencyHint:'interactive'});
        route.input=sink.createMediaStreamSource(node.stream);
        await this.outputDeadline((async()=>{await sink.setSinkId(id);current();await sink.resume();current();if(sink.state!=='running')throw Error('Die zusätzliche Audioausgabe bleibt unterbrochen.');route.channelRoute=connectOutputChannels(sink,route.input,sink.destination,this.outputChannels[id||'default']??null);route.selection=this.outputChannels[id||'default']??null;})());
      }else{
        const element=route.element=this.element();if(!element.setSinkId)throw Error('Dieser Browser kann das gewählte Ausgabegerät für die Session nicht gezielt ansprechen.');
        if(this.outputChannels[id||'default']!==undefined&&this.outputChannels[id||'default']!==null)throw Error('Dieser Browser unterstützt die gezielte Ausgangskanalwahl für dieses Gerät nicht.');
        element.srcObject=node.stream;route.selection=null;
        await this.outputDeadline((async()=>{await element.setSinkId(id);current();await element.play();current();})());
      }
      current();return route;
    }catch(error){this.releaseOutputRoute(route);throw error;}finally{this.pendingOutputs.delete(route);}
  }
  outputRouteRunning(route){return !!route&&!route.released&&(route.context?route.context.state==='running':!route.element.paused);}
  releaseOutputRoute(route){if(!route||route.released)return;route.released=true;try{route.guard?.disconnect(route.node);}catch{}if(route.element){route.element.pause();route.element.srcObject=null;}try{route.channelRoute?.dispose();route.input?.disconnect();}catch{}if(route.context&&route.context.state!=='closed'){try{Promise.resolve(route.context.close()).catch(()=>{});}catch{}}route.node.disconnect();for(const track of route.node.stream?.getTracks?.()??[])track.stop();}
  async applyOutputs(context,id,extras,epoch,fallback=false,missing=[]){
    this.assertOutput(context,epoch);const primaryChanged=this.outputApplied!==id&&!(id===''&&this.outputApplied===undefined)||this.nativeSelectedOutput===true&&!this.primaryRoute;
    if(primaryChanged||this.outputElement?.paused){
      this.outputState(id,'pending');let staged;
      try{
        // Native handoff must not retarget the render clock used by recording.
        // Browser fallback owns a separate sink clock, like additional outputs.
        if((this.qaSelectedMacOutput===true||this.nativeSelectedOutput===true)&&context.setSinkId&&this.outputFactory){
          if(context.sinkId?.type!=='none')await this.outputDeadline(context.setSinkId({type:'none'}));this.assertOutput(context,epoch);
          const route=staged=await this.makeOutputRoute(context,id,epoch);this.assertOutput(context,epoch);this.guard.connect(route.node);this.primaryChannelRoute?.dispose();this.primaryChannelRoute=null;this.primaryAppliedChannel=null;if(this.primaryRoute)this.releaseOutputRoute(this.primaryRoute);else this.guard.disconnect(context.destination);this.primaryRoute=route;this.outputElement=route.element;this.outputNode=route.node;
        }
        else if(context.setSinkId){const switchOperation=Promise.resolve(context.setSinkId(id));try{await this.outputDeadline(switchOperation);}catch(error){switchOperation.then(()=>{if(this.context!==context||this.outputEpoch!==epoch||context.state==='closed')return;this.outputApplied=null;void this.selectOutput(context).then(async()=>{this.assertOutput(context,epoch);if(context.state!=='running')await this.outputDeadline(context.resume());this.assertOutput(context,epoch);if(context.state!=='running')throw Error('Tonausgabe bleibt unterbrochen.');this.callFocus.activate();}).catch(error=>{if(this.context===context&&this.outputEpoch===epoch)this.onOutputError(error);});},()=>{});throw error;}this.assertOutput(context,epoch);if(this.primaryRoute){this.guard.connect(context.destination);this.releaseOutputRoute(this.primaryRoute);this.primaryRoute=null;this.outputElement=null;this.outputNode=null;}}
        else if(!id&&this.primaryRoute){this.guard.connect(context.destination);this.releaseOutputRoute(this.primaryRoute);this.primaryRoute=null;this.outputElement=null;this.outputNode=null;}
        else if(id){const route=staged=await this.makeOutputRoute(context,id,epoch);this.assertOutput(context,epoch);this.guard.connect(route.node);this.primaryChannelRoute?.dispose();this.primaryChannelRoute=null;this.primaryAppliedChannel=null;if(this.primaryRoute)this.releaseOutputRoute(this.primaryRoute);else this.guard.disconnect(context.destination);this.primaryRoute=route;this.outputElement=route.element;this.outputNode=route.node;}
        this.outputApplied=id;
      }catch(error){if(staged!==this.primaryRoute)this.releaseOutputRoute(staged);if(this.context===context&&this.outputEpoch===epoch)this.outputState(id,'error',error);throw error;}
    }
    if(this.qaVirtualOnly&&context.sinkId!==id)throw Error('Prüfausgang wurde nicht vom Browser bestätigt.');
    const primaryChannel=fallback?null:this.outputChannels[id||'default']??null;
    try{if(this.primaryRoute&&(this.primaryRoute.selection??null)!==primaryChannel)throw Error('Dieser Browser unterstützt die gezielte Ausgangskanalwahl für dieses Gerät nicht.');
    if(!this.primaryRoute&&((this.primaryAppliedChannel??null)!==primaryChannel||primaryChanged&&primaryChannel!==null)){const next=connectOutputChannels(context,this.guard,context.destination,primaryChannel);if(this.primaryChannelRoute)this.primaryChannelRoute.dispose();else if(primaryChannel!==null)this.guard.disconnect(context.destination);this.primaryChannelRoute=next;this.primaryAppliedChannel=primaryChannel;}
    this.outputState(id,'ready');}catch(error){this.outputState(id,'error',error);throw error;}
    // Retire removed sinks even if a newly selected additional sink is unavailable.
    for(const [key,route]of this.extraOutputs)if(!extras.includes(key)){this.releaseOutputRoute(route);this.extraOutputs.delete(key);this.outputErrors.delete(key);}
    for(const key of this.outputErrors.keys())if(!extras.includes(key))this.outputErrors.delete(key);
    await Promise.all(extras.map(async key=>{
      let route=this.extraOutputs.get(key);if(this.outputRouteRunning(route)&&(route.selection??null)===(this.outputChannels[key||'default']??null)){this.outputState(key,'ready');return;}
      this.outputState(key,'pending');let next;
      try{
        next=await this.makeOutputRoute(context,key,epoch);this.assertOutput(context,epoch);this.guard.connect(next.node);this.extraOutputs.set(key,next);this.releaseOutputRoute(route);this.outputErrors.delete(key);this.outputState(key,'ready');
      }catch(error){if(next!==this.extraOutputs.get(key))this.releaseOutputRoute(next);if(this.context!==context||this.outputEpoch!==epoch)return;this.outputState(key,'error',error);if(this.outputErrors.get(key)!==error.message){this.outputErrors.set(key,error.message);this.onOutputError(Error('Eine zusätzliche Audioausgabe ist nicht verbunden: '+error.message));}}
    }));
    this.assertOutput(context,epoch);for(const id of missing)this.outputState(id,fallback?'fallback':'unavailable');
  }
  setOutputMuted(value){this.outputMuted=value===true;this.guard?.port?.postMessage({muted:this.outputMuted});return this.outputMuted;}
  get destination(){return this.guard;}
  clearOutput(){this.primaryChannelRoute?.dispose();this.primaryChannelRoute=null;this.primaryAppliedChannel=null;this.outputEpoch++;this.outputTransitions.clear();this.outputQueue=Promise.resolve();this.outputApplied=undefined;for(const route of this.pendingOutputs)this.releaseOutputRoute(route);this.pendingOutputs.clear();this.releaseOutputRoute(this.primaryRoute);this.primaryRoute=null;for(const route of this.extraOutputs.values())this.releaseOutputRoute(route);this.extraOutputs.clear();this.outputErrors.clear();this.outputElement=null;this.outputNode=null;}
  async close(){this.clockRecovery.stop();this.callFocus.release();try{disposePeakGuard(this.guard);}finally{this.guard=null;}this.clearOutput();const context=this.context;this.context=null;this.preparing=null;this.ready=false;if(context){context.onstatechange=null;if(context.state!=='closed')await context.close();}}
  get running(){return this.ready&&this.context?.state==='running';}
}
