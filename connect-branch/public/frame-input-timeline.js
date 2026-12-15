// AudioData timestamps from independent tracks do not establish one clock.
// This candidate counts samples and calibrates queued startup arrival bounds once.
// It does not recover omitted samples or compensate independent hardware drift.
export class CountedFrameTimeline {
 constructor(rate){if(!Number.isInteger(rate)||rate<8000||rate>192000)throw Error('Invalid input rate');this.rate=rate;this.frames=0;this.origin=null;this.earliestOrigin=null;this.calibrated=false;this.firstArrival=null;this.previousRawEnd=null;this.stats={rawBackwardJumps:0,maxRawGapMs:0,maxArrivalLateMs:0};}
 stamp({timestamp,frames},arrival){
  if(!Number.isFinite(timestamp)||!Number.isFinite(arrival)||!Number.isInteger(frames)||frames<1||frames>8192)throw Error('Invalid input clock');
  const duration=frames/this.rate*1e6;
  if(this.origin===null){this.origin=arrival-duration;this.firstArrival=arrival;}
  if(this.previousRawEnd!==null){const diff=timestamp-this.previousRawEnd;if(diff < -1000)this.stats.rawBackwardJumps++;this.stats.maxRawGapMs=Math.max(this.stats.maxRawGapMs,diff/1000);}
  this.previousRawEnd=timestamp+duration;
  const start=this.origin+this.frames/this.rate*1e6;this.frames+=frames;this.lastEnd=this.origin+this.frames/this.rate*1e6;const candidate=arrival-this.frames/this.rate*1e6;this.earliestOrigin=this.earliestOrigin===null?candidate:Math.min(this.earliestOrigin,candidate);
  this.stats.maxArrivalLateMs=Math.max(this.stats.maxArrivalLateMs,(arrival-this.lastEnd)/1000);return start;
 }
 calibrate(){if(this.calibrated||this.origin===null)throw Error('Input calibration unavailable');const shift=this.earliestOrigin-this.origin;this.origin=this.earliestOrigin;this.lastEnd+=shift;this.calibrated=true;this.stats.maxArrivalLateMs=0;return shift;}
 snapshot(){return{...this.stats,frames:this.frames,firstArrival:this.firstArrival,lastEnd:this.lastEnd,calibrated:this.calibrated};}
}
