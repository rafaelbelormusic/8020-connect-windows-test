// Late SDK results belong to the retired request, never to a newer preview.
export function captureStep(operation,{timeoutMs=12000,signal,schedule=setTimeout,unschedule=clearTimeout,onLate=()=>{}}={}) {
 return new Promise((resolve,reject)=>{
  let done=false,timer;
  const finish=(error,value)=>{if(done)return;done=true;if(timer!==undefined)unschedule(timer);signal?.removeEventListener('abort',abort);error?reject(error):resolve(value);};
  const abort=()=>finish(Object.assign(Error('Bildschirmwahl abgebrochen.'),{name:'AbortError'}));
  if(signal?.aborted){abort();return;}
  signal?.addEventListener('abort',abort,{once:true});
  timer=schedule(()=>finish(Object.assign(Error('Bildschirmabgriff antwortet nicht. Bitte erneut verbinden.'),{name:'TimeoutError'})),timeoutMs);
  try{Promise.resolve(operation()).then(value=>{if(done){onLate(value);return;}finish(null,value);},error=>finish(error));}catch(error){finish(error);}
 });
}

// A live track alone does not prove delivery. Read actual decoded image data,
// without requiring motion or rejecting a legitimately black/static screen.
export function firstScreenFrame(stream,{document:dom=globalThis.document,signal,schedule=setTimeout,unschedule=clearTimeout,timeoutMs=8000}={}) {
 if(!dom?.createElement)return Promise.reject(Error('Bildprüfung nicht verfügbar.'));
 const video=dom.createElement('video');video.muted=true;video.playsInline=true;
 return new Promise((resolve,reject)=>{
  let done=false,timer;
  const track=stream.getVideoTracks()[0];
  const clean=()=>{if(timer!==undefined)unschedule(timer);signal?.removeEventListener('abort',abort);track?.removeEventListener?.('ended',ended);for(const event of ['loadeddata','canplay','resize'])video.removeEventListener(event,check);video.removeEventListener('error',failed);video.pause();video.srcObject=null;video.remove();};
  const finish=error=>{if(done)return;done=true;clean();error?reject(error):resolve(stream);};
  const abort=()=>finish(Object.assign(Error('Bildschirmwahl abgebrochen.'),{name:'AbortError'}));
  const ended=()=>finish(Error('Bildschirmquelle wurde beendet.'));
  const failed=()=>finish(Error('Bildschirmbild kann nicht gelesen werden.'));
  const check=()=>{if(video.readyState>=2&&video.videoWidth>0&&video.videoHeight>0)finish();};
  if(signal?.aborted){abort();return;}
  if(!track||track.readyState!=='live'){ended();return;}
  signal?.addEventListener('abort',abort,{once:true});track.addEventListener?.('ended',ended,{once:true});
  for(const event of ['loadeddata','canplay','resize'])video.addEventListener(event,check);
  video.addEventListener('error',failed,{once:true});
  timer=schedule(()=>finish(Object.assign(Error('Bildschirmquelle liefert noch kein Bild.'),{name:'TimeoutError'})),timeoutMs);
  video.srcObject=stream;
  // play() can itself remain pending. The independent deadline always settles.
  try{Promise.resolve(video.play()).then(check,failed);}catch{failed();}
  check();
 });
}
