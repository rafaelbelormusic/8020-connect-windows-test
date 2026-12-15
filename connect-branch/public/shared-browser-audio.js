// Capture only explicitly armed owned tabs. One stable program bus avoids a new
// call source on each tab change; it never contains microphone/system audio.
export{ProgramPlaybackState,programAudioActive,programAudioNeedsMix}from'./program-playback-state.js';
export const CHROME_SOURCE='chrome-tap';
export class SharedBrowserAudio{
 constructor({native,media,openNative=null,openBus,adopt,release,setPaused=async()=>{},onError=()=>{},timeoutMs=8000}){this.openNative=openNative;this.cleanups=new WeakMap();this.faults=new WeakMap();Object.assign(this,{native,media,openBus,adopt,release,setPaused,onError,timeoutMs});this.tabs=new Map();this.failed=new Set();this.chromeTries=new Map();this.inflight=new Map();this.retryTimers=new Set();this.active=false;this.enabled=true;this.state={open:false,audioSources:[]};this.version=0;this.queue=Promise.resolve();this.bus=null;this.source=null;this.sourcePaused=false;this.pitchSemitones=0;}
 start(state){this.active=true;this.failed.clear();this.nativeMisses=0;return this.update(state,true);}
 // After a fault of the browser sound source: start again with the last state, at most 3 times in 5 minutes (Fable review 2.12.2026).
 async restart(){const now=Date.now();this.restarts=(this.restarts??[]).filter(t=>now-t<300000);if(this.restarts.length>=3){this.onError(Error('Browser-Ton fällt wiederholt aus.'));return this.stop();}this.restarts.push(now);const raw=this.rawState;await this.stop();return raw?this.start(raw):undefined;}
 update(state,force=false){
  if(state)this.rawState=state;
  const pitch=Number.isInteger(state?.pitchSemitones)&&Math.abs(state.pitchSemitones)<=12?state.pitchSemitones:0;
  if(pitch!==this.pitchSemitones){
   this.pitchSemitones=pitch;
   Promise.resolve(this.bus?.setPitch?.(pitch)).catch(this.onError);
  }
  // The docked Chrome's tapped sound (device "Connect · Chrome-Ton") is one more source on the same bus (29.11.2026).
  const chrome=state?.chromeAudio?.ready===true&&typeof state.chromeAudio.name==='string'&&Number.isSafeInteger(state.chromeAudio.revision)?[{id:CHROME_SOURCE,revision:state.chromeAudio.revision,device:state.chromeAudio.name}]:[];
  const next={open:state?.open===true,audioSources:[...(state?.audioSources??[]).filter(s=>typeof s.id==='string'&&s.id!==CHROME_SOURCE&&Number.isSafeInteger(s.revision)&&s.revision>=0).slice(0,32),...chrome]};if(!force&&JSON.stringify(next)===JSON.stringify(this.state))return this.queue;this.state=next;this.prune();return this.schedule();}
 setEnabled(value){if(this.enabled===value)return this.queue;this.enabled=value;this.prune();return this.schedule();}
 schedule(){const version=++this.version;this.queue=this.queue.catch(()=>{}).then(()=>this.sync(version));return this.queue;}
 wanted(){return this.active&&this.enabled&&this.state.open?this.state.audioSources:[];}
 current(version,row){return version===this.version&&this.wanted().some(s=>s.id===row.id&&s.revision===row.revision);}
 prune(){const wanted=this.wanted();for(const[id,entry]of this.tabs)if(!wanted.some(s=>s.id===id&&s.revision===entry.revision)){this.tabs.delete(id);this.disposeTab(entry);}}
 disposeTab(entry){entry.node?.disconnect();entry.stream.getTracks().forEach(t=>t.stop());const done=this.cleanups.get(entry.stream);if(done){this.cleanups.delete(entry.stream);Promise.resolve().then(done).catch(()=>{});}}
 async bounded(run,dispose,cancel,track,limitMs=this.timeoutMs,stage=null){
  let timer,expired=false;const opening=Promise.resolve().then(()=>run(()=>!expired));track?.(opening);
  opening.then(value=>{if(expired)void Promise.resolve().then(()=>dispose?.(value)).catch(this.onError);},()=>{});
  try{return await Promise.race([opening,new Promise((_,reject)=>timer=setTimeout(()=>{expired=true;cancel?.();const error=Error('Browser-Tonerfassung antwortet nicht.');if(stage)error.stage=stage;reject(error);},limitMs))]);}finally{clearTimeout(timer);}
 }
 later(fn,ms){const timer=setTimeout(()=>{this.retryTimers.delete(timer);if(this.active)fn();},ms);timer?.unref?.();this.retryTimers.add(timer);}
 // An open that outlived its time limit may still be running: no second attempt for that source until it settles.
 track(id){return opening=>{const entry={opening,at:Date.now()};this.inflight.set(id,entry);opening.then(()=>{},()=>{}).finally(()=>{if(this.inflight.get(id)===entry)this.inflight.delete(id);});};}
 async capture(row,version){if(row.id===CHROME_SOURCE)return this.captureDevice(row,version);return this.bounded(async current=>{await this.native.sharedBrowserArmAudio(row);if(!current()||!this.current(version,row))throw Error('Browserfreigabe beendet.');return this.media.getDisplayMedia({video:true,audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false,voiceIsolation:false,channelCount:2}});},stream=>stream.getTracks().forEach(t=>t.stop()),undefined,this.track(row.id),this.timeoutMs,'capture');}
 // The tap device is an ordinary input device for this page: found by its name, opened without any voice filters.
 async captureDevice(row,version){const log=(step,extra={})=>{try{globalThis.connectSessionLog?.event('chrome-audio',{step,ms:Math.round(performance.now()-began),...extra});}catch{}},began=performance.now();log('start');return this.bounded(async current=>{
  // Native first: the helper process opens the device, the page only receives the sound (no hang in the page's audio).
  // Two failed native tries in a row (an older helper without this device) allow the page open again: better late sound than none.
  if(this.openNative&&(this.nativeMisses??0)<2){for(let i=0;i<8;i++){if(i)await new Promise(r=>setTimeout(r,this.deviceRetryMs??500));if(!current())break;let opened=null;try{opened=await this.openNative(row.device);}catch(error){this.nativeMisses=(this.nativeMisses??0)+1;log('native-failed',{why:String(error?.message??error).slice(0,60)});throw Error('Chrome-Ton-Gerät nicht gefunden (nativ).');}
    if(opened?.stream){if(!current()){opened.stream.getTracks().forEach(t=>t.stop());void opened.cleanup?.();throw Error('Browserfreigabe beendet.');}if(opened.cleanup)this.cleanups.set(opened.stream,opened.cleanup);if(opened.onFault)this.faults.set(opened.stream,opened.onFault);this.nativeMisses=0;log('opened-native');return opened.stream;}}
   // With the native way present, no page open (it hung, 2.12.2026): retried with backoff; only after two native misses (older helper) the page way.
   this.nativeMisses=(this.nativeMisses??0)+1;log('not-found');throw Error('Chrome-Ton-Gerät nicht gefunden.');}
  // A freshly created device shows up in the page's list a moment later: look again for a few seconds.
  let device=null;for(let i=0;i<12&&!device;i++){if(i)await new Promise(r=>setTimeout(r,this.deviceRetryMs??400));if(!current())break;const devices=await this.media.enumerateDevices();device=devices.find(d=>d.kind==='audioinput'&&typeof d.label==='string'&&d.label.startsWith(row.device))??null;}
  if(!device){log('not-found');throw Error('Chrome-Ton-Gerät nicht gefunden.');}log('found');
  // Give the audio system a moment with a device that just appeared before opening it.
  if(this.deviceSettleMs!==0)await new Promise(r=>setTimeout(r,this.deviceSettleMs??1200));if(!current()||!this.current(version,row))throw Error('Browserfreigabe beendet.');
  const stream=await this.media.getUserMedia({audio:{deviceId:{exact:device.deviceId},echoCancellation:false,noiseSuppression:false,autoGainControl:false,voiceIsolation:false,channelCount:2}});log('opened');return stream;
 },stream=>{log('opened-too-late');stream.getTracks().forEach(t=>t.stop());},undefined,this.track(row.id),this.chromeOpenMs??45000,'capture');}
 async ended(row,stream,key){
  const entry=this.tabs.get(row.id);if(entry?.stream!==stream)return;this.tabs.delete(row.id);this.disposeTab(entry);this.failed.add(key);
  try{const state=await this.native.sharedBrowserState?.();if(!this.active||!this.enabled||!this.wanted().some(s=>s.id===row.id&&s.revision===row.revision))return;if(state&&(state.open!==true||(row.id!==CHROME_SOURCE&&!state.audioSources?.some(s=>s.id===row.id&&s.revision===row.revision))))return;/* A track that dies during the lesson is captured again (same backoff), 2.12.2026. */{const tries=(this.chromeTries.get(key)??0)+1;this.chromeTries.set(key,tries);const wait=(this.retryMs??[3000,6000,12000,30000])[tries-1]??(this.retryLaterMs??60000);try{globalThis.connectSessionLog?.event('browser-audio-retry',{source:row.id===CHROME_SOURCE?'chrome':'tab',try:tries,inMs:wait,why:'ended'});}catch{}this.later(()=>{if(this.failed.delete(key))this.schedule();},wait);}this.onError(Error('Browser-Tonspur wurde beendet.'));}catch(error){if(this.active&&this.enabled)this.onError(error);}
 }

 async sync(version){
  if(version!==this.version)return;
  const wanted=this.wanted(),keys=new Set(wanted.map(s=>s.id+':'+s.revision));
  for(const[id,entry]of this.tabs)if(!wanted.some(s=>s.id===id&&s.revision===entry.revision)){this.tabs.delete(id);this.disposeTab(entry);}
  for(const key of this.failed)if(!keys.has(key))this.failed.delete(key);
  if(this.source&&this.sourcePaused!==!this.enabled){
   const source=this.source,paused=!this.enabled;
   try{const applied=await this.bounded(()=>this.setPaused(source,paused),undefined,undefined,undefined,this.timeoutMs,'pause');if(applied===false)throw Error('Browser-Tonausgabe wurde nicht bestätigt.');this.sourcePaused=paused;}catch(error){this.sourcePaused=null;if(version===this.version)this.onError(error);return;}
   if(version!==this.version)return;
  }
  for(const row of wanted){
   if(!this.current(version,row))return;
   const key=row.id+':'+row.revision;if(this.tabs.has(row.id)||this.failed.has(key))continue;
   // 2.12.2026 (15:06–15:10): the Chrome sound device took 10–117 s to open; discarding and reopening it blocked the audio
   // of everything else (a guest's sound did not play). No second open for it while one runs (up to 2 min).
   if(this.inflight.has(row.id)&&Date.now()-this.inflight.get(row.id).at<(row.id===CHROME_SOURCE?(this.chromeGraceMs??120000):(this.inflightGraceMs??20000))){this.failed.add(key);this.later(()=>{if(this.failed.delete(key))this.schedule();},this.retryMs?.[0]??3000);continue;}
   let stream,node;
   try{
    stream=await this.capture(row,version);
    if(!this.current(version,row)){stream.getTracks().forEach(t=>t.stop());return;}
    stream.getVideoTracks().forEach(t=>t.stop());const tracks=stream.getAudioTracks();
    if(tracks.length!==1||tracks[0].readyState!=='live')throw Error('Browser liefert keine aktive Tonspur.');
    const track=tracks[0];let ended=false;track.addEventListener('ended',()=>{ended=true;void this.ended(row,stream,key);},{once:true});
    // A native tap that faults stops its track without an 'ended' event: treat it the same (captured again).
    this.faults.get(stream)?.(()=>{if(ended)return;ended=true;void this.ended(row,stream,key);});
    const live=()=>{if(ended||track.readyState!=='live')throw Error('Browser-Tonspur wurde beendet.');};
    const settings=track.getSettings();for(const flag of ['echoCancellation','noiseSuppression','autoGainControl','voiceIsolation'])if(settings[flag]===true)throw Error('Browser-Tonfilter ist aktiv.');
    if(!this.bus)this.bus=await this.bounded(()=>this.openBus(),bus=>bus.dispose(),undefined,undefined,this.timeoutMs,'bus');
    live();
    if(!this.current(version,row)){stream.getTracks().forEach(t=>t.stop());return;}
    node=this.bus.connect(stream);this.tabs.set(row.id,{revision:row.revision,stream,node});if(this.chromeTries.get(key)){try{globalThis.connectSessionLog?.event('browser-audio-recovered',{source:row.id===CHROME_SOURCE?'chrome':'tab',after:this.chromeTries.get(key)});}catch{}this.chromeTries.delete(key);}
    if(!this.source&&this.pitchSemitones)void Promise.resolve(this.bus.setPitch?.(this.pitchSemitones)).catch(this.onError);
    if(!this.source){const controller=this.registering=new AbortController();try{this.source=await this.bounded(()=>this.adopt(this.bus.stream,{signal:controller.signal}),source=>source&&this.release(source),()=>controller.abort(),undefined,this.timeoutMs,'adopt');}finally{if(this.registering===controller)this.registering=null;}if(!this.current(version,row))return;}
    live();

   }catch(error){const alreadyFailed=this.failed.has(key);if(stream){this.tabs.delete(row.id);node?.disconnect();stream.getTracks().forEach(t=>t.stop());}if(!this.source&&this.bus){this.bus.dispose();this.bus=null;}if(this.current(version,row)){this.failed.add(key);
     // 2.12.2026: under load an open can hang past its limit (1.12.: tab and Chrome sound lost for the rest of the
     // lesson). Every source is tried again – 3, 6, 12, 30 s, then each minute while it is wanted; reported once.
     // Only passing trouble is retried: a hang, a track that ended while being set up, a device not there yet.
     const msg=String(error?.message??'');
     const transientMessage=/antwortet nicht|Tonspur wurde beendet|nicht gefunden/.test(msg);
     const transientDisplay=['NotAllowedError','AbortError','InvalidStateError'].includes(error?.name)||/Permission denied|System limit/i.test(msg);
     if(!transientMessage&&!transientDisplay){if(!alreadyFailed)this.onError(error);continue;}
     const tries=(this.chromeTries.get(key)??0)+1;this.chromeTries.set(key,tries);
     if(!transientMessage&&tries>3)continue;
     const wait=(this.retryMs??[3000,6000,12000,30000])[tries-1]??(this.retryLaterMs??60000);
     try{globalThis.connectSessionLog?.event('browser-audio-retry',{source:row.id===CHROME_SOURCE?'chrome':'tab',try:tries,inMs:wait,why:String(error?.message??error).slice(0,80),...(error?.stage?{stage:error.stage}:{})});}catch{}
     this.later(()=>{if(this.failed.delete(key))this.schedule();},wait);
     if(!alreadyFailed&&tries===3)this.onError(error);}}
  }
 }
 async stop(){this.active=false;this.version++;for(const timer of this.retryTimers)clearTimeout(timer);this.retryTimers.clear();this.chromeTries.clear();this.registering?.abort();for(const entry of this.tabs.values())this.disposeTab(entry);this.tabs.clear();this.queue=this.queue.catch(()=>{}).then(async()=>{const source=this.source,bus=this.bus;this.source=null;this.bus=null;this.sourcePaused=false;this.failed.clear();try{if(source)await this.bounded(()=>this.release(source),undefined,undefined,undefined,this.timeoutMs,'release');}finally{bus?.dispose();}});return this.queue;}
}
export function createBrowserAudioBus(context,{onError=()=>{},onPitchActive=()=>{}}={}){
 const output=context.createMediaStreamDestination(),mix=context.createGain(),dry=context.createGain(),wet=context.createGain();
 output.channelCount=2;output.channelCountMode='explicit';
 mix.connect(dry).connect(output);wet.gain.value=0;wet.connect(output);
 let node=null,loading=null,revision=0,readyAt=0,disposed=false,pitchActive=false;
 function route(processed,at=context.currentTime){
  for(const [gain,value]of [[dry.gain,processed?0:1],[wet.gain,processed?1:0]]){
   gain.cancelAndHoldAtTime(at);gain.linearRampToValueAtTime(value,at+.012);
  }
  if(pitchActive!==processed){pitchActive=processed;onPitchActive(processed);}
 }
 async function setPitch(semitones){
  const ticket=++revision;
  if(disposed)return;
  if(semitones===0){route(false);return;}
  loading??=context.audioWorklet.addModule(new URL('./vendor/soundtouch-worklet-2.1.1.js',import.meta.url)).catch(error=>{loading=null;throw error;});
  await loading;
  if(disposed||ticket!==revision)return;
  if(!node){
   const effect=new AudioWorkletNode(context,'soundtouch-processor',{outputChannelCount:[2]});
   effect.port.postMessage({type:'set-stretch-parameters',params:{sequenceMs:24,seekWindowMs:10,overlapMs:5}});
   effect.onprocessorerror=()=>{
    if(node!==effect||disposed)return;
    route(false);mix.disconnect(effect);effect.disconnect();effect.port.close();node=null;
    onError(Error('Tonhöhenänderung unterbrochen.'));
   };
   node=effect;mix.connect(node).connect(wet);readyAt=context.currentTime+.06;
  }
  node.parameters.get('pitchSemitones').value=semitones;
  route(true,Math.max(context.currentTime,readyAt));
 }
 return{
  stream:output.stream,setPitch,
  connect(stream){const input=context.createMediaStreamSource(stream);input.connect(mix);return input;},
  dispose(){disposed=true;revision++;if(pitchActive){pitchActive=false;onPitchActive(false);}output.stream.getTracks().forEach(track=>track.stop());mix.disconnect();dry.disconnect();wet.disconnect();node?.disconnect();node?.port.close();output.disconnect();}
 };
}

// Local monitoring uses a separate context and never adopts a room source.
export function createLocalBrowserAudio({native,media,createContext=()=>new AudioContext(),onError=()=>{}}){
 return new SharedBrowserAudio({native,media,onError,adopt:()=>true,release:()=>{},
  async openBus(){
   const context=createContext();
   let bus;
   try{
    await context.resume();
    bus=createBrowserAudioBus(context,{onError});
    const monitor=context.createMediaStreamSource(bus.stream);
    monitor.connect(context.destination);
    return {...bus,dispose(){monitor.disconnect();bus.dispose();void context.close().catch(onError);}};
   }catch(error){bus?.dispose();void context.close().catch(onError);throw error;}
  }
 });
}
