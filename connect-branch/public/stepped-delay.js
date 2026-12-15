// A gliding DelayNode plays sound faster, slower or backwards while it moves.
// Two fixed taps and a short crossfade change the delay without any pitch change.
export class SteppedDelay{
 constructor(context,{maxSeconds=1,fadeSeconds=.03}={}){
  this.context=context;this.fade=fadeSeconds;this.ms=0;this.busyUntil=0;this.wanted=null;this.timer=null;this.active=0;
  this.input=context.createGain();this.output=context.createGain();
  this.taps=[0,1].map(i=>{const delay=context.createDelay(maxSeconds),gain=context.createGain();gain.gain.value=i?0:1;this.input.connect(delay).connect(gain).connect(this.output);return{delay,gain};});
 }
 set(ms,{schedule=(fn,wait)=>globalThis.setTimeout(fn,wait),immediate=false}={}){
  const value=Math.max(0,Math.min(1000,Number(ms)||0));
  if(immediate&&this.ms===0&&this.busyUntil===0){this.taps[0].delay.delayTime.value=value/1000;this.ms=value;return true;}
  const now=this.context.currentTime;
  if(now<this.busyUntil){this.wanted=value;if(this.timer===null)this.timer=schedule(()=>{this.timer=null;const next=this.wanted;this.wanted=null;if(next!==null)this.set(next,{schedule});},Math.ceil((this.busyUntil-now)*1000)+10);return false;}
  if(value===this.ms)return false;
  const from=this.taps[this.active],to=this.taps[1-this.active];
  to.delay.delayTime.setValueAtTime(value/1000,now);
  // Let the idle tap settle before it becomes audible.
  const at=now+.01,end=at+this.fade;
  for(const [tap,a,b]of [[from,1,0],[to,0,1]]){tap.gain.gain.cancelScheduledValues(now);tap.gain.gain.setValueAtTime(a,at);tap.gain.gain.linearRampToValueAtTime(b,end);}
  this.active=1-this.active;this.ms=value;this.busyUntil=end;return true;
 }
 connect(node){this.output.connect(node);return node;}
 dispose(){if(this.timer!==null)globalThis.clearTimeout(this.timer);this.timer=null;for(const node of [this.input,this.output,...this.taps.flatMap(t=>[t.delay,t.gain])])try{node.disconnect();}catch{}}
}
// Follow the typical value, not every wobble: the median of the last readings,
// and at most one audible change in a while. In a lesson on an overloaded Mac the
// former rule changed the delay 253 times in 100 minutes.
export class SettledDelay{
 constructor({threshold=40,window=12,minGapMs=45000,first=3,now=()=>performance.now()}={}){Object.assign(this,{threshold,window,minGapMs,first,now});this.rows=[];this.changedAt=-Infinity;}
 next(current,measured){
  if(!Number.isFinite(measured))return current;
  this.rows.push(measured);if(this.rows.length>this.window)this.rows.shift();
  const sorted=[...this.rows].sort((a,b)=>a-b),median=Math.round(sorted[sorted.length>>1]);
  if(this.changedAt===-Infinity){if(this.rows.length<this.first)return current;this.changedAt=this.now();return median;}
  if(this.rows.length<this.window||this.now()-this.changedAt<this.minGapMs||Math.abs(median-current)<this.threshold)return current;
  this.changedAt=this.now();return median;
 }
 reset(){this.rows=[];this.changedAt=-Infinity;}
}
