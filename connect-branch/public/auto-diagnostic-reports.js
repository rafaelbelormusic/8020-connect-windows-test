// Every call in the desktop app keeps an audio and an image test report on disk,
// refreshed during the call and once more when it ends. Browsers without the
// desktop bridge are left untouched (no unrequested downloads).
const VIDEO_KEYS=['videoSend','videoReceive','connection'];

export function videoReportFrom(audio,{run,savedAt}={}){
 const samples=(audio?.timeline?.samples??[]).map(sample=>({
  atMs:sample.atMs??null,
  peers:(sample.peers??[]).map(peer=>Object.fromEntries(VIDEO_KEYS.filter(key=>peer[key]!==undefined).map(key=>[key,peer[key]]))).filter(peer=>peer.videoSend||peer.videoReceive),
 })).filter(sample=>sample.peers.length);
 return {
  version:1,kind:'video',run:run??null,savedAt:savedAt??null,
  scope:'Lokaler numerischer Bildbericht: Auflösung, Bildrate, Begrenzungsgrund, Verbindungsstatus. Keine Bildinhalte, Namen, Adressen oder Zugangsdaten.',
  videoLinks:audio?.videoLinks??null,
  samples,
 };
}

export function autoDiagnosticReports({native,run,build,active,intervalMs=5*60*1000,firstMs=60*1000,checkMs=10*1000,finishMs=4000,schedule=(fn,ms)=>setInterval(fn,ms),now=()=>new Date(),clock=()=>Date.now(),onError=()=>{}}){
 if(typeof native?.saveDiagnosticReport!=='function'||typeof run!=='string'||run.length<8)return {supported:false,flush:async()=>({saved:false}),finish:async()=>({saved:false}),key:()=>null};
 // One key per call: the same page can host several calls one after another.
 let segment=1,busy=null,sawCall=false,dirty=false,last=clock();
 const key=()=>`${run.slice(0,8)}-${segment}`;
 async function write(id){
  const savedAt=now().toISOString();
  const audio={...await build(),kind:'audio',run:id,savedAt};
  await native.saveDiagnosticReport('audio',id,JSON.stringify(audio));
  await native.saveDiagnosticReport('video',id,JSON.stringify(videoReportFrom(audio,{run:id,savedAt})));
  dirty=false;last=clock();
  return {saved:true};
 }
 function flush(){
  if(!sawCall)return Promise.resolve({saved:false});
  if(busy)return busy;
  busy=write(key()).catch(error=>{onError(error);return {saved:false};}).finally(()=>{busy=null;});
  return busy;
 }
 function tick(){
  if(active()){if(!sawCall)last=clock()-intervalMs+firstMs;sawCall=true;dirty=true;}
  if(sawCall&&dirty&&clock()-last>=intervalMs)void flush();
 }
 schedule(tick,checkMs);
 return {
  supported:true,flush,key,tick,
  // Call ended: write the final state, then start a new file pair for a later call.
  // Leaving never waits longer than finishMs for the disk write.
  async finish(){if(active())dirty=true;const pending=flush();const result=await Promise.race([pending,new Promise(resolve=>setTimeout(()=>resolve({saved:false,timedOut:true}),finishMs))]);if(sawCall){segment++;sawCall=false;dirty=false;last=clock();}return result;},
 };
}
