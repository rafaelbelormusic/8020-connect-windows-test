import {instantiate,supportedSampleRate} from './qa-own-echo-before-r1231.js';
// The app supplies its actual post-limiter speaker mix on input 1. No browser,
// operating-system or device echo/noise/gain processing is enabled here.
class OwnEchoProcessor extends AudioWorkletProcessor {
 constructor({processorOptions={}}={}){
  super();const channels=processorOptions.channels;
  if(!Number.isInteger(channels)||channels<1||channels>64||!supportedSampleRate(sampleRate))throw Error('OWN_ECHO_FORMAT');
  const module=instantiate(processorOptions.module);this.filters=Array.from({length:channels},()=>module.create({sampleRate,noiseSuppression:false,vad:false}));
  if(this.filters.some(filter=>filter.configuration()!==1)){for(const filter of this.filters)filter.destroy();throw Error('OWN_ECHO_CONFIGURATION');}
  this.reference=new Float32Array(2048);this.silence=new Float32Array(2048);this.views=new Map([32,64,128,256,512,1024,2048].map(n=>[n,{reference:this.reference.subarray(0,n),silence:this.silence.subarray(0,n)}]));
  this.stopped=false;this.ready=false;this.frames=0;this.channels=channels;this.statsRequested=false;
  this.port.onmessage=({data})=>{if(data?.dispose){this.stopped=true;for(const filter of this.filters)filter.destroy();}else if(data?.status)this.statsRequested=true;};
 }
 process(inputs,outputs){
  if(this.stopped)return false;const input=inputs[0],reference=inputs[1],output=outputs[0],frames=output?.[0]?.length??0,views=this.views.get(frames);
  if(!views){this.port.postMessage({error:'OWN_ECHO_QUANTUM'});this.stopped=true;return false;}
  this.reference.fill(0,0,frames);const refs=reference?.length??0;
  for(let c=0;c<refs;c++)for(let i=0;i<frames;i++){const x=reference[c][i];if(Number.isFinite(x))this.reference[i]+=x/refs;}
  try{
   for(let c=0;c<output.length;c++)this.filters[c].cancel(input?.[c]??views.silence,views.reference,output[c]);
   this.frames+=frames;
   if(!this.ready&&input?.length){this.ready=true;this.port.postMessage({ready:true,channels:this.channels,sampleRate,latencyFrames:this.filters[0].latencySamples,latencyNominal:this.filters[0].latencySamples!==null,configuration:this.filters[0].configuration(),frames:this.frames});}
   if(this.statsRequested){this.statsRequested=false;this.port.postMessage({ready:this.ready,channels:this.channels,sampleRate,latencyFrames:this.filters[0].latencySamples,latencyNominal:this.filters[0].latencySamples!==null,configuration:this.filters[0].configuration(),frames:this.frames,filters:this.filters.map(filter=>filter.stats())});}
  }catch{for(const channel of output)channel.fill(0);this.stopped=true;this.port.postMessage({error:'OWN_ECHO_PROCESSING'});return false;}
  return true;
 }
}
registerProcessor('own-echo-before-r1231',OwnEchoProcessor);
