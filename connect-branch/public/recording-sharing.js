const validId=id=>typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id);
const capability=value=>typeof value==='string'&&/^[a-f0-9]{48}$/.test(value);
export function localRecordingSource(entry,{native,loadBrowser,fetch:request=globalThis.fetch}={}){
 return async(offset,signal)=>{
  if(!Number.isSafeInteger(entry?.bytes)||entry.bytes<=0||!Number.isSafeInteger(offset)||offset<0||offset>=entry.bytes)throw Error('Lokale Aufnahmegröße nicht bestätigt.');
  signal?.throwIfAborted();
  if(entry.blob){if(entry.blob.size!==entry.bytes)throw Error('Lokale Aufnahmegröße stimmt nicht überein.');return entry.blob.slice(offset).stream();}
  if(entry.native){
   const grant=await (native?.uploadHistoryRecordingSource??native?.previewHistoryRecording)?.(entry.id);signal?.throwIfAborted();if(!/^connect-recording:\/\/[a-f0-9]{48}\/(?:upload)?$/.test(grant?.url??'')||grant.bytes!==entry.bytes)throw Error('Lokale Aufnahme nicht bestätigt.');
   // Open one streaming response. Later preview grants may change the app-local
   // capability, but an already verified file stream retains its open handle.
   const response=await request(grant.url,{headers:offset?{Range:'bytes='+offset+'-'}:{},signal});
   if(response.status!==(offset?206:200)||Number(response.headers.get('content-length'))!==entry.bytes-offset||offset&&response.headers.get('content-range')!=='bytes '+offset+'-'+(entry.bytes-1)+'/'+entry.bytes||!response.body){await response.body?.cancel();throw Error('Lokale Aufnahmedaten nicht vollständig verfügbar.');}return response.body;
  }
  const result=await loadBrowser?.(entry.id);signal?.throwIfAborted();if(!result?.blob||result.blob.size!==entry.bytes)throw Error('Browseraufnahme nicht verfügbar.');return result.blob.slice(offset).stream();
 };
}
export function recordingDownloadURL(entry,resolve,{inline=false}={}){
 if(typeof entry?.download!=='string'||!/^\/api\/recording-download\/[a-f0-9]{48}\/[^/?#]+$/.test(entry.download))throw Error('Aufnahmelink nicht bestätigt.');
 const url=new URL(resolve(entry.download));if(!['http:','https:'].includes(url.protocol))throw Error('Aufnahmelink nicht bestätigt.');if(inline)url.searchParams.set('inline','1');return url.href;
}

export class RecordingShareClient {
 constructor({resolve,fetch:request=globalThis.fetch,storage=globalThis.localStorage,onState=()=>{},chunkBytes=1024*1024}){Object.assign(this,{resolve,request:(...args)=>request(...args),storage,onState,chunkBytes});this.jobs=new Map();this.queue=Promise.resolve();this.storageKey='8020.recording-author-access.v1';this.ephemeral=Object.create(null);}
 keys(){try{return{...JSON.parse(this.storage?.getItem(this.storageKey)??'{}'),...this.ephemeral};}catch{return{...this.ephemeral};}}
 remember(id,key){if(!validId(id)||!capability(key))throw Error('Aufnahmezugang nicht bestätigt.');this.ephemeral[id]=key;const keys=this.keys();try{this.storage?.setItem(this.storageKey,JSON.stringify(keys));}catch{}}
 authorization(access,id){const saved=this.keys()[id];if(capability(saved))return'Recording '+saved;if(access?.ownerKey)return'Owner '+access.ownerKey;if(access?.token)return'Bearer '+access.token;throw Error('Kein Aufnahmezugang verfügbar.');}
 async post(route,input,authorization,signal){const response=await this.request(this.resolve(route),{method:'POST',headers:{'Content-Type':'application/json',Authorization:authorization},body:JSON.stringify(input),signal,priority:'low'});let value;try{value=await response.json();}catch{throw Error('Aufnahmespeicher antwortet nicht.');}if(!response.ok)throw Error(value.error??'Aufnahmeübertragung nicht bestätigt.');return value;}
 async prepare(access,id,signal){if(!validId(id))throw Error('Ungültige Aufnahme.');let value;try{value=await this.post('/api/recording-file-access',{id},this.authorization(access,id),signal);}catch(error){if(!this.keys()[id]||!access?.ownerKey&&!access?.token)throw error;const authorization=access.ownerKey?'Owner '+access.ownerKey:'Bearer '+access.token;value=await this.post('/api/recording-file-access',{id},authorization,signal);}
  if(value?.id!==id||!capability(value.uploadKey)||!Number.isSafeInteger(value.bytes)||value.bytes<=0||!Number.isSafeInteger(value.uploaded)||value.uploaded<0||value.uploaded>value.bytes||!Number.isSafeInteger(value.chunkBytes)||value.chunkBytes<1)throw Error('Aufnahmeübertragung nicht bestätigt.');this.remember(id,value.uploadKey);return value;
 }
 share(access,id,{bytes,source}){
  if(this.jobs.has(id))return this.jobs.get(id).promise;
  const controller=new AbortController(),job={room:access?.room,controller,promise:null};
  const task=async()=>{
   const signal=controller.signal;let reader;
   try{
    signal.throwIfAborted();const prepared=await this.prepare(access,id,signal);if(prepared.bytes!==bytes)throw Error('Aufnahmegröße stimmt nicht überein.');
    if(prepared.shared){const{uploadKey,...publicReceipt}=prepared;this.onState(id,{state:'ready',uploaded:bytes,bytes,...publicReceipt});return publicReceipt;}
    let offset=prepared.uploaded;this.onState(id,{state:'uploading',uploaded:offset,bytes});
    if(offset<bytes){const input=await source(offset,signal);reader=input.getReader();job.reader=reader;let carry=null,at=0;
     while(offset<bytes){signal.throwIfAborted();const size=Math.min(this.chunkBytes,prepared.chunkBytes,bytes-offset),buffer=new Uint8Array(size);let filled=0;
      while(filled<size){if(!carry||at===carry.byteLength){const next=await reader.read();if(next.done)throw Error('Lokale Aufnahme ist unvollständig.');carry=next.value;at=0;if(!(carry instanceof Uint8Array))throw Error('Lokale Aufnahme liefert ungültige Daten.');}const count=Math.min(size-filled,carry.byteLength-at);buffer.set(carry.subarray(at,at+count),filled);filled+=count;at+=count;}
      let receipt,error;
      for(let attempt=0;attempt<2;attempt++){let response;try{response=await this.request(this.resolve('/api/recording-files/'+id),{method:'POST',headers:{'Content-Type':'application/octet-stream',Authorization:'Recording '+prepared.uploadKey,'X-File-Size':String(bytes),'X-File-Offset':String(offset),'X-File-Chunk':String(size)},body:buffer,signal,priority:'low'});const value=await response.json();if(!response.ok)throw Error(value.error??'Aufnahmeabschnitt nicht bestätigt.');if(value.id!==id||value.uploaded!==offset+size||value.bytes!==bytes)throw Error('Aufnahmeabschnitt nicht bestätigt.');receipt=value;break;}catch(failure){error=failure;if(signal.aborted||response?.status===507)throw failure;}}
      if(!receipt)throw error;offset+=size;this.onState(id,{state:'uploading',uploaded:offset,bytes});
     }
     if(carry&&at<carry.byteLength||!(await reader.read()).done)throw Error('Lokale Aufnahmegröße hat sich geändert.');
    }
    const result=await this.post('/api/recording-file-complete',{id},'Recording '+prepared.uploadKey,signal);if(result?.id!==id||result.shared!==true)throw Error('Gemeinsame Aufnahme nicht bestätigt.');recordingDownloadURL(result,this.resolve);this.onState(id,{state:'ready',uploaded:bytes,bytes,...result});return result;
   }catch(error){this.onState(id,{state:controller.signal.aborted?'cancelled':'error',message:controller.signal.aborted?'Übertragung pausiert.':error.message});throw error;}finally{await reader?.cancel().catch(()=>{});this.jobs.delete(id);}
  };
  job.promise=this.queue.then(task,task);this.queue=job.promise.catch(()=>{});this.jobs.set(id,job);this.onState(id,{state:'queued',uploaded:0,bytes});return job.promise;
 }
 async manage(access,id,action){this.cancel(id);const authorization=action==='restore'?(access?.ownerKey?'Owner '+access.ownerKey:access?.token?'Bearer '+access.token:null):this.authorization(access,id);if(!authorization)throw Error('Zum Wiederherstellen bitte dem Raum beitreten.');return this.post('/api/recording-file-manage',{id,action},authorization);}
 cancel(id){const job=this.jobs.get(id);job?.controller.abort();try{void job?.reader?.cancel().catch(()=>{});}catch{}}
 cancelRoom(room){for(const[id,job]of this.jobs)if(job.room===room)this.cancel(id);}
}

export function downloadSharedRecording(entry,{resolve,native=false,document:doc=globalThis.document}){
 const url=recordingDownloadURL(entry,resolve),link=doc.createElement('a');link.href=url;link.download=entry.fileName;link.addEventListener?.('click',event=>event.stopPropagation());
 // Desktop denies new windows. Same-origin attachment downloads stay in the
 // existing call; mobile browsers use a separate target so cancellation is safe.
 if(!native){link.target='_blank';link.rel='noopener';}
 link.hidden=true;(doc.getElementById?.('room-recording-history')??doc.body).append(link);try{link.click();}finally{link.remove();}return url;
}

export function sharedRecordingDownload(pending,receipt){
 if(receipt?.sourceUrl)return pending.get(receipt.sourceUrl)?{url:receipt.sourceUrl,...pending.get(receipt.sourceUrl)}:null;
 // Older signed apps report only filename and download id. Match a unique
 // pending filename; ambiguous concurrent exports never claim confirmation.
 const matches=[...pending].filter(([url])=>{try{return decodeURIComponent(new URL(url).pathname.split('/').at(-1))===receipt?.name;}catch{return false;}});
 return matches.length===1?{url:matches[0][0],...matches[0][1]}:null;
}

export function mountSharedRecordingDownloads({resolve,native,subscribe,status,request=downloadSharedRecording,schedule=setTimeout,cancel=clearTimeout}){
 const pending=new Map();
 function finish(url,transfer){
  if(transfer.timer!==null)cancel(transfer.timer);
  pending.delete(url);
 }
 subscribe?.(receipt=>{
  const match=sharedRecordingDownload(pending,receipt);
  if(!match||!receipt.id)return;
  const transfer=pending.get(match.url);
  if(receipt.state==='started'){
   if(transfer.nativeId)return;
   transfer.nativeId=receipt.id;
   if(transfer.timer!==null)cancel(transfer.timer);
   transfer.timer=null;
   status('Wird gespeichert …');
   return;
  }
  if(transfer.nativeId!==receipt.id){
   // The desktop can reject the destination before sending a start receipt.
   if(transfer.nativeId||receipt.state!=='failed')return;
  }
  if(receipt.state==='completed'){
   finish(match.url,transfer);
   status(receipt.verified&&receipt.bytes===transfer.bytes?'✓ Gespeichert':'Speichern nicht bestätigt.');
  }else if(receipt.state==='failed'){
   finish(match.url,transfer);
   status(receipt.error??'Download nicht bestätigt.');
  }else if(receipt.state==='progress'&&receipt.total>0){
   status(Math.round(100*receipt.bytes/receipt.total)+' %');
  }
 });
 return entry=>{
  const url=recordingDownloadURL(entry,resolve);
  if(pending.has(url))return false;
  if(subscribe){
   const transfer={bytes:entry.bytes,nativeId:null,timer:null};
   pending.set(url,transfer);
   transfer.timer=schedule(()=>{
    if(pending.get(url)!==transfer||transfer.nativeId)return;
    finish(url,transfer);
    status('Download nicht bestätigt.');
   },8000);
  }
  try{request(entry,{resolve,native});}
  catch(error){
   const transfer=pending.get(url);
   if(transfer)finish(url,transfer);
   throw error;
  }
  return true;
 };
}
