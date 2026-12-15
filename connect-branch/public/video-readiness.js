// Confirms decoded frame availability, not image content, motion or network quality.
export function waitForVideoFrame(video,{signal,milliseconds=10000,schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id)}={}){
 return new Promise((resolve,reject)=>{
  let done=false,timer,frame;
  const events=['loadeddata','playing','resize','timeupdate'];
  const cleanup=()=>{cancel(timer);if(frame!==undefined)video.cancelVideoFrameCallback?.(frame);for(const event of events)video.removeEventListener?.(event,check);video.removeEventListener?.('error',failed);signal?.removeEventListener('abort',aborted);};
  const finish=error=>{if(done)return;done=true;cleanup();if(error)reject(error);else resolve({width:video.videoWidth,height:video.videoHeight});};
  const check=()=>{if(video.readyState>=2&&video.videoWidth>0&&video.videoHeight>0&&video.paused===false)finish();};
  const aborted=()=>finish(Object.assign(Error('Videovorschau wurde beendet.'),{name:'AbortError'}));
  const failed=()=>finish(Error('Der Browser kann das Kamerabild nicht anzeigen.'));
  if(signal?.aborted){aborted();return;}
  for(const event of events)video.addEventListener?.(event,check);video.addEventListener?.('error',failed);signal?.addEventListener('abort',aborted,{once:true});
  timer=schedule(()=>finish(Error('Die Kamera liefert kein bestätigtes Vorschaubild. Bitte die Quelle erneut wählen.')),milliseconds);
  if(video.requestVideoFrameCallback){const next=()=>{frame=video.requestVideoFrameCallback(()=>{frame=undefined;check();if(!done)next();});};next();}
  try{Promise.resolve(video.play()).then(check,error=>finish(error));}catch(error){finish(error);}
 });
}

export async function verifyCameraStream(stream, document) {
 const video=document.createElement('video');
 video.muted=true;
 video.playsInline=true;
 video.srcObject=stream;
 try {
  await waitForVideoFrame(video,{milliseconds:3000});
 } finally {
  video.pause();
  video.srcObject=null;
 }
}
