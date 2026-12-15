// A smooth camera picture first. Measured 03.12.2026 in the Mac app, one desktop guest, fast
// local link, 4K camera, VP8 in software: the picture climbs 540p → 720p → 1080p at 30 fps
// within 45 s, then on to 1440p at 12–16 fps and 4K at 5–16 fps, with 180–300 % CPU; the
// browser never reports a processor limit, and a desktop receiver sets no limit of its own.
// Each camera sender therefore gets a ceiling for its long side from what its encoder does:
//  - software or not yet known encoder: 1920 (1080p still ran at 24–30 fps, 1440p did not);
//  - hardware encoder: the capture size (VideoToolbox sent 1440p–4K at 24–29 fps);
//  - HQ wish of the receiver: the capture size as before (since 6.12.2026 at most 2560, camera-format.js);
//  - in every case a guard: sent frames below 70 % of the camera's rate for three rounds of
//    three seconds, above 720p and not explained by the link, lowers the ceiling one notch
//    (… 2560 → 1920 → 1280). After a quiet minute it tries one notch up; a failed try waits
//    twice as long. A hardware encoder reporting a processor limit for four rounds is
//    lowered the same way (reason cpu) instead of being moved to software.
// The stricter of this ceiling and the receiver's own limit applies; the weak-link steps stay
// on top. A screen or the shared browser picture has no ceiling: its text needs the pixels,
// and its low frame rate comes from a still picture, not from the encoder.
export const CEILING_NOTCHES=[2560,1920,1280];
export const SOFTWARE_LONG_SIDE=1920;
// null = the capture size. One place to hold a hardware encoder to, say, 1920 as well.
// 3.12.2026 (Rafael: low latency, stable picture): hardware goes to 1440p, not the full 4K capture – sharper than the old steady state,
// gentle on the guests' decoders; the HQ button still gives the full capture size (held to 2560 since 6.12.2026).
export const HARDWARE_LONG_SIDE=2560;
// The encoder kind counts only after three rounds in a row, and never from small pictures:
// while the picture is small (bandwidth, ramp-up) the browser hands single frames to the software
// encoder, and a ceiling that followed every such round rewrote the sender every few seconds and
// kept the picture from ever growing (Mac app, 03.12.2026: 320×180 for a whole call).
const KIND={rounds:3,minLong:640};
const GUARD={share:.7,rounds:3,cpuRounds:4,good:.9,waitMs:60000,maxWaitMs:600000,trialMs:30000,minSourceFps:10};
const hardwareNames=/videotoolbox|mediafoundation|mediacodec|vaapi|nvenc|qsv|amf|d3d11|v4l2|external|hardware/i,softwareNames=/libvpx|openh264|libaom|ffmpeg|svt|rav1e|software/i;
// Test switch, never set by the product: localStorage '8020-video-ceiling' = a long side
// (320–7680) or 'none'. It replaces every rule here for all camera senders while it is set.
export function readCeilingPin(storage){
 let value=null;try{value=storage?.getItem('8020-video-ceiling');}catch{}
 if(value==='none')return Infinity;const long=Number(value);
 return value!==null&&value!==''&&Number.isInteger(long)&&long>=320&&long<=7680?long:null;
}
export class VideoCeiling{
 constructor({now=()=>performance.now(),hardwareLong=HARDWARE_LONG_SIDE,kindRounds=KIND.rounds}={}){this.now=now;this.hardwareLong=hardwareLong;this.kindRounds=kindRounds;this.senders=new WeakMap();this.pin=null;}
 // True when the test switch changed.
 setPin(pin){if(pin===this.pin)return false;this.pin=pin;return true;}
 entry(sender){let entry=this.senders.get(sender);if(!entry){entry={encoder:'unknown',guard:null,low:0,cpu:0,kindSeen:null,kindRounds:0,goodSince:null,waitMs:GUARD.waitMs,trialAt:-Infinity,hq:false};this.senders.set(sender,entry);}return entry;}
 tracked(sender){return this.senders.has(sender);}
 // The guard has lowered this sender's picture at least once (video-h264.js judges the frame rate only then).
 stepped(sender){return this.senders.get(sender)?.stepped===true;}
 // Ceiling for the long side of this camera sender now; null = the capture size.
 // expectHardware: hardware H.264 is chosen for this sender (video-h264.js). That choice and its
 // one verdict decide the ceiling then, not the encoder name of a single round.
 long(sender,{hq=false,expectHardware=false}={}){
  const entry=this.entry(sender);entry.hq=hq;entry.expect=expectHardware;
  if(this.pin!==null)return Number.isFinite(this.pin)?this.pin:null;
  const base=hq?Infinity:entry.encoder==='hardware'||expectHardware?this.hardwareLong??Infinity:SOFTWARE_LONG_SIDE,long=Math.min(base,entry.guard??Infinity);
  return Number.isFinite(long)?long:null;
 }
 // What a hardware encoder would be allowed on this sender now (the size its hardware question is asked for); null = the capture size.
 hardwareLimit(sender,{hq=false}={}){const entry=this.entry(sender);if(this.pin!==null)return Number.isFinite(this.pin)?this.pin:null;const long=Math.min(hq?Infinity:this.hardwareLong??Infinity,entry.guard??Infinity);return Number.isFinite(long)?long:null;}
 // Three-second round with this sender's entry of videoSendSnapshot(). Returns
 // {long,reason,fps,srcFps} when the ceiling changed (or the encoder kind became known).
 observe(sender,row,{level=0}={}){
  const entry=this.senders.get(sender);if(!entry||!row)return null;
  const before=this.long(sender,{hq:entry.hq,expectHardware:entry.expect}),fps=Number.isFinite(row.framesPerSecond)?row.framesPerSecond:null,srcFps=Number.isFinite(row.sourceFramesPerSecond)?row.sourceFramesPerSecond:null;
  const result=reason=>({long:this.long(sender,{hq:entry.hq,expectHardware:entry.expect}),reason,...(entry.expect?{h264:true}:{}),fps:fps===null?null:Math.round(fps*10)/10,srcFps:srcFps===null?null:Math.round(srcFps*10)/10});
  const encoder=row.powerEfficient===true||row.powerEfficient!==false&&hardwareNames.test(row.encoder??'')?'hardware':row.powerEfficient===false||softwareNames.test(row.encoder??'')?'software':null;
  const sentLong=Math.max(row.encodedWidth??0,row.encodedHeight??0);
  if(!encoder||sentLong<KIND.minLong||!(fps>0)||!(row.framesEncoded>0)||encoder===entry.encoder){entry.kindSeen=null;entry.kindRounds=0;}
  else{
   if(entry.kindSeen!==encoder){entry.kindSeen=encoder;entry.kindRounds=0;}
   if(++entry.kindRounds>=this.kindRounds){
    // A hardware encoder that gives up above some size would otherwise go round in circles
    // (hardware → large → software → 1080p → hardware …): it stays at 1080p and goes up only by the slow tries.
    if(encoder==='software'&&entry.encoder==='hardware'&&!entry.expect&&sentLong>SOFTWARE_LONG_SIDE){const now=this.now();entry.guard=Math.min(entry.guard??Infinity,SOFTWARE_LONG_SIDE);entry.waitMs=now-entry.trialAt<GUARD.trialMs?Math.min(entry.waitMs*2,GUARD.maxWaitMs):GUARD.waitMs;entry.goodSince=null;}
    const first=entry.encoder==='unknown';entry.encoder=encoder;entry.kindSeen=null;entry.kindRounds=0;entry.low=0;
    // Reported when it changes the ceiling, and once when the kind becomes known at all.
    if(first||this.long(sender,{hq:entry.hq,expectHardware:entry.expect})!==before)return result(encoder);
   }
  }
  const sending=level===0&&row.encodings?.every(e=>e.active!==false)!==false&&srcFps>=GUARD.minSourceFps&&fps!==null&&row.qualityLimitationReason!=='bandwidth';
  if(!sending){entry.low=0;entry.cpu=0;entry.goodSince=null;return null;}
  const sent=Math.max(row.encodedWidth??0,row.encodedHeight??0),now=this.now();
  // A hardware encoder that reports a processor limit gets a smaller picture, never the software encoder.
  const slow=fps<GUARD.share*srcFps,short=entry.encoder==='hardware'&&row.qualityLimitationReason==='cpu';
  if((slow||short)&&sent>CEILING_NOTCHES.at(-1)){
   entry.goodSince=null;entry.low=slow?entry.low+1:0;entry.cpu=short?entry.cpu+1:0;
   if(entry.low<GUARD.rounds&&entry.cpu<GUARD.cpuRounds)return null;
   const reason=entry.low>=GUARD.rounds?'fps':'cpu';entry.low=0;entry.cpu=0;entry.stepped=true;entry.guard=CEILING_NOTCHES.find(notch=>notch<sent)??CEILING_NOTCHES.at(-1);
   // The try upwards did not hold: wait twice as long before the next one.
   entry.waitMs=now-entry.trialAt<GUARD.trialMs?Math.min(entry.waitMs*2,GUARD.maxWaitMs):GUARD.waitMs;
   return this.long(sender,{hq:entry.hq,expectHardware:entry.expect})===before?null:result(reason);
  }
  entry.low=0;entry.cpu=0;
  if(entry.guard===null)return null;
  if(fps<GUARD.good*srcFps||row.qualityLimitationReason==='cpu'){entry.goodSince=null;return null;}
  entry.goodSince??=now;if(now-entry.goodSince<entry.waitMs)return null;
  const at=CEILING_NOTCHES.indexOf(entry.guard);entry.guard=at>0?CEILING_NOTCHES[at-1]:null;entry.goodSince=null;entry.trialAt=now;
  return this.long(sender,{hq:entry.hq,expectHardware:entry.expect})===before?null:result('recovered');
 }
}
