const processingKeys=['echoCancellation','noiseSuppression','autoGainControl','voiceIsolation'];
const browserRepairs=new WeakMap();
const unconfirmed=()=>Error('Ungefilterter Mikrofoneingang nicht bestätigt.');

export function browserProcessingRepair(track){
 const repair=track&&browserRepairs.get(track);
 return repair?{attempts:1,outcome:repair.outcome}:undefined;
}

export function noteBrowserProcessingReopen(track){
 browserRepairs.set(track,{outcome:'reopened'});
}

// Request actual capture processing, independently of codec and audio priority.
export const audioProcessingValue=value=>typeof value==='object'&&value!==null?(value.exact??value.ideal):value;
export const echoCancellationEnabled=value=>value===true||value==='all'||value==='remote-only';
const rawProcessing=supported=>Object.fromEntries(processingKeys.map(key=>[key,supported[key]===true?{exact:false}:false]));
export function captureAudioConstraints(deviceId,mode,supported={}){
 // Filtered mode uses the app's own reference after raw capture.
 return{deviceId:deviceId?{exact:deviceId}:undefined,...rawProcessing(supported),channelCount:{ideal:32}};
}

const processingIsRaw=(actual,supported)=>processingKeys.every(key=>
 actual[key]===false||(actual[key]===undefined&&supported[key]!==true)
);

function rawRepairConstraints(track,supported){
 // Applying constraints replaces the preceding set. Keep the selected device,
 // format and other preferences, and remove filter requests in advanced sets.
 const previous=track.getConstraints?.()??{};
 const result={...previous,...rawProcessing(supported)};
 if(previous.advanced)result.advanced=previous.advanced.map(set=>
  Object.fromEntries(Object.entries(set).filter(([key])=>!processingKeys.includes(key)))
 );
 return result;
}

async function repairBrowserProcessing(track,supported,timeout,state){
 let timer;
 const expired=Symbol('expired');
 try{
  await Promise.race([
   Promise.resolve().then(()=>track.applyConstraints(rawRepairConstraints(track,supported))),
   new Promise((_,reject)=>{timer=setTimeout(()=>reject(expired),timeout);})
  ]);
  if(track.readyState!=='live'){state.outcome='ended';return;}
  state.outcome=processingIsRaw(track.getSettings?.()??{},supported)?'applied':'unconfirmed';
 }catch(error){state.outcome=error===expired?'timeout':'failed';}
 finally{clearTimeout(timer);}
}

export async function confirmCaptureProcessing(track,mode,{supported={},repairTimeoutMs=1500}={}){
 if(!track||track.readyState!=='live')throw Error('Mikrofon ist nicht verfügbar.');
 let actual=track.getSettings?.()??{};
 if(processingIsRaw(actual,supported))return actual;
 if(typeof track.applyConstraints!=='function')throw unconfirmed();
 let state=browserRepairs.get(track);
 if(!state){
  if(!Number.isFinite(repairTimeoutMs)||repairTimeoutMs<1||repairTimeoutMs>5000)throw Error('Ungültige Audio-Prüfdauer.');
  state={outcome:'pending'};
  browserRepairs.set(track,state);
  state.finished=repairBrowserProcessing(track,supported,repairTimeoutMs,state);
 }
 await state.finished;
 if(track.readyState!=='live')throw Error('Mikrofon ist nicht verfügbar.');
 if(state.outcome!=='applied')throw unconfirmed();
 actual=track.getSettings?.()??{};
 if(!processingIsRaw(actual,supported))throw unconfirmed();
 return actual;
}
