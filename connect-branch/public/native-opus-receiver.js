import{nativeReceiveTerminalMeasurements,receiveCandidateRoute}from'./native-receive-diagnostics.js';
import{setCompatibleLocalDescription}from'./bundled-extmaps.js';
// One receive connection per authenticated member/source generation. The caller
// owns catalog authorization and mounts through the normal mixer/recording graph.
export async function hasDecodedNativeAudio(pc){
 const reports=await pc.getStats();
 return [...reports.values()].some(r=>r.type==='inbound-rtp'&&r.kind==='audio'&&Number.isFinite(r.totalSamplesReceived)&&r.totalSamplesReceived>(r.concealedSamples??0)&&r.packetsReceived>0);
}
// A confirmed relay already supplies the fallback route in this answer.
// Slow additional servers must not hold that usable SDP behind the startup timeout.
function browserAnswerCandidatesReady(pc){
 return pc.iceGatheringState==='complete'||pc.localDescription?.type==='answer'&&/^a=candidate:[^\r\n]+ typ relay(?:[ \r\n]|$)/im.test(pc.localDescription.sdp);
}
export class NativeOpusReceiver{
 constructor({current,sourceFor,send,mount,onError=()=>{},onDiagnostic=()=>{},createPeer=options=>new RTCPeerConnection(options),configuration=()=>({}),describe=setCompatibleLocalDescription,decoded=hasDecodedNativeAudio,maxSources=8,timeoutMs=10000,nativeStartupMs=timeoutMs,nativeEligible=()=>false,openNative=null,directEligible=()=>false,openDirect=null}){
  Object.assign(this,{current,sourceFor,send,mount,onError,onDiagnostic,createPeer,configuration,describe,decoded,maxSources,timeoutMs,nativeStartupMs,nativeEligible,openNative,directEligible,openDirect});this.entries=new Map();this.pending=new Map();this.retiring=new Set();this.closed=false;this.terminalReceipts=[];this.failures=[];this.warmRecoveries=new Map();
 }
 diagnose(peer,phase){try{this.onDiagnostic({peer,phase});}catch{}}
 fail(e,error,reason){
  if(this.entries.get(e.key)!==e)return;
  const raw=typeof error?.code==='string'?error.code:error?.message,code=typeof raw==='string'&&/^[A-Z][A-Z0-9_]{1,63}$/.test(raw)?raw:'NATIVE_RECEIVE_FAILED';
  this.failures.push({backend:e.backend??'browser',code,...(e.backend==='native'&&typeof e.stage==='string'&&/^[A-Z_]{1,32}$/.test(e.stage)?{stage:e.stage}:{}),cause:['Error','TypeError','NotSupportedError','OperationError','InvalidStateError','SecurityError','AbortError'].includes(error?.causeName??error?.name)?error.causeName??error.name:'Error'});if(this.failures.length>8)this.failures.shift();
  const {peer,source,epoch}=e,restartable=e.backend==='native'&&e.readySent===true&&reason==='receive-fault-notification';
  if(restartable){this.warmRecoveries.set(e.key,{peer,source,epoch});while(this.warmRecoveries.size>128)this.warmRecoveries.delete(this.warmRecoveries.keys().next().value);}
  if(reason)this.diagnose(peer,reason);
  this.diagnose(peer,'receive-failed');
  this.retire(e);
  if(!this.current(peer))return;
  try{this.send(peer,{kind:'native-opus-v1',action:'failed',source,epoch,...(restartable?{retry:'native-receiver-once'}:{})});}
  catch{} // The room can disconnect while the native endpoint is failing.
  this.onError(error,{peer,source});
 }
 key(peer,source){return peer.id+':'+source;}
 live(e){return this.entries.get(e.key)===e&&this.current(e.peer)&&this.sourceFor(e.peer,e.source)?.stream===e.source;}
 retire(e){if(this.entries.get(e.key)!==e)return;this.diagnose(e.peer,'receive-retired');this.entries.delete(e.key);clearTimeout(e.timer);clearTimeout(e.readyTimer);clearTimeout(e.healthTimer);e.cancelGather?.();e.unsubscribeFault?.();if(e.pc){e.pc.ontrack=null;e.pc.onconnectionstatechange=null;}try{e.dispose?.();}finally{e.pc?.close();if(e.input){let closed;try{closed=e.input.close();}catch(error){closed=Promise.reject(error);}const closing=Promise.resolve(closed).then(receipt=>{const value=nativeReceiveTerminalMeasurements(receipt);if(value){this.terminalReceipts.push(value);if(this.terminalReceipts.length>8)this.terminalReceipts.shift();}}).catch(()=>{});this.retiring.add(closing);void closing.finally(()=>this.retiring.delete(closing));}}}
 async settleRetired(){while(this.retiring.size)await Promise.all([...this.retiring]);}
 remove(peer){for(const[key,value]of this.warmRecoveries)if(value.peer===peer)this.warmRecoveries.delete(key);for(const e of this.entries.values())if(e.peer===peer)this.retire(e);for(const [key,p]of this.pending)if(p.peer===peer){clearTimeout(p.timer);this.pending.delete(key);}}
 reconcile(peer){
  for(const e of this.entries.values())if(e.peer===peer&&!this.live(e))this.retire(e);
  const tasks=[];for(const [key,p]of this.pending)if(p.peer===peer){
   if(!this.current(peer)){clearTimeout(p.timer);this.pending.delete(key);}
   else if(this.sourceFor(peer,p.value.source)?.stream===p.value.source){clearTimeout(p.timer);this.pending.delete(key);tasks.push(this.receive(peer,p.value));}
  }
  return Promise.allSettled(tasks);
 }
 close(){this.closed=true;this.warmRecoveries.clear();for(const e of this.entries.values())this.retire(e);for(const p of this.pending.values())clearTimeout(p.timer);this.pending.clear();}

 async receiveNative(peer,value,key,backend='native'){
  const recovering=backend==='native'&&this.warmRecoveries.get(key)?.peer===peer;if(recovering)this.warmRecoveries.delete(key);
  const e={key,peer,source:value.source,epoch:value.epoch,mounted:false,backend,stage:'OPEN'};this.entries.set(key,e);
  this.diagnose(peer,backend==='direct'?'receive-direct':'receive-native');
  const failed=error=>this.fail(e,error);
  e.timer=setTimeout(()=>failed(Object.assign(Error('Native Audioverbindung antwortet nicht.'),{code:'NATIVE_RECEIVE_TIMEOUT'})),backend==='native'?this.nativeStartupMs:this.timeoutMs);
  try{
   const input=await (backend==='direct'?this.openDirect:this.openNative)({peer,description:value.description,channels:value.format.channels,source:e.source,epoch:e.epoch,...(recovering?{recovering:true}:{}),onStage:stage=>{if(this.live(e)&&['CONTEXT','OUTPUT_CATALOG','OUTPUT_PLAN','OUTPUT_OWNERSHIP','INPUT'].includes(stage))e.stage=stage;},current:()=>this.live(e)});
   if(!this.live(e)){await input.close();return false;}e.input=input;e.stage='INPUT_VALIDATION';
   if(backend==='direct'&&(!input.inputNode||input.inputNode.context!==input.context))throw Error('Direkter Audioempfang gehört zu keinem gültigen Audiokontext.');
   if(input.description?.type!=='answer'||typeof input.description.sdp!=='string'||!input.description.sdp||!input.stream?.getAudioTracks().some(t=>t.readyState==='live'))throw Error('Nativer Audioempfang wurde nicht erstellt.');
   e.stage='MOUNT';const dispose=this.mount({peer,source:e.source,epoch:e.epoch,track:input.stream.getAudioTracks()[0],stream:input.stream,receiveInput:input,...(backend==='direct'?{inputNode:input.inputNode,inputContext:input.context}:{}),channels:value.format.channels});
   if(!this.live(e)){dispose?.();return false;}e.dispose=dispose;e.mounted=true;
   const unsubscribe=input.onFault?.(error=>this.fail(e,error,'receive-fault-notification'));
   if(!this.live(e)){unsubscribe?.();return false;}
   e.unsubscribeFault=unsubscribe;
   e.stage='ANSWER';if(!this.send(peer,{kind:'native-opus-v1',action:'answer',source:e.source,epoch:e.epoch,description:input.description}))throw Error('Native Verbindungsantwort konnte nicht gesendet werden.');
   this.diagnose(peer,'receive-answer');
   e.stage='MONITOR';let missedHealthChecks=0;
   const monitor=async()=>{
    if(!this.live(e))return;
    try{
     await input.receiveStats();
     missedHealthChecks=0;
    }catch(error){
     if(++missedHealthChecks>=2){this.fail(e,error,'receive-health-check-failed');return;}
    }
    if(this.live(e))e.healthTimer=setTimeout(monitor,1000);
   };
   const ready=async()=>{
    if(!this.live(e)){this.retire(e);return;}
    try{
     const stats=await input.receiveStats();if(!this.live(e))return;if(backend==='direct'&&stats.route)e.route=stats.route;
     if((backend!=='direct'||stats.worklet?.frames>0)&&stats.sources?.some(s=>s.packets>0&&Number.isFinite(s.decodedFrames)&&s.decodedFrames>(s.concealedFrames??0))){
      if(!this.send(peer,{kind:'native-opus-v1',action:'ready',source:e.source,epoch:e.epoch}))throw Error('Audioempfang konnte nicht bestätigt werden.');
      e.readySent=true;clearTimeout(e.timer);this.diagnose(peer,'receive-ready');e.healthTimer=setTimeout(monitor,1000);return;
     }
    }catch(error){failed(error);return;}
    e.readyTimer=setTimeout(ready,50);
   };
   void ready();return true;
  }catch(error){failed(error);return false;}
  finally{if(this.entries.get(key)===e&&!this.live(e))this.retire(e);}
 }

 async receive(peer,value){
  if(this.closed||!this.current(peer)||value?.kind!=='native-opus-v1'||!/^[a-f0-9]{48}$/.test(value.source??'')||!/^[a-f0-9]{32}$/.test(value.epoch??''))return false;
  const key=this.key(peer,value.source),previous=this.entries.get(key),waiting=this.pending.get(key);
  if(value.action==='stop'){if(previous?.peer===peer&&previous.epoch===value.epoch)this.retire(previous);if(waiting?.peer===peer&&waiting.value.epoch===value.epoch){clearTimeout(waiting.timer);this.pending.delete(key);}return true;}
  if(value.action!=='offer'||value.description?.type!=='offer'||typeof value.description.sdp!=='string'||!value.description.sdp.length||value.description.sdp.length>65536||value.format?.sampleRate!==48000||![1,2].includes(value.format.channels)||![120,240].includes(value.format.frameSamples))return false;
  this.diagnose(peer,'receive-offer');
  if(this.sourceFor(peer,value.source)?.stream!==value.source){
   if(previous)this.retire(previous);
   if(waiting?.peer===peer&&waiting.value.epoch===value.epoch)return true;
   const count=[...this.entries.values(),...this.pending.values()].filter(e=>e.peer===peer).length;
   if(!previous&&!waiting&&count>=this.maxSources)return false;
   if(waiting)clearTimeout(waiting.timer);
   this.diagnose(peer,'receive-await-catalog');const p={peer,value:{kind:value.kind,action:value.action,source:value.source,epoch:value.epoch,description:{...value.description},format:{...value.format}}};
   p.timer=setTimeout(()=>{if(this.pending.get(key)===p){this.diagnose(peer,'receive-catalog-timeout');this.pending.delete(key);}},this.timeoutMs);this.pending.set(key,p);return true;
  }
  if(waiting){clearTimeout(waiting.timer);this.pending.delete(key);}
  if(previous?.peer===peer&&previous.epoch===value.epoch)return true;
  if(!previous&&[...this.entries.values(),...this.pending.values()].filter(e=>e.peer===peer).length>=this.maxSources)return false;
  if(previous)this.retire(previous);
  if(value.format.transport==='direct-opus-v1'&&this.openDirect&&this.directEligible(peer,value))return this.receiveNative(peer,value,key,'direct');
  if(this.openNative&&this.nativeEligible(peer,value))return this.receiveNative(peer,value,key);
  this.diagnose(peer,'receive-browser');
  let pc;try{pc=this.createPeer(this.configuration());}catch(error){this.onError(error,{peer,source:value.source});return false;}
  const e={key,peer,source:value.source,epoch:value.epoch,pc,mounted:false};this.entries.set(key,e);
  const failed=error=>this.fail(e,error);
  e.timer=setTimeout(()=>failed(Error('Native Audioverbindung antwortet nicht.')),this.timeoutMs);
  const checkReady=async()=>{
   if(!this.live(e)){this.retire(e);return;}
   if(e.readySent||e.checking)return;e.checking=true;
   try{
    if(e.answerSent&&e.mounted&&e.pc.connectionState==='connected'&&await this.decoded(e.pc)){
     if(!this.live(e)){this.retire(e);return;}
     if(!this.send(peer,{kind:'native-opus-v1',action:'ready',source:e.source,epoch:e.epoch})){failed(Error('Audioempfang konnte nicht bestätigt werden.'));return;}
     e.readySent=true;clearTimeout(e.timer);this.diagnose(peer,'receive-ready');void e.pc.getStats().then(stats=>{if(this.live(e))e.route=receiveCandidateRoute(stats);}).catch(()=>{});return;
    }
   }catch{} // A transient stats failure never authorizes a route switch.
   finally{e.checking=false;}
   if(this.live(e)&&!e.readySent)e.readyTimer=setTimeout(checkReady,50);
  };
  e.pc.onconnectionstatechange=()=>{if(e.pc.connectionState==='failed')failed(Error('Native Audioverbindung wurde unterbrochen.'));};
  e.pc.ontrack=event=>{
   if(!this.live(e)||e.mounted||event.track.kind!=='audio'){event.track.stop();return;}
   e.mounted=true;try{e.dispose=this.mount({peer,source:e.source,epoch:e.epoch,track:event.track,pc:e.pc,channels:value.format.channels});}catch(error){failed(error);}
  };
  try{
   await e.pc.setRemoteDescription(value.description);if(!this.live(e))return false;
   if(!await this.describe(e.pc,{opusStereo:true,current:()=>this.live(e)})){if(this.live(e))throw Error('Native Audioantwort wurde nicht erstellt.');return false;}
   if(!this.live(e))return false;
   if(!browserAnswerCandidatesReady(e.pc))await new Promise((resolve,reject)=>{
    const changed=()=>{if(browserAnswerCandidatesReady(e.pc)){cleanup();resolve();}};
    const cleanup=()=>{e.pc.removeEventListener('icegatheringstatechange',changed);e.pc.removeEventListener('icecandidate',changed);e.cancelGather=null;};
    e.cancelGather=()=>{cleanup();reject(Error('Native Audioverbindung wurde beendet.'));};
    e.pc.addEventListener('icegatheringstatechange',changed);e.pc.addEventListener('icecandidate',changed);changed();
   });
   if(!this.live(e))return false;
   if(!this.send(peer,{kind:'native-opus-v1',action:'answer',source:e.source,epoch:e.epoch,description:{type:'answer',sdp:e.pc.localDescription.sdp}}))throw Error('Native Verbindungsantwort konnte nicht gesendet werden.');
   e.answerSent=true;this.diagnose(peer,'receive-answer');void checkReady();return true;
  }catch(error){failed(error);return false;}
  finally{if(this.entries.get(key)===e&&!this.live(e))this.retire(e);}
 }
}
