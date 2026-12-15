// A camera is optional for entering a room. Give an already-opening preview a
// short opportunity to transfer its stream; hardware/permission failure cannot
// block admission. Explicit user cancellation still aborts admission.
export async function prepareCamerasForEntry(previews,{signal,milliseconds=1200,schedule=setTimeout,cancel=clearTimeout}={}){
 if(signal?.aborted)throw Object.assign(Error('Beitritt abgebrochen.'),{name:'AbortError'});
 let timer,abort;
 try{return await Promise.race([
  Promise.all(previews.map(preview=>Promise.resolve().then(()=>preview.waitReady({signal})).catch(error=>{if(signal?.aborted)throw error;return false;}))),
  new Promise(resolve=>{timer=schedule(()=>resolve(previews.map(preview=>!!preview.ready)),milliseconds);}),
  new Promise((_,reject)=>{abort=()=>reject(Object.assign(Error('Beitritt abgebrochen.'),{name:'AbortError'}));signal?.addEventListener('abort',abort,{once:true});})
 ]);}finally{cancel(timer);signal?.removeEventListener('abort',abort);}
}
