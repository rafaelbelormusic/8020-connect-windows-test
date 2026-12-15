// Fixed forward/reverse comparison, optional bounded warm-up; live sources unchanged.
export function receiverBufferTrial({apply,current,reverse=false,warmupMs=0,onWarmup=()=>{},onPhase=()=>{},onFinish=()=>{},schedule=(fn,ms)=>setTimeout(fn,ms),clear=id=>clearTimeout(id),now=Date.now}){
 if(typeof reverse!=='boolean'||![0,60000].includes(warmupMs))throw Error('Ungültiger Prüfablauf');
 let cancelled=false,timer=null,wake=null;const targets=reverse?[120,null,120]:[null,120,null];
 const cancel=()=>{cancelled=true;if(timer!==null)clear(timer);timer=null;wake?.(false);wake=null;};
 const wait=ms=>new Promise(resolve=>{wake=resolve;timer=schedule(()=>{timer=null;wake=null;resolve(true);},ms);});
 const done=(async()=>{let completed=false;try{
  if(warmupMs){if(!current())return false;apply(targets[0]);onWarmup({requestedMs:targets[0],at:now(),durationMs:warmupMs});if(!await wait(warmupMs))return false;}
  for(let i=0;i<targets.length;i++){
   if(cancelled||!current())return false;const requestedMs=targets[i];if(i||!warmupMs)apply(requestedMs);onPhase({requestedMs,at:now(),durationMs:60000});if(!await wait(60000))return false;
  }completed=!cancelled&&current();return completed;
 }finally{cancel();onFinish({completed,at:now()});}})();return{cancel,done};
}
