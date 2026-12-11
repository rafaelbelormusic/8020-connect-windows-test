// The host's camera picture to a guest does not go below 360p (Rafael, 11.12.2026). 360p is the SHORT side, so
// portrait and 4:3 cameras count the same.
// Why it did: every camera sender runs with degradationPreference 'maintain-framerate'. On a thin link the browser
// then keeps the frame rate and shrinks the picture by itself (540p → 360p → 270p → 180p); no rule of ours was
// involved. Measured 10.12.2026 in the Mac app with 7 guests: 480×270 at 22 fps, 181 kbit/s, limit 'bandwidth'.
// WebRTC has no smallest size, only the other preference: 'maintain-resolution' keeps the size and drops frames.
// So this sender is HELD at exactly 360p with 'maintain-resolution' while the link carries no more, and the
// frame rate follows the bitrate (FPS_STEPS). Enough bitrate again: the browser decides as before.
//  - Only from FLOOR_FROM_GUESTS guests on. Lessons with 1-2 guests keep today's behaviour on every link: there a
//    thin link gives 180p at 25 fps, the floor would make it 360p at 5-8 fps for a moving picture (measured 11.12.2026).
//    Set the constant to 1 to let it hold for everybody.
//  - The picture of a new guest starts at 360p instead of climbing from 180p.
//  - It is a floor, not a ceiling: the hold ends as soon as 360p is easy for the encoder (ROOM) or the bitrate is high
//    (releaseKbit). The bitrate alone was not enough: a calm picture fills 541p with 340 kbit/s and stayed at 360p
//    for good after one short drop (cloud, 11.12.2026, 5 guests, 600 kbit/s link, quantizer share .19 at 360p).
//  - A tier whose own size is 360p (group-tier.js) is held from the start; there is no room below it.
//  - Sound first stays with link-adapt.js: its bitrate caps apply here too, and its level 3 pauses the camera.
export const FLOOR_SHORT=360;
export const FLOOR_FROM_GUESTS=3;
// guests: in the room now; held: guests the current tier stands for (it outlasts a guest who leaves by 20 s).
export const floorApplies=(guests,held=0,from=FLOOR_FROM_GUESTS)=>Math.max(guests||0,held||0)>=from;
// Bits per pixel and frame a moving picture needs; below it the frame rate goes down, not the size.
export const FLOOR_BITS=.055;
// A calm picture (a teacher at the instrument) needs far less. The encoder says so itself: its quantizer as a share of
// the codec's scale. Below CALM the frame rate climbs whatever the bitrate, up to EASY it stays. Cloud measurement
// 11.12.2026, 300 kbit/s link: calm picture 360p25 at 123 kbit/s with .38; film scenes .7 and more.
export const CALM=.45,EASY=.6;
// At 360p and full frame rate with a share below this, a larger picture fits into the same bitrate.
export const ROOM=.32;
const QP_MAX={vp8:127,h264:51,h265:51,vp9:255,av1:255};
export const FPS_STEPS=[24,20,15,12,10,8,6,5];
const RULE={startMs:12000,holdMs:20000,maxHoldMs:320000,relapseMs:60000,releaseKbit:600,roomKbit:120,releaseRounds:3,upRounds:2,reached:.97};
const shortOf=(w,h)=>w>0&&h>0?Math.min(w,h):null;
// Scale that puts the short side at 360 (never enlarges; rounded down so that it is not 359).
export function floorScale({width,height}={}){const short=shortOf(width,height);return short&&short>FLOOR_SHORT?Math.max(1,Math.floor(short/FLOOR_SHORT*100)/100):1;}
// Frame rate for this bitrate at the held size.
export function floorFps(kbit,{width,height}={}){
 const scale=floorScale({width,height}),pixels=width>0&&height>0?width*height/scale/scale:640*360;
 const fps=kbit*1000/(pixels*FLOOR_BITS);return FPS_STEPS.find(step=>step<=fps)??FPS_STEPS.at(-1);
}
// Quantizer share of the frames encoded since the last round; null = the browser does not say.
export function quantizerShare(row,last){
 const max=QP_MAX[String(row?.codec??'').toLowerCase().replace('video/','')],frames=row?.framesEncoded-last?.frames,sum=row?.qpSum-last?.sum;
 return max&&row.codec===last?.codec&&frames>0&&sum>=0?sum/frames/max:null;
}
export class VideoFloor{
 constructor({now=()=>performance.now(),...rule}={}){this.now=now;Object.assign(this,RULE,rule);this.senders=new WeakMap();}
 entry(sender){let entry=this.senders.get(sender);if(!entry){entry={held:false,fps:FPS_STEPS[0],since:null,reached:false,up:0,good:0,wait:this.holdMs,changedAt:-Infinity,releasedAt:-Infinity};this.senders.set(sender,entry);}return entry;}
 // The floor does not apply (any more): nothing of it may remain.
 forget(sender){this.senders.delete(sender);}
 // What this camera sender has to do now. scale: the scale every other rule asks for; level: step of link-adapt.js for
 // this link; fresh: this sender has not sent anything yet. Returns {scale,fps,hold}; hold: keep the size
 // (maintain-resolution); fps null = no cap from here.
 limit(sender,size,scale=1,{level=0,fresh=false}={}){
  const first=!this.senders.has(sender),entry=this.entry(sender),most=floorScale(size);entry.size=size;entry.level=level;if(first&&!fresh)entry.reached=true;
  // No other rule may ask for less than 360p either (a very wide camera within the tier's long side).
  const wanted=Math.min(scale,most),fixed=most>1&&wanted>=most*.95;
  if(first&&fresh&&!fixed&&most>1){entry.held=true;entry.wait=0;entry.changedAt=this.now();entry.fps=FPS_STEPS[1];}
  // From step 2 on (150 kbit/s or paused) the link carries no more than 360p, and after a pause the browser would begin
  // again at 180p. Step 1 lifts the size of a 360p tier: the picture would fall right then.
  if(!entry.held&&!fixed&&(level>=2||level===1&&entry.fixed)){if(!entry.fixed)entry.fps=entry.share!=null&&entry.share<CALM?FPS_STEPS[0]:FPS_STEPS.find(step=>step<=10);entry.held=true;entry.wait=this.holdMs;entry.changedAt=this.now();entry.up=entry.good=0;}
  entry.fixed=fixed;
  return entry.held||fixed?{scale:most,fps:entry.fps,hold:true}:{scale:wanted,fps:null,hold:false};
 }
 // The frame rate of this sender is low on purpose: the judges of encoder and camera (video-h264.js, video-ceiling.js)
 // must not take that for a fault.
 slowed(sender){const entry=this.senders.get(sender);return!!entry&&(entry.held||entry.fixed===true)&&entry.fps<FPS_STEPS[0];}
 // Three-second round with this sender's row of videoSendSnapshot(). Returns {held,fps,reason,kbit} on a change.
 observe(sender,row){
  const entry=this.senders.get(sender),now=this.now();if(!entry||!row)return null;
  const short=shortOf(row.encodedWidth,row.encodedHeight),source=shortOf(row.sourceWidth,row.sourceHeight),active=row.encodings?.every(e=>e.active!==false)!==false;
  const share=quantizerShare(row,entry.last);entry.last={frames:row.framesEncoded,sum:row.qpSum,codec:row.codec};if(share!==null)entry.share=share;
  if(!active||!short||!source){entry.since=null;entry.up=entry.good=0;return null;}
  entry.since??=now;
  const kbit=Number.isFinite(row.targetBitrate)?row.targetBitrate/1000:null,least=Math.min(FLOOR_SHORT,source)*this.reached,change=reason=>({held:entry.held,fps:entry.held||entry.fixed?entry.fps:null,reason,kbit:kbit===null?null:Math.round(kbit)});
  if(!entry.held&&!entry.fixed){
   if(short>=least){entry.reached=true;return null;}
   // Every call starts small and climbs within seconds: that is not a weak link yet.
   if(!entry.reached&&(now-entry.since<this.startMs||kbit>=this.releaseKbit))return null;
   entry.wait=now-entry.releasedAt<this.relapseMs?Math.min(Math.max(entry.wait*2,this.holdMs),this.maxHoldMs):this.holdMs;
   entry.held=true;entry.changedAt=now;entry.up=entry.good=0;entry.fps=share!==null&&share<CALM?FPS_STEPS[0]:kbit===null?15:floorFps(kbit,entry.size);return change('below-360p');
  }
  if(kbit===null)return null;
  const budget=floorFps(kbit,entry.size),calm=share!==null&&share<CALM,fps=calm?Math.max(budget,FPS_STEPS[FPS_STEPS.indexOf(entry.fps)-1]??entry.fps):share!==null&&share<EASY?Math.max(budget,entry.fps):budget;
  // Room for more: judged on the picture itself, after half the wait, never while the link is held at step 2 or 3.
  const room=share!==null&&share<ROOM&&entry.fps>=FPS_STEPS[1]&&kbit>=this.roomKbit&&!(entry.level>=2);
  if(entry.held&&now-entry.changedAt>=entry.wait*(room?.5:1)){
   entry.good=kbit>=this.releaseKbit||room?entry.good+1:0;
   if(entry.good>=this.releaseRounds){entry.held=false;entry.reached=false;entry.since=now;entry.releasedAt=now;entry.good=entry.up=0;entry.fps=FPS_STEPS[0];return change('recovered');}
  }
  if(fps<entry.fps){entry.fps=fps;entry.up=0;return change('bitrate');}
  if(fps>entry.fps){entry.next=entry.up?Math.min(entry.next,fps):fps;if(++entry.up>=(calm?1:this.upRounds)){entry.up=0;entry.fps=entry.next;return change('bitrate');}}else entry.up=0;
  return null;
 }
}
