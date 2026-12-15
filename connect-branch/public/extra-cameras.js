import {captureCamera} from './camera-capture.js';
// Independently owned additional camera streams; no implicit switch of another source.
export class ExtraCameras {
 constructor({media,scope,format,verifyStream,onAdd=()=>{},onRemove=()=>{},onError=()=>{}}){Object.assign(this,{media,scope,format,verifyStream,onAdd,onRemove,onError});this.entries=new Map();this.pending=new Set();this.generation=0;}
 streams(){return [...this.entries.values()].map(value=>value.stream);}
 adopt(id,stream,{profile='auto',cap=true}={}){const ticket=this.scope.ticket(),track=stream.getVideoTracks()[0];if(!track||track.readyState!=='live'){stream.getTracks().forEach(t=>t.stop());throw Error('Die ausgewählte Kamera wurde beendet.');}const owned=this.scope.own(stream,()=>{},ticket);this.remove(id);const value={stream,owned,profile,cap};this.entries.set(id,value);track.onended=()=>{if(this.entries.get(id)===value){this.remove(id);this.onError(Error('Eine zusätzliche Kamera wurde getrennt.'));}};this.onAdd(id,stream);}
 remove(id){const value=this.entries.get(id);if(!value)return;this.entries.delete(id);value.owned.dispose();this.onRemove(id,value.stream);}
 stop(){this.generation++;for(const owned of this.pending)owned.dispose();this.pending.clear();for(const id of [...this.entries.keys()])this.remove(id);}
 async repair(id,{replace,current=()=>true}={}){
  const previous=this.entries.get(id),ticket=this.scope.ticket(),generation=this.generation;
  const valid=()=>current()&&this.scope.current(ticket)&&generation===this.generation&&this.entries.get(id)===previous;
  if(!previous||!valid()||!previous.stream.getVideoTracks().some(track=>track.enabled&&track.readyState==='live'))return false;
  let owned;
  try{
   const {stream}=await captureCamera({media:this.media,deviceId:id,verifyStream:this.verifyStream,current:valid,format:track=>this.format(track,{profile:previous.profile}),onStream:value=>{if(owned){owned.dispose();this.pending.delete(owned);}owned=this.scope.own(value,()=>{},ticket);this.pending.add(owned);}});
   if(!valid()){owned.dispose();return false;}
   await replace(previous.stream,stream,valid);
   if(!valid()){owned.dispose();return false;}
   const next={stream:previous.stream,owned,profile:previous.profile};this.entries.set(id,next);
   previous.owned.dispose();
   for(const track of next.stream.getVideoTracks())next.stream.removeTrack(track);
   const track=stream.getVideoTracks()[0];next.stream.addTrack(track);
   track.onended=()=>{if(this.entries.get(id)===next){this.remove(id);this.onError(Error('Eine zusätzliche Kamera wurde getrennt.'));}};
   return true;
  }catch(error){owned?.dispose();throw error;}finally{if(owned)this.pending.delete(owned);}
 }
 async sync(ids,{profile='original',cap=true}={}){const generation=++this.generation,ticket=this.scope.ticket(),wanted=[...new Set(ids.filter(Boolean))].slice(0,7);for(const id of this.entries.keys())if(!wanted.includes(id))this.remove(id);
  for(const id of wanted){const old=this.entries.get(id);if(old?.profile===profile&&old.cap===cap&&old.stream.getVideoTracks()[0]?.readyState==='live')continue;let owned;
   try{const {stream}=await captureCamera({media:this.media,deviceId:id,verifyStream:this.verifyStream,current:()=>generation===this.generation&&this.scope.current(ticket),format:track=>this.format(track,{profile,cap}),onStream:value=>{if(owned){owned.dispose();this.pending.delete(owned);}owned=this.scope.own(value,()=>{},ticket);this.pending.add(owned);if(generation!==this.generation)owned.dispose();}});if(generation!==this.generation||!this.scope.current(ticket)){owned.dispose();return;}const track=stream.getVideoTracks()[0];if(!track||track.readyState==='ended')throw Error('Kamera nicht verfügbar.');if(generation!==this.generation||!this.scope.current(ticket)){owned.dispose();return;}this.remove(id);const value={stream,owned,profile,cap};this.entries.set(id,value);track.onended=()=>{if(this.entries.get(id)===value){this.remove(id);this.onError(Error('Eine zusätzliche Kamera wurde getrennt.'));}};track.onmute=()=>{if(this.entries.get(id)===value)this.onError(Error('Eine Kamera wurde vom Gerät oder Browser pausiert. Gleichzeitige Kameranutzung ist hier möglicherweise nicht verfügbar.'));};this.onAdd(id,stream);
   }catch(error){if(this.entries.get(id)?.owned===owned)this.remove(id);owned?.dispose();if(generation===this.generation&&this.scope.current(ticket))this.onError(error);}finally{if(owned)this.pending.delete(owned);}
  }
 }
}
