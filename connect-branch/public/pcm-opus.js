// Experiment B (6.12.2026, latenz-hd-weg): Opus frames of 5-10 ms over the HD data channel into the same playback
// worklet, encoded and decoded with WebCodecs inside the audio Worker. Opus bitrate with the short HD path: no RTP
// jitter buffer (NetEq) and no WebRTC audio output in between.
// Switch: localStorage 8020-hd-wire = opus (10 ms) | opus5 (5 ms); default off (f32). A link uses Opus only when its
// receiver announced it (source-ack wire 'opus'), else f32 as before. Without WebCodecs Opus (isConfigSupported) a
// client neither offers nor sends it: the link stays f32, and the room falls back the usual way (hd-degrade, auto-opus).
// Concealment: WebCodecs has no decoder entry for a lost frame (no PLC/FEC call). A missing interval the receiver
// detects (gapFrames) is filled with the last decoded frame, repeated and faded out, instead of a hard cut to silence.
export const OPUS_DEFAULTS=Object.freeze({bitrate:128000,frameMs:10});
export function opusEncoderConfig({rate,channels,bitrate=OPUS_DEFAULTS.bitrate,frameMs=OPUS_DEFAULTS.frameMs}){
 return{codec:'opus',sampleRate:rate,numberOfChannels:channels,bitrate,bitrateMode:'variable',opus:{frameDuration:frameMs*1000,complexity:5,application:'lowdelay',signal:'music',usedtx:false,useinbandfec:false}};
}
const decoderConfig=(rate,channels)=>({codec:'opus',sampleRate:rate,numberOfChannels:channels});
// Can this runtime decode (receiver offer) / encode (sender) Opus here? Both are probed, never assumed.
export async function opusSupport(scope=globalThis,{rate=48000,channels=2,frameMs=10}={}){
 const out={decode:false,encode:false};
 try{out.decode=typeof scope.AudioDecoder==='function'&&(await scope.AudioDecoder.isConfigSupported(decoderConfig(rate,channels))).supported===true;}catch{}
 try{out.encode=typeof scope.AudioEncoder==='function'&&(await scope.AudioEncoder.isConfigSupported(opusEncoderConfig({rate,channels,frameMs}))).supported===true;}catch{}
 return out;
}
// One encoder per captured source. feed() takes the capture block (interleaved float32, its source frame);
// onFrame({opus, frame, frames}) gets each Opus frame with the source frame it starts at.
export class OpusSourceEncoder{
 constructor({rate,channels,bitrate,frameMs,onFrame,onError=()=>{},scope=globalThis}){
  const normalizedBitrate=Number.isInteger(bitrate)&&bitrate>=16000&&bitrate<=256000?bitrate:OPUS_DEFAULTS.bitrate;
  const normalizedFrameMs=[5,10,20].includes(frameMs)?frameMs:OPUS_DEFAULTS.frameMs;
  Object.assign(this,{rate,channels,onFrame,onError,scope,bitrate:normalizedBitrate,frameMs:normalizedFrameMs});this.frames=Math.round(rate*this.frameMs/1000);this.failed=false;this.dropped=0;this.encoded=0;
  try{this.codec=new scope.AudioEncoder({output:chunk=>this.output(chunk),error:error=>this.fail(error)});this.codec.configure(opusEncoderConfig({rate,channels,bitrate:this.bitrate,frameMs:this.frameMs}));}catch(error){this.fail(error);}
 }
 setBitrate(bitrate){
  if(this.failed||!Number.isInteger(bitrate)||bitrate<16000||bitrate>256000||bitrate===this.bitrate)return false;
  const config=opusEncoderConfig({rate:this.rate,channels:this.channels,bitrate,frameMs:this.frameMs});
  try{this.codec.configure(config);this.bitrate=bitrate;return true;}
  catch{
   try{
    try{if(this.codec?.state!=='closed')this.codec?.close();}catch{}
    this.codec=new this.scope.AudioEncoder({output:chunk=>this.output(chunk),error:error=>this.fail(error)});
    this.codec.configure(config);
    this.bitrate=bitrate;
    return true;
   }catch(error){this.fail(error);return false;}
  }
 }
 feed(samples,frame){
  if(this.failed)return false;
  // A backed-up encoder (busy Worker) would only add delay: drop input instead and let the receiver see the hole.
  if(this.codec.encodeQueueSize>4){this.dropped++;return false;}
  try{const data=new this.scope.AudioData({format:'f32',sampleRate:this.rate,numberOfFrames:samples.length/this.channels,numberOfChannels:this.channels,timestamp:Math.round(frame*1e6/this.rate),data:samples});this.codec.encode(data);data.close();return true;}
  catch(error){this.fail(error);return false;}
 }
 output(chunk){
  const opus=new Uint8Array(chunk.byteLength);chunk.copyTo(opus);this.encoded++;
  const frame=Math.max(0,Math.round(chunk.timestamp*this.rate/1e6)),frames=Number.isFinite(chunk.duration)&&chunk.duration>0?Math.round(chunk.duration*this.rate/1e6):this.frames;
  try{this.onFrame({opus,frame,frames});}catch(error){this.onError(error);}
 }
 fail(error){if(this.failed)return;this.failed=true;try{this.codec?.close();}catch{}this.onError(error instanceof Error?error:Error(String(error)));}
 close(){this.failed=true;try{if(this.codec?.state!=='closed')this.codec?.close();}catch{}}
}
// One decoder per received source (WorkerPlayback slot). decode(packet) keeps the packet order; onPacket gets the
// packet with its decoded interleaved samples (channels of the packet), concealment for a detected gap prepended.
export class OpusSourceDecoder{
 constructor({rate,channels,onPacket,onError=()=>{},scope=globalThis,fadeFrames=Math.round(rate*.005)}){
  Object.assign(this,{rate,channels,onPacket,onError,scope,fadeFrames});this.pending=[];this.last=null;this.failed=false;this.decoded=0;this.concealedFrames=0;this.errors=0;this.open();
 }
 open(){
  try{this.codec=new this.scope.AudioDecoder({output:data=>this.output(data),error:error=>this.fail(error)});this.codec.configure(decoderConfig(this.rate,this.channels));this.failed=false;}
  catch(error){this.fail(error);}
 }
 decode(packet){
  if(this.failed||this.codec?.state==='closed'){this.pending=[];this.open();if(this.failed)return false;}
  try{this.pending.push(packet);this.codec.decode(new this.scope.EncodedAudioChunk({type:'key',timestamp:Math.round(packet.frame*1e6/this.rate),data:packet.opus}));return true;}
  catch(error){this.pending.pop();this.fail(error);return false;}
 }
 output(data){
  const packet=this.pending.shift();
  try{
   if(!packet)return;const frames=data.numberOfFrames,channels=this.channels,out=new Float32Array(frames*channels),plane=new Float32Array(frames);
   for(let c=0;c<channels;c++){data.copyTo(plane,{planeIndex:Math.min(c,data.numberOfChannels-1),format:'f32-planar'});for(let f=0;f<frames;f++)out[f*channels+c]=plane[f];}
   this.decoded++;const gap=Number.isSafeInteger(packet.gapFrames)&&packet.gapFrames>0?packet.gapFrames:0;
   let samples=out,frame=packet.frame;const conceal=gap>0&&!!this.last&&gap<=this.rate*.08;
   if(conceal){samples=new Float32Array((gap+frames)*channels);const last=this.last,lastFrames=last.length/channels;
    // repeat the last decoded frame over the hole, faded out over the hole's length, then the new frame
    for(let f=0;f<gap;f++){const g=1-(f+1)/(gap+1),src=(lastFrames-gap%lastFrames+f)%lastFrames;for(let c=0;c<channels;c++)samples[f*channels+c]=last[src*channels+c]*g;}
    // short fade-in of the new frame against the faded tail
    const fi=Math.min(this.fadeFrames,frames);for(let f=0;f<frames;f++){const g=f<fi?(f+1)/(fi+1):1;for(let c=0;c<channels;c++)samples[(gap+f)*channels+c]=out[f*channels+c]*g;}
    frame=packet.frame-gap;this.concealedFrames+=gap;}
   this.last=out;
   const{opus:_o,format:_f,red:_r,...rest}=packet;this.onPacket({...rest,frame,gapFrames:conceal?0:packet.gapFrames,samples});
  }catch(error){this.onError(error);}finally{data.close();}
 }
 fail(error){this.errors++;this.failed=true;this.pending=[];try{if(this.codec?.state!=='closed')this.codec?.close();}catch{}this.onError(error instanceof Error?error:Error(String(error)));}
 close(){this.failed=true;this.pending=[];try{if(this.codec?.state!=='closed')this.codec?.close();}catch{}}
 snapshot(){return{decoded:this.decoded,concealedFrames:this.concealedFrames,errors:this.errors};}
}
