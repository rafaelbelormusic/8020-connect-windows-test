import{nativeOutputForPlan}from'./native-output-plan.js';
// Serial room-level ownership changes. A queued fallback rechecks its need
// after a pending native open, so obsolete source catalogs cannot reopen it.
export class NativeRoomOutput {
 constructor({current,releaseHints,setMirror,quietNative}){Object.assign(this,{current,releaseHints,setMirror,quietNative});this.tail=Promise.resolve();}
 run(action){const work=this.tail.then(async()=>{if(!this.current())throw Error('Raumausgabe wurde beendet.');return action();});this.tail=work.catch(()=>{});return work;}
 warmNative(open){return this.run(async()=>{await this.releaseHints();if(!this.current())throw Error('Raumausgabe wurde beendet.');return open();});}
 native(open){return this.run(async()=>{await this.releaseHints();if(!this.current())throw Error('Raumausgabe wurde beendet.');await this.setMirror(true);return open();});}
 browser(required){return this.run(async()=>{if(!required())return false;await this.quietNative();await this.releaseHints();if(!this.current()||!required())return false;await this.setMirror(false);return true;});}
 settled(){return this.tail;}
}
// Exactly one audible branch owns a decoded native stream. The mirror used for
// recording remains raw; changing listening gain never changes that stream.
export class NativeReceivePlayback{
 constructor({input,browserGain,browserValid=()=>true,prepareNative,prepareBrowser,current,onError=()=>{}}){Object.assign(this,{input,browserGain,browserValid,prepareNative,prepareBrowser,current,onError});this.closed=false;this.pending=null;this.running=null;this.browserPrepared=false;}
 needsBrowserPrepare(value){return !value.nativeOutput&&value.enabled&&!!this.prepareBrowser&&!this.browserPrepared;}
 update(value){
  if(this.closed||!this.current())return Promise.resolve(false);
  if(typeof value?.nativeOutput!=='boolean'||typeof value.enabled!=='boolean'||!Number.isFinite(value.gain)||value.gain<0||value.gain>100)throw Error('Ungültige Empfangslautstärke.');
  const same=(a,b)=>a&&b&&a.nativeOutput===b.nativeOutput&&a.enabled===b.enabled&&a.gain===b.gain;
  if(same(value,this.desired)){
   if(this.running)return this.running;
   if(this.needsBrowserPrepare(value)){this.pending={...value};return this.running=this.drain().finally(()=>{this.running=null;});}
   if(!value.nativeOutput&&!this.browserValid(value))return Promise.resolve(this.applyBrowser(value));
   return Promise.resolve(true);
  }
  this.desired={...value};
  if(!this.running&&this.applied&&!this.applied.nativeOutput&&!value.nativeOutput&&!this.needsBrowserPrepare(value)){this.applied={...value};return Promise.resolve(this.applyBrowser(value));}
  this.pending={...value};
  return this.running??=this.drain().finally(()=>{this.running=null;});
 }
 applyBrowser(value){try{this.browserGain(value.enabled?value.gain:0);return true;}catch(error){this.applied=null;this.desired=null;try{this.browserGain(0);}catch{}if(!this.closed&&this.current())this.onError(error);return false;}}
 async drain(){
  try{
   while(this.pending&&!this.closed&&this.current()){
    const value=this.pending;this.pending=null;this.browserGain(0);
    if(value.nativeOutput&&this.prepareNative){this.browserPrepared=false;await this.prepareNative();if(this.closed||!this.current())return false;if(this.pending)continue;}
    const ack=await this.input.setMix({gain:value.nativeOutput?value.gain:1,muted:false,outputEnabled:value.nativeOutput&&value.enabled});
    if(this.closed||!this.current())return false;
    if(this.pending)continue;
    if(ack?.applied!==true)throw Error('Audioausgabe wurde nicht bestätigt.');
    if(this.needsBrowserPrepare(value)){await this.prepareBrowser();this.browserPrepared=true;if(this.closed||!this.current())return false;if(this.pending)continue;}
    this.applied=value;this.browserGain(!value.nativeOutput&&value.enabled?value.gain:0);
   }
   return !this.closed&&this.current();
  }catch(error){this.applied=null;this.desired=null;this.browserGain(0);if(!this.closed&&this.current())this.onError(error);return false;}
 }
 close(){this.closed=true;this.pending=null;this.browserGain(0);}
}
// The private receiver currently owns this exact fixed stereo QA device only.
// A default alias, multiple outputs, another device or subchannel must use the
// existing browser mixer; never play on the wrong physical device silently.
export function nativeSpeakerOutputSelected({ids=[],catalog=[],channels={},boundOutput=null,nativeCatalog=[]}={}){
 if(boundOutput){const target=nativeOutputForPlan({ids,catalog,channels},nativeCatalog);return !!target&&target.id===boundOutput.id&&target.selection===boundOutput.selection&&target.channels===boundOutput.channels;}
 if(ids.length!==1||!ids[0]||ids[0]==='default')return false;
 const matching=catalog.filter(d=>d.kind==='audiooutput'&&d.deviceId===ids[0]);if(matching.length!==1)return false;
 const name=matching[0].label?.replace(/\s+\(Built-in\)$/i,'');
 return name==='MacBook Pro-Lautsprecher'&&(channels[ids[0]]==null||channels[ids[0]]==='stereo:0');
}

// Worker snapshots already contain decoded pre-mix peaks. Reuse each read for
// all source/overlay controls; consuming the meter twice must not erase it.
const receiveMeters=new WeakMap();
export function nativeReceivePeak(input,now){
 if(!input||typeof input.meter!=='function'||!Number.isFinite(now))return 0;
 const previous=receiveMeters.get(input);
 if(previous&&now>=previous.at&&now-previous.at<100)return previous.peak;
 const value=input.meter(),peak=Number.isFinite(value?.peak)&&value.peak>=0?value.peak:0;
 receiveMeters.set(input,{at:now,peak});return peak;
}
