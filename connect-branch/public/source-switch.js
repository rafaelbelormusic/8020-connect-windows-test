import {captureEnded} from './media-scope.js';
const cancelled=()=>Object.assign(new Error('Audioquelle entfernt oder Gerätewechsel beendet.'),{code:'SOURCE_SWITCH_CANCELLED'});
// One replacement per source; both inputs stay scope-owned until commit/rollback.
export class SourceSwitch {
 constructor({scope,sources,prepare,activate,sync=async()=>{},validate=()=>{},onChange=()=>{},unavailable=null}){Object.assign(this,{scope,sources,prepare,activate,sync,validate,onChange,unavailable});this.pending=new Map();}
 current(op,source){return this.scope.current(op.ticket)&&this.pending.get(op.id)===op&&this.sources.get(op.id)===source;}
 assert(op,source){if(!this.scope.current(op.ticket))throw captureEnded();if(!this.current(op,source))throw cancelled();}
 release(source){try{return source?.owned?.dispose()??[];}catch(error){return[error];}}
 cancel(id){const op=this.pending.get(id);if(!op)return[];this.pending.delete(id);return[...this.release(op.previous),...(op.owned?.dispose()??[])];}
 async replace(id,acquire){
  if(this.pending.has(id))throw Object.assign(new Error('Für diese Quelle läuft bereits ein Gerätewechsel.'),{code:'SOURCE_SWITCH_BUSY'});
  const previous=this.sources.get(id);if(!previous)throw cancelled();
  const op={id,previous,ticket:this.scope.ticket(),owned:null,next:null,published:false};this.pending.set(id,op);
  try{
   this.onChange();let captured;
   for(let attempt=0;;attempt++){
    captured=await acquire();op.owned=this.scope.own(captured.stream,captured.cleanup,op.ticket);this.assert(op,previous);captured.assertAllowed?.();this.validate(captured.stream,id);
    try{op.next=await this.prepare(previous,captured.stream,op.owned,captured);}
    catch(error){
     if(error?.code!=='AUDIO_INPUT_NO_FRAMES'||attempt!==0||!this.current(op,previous))throw error;
     captured.assertAllowed?.();
     const cleanupErrors=op.owned.dispose();
     if(cleanupErrors.length){error.cleanupErrors=cleanupErrors;throw error;}
     op.owned=null;op.next=null;continue;
    }
    this.assert(op,previous);captured.assertAllowed?.();this.validate(captured.stream,id);break;
   }
   if(op.next?.id!==id||op.next.owned!==op.owned)throw new Error('Ungültige vorbereitete Audioquelle.');
   this.sources.set(id,op.next);op.published=true;this.activate(op.next);this.onChange();await this.sync();this.assert(op,op.next);captured.assertAllowed?.();this.validate(op.next.stream,id);
   const cleanupErrors=this.release(previous);return{source:op.next,cleanupErrors};
  }catch(original){
   const error=original instanceof Error?original:new Error('Gerätewechsel fehlgeschlagen.');let rollbackFailed=false;
   if(op.published&&this.current(op,op.next)){
    this.sources.set(id,previous);
    try{
     if(previous.unavailable||!previous.stream.getAudioTracks().some(track=>track.readyState==='live')){if(!this.unavailable)throw Error('Bisheriges Gerät wurde getrennt.');this.unavailable(previous);}
     else this.activate(previous);
     await this.sync();this.assert(op,previous);
    }catch{
     rollbackFailed=true;if(this.current(op,previous)){if(this.unavailable)this.unavailable(previous);else{this.sources.delete(id);this.release(previous);}try{await this.sync();}catch{}}
    }
   }
   if(!this.scope.current(op.ticket)||!this.sources.has(id))this.release(previous);
   op.owned?.dispose();if(rollbackFailed)error.rollbackIncomplete=true;throw error;
  }finally{if(this.pending.get(id)===op)this.pending.delete(id);this.onChange();}
 }
}
