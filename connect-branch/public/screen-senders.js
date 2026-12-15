// Pausing a captured screen must not remove/add negotiated media sections.
// Serialize replaceTrack per original track so rapid off/on cannot settle late.
export class ScreenSenders {
 constructor(pc,valid=()=>pc.signalingState!=='closed'){this.pc=pc;this.valid=valid;this.entries=new WeakMap();}
 sync(stream,enabled){return Promise.all(stream.getTracks().map(track=>{
  if(!this.valid())return;let entry=this.entries.get(track);
  if(!entry){const sender=this.pc.getSenders().find(value=>value.track===track)??(enabled?this.pc.addTrack(track,stream):null);if(!sender)return;entry={sender,track,desired:false,promise:null};this.entries.set(track,entry);}
  entry.desired=enabled===true&&track.readyState!=='ended';
  return this.drain(entry);
 }));}
 drain(entry){
  if(!entry.promise)entry.promise=Promise.resolve().then(async()=>{while(this.valid()){const target=entry.desired&&entry.track.readyState!=='ended'?entry.track:null;if(entry.sender.track===target)return;await entry.sender.replaceTrack(target);}}).finally(()=>{entry.promise=null;});
  return entry.promise;
 }
 async replace(previous,replacement,current,stillStalled=()=>true){
  const old=previous.getVideoTracks()[0],next=replacement.getVideoTracks()[0];
  let entry=this.entries.get(old);
  if(!entry){const sender=this.pc.getSenders().find(value=>value.track===old);if(!sender)return;entry={sender,track:old,desired:true,promise:null};this.entries.set(old,entry);}
  if(entry.promise)await entry.promise;
  if(!this.valid())throw Error('Bildschirmwechsel wurde beendet.');
  if(!current()){entry.desired=false;await this.drain(entry);throw Error('Bildschirmwechsel wurde beendet.');}
  if(!stillStalled())throw Error('Bildschirmwechsel wurde beendet.');
  entry.track=next;this.entries.set(next,entry);
  try{await this.drain(entry);if(!current()||!stillStalled())throw Error('Bildschirmwechsel wurde beendet.');}
  catch(error){entry.track=old;if(!current())entry.desired=false;await this.drain(entry).catch(()=>{});throw error;}
 }
}
