// On a clock without a device (sink "none") every render hiccup leaves audio
// queued inside MediaStream source nodes for good: measured 6 -> 37-57 ms. The
// context clock then lags behind real time by the same amount. Report such a
// slip so the caller can recreate the source nodes, which drops the queue.
export class RenderSlip{
 constructor({suddenMs=12,totalMs=30,windowSamples=6,minGapMs=10000}={}){Object.assign(this,{suddenMs,totalMs,windowSamples,minGapMs});this.records=new WeakMap();this.slipMs=null;this.sudden=null;}
 observe(context,now){
  if(!context||context.state!=='running'||context.sinkId?.type!=='none'||!Number.isFinite(context.currentTime)||!Number.isFinite(now)){if(context)this.records.delete(context);return false;}
  let r=this.records.get(context);if(!r||now-r.at>2500||now<=r.at||context.currentTime<r.time){r={window:[],previous:null,reference:null,last:r?.last??-Infinity};this.records.set(context,r);}
  r.at=now;r.time=context.currentTime;r.window.push(context.currentTime*1000-now);
  if(r.window.length<this.windowSamples)return false;
  // Page timers only ever read the clock late; the maximum is the true offset.
  const offset=Math.max(...r.window);r.window=[];
  const previous=r.previous;r.previous=offset;
  if(previous===null){r.reference=offset;return false;}
  r.reference=Math.max(r.reference,offset);
  // Right after a hiccup wait one window, so the new queue level is final.
  if(previous-offset>=this.suddenMs){r.pending=true;return false;}
  if(!(r.pending||r.reference-offset>=this.totalMs)||now-r.last<this.minGapMs)return false;
   // For the log only: how far the clock fell behind since the last report.
  this.slipMs=Math.round((r.reference-offset)*10)/10;this.sudden=r.pending===true;
  r.pending=false;r.reference=offset;r.last=now;return true;
 }
}
