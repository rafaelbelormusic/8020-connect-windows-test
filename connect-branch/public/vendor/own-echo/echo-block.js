// 80/20 Connect: AEC3 core driven per 128-sample render quantum at 48 kHz.
// Nominal delay 132 samples (2.75 ms) instead of 910 (18.96 ms).
export const FAST_RATE=48000,FAST_QUANTUM=128,FAST_LATENCY=132;
export function instantiateFast(wasm,{delayFilters=8,refinedBlocks=13,coarseBlocks=13}={}){
 const module=wasm instanceof WebAssembly.Module?wasm:new WebAssembly.Module(wasm);let memory=null;
 const imports={env:{emscripten_notify_memory_growth(){}},wasi_snapshot_preview1:{
  clock_time_get(_id,_precision,out){new DataView(memory.buffer).setBigUint64(out,BigInt(Math.round(Date.now()*1e6)),true);return 0;},
  fd_write(_fd,_iovs,_count,written){new DataView(memory.buffer).setUint32(written,0,true);return 0;},fd_close(){return 0;},fd_seek(){return 70;},
  environ_sizes_get(count,size){const v=new DataView(memory.buffer);v.setUint32(count,0,true);v.setUint32(size,0,true);return 0;},environ_get(){return 0;},proc_exit(){}}};
 const x=new WebAssembly.Instance(module,imports).exports;memory=x.memory;x._initialize?.();
 return{create(){
  let handle=x.eb_create(delayFilters,refinedBlocks,coarseBlocks);if(!handle)throw Error('OWN_ECHO_FAST');
  const micAt=x.eb_mic(handle),refAt=x.eb_ref(handle),outAt=x.eb_out(handle);let buffer=null,mic=null,ref=null,out=null,nonFinite=0;
  const views=()=>{if(buffer===memory.buffer)return;buffer=memory.buffer;mic=new Float32Array(buffer,micAt,FAST_QUANTUM);ref=new Float32Array(buffer,refAt,FAST_QUANTUM);out=new Float32Array(buffer,outAt,FAST_QUANTUM);};
  const live=()=>{if(!handle)throw Error('OWN_ECHO_DESTROYED');};
  const take=(target,source)=>{for(let i=0;i<FAST_QUANTUM;i++){const v=source[i];if(v-v===0)target[i]=v;else{target[i]=0;nonFinite++;}}};
  views();
  return{sampleRate:FAST_RATE,frameSize:FAST_QUANTUM,latencySamples:FAST_LATENCY,prepare(){live();views();},configuration(){return 1;},
   cancel(micIn,refIn,target){live();if(micIn.length!==FAST_QUANTUM||refIn.length!==FAST_QUANTUM||target.length<FAST_QUANTUM)throw Error('OWN_ECHO_QUANTUM');views();take(mic,micIn);take(ref,refIn);x.eb_process(handle);views();target.set(out);return target;},
   stats(){live();const s=new Float64Array(memory.buffer,x.eb_stats(handle),3);return{delayMs:s[0],erleDb:s[1],erlDb:s[2],referenceDropped:0,referenceShort:0,nonFiniteSamples:nonFinite,errors:0};},
   destroy(){if(handle){x.eb_destroy(handle);handle=0;}}};
 }};
}
