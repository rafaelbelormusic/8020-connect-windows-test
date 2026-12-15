const memoryLimit=64*1024*1024;

async function exportTarget(){
 const root=await globalThis.navigator?.storage?.getDirectory?.().catch(()=>null);
 if(root){
  const name='8020-mp4-export-'+crypto.randomUUID();
  const dispose=async()=>{await root.removeEntry(name).catch(()=>{});};
  try{
   const file=await root.getFileHandle(name,{create:true});
   return{stream:await file.createWritable(),blob:()=>file.getFile(),dispose};
  }catch{await dispose();}
 }
 const parts=[];
 let bytes=0;
 return {
  stream:new WritableStream({write({position,data}){
   if(position!==bytes||bytes+data.byteLength>memoryLimit)throw Error('Für diese MP4-Datei fehlt temporärer Speicher.');
   parts.push(data);bytes+=data.byteLength;
  }}),
  blob:()=>new Blob(parts,{type:'video/mp4'}),
  dispose:async()=>{parts.length=0;}
 };
}

export async function convertRecordingMp4(original,{signal,allowed=()=>true}={}){
 const check=()=>{signal?.throwIfAborted();if(!allowed())throw Error('MP4-Export nicht verfügbar.');};
 check();
 const {BlobSource,UrlSource,Input,Output,StreamTarget,Mp4OutputFormat,WEBM,MP4,Conversion,EncodedPacketSink}=await import('./vendor/mediabunny-1.62.1.min.js');
 check();
 const input=new Input({source:typeof original==='string'?new UrlSource(original,{maxCacheSize:4*1024*1024,parallelism:1}):new BlobSource(original),formats:[WEBM]});
 let conversion,store,result,writer,ready=false;
 const abort=()=>{void conversion?.cancel().catch(()=>{});input.dispose();};
 signal?.addEventListener('abort',abort,{once:true});
 try{
  const tracks=await input.getTracks(),types=tracks.map(track=>track.type).sort();
  if(!types.includes('video')||types.some(type=>type!=='video'&&type!=='audio'))throw Error('WebM-Aufnahmespuren nicht unterstützt.');
  check();
  store=await exportTarget();
  writer=store.stream.getWriter();
  const target=new StreamTarget(new WritableStream({
   write(chunk){check();return writer.write(chunk);},
   close(){check();return writer.close();}
  }),{chunked:true,chunkSize:1024*1024});
  const output=new Output({format:new Mp4OutputFormat({fastStart:'fragmented'}),target});
  conversion=await Conversion.init({input,output,tracks:'all',video:{codec:'avc'},audio:{codec:'aac'}});
  check();
  if(!conversion.isValid||conversion.discardedTracks.length||conversion.utilizedTracks.length!==tracks.length)throw Error('Dieses Gerät kann die Aufnahmespuren nicht als MP4 exportieren.');
  await conversion.execute();
  check();
  const file=await store.blob();
  const blob=file.type==='video/mp4'?file:file.slice(0,file.size,'video/mp4');
  result=new Input({source:new BlobSource(blob),formats:[MP4]});
  const exported=await result.getTracks(),outputTypes=exported.map(track=>track.type).sort();
  const complete=await Promise.all(exported.map(async track=>await track.getCodec()===(track.type==='video'?'avc':'aac')&&!!await new EncodedPacketSink(track).getFirstPacket({metadataOnly:true})));
  check();
  if(outputTypes.join()!==types.join()||!complete.every(Boolean))throw Error('MP4-Export unvollständig.');
  ready=true;
  return{blob,dispose:store.dispose};
 }finally{
  signal?.removeEventListener('abort',abort);
  result?.dispose();
  input.dispose();
  if(!ready){
   await conversion?.cancel().catch(()=>{});
   await writer?.abort().catch(()=>{});
   await store?.dispose();
  }
 }
}
