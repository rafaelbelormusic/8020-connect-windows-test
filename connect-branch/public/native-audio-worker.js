import {NativeAudioInputs,nativeInputFor} from './native-audio-input.js';
// Reuse the same validated clock, freshness, metering and bounded pump as the
// compatibility path. Only the owning execution thread and transport differ.
let opened,port,timer,pendingSnapshot=false,lastIssue=null,started=false;
const fault=error=>{clearInterval(timer);opened?.cleanup();self.postMessage({type:'fault',message:error?.message??String(error)});};
self.onmessage=async({data})=>{
 if(data?.type==='snapshot-ack'){pendingSnapshot=false;return;}
 if(data?.type!=='init'||started)return;started=true;
 try{
  const {id,device,channel,format,writable}=data;port=data.port;
  const bridge={nativeAudioStart:async()=>({id,format}),nativeAudioActivate:async()=>{},nativeAudioStop:async()=>port.postMessage({type:'stop'}),nativeAudioAck:(_id,delivery)=>port.postMessage({type:'ack',delivery}),onNativeAudio:callback=>{port.onmessage=event=>callback(event.data);port.start();return()=>{port.onmessage=null;};}};
  const inputs=new NativeAudioInputs({bridge,gapConcealment:data.gapConcealment===true,runtime:{AudioData,MediaStreamTrackGenerator:function(){return{writable,stop(){}};},MediaStream:class{constructor(tracks){this.tracks=tracks;}getTracks(){return this.tracks;}getAudioTracks(){return this.tracks;}}}});
  inputs.catalog.set(device.id,device);opened=await inputs.open(device.id,{channel});
  const info=nativeInputFor(opened.stream);info.onFault(fault);info.onIssue(value=>{lastIssue=value;});
  timer=setInterval(()=>{if(pendingSnapshot)return;pendingSnapshot=true;const issue=lastIssue;lastIssue=null;self.postMessage({type:'snapshot',at:performance.timeOrigin+performance.now(),stats:info.stats,meter:info.takeMeter(),issue});},100);
  self.postMessage({type:'ready'});
 }catch(error){fault(error);}
};
