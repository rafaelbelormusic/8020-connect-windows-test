// Isolated QA audio references. Each acknowledged chunk is its own committed
// OPFS file, so a page navigation cannot discard the whole in-memory recording.
const valid=id=>typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id);
export function qaReferenceStore({root=()=>navigator.storage.getDirectory(),uuid=()=>crypto.randomUUID()}={}){
 let reports=Promise.resolve();
 const directory=async()=> (await root()).getDirectoryHandle('8020-qa-references-v1',{create:true});
 async function put(dir,name,data){const writer=await(await dir.getFileHandle(name,{create:true})).createWritable();try{await writer.write(data);await writer.close();}catch(error){await writer.abort().catch(()=>{});throw error;}}
 async function start({name,mime,run,kind,source,started,device,settings}){
  if(!/^8020-QA-r182-\d+-(raw|processed)-[1-9]\.webm$/.test(name??'')||mime!=='audio/webm;codecs=opus')throw Error('Explicit QA audio reference required');
  const id=uuid(),dir=await directory();if(!valid(id))throw Error('Invalid QA reference ID');
  const meta={id,name,mime,run,kind,source,started,device,settings,state:'recording'};
  await put(dir,id+'.json',JSON.stringify(meta));let sequence=0,chain=Promise.resolve(),closed=false;
  return {id,append(blob){if(closed)return Promise.reject(Error('QA reference closed'));if(!blob?.size)return chain;const part=sequence++;chain=chain.then(()=>put(dir,id+'-'+String(part).padStart(8,'0')+'.part',blob));return chain;},async finish(){closed=true;await chain;await put(dir,id+'.json',JSON.stringify({...meta,state:'complete',stopped:Date.now(),parts:sequence}));},flush:()=>chain};
 }
 function checkpoint(run,data){if(!Number.isSafeInteger(run))return Promise.reject(Error('Invalid QA run'));const text=JSON.stringify(data);reports=reports.then(async()=>put(await directory(),'run-'+run+'.json',text));return reports;}
 async function list(){const dir=await directory(),entries=[];for await(const[name,handle]of dir.entries())if(/^[a-f0-9-]{36}\.json$/.test(name)){const meta=JSON.parse(await(await handle.getFile()).text());if(!valid(meta.id))throw Error('Invalid stored QA ID');entries.push(meta);}return entries.sort((a,b)=>b.started-a.started);}
 async function recover(id){if(!valid(id))throw Error('Invalid QA reference ID');const dir=await directory(),meta=JSON.parse(await(await(await dir.getFileHandle(id+'.json')).getFile()).text()),parts=[];
  for await(const[name,handle]of dir.entries())if(name.startsWith(id+'-')&&/^[a-f0-9-]{36}-\d{8}\.part$/.test(name))parts.push({sequence:Number(name.slice(37,45)),blob:await handle.getFile()});
  parts.sort((a,b)=>a.sequence-b.sequence);if(parts.some((p,i)=>p.sequence!==i))throw Error('QA reference chunk gap');
  const blob=new Blob(parts.map(p=>p.blob),{type:meta.mime});return{...meta,bytes:blob.size,parts:parts.length,blob,complete:meta.state==='complete'&&meta.parts===parts.length};
 }
 async function report(run){const dir=await directory();return JSON.parse(await(await(await dir.getFileHandle('run-'+run+'.json')).getFile()).text());}
 return {start,list,recover,checkpoint,report};
}
