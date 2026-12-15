import {audioProcessingValue,echoCancellationEnabled} from './audio-capture-policy.js';
export const audioModes=Object.freeze([{id:'speech',label:'Gefiltert (Opus + Filter)',short:'Filter'},{id:'opus',label:'Ungefiltert (Opus)',short:'Opus'},{id:'lossless',label:'HD (lossless)',short:'HD'}]);
const processing=['echoCancellation','noiseSuppression','autoGainControl','voiceIsolation'];
const cancelled=()=>Object.assign(Error('Audioänderung wurde beendet.'),{code:'AUDIO_MODE_CANCELLED'});
export function audioModeMatches(track,constraints,{supported={},channels=null}={}){
 if(track?.readyState&&track.readyState!=='live')return false;
 const actual=track?.getSettings?.()??{};
 if(audioProcessingValue(constraints.echoCancellation)===true&&!echoCancellationEnabled(actual.echoCancellation))return false;
 if(Number.isInteger(channels)&&channels>0&&actual.channelCount!==channels)return false;
 return processing.every(key=>{const wanted=audioProcessingValue(constraints[key]);return typeof wanted!=='boolean'||key==='echoCancellation'&&wanted&&echoCancellationEnabled(actual[key])||!supported[key]&&typeof actual[key]!=='boolean'&&typeof actual[key]!=='string'||actual[key]===wanted;});
}
// Changing processing in place can leave Chromium with its old pipeline or
// Firefox with silent/mono output despite changed settings. Keep the previous
// input live and validate a fresh pipeline before SourceSwitch commits it.
export async function configureAudioMode({source,constraints,supported={},acquire,replace,current=()=>true}){
 const track=source.stream.getAudioTracks()[0],settings=track.getSettings?.()??{},channels=Number.isInteger(settings.channelCount)?settings.channelCount:null;
 const matches=value=>audioModeMatches(value,constraints,{supported,channels});
 const assert=()=>{if(!current())throw cancelled();};assert();
 if(matches(track))return{replaced:false,source};
 const result=await replace(async()=>{
  const captured=await acquire();try{assert();if(!matches(captured.stream.getAudioTracks()[0]))throw Error('Audioeinstellung konnte nicht übernommen werden.');return{...captured,assertAllowed:()=>{captured.assertAllowed?.();assert();}};}
  catch(error){try{captured.cleanup?.();}catch{}for(const track of captured.stream.getTracks())try{track.stop();}catch{}throw error;}
 });
 return{...result,replaced:true};
}
// Serialize changes, including rapid requests from different toolbar copies.
// Keep the previous mode until capture readback and peer synchronization settle.
export class AudioModeController{
 constructor({mode,apply,commit,current=()=>true}){Object.assign(this,{mode,apply,commit,current});this.queue=Promise.resolve();}
 set(next){
  if(!['lossless','speech','opus'].includes(next))return Promise.reject(Error('Ungültiger Audiomodus.'));
  const job=this.queue.then(async()=>{if(!this.current())throw cancelled();const previous=this.mode();if(next===previous)return;
   try{await this.apply(next);if(!this.current())throw cancelled();await this.commit(next);}
   catch(error){if(this.current())try{await this.apply(previous);await this.commit(previous);}catch(rollback){throw Object.assign(Error('Audioänderung und Rücknahme nicht vollständig bestätigt.',{cause:error}),{rollbackError:rollback});}throw error;}
  });this.queue=job.catch(()=>{});return job;
 }
}
