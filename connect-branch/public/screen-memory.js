import {captureStep,firstScreenFrame} from './screen-capture-deadline.js';
import {watchScreenStream} from './screen-live-recovery.js';
export function screenSourceError(error){const message=String(error?.message??error).replace(/^Error invoking remote method 'connect:(?:restore-screen|select-screen|screen-active|screen-sources|saved-screens|forget-screens)':\s*(?:Error:\s*)?/,'');return message===error?.message?error:new Error(message,{cause:error});}
// Remembered desktop sources stay local until normal room admission adopts them.
export class ScreenMemory {
 constructor({native,media,schedule=(fn,ms)=>setTimeout(fn,ms),unschedule=id=>clearTimeout(id),verifyFrame=firstScreenFrame,timeoutMs=12000}){Object.assign(this,{native,media,schedule,unschedule,verifyFrame,timeoutMs});this.sources=new WeakMap();this.trackIdentities=new WeakMap();this.entries=[];this.generation=0;this.desktopRequests=new Set();this.pendingSDKCaptures=new Map();this.captureEpoch=0;this.healthEvents=[];}
 trackId(track){return this.trackIdentities.get(track)??track?.id;}
 get unsettledCaptures(){return this.pendingSDKCaptures.size;}
 diagnostics(){return this.healthEvents.map(value=>({...value}));}
 event(stage,outcome){this.healthEvents.push({at:Date.now(),stage,outcome});if(this.healthEvents.length>128)this.healthEvents.shift();try{Promise.resolve(this.native?.captureHealthEvent?.({stage,outcome})).catch(()=>{});}catch{}}
 async step(stage,operation,{onLate,signal}={}){const controller=new AbortController(),abort=()=>controller.abort();this.desktopRequests.add(controller);this.event(stage,'begin');if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});try{const value=await captureStep(()=>operation(controller.signal),{signal:controller.signal,timeoutMs:this.timeoutMs,schedule:this.schedule,unschedule:this.unschedule,onLate});this.event(stage,'ready');return value;}catch(error){this.event(stage,['TimeoutError','AbortError'].includes(error?.name)?error.name:'failed');throw error;}finally{signal?.removeEventListener('abort',abort);controller.abort();this.desktopRequests.delete(controller);}}
 async desktopCapture(source,generation,{signal,valid=()=>true}={}){
  const wanted=()=>generation===this.generation&&!signal?.aborted&&valid();
  for(let attempt=0;attempt<3;attempt++){
   let stream;
   try{
    if(!wanted())throw Object.assign(Error('Bildschirmwahl abgebrochen.'),{name:'AbortError'});
    if(this.unsettledCaptures>=4||[...this.pendingSDKCaptures.values()].filter(epoch=>epoch===this.captureEpoch).length>=2)throw Error('Bildschirmdienst antwortet noch nicht. Kein weiterer Abgriff gestartet.');
    stream=await this.step('capture',()=>{const token=Symbol();this.pendingSDKCaptures.set(token,this.captureEpoch);let request;try{request=this.media.getUserMedia({audio:false,video:{mandatory:{chromeMediaSource:'desktop',chromeMediaSourceId:source.id}}});}catch(error){this.pendingSDKCaptures.delete(token);throw error;}return Promise.resolve(request).then(value=>{this.pendingSDKCaptures.delete(token);return value;},error=>{this.pendingSDKCaptures.delete(token);throw error;});},{signal,onLate:value=>value.getTracks().forEach(track=>track.stop())});
    if(!wanted())throw Object.assign(Error('Bildschirmwahl abgebrochen.'),{name:'AbortError'});
    await this.step('first-frame',signal=>this.verifyFrame(stream,{signal,schedule:this.schedule,unschedule:this.unschedule}),{signal});
    if(!wanted())throw Object.assign(Error('Bildschirmwahl abgebrochen.'),{name:'AbortError'});
    return stream;
   }catch(error){
    stream?.getTracks().forEach(track=>track.stop());
    if(error?.name!=='TimeoutError'||!wanted())throw error;
    if(attempt===0){this.event('local-retry','begin');continue;}
    if(attempt===1&&this.native?.recoverScreen){
     const ticket=globalThis.crypto.randomUUID();
     const result=await this.step('independent-probe',signal=>{const cancel=()=>{Promise.resolve(this.native.cancelScreenRecovery?.(ticket)).catch(()=>{});};signal.addEventListener('abort',cancel,{once:true});return this.native.recoverScreen(source.id,ticket);},{signal});
     if(!wanted())throw Object.assign(Error('Bildschirmwahl abgebrochen.'),{name:'AbortError'});
     if(result?.service===0||result?.service===1){this.captureEpoch++;this.event('service-recovery','retry-source');continue;}
     if(result?.probe===0){this.event('independent-probe','healthy');continue;}
    }
    throw error;
   }
  }
 }

 async capture({signal}={}){
  this.cancel();const generation=this.generation;let stream;
  try{
   stream=await new Promise((resolve,reject)=>{
    let settled=false,timer;const abort=()=>finish(Object.assign(Error('Bildschirmwahl abgebrochen.'),{name:'AbortError'}));
    const finish=(error,value)=>{if(settled)return;settled=true;if(timer!==undefined)this.unschedule(timer);signal?.removeEventListener('abort',abort);if(this.pendingCapture===abort)this.pendingCapture=null;error?reject(error):resolve(value);};
    if(signal?.aborted){abort();return;}
    this.pendingCapture=abort;signal?.addEventListener('abort',abort,{once:true});
    timer=this.schedule(()=>finish(Object.assign(Error('Bildschirmwahl dauert zu lange. Bitte erneut wählen.'),{name:'TimeoutError'})),60000);
    // Invoke in the original user gesture. Browsers cannot dismiss the OS picker
    // programmatically; a late permission grant must never resurrect this request.
    try{Promise.resolve(this.media.getDisplayMedia({video:{resizeMode:'none'},audio:false})).then(value=>{if(settled){value.getTracks().forEach(track=>track.stop());return;}finish(null,value);},error=>finish(error));}catch(error){finish(error);}
   });
   if(generation!==this.generation||signal?.aborted)throw Object.assign(Error('Bildschirmwahl abgebrochen.'),{name:'AbortError'});
   const receipt=await this.native?.shareReady?.();
   if(generation!==this.generation||signal?.aborted)throw Object.assign(Error('Bildschirmwahl abgebrochen.'),{name:'AbortError'});
   if(receipt?.source){const entries=await this.native.savedScreens();if(generation===this.generation&&!signal?.aborted){this.sources.set(stream,receipt.source);this.entries=entries;}}
   if(generation!==this.generation||signal?.aborted)throw Object.assign(Error('Bildschirmwahl abgebrochen.'),{name:'AbortError'});
   return stream;
  }catch(error){stream?.getTracks().forEach(track=>track.stop());throw error;}
 }
 name(stream){return this.sources.get(stream)?.name??stream.getVideoTracks()[0]?.label??'Bildschirm';}
 async list(){return this.native?.screenSources?this.native.screenSources():[];}
 async select(id){this.cancel();const generation=this.generation,source=await this.step('select',()=>this.native.selectScreen(id));let stream;try{if(generation!==this.generation)throw Error('Bildschirmwahl abgebrochen.');stream=await this.desktopCapture(source,generation);if(generation!==this.generation)throw Error('Bildschirmwahl abgebrochen.');if(stream.getVideoTracks()[0]?.readyState!=='live')throw Error('Bildschirmquelle nicht verfügbar.');const entries=await this.step('saved-sources',()=>this.native.savedScreens());if(generation!==this.generation)throw Error('Bildschirmwahl abgebrochen.');this.sources.set(stream,source);this.entries=entries;return stream;}catch(error){stream?.getTracks().forEach(track=>track.stop());throw error;}}
 adoptIdentity(previous,selected){const updated={...previous,...selected,enabled:previous.enabled};this.entries=this.entries.map(entry=>entry.id===previous.id?updated:entry);return updated;}
 async restore(){
  if(!this.native?.savedScreens)return{streams:[],errors:[]};
  this.cancel();const generation=this.generation,streams=[],errors=[];let entries;
  try{entries=await this.step('saved-sources',()=>this.native.savedScreens());}catch(error){if(generation===this.generation)errors.push(screenSourceError(error).message);return{streams,errors};}
  if(generation!==this.generation)return{streams,errors};this.entries=entries;
  for(const source of entries){
   if(generation!==this.generation)break;if(!source.enabled)continue;let stream;
   try{
    const selected=await this.step('restore',()=>this.native.restoreScreen(source.id));
    if(generation!==this.generation)break;
    const restored=this.adoptIdentity(source,selected);
    stream=await this.desktopCapture(selected,generation);
    if(generation!==this.generation){stream.getTracks().forEach(t=>t.stop());continue;}
    if(stream.getVideoTracks()[0]?.readyState!=='live')throw Error(source.name+' · nicht verfügbar');
    this.sources.set(stream,restored);streams.push(stream);
   }catch(error){stream?.getTracks().forEach(t=>t.stop());if(generation===this.generation)errors.push(screenSourceError(error).message);}
  }
  if(generation!==this.generation){streams.forEach(stream=>stream.getTracks().forEach(t=>t.stop()));return{streams:[],errors:[]};}
  return{streams,errors};
 }

 id(stream){return this.sources.get(stream)?.id;}
 async reopen(id){const entry=this.entries.find(value=>value.id===id);if(!entry)throw Error('Bildschirmquelle nicht gespeichert.');this.cancel();const generation=this.generation,source=await this.step('restore',()=>this.native.restoreScreen(id));if(generation!==this.generation)throw Error('Bildschirmwahl abgebrochen.');const restored=this.adoptIdentity(entry,source),stream=await this.desktopCapture(source,generation);try{if(generation!==this.generation)throw Error('Bildschirmwahl abgebrochen.');if(stream.getVideoTracks()[0]?.readyState!=='live')throw Error('Bildschirmquelle nicht verfügbar.');this.sources.set(stream,restored);await this.active(stream,true);if(generation!==this.generation)throw Error('Bildschirmwahl abgebrochen.');return stream;}catch(error){stream.getTracks().forEach(track=>track.stop());throw error;}}
 async ready(stream){return this.native?.shareReady?this.native.shareReady(this.sources.get(stream)?.id):{controllable:false};}
 // Called only after a preview or admitted room owner has adopted the stream.
 // The owner supplies both its current-identity check and transactional swap.
 watch(stream,{current,replace,...options}){
  if(!this.native?.recoverScreen||!this.sources.has(stream))return()=>{};
  return watchScreenStream(stream,{...options,current,replace,schedule:this.schedule,unschedule:this.unschedule,event:(stage,outcome)=>this.event(stage,outcome),
   probe:signal=>this.step('live-probe',stepSignal=>{
    const ticket=globalThis.crypto.randomUUID(),cancel=()=>{Promise.resolve(this.native.cancelScreenRecovery?.(ticket)).catch(()=>{});};
    signal.addEventListener('abort',cancel,{once:true});stepSignal.addEventListener('abort',cancel,{once:true});
    if(signal.aborted||!current())throw Object.assign(Error('Bildschirmwiederherstellung abgebrochen.'),{name:'AbortError'});
    return Promise.resolve(this.native.recoverScreen(this.sources.get(stream).id,ticket)).finally(()=>signal.removeEventListener('abort',cancel));
   }),
   renew:async(signal,result,stillStalled)=>{
    if(signal.aborted||!stillStalled())throw Object.assign(Error('Bildschirmwiederherstellung abgebrochen.'),{name:'AbortError'});
    const previous=this.sources.get(stream),generation=this.generation;
    const selected=await this.step('restore',()=>this.native.restoreScreen(result.sourceID??previous.id),{signal});
    if(signal.aborted||!stillStalled())throw Object.assign(Error('Bildschirmwiederherstellung abgebrochen.'),{name:'AbortError'});
    const replacement=await this.desktopCapture(selected,generation,{signal,valid:stillStalled});
    if(signal.aborted||!stillStalled()){replacement.getTracks().forEach(track=>track.stop());throw Object.assign(Error('Bildschirmwiederherstellung abgebrochen.'),{name:'AbortError'});}
    const restored=this.adoptIdentity(previous,selected);this.sources.set(stream,restored);this.sources.set(replacement,restored);const oldTrack=stream.getVideoTracks()[0],newTrack=replacement.getVideoTracks()[0];if(oldTrack&&newTrack)this.trackIdentities.set(newTrack,this.trackId(oldTrack));return replacement;
   }});
 }
 cancel(){this.generation++;this.pendingCapture?.();for(const controller of this.desktopRequests)controller.abort();}
 async setEnabled(id,enabled){if(!this.entries.some(entry=>entry.id===id))throw Error('Bildschirmquelle nicht gespeichert.');if(this.native?.screenActive){const receipt=await this.native.screenActive(id,enabled);if(receipt?.ok!==true)throw Error('Bildschirmstatus nicht bestätigt.');}this.entries=this.entries.map(entry=>entry.id===id?{...entry,enabled}:entry);}
 async active(stream,enabled){const source=this.sources.get(stream);if(source){await this.setEnabled(source.id,enabled);source.enabled=enabled;}}
 async forgetSource(id){if(this.native?.forgetScreens)await this.native.forgetScreens([id]);this.entries=this.entries.filter(source=>source.id!==id);}
 async forget(streams){const ids=streams.map(stream=>this.sources.get(stream)?.id).filter(Boolean);if(ids.length&&this.native?.forgetScreens){await this.native.forgetScreens([...new Set(ids)]);this.entries=this.entries.filter(source=>!ids.includes(source.id));}}
}
