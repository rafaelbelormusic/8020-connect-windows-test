import {supportedSampleRate} from './vendor/own-echo/aec3.js';
const modules=new WeakMap();let wasmModule,fastPending=null,fastReady=null;
// Optional: without it the frame-based canceller is used, 16 ms slower.
function prepareFast(){
 return fastPending??=(async()=>{try{const response=await fetch(new URL('./vendor/own-echo/echo-block.wasm',import.meta.url));if(response.ok)fastReady=await WebAssembly.compile(await response.arrayBuffer());}catch{}if(!fastReady)fastPending=null;})();
}
export async function prepareOwnEcho(context){
 let pending=modules.get(context);if(!pending){
  pending=Promise.all([context.audioWorklet.addModule(new URL('./own-echo-worklet.js',import.meta.url).href),wasmModule??=fetch(new URL('./vendor/own-echo/aec3.wasm',import.meta.url)).then(async response=>{if(!response.ok)throw Error('Echofilter konnte nicht geladen werden.');return WebAssembly.compile(await response.arrayBuffer());}).catch(error=>{wasmModule=null;throw error;}),context.sampleRate===48000?prepareFast():null]).then(([,module])=>module);
  modules.set(context,pending);void pending.catch(()=>{if(modules.get(context)===pending)modules.delete(context);});
 }return pending;
}
export function createOwnEcho(context,{reference,channels=1,enabled=false,onError=()=>{},load=prepareOwnEcho,createNode=(ctx,module,count,allowSilentInput)=>new AudioWorkletNode(ctx,'own-echo',{numberOfInputs:2,numberOfOutputs:1,outputChannelCount:[count],channelCountMode:'max',channelInterpretation:'discrete',processorOptions:{module,...(fastReady&&ctx.sampleRate===48000?{fast:fastReady}:{}),channels:count,allowSilentInput}}),timeoutMs=4000}={}){
 if(!reference||!Number.isInteger(channels)||channels<1||channels>64)throw Error('Echofilter benötigt die Lautsprecherausgabe und gültige Kanäle.');
 const input=context.createGain(),output=context.createGain();if(!enabled)input.connect(output);
 let disposed=false,wanted=false,wantedAllowSilentInput=false,serial=0,active=null,staged=null,pending=null,lastPoll=0,status={enabled:false,requested:enabled,channels,latencyFrames:0,frames:0};
 const stop=entry=>{if(!entry)return;entry.finish?.(false);entry.finish=null;try{reference.disconnect(entry.node);}catch{}try{input.disconnect(entry.node);}catch{}entry.node.port.onmessage=null;try{entry.node.port.postMessage({dispose:true});entry.node.disconnect();entry.silent.disconnect();}catch{}};
 function fail(entry,error){if(disposed||active!==entry)return;status={...status,error:error.code??'OWN_ECHO_FAILED'};input.disconnect();stop(active);active=null;onError(error,{active:true});}
 async function setEnabled(value,{allowSilentInput=false}={}){
  if(typeof value!=='boolean')throw Error('Ungültiger Echofilterstatus.');if(disposed)return false;
  if(value&&wanted&&pending)return pending;if(value&&active&&active.channels===channels)return true;
  wanted=value;wantedAllowSilentInput=allowSilentInput===true;const turn=++serial;status={...status,requested:value};stop(staged);staged=null;
  if(!value){stop(active);active=null;input.disconnect();input.connect(output);status={enabled:false,requested:false,channels,latencyFrames:0,frames:0};return true;}
  const operation=(async()=>{let entry;
   try{
    if(!supportedSampleRate(context.sampleRate))throw Error('Echofilter unterstützt diese Geräterate noch nicht.');
    const module=await load(context);if(disposed||!wanted||turn!==serial)return false;
    const node=createNode(context,module,channels,wantedAllowSilentInput),silent=context.createGain();silent.gain.value=0;entry={node,silent,channels};staged=entry;
    const ready=new Promise(resolve=>{entry.finish=resolve;});let timer;
    node.port.onmessage=({data})=>{if(disposed)return;if(data?.error){entry.finish?.(false);if(active===entry)fail(entry,Object.assign(Error('Echofilter ist ausgefallen.'),{code:data.error}));return;}if(data?.ready===true&&data.channels===entry.channels&&data.sampleRate===context.sampleRate&&Number.isSafeInteger(data.frames)&&data.frames>0){entry.status=data;entry.finish?.(true);entry.finish=null;if(active===entry)status={...data,enabled:true,requested:true};}};
    node.onprocessorerror=()=>{entry.finish?.(false);if(active===entry)fail(entry,Error('Echofilter ist ausgefallen.'));};
    input.connect(node,0,0);reference.connect(node,0,1);node.connect(silent).connect(context.destination);
    const confirmed=await Promise.race([ready,new Promise(resolve=>{timer=setTimeout(()=>resolve(false),timeoutMs);})]);clearTimeout(timer);
    if(disposed||!wanted||turn!==serial){stop(entry);if(staged===entry)staged=null;return false;}
    if(!confirmed)throw Error('Echofilter liefert keine bestätigten Audiodaten.');
    stop(active);input.disconnect();input.connect(node,0,0);node.disconnect();silent.disconnect();node.connect(output);active=entry;staged=null;status={...entry.status,enabled:true,requested:true};return true;
   }catch(error){stop(entry);if(staged===entry)staged=null;if(!disposed&&turn===serial){status={...status,error:'OWN_ECHO_UNAVAILABLE'};onError(error,{active:false});}return false;}
  })();pending=operation;try{return await operation;}finally{if(pending===operation)pending=null;}
 }
 const ready=enabled?setEnabled(true):Promise.resolve(true);
 return{input,output,ready,setEnabled,async setChannels(value){if(!Number.isInteger(value)||value<1||value>64)throw Error('Ungültige Echofilter-Kanalzahl.');if(value===channels)return true;channels=value;if(wanted&&pending){serial++;stop(staged);staged=null;pending=null;}return wanted?setEnabled(true,{allowSilentInput:wantedAllowSilentInput}):true;},get status(){if(active&&Date.now()-lastPoll>=1000){lastPoll=Date.now();active.node.port.postMessage({status:true});}return{...status,enabled:!!active&&status.enabled};},dispose(){if(disposed)return;disposed=true;wanted=false;serial++;stop(staged);stop(active);staged=active=null;input.disconnect();output.disconnect();}};
}
