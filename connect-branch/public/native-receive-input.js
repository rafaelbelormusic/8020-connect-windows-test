import{NativeAudioInputs,nativeInputFor}from'./native-audio-input.js';
// Called only after the room receiver has authorized this peer/source epoch.
// Native output owns playback; this stream is for metering/mixing/recording.
export async function openNativeReceiveInput({bridge=globalThis.connectDesktop,runtime=globalThis,description,channels,source,epoch,name='Audio',network=null,outputDeviceId,outputChannel=null,qaExtendedReserve=false,current}={}){
 if(typeof current!=='function'||!current()||!/^[a-f0-9]{48}$/.test(source??'')||!/^[a-f0-9]{32}$/.test(epoch??''))throw Error('Audioquelle ist nicht mehr freigegeben.');
 const capabilities=await bridge?.capabilities?.();if(!current()||!capabilities?.nativeAudioReceive||!capabilities.nativeAudioWorker)throw Error('Nativer Empfang ist nicht verfügbar.');
 let stage='NATIVE_RECEIVE_START';
 let session,input,stopPromise,closing=false,lastMixAck=null,lastReceiveStats=null,statsRequest;
 const stop=id=>stopPromise??=Promise.resolve(bridge.nativeAudioStop(id));
 const close=async()=>{closing=true;input?.cleanup();if(session)return await stop(session.id);};
 try{
  session=await bridge.nativeAudioReceiveStart({description,channels,source,epoch,...(outputDeviceId===undefined?{}:{outputDeviceId,outputChannel}),...(network!==null?{network}:{})});
  stage='NATIVE_RECEIVE_OUTPUT';
  if(!current())throw Error('Audioquelle ist nicht mehr freigegeben.');
  if(outputDeviceId!==undefined&&(session.output?.id!==outputDeviceId||session.output.selection!==outputChannel))throw Error('Gewählter Audioausgang wurde nicht bestätigt.');
  stage='NATIVE_RECEIVE_FORMAT';
  const validReserve=[336,432].includes(session.reserveFrames)||
   (qaExtendedReserve===true&&outputDeviceId!==undefined&&session.output?.name==='Virtual 1-16 - 8020 Music School'&&session.output.channels===16&&[528,576].includes(session.reserveFrames));
  if(session.initialOutputEnabled!==false||session.localPcm!==true||!validReserve||session.mirrorStage!=='decoded-pre-local-mix'||session.format?.sampleRate!==48000||session.format.channels!==2||session.format.deviceChannels!==2)throw Error('Native Empfangsdaten passen nicht.');
  const device={id:'native-receive:'+session.id,name:String(name).slice(0,256),channels:2,sampleRate:48000,captureSupported:true};
  const inputs=new NativeAudioInputs({runtime,bridge:{...bridge,nativeAudioStart:async()=>session,nativeAudioStop:stop}});inputs.catalog.set(device.id,device);
  stage='NATIVE_RECEIVE_WORKER';
  input=await inputs.open(device.id,{channel:'stereo:0'});if(!current())throw Error('Audioquelle ist nicht mehr freigegeben.');
  const info=nativeInputFor(input.stream);Object.defineProperty(info,'nativeReceiveSession',{value:{id:session.id,source,epoch}});
  const currentCall=async call=>{if(closing||!current())throw Error('Audioquelle ist nicht mehr freigegeben.');const value=await call();if(closing||!current())throw Error('Audioquelle ist nicht mehr freigegeben.');return value;};
  return{stream:input.stream,notifications:session.notifications===true,notify:notification=>currentCall(async()=>{if(session.notifications!==true||!['arrival','chat'].includes(notification))throw Error('Nativer Hinweiston ist nicht verfügbar.');return bridge.nativeAudioReceiveControl(session.id,{notification});}),...(session.output?{output:session.output}:{}),...(session.outputReconfiguration===true?{setOutput:target=>currentCall(async()=>{
    if(!target||typeof target.id!=='string'||!Number.isInteger(target.channels)||target.channels<1)throw Error('Neuer nativer Audioausgang fehlt.');
    const ack=await bridge.nativeAudioReceiveControl(session.id,{outputDeviceId:target.id,outputChannel:target.selection??null});
    if(ack?.applied!==true||(ack.previousSettingsRestored!==true&&ack.previousSettingsRestoreSkipped!==true)||ack.output?.id!==target.id||ack.output.channels!==target.channels||ack.output.selection!==(target.selection??null)||ack.output.name!==target.name)throw Error('Neuer nativer Audioausgang wurde nicht bestätigt.');
    Object.assign(session.output,ack.output);if(session.outputHardware&&ack.outputHardware)Object.assign(session.outputHardware,ack.outputHardware);return ack;
   })}:{}),...(session.outputHardware?{outputHardware:session.outputHardware}:{}),description:session.description,id:session.id,reserveFrames:session.reserveFrames,mirrorStage:session.mirrorStage,quietQaOutput:session.quietQaOutput,onFault:callback=>info.onFault(callback),stats:()=>info.stats,meter:()=>info.takeMeter(),receiveStats:()=>statsRequest??=(currentCall(async()=>{lastReceiveStats=await bridge.nativeAudioReceiveStats(session.id);return lastReceiveStats;})).finally(()=>{statsRequest=null;}),get lastReceiveStats(){return lastReceiveStats;},get lastMixAck(){return lastMixAck;},setMix:value=>currentCall(async()=>{const ack=await bridge.nativeAudioReceiveControl(session.id,value);if(ack?.applied===true)lastMixAck={gain:ack.gain,muted:ack.muted,outputEnabled:ack.outputEnabled,firstFrame:ack.firstFrame};return ack;}),close};
 }catch(error){try{await close();}catch{}const failure=new Error(error?.message??'Nativer Empfang fehlgeschlagen.',{cause:error});if(['Error','TypeError','NotSupportedError','OperationError','InvalidStateError','SecurityError','AbortError'].includes(error?.name))failure.causeName=error.name;failure.code=typeof error?.code==='string'&&/^[A-Z][A-Z0-9_]{1,63}$/.test(error.code)?error.code:stage;throw failure;}
}
