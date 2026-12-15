import {createOwnEcho} from './own-echo.js';
import {createAutoLeveler} from './auto-leveler.js';
import {validChannelSelection,channelIndices} from './channel-selection.js';
import {OPUS_GUARD_CEILING,createPeakGuard,disposePeakGuard} from './peak-guard.js';
import {nativeInputFor} from './native-audio-input.js';
export function sourceGain(db){if(!Number.isFinite(db)||db< -60||db>20)throw new Error('Sendelautstärke muss zwischen -60 und +20 dB liegen.');return Math.pow(10,db/20);}
export function createCaptureGraph(context,stream,onFrame,{createWorklet=()=>new AudioWorkletNode(context,'pcm-capture',{processorOptions:{smallPackets,captureTiming}}),smallPackets=false,captureTiming=false,onFault=()=>{},onIssue=()=>{},onMeter=()=>{},gainDb=0,channel=null,createGuard=ctx=>createPeakGuard(ctx,{ceiling:OPUS_GUARD_CEILING,intersample:true,autoRelease:true}),createLeveler=createAutoLeveler,autoLeveler=false,onAutoLevelError=()=>{},echoReference=null,echoEnabled=false,createEcho=createOwnEcho}={}){
 const native=nativeInputFor(stream),initialGain=sourceGain(gainDb),channelCount=native?.channelCount??stream.getAudioTracks?.()[0]?.getSettings?.().channelCount??1;
 if(native?.fault)throw native.fault;
 const validateChannel=value=>{if(!validChannelSelection(value,Math.min(channelCount,native?64:32)))throw Error('Dieser Kanal ist im aktuellen Aufnahmeweg nicht verfügbar.');if(native&&value!==native.channel)throw Error('Der native Eingangskanal muss durch Quellenwechsel übernommen werden.');};validateChannel(channel);
 let input,level,capture,silent,voice,guard,splitter,merger,leveler,echo,selected=null,disposed=false,nativeOff,nativeIssueOff,inputSeen=false,inputFailure=null;
 const inputWaiters=new Set();
 const confirmInput=()=>{
  if(inputFailure||inputSeen)return;
  inputSeen=true;
  for(const waiter of inputWaiters){clearTimeout(waiter.timer);waiter.resolve();}
  inputWaiters.clear();
 };
 const failInput=error=>{
  inputFailure??=error;
  for(const waiter of inputWaiters){clearTimeout(waiter.timer);waiter.reject(inputFailure);}
  inputWaiters.clear();
 };
 const waitForInput=async({timeoutMs=4000}={})=>{
  // UX121/PR19: a cancelled initial filter start resolves ready=false. Only a filter
  // that is still requested may block the input; filter-off must reach the Opus path.
  if(echo&&!await echo.ready&&echo.status?.requested!==false)throw Error('Echofilter konnte nicht aktiviert werden.');
  if(!Number.isFinite(timeoutMs)||timeoutMs<1||timeoutMs>10000)return Promise.reject(Error('Ungültige Audio-Prüfdauer.'));
  if(disposed||inputFailure)return Promise.reject(inputFailure??Error('Audioaufnahme wurde beendet.'));
  if(inputSeen)return Promise.resolve();
  return new Promise((resolve,reject)=>{
   const waiter={resolve,reject,timer:null};
   waiter.timer=setTimeout(()=>{inputWaiters.delete(waiter);reject(Object.assign(Error('Audioaufnahme liefert keine Daten.'),{code:'AUDIO_INPUT_NO_FRAMES'}));},timeoutMs);
   inputWaiters.add(waiter);
  });
 };
 const dispose=()=>{if(disposed)return;disposed=true;failInput(Error('Audioaufnahme wurde beendet.'));if(capture){capture.port.onmessage=null;try{capture.port.postMessage({dispose:true});}catch{}}
  nativeOff?.();nativeIssueOff?.();try{echo?.dispose();}catch{}try{leveler?.dispose();}catch{}try{disposePeakGuard(guard);}catch{}
  for(const node of [input,level,capture,silent,voice,splitter,merger])try{node?.disconnect();}catch{}
  for(const track of voice?.stream.getTracks()??[])track.stop();
 };
 try{
  input=context.createMediaStreamSource(stream);level=context.createGain();level.gain.value=initialGain;
  if(echoReference)echo=createEcho(context,{reference:echoReference,channels:channel===null?Math.min(channelCount,native?64:32):channelIndices(channel,channelCount).length,enabled:echoEnabled,onError:(error,state)=>{if(state?.active||echoEnabled){failInput(error);onFault();}else onIssue({kind:'echo-unavailable'});}});
  const processingInput=echo?.input;
  leveler=createLeveler(context,{enabled:autoLeveler,onError:onAutoLevelError});echo?.output.connect(leveler.input);leveler.output.connect(level);guard=createGuard(context);capture=createWorklet();silent=context.createGain();silent.gain.value=0;voice=context.createMediaStreamDestination();
  const setChannel=value=>{validateChannel(value);if(disposed)throw Error('Audioquelle wurde beendet.');
   if(native){input.disconnect();level.channelCountMode='explicit';level.channelCount=channelIndices(value,channelCount).length;level.channelInterpretation='discrete';input.connect(processingInput??leveler.input);selected=value;return echo?.setChannels(channelIndices(value,channelCount).length);}
   if(value!==null&&!splitter)splitter=context.createChannelSplitter(Math.min(channelCount,32));
   input.disconnect();splitter?.disconnect();merger?.disconnect();level.channelCountMode=value===null?'max':'explicit';level.channelCount=value===null?2:channelIndices(value,channelCount).length;level.channelInterpretation='discrete';
   if(value===null)input.connect(processingInput??leveler.input);else{input.connect(splitter);const indices=channelIndices(value,channelCount);if(indices.length===1)splitter.connect(processingInput??leveler.input,indices[0],0);else{merger??=context.createChannelMerger(2);merger.channelInterpretation='discrete';indices.forEach((source,index)=>splitter.connect(merger,source,index));merger.connect(processingInput??leveler.input);}}selected=value;return echo?.setChannels(value===null?Math.min(channelCount,32):channelIndices(value,channelCount).length);
  };setChannel(channel);
  // Preserve Float32 headroom for HD and the recording sum. Only the Opus
  // encoder branch needs source limiting before its normalized PCM boundary.
  level.connect(capture).connect(silent).connect(context.destination);level.connect(guard).connect(voice);
  capture.port.onmessage=({data})=>{if(!disposed){if(data.type==='level'){if(data.inputFrames>0)confirmInput();onMeter(data);}else{if(data.channels>0&&data.samples?.length>0)confirmInput();onFrame(data);}}};capture.onprocessorerror=guard.onprocessorerror=()=>{if(!disposed){failInput(Error('Audioaufnahme ist ausgefallen.'));onFault();}};
  nativeOff=native?.onFault(error=>{if(!disposed){failInput(error instanceof Error?error:Error('Audioaufnahme ist ausgefallen.'));onFault();}});
  nativeIssueOff=native?.onIssue(value=>{if(!disposed)onIssue(value);});
  // Same stream, empty queue. Processing state behind the source is untouched.
  const refreshInput=()=>{if(disposed)return false;const next=context.createMediaStreamSource(stream);next.connect(!native&&selected!==null?splitter:processingInput??leveler.input);input.disconnect();input=next;return true;};
  let voiceSend=true;
  // Host sync sends the browser inside the microphone track instead.
  const setVoiceSend=value=>{if(disposed||voiceSend===(value===true))return false;voiceSend=value===true;if(voiceSend)guard.connect(voice);else guard.disconnect(voice);return true;};
  return {context,get input(){return input;},refreshInput,setVoiceSend,get voiceSend(){return voiceSend;},setSmallPackets(enabled){if(disposed)return false;capture?.port?.postMessage?.({smallPackets:enabled===true});return true;},level,get echoFilter(){return echo?.status??{enabled:false,requested:false};},setEchoEnabled:(enabled,options)=>echo?echo.setEnabled(enabled,options):Promise.resolve(!enabled),autoLevelInput:leveler.input,autoLevelOutput:leveler.output,guard,capture,silent,voice,recordingNode:level,get autoLeveler(){return leveler.status;},setAutoLeveler:enabled=>leveler.setEnabled(enabled),get splitter(){return splitter;},get channel(){return selected;},channelCount,setChannel,waitForInput,dispose,setGainDb(db){const value=sourceGain(db);if(disposed)throw new Error('Audioquelle wurde beendet.');level.gain.setTargetAtTime(value,context.currentTime,.01);}};
 }catch(error){dispose();throw error;}
}
