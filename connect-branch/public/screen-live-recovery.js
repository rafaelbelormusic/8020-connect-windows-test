// Decode progress is only a reason for an independent native probe. Static or
// black pixels never authorize a reset; the guarded native result does that.
export function watchScreenStream(stream,{current,probe,renew,replace,event=()=>{},document:dom=globalThis.document,now=()=>performance.now(),schedule=setTimeout,unschedule=clearTimeout}={}){
 const track=stream.getVideoTracks()[0],video=dom?.createElement?.('video');
 if(!track||!video?.requestVideoFrameCallback)return()=>{};
 let stopped=false,timer,frame,lastFrame=now(),nextProbe=0,pending=false,renewals=0,frameRevision=0;
 const controller=new AbortController();
 const usable=()=>!stopped&&track.readyState==='live'&&current();
 const stop=()=>{if(stopped)return;stopped=true;controller.abort();if(timer!==undefined)unschedule(timer);if(frame!==undefined)video.cancelVideoFrameCallback?.(frame);track.removeEventListener?.('ended',stop);video.pause();video.srcObject=null;video.remove();};
 const observed=()=>{if(!usable()){stop();return;}lastFrame=now();frameRevision++;renewals=0;frame=video.requestVideoFrameCallback(observed);};
 const tick=async()=>{
  if(!usable()){stop();return;}
  // enabled=false is an explicit user pause; muted is a source failure state.
  // A muted source may be probed, but only the native service guard authorizes renewal.
  if(!track.enabled){lastFrame=now();}
  else if(!pending&&now()-lastFrame>=30000&&now()>=nextProbe&&renewals<2){
   pending=true;nextProbe=now()+120000;event('live-silence','begin');let replacement;
   const revision=frameRevision,stillStalled=()=>usable()&&track.enabled&&frameRevision===revision;
   try{
    const result=await probe(controller.signal);
    if(!usable()){stop();return;}
    // Even an unchanged decoded image or protected/idle native source is healthy.
    if(stillStalled()&&(result?.service===0||result?.service===1)){
     renewals++;replacement=await renew(controller.signal,result,stillStalled);
     if(!usable()){stop();return;}
     if(stillStalled()&&await replace(replacement,stillStalled)===true){replacement=null;event('live-recovery','ready');stop();}
    }else if(stillStalled())event('live-probe',result?.probe===0||result?.probe===1?'healthy':'failed');
   }catch(error){if(!stopped)event('live-recovery',error?.name==='AbortError'?'AbortError':'failed');}
   finally{replacement?.getTracks().forEach(value=>value.stop());pending=false;}
  }
  if(!stopped)timer=schedule(tick,1000);
 };
 video.muted=true;video.playsInline=true;video.srcObject=stream;
 track.addEventListener?.('ended',stop,{once:true});
 frame=video.requestVideoFrameCallback(observed);timer=schedule(tick,1000);
 try{Promise.resolve(video.play()).catch(()=>{event('live-monitor','failed');stop();});}catch{stop();}
 return stop;
}
