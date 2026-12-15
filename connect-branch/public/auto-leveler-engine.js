const FFT_SIZE=512;
const FFT_HOP=128;
const WINDOW=new Float64Array(FFT_SIZE);
const BIT_REVERSE=new Uint16Array(FFT_SIZE);
const TWIDDLE_RE=new Float64Array(FFT_SIZE);
const TWIDDLE_IM=new Float64Array(FFT_SIZE);

for(let j=0,k=0;j<FFT_SIZE;j++){
 WINDOW[j]=.5-.5*Math.cos(2*Math.PI*j/FFT_SIZE);
 BIT_REVERSE[j]=k;
 let bit=FFT_SIZE/2;
 while(bit&&(k&bit)){k^=bit;bit>>=1;}
 k^=bit;
}
for(let size=2;size<=FFT_SIZE;size*=2){
 const half=size/2;
 for(let j=0;j<half;j++){
  const phase=-2*Math.PI*j/size;
  TWIDDLE_RE[half+j]=Math.cos(phase);
  TWIDDLE_IM[half+j]=Math.sin(phase);
 }
}

// Estimate signal activity separately from the loudness measurement. Only
// increases in gain are gated, so a loud source can always be attenuated.
class SpectralActivity {
 constructor(rate){
  this.re=new Float64Array(FFT_SIZE);
  this.im=new Float64Array(FFT_SIZE);
  this.recent=new Float64Array(FFT_SIZE);
  this.power=new Float64Array(220);
  this.floor=new Float64Array(220);
  this.histogram=new Uint16Array(64);
  this.decimation=Math.max(1,Math.round(rate/8000));
  this.analysisRate=rate/this.decimation;
  this.fastFactor=1-Math.exp(-1/(.018*rate));
  this.slowFactor=1-Math.exp(-1/(.105*rate));
  this.reset();
 }

 reset(){
  this.index=0;this.samples=0;this.phase=0;
  this.activity=false;this.floorReady=false;this.previousExcess=false;this.confirmedExcess=false;
  this.fastEnergy=0;this.slowEnergy=0;
 }

 process(input,frames){
  for(let i=0;i<frames;i++){
   const sample=Number.isFinite(input[i])?input[i]:0,power=sample*sample;
   this.fastEnergy+=(power-this.fastEnergy)*this.fastFactor;
   this.slowEnergy+=(power-this.slowEnergy)*this.slowFactor;
   this.phase=(this.phase+1)%this.decimation;
   if(this.phase!==0)continue;
   this.recent[this.index]=sample;
   this.index=(this.index+1)%FFT_SIZE;
   if(++this.samples>=FFT_SIZE&&this.samples%FFT_HOP===0)this.analyze();
  }
  return this.activity&&this.fastEnergy>=.77*this.slowEnergy;
 }

 analyze(){
  const {re,im,recent,power,floor}=this;
  for(let j=0;j<FFT_SIZE;j++){
   const index=BIT_REVERSE[j];
   re[index]=recent[(this.index+j)%FFT_SIZE]*WINDOW[j];
   im[index]=0;
  }
  for(let size=2;size<=FFT_SIZE;size*=2){
   const half=size/2;
   for(let j=0;j<half;j++){
    const c=TWIDDLE_RE[half+j],s=TWIDDLE_IM[half+j];
    for(let k=j;k<FFT_SIZE;k+=size){
     const n=k+half,a=re[n]*c-im[n]*s,b=re[n]*s+im[n]*c;
     re[n]=re[k]-a;im[n]=im[k]-b;re[k]+=a;im[k]+=b;
    }
   }
  }
  for(let j=0;j<power.length;j++)power[j]=re[j]**2+im[j]**2;
  if(!this.floorReady){
   floor.set(power);
   this.floorReady=true;
   return;
  }

  // Scale the noise profile by the 65th percentile of per-bin energy ratios.
  // The fixed histogram avoids sorting or allocating in the audio callback.
  const histogram=this.histogram;
  histogram.fill(0);
  for(let j=8;j<160;j++){
   const ratio=power[j]/Math.max(floor[j],1e-7);
   histogram[Math.min(63,Math.max(0,Math.round(4*Math.log2(ratio))))]++;
  }
  let ambientScale=1,count=0;
  for(let bin=0;bin<histogram.length;bin++){
   count+=histogram[bin];
   if(count>98){ambientScale=2**(bin/4);break;}
  }

  let peak=0,total=0,lowPeak=0,lowIndex=0,dominant=0,dominantIndex=0;
  for(let j=3;j<power.length;j++){
   const energy=power[j],base=floor[j];
   if(j>=12&&j<=215&&energy>dominant){dominant=energy;dominantIndex=j;}
   if(j<12&&energy>lowPeak){lowPeak=energy;lowIndex=j;}
   const excess=Math.max(0,energy-4*ambientScale*Math.max(base,1e-7));
   if(j>5&&j<215&&excess>0){
    const center=power[j-1]+energy+power[j+1];
    const side=(power[j-4]+power[j-3]+power[j-2]+power[j+2]+power[j+3]+power[j+4])*.5;
    if(center>=4*side)peak=Math.max(peak,excess);
   }
   total+=energy;
   floor[j]+=(energy-base)*(energy<base?.005:.012);
  }
  const bass=this.samples<=this.analysisRate&&lowIndex>3&&total>0&&lowPeak/total>.25&&this.hasBassPeriod(lowIndex);
  const tonal=dominantIndex>0&&power[dominantIndex-1]+dominant+power[dominantIndex+1]>=.85*total&&!this.hasMainsFamily(dominantIndex,dominant);
  // Confirm transient evidence on two hops; a lower hold threshold preserves
  // activity between adjacent harmonics once a source is established.
  const excess=peak>total*.055;
  this.confirmedExcess=excess&&this.previousExcess||this.confirmedExcess&&peak>total*.03;
  this.activity=bass||tonal||this.confirmedExcess;
  this.previousExcess=excess;
 }

 frequency(bin){
  const left=Math.log(Math.max(1e-12,this.power[bin-1]));
  const center=Math.log(Math.max(1e-12,this.power[bin]));
  const right=Math.log(Math.max(1e-12,this.power[bin+1]));
  const offset=.5*(left-right)/(left-2*center+right);
  return (bin+offset)*this.analysisRate/FFT_SIZE;
 }

 hasBassPeriod(bin){
  const hz=this.frequency(bin);
  if(!(hz>=52&&hz<=145))return false;
  for(let mains=50;mains<=60;mains+=10){
   if(Math.abs(mains-hz)<=3.5||Math.abs(2*mains-hz)<=3.5)return false;
  }
  const lag=Math.round(this.analysisRate/hz);
  let cross=0,a=0,b=0;
  for(let i=lag;i<FFT_SIZE;i++){
   const x=this.recent[(this.index+i)%FFT_SIZE],y=this.recent[(this.index+i-lag)%FFT_SIZE];
   cross+=x*y;a+=x*x;b+=y*y;
  }
  return cross>=.75*Math.sqrt(a*b);
 }

 hasMainsFamily(bin,dominant){
  const hz=this.frequency(bin);
  for(let mains=50;mains<=60;mains+=10){
   const harmonic=Math.round(hz/mains);
   if(harmonic<3||Math.abs(hz-harmonic*mains)>2)continue;
   const first=Math.round(mains*FFT_SIZE/this.analysisRate),second=Math.round(2*mains*FFT_SIZE/this.analysisRate);
   if(this.power[first]>.001*dominant&&this.power[second]>.001*dominant)return true;
  }
  return false;
 }
}

// K-weighting coefficient design follows libebur128 (MIT): see
// vendor/libebur128-COPYING.txt. This is a rolling live controller, not a
// certified integrated EBU-R128 programme meter or speech recognizer.
export class AutoLeveler {
 constructor(rate,{targetLufs=-23,maxChannels=64}={}){
  if(!Number.isFinite(rate)||rate<8000||rate>384000||!Number.isFinite(targetLufs)||targetLufs< -36||targetLufs> -14||!Number.isInteger(maxChannels)||maxChannels<1||maxChannels>64)throw Error('Ungültige Lautheitsregelung.');
  this.rate=rate;this.target=targetLufs;this.maxChannels=maxChannels;
  let k=Math.tan(Math.PI*1681.974450955533/rate),q=.7071752369554196,h=Math.pow(10,3.999843853973347/20),b=Math.pow(h,.4996667741545416),a=1+k/q+k*k;
  this.shelf=new Float64Array([(h+b*k/q+k*k)/a,2*(k*k-h)/a,(h-b*k/q+k*k)/a,2*(k*k-1)/a,(1-k/q+k*k)/a]);
  k=Math.tan(Math.PI*38.13547087602444/rate);q=.5003270373238773;a=1+k/q+k*k;this.highpass=new Float64Array([2*(k*k-1)/a,(1-k/q+k*k)/a]);
  this.filter=new Float64Array(maxChannels*4);this.energy=new Float64Array(Math.round(rate*.4));this.history=new Float64Array(30);this.hop=Math.round(rate*.1);this.up=Math.pow(10,3/(20*rate));this.down=Math.pow(10,-12/(20*rate));this.enabled=false;this.detectors=Array.from({length:maxChannels},()=>new SpectralActivity(rate));this.reset();
 }
 reset(){this.filter.fill(0);this.energy.fill(0);this.history.fill(0);this.position=0;this.count=0;this.sum=0;this.untilHop=this.energy.length;this.historyPosition=0;this.historyCount=0;this.gain=1;this.targetGain=1;this.lufs=null;this.active=false;this.channels=0;for(const detector of this.detectors)detector.reset();}
 setEnabled(enabled){if(typeof enabled!=='boolean')throw Error('Ungültiger Auto-Leveler-Status.');if(enabled!==this.enabled){this.enabled=enabled;this.reset();}}
 process(input,output){
  const channels=Math.min(input.length,output.length,this.maxChannels),frames=output[0]?.length??0;
  if(!this.enabled){for(let c=0;c<output.length;c++)for(let i=0;i<frames;i++){const x=input[c]?.[i]??0;output[c][i]=Number.isFinite(x)?x:0;}return;}
  if(channels!==this.channels){this.reset();this.channels=channels;}
  let rawPeak=0;for(let c=0;c<channels;c++)for(let i=0;i<frames;i++){const x=input[c][i];if(Number.isFinite(x))rawPeak=Math.max(rawPeak,Math.abs(x));}
  let activity=false;
  for(let c=0;c<channels;c++)if(this.detectors[c].process(input[c],frames))activity=true;
  const audible=rawPeak>=.001778279410038923; // -55 dBFS activity guard.
  const s=this.shelf,h=this.highpass,f=this.filter;
  for(let i=0;i<frames;i++){
   let power=0;
   for(let c=0;c<channels;c++){
    const x=Number.isFinite(input[c][i])?input[c][i]:0,j=c*4;
    const shelf=s[0]*x+f[j];f[j]=s[1]*x-s[3]*shelf+f[j+1];f[j+1]=s[2]*x-s[4]*shelf;
    const weighted=shelf+f[j+2];f[j+2]=-2*shelf-h[0]*weighted+f[j+3];f[j+3]=shelf-h[1]*weighted;power+=weighted*weighted;
   }
   this.sum+=power-this.energy[this.position];this.energy[this.position]=power;this.position=(this.position+1)%this.energy.length;this.count=Math.min(this.count+1,this.energy.length);
   if(--this.untilHop===0){
    this.untilHop=this.hop;const energy=Math.max(0,this.sum/this.count);this.lufs=energy>0?-.691+10*Math.log10(energy):-Infinity;
    this.history[this.historyPosition]=energy;this.historyPosition=(this.historyPosition+1)%this.history.length;this.historyCount=Math.min(this.historyCount+1,this.history.length);
    let total=0,blocks=0;for(let n=0;n<this.historyCount;n++)if(this.history[n]>1.1724653045822968e-7){total+=this.history[n];blocks++;}
    const relative=blocks?-.691+10*Math.log10(total/blocks)-10:-Infinity;
    this.active=this.lufs>=Math.max(-50,relative);
    if(this.active)this.targetGain=Math.pow(10,Math.max(-24,Math.min(12,this.target-this.lufs))/20);
   }
   // No lookahead, delayed output or processing allocation. Never chase
   // silence, even while its trailing 400ms measurement still has energy.
   if(audible&&this.active&&(this.targetGain<=this.gain||activity))this.gain=this.targetGain>this.gain?Math.min(this.targetGain,this.gain*this.up):Math.max(this.targetGain,this.gain*this.down);
   for(let c=0;c<output.length;c++){const x=input[c]?.[i]??0;output[c][i]=Number.isFinite(x)?x*this.gain:0;}
  }
 }
 snapshot(){return{enabled:this.enabled,targetLufs:this.target,lufs:Number.isFinite(this.lufs)?this.lufs:null,gainDb:20*Math.log10(this.gain),active:this.active,lookaheadFrames:0};}
}
