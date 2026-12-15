import{recordingSpeechSource}from'./native-recording-input.js';
import {createPeakGuard,disposePeakGuard} from './peak-guard.js';
import {chooseRecordingFormat,recordingContainer} from './recording-format.js';
export class SessionRecorder {
 constructor({context,canvas,MediaRecorderClass=globalThis.MediaRecorder,Stream=globalThis.MediaStream,onState=()=>{},onFinished=()=>{},onStopped=()=>{},schedule=(fn,ms)=>setInterval(fn,ms),cancel=id=>clearInterval(id),maxBytes=250*1024*1024,preferH264=false,audioPriority=()=>false,audioRecoveryPending=()=>false,now=()=>performance.now(),createGuard=createPeakGuard,createSpeechSource=recordingSpeechSource,onStall=()=>{},stallMs=5000}={}){Object.assign(this,{onStall,stallMs,context,canvas,MediaRecorderClass,Stream,onState,onFinished,onStopped,schedule,cancel,maxBytes,preferH264,audioPriority,audioRecoveryPending,now,createGuard,createSpeechSource});this.inputs=new Map();this.active=false;this.stopping=null;}
 chooseFormat(){return chooseRecordingFormat(this.MediaRecorderClass,{preferH264:this.preferH264});}
 async start({videos,audioNodes,speechStreams,sink=null,format=null}){
  if(this.active||this.stopping)throw Error('Eine Aufnahme läuft bereits oder wird gespeichert.');if(!this.MediaRecorderClass)throw Error('Aufnahme wird in diesem Browser nicht unterstützt.');
  const ctx=this.context();if(!ctx||ctx.state!=='running')throw Error('Tonausgabe ist noch nicht bereit.');this.ctx=ctx;this.sink=sink;this.bytes=0;this.chunks=[];this.write=Promise.resolve();this.writeError=null;this.captureError=null;this.audioInterruptedAt=null;this.canvasLost=false;this.pendingBytes=0;
  const selected=format??this.chooseFormat();recordingContainer(selected.mime);if(!this.MediaRecorderClass.isTypeSupported(selected.mime))throw Error('Das gewählte Aufnahmeformat wird nicht mehr unterstützt.');this.mime=selected.mime;
  try{this.destination=ctx.createMediaStreamDestination();this.mix=this.createGuard(ctx,{stereo:true,ceiling:Math.pow(10,-1/20),intersample:true,autoRelease:true});this.mix.connect(this.destination);this.mix.onprocessorerror=()=>{this.writeError??=Error('Übersteuerungsschutz der Aufnahme ausgefallen.');void this.stop().catch(()=>{});};this.clock=ctx.createConstantSource();this.clock.offset.value=0;this.clock.connect(this.destination);this.clock.start();this.canvas.width=1920;this.canvas.height=1080;this.lastVideoPaint=-Infinity;this.stallShown=false;this.playClock=new WeakMap();this.videoPaintState=[];this.videoFrameObservers=new Map();this.drawing=this.canvas.getContext('2d');this.canvasLossHandler=()=>{this.canvasLost=true;if(this.active)this.render();};this.canvas.addEventListener?.('contextlost',this.canvasLossHandler);this.videoStream=this.canvas.captureStream(30);const videoTracks=this.videoStream.getVideoTracks();this.videoTrack=videoTracks[0];this.stream=new this.Stream([...videoTracks,...this.destination.stream.getAudioTracks()]);this.videos=videos;this.audioNodes=audioNodes;this.speechStreams=speechStreams;this.render({preparing:true});this.recorder=new this.MediaRecorderClass(this.stream,{mimeType:this.mime,videoBitsPerSecond:6000000,audioBitsPerSecond:192000});
   this.recorder.ondataavailable=event=>{if(!event.data?.size)return;this.bytes+=event.data.size;if(this.sink){this.pendingBytes+=event.data.size;if(this.pendingBytes>32*1024*1024){this.onState('error','Dateispeicherung zu langsam. Aufnahme wird beendet.');void this.stop().catch(error=>this.onState('error',error.message));}this.write=this.write.then(()=>{if(this.writeError)throw this.writeError;return this.sink.write(event.data);}).then(()=>{if(this.active&&this.sink.path)this.onState('recording','Aufnahme läuft · '+(this.sink.bytes/1024/1024).toFixed(1)+' MB geschrieben.');}).finally(()=>this.pendingBytes-=event.data.size).catch(error=>{this.writeError??=error;void this.stop().catch(error=>this.onState('error',error.message));});}else{this.chunks.push(event.data);if(this.bytes>=this.maxBytes){this.onState('limit','Speichergrenze erreicht. Aufnahme wird beendet und zum Speichern vorbereitet.');void this.stop().catch(error=>this.onState('error',error.message));}}};
   this.recorder.onerror=event=>{this.writeError??=event.error??Error('Aufnahmefehler.');void this.stop().catch(error=>this.onState('error',error.message));};this.active=true;this.recordedAt=this.now();this.recorder.start(1000);this.mime=this.recorder.mimeType||this.mime;recordingContainer(this.mime);this.timer=this.schedule(()=>this.render(),33);this.onState('recording','Aufnahme läuft · '+recordingContainer(this.mime).label+' mit komprimiertem Ton.');
  }catch(error){await this.cleanup();if(sink)await sink.abort?.().catch(()=>{});throw error;}
 }
 render({preparing=false}={}){if(!this.active&&!preparing)return;if(this.ctx.state==='running')this.audioInterruptedAt=null;if(this.context()!==this.ctx||this.ctx.state!=='running'&&(preparing||!this.waitForOwnedAudioRepair())){if(preparing)throw Error('Audiogerät vor dem Aufnahmestart unterbrochen.');this.captureError??=Error('Audiogerät unterbrochen. Die bisherigen Aufnahmedaten bleiben erhalten.');this.onState('error',this.captureError.message);void this.stop().catch(error=>this.onState('error',error.message));return;}
  if(!this.drawing||this.canvasLost||this.drawing.isContextLost?.()){const error=Error('Bildaufzeichnung unterbrochen: Der Browser hat die Aufnahme-Zeichenfläche verloren. Die bisher geschriebenen Aufnahmedaten bleiben erhalten.');if(preparing)throw error;this.captureError??=error;this.onState('error',this.captureError.message);void this.stop().catch(error=>this.onState('error',error.message));return;}
  const staged=[];try{const wanted=new Map();for(const input of this.audioNodes())if(input.node?.context===this.ctx)wanted.set(input.key,{node:input.node,owned:false});for(const input of this.speechStreams()){if(!input.stream?.getAudioTracks().some(t=>t.readyState==='live'))continue;const previous=this.inputs.get(input.key);let selected=previous?.stream===input.stream&&!!previous.nativeGain===(input.gain!==undefined)?previous:null;if(!selected){selected=this.makeSpeechInput(input);staged.push(selected);}if(selected.nativeGain){if(!Number.isFinite(input.gain)||input.gain<0||input.gain>10)throw Error('Ungültiger Aufnahmepegel.');selected.node.gain.setTargetAtTime(input.gain,this.ctx.currentTime,.01);}wanted.set(input.key,selected);}
  for(const [key,input]of this.inputs)if(wanted.get(key)?.node!==input.node){this.disposeInput(input);this.inputs.delete(key);}
  for(const [key,input]of wanted)if(!this.inputs.has(key)){input.node.connect(this.mix);this.inputs.set(key,input);}
  }catch(cause){for(const input of staged)if(![...this.inputs.values()].includes(input))this.disposeInput(input);const error=Error('Eine Audioquelle konnte nicht in die Aufnahme übernommen werden. Die bisherigen Aufnahmedaten bleiben erhalten.',{cause});if(preparing)throw error;this.captureError??=error;this.onState('error',this.captureError.message);void this.stop().catch(error=>this.onState('error',error.message));return;}
  if(this.videoTrack?.readyState==='ended')return;
  const now=this.now();
  const list=this.videos().filter(video=>video.readyState>=2&&video.videoWidth>0),fresh=this.videoFrameChanged(list);
  // Watch the written picture itself: sources that play while the file gets no new image
  // must never go unnoticed for a whole lesson again (24.11.2026).
  if(!preparing){const moving=list.some(video=>{const t=Number(video.currentTime);const seen=this.playClock?.get(video);this.playClock??=new WeakMap();this.playClock.set(video,t);return Number.isFinite(t)&&seen!==undefined&&t>seen;});
   if(fresh||!list.length)this.lastProgress=now;else if(moving&&this.lastProgress===undefined)this.lastProgress=now;
   const stalled=list.length>0&&moving&&now-(this.lastVideoPaint===-Infinity?this.recordedAt??now:this.lastVideoPaint)>this.stallMs;
   if(stalled!==!!this.stallShown){this.stallShown=stalled;try{this.onStall(stalled);}catch{}}}
  if(!preparing&&!fresh)return;
  this.lastVideoPaint=now;
  const width=this.canvas.width,height=this.canvas.height,d=this.drawing;d.fillStyle='#121921';d.fillRect(0,0,width,height);if(!list.length){d.fillStyle='#fff9ed';d.font='48px sans-serif';d.fillText('80/20 Connect · Audioaufnahme',60,100);return;}const cols=Math.ceil(Math.sqrt(list.length)),rows=Math.ceil(list.length/cols),w=width/cols,h=height/rows;list.forEach((video,index)=>{const scale=Math.min(w/video.videoWidth,h/video.videoHeight),width=video.videoWidth*scale,height=video.videoHeight*scale;try{d.drawImage(video,index%cols*w+(w-width)/2,Math.floor(index/cols)*h+(h-height)/2,width,height);}catch{this.videoPaintState=null;}});
 }
 // Keep the same recorder through a confirmed own-context repair only. A
 // stuck operation, replacement or unrelated interruption still ends safely.
 waitForOwnedAudioRepair(){
  if(!['suspended','interrupted'].includes(this.ctx?.state))return false;
  try{if(this.audioRecoveryPending()!==true)return false;}catch{return false;}
  const now=this.now();if(!Number.isFinite(now))return false;this.audioInterruptedAt??=now;return now>=this.audioInterruptedAt&&now-this.audioInterruptedAt<3000;
 }
 // Observe each source at most once between paints. Firefox MediaStream videos
 // can report zero playback counters; frame callbacks cover that path instead.
 videoFrameChanged(videos){
  const retained=new Set(videos);for(const [video,state]of this.videoFrameObservers)if(!retained.has(video)){this.cancelVideoObserver(video,state);this.videoFrameObservers.delete(video);}
  const next=videos.map(video=>{
   let state=this.videoFrameObservers.get(video);if(!state){state={revision:0,seen:false,ticket:null,callbacks:typeof video.requestVideoFrameCallback==='function'};this.videoFrameObservers.set(video,state);}
   if(state.callbacks&&state.ticket===null)try{state.ticket=video.requestVideoFrameCallback(()=>{state.ticket=null;if(this.videoFrameObservers.get(video)!==state||!this.active)return;state.seen=true;state.revision++;state.revisionAt=this.now();});}catch{state.callbacks=false;}
   // 24.11.2026: with the window covered, frame callbacks stopped while the document stayed
   // "visible" and the recording kept 4.7 s of picture out of 36 min. A silent callback
   // clock hands over to the play position, which keeps moving for a live picture.
   state.revisionAt??=this.now();const stalled=state.callbacks&&this.now()-state.revisionAt>150;
   const callbackClock=state.callbacks&&!stalled&&this.videoVisibleForCallbacks(video);let frames;if(callbackClock)frames=state.revision;else if(stalled&&Number.isFinite(video.currentTime)&&video.currentTime>0)frames=Math.round(video.currentTime*1000);else try{frames=video.getVideoPlaybackQuality?.()?.totalVideoFrames;}catch{}
   return{video,clock:callbackClock?'callback':stalled?'time':'counter',width:video.videoWidth,height:video.videoHeight,frames:Number.isSafeInteger(frames)&&(callbackClock?frames>=0:frames>0)?frames:null};
  });
  const previous=this.videoPaintState??[],changed=this.videoPaintState===null||next.length!==previous.length||next.some((value,index)=>{const old=previous[index];return!old||old.video!==value.video||old.clock!==value.clock||old.width!==value.width||old.height!==value.height||value.frames===null||old.frames!==value.frames;});
  if(changed)this.videoPaintState=next;return changed;
 }
 videoVisibleForCallbacks(video){
  if(globalThis.document?.visibilityState==='hidden'||video.hidden||video.closest?.('[hidden]'))return false;
  if(!video.getBoundingClientRect)return true;const rect=video.getBoundingClientRect();return rect.width>0&&rect.height>0&&rect.bottom>0&&rect.right>0&&rect.top<(globalThis.innerHeight??Infinity)&&rect.left<(globalThis.innerWidth??Infinity);
 }
 cancelVideoObserver(video,state){if(state.ticket!==null)try{video.cancelVideoFrameCallback?.(state.ticket);}catch{}state.ticket=null;}
 clearVideoObservers(){for(const [video,state]of this.videoFrameObservers??[])this.cancelVideoObserver(video,state);this.videoFrameObservers?.clear();this.videoPaintState=[];}
 async stop(){
  if(this.stopping)return this.stopping;if(!this.active)return null;
  this.active=false;this.cancel(this.timer);this.timer=null;
  const durationMs=Math.max(0,Math.round(this.now()-(this.recordedAt??this.now())));
  this.stopping=(async()=>{
   let timer,delivered=false;
   try{
    await new Promise((resolve,reject)=>{timer=setTimeout(()=>reject(Error('Aufnahmeende wurde nicht bestätigt.')),5000);this.recorder.onstop=resolve;this.recorder.stop();});
    await Promise.race([this.write,new Promise((_,reject)=>{this.writeTimer=setTimeout(()=>reject(Error('Dateispeicherung nicht bestätigt.')),15000);})]);clearTimeout(this.writeTimer);
    if(this.writeError)throw this.writeError;if(this.captureError)throw this.captureError;
    if(this.videoTrack?.readyState==='ended')throw Error('Bildspur vorzeitig beendet. Die bisherigen Aufnahmedaten bleiben erhalten.');
    if(!this.bytes)throw Error('Keine Aufnahmedaten erzeugt. Bitte Aufnahme erneut mit Bild oder Ton prüfen.');
    let result;
    if(this.sink){
     const file=await Promise.race([this.sink.close({durationMs}),new Promise((_,reject)=>{this.closeTimer=setTimeout(()=>reject(Error('Dateiabschluss nicht bestätigt.')),this.sink.closeTimeoutMs??15000);})]);clearTimeout(this.closeTimer);
     result=file?.exportRequired?{savedToFile:false,blob:file.blob,bytes:file.bytes??this.bytes,mime:this.mime,file}:{savedToFile:true,bytes:file?.bytes??this.bytes,mime:this.mime,...(file?{file}:{})};
    }else result={savedToFile:false,blob:new Blob(this.chunks,{type:this.mime}),bytes:this.bytes,mime:this.mime};
    result.durationMs=result.file?.durationMs??durationMs;delivered=true;this.onFinished(result);return result;
   }catch(error){
    // An encoder error or failed stop can still leave useful earlier chunks.
    // Expose them before cleanup releases memory; never label them complete.
    if(!this.sink&&!delivered&&this.chunks.length){
     const blob=new Blob(this.chunks,{type:this.mime});
     if(blob.size){delivered=true;try{this.onFinished({savedToFile:false,incomplete:true,blob,bytes:blob.size,mime:this.mime,durationMs});}catch{error.message+=' Teildaten konnten nicht zur Speicherung bereitgestellt werden.';}}
    }
    if(this.sink)try{const partial=await this.sink.abort?.();if(partial?.path&&!error.message.includes(partial.path))error.message+=' Teildatei: '+partial.path;}catch{}
    this.onState('error',error.message);throw error;
   }finally{
    clearTimeout(timer);clearTimeout(this.writeTimer);clearTimeout(this.closeTimer);
    await this.cleanup();this.stopping=null;this.onStopped();
   }
  })();return this.stopping;
 }
 makeSpeechInput(input){
  const owner=this.createSpeechSource(this.ctx,input.stream,error=>{if(!this.active||this.inputs.get(input.key)?.stream!==input.stream)return;this.captureError??=error;void this.stop().catch(()=>{});});let gain;
  try{const source=owner.node;if(input.gain!==undefined){gain=this.ctx.createGain();source.connect(gain);return{node:gain,source,stream:input.stream,owned:true,nativeGain:true,dispose:()=>owner.dispose(),diagnostics:()=>owner.diagnostics??null};}return{node:source,stream:input.stream,owned:true,dispose:()=>owner.dispose(),diagnostics:()=>owner.diagnostics??null};}
  catch(error){try{gain?.disconnect();owner.node?.disconnect();}catch{}owner.dispose();throw error;}
 }
 disposeInput(input){try{input.node.disconnect(this.mix);}catch{}try{input.source?.disconnect();}catch{}try{input.dispose?.();}catch{}}
 async cleanup(){this.active=false;this.canvas.removeEventListener?.('contextlost',this.canvasLossHandler);this.canvasLossHandler=null;this.cancel(this.timer);this.timer=null;for(const input of this.inputs.values())this.disposeInput(input);this.inputs.clear();try{this.clock?.stop();this.clock?.disconnect();}catch{}this.clock=null;for(const track of this.videoStream?.getTracks()??[])track.stop();this.videoTrack=null;for(const track of this.destination?.stream.getTracks()??[])track.stop();disposePeakGuard(this.mix);this.mix=null;this.destination?.disconnect();this.clearVideoObservers();this.chunks=[];this.recorder=null;}
}
