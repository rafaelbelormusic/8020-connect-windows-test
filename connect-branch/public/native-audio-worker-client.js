import{nativeAudioFaultCode}from'./native-audio-fault.js';
// Keep the MediaStreamTrack in the page but transfer its optimized writable
// sink and the native delivery port to a dedicated worker exactly once.
export async function openNativeAudioWorker({device,deviceId,channel,nativeOpus=false,network=null,gapConcealment=false,bridge,runtime,now,attach}){
 let track,worker,id,port,timer,offFault,disposed=false,fault=null,stats=null,lastMeterAt=-Infinity,meterPeak=0,meterRms=0;
 const faults=new Set(),issues=new Set();let resolvePort,rejectPort,resolveReady,rejectReady;
 const portReady=new Promise((resolve,reject)=>{resolvePort=resolve;rejectPort=reject;});
 const workerReady=new Promise((resolve,reject)=>{resolveReady=resolve;rejectReady=reject;});
 // Both may fail before their individual await is reached.
 void portReady.catch(()=>{});void workerReady.catch(()=>{});
 const cleanup=()=>{
  if(disposed)return;disposed=true;clearTimeout(timer);runtime.removeEventListener('message',receivePort);offFault?.();
  try{port?.close();}catch{}try{worker?.terminate();}catch{}try{track?.stop();}catch{}
  if(id)void Promise.resolve(bridge.nativeAudioStop(id)).catch(()=>{});
  faults.clear();issues.clear();
 };
 const fail=error=>{
  if(disposed)return;fault=error instanceof Error?error:Error(String(error));const callbacks=[...faults];
  rejectPort(fault);rejectReady(fault);cleanup();for(const callback of callbacks)try{callback(fault);}catch{}
 };
 const receivePort=event=>{
  if(event.source!==runtime||event.origin!==runtime.location.origin||event.data?.type!=='8020-native-audio-port'||event.data.id!==id)return;
  const received=event.ports?.[0];if(!received)return;if(port){received.close();return;}port=received;resolvePort(received);
 };
 try{
  track=new runtime.MediaStreamTrackGenerator({kind:'audio'});const stream=new runtime.MediaStream([track]);
  const info={deviceId,nativeId:device.id,name:device.name,channel,channelCount:device.channels,get fault(){return fault;},get stats(){return stats?{...stats,faultCode:nativeAudioFaultCode(fault),threaded:true}:{faultCode:nativeAudioFaultCode(fault),threaded:true,initialAbsoluteDelayKnown:false};},onFault(callback){if(fault){callback(fault);return()=>{};}faults.add(callback);return()=>faults.delete(callback);},onIssue(callback){issues.add(callback);return()=>issues.delete(callback);},takeMeter(){const current=!disposed&&now()-lastMeterAt<=250,peak=current?meterPeak:0,rms=current?meterRms:0;meterPeak=0;return{peak,rms,db:rms>0?20*Math.log10(rms):-Infinity,channelCount:device.channels};}};
  attach(stream,info);
  worker=new runtime.Worker(new URL('./native-audio-worker.js',import.meta.url),{type:'module',name:'8020 Audioeingang'});
  worker.onerror=event=>{event.preventDefault?.();fail(Error(event.message||'Audioverarbeitung wurde beendet.'));};
  worker.onmessageerror=()=>fail(Error('Audioverarbeitung liefert ungültige Daten.'));
  worker.onmessage=({data})=>{
   if(disposed)return;
   if(data?.type==='ready'){resolveReady();return;}
   if(data?.type==='fault'){fail(Error(data.message));return;}
   if(data?.type==='snapshot'){
    stats=data.stats;
    const age=Math.max(0,runtime.performance.timeOrigin+now()-data.at);lastMeterAt=now()-age;
    if(age<=250){meterPeak=Math.max(meterPeak,data.meter.peak);meterRms=data.meter.rms;}
    if(data.issue)for(const callback of issues)try{callback(data.issue);}catch{}
    worker.postMessage({type:'snapshot-ack'});
   }
  };
  runtime.addEventListener('message',receivePort);
  const opened=await bridge.nativeAudioStart({deviceId:device.id,channel,...(nativeOpus?{transport:'native-opus',localPcm:true,...(network!==null?{network}:{})}: {})});id=opened.id;info.format=opened.format;if(nativeOpus){if(opened.localPcm!==true)throw Error('Nativer Audioabzweig wurde nicht bestätigt.');Object.defineProperty(info,'nativeRtpSession',{value:opened});}
  if(disposed){void Promise.resolve(bridge.nativeAudioStop(id)).catch(()=>{});throw fault??Error('Audioquelle wurde beendet.');}
  offFault=bridge.onNativeAudio(value=>{if(value.id===id&&value.type==='fault')fail(Error(value.message));});
  timer=setTimeout(()=>fail(Error('Audioverarbeitung startet nicht rechtzeitig.')),7000);
  await bridge.nativeAudioPort(id);const received=await portReady;
  if(disposed)throw fault??Error('Audioquelle wurde beendet.');
  worker.postMessage({type:'init',id,device,channel,gapConcealment,format:opened.format,writable:track.writable,port:received},[track.writable,received]);
  await workerReady;if(disposed)throw fault??Error('Audioquelle wurde beendet.');
  await bridge.nativeAudioActivate(id);if(disposed)throw fault??Error('Audioquelle wurde beendet.');
  clearTimeout(timer);runtime.removeEventListener('message',receivePort);
  return{stream,cleanup,deviceId,selectedChannel:channel};
 }catch(error){cleanup();throw fault??error;}
}
