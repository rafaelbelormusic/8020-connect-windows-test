import{setControlIcon}from'./control-icons.js';
export class RecordingHistoryLifecycle{
 constructor({post,onError=()=>{},changed=()=>{},finalized=async()=>{},uuid=()=>crypto.randomUUID()}){Object.assign(this,{post,onError,changed,finalized,uuid});this.intent=null;this.pending=Promise.resolve();}
 async begin(access,{fileName,mime}){if(this.intent)throw Error('Eine Aufnahme wird bereits vorbereitet.');const intent={access:{...access},id:this.uuid(),fileName,mime};this.intent=intent;try{const result=await this.post(intent.access,{action:'start',id:intent.id,fileName,mime});if(result?.id!==intent.id||result.state!=='recording'||!Number.isSafeInteger(result.seq)||typeof result.lesson!=='string'||!Number.isSafeInteger(result.created))throw Error('Aufnahmeeintrag nicht bestätigt.');intent.context={room:access.room,recordingId:intent.id,lesson:result.lesson,seq:result.seq,created:result.created};return intent.context;}catch(error){if(this.intent===intent)void this.finish({bytes:0,state:'interrupted'});throw error;}}
 finish({bytes=0,state='interrupted',durationMs}={}){const intent=this.intent;if(!intent)return this.pending;this.intent=null;const action=async()=>{try{const result=await this.post(intent.access,{action:'finish',id:intent.id,bytes:Number.isSafeInteger(bytes)&&bytes>=0?bytes:0,state,...(Number.isFinite(durationMs)&&durationMs>=0?{durationMs:Math.round(durationMs)}:{})});if(result?.id!==intent.id||result.state!==state)throw Error('Aufnahmeabschluss im Raumindex nicht bestätigt.');await this.finalized(intent,result);this.changed();}catch(error){this.onError(error);}};this.pending=this.pending.then(action,action);return this.pending;}
 settle(){return this.pending;}
}
export function mergeRoomRecordings(remote,locals,{host=false}={}){
 const entries=new Map((remote.entries??[]).map(entry=>[entry.id,{...entry,local:null}]));for(const local of locals){const context=local.context;if(context?.recordingId&&(remote.deleted??[]).includes(context.recordingId))continue;if(!context){if(local.bytes>0&&local.available!==false)entries.set('legacy:'+local.id,{id:'legacy:'+local.id,name:'Du',created:local.startedAt??local.created,fileName:local.name,mime:local.mime,state:local.state,bytes:local.bytes,durationMs:local.durationMs,durationApproximate:local.durationApproximate,local});continue;}if(!context?.recordingId||local.bytes<=0||context.seq<=(remote.clearedBefore??0)||!host&&context.lesson!==remote.lesson)continue;const old=entries.get(context.recordingId);entries.set(context.recordingId,{...(old??{id:context.recordingId,name:'Du',created:context.created??local.startedAt??local.created,seq:context.seq}),state:local.state,bytes:local.bytes,durationMs:local.durationMs??old?.durationMs,durationApproximate:local.durationApproximate??false,fileName:local.name,mime:local.mime,local});}return[...entries.values()].sort((a,b)=>(Number(b.created)||0)-(Number(a.created)||0)||(b.seq??0)-(a.seq??0));
}
export function mountRoomRecordingHistory({root,current,read,local,open,clear,removeRecording=null,restoreRecording=null,shareRecording=null,canShare=entry=>!entry.id.startsWith('legacy:'),copyLink=null,downloadShared=null,openShared=null,exportMp4=null,nativeDownload=false,subscribeMp4Download=null,transferState=()=>null,canRemove=entry=>current()?.role==='host'||!!entry.local,trashLocal=async()=>{},allowed=()=>true,document:doc=globalThis.document,events=globalThis.window}){
 const make=(tag,icon,label)=>{const node=doc.createElement(tag);if(icon){node.type='button';node.className='secondary icon-control';setControlIcon(node,icon,label);}return node;};const actions=make('div'),remove=make('button','trash','Alle Aufnahmen löschen'),confirmation=make('span'),yes=make('button','check','Liste leeren bestätigen'),no=make('button','close','Abbrechen'),list=make('div'),more=make('button','plus','Ältere Aufnahmen'),status=make('p');actions.className='recording-history-actions';list.className='recording-history-list';status.id='record-history-status';status.setAttribute('role','status');confirmation.textContent='Alle löschen?';confirmation.append(yes,no);confirmation.hidden=true;actions.append(remove,confirmation);const undo=make('button','refresh','Löschen rückgängig machen');undo.hidden=true;root.append(actions,list,more,status,undo);let lastRemoved=null;undo.onclick=async()=>{if(busy||!lastRemoved||!restoreRecording)return;busy=true;try{await restoreRecording(lastRemoved);lastRemoved=null;undo.hidden=true;await refresh();}catch(error){status.textContent=error.message;}finally{busy=false;draw();}};let pendingDeletion=null,epoch=0,busy=false,cache=null,scope='',localEntries=[],page=null,allRows=[];const transferRows=new Map(),copied=new Map();
 const length=entry=>{const exact=Number.isFinite(entry.durationMs)&&entry.durationMs>=0,estimated=Number.isFinite(entry.updated)&&Number.isFinite(entry.created)&&entry.updated>entry.created,ms=exact?entry.durationMs:estimated?entry.updated-entry.created:null;if(ms===null)return '—';const seconds=Math.round(ms/1000),h=Math.floor(seconds/3600),m=Math.floor(seconds%3600/60),s=String(seconds%60).padStart(2,'0');return(entry.durationApproximate||!exact?'≈ ':'')+(h?h+':'+String(m).padStart(2,'0'):m)+':'+s;};
 const key=access=>access?access.room+':'+access.id:'';
 let mp4Export=null;
 function discardMp4(immediate=false){
  const job=mp4Export;
  if(!job)return;
  mp4Export=null;job.controller.abort();clearTimeout(job.expiry);clearTimeout(job.saveTimer);
  if(job.url){
   const dispose=()=>{URL.revokeObjectURL(job.url);void job.artifact.dispose();};
   if(job.downloaded&&!immediate)setTimeout(dispose,30000);else dispose();
  }
 }
 subscribeMp4Download?.(receipt=>{
  const job=mp4Export;
  if(!job?.saving||receipt.sourceUrl!==job.url)return;
  if(receipt.state==='started'){
   if(job.nativeId)return;
   job.nativeId=receipt.id;clearTimeout(job.saveTimer);
   status.textContent='MP4 wird gespeichert …';
   return;
  }
  if(job.nativeId!==receipt.id&&(job.nativeId||receipt.state!=='failed'))return;
  if(receipt.state!=='completed'&&receipt.state!=='failed')return;
  job.saving=false;clearTimeout(job.saveTimer);
  status.textContent=receipt.state==='completed'&&receipt.verified&&receipt.bytes===job.artifact.blob.size?'✓ MP4 gespeichert':receipt.error??'MP4-Speichern nicht bestätigt.';
  draw();
 });
 async function prepareMp4(entry){
  discardMp4();
  const job={id:entry.id,scope:key(current()),controller:new AbortController()};
  const permitted=()=>mp4Export===job&&key(current())===job.scope&&allowed();
  mp4Export=job;status.textContent='MP4 wird erstellt …';draw();
  try{
   const artifact=await exportMp4(entry,{signal:job.controller.signal,allowed:permitted});
   if(!permitted()){await artifact.dispose();return;}
   job.artifact=artifact;job.url=URL.createObjectURL(artifact.blob);
   job.expiry=setTimeout(()=>{if(mp4Export===job){discardMp4();draw();}},600000);
   status.textContent='MP4 bereit';
  }catch(error){
   if(mp4Export===job&&!job.controller.signal.aborted)status.textContent=error.message;
  }finally{
   if(mp4Export===job&&!job.url)discardMp4();
   draw();
  }
 }

 function controls(){list.inert=busy;const access=current();remove.hidden=access?.role!=='host'||!allRows.length&&!cache?.entries?.length;remove.disabled=busy;more.hidden=!page?.more;more.disabled=busy;yes.disabled=no.disabled=busy;}
 function renderTransfers(){for(const[id,row]of transferRows){const state=transferState(id),pending=['queued','uploading'].includes(state?.state);row.progress.textContent=pending?(state.state==='queued'?'…':Math.round((state.uploaded??0)/Math.max(1,state.bytes??1)*100)+' %'):state?.state==='error'?'Nicht geteilt':state?.state==='cancelled'?'Pausiert':'';row.progress.title=state?.message??'';if(row.share)row.share.disabled=busy||pending||!allowed();}}
 function draw(){
  list.replaceChildren();transferRows.clear();
  for(const entry of allRows){
   const row=make('div'),label=make('span'),button=make('button','play','Aufnahme öffnen: '+entry.fileName),progress=make('span'),localReady=!!entry.local&&entry.local.available!==false;
   row.className='recording-history-row';progress.className='recording-share-progress';const at=new Date(entry.created);
   label.textContent=(Number.isFinite(at.getTime())?at.toLocaleString('de-DE',{dateStyle:'short',timeStyle:'short'}):entry.fileName)+' · '+entry.name+' · '+(entry.state==='recording'?'●':entry.state==='interrupted'?'◧ ':'')+(entry.state==='recording'?'':entry.bytes>0?Math.ceil(entry.bytes/1024/1024)+' MB':entry.state==='interrupted'?'unterbrochen':'0 MB')+' · '+length(entry);label.title=entry.fileName;
   button.disabled=busy||!allowed()||!(localReady||entry.shared&&openShared);
   button.onclick=async()=>{if(busy||!allowed()||!(localReady||entry.shared&&openShared))return;busy=true;status.textContent='…';controls();button.disabled=true;try{if(localReady)await open(entry.local);else await openShared(entry);status.textContent='✓';}catch(error){status.textContent=error.message;}finally{busy=false;draw();controls();}};
   row.append(label,button);let share;
   if(entry.shared){
    if(downloadShared){const download=make('button','download','Aufnahme herunterladen: '+entry.fileName);download.disabled=busy||!allowed();download.onclick=async()=>{if(busy||!allowed())return;try{if(await downloadShared(entry)!==false)status.textContent='Download angefordert';}catch(error){status.textContent=error.message;}};row.append(download);}
    if(copyLink){const copy=make('button',copied.get(entry.id)>Date.now()?'check':'copy','Aufnahmelink kopieren: '+entry.fileName);copy.disabled=busy||!allowed();copy.onclick=async()=>{if(busy||!allowed())return;copy.disabled=true;try{await copyLink(entry);copied.set(entry.id,Date.now()+3000);setControlIcon(copy,'check','Aufnahmelink kopiert');setTimeout(()=>{copied.delete(entry.id);setControlIcon(copy,'copy','Aufnahmelink kopieren: '+entry.fileName);},3000);}catch(error){status.textContent=error.message;}finally{copy.disabled=!allowed();}};row.append(copy);}
   }else if(localReady&&shareRecording&&canShare(entry)){share=make('button','upload','Aufnahme bereitstellen: '+entry.fileName);share.onclick=()=>{if(busy||!allowed())return;void Promise.resolve(shareRecording(entry)).catch(error=>{status.textContent=error.message;});};row.append(share);}
   if(exportMp4&&/\.webm$/i.test(entry.fileName)&&(localReady||entry.shared)){
    const job=mp4Export?.id===entry.id?mp4Export:null;
    const control=make('button',job?.url?'download':'refresh',job?.url?'MP4 speichern: '+entry.fileName:'Als MP4 exportieren: '+entry.fileName);
    control.disabled=busy||!allowed()||!!mp4Export&&!mp4Export.url||!!job?.saving;
    control.onclick=()=>{
     if(busy||!allowed()||control.disabled)return;
     if(!job?.url){void prepareMp4(entry);return;}
     if(mp4Export!==job||key(current())!==job.scope)return;
     const link=doc.createElement('a');
     link.href=job.url;link.download=entry.fileName.replace(/\.webm$/i,'.mp4');
     if(!nativeDownload){link.target='_blank';link.rel='noopener';}
     link.hidden=true;root.append(link);
     if(subscribeMp4Download){
      job.saving=true;job.nativeId=null;control.disabled=true;
      job.saveTimer=setTimeout(()=>{
       if(mp4Export!==job||job.nativeId)return;
       job.saving=false;status.textContent='MP4-Speichern nicht bestätigt.';draw();
      },8000);
     }
     try{link.click();job.downloaded=true;status.textContent='MP4-Download angefordert';}finally{link.remove();}
    };
    row.append(control);
   }
   row.append(progress);transferRows.set(entry.id,{share,progress});
   if(removeRecording&&canRemove(entry)){
    const trash=make('button','trash','Aufnahme löschen: '+entry.fileName);trash.disabled=busy||!allowed();trash.onclick=()=>{if(!allowed())return;pendingDeletion=pendingDeletion===entry.id?null:entry.id;draw();};row.append(trash);
    if(pendingDeletion===entry.id){const confirm=make('button','check','Löschen bestätigen'),cancel=make('button','close','Löschen abbrechen');confirm.onclick=async()=>{if(busy||!allowed()||!canRemove(entry))return;busy=true;controls();try{await removeRecording(entry);pendingDeletion=null;await refresh();status.textContent='✓ Gelöscht';if(restoreRecording&&entry.local&&!entry.local.native){lastRemoved=entry;undo.hidden=false;}}catch(error){status.textContent=error.message;}finally{busy=false;draw();}};cancel.onclick=()=>{pendingDeletion=null;draw();};row.append(confirm,cancel);}
   }
   list.append(row);
  }
  root.hidden=!allRows.length&&!status.textContent&&!(current()?.role==='host'&&cache?.entries?.length);controls();renderTransfers();
 }
 async function refresh({older=false}={}){const access=current(),next=key(access),serial=++epoch;if(!next){discardMp4();root.hidden=true;return;}if(next!==scope){discardMp4();scope=next;cache=null;page=null;localEntries=[];allRows=[];confirmation.hidden=true;status.textContent='';}let error=null;const results=await Promise.allSettled([read(access,older?page?.before:undefined),local(access)]);if(serial!==epoch||key(current())!==next)return;if(results[0].status==='fulfilled'){const value=results[0].value;if(!Array.isArray(value?.entries)||typeof value.lesson!=='string')error=Error('Aufnahmeindex nicht bestätigt.');else{cache={...value,entries:older?[...(cache?.entries??[]),...value.entries]:value.entries};page=value;}}else error=results[0].reason;if(results[1].status==='fulfilled')localEntries=results[1].value;else error??=results[1].reason;const remote=cache??{entries:[],lesson:null};for(const entry of localEntries){if(entry.available!==false&&entry.context?.recordingId&&(remote.deleted??[]).includes(entry.context.recordingId))try{await trashLocal(entry);}catch(failure){error??=failure;}}if(serial!==epoch||key(current())!==next)return;allRows=mergeRoomRecordings(remote,localEntries,{host:access.role==='host'}).filter(entry=>entry.bytes>0&&(entry.local&&entry.local.available!==false||entry.shared&&openShared));status.textContent=error?'Raumliste nicht synchronisiert: '+error.message:'';draw();return !error;}
 remove.onclick=()=>{if(!busy&&current()?.role==='host')confirmation.hidden=!confirmation.hidden;};no.onclick=()=>{confirmation.hidden=true;};yes.onclick=async()=>{if(busy||current()?.role!=='host')return;const access=current(),next=key(access);busy=true;status.textContent='…';controls();try{const result=await clear(access);if(result?.cleared!==true&&result?.deleted!==true)throw Error('Leeren der Liste nicht bestätigt.');if(key(current())!==next)return;confirmation.hidden=true;for(const entry of localEntries.filter(entry=>!entry.context))await trashLocal(entry);const verified=await refresh();if(verified)status.textContent='✓ Gelöscht';root.hidden=false;}catch(error){status.textContent=error.message;}finally{busy=false;draw();controls();}};more.onclick=()=>{if(!busy&&page?.more)void refresh({older:true});};events?.addEventListener?.('focus',()=>void refresh());events?.addEventListener?.('pagehide',()=>discardMp4(true));root.hidden=true;controls();return{refresh,render:draw,renderTransfers};
}
