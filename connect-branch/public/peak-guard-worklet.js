// Linked-channel postfader limiter: 1ms fixed lookahead, 50ms release.
// A rolling future peak protects the delayed sample before overload arrives.
// Below the ceiling samples pass unchanged after the fixed delay.
// Speaker playback can enable a four-phase intersample peak estimate.
const quarter=Float64Array.from([-0.0000345530726,0.000157058567,-0.000423401655,0.000921732011,-0.00176840281,0.00311181887,-0.00513850745,0.00808533854,-0.0122661564,0.0181311762,-0.0264043642,0.0384273166,-0.0571518933,0.0907929035,-0.17401998,0.897690739,0.299230246,-0.124299986,0.0742851029,-0.0495316409,0.0343823359,-0.0241083325,0.0167881261,-0.0114747915,0.0076233192,-0.00487499425,0.00296708311,-0.00169315163,0.000885585658,-0.000408005231,0.000151734547,-0.0000334561497]);
const half=Float64Array.from([-0.0000480305017,0.000218072447,-0.000587120124,0.00127621267,-0.00244415185,0.00429181686,-0.00706882814,0.0110872933,-0.0167524198,0.0246311645,-0.0356093981,0.0512753672,-0.0749787582,0.115448081,-0.204885004,0.634145703,0.634145703,-0.204885004,0.115448081,-0.0749787582,0.0512753672,-0.0356093981,0.0246311645,-0.0167524198,0.0110872933,-0.00706882814,0.00429181686,-0.00244415185,0.00127621267,-0.000587120124,0.000218072447,-0.0000480305017]);
const peakPhases=[quarter,half,Float64Array.from(quarter).reverse()];
class PeakGuard extends AudioWorkletProcessor {
 constructor({processorOptions={}}={}){super();this.ceiling=processorOptions.ceiling??.98;if(!Number.isFinite(this.ceiling)||this.ceiling<=0||this.ceiling>1)throw Error('Ungültige Limitergrenze.');this.delay=Math.max(1,Math.round(sampleRate*.001));this.intersample=processorOptions.intersample===true;this.autoRelease=processorOptions.autoRelease===true;this.detectorCeiling=this.intersample?this.ceiling*.9440608762859234:this.ceiling;this.rings=this.intersample?[new Float32Array(this.delay),new Float32Array(this.delay)]:[];this.history=this.intersample?[new Float32Array(32),new Float32Array(32)]:[];this.frame=0;this.read=0;this.peaks=new Float64Array(this.delay+2);this.times=new Float64Array(this.delay+2);this.head=0;this.tail=0;this.gain=1;this.fastGain=1;this.slowGain=1;this.slowHold=0;this.slowHoldFrames=Math.max(1,Math.round(sampleRate*.01));this.release=Math.exp(-1/(sampleRate*.05));this.slowRelease=Math.exp(-1/(sampleRate*.35));this.slowAttack=1-Math.exp(-1/(sampleRate*.025));this.stopped=false;this.muted=false;this.port.onmessage=({data})=>{if(data.dispose)this.stopped=true;if(typeof data.muted==='boolean'){
   if((this.intersample||this.autoRelease)&&data.muted&&!this.muted){
    if(this.intersample){for(const channel of this.rings)channel.fill(0);for(const channel of this.history)channel.fill(0);this.head=this.tail=0;}
    this.gain=this.fastGain=this.slowGain=1;this.slowHold=0;
   }
   this.muted=data.muted;
  }};}
 process(inputs,outputs){
  if(this.stopped)return false;
  const input=inputs[0]??[],output=outputs[0]??[];
  if(this.intersample&&this.muted){for(const channel of output)channel.fill(0);return true;}
  if(this.rings.length!==output.length){this.rings=output.map(()=>new Float32Array(this.delay));if(this.intersample)this.history=output.map(()=>new Float32Array(32));this.read=0;this.head=this.tail=0;}
  const capacity=this.peaks.length;
  for(let i=0;i<(output[0]?.length??0);i++){
   let peak=0;for(let c=0;c<input.length;c++){const v=input[c][i];if(Number.isFinite(v))peak=Math.max(peak,Math.abs(v));}
   if(this.intersample){
    const position=this.frame%32;
    for(let c=0;c<output.length;c++){
     const history=this.history[c],value=input[input.length===1?0:c]?.[i]??0;
     history[position]=Number.isFinite(value)?value:0;
     for(const phase of peakPhases){
      let sum=0;
      for(let j=0;j<32;j++)sum+=history[(position+1+j)%32]*phase[j];
      peak=Math.max(peak,Math.abs(sum));
     }
    }
   }
   while(this.head!==this.tail&&this.times[this.head]<this.frame-this.delay)this.head=(this.head+1)%capacity;
   while(this.head!==this.tail){const previous=(this.tail-1+capacity)%capacity;if(this.peaks[previous]>peak)break;this.tail=previous;}
   this.peaks[this.tail]=peak;this.times[this.tail]=this.frame;this.tail=(this.tail+1)%capacity;
   const futurePeak=this.peaks[this.head],target=futurePeak>this.detectorCeiling?this.detectorCeiling/futurePeak:1;
   if(this.autoRelease){
    this.fastGain=target<this.fastGain?target:Math.min(target,1-(1-this.fastGain)*this.release);
    if(target<this.slowGain){this.slowGain+=(target-this.slowGain)*this.slowAttack;this.slowHold=this.slowHoldFrames;}
    else if(this.slowHold>0)this.slowHold--;
    else this.slowGain=Math.min(target,1-(1-this.slowGain)*this.slowRelease);
    this.gain=Math.min(this.fastGain,this.slowGain);
   }else{
    this.gain=target<this.gain?target:Math.min(target,1-(1-this.gain)*this.release);
   }
   for(let c=0;c<output.length;c++){const ring=this.rings[c],delayed=ring[this.read],v=input[input.length===1?0:c]?.[i]??0;ring[this.read]=Number.isFinite(v)?v:0;output[c][i]=!this.muted?Math.max(-this.ceiling,Math.min(this.ceiling,delayed*this.gain)):0;}
   this.read=(this.read+1)%this.delay;this.frame++;
  }
  return true;
 }
}
registerProcessor('peak-guard',PeakGuard);
