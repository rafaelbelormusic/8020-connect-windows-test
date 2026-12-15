// Manual controls retain visible error feedback without unhandled rejections.
// Shutdown/update callers opt into the same completion promise with strict:true.
export function recordingStop({recorder,before=()=>{},started=()=>{},failed=()=>{},finished=()=>{}}){
 let pending=null;
 return function stop({strict=false}={}){
  before();
  if(!pending){
   if(!recorder.active&&!recorder.stopping)return Promise.resolve(null);
   started();
   pending=Promise.resolve().then(()=>recorder.stop()).catch(error=>{failed(error);throw error;}).finally(()=>{pending=null;finished();});
  }
  return strict?pending:pending.catch(()=>null);
 };
}
