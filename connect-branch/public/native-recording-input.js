import{nativeInputFor}from'./native-audio-input.js';

// This branch belongs only to the recording graph. Native hardware still owns
// live playback; avoid Chromium's additional MediaStreamSource clock correction.
export function recordingSpeechSource(context,stream,onFault,{runtime=globalThis,nativeInfo=nativeInputFor}={}){
 if(!nativeInfo(stream)?.nativeReceiveSession)return{node:context.createMediaStreamSource(stream),dispose(){}};
 if(typeof runtime.MediaStreamTrackProcessor!=='function'||typeof runtime.Worker!=='function')throw Error('Nativer Aufnahmeabzweig ist nicht verfügbar.');
 let node,worker,track,disposed=false,lastStats={};
 const dispose=()=>{if(disposed)return;disposed=true;try{track?.stop();}catch{}try{worker?.terminate();}catch{}try{node?.port.postMessage({dispose:true});node?.disconnect();}catch{}};
 const fail=()=>{if(disposed)return;dispose();onFault(Error('Audioübergabe an die Aufnahme wurde unterbrochen.'));};
 try{
  node=new runtime.AudioWorkletNode(context,'pcm-playback',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2]});
  worker=new runtime.Worker(new URL('./native-recording-worker.js',import.meta.url),{type:'module',name:'8020 Aufnahmeaudio'});
  const original=stream.getAudioTracks().find(t=>t.readyState==='live');if(!original)throw Error('Native Aufnahmespur wurde beendet.');
  track=original.clone();const reader=new runtime.MediaStreamTrackProcessor({track,maxBufferSize:64}),channel=new runtime.MessageChannel();
  node.port.postMessage({bind:channel.port1},[channel.port1]);node.onprocessorerror=fail;
  worker.onmessage=({data})=>{if(data?.type==='stats'&&data.metrics){lastStats={...data.metrics};return;}if(data?.type==='ended'&&original.readyState!=='live'){dispose();return;}if(data?.type==='fault'||data?.type==='ended')fail();};worker.onerror=fail;worker.onmessageerror=fail;
  worker.postMessage({readable:reader.readable,port:channel.port2},[reader.readable,channel.port2]);
  return{node,dispose,get diagnostics(){return{...lastStats};}};
 }catch(error){dispose();throw error;}
}
