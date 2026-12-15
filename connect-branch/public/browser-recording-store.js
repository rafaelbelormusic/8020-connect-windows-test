// Dedicated-worker storage. Media never accumulates in an in-memory chunk list.
const valid=id=>typeof id==='string'&&/^[a-f0-9-]{36}\.(webm|mp4)$/.test(id);
export function browserRecordingStore({root,uuid=()=>crypto.randomUUID(),FileClass=File,finalize=null}){
 let current=null;
 async function directory(){return (await root()).getDirectoryHandle('8020-recordings',{create:true});}
 async function metadata(dir,id,value){const file=await dir.getFileHandle(id+'.json',{create:true}),handle=await file.createSyncAccessHandle();try{const data=new TextEncoder().encode(JSON.stringify(value));handle.truncate(0);let offset=0;while(offset<data.length){const count=handle.write(data.subarray(offset),{at:offset});if(!count)throw Error('Aufnahmestatus konnte nicht geschrieben werden.');offset+=count;}handle.flush();}finally{handle.close();}}
 async function start({mime,name,context,indexContainer=false}){
  if(current)throw Error('Eine Browser-Aufnahme läuft bereits.');
  const ext=mime?.startsWith('video/webm')?'webm':mime?.startsWith('video/mp4')?'mp4':null;
  if(!ext||typeof name!=='string'||name.length>180||!name.endsWith('.'+ext)||/[\\/]/.test(name))throw Error('Ungültiges Aufnahmeformat.');
  if(context!==undefined&&(!context||! /^[a-f0-9]{24}$/.test(context.room??'')||! /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(context.recordingId??'')))throw Error('Ungültiger Aufnahmeraum.');
  const dir=await directory(),id=uuid()+'.'+ext,file=await dir.getFileHandle(id,{create:true}),handle=await file.createSyncAccessHandle();
  try{if(handle.getSize())throw Error('Aufnahmedatei ist bereits belegt.');const entry={id,name,mime,...(indexContainer===true?{indexContainer:true}:{}),...(context?{context:{room:context.room,recordingId:context.recordingId,...(context.lesson&&Number.isSafeInteger(context.seq)&&Number.isSafeInteger(context.created)?{lesson:context.lesson,seq:context.seq,created:context.created}:{})}}:{}),bytes:0,sequence:0,state:'recording',created:Date.now()};await metadata(dir,id,entry);current={dir,file,handle,entry,error:null};return {...entry};}catch(error){handle.close();throw error;}
 }
 async function write({id,sequence,data}){
  const value=current;if(!value||value.entry.id!==id||value.error)throw Error('Aufnahme ist nicht schreibbereit.');
  if(sequence!==value.entry.sequence||!(data instanceof Uint8Array)||!data.byteLength||data.byteLength>1024*1024)throw Error('Ungültiger Aufnahmeblock.');
  try{let offset=0;while(offset<data.byteLength){const count=value.handle.write(data.subarray(offset),{at:value.entry.bytes+offset});if(!count)throw Error('Browser-Speicher konnte nicht weitergeschrieben werden.');offset+=count;}value.handle.flush();value.entry.bytes+=offset;value.entry.sequence++;await metadata(value.dir,id,value.entry);return {bytes:value.entry.bytes,sequence:value.entry.sequence};}catch(error){value.error=error;throw error;}
 }
 async function close({id,complete=true,durationMs}){
  const value=current;if(!value||value.entry.id!==id)throw Error('Ungültige Aufnahme.');let error=value.error,prepared,committed=false,readyOwned=false;
  try{
   value.handle.flush();
   if(complete&&!error&&value.entry.indexContainer===true&&value.handle.getSize()===value.entry.bytes&&value.entry.bytes>0&&finalize)prepared=await finalize(value);
   if(prepared){
    const entry={...value.entry,mediaFile:prepared.mediaFile,bytes:prepared.bytes,durationMs:prepared.durationMs,containerFinalized:true,originalBytes:prepared.originalBytes,state:'complete',closedAt:Date.now()};
    try{await value.dir.getFileHandle(id+'.ready.json');throw Error('Der Aufnahmeabschlussindex ist bereits vorhanden.');}catch(error){if(error.name!=='NotFoundError')throw error;}
    readyOwned=true;await metadata(value.dir,id+'.ready',entry);await metadata(value.dir,id,entry);value.entry=entry;committed=true;
   }
  }catch(e){error??=e;if(prepared&&!committed){if(readyOwned)await value.dir.removeEntry(id+'.ready.json').catch(()=>{});await prepared.dispose().catch(()=>{});}}
  finally{try{value.handle.close();}catch(e){error??=e;}current=null;}
  const file=await(committed?await value.dir.getFileHandle(value.entry.mediaFile):value.file).getFile(),ok=complete&&!error&&file.size===value.entry.bytes&&file.size>0;
  if(!committed){value.entry={...value.entry,bytes:file.size,state:ok?'complete':'interrupted',closedAt:Date.now(),...(Number.isFinite(durationMs)&&durationMs>=0?{durationMs:Math.round(durationMs)}:{})};try{await metadata(value.dir,id,value.entry);}catch(e){error??=e;}}
  if(error&&complete)throw Error(error.message+' Die Browser-Teildatei bleibt erhalten.');
  if(committed)await value.dir.removeEntry(id).catch(()=>{});
  return {...value.entry,complete:ok,exportRequired:true,blob:new FileClass([file],value.entry.name,{type:value.entry.mime})};
 }
 async function list(){const dir=await directory(),entries=[],ids=new Set();for await(const[name,handle]of dir.entries()){if(handle.kind!=='file')continue;if(valid(name))ids.add(name);else if(name.endsWith('.ready.json')&&valid(name.slice(0,-11)))ids.add(name.slice(0,-11));}
 for(const id of ids){
  if(current?.entry.id===id)continue;
  let lock;try{
   let handle;try{handle=await dir.getFileHandle(id);}catch(error){if(error.name!=='NotFoundError')throw error;}
   if(handle){try{lock=await handle.createSyncAccessHandle();}catch(error){if(['NoModificationAllowedError','InvalidStateError'].includes(error.name))continue;throw error;}lock.close();lock=null;}
   let meta,index;try{meta=JSON.parse(await(await(await dir.getFileHandle(id+'.json')).getFile()).text());}catch{}
   try{const ready=await(await dir.getFileHandle(id+'.ready.json')).getFile();if(ready.size>8192)throw Error('Aufnahmeindex ist zu groß.');index=JSON.parse(await ready.text());if(index.id!==id||index.mediaFile!==id+'.indexed'||index.state!=='complete'||!Number.isSafeInteger(index.bytes)||index.bytes<1||!Number.isFinite(index.durationMs)||index.durationMs<=0)throw Error('Aufnahmeindex ist ungültig.');}catch(error){if(!handle&&error.name!=='NotFoundError')throw error;index=null;}
   if(index)meta={...index,trashed:meta?.trashed===true};
   if(!handle&&!index)throw Error('Die ursprüngliche Browser-Aufnahme ist nicht verfügbar.');
   const file=await(index?await dir.getFileHandle(index.mediaFile):handle).getFile();if(index&&file.size!==index.bytes)throw Error('Abgeschlossene Browser-Aufnahme ist unvollständig.');if(!file.size)continue;
   if(meta?.trashed===true)continue;const ext=id.endsWith('.mp4')?'mp4':'webm',name=typeof meta?.name==='string'&&!/[\\/]/.test(meta.name)&&meta.name.endsWith('.'+ext)?meta.name:'8020-Connect-'+id;
   entries.push({id,name,...(index?{mediaFile:index.mediaFile}:{}),...(typeof meta?.context?.room==='string'&&/^[a-f0-9]{24}$/.test(meta.context.room)&&typeof meta.context.recordingId==='string'&&/^[a-f0-9-]{36}$/.test(meta.context.recordingId)?{context:{room:meta.context.room,recordingId:meta.context.recordingId,...(typeof meta.context.lesson==='string'&&/^[a-f0-9-]{36}$/.test(meta.context.lesson)&&Number.isSafeInteger(meta.context.seq)&&Number.isSafeInteger(meta.context.created)?{lesson:meta.context.lesson,seq:meta.context.seq,created:meta.context.created}:{})}}:{}),mime:typeof meta?.mime==='string'&&meta.mime.startsWith('video/'+ext)?meta.mime:'video/'+ext,durationMs:Number.isFinite(meta?.durationMs)&&meta.durationMs>=0?meta.durationMs:Number.isFinite(meta?.created)&&meta.created>0&&(Number(meta?.closedAt)||file.lastModified)>=meta.created?(Number(meta?.closedAt)||file.lastModified)-meta.created:undefined,durationApproximate:!(Number.isFinite(meta?.durationMs)&&meta.durationMs>=0)&&Number.isFinite(meta?.created)&&meta.created>0&&(Number(meta?.closedAt)||file.lastModified)>=meta.created,bytes:file.size,state:meta?.state==='complete'&&meta.bytes===file.size?'complete':'interrupted',created:Number(meta?.created)||file.lastModified});
  }finally{lock?.close();}
 }return entries.sort((a,b)=>b.created-a.created);}
 async function load({id}){if(!valid(id))throw Error('Ungültige Browser-Aufnahme.');const entry=(await list()).find(e=>e.id===id);if(!entry)throw Error('Aufnahme ist noch aktiv oder nicht mehr verfügbar.');const file=await (await (await directory()).getFileHandle(entry.mediaFile??id)).getFile();return {...entry,exportRequired:true,blob:new FileClass([file],entry.name,{type:entry.mime})};}
 async function trash({id}){const entry=await load({id});const dir=await directory();let meta;try{meta=JSON.parse(await(await(await dir.getFileHandle(id+'.json')).getFile()).text());}catch{meta={name:entry.name,mime:entry.mime,bytes:entry.bytes,state:entry.state,created:entry.created,context:entry.context};}await metadata(dir,id,{...meta,trashed:true});return{trashed:true,id};}
 async function restore({id}){if(!valid(id))throw Error('Ungültige Aufnahme.');const dir=await directory(),meta=JSON.parse(await(await(await dir.getFileHandle(id+'.json')).getFile()).text());await metadata(dir,id,{...meta,trashed:false});return{restored:true,id};}
 return {start,write,trash,restore,finish:input=>close(input),abort:input=>close({...input,complete:false}),list,load};
}
