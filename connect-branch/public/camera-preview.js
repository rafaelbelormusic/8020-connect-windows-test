import {captureCamera,retryCamera} from './camera-capture.js';
import {requestCameraFormat} from './camera-format.js';
import {waitForVideoFrame} from './video-readiness.js';
// The last picture of a preview, small, for the time its camera is released.
export function stillFrame(video){
 try{
  const width=video.videoWidth,height=video.videoHeight;if(!(width>0&&height>0))return null;
  const scale=Math.min(1,960/width),canvas=document.createElement('canvas');canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
  canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);return canvas.toDataURL('image/jpeg',.8);
 }catch{return null;}
}
// Owns a local, muted preview only. No peer, recorder or microphone receives it.
export class CameraPreview {
 constructor({video,media=navigator.mediaDevices,format=requestCameraFormat,onState=()=>{},still=stillFrame}){Object.assign(this,{video,media,format,onState,still});this.generation=0;this.stream=null;this.device=null;this.failedDevice=null;this.pausedDevice=null;this.frozen=false;}
 // keepStill: the reopening camera appears behind the picture kept by pause().
 stop({keepStill=false}={}){this.generation++;this.pending=null;this.readiness?.abort();this.readiness=null;this.ready=false;this.device=null;this.failedDevice=null;this.pausedDevice=null;const stream=this.stream;this.stream=null;this.video.pause();this.video.srcObject=null;if(!keepStill){this.thaw();this.video.hidden=true;}for(const track of stream?.getTracks()??[]){track.onended=null;track.onmute=null;track.onunmute=null;track.stop();}if(!keepStill)this.onState('idle','');}
 thaw(){if(!this.frozen)return;this.frozen=false;this.video.removeAttribute?.('poster');}
 // Nobody is looking (preview-idle.js): release the camera, keep the selection and the last
 // picture. select() of the same camera opens it again. A camera that is still being opened
 // is never cancelled (its permission sheet may be what hid the window); a failed one keeps
 // its message and is not retried by a pause.
 pause(id,{current=()=>true}={}){
  if(!id){this.stop();return;}
  if(this.pausedDevice===id||this.failedDevice===id)return;
  if(this.pending&&this.device===id)return this.pending.then(()=>{if(current()&&this.device===id&&this.ready)this.pause(id);});
  const picture=this.ready&&this.device===id&&this.stream?this.still(this.video):null;
  this.stop();this.pausedDevice=id;
  if(picture){this.video.poster=picture;this.frozen=true;this.video.hidden=false;}
  this.onState('paused','Vorschau pausiert. Sie läuft weiter, sobald dieses Fenster wieder aktiv ist.');
 }
 take(){if(!this.ready||!this.stream||this.stream.getVideoTracks()[0]?.readyState!=='live')return null;const stream=this.stream;this.stream=null;for(const track of stream.getTracks()){track.onended=null;track.onmute=null;track.onunmute=null;}this.stop();return stream;}
 select(id,{retry=false,budget={remaining:2}}={}){
  if(id&&(this.device===id||this.failedDevice===id&&!retry))return this.pending??Promise.resolve();
  const pending=this.open(id,budget);this.pending=pending;const settled=()=>{if(this.pending===pending)this.pending=null;};pending.then(settled,settled);return pending;
 }
 waitReady({signal}={}){return new Promise((resolve,reject)=>{const aborted=()=>{signal?.removeEventListener('abort',aborted);reject(Object.assign(Error('Beitritt abgebrochen.'),{name:'AbortError'}));};if(signal?.aborted){aborted();return;}signal?.addEventListener('abort',aborted,{once:true});Promise.resolve(this.pending).then(()=>{signal?.removeEventListener('abort',aborted);resolve(!!this.ready&&this.stream?.getVideoTracks()[0]?.readyState==='live');},error=>{signal?.removeEventListener('abort',aborted);reject(error);});});}
 async open(id,budget={remaining:2}){
  const resumed=this.pausedDevice===id&&this.frozen;this.stop({keepStill:resumed});if(!id){this.onState('idle','');return;}const generation=this.generation;this.device=id;this.onState('loading',resumed?'':'Kamera wird geöffnet …');let stream;
  try{
   await retryCamera(async()=>{try{
   budget.remaining--;
   ({stream}=await captureCamera({retry:false,media:this.media,deviceId:id,format:this.format,onStream:value=>{if(generation===this.generation)this.stream=value;else value.getTracks().forEach(track=>track.stop());}}));
   if(generation!==this.generation){stream.getTracks().forEach(t=>t.stop());return;}this.stream=stream;
   const track=stream.getVideoTracks()[0];if(!track||track.readyState==='ended')throw Error('Kamera nicht verfügbar.');
   if(generation!==this.generation)return;
   track.onmute=()=>{if(this.stream===stream)this.onState('error','Kamera vom Gerät oder Browser pausiert. Gleichzeitige Kameranutzung prüfen.');};track.onunmute=()=>{if(this.stream===stream)this.onState(this.ready?'ready':'loading',this.ready?'':'Kamerabild wird geladen …');};track.onended=()=>{if(this.stream===stream){this.stop();this.onState('error','Kamera getrennt. Bitte eine Videoquelle wählen.');}};
   this.video.muted=true;this.video.playsInline=true;this.video.srcObject=stream;this.video.hidden=false;this.readiness=new AbortController();await waitForVideoFrame(this.video,{signal:this.readiness.signal});if(generation!==this.generation)return;this.readiness=null;this.ready=true;this.thaw();
   }catch(error){if(generation===this.generation){this.readiness?.abort();this.readiness=null;}for(const track of stream?.getTracks()??[]){track.onended=null;track.onmute=null;track.onunmute=null;track.stop();}if(generation===this.generation&&this.stream===stream){this.stream=null;this.video.pause();this.video.srcObject=null;}throw error;}},{current:()=>generation===this.generation&&budget.remaining>0});
   if(generation===this.generation)this.onState('ready','');
  }catch(error){
   if(generation!==this.generation)return;this.stop();this.failedDevice=id;
   const failedGeneration=this.generation;this.onState('error','Kameravorschau nicht verfügbar: '+error.message);
   // A timed-out system request is not abortable. Reopen only after it really
   // settled, released its late stream, and still owns this failed selection.
   if(budget.remaining>0&&error.cameraTimedOut&&error.cameraRetryReady){
    void error.cameraRetryReady.then(allowed=>{if(allowed&&this.generation===failedGeneration&&this.failedDevice===id)void this.select(id,{retry:true,budget});});
   }
  }
 }
}
