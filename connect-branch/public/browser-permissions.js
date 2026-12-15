// Browser grants are distinct from OS/native control and from an active room source.
const unansweredCaptureRetryMs = 8000;

export class BrowserPermissions {
 constructor({media=navigator.mediaDevices,permissions=navigator.permissions,onState=()=>{},active=()=>false,allowed=()=>true,now=()=>performance.now()}={}){Object.assign(this,{media,permissions,onState,active,allowed,now});this.gestureKinds=new Set();this.states=new Map();this.pending=new Map();this.lastRequestAt=new Map();this.inflight=new Map();this.requestRevisions=new Map();this.handles=new Map();this.refreshSerial=0;this.disposed=false;}
 state(kind,state,detail=''){if(this.disposed)return;const value={state,detail};this.states.set(kind,value);if(state==='granted')this.gestureKinds.delete(kind);else if(['microphone','camera'].includes(kind))this.gestureKinds.add(kind);this.onState(kind,value);}
 async refresh(kind){const serial=++this.refreshSerial,revision=this.requestRevisions.get(kind)||0;try{
  const permission=await this.permissions?.query({name:kind});if(!permission||this.disposed)return null;
  const previous=this.handles.get(kind);
  if(previous?.serial>serial)return this.states.get(kind)?.state;
  if(previous&&previous.permission!==permission)previous.permission.onchange=null;
  const handle={permission,serial};this.handles.set(kind,handle);
  permission.onchange=()=>{if(this.disposed||this.handles.get(kind)!==handle)return;this.state(kind,permission.state,permission.state==='denied'?'Im Browser gesperrt. Öffne die Website-Einstellungen neben der Adresse.':'');};
  // An older query must not overwrite a capture requested by a newer gesture.
  if(revision!==(this.requestRevisions.get(kind)||0))return this.states.get(kind)?.state;
  permission.onchange();return permission.state;
 }catch{/* Firefox versions may not implement camera/microphone permission queries. */if(this.handles.get(kind)?.serial>serial||revision!==(this.requestRevisions.get(kind)||0))return this.states.get(kind)?.state;}}
 request(kind,{fresh=false}={}){
  if(this.disposed||!this.allowed(kind))return Promise.resolve();
  const pending=this.pending.get(kind),outstanding=this.inflight.get(kind)??0,now=this.now();
  const canRetryUnanswered=['microphone','camera'].includes(kind)&&now-this.lastRequestAt.get(kind)>=unansweredCaptureRetryMs;
  if(pending&&(!fresh||outstanding>=2&&!canRetryUnanswered))return pending;
  // Browsers can leave getUserMedia unresolved. Keep rapid taps coalesced,
  // but let a later gesture request permission again without reloading the page.
  const revision=(this.requestRevisions.get(kind)||0)+1;
  this.lastRequestAt.set(kind,now);
  this.requestRevisions.set(kind,revision);
  this.inflight.set(kind,outstanding+1);
  const task=this.perform(kind,revision).finally(()=>{
   this.inflight.set(kind,Math.max(0,(this.inflight.get(kind)??1)-1));
   if(this.pending.get(kind)===task)this.pending.delete(kind);
  });
  this.pending.set(kind,task);
  return task;
 }
 async perform(kind,revision){
  this.state(kind,'requesting','Browserfreigabe wird angefragt …');let stream;
  try{
   if(kind==='screen'){if(!this.media?.getDisplayMedia)throw Error('Dieser Browser bietet keine Bildschirmfreigabe an.');stream=await this.media.getDisplayMedia({video:true,audio:false});}
   else if(kind==='output'){if(!this.media?.selectAudioOutput)throw Error('Dieser Browser bietet keine gesonderte Ausgabefreigabe an.');await this.media.selectAudioOutput();this.state(kind,'granted','Ausgabegerät freigegeben.');return;}
   else{if(!this.media?.getUserMedia)throw Error('Kamera und Mikrofon sind hier nicht verfügbar. Öffne die Seite über HTTPS.');stream=await this.media.getUserMedia({audio:kind==='microphone',video:kind==='camera'});}
   // Permission checks never retain a camera, microphone or screen capture.
   stream.getTracks().forEach(track=>track.stop());
   if(revision!==this.requestRevisions.get(kind))return;
   this.state(kind,kind==='screen'?'checked':'granted',kind==='screen'?'Geprüft. Beim Teilen wählst du den Bildschirm erneut.':'Freigegeben.');
  }catch(error){if(revision!==this.requestRevisions.get(kind))return;const denied=error.name==='NotAllowedError'||error.name==='PermissionDeniedError';this.state(kind,denied?'denied':'error',denied?'Nicht freigegeben oder abgebrochen. Prüfe die Website-Einstellungen neben der Adresse.':error.name==='NotFoundError'?'Kein passendes Gerät gefunden.':error.message);}
  finally{stream?.getTracks().forEach(track=>track.stop());}
 }
 async start(){this.gestureKinds=new Set(['microphone','camera']);await Promise.all(['microphone','camera'].map(kind=>{void this.refresh(kind);return Promise.resolve().then(()=>this.request(kind));}));}
 resume({refreshOnly=false}={}){
  if(this.disposed)return Promise.resolve();if(!refreshOnly)this.gestureKinds=new Set(['microphone','camera']);if(this.resuming)return this.resuming;
  // Keep confirmed grants while an asynchronous focus read is inconclusive.
  if(refreshOnly)this.gestureKinds=new Set(['microphone','camera'].filter(kind=>this.states.get(kind)?.state!=='granted'));
  const task=Promise.all(['microphone','camera'].map(async kind=>{const state=await this.refresh(kind);if(this.disposed)return;if(state==='granted'||state!=='denied'&&this.active(kind)){this.gestureKinds.delete(kind);this.state(kind,'granted','Freigegeben.');return;}await this.request(kind);}));
  this.resuming=task.finally(()=>{this.resuming=null;});return this.resuming;
 }
 gesture(){if(this.disposed)return Promise.resolve();return Promise.all([...this.gestureKinds].map(kind=>{
  if(this.active(kind)&&this.states.get(kind)?.state!=='denied'){this.state(kind,'granted','Freigegeben.');return;}
  // Keep every unsuccessful permission armed for the next independent gesture.
  return this.request(kind,{fresh:true});
 }));}
 dispose(){this.disposed=true;for(const {permission} of this.handles.values())permission.onchange=null;}
}
