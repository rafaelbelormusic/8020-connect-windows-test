const modules=new WeakMap(),attempts=new WeakMap();
export const autoLevelEnabled=(policy,mode)=>mode!=='lossless'&&policy?.autoLeveler!==false;
// Loads the optional processor, with retries. A failed module load can stay cached
// per audio context, so each retry, also of a later round, needs its own address.
export async function loadAutoLeveler(context,{delays=[2000,10000],wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))}={}){for(let i=0;;i++){const count=attempts.get(context)??0;attempts.set(context,count+1);try{return await context.audioWorklet.addModule(new URL('./auto-leveler-worklet.js'+(count?'?retry='+count:''),import.meta.url).href);}catch(error){if(i>=delays.length||context.state==='closed')throw error;await wait(delays[i]);}}}
function prepare(context){let pending=modules.get(context);if(!pending){pending=loadAutoLeveler(context);modules.set(context,pending);void pending.catch(()=>{if(modules.get(context)===pending)modules.delete(context);});}return pending;}
// Ahead of need; never delays or fails audio.
export const preloadAutoLeveler=context=>prepare(context).then(()=>true,()=>false);
// Stable input/output endpoints. HD and disabled audio physically bypass the
// processor. Optional module/configuration failures preserve the raw audio.
export function createAutoLeveler(context,{enabled=false,onError=()=>{},load=prepare,createNode=ctx=>new AudioWorkletNode(ctx,'auto-leveler'),timeoutMs=2000}={}){
 const input=context.createGain(),output=context.createGain();input.connect(output);let processor=null,wanted=false,routed=false,disposed=false,revision=0,sequence=0,pendingEnable=null,lastPoll=0,status={enabled:false,gainDb:0,lufs:null,active:false,lookaheadFrames:0};const receipts=new Map();
 function bypass(){input.disconnect();input.connect(output);processor?.disconnect();routed=false;status={...status,enabled:false,gainDb:0,active:false};}
 function cancelReceipts(){for(const receipt of receipts.values()){clearTimeout(receipt.timer);receipt.resolve(false);}receipts.clear();}
 function fault(error){if(disposed)return;revision++;bypass();cancelReceipts();if(processor){processor.port.onmessage=null;processor.port.postMessage({dispose:true});processor=null;}status={...status,error:'AUTO_LEVELER_UNAVAILABLE'};onError(error);}
 function configure(value){const request=++sequence;return new Promise(resolve=>{const timer=setTimeout(()=>{receipts.delete(request);resolve(false);},timeoutMs);receipts.set(request,{resolve,timer});processor.port.postMessage({enabled:value,request});});}
 function ensure(){if(processor)return;processor=createNode(context);processor.port.onmessage=({data})=>{if(disposed||!data||typeof data.enabled!=='boolean'||!Number.isFinite(data.gainDb))return;if(Number.isSafeInteger(data.request)&&!receipts.has(data.request))return;status=data;const receipt=receipts.get(data.request);if(receipt){receipts.delete(data.request);clearTimeout(receipt.timer);receipt.resolve(true);}};processor.onprocessorerror=()=>fault(Error('Audio-Leveler konnte nicht weiterarbeiten.'));}
 function setEnabled(value){
  if(typeof value!=='boolean')throw Error('Ungültiger Auto-Leveler-Status.');if(disposed)return Promise.resolve(false);
  if(!value&&!wanted&&!routed)return Promise.resolve(true);
  if(value===wanted&&(routed||pendingEnable))return pendingEnable??Promise.resolve(true);
  wanted=value;const current=++revision;
  if(!value){bypass();cancelReceipts();processor?.port.postMessage({enabled:false});return Promise.resolve(true);}
  const operation=(async()=>{try{await load(context);if(disposed||!wanted||current!==revision)return false;ensure();const acknowledged=await configure(true);if(disposed||!wanted||current!==revision)return false;if(!acknowledged)throw Error('Audio-Leveler hat seine Aktivierung nicht bestätigt.');input.disconnect();input.connect(processor);processor.connect(output);routed=true;return true;}catch(error){if(current===revision)fault(error);return false;}})();pendingEnable=operation;void operation.finally(()=>{if(pendingEnable===operation)pendingEnable=null;});return operation;
 }
 const ready=enabled?setEnabled(true):Promise.resolve(true);
 return{input,output,ready,setEnabled,get status(){if(processor&&routed&&Date.now()-lastPoll>=1000){lastPoll=Date.now();processor.port.postMessage({status:true});}return{...status,enabled:routed&&status.enabled,requested:wanted,routed};},dispose(){if(disposed)return;disposed=true;wanted=false;routed=false;revision++;cancelReceipts();if(processor){processor.port.onmessage=null;processor.port.postMessage({dispose:true});processor.disconnect();}input.disconnect();output.disconnect();}};
}
// A slow module download must not hold back a mode change: raw audio continues
// and the leveler joins as soon as it is ready (or stays bypassed on failure).
export async function syncSourceLevelers(sources,policy,mode,{waitMs=1500}={}){const work=Promise.all([...sources].map(source=>source.graph?.setAutoLeveler?.(autoLevelEnabled(policy,mode))));let timer;try{return await Promise.race([work,new Promise(resolve=>{timer=setTimeout(resolve,waitMs);})]);}finally{clearTimeout(timer);}}
