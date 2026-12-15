// The live speaker sum opts into ceiling 1 (0 dBFS); encoder paths retain
// their explicit headroom or the existing .98 default.
export const OPUS_GUARD_CEILING=Math.pow(10,-1/20);
export function createPeakGuard(context,{stereo=false,ceiling=.98,intersample=false,autoRelease=false}={}){
 if(!Number.isFinite(ceiling)||ceiling<=0||ceiling>1)throw Error('Ungültige Limitergrenze.');
 return new AudioWorkletNode(context,'peak-guard',{processorOptions:{ceiling,...(intersample?{intersample:true}:{}),...(autoRelease?{autoRelease:true}:{})},...(stereo?{channelCount:2,channelCountMode:'explicit',outputChannelCount:[2],channelInterpretation:'speakers'}:{})});
}
export function disposePeakGuard(node){if(!node)return;try{node.port?.postMessage({dispose:true});}catch{}try{node.disconnect();}catch{}}
// Speech uses the same protected Web Audio mix as PCM, never a second HTML
// element output which cannot provide positive gain or a shared sum ceiling.
export class SpeechOutput {
 constructor(){this.input=null;this.gain=null;}
 set(context,stream,destination,value){
  if(this.context!==context||this.stream!==stream||this.externalInput){this.dispose();this.connectInput(context,context.createMediaStreamSource(stream),destination,false);this.stream=stream;}
  this.gain.gain.setTargetAtTime(value,context.currentTime,.01);
 }
 // Direct decoded audio uses the same gain, meter and destination without
 // a MediaStreamDestination -> MediaStreamSource scheduling hop.
 setNode(context,node,destination,value){
  if(!node||node.context!==context||destination?.context!==context)throw Error('Audioquelle gehört zu einem anderen Audiokontext.');
  if(this.context!==context||this.input!==node||!this.externalInput){this.dispose();this.connectInput(context,node,destination,true);}
  this.gain.gain.setTargetAtTime(value,context.currentTime,.01);
 }
 connectInput(context,input,destination,external){
  const gain=context.createGain();gain.channelCount=2;gain.channelCountMode='explicit';gain.channelInterpretation='speakers';
  try{input.connect(gain).connect(destination);}catch(error){try{input.disconnect(gain);}catch{}gain.disconnect();throw error;}
  this.context=context;this.input=input;this.gain=gain;this.externalInput=external;
 }
 refreshInput(){
  if(!this.input||!this.gain||this.externalInput||!this.stream)return false;
  const next=this.context.createMediaStreamSource(this.stream);next.connect(this.gain);this.input.disconnect();this.input=next;return true;
 }
 silence(){if(this.gain&&this.context){const time=this.context.currentTime;this.gain.gain.cancelScheduledValues(time);this.gain.gain.setValueAtTime(0,time);}}
 peak(){
  if(!this.gain)return null;
  if(!this.overviewMeter){
   const analyser=this.context.createAnalyser();analyser.fftSize=256;
   this.gain.connect(analyser);this.overviewMeter={analyser,samples:new Float32Array(256)};
  }
  const {analyser,samples}=this.overviewMeter;
  analyser.getFloatTimeDomainData(samples);
  let peak=0;for(const sample of samples)peak=Math.max(peak,Math.abs(sample));
  return peak;
 }
 dispose(){this.overviewMeter?.analyser.disconnect();this.overviewMeter=null;if(this.externalInput){try{this.input?.disconnect(this.gain);}catch{}}else this.input?.disconnect();this.gain?.disconnect();this.input=null;this.gain=null;this.context=null;this.stream=null;this.externalInput=false;}
}
