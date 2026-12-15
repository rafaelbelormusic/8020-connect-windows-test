import {createPeakGuard,disposePeakGuard} from './peak-guard.js';
import {recordingSpeechSource} from './native-recording-input.js';

export function openBrowserLobbyAudio({context,route,entries,send,onError,runtime=globalThis}){
 const output=context.createMediaStreamDestination(),guard=createPeakGuard(context,{stereo:true,ceiling:1,intersample:true,autoRelease:true});
 guard.connect(output);
 const track=output.stream.getAudioTracks()[0],nodes=new Map();
 let reader,timer,closed=false;
 const remove=key=>{
  const row=nodes.get(key);
  if(!row)return;
  nodes.delete(key);
  try{row.input.disconnect(row.gain);}catch{}
  try{row.gain.disconnect();}catch{}
  row.owned?.dispose();
 };
 const close=()=>{
  if(closed)return;
  closed=true;runtime.clearInterval(timer);
  for(const key of nodes.keys())remove(key);
  track.stop();void reader?.cancel().catch(()=>{});disposePeakGuard(guard);
 };
 const fail=error=>{if(!closed){close();onError(error);}};
 function refresh(){
  const current=new Map(entries().map(row=>[row.key,row]));
  for(const [key,row] of nodes){
   const next=current.get(key);
   if(!next||next.node!==row.node||next.stream!==row.stream)remove(key);
  }
  for(const [key,value] of current){
   let row=nodes.get(key);
   if(!row){
    const owned=value.stream?recordingSpeechSource(context,value.stream,fail):null;
    const input=value.node??owned?.node;
    if(!input||input.context!==context){owned?.dispose();continue;}
    const gain=context.createGain();
    gain.gain.value=0;
    row={node:value.node,stream:value.stream,input,gain,owned,gainValue:0};
    nodes.set(key,row);
    input.connect(gain).connect(guard);
   }
   if(row.gainValue!==value.gain){
    row.gainValue=value.gain;
    row.gain.gain.setValueAtTime(value.gain,context.currentTime);
   }
  }
 }
 async function capture(){
  try{
   while(!closed){
    const {done,value}=await reader.read();
    if(done)break;
    try{
     if(closed)break;
     const {numberOfFrames:frames,numberOfChannels:channels,sampleRate:rate,timestamp}=value;
     if(![1,2].includes(channels)||frames<1||frames>2048)continue;
     const samples=new Float32Array(frames*channels);
     for(let c=0;c<channels;c++)value.copyTo(samples.subarray(c*frames,(c+1)*frames),{format:'f32-planar',planeIndex:c});
     send({route,frames,channels,rate,timestamp,samples});
    }finally{value.close();}
   }
  }catch(error){fail(error);}finally{reader.releaseLock();}
 }
 try{
  reader=new runtime.MediaStreamTrackProcessor({track,maxBufferSize:4}).readable.getReader();
  refresh();
  const update=()=>{if(!closed)try{refresh();}catch(error){fail(error);}};
  timer=runtime.setInterval(update,80);
  void capture();
  return {close,update};
 }catch(error){close();throw error;}
}
