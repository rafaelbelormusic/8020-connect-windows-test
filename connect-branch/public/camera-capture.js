// Drivers can leave getUserMedia/applyConstraints pending indefinitely. A late
// successful grant is still ours to release, never a second active camera.
export async function retryCamera(operation,{current=()=>true}={}){
 try{return await operation();}catch(error){
  if(!current()||['NotAllowedError','SecurityError'].includes(error.name)||error.cameraTimedOut)throw error;
  return operation();
 }
}
export function captureCamera(options){return options.retry===false?captureCameraOnce(options):retryCamera(()=>captureCameraOnce(options),{current:options.current});}
function captureCameraOnce({media,deviceId,format=async()=>{},onStream=()=>{},verifyStream=async()=>{},milliseconds=10000,schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id)}){
 let ended=false,stream,timer,retryReady;
 const cameraRetryReady=new Promise(resolve=>retryReady=resolve);
 const retryAllowed=error=>!['NotAllowedError','SecurityError'].includes(error?.name);
 const stop=()=>{for(const track of stream?.getTracks()??[])track.stop();};
 return new Promise((resolve,reject)=>{
  timer=schedule(()=>{if(ended)return;ended=true;stop();reject(Object.assign(Error('Die Kamera antwortet nicht. Bitte erneut wählen oder eine andere Quelle verwenden.'),{cameraTimedOut:true,cameraRetryReady}));},milliseconds);
  let request;try{request=media.getUserMedia({audio:false,video:{deviceId:deviceId?{exact:deviceId}:undefined,resizeMode:'none'}});}catch(error){retryReady(retryAllowed(error));ended=true;cancel(timer);reject(error);return;}
  Promise.resolve(request).then(async value=>{
   stream=value;if(ended){stop();retryReady(true);return;}retryReady(true);onStream(stream);const track=stream.getVideoTracks()[0];if(!track||track.readyState==='ended')throw Error('Kamera nicht verfügbar.');const result=await format(track);if(ended){stop();return;}await verifyStream(stream);if(ended){stop();return;}if(track.readyState==='ended')throw Error('Kamera wurde beendet.');ended=true;cancel(timer);resolve({stream,format:result});
  }).catch(error=>{stop();retryReady(retryAllowed(error));if(ended)return;ended=true;cancel(timer);reject(error);});
 });
}
