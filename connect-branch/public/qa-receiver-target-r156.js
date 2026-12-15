// A bounded preference, not a promise of the actual browser playout delay.
// Unsupported engines are reported explicitly; never create a fake property.
export function setAudioReceiverTarget(pc,milliseconds){
 if(![null,0,120,200].includes(milliseconds))throw Error('Ungültiges Puffer-Prüfziel');
 if(pc.signalingState==='closed')throw Error('Prüfverbindung bereits beendet');
 const receivers=pc.getReceivers().filter(r=>r.track?.kind==='audio');
 if(!receivers.length)return{requestedMs:milliseconds,pending:true,supported:null,readback:[]};
 if(receivers.some(r=>!('jitterBufferTarget'in r)))return{requestedMs:milliseconds,pending:false,supported:false,readback:[]};
 const previous=receivers.map(r=>r.jitterBufferTarget);
 try{
  for(const receiver of receivers)receiver.jitterBufferTarget=milliseconds;
  const readback=receivers.map(r=>r.jitterBufferTarget);
  if(readback.some(value=>value!==milliseconds))throw Error('Puffer-Prüfziel nicht bestätigt');
  return{requestedMs:milliseconds,pending:false,supported:true,readback};
 }catch(error){for(let i=0;i<receivers.length;i++)try{receivers[i].jitterBufferTarget=previous[i];}catch{}throw error;}
}

export function receiverTargetTrial({apply,current,onPhase=()=>{},onFinish=()=>{},schedule=(fn,ms)=>setTimeout(fn,ms),clear=id=>clearTimeout(id),now=Date.now}){
 let cancelled=false,timer=null,wake=null;
 const cancel=()=>{cancelled=true;if(timer!==null)clear(timer);timer=null;wake?.(false);wake=null;};
 const done=(async()=>{
  try{for(const target of [null,200,null]){
   if(cancelled||!current())return false;apply(target);onPhase({requestedMs:target,at:now()});
   if(!await new Promise(resolve=>{wake=resolve;timer=schedule(()=>{timer=null;wake=null;resolve(true);},45000);}))return false;
  }return !cancelled&&current();}finally{cancel();onFinish({at:now()});}
 })();return{cancel,done};
}
