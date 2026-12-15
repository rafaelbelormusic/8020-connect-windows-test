// Restore the same failed source only; a user's pending device change wins.
// The cooldown is copied with the source across a successful replacement, so
// repeated faults cannot create a rapid open/fail loop.
export class AudioInputRecovery {
 constructor({sources,canRecover,recover,onFailure=()=>{},now=()=>performance.now(),cooldownMs=30000,schedule=(fn,ms)=>setTimeout(fn,ms)}){
  Object.assign(this,{sources,canRecover,recover,onFailure,now,cooldownMs,schedule});
  this.scheduled=new Map();
 }
 request(source){
  if(!source||source.synthetic||!source.deviceId||!source.unavailable||this.sources.get(source.id)!==source||!this.canRecover(source))return false;
  const now=this.now(),remaining=Number.isFinite(source.autoRecoveryAt)?this.cooldownMs-(now-source.autoRecoveryAt):0;
  if(remaining>0){
   if(this.scheduled.get(source.id)!==source){
    this.scheduled.set(source.id,source);
    this.schedule(()=>{if(this.scheduled.get(source.id)!==source)return;this.scheduled.delete(source.id);this.request(source);},remaining);
   }
   return true;
  }
  source.autoRecoveryAt=now;
  queueMicrotask(async()=>{
   if(this.sources.get(source.id)!==source||!source.unavailable||!this.canRecover(source))return;
   try{await this.recover(source);}catch(error){if(this.sources.get(source.id)===source&&source.unavailable)this.onFailure(error,source);}
  });
  return true;
 }
}
