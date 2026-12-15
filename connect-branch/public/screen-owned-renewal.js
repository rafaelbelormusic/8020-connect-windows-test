// Keep the original MediaStream and logical source identity. Only the captured
// physical track changes; room scope owns the replacement before any adoption.
export async function renewOwnedScreen({stream,owned,replacement,scope,current,stillStalled=()=>true,swap,commit}){
 const previous=stream.getVideoTracks()[0],next=replacement.getVideoTracks()[0];
 if(!current()||!stillStalled()||!previous||!next||next===previous||next.readyState!=='live'||replacement.getTracks().length!==1||stream.getTracks().length!==1)return false;
 const nextOwned=scope.own(replacement,()=>{},owned.ticket);let rollback;
 try{
  rollback=await swap(stream,replacement,current,stillStalled);
  if(!current()||!stillStalled())throw Error('Bildschirmwechsel wurde beendet.');
  stream.removeTrack(previous);
  try{stream.addTrack(next);commit(nextOwned);}catch(error){stream.removeTrack(next);stream.addTrack(previous);throw error;}
  previous.onended=null;owned.dispose();return true;
 }catch(error){
  await rollback?.().catch(()=>{});nextOwned.dispose();throw error;
 }
}

export async function replaceScreenPeers(peers,previous,replacement,current,stillStalled=()=>true){
 const completed=[];
 const rollback=async()=>{await Promise.allSettled(completed.map(sender=>sender.replace(replacement,previous,current)));};
 try{
  // A peer admitted during an awaited replace must join the same renewal.
  // Bound churn rather than retaining an indefinitely growing transaction.
  for(let pass=0;pass<16;pass++){
   const pending=(typeof peers==='function'?peers():peers).filter(sender=>!completed.includes(sender));
   if(!pending.length)break;
   if(pass===15)throw Error('Teilnehmerwechsel während der Bildschirmwiederherstellung.');
   for(const sender of pending){await sender.replace(previous,replacement,current,stillStalled);completed.push(sender);}
  }
  if(!current()||!stillStalled())throw Error('Bildschirmwechsel wurde beendet.');
  return rollback;
 }catch(error){await rollback();throw error;}
}
