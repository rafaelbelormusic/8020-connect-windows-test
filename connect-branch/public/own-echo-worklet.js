import {instantiate,supportedSampleRate} from './vendor/own-echo/aec3.js';
import {instantiateFast,FAST_RATE,FAST_QUANTUM} from './vendor/own-echo/echo-block.js';
// The app supplies its actual post-limiter speaker mix on input 1. No browser,
// operating-system or device echo/noise/gain processing is enabled here.
class OwnEchoProcessor extends AudioWorkletProcessor {
 constructor({processorOptions={}}={}){
  super();const channels=processorOptions.channels;
  if(!Number.isInteger(channels)||channels<1||channels>64||!supportedSampleRate(sampleRate))throw Error('OWN_ECHO_FORMAT');
  this.module=processorOptions.module;this.channels=channels;this.fast=false;
  if(processorOptions.fast&&sampleRate===FAST_RATE)try{const fast=instantiateFast(processorOptions.fast);this.filters=Array.from({length:channels},()=>fast.create());for(const filter of this.filters)filter.prepare();this.fast=true;}catch{this.filters=[];this.fast=false;}
  if(!this.fast)this.useClassic();
  this.reference=new Float32Array(2048);this.silence=new Float32Array(2048);this.views=new Map([32,64,128,256,512,1024,2048].map(n=>[n,{reference:this.reference.subarray(0,n),silence:this.silence.subarray(0,n)}]));
  this.allowSilentInput=processorOptions.allowSilentInput===true;this.stopped=false;this.ready=false;this.frames=0;this.channels=channels;this.statsRequested=false;this.prePeak=0;this.preSat=0;this.postPeak=0;this.postOver=0;
  this.port.onmessage=({data})=>{if(data?.dispose){this.stopped=true;for(const filter of this.filters)filter.destroy();}else if(data?.status)this.statsRequested=true;};
 }
 // The frame-based canceller stays the path for other device rates and quanta.
 useClassic(){
  for(const filter of this.filters??[])filter.destroy();this.fast=false;
  const module=instantiate(this.module);this.filters=Array.from({length:this.channels},()=>module.create({sampleRate,noiseSuppression:false,vad:false}));
  if(this.filters.some(filter=>filter.configuration()!==1)){for(const filter of this.filters)filter.destroy();throw Error('OWN_ECHO_CONFIGURATION');}
  for(const filter of this.filters)filter.prepare();
 }
 process(inputs,outputs){
  if(this.stopped)return false;const input=inputs[0],reference=inputs[1],output=outputs[0],frames=output?.[0]?.length??0,views=this.views.get(frames);
  if(!views){this.port.postMessage({error:'OWN_ECHO_QUANTUM'});this.stopped=true;return false;}
  if(this.fast&&frames!==FAST_QUANTUM)try{this.useClassic();}catch{this.port.postMessage({error:'OWN_ECHO_QUANTUM'});this.stopped=true;return false;}
  this.reference.fill(0,0,frames);const refs=reference?.length??0;
  for(let c=0;c<refs;c++)for(let i=0;i<frames;i++){const x=reference[c][i];if(Number.isFinite(x))this.reference[i]+=x/refs;}
  try{
   for(let c=0;c<output.length;c++){
    const mic=input?.[c],out=output[c];
    if(mic)for(let i=0;i<frames;i++){const x=mic[i];if(Number.isFinite(x)){const a=x<0?-x:x;if(a>this.prePeak)this.prePeak=a;if(a>=.998)this.preSat++;}}
    this.filters[c].cancel(mic??views.silence,views.reference,out);
    for(let i=0;i<frames;i++){const x=out[i];if(Number.isFinite(x)){const a=x<0?-x:x;if(a>this.postPeak)this.postPeak=a;if(a>1)this.postOver++;}}
   }
   this.frames+=frames;
   if(!this.ready&&(input?.length||this.allowSilentInput)){this.ready=true;this.port.postMessage({ready:true,channels:this.channels,sampleRate,latencyFrames:this.filters[0].latencySamples,latencyNominal:this.filters[0].latencySamples!==null,configuration:this.filters[0].configuration(),frames:this.frames});}
   if(this.statsRequested){const prePeak=this.prePeak,postPeak=this.postPeak;this.prePeak=0;this.postPeak=0;this.statsRequested=false;this.port.postMessage({ready:this.ready,channels:this.channels,sampleRate,latencyFrames:this.filters[0].latencySamples,latencyNominal:this.filters[0].latencySamples!==null,configuration:this.filters[0].configuration(),frames:this.frames,prePeak,preSat:this.preSat,postPeak,postOver:this.postOver,filters:this.filters.map(filter=>filter.stats())});}
  }catch{for(const channel of output)channel.fill(0);this.stopped=true;this.port.postMessage({error:'OWN_ECHO_PROCESSING'});return false;}
  return true;
 }
}
registerProcessor('own-echo',OwnEchoProcessor);
