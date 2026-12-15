// Only the digital browser bus uses this gate. Keep microphone intent separate.
export const programAudioActive=source=>!!source.program&&!source.unavailable&&!source.muted&&!source.programPaused;
export const programAudioNeedsMix=sources=>[...sources].some(source=>source.program&&!source.unavailable&&(programAudioActive(source)||source.programResuming===true));

export class ProgramPlaybackState{
 constructor({current,prepare,publish,changed=()=>{}}){Object.assign(this,{current,prepare,publish,changed});this.entries=new WeakMap();}
 set(source,patch){
  if(!source?.program)throw Error('Keine Programm-Tonquelle.');
  for(const key of Object.keys(patch))if(!['muted','paused'].includes(key)||typeof patch[key]!=='boolean')throw Error('Ungültiger Programm-Tonzustand.');
  if(!this.current(source))return Promise.resolve(false);
  const previous=this.entries.get(source),base=previous?.desired??{muted:source.muted===true,paused:source.programPaused===true},desired={muted:patch.muted??base.muted,paused:patch.paused??base.paused},key=JSON.stringify(desired);
  if(previous?.key===key)return previous.task;
  if(!previous&&!desired.muted&&!desired.paused&&programAudioActive(source)&&source.stream.getAudioTracks()[0].enabled)return Promise.resolve(true);
  const entry={key,desired};this.entries.set(source,entry);
  entry.task=Promise.resolve().then(()=>this.apply(source,desired,entry)).finally(()=>{if(this.entries.get(source)===entry){this.entries.delete(source);if(this.current(source)){source.programPlaybackPending=false;this.changed(source);}}});
  return entry.task;
 }
 async apply(source,desired,entry){
  const live=()=>this.entries.get(source)===entry&&this.current(source),track=source.stream.getAudioTracks()[0],active=!desired.muted&&!desired.paused;
  if(!live())return false;
  source.programPlaybackPending=true;
  if(!active){source.muted=desired.muted;source.programPaused=desired.paused;source.programResuming=false;}
  else source.programResuming=true;
  // Silence/stop transmission first. Resume samples only after output ownership
  // has actually been acknowledged, never while the native route still owns it.
  track.enabled=false;this.publish(source,false);this.changed(source);
  try{
   await this.prepare(source);
   if(!live())return false;
   if(active){source.muted=false;source.programPaused=false;source.programResuming=false;track.enabled=true;this.publish(source,true);this.changed(source);}
   return true;
  }catch(error){
   if(!live())return false;
   source.programResuming=false;track.enabled=false;
   if(!source.muted&&!source.programPaused)source.muted=true;
   this.publish(source,false);this.changed(source);
   if(active)try{await this.prepare(source);}catch(rollback){if(live())throw new AggregateError([error,rollback],'Programm-Tonausgabe konnte nicht wiederhergestellt werden.');}
   if(!live())return false;
   throw error;
  }
 }
}
