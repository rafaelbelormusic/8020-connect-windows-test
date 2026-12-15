export const LEAN_OMITTED=['recoveredTimelines','activity.retained','timeline.packetSamples'];
export function audioReportExport({history,snapshot,download,onState=()=>{},onError=()=>{}}){
 let pending=null;
 const save=function save(){
  if(pending)return pending;
  pending=Promise.resolve().then(async()=>{
   onState('preparing');
   try{const recoveredTimelines=await history();const current=await snapshot();await download({...current,recoveredTimelines});onState('requested');return{requested:true};}
   catch(error){onError(error);return{requested:false};}
  }).finally(()=>{pending=null;});return pending;
 };
 // Same content as the manual report.
 save.build=async()=>{const recoveredTimelines=await history();return {...await snapshot(),recoveredTimelines};};
 // Automatic per-call saving (every 5 minutes during the lesson): the manual report without what was
 // ~70 % of its size (lesson 5.12.2026: 49.8 MB → 14.0 MB) and is only needed for deep analysis:
 // older runs and the activity journal copy from IndexedDB (never read here, which also spares the
 // memory peak of reading them) and the 6-minute packet ranges. The manual export keeps all of it.
 save.lean=async()=>({...await snapshot({lean:true}),omitted:LEAN_OMITTED});
 return save;
}
export function mountAudioReportMenu({native,save,onError=()=>{},events=globalThis}){
 if(!native?.onAudioReport||!native?.audioReportReady)return()=>{};
 let disposed=false;
 const failure=error=>{if(!disposed)onError(error);};
 const ready=()=>{if(disposed)return;try{void Promise.resolve(native.audioReportReady()).catch(failure);}catch(error){failure(error);}};
 const unsubscribe=native.onAudioReport(()=>{if(!disposed)void Promise.resolve().then(save).catch(failure);});
 const show=event=>{if(event.persisted)ready();},hide=event=>{if(!event.persisted)dispose();};
 const dispose=()=>{if(disposed)return;disposed=true;unsubscribe?.();events.removeEventListener?.('pageshow',show);events.removeEventListener?.('pagehide',hide);};
 events.addEventListener?.('pageshow',show);events.addEventListener?.('pagehide',hide);ready();return dispose;
}
