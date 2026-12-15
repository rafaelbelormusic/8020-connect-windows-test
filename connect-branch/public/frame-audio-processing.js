// Candidate processing for AudioData streams. No AudioContext or render graph.
// Preserve the same linked-channel, 1ms lookahead and 50ms release as PeakGuard.
export class FrameAudioProcessing {
 constructor({rate,channels,ceiling=.98,db=0,muted=false}={}){
  if(!Number.isInteger(rate)||rate<8000||rate>192000||!Number.isInteger(channels)||channels<1||channels>32||!Number.isFinite(ceiling)||ceiling<=0||ceiling>.98)throw Error('Unsupported audio frame format');
  Object.assign(this,{rate,channels,ceiling,muted});this.delay=Math.max(1,Math.round(rate*.001));this.outputChannels=Math.max(2,channels);this.rings=Array.from({length:this.outputChannels},()=>new Float32Array(this.delay));this.frame=0;this.read=0;this.peaks=new Float64Array(this.delay+2);this.times=new Float64Array(this.delay+2);this.head=0;this.tail=0;this.gain=1;this.release=Math.exp(-1/(rate*.05));this.level=1;this.ramp=Math.exp(-1/(rate*.01));this.setGain(db);this.level=this.target;
 }
 setGain(db){if(!Number.isFinite(db)||db< -60||db>20)throw Error('Invalid source gain');this.target=10**(db/20);}
 process(input){if(input.length!==this.channels||!input[0]?.length||input.some(ch=>!(ch instanceof Float32Array)||ch.length!==input[0].length))throw Error('Invalid audio planes');const output=Array.from({length:this.outputChannels},()=>new Float32Array(input[0].length)),capacity=this.peaks.length;
  for(let i=0;i<input[0].length;i++){
   this.level=this.target+(this.level-this.target)*this.ramp;let peak=0;for(let c=0;c<input.length;c++){const v=input[c][i]*this.level;if(Number.isFinite(v))peak=Math.max(peak,Math.abs(v));}
   while(this.head!==this.tail&&this.times[this.head]<this.frame-this.delay)this.head=(this.head+1)%capacity;
   while(this.head!==this.tail){const previous=(this.tail-1+capacity)%capacity;if(this.peaks[previous]>peak)break;this.tail=previous;}
   this.peaks[this.tail]=peak;this.times[this.tail]=this.frame;this.tail=(this.tail+1)%capacity;
   const futurePeak=this.peaks[this.head],target=futurePeak>this.ceiling?this.ceiling/futurePeak:1;this.gain=target<this.gain?target:Math.min(target,1-(1-this.gain)*this.release);
   for(let c=0;c<output.length;c++){const ring=this.rings[c],delayed=ring[this.read],v=(input[input.length===1?0:c]?.[i]??0)*this.level;ring[this.read]=Number.isFinite(v)?v:0;output[c][i]=this.muted?0:Math.max(-this.ceiling,Math.min(this.ceiling,delayed*this.gain));}
   this.read=(this.read+1)%this.delay;this.frame++;
  }return output;
 }
}
