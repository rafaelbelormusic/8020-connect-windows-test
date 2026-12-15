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
//  - It is a floor, not a ceiling: while 360p is easy for the encoder the held picture grows again in steps (SIZES), up
//    to the size the other rules allow, and shrinks again before the frame rate does. High bitrate (releaseKbit) ends
//    the hold. Both were needed (cloud, 11.12.2026, 5 guests, calm picture): with the bitrate alone the picture stayed at
//    360p where 541p fit into 340 kbit/s; handing it back to the browser at 190 kbit/s sent it to 203p first.
//  - A tier whose own size is 360p (group-tier.js) is held from the start; there is no room below it.
//  - Sound first stays with link-adapt.js: its bitrate caps apply here too, and its level 3 pauses the camera.
export const FLOOR_SHORT=360;
export const FLOOR_FROM_GUESTS=3;
// guests: in the room now; held: guests the current tier stands for (it outlasts a guest who leaves by 20 s).
export const floorApplies=(guests,held=0,from=FLOOR_FROM_GUESTS)=>Math.max(guests||0,held||0)>=from;
// Bits per pixel and frame a moving picture needs; below it the frame rate goes down, not the size.
export const FLOOR_BITS=.055;
// How hard the encoder has to work for this picture: its quantizer between the two marks at which the browser itself
// would enlarge (0) and shrink (1) a picture (libwebrtc quality scaler, per codec). A calm picture (a teacher at the
// instrument) is easy at very little bitrate. Below ROOM a larger picture fits, below CALM the frame rate climbs
// whatever the bitrate, up to EASY it stays. Cloud, 11.12.2026, VP8: calm picture 360p25 at 123 kbit/s .3, film 1.0.
export const ROOM=.25,CALM=.42,EASY=.7;
const QP_MARKS={vp8:[29,95],h264:[24,37],h265:[24,37],vp9:[149,205],av1:[145,205]};
// Short sides of the held picture between 360p and what the other rules allow. 405 is the size the browser itself picks
// on a 400 kbit/s link for a calm 540p picture; 432 was tried and did not hold there.
export const SIZES=[360,405,540,720];
export const FPS_STEPS=[24,20,15,12,10,8,6,5];
const RULE={startMs:12000,holdMs:20000,maxHoldMs:320000,relapseMs:60000,releaseKbit:600,roomKbit:120,growMs:6000,settleMs:7000,releaseRounds:3,upRounds:2,reached:.97};
const shortOf=(w,h)=>w>0&&h>0?Math.min(w,h):null;
// Scale that puts the short side at 360 (never enlarges; rounded down so that it is not 359).
export function floorScale({width,height}={}){const short=shortOf(width,height);return short&&short>FLOOR_SHORT?Math.max(1,Math.floor(short/FLOOR_SHORT*100)/100):1;}
// Frame rate for this bitrate at the held size.
export function floorFps(kbit,{width,height}={}){
 const scale=floorScale({width,height}),pixels=width>0&&height>0?width*height/scale/scale:640*360;
 const fps=kbit*1000/(pixels*FLOOR_BITS);return FPS_STEPS.find(step=>step<=fps)??FPS_STEPS.at(-1);
}
// Strain of the frames encoded since the last round (see ROOM); null = the browser does not say.
export function encoderStrain(row,last){
 const marks=QP_MARKS[String(row?.codec??'').toLowerCase().replace('video/','')],frames=row?.framesEncoded-last?.frames,sum=row?.qpSum-last?.sum;
 return marks&&row.codec===last?.codec&&frames>0&&sum>=0?(sum/frames-marks[0])/(marks[1]-marks[0]):null;
}
export class VideoFloor{
 constructor({now=()=>performance.now(),...rule}={}){this.now=now;Object.assign(this,RULE,rule);this.senders=new WeakMap();}
 entry(sender){let entry=this.senders.get(sender);if(!entry){entry={held:false,fps:FPS_STEPS[0],since:null,reached:false,up:0,good:0,wait:this.holdMs,changedAt:-Infinity,releasedAt:-Infinity,short:FLOOR_SHORT,top:FLOOR_SHORT,grewAt:-Infinity,sizedAt:-Infinity,growWait:this.growMs,easy:0};this.senders.set(sender,entry);}return entry;}
 // The floor does not apply (any more): nothing of it may remain.
 forget(sender){this.senders.delete(sender);}
 hold(entry){entry.held=true;entry.short=FLOOR_SHORT;entry.easy=0;entry.sizedAt=this.now();}
 // What this camera sender has to do now. scale: the scale every other rule asks for; level: step of link-adapt.js for
 // this link; fresh: this sender has not sent anything yet. Returns {scale,fps,hold}; hold: keep the size
 // (maintain-resolution); fps null = no cap from here.
 limit(sender,size,scale=1,{level=0,fresh=false}={}){
  const first=!this.senders.has(sender),entry=this.entry(sender),most=floorScale(size);entry.size=size;entry.level=level;if(first&&!fresh)entry.reached=true;
  // No other rule may ask for less than 360p either (a very wide camera within the tier's long side).
  const wanted=Math.min(scale,most),fixed=most>1&&wanted>=most*.95;
  if(first&&fresh&&!fixed&&most>1){this.hold(entry);entry.wait=0;entry.changedAt=this.now();entry.fps=FPS_STEPS[1];}
  // From step 2 on (150 kbit/s or paused) the link carries no more than 360p, and after a pause the browser would begin
  // again at 180p. Step 1 lifts the size of a 360p tier: the picture would fall right then.
  if(!entry.held&&!fixed&&(level>=2||level===1&&entry.fixed)){if(!entry.fixed)entry.fps=entry.strain!=null&&entry.strain<CALM?FPS_STEPS[0]:FPS_STEPS.find(step=>step<=10);this.hold(entry);entry.wait=this.holdMs;entry.changedAt=this.now();entry.up=entry.good=0;}
  entry.fixed=fixed;entry.top=shortOf(size?.width,size?.height)/wanted;
  return entry.held||fixed?{scale:entry.held&&entry.short>FLOOR_SHORT?Math.max(wanted,Math.floor(most*FLOOR_SHORT/entry.short*100)/100):most,fps:entry.fps,hold:true}:{scale:wanted,fps:null,hold:false};
 }
 // The frame rate of this sender is low on purpose: the judges of encoder and camera (video-h264.js, video-ceiling.js)
 // must not take that for a fault.
 slowed(sender){const entry=this.senders.get(sender);return!!entry&&(entry.held||entry.fixed===true)&&entry.fps<FPS_STEPS[0];}
 // Three-second round with this sender's row of videoSendSnapshot(). Returns {held,fps,reason,kbit} on a change.
 observe(sender,row){
  const entry=this.senders.get(sender),now=this.now();if(!entry||!row)return null;
  const short=shortOf(row.encodedWidth,row.encodedHeight),source=shortOf(row.sourceWidth,row.sourceHeight),active=row.encodings?.every(e=>e.active!==false)!==false;
  const strain=encoderStrain(row,entry.last);entry.last={frames:row.framesEncoded,sum:row.qpSum,codec:row.codec};if(strain!==null)entry.strain=strain;
  if(!active||!short||!source){entry.since=null;entry.up=entry.good=0;return null;}
  entry.since??=now;
  const kbit=Number.isFinite(row.targetBitrate)?row.targetBitrate/1000:null,least=Math.min(FLOOR_SHORT,source)*this.reached,change=reason=>({held:entry.held,short:entry.held?Math.round(entry.short):entry.fixed?FLOOR_SHORT:null,fps:entry.held||entry.fixed?entry.fps:null,reason,kbit:kbit===null?null:Math.round(kbit)});
  if(!entry.held&&!entry.fixed){
   if(short>=least){entry.reached=true;return null;}
   // Every call starts small and climbs within seconds: that is not a weak link yet.
   if(!entry.reached&&(now-entry.since<this.startMs||kbit>=this.releaseKbit))return null;
   entry.wait=now-entry.releasedAt<this.relapseMs?Math.min(Math.max(entry.wait*2,this.holdMs),this.maxHoldMs):this.holdMs;
   this.hold(entry);entry.changedAt=now;entry.up=entry.good=0;entry.fps=strain!==null&&strain<CALM?FPS_STEPS[0]:kbit===null?15:floorFps(kbit,entry.size);return change('below-360p');
  }
  if(kbit===null)return null;
  const budget=floorFps(kbit,entry.size),calm=strain!==null&&strain<CALM,fps=calm?Math.max(budget,FPS_STEPS[Math.max(0,FPS_STEPS.indexOf(entry.fps)-2)]):strain!==null&&strain<EASY?Math.max(budget,entry.fps):budget;
  if(entry.held&&now-entry.changedAt>=entry.wait){
   entry.good=kbit>=this.releaseKbit?entry.good+1:0;
   if(entry.good>=this.releaseRounds){entry.held=false;entry.reached=false;entry.since=now;entry.releasedAt=now;entry.good=entry.up=0;entry.fps=FPS_STEPS[0];return change('recovered');}
  }
  const size=entry.held?this.resize(entry,{strain,kbit,now}):null;if(size)return change(size);if(entry.held&&entry.short>FLOOR_SHORT&&fps<=entry.fps)return null;
  if(fps<entry.fps){entry.fps=fps;entry.up=0;return change('bitrate');}
  if(fps>entry.fps){entry.next=entry.up?Math.min(entry.next,fps):fps;if(++entry.up>=(calm?1:this.upRounds)){entry.up=0;entry.fps=entry.next;return change('bitrate');}}else entry.up=0;
  return null;
 }
 // A held picture grows one step while it is easy for the encoder, and gives the size back before any frame is dropped.
 resize(entry,{strain,kbit,now}){
  if(entry.short>entry.top)entry.short=Math.max(FLOOR_SHORT,entry.top);
  const sizes=[...SIZES.filter(size=>size<entry.top*.97),...(entry.top>FLOOR_SHORT?[entry.top]:[])],at=sizes.findIndex(size=>size>=entry.short-1);
  // The key frame of a new size costs the quantizer for a moment: the first two rounds say nothing about the size,
  // and one hard round alone (movement, a lost packet) does not either.
  entry.hard=strain!==null&&strain>=EASY&&now-entry.sizedAt>=this.settleMs?(entry.hard??0)+1:0;
  if(entry.short>FLOOR_SHORT&&(entry.hard>=2||kbit<entry.sizeKbit*.6||entry.level>=2||at<0)){
   // A step that did not hold: the next one waits twice as long.
   entry.growWait=now-entry.grewAt<this.relapseMs?Math.min(entry.growWait*2,this.maxHoldMs):this.growMs;
   entry.short=kbit<entry.sizeKbit*.6||entry.level>=2||at<1?FLOOR_SHORT:sizes[at-1];entry.sizedAt=now;entry.sizeKbit=kbit;entry.easy=0;return 'smaller';
  }
  entry.easy=strain!==null&&strain<ROOM&&entry.fps>=FPS_STEPS[1]&&kbit>=this.roomKbit&&!(entry.level>=2)?entry.easy+1:0;
  if(entry.easy<2||now-entry.sizedAt<entry.growWait||at<0||at+1>=sizes.length)return null;
  entry.short=sizes[at+1];entry.grewAt=entry.sizedAt=now;entry.sizeKbit=kbit;entry.easy=0;return 'larger';
 }
}
