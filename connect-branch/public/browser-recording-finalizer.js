// Called only after the encoder's final chunk, inside the storage worker.
// Original access remains locked until the indexed file and ready marker commit.
export async function finalizeBrowserWebm({dir,handle,entry},{timeoutMs=90000,engine=()=>import('./vendor/mediabunny-1.62.1.min.js')}={}){
 if(!entry.mime?.startsWith('video/webm'))return null;
 const name=entry.id+'.indexed',deadline=Date.now()+timeoutMs;
 let target,outputHandle,input,output,conversion,finished,owned=false,ready=false;
 const check=()=>{if(Date.now()>deadline)throw Error('Aufnahmeabschluss dauert zu lange. Die Originaldaten bleiben im Browser.');};
 try{
  try{await dir.getFileHandle(name);throw Error('Die Abschlussdatei ist bereits vorhanden.');}catch(error){if(error.name!=='NotFoundError')throw error;}
  target=await dir.getFileHandle(name,{create:true});owned=true;outputHandle=await target.createSyncAccessHandle();if(outputHandle.getSize())throw Error('Die Abschlussdatei ist nicht leer.');
  const {Input,CustomSource,Output,StreamTarget,WebMOutputFormat,WEBM,Conversion}=await engine();check();
  const source=(file,size)=>new CustomSource({getSize:()=>size,maxCacheSize:1024*1024,prefetchProfile:'none',read(start,end){check();const data=new Uint8Array(end-start);let offset=0;while(offset<data.length){const count=file.read(data.subarray(offset),{at:start+offset});if(!count)throw Error('Die Originalaufnahme ist unvollständig.');offset+=count;}return data;}});
  input=new Input({source:source(handle,entry.bytes),formats:[WEBM]});const tracks=await input.getTracks();
  output=new Output({format:new WebMOutputFormat({appendOnly:false}),target:new StreamTarget(new WritableStream({write({data,position}){check();let offset=0;while(offset<data.byteLength){const count=outputHandle.write(data.subarray(offset),{at:position+offset});if(!count)throw Error('Browser-Dateiabschluss konnte nicht geschrieben werden.');offset+=count;}}}),{chunked:true,chunkSize:1024*1024})});
  conversion=await Conversion.init({input,output,tracks:'all',video:{alpha:'keep'},trim:{start:0},copy:{mode:'forced',shiftTolerance:0}});check();
  if(!conversion.isValid||conversion.discardedTracks.length||conversion.utilizedTracks.length!==tracks.length)throw Error('Dateiabschluss würde eine Aufnahmequelle verändern.');
  await conversion.execute();check();outputHandle.flush();const bytes=outputHandle.getSize();if(bytes<1)throw Error('Browser-Dateiabschluss nicht bestätigt.');
  finished=new Input({source:source(outputHandle,bytes),formats:[WEBM]});const seconds=await finished.getDurationFromMetadata();check();if(!Number.isFinite(seconds)||seconds<=0)throw Error('Aufnahmelänge ist nicht bestätigt.');
  ready=true;return{mediaFile:name,bytes,durationMs:Math.round(seconds*1000),containerFinalized:true,originalBytes:entry.bytes,async dispose(){await dir.removeEntry(name).catch(error=>{if(error.name!=='NotFoundError')throw error;});}};
 }catch(error){try{await conversion?.cancel();}catch{}try{await output?.cancel();}catch{}throw error;}
 finally{finished?.dispose();input?.dispose();try{outputHandle?.close();}finally{if(owned&&!ready)await dir.removeEntry(name).catch(()=>{});}}
}
