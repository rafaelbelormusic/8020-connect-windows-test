// QA prototype. A request addresses only a live source owned by this process
// and the existing peer's sender; it cannot change microphone or room policy.
export class SourceRepair {
 constructor({now=()=>performance.now(),current,sourceForStream,report=()=>{}}){Object.assign(this,{now,current,sourceForStream,report});this.entries=new Map();}
 clear(){this.entries.clear();}
 async request(peer,stream){
  if(!peer||typeof peer!=='object'||typeof peer.id!=='string'||!peer.id||peer.id.length>128||typeof stream!=='string'||!stream||stream.length>128||/[\u0000-\u001f\u007f]/.test(stream))return false;
  if(!this.current(peer)||peer.pc?.connectionState!=='connected'||peer.control?.readyState!=='open')return false;
  const source=this.sourceForStream(stream),entry=source&&peer.speech?.senders?.get(source.id);
  if(!source||source.unavailable||source.muted||source.speechStream?.id!==stream||!entry||entry.track?.readyState!=='live')return false;
  // The stream ID is intentionally stable during device recovery. Its track
  // may already have changed while the sender is still being reconciled.
  // Avoid tearing down that stale sender as an unrelated transport repair.
  if(typeof source.speechStream.getAudioTracks==='function'){
   const tracks=source.speechStream.getAudioTracks();
   if(tracks.length!==1||tracks[0]!==entry.track)return false;
  }
  const now=this.now();if(!Number.isFinite(now))return false;
  let state=this.entries.get(peer.id);if(!state){if(this.entries.size>=32){for(const [id,entry] of this.entries)if(!entry.busy&&now>=entry.last&&now-entry.last>=300000)this.entries.delete(id);}if(this.entries.size>=32)return false;state={busy:false,last:-Infinity,tries:[],streams:new Map(),waiting:new Set(),currentStream:null,idle:null,release:null};this.entries.set(peer.id,state)}
  if(state.busy){
   if(state.currentStream===stream||state.waiting.has(stream)||state.waiting.size>=16)return false;
   state.waiting.add(stream);let timer;const released=await Promise.race([state.idle.then(()=>true),new Promise(resolve=>{timer=setTimeout(()=>resolve(false),5000)})]);clearTimeout(timer);state.waiting.delete(stream);
   if(!released||this.entries.get(peer.id)!==state||!this.current(peer))return false;
   return this.request(peer,stream);
  }
  state.tries=state.tries.filter(t=>now<t||now-t<300000);
  for(const [id,item] of state.streams)if(now>=item.last&&now-item.last>=300000)state.streams.delete(id);
  let sourceState=state.streams.get(stream);if(!sourceState){if(state.streams.size>=16)return false;sourceState={last:-Infinity,tries:[]};state.streams.set(stream,sourceState)}
  sourceState.tries=sourceState.tries.filter(t=>now<t||now-t<300000);
  if(state.busy||now<state.last||now<sourceState.last||now-sourceState.last<30000||sourceState.tries.length>=3||state.tries.length>=24)return false;
  state.busy=true;state.currentStream=stream;state.idle=new Promise(resolve=>state.release=resolve);state.last=now;state.tries.push(now);sourceState.last=now;sourceState.tries.push(now);
  try{
   if(!this.current(peer)||this.sourceForStream(stream)!==source||peer.speech.senders.get(source.id)!==entry)return false;
   peer.speech.remove(source.id);await peer.speech.sync();
   const ok=this.current(peer)&&this.sourceForStream(stream)===source&&peer.speech.senders.has(source.id);this.report({ok});return ok;
  }catch{if(this.current(peer)&&this.sourceForStream(stream)===source){try{await peer.speech.sync()}catch{}}this.report({ok:false});return false}finally{state.busy=false;state.currentStream=null;state.release?.();state.release=null;state.idle=null;}
 }
}
