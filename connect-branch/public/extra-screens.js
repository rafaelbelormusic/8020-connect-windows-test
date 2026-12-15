import {renewOwnedScreen} from './screen-owned-renewal.js';
export class ExtraScreens {
 constructor({media,scope,onAdd,onRemove,onError,watch=()=>()=>{},swap=async()=>async()=>{}}){Object.assign(this,{media,scope,onAdd,onRemove,onError,watch,swap});this.entries=new Map();this.generation=0;this.pending=false;}
 streams(){return [...this.entries.values()].filter(value=>value.active).map(value=>value.stream);}
 async add({handled=false}={}){if(this.pending||this.streams().length>=7||this.entries.size>=64)throw Error('Bildschirmquelle wird bereits gewählt oder das Limit ist erreicht.');const generation=this.generation,ticket=this.scope.ticket();this.pending=true;let owned;try{const stream=await this.media.getDisplayMedia({video:{resizeMode:'none'},audio:false});owned=this.scope.own(stream,()=>{},ticket);if(generation!==this.generation||!this.scope.current(ticket)){owned.dispose();return;}this.install(stream,owned);}catch(error){if(owned){for(const [id,value]of this.entries)if(value.owned===owned)this.remove(id);owned.dispose();}if(generation===this.generation&&!handled)this.onError(error);throw error;}finally{this.pending=false;}}
 install(stream,owned){const track=stream.getVideoTracks()[0];if(!track||track.readyState!=='live')throw Error('Bildschirmquelle nicht verfügbar.');const id=stream.id;this.entries.set(id,{stream,owned,active:true});track.onended=()=>{this.pause(id);owned.dispose();};this.onAdd(id,stream);this.watchEntry(id);}
 watchEntry(id){
  const entry=this.entries.get(id),owned=entry.owned,stream=entry.stream;
  const ownsScreen=()=>this.entries.get(id)===entry&&entry.owned===owned&&this.scope.current(owned.ticket);
  const current=()=>ownsScreen()&&entry.active&&stream.getVideoTracks()[0]?.enabled!==false;
  owned.addCleanup(this.watch(stream,{current:ownsScreen,replace:async (replacement,stillStalled)=>{
   const adopted=await renewOwnedScreen({stream,owned,replacement,scope:this.scope,current,stillStalled,swap:this.swap,commit:next=>{entry.owned=next;}});
   if(!adopted)return false;
   if(this.entries.get(id)!==entry||!this.scope.current(entry.owned.ticket))return true;
   stream.getVideoTracks()[0].onended=()=>{this.pause(id);entry.owned.dispose();};
   this.watchEntry(id);this.onAdd(id,stream,{resumed:true});return true;
  }}));
 }
 adopt(stream){if(this.streams().length>=7)throw Error('Höchstens acht Bildschirmquellen.');const owned=this.scope.own(stream,()=>{},this.scope.ticket());try{this.install(stream,owned);}catch(error){owned.dispose();throw error;}}
 pause(id){const entry=this.entries.get(id);if(!entry?.active)return;entry.active=false;for(const track of entry.stream.getTracks())track.enabled=false;this.onRemove(id,entry.stream);}
 resume(id){const entry=this.entries.get(id);if(!entry||entry.stream.getVideoTracks()[0]?.readyState!=='live')throw Error('Bildschirmfreigabe beendet. Bitte Quelle erneut wählen.');if(entry.active)return;entry.active=true;for(const track of entry.stream.getTracks())track.enabled=true;this.onAdd(id,entry.stream,{resumed:true});}
 remove(id){const entry=this.entries.get(id);if(!entry)return;this.entries.delete(id);for(const track of entry.stream.getTracks())track.onended=null;entry.owned.dispose();if(entry.active)this.onRemove(id,entry.stream);}
 stop(){this.generation++;for(const id of [...this.entries.keys()])this.remove(id);}
}
