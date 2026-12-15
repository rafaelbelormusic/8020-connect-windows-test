// Experimental local PCM repair, not Opus PLC. It waits for no future block:
// only a short already-observed gap and the block currently available are used.
// Original loss counters remain authoritative. No hardware/network queue changes.
export class NativeGapConcealer{
 constructor(){this.rate=0;this.channels=0;this.history=null;this.count=0;this.cursor=0;}
 sample(back,channel){const frame=(this.cursor-1-back+this.capacity)%this.capacity;return this.history[frame*this.channels+channel];}
 append(data,frames){
  const start=Math.max(0,frames-this.capacity);
  for(let frame=start;frame<frames;frame++){for(let c=0;c<this.channels;c++)this.history[this.cursor*this.channels+c]=data[frame*this.channels+c];this.cursor=(this.cursor+1)%this.capacity;}
  this.count=Math.min(this.capacity,this.count+frames);
 }
 process(value,timestamp,repair=true){
  if(typeof repair!=='boolean')throw Error('Ungültige lokale Audiokaschierung.');
  const{samples,frames,channels,sampleRate}=value;
  if(!(samples instanceof Float32Array)||!Number.isInteger(frames)||frames<1||samples.length!==frames*channels||!Number.isInteger(channels)||channels<1||channels>128||!Number.isInteger(sampleRate)||sampleRate<8000||sampleRate>192000||!Number.isSafeInteger(timestamp)||timestamp<0)throw Error('Ungültige lokale Audiolücke.');
  if(this.rate!==sampleRate||this.channels!==channels){this.rate=sampleRate;this.channels=channels;this.capacity=Math.ceil(sampleRate*.025);this.history=new Float32Array(this.capacity*channels);this.count=this.cursor=0;}
  const missing=typeof value.missingSourceFrames==='bigint'?value.missingSourceFrames:0n,maxGap=Math.floor(sampleRate*.005);
  let data=samples,total=frames,concealedFrames=0,method='none',at=timestamp;
  if(repair&&missing>0n&&missing<=BigInt(maxGap)&&this.count>=Math.ceil(sampleRate*.003)&&timestamp>=Number(missing)*1e6/sampleRate){
   const gap=Number(missing),window=Math.min(Math.floor(sampleRate*.003),this.count>>1),minimum=Math.ceil(sampleRate/1200),maximum=Math.min(Math.floor(sampleRate*.015),this.count-window);
   let lag=0,best=.8;
   const score=candidate=>{
    let cross=0,a2=0,b2=0;
    for(let i=0;i<window;i+=4)for(let c=0;c<channels;c++){const a=this.sample(i,c),b=this.sample(i+candidate,c);cross+=a*b;a2+=a*a;b2+=b*b;}
    const correlation=a2>1e-12&&b2>1e-12?cross/Math.sqrt(a2*b2):0;
    if(correlation>best){best=correlation;lag=candidate;}
   };
   // Bounded coarse-to-fine search keeps rare repairs from monopolizing the
   // same worker whose missed deadlines caused the local gap.
   for(let candidate=minimum;candidate<=maximum;candidate+=4)score(candidate);
   if(lag){const center=lag;for(let candidate=Math.max(minimum,center-3);candidate<=Math.min(maximum,center+3);candidate++)score(candidate);}
   data=new Float32Array((gap+frames)*channels);data.set(samples,gap*channels);
   for(let n=0;n<gap;n++)for(let c=0;c<channels;c++)data[n*channels+c]=lag?this.sample(lag-1-n%lag,c):this.sample(0,c)+(samples[c]-this.sample(0,c))*(n+1)/(gap+1);
   if(lag){const overlap=Math.min(frames,Math.ceil(sampleRate*.0005));for(let n=0;n<overlap;n++)for(let c=0;c<channels;c++){const weight=(n+1)/overlap,predicted=this.sample(lag-1-(gap+n)%lag,c);data[(gap+n)*channels+c]=predicted*(1-weight)+samples[n*channels+c]*weight;}}
   total+=gap;at=timestamp-Math.round(gap*1e6/sampleRate);concealedFrames=gap;method=lag?'periodic':'bridge';
  }
  // Never use a pre-gap fragment to predict across a long interruption.
  if(missing>BigInt(maxGap)){this.count=0;this.cursor=0;}
  this.append(data,total);
  return{samples:data,frames:total,timestamp:at,concealedFrames,method};
 }
}
