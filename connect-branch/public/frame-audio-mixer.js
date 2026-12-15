import {FrameAudioProcessing} from './frame-audio-processing.js';

// Quarantined fixed-rate mix. Timestamp alignment is a hypothesis to qualify
// against independent output capture, not a claim of synchronized device clocks.
export class FrameAudioMixer {
 constructor({rate=48000,maxSources=16,queueMs=250,ceiling=.98}={}){
  if(!Number.isInteger(rate)||rate<8000||rate>192000||!Number.isInteger(maxSources)||maxSources<1||maxSources>32||!Number.isFinite(queueMs)||queueMs<20||queueMs>1000)throw Error('Invalid mixer limits');
  Object.assign(this,{rate,maxSources,queueMs});this.sources=new Map();this.guard=new FrameAudioProcessing({rate,channels:2,ceiling});this.lastEnd=null;this.stats={mixedFrames:0,missingSourceFrames:0,retiredFrames:0,overflowFrames:0,backwardFrames:0};
 }
 add(id){if(typeof id!=='string'||!id||this.sources.has(id)||this.sources.size>=this.maxSources)throw Error('Invalid mix source');this.sources.set(id,{queue:[],frames:0,db:0,muted:false,processing:null,lastEnd:null});}
 remove(id){const s=this.sources.get(id);if(!s)return;this.stats.retiredFrames+=s.frames;this.sources.delete(id);}
 shiftBeforeStart(id,delta){if(this.lastEnd!==null||!Number.isFinite(delta))throw Error('Cannot shift a running mix');const s=this.source(id);for(const chunk of s.queue){chunk.timestamp+=delta;chunk.end+=delta;}if(s.lastEnd!==null)s.lastEnd+=delta;}
 gain(id,db){const s=this.source(id);if(!Number.isFinite(db)||db< -60||db>20)throw Error('Invalid source gain');s.db=db;s.processing?.setGain(db);}
 mute(id,value){const s=this.source(id);s.muted=value===true;if(s.processing)s.processing.muted=s.muted;}
 source(id){const s=this.sources.get(id);if(!s)throw Error('Unknown mix source');return s;}
 push(id,{timestamp,rate,planes}){
  const s=this.source(id);if(rate!==this.rate||!Number.isFinite(timestamp)||!Array.isArray(planes)||planes.length<1||planes.length>2||!planes[0]?.length||planes[0].length>8192||planes.some(v=>!(v instanceof Float32Array)||v.length!==planes[0].length))throw Error('Unsupported mix frame format');
  const frames=planes[0].length,end=timestamp+frames/rate*1e6;
  // A stale frame must not replace an already queued/current source timeline.
  if(s.lastEnd!==null&&timestamp<s.lastEnd-1e6/rate){this.stats.backwardFrames+=frames;return false;}
  if(!s.processing||s.processing.channels!==planes.length)s.processing=new FrameAudioProcessing({rate,channels:planes.length,db:s.db,muted:s.muted});
  const output=s.processing.process(planes);s.queue.push({timestamp,end,frames,planes:output});s.frames+=frames;s.lastEnd=end;
  const bound=Math.ceil(rate*this.queueMs/1000);
  while(s.frames>bound&&s.queue.length){const old=s.queue.shift();s.frames-=old.frames;this.stats.overflowFrames+=old.frames;}
  return true;
 }
 render(timestamp,frames){
  if(!Number.isFinite(timestamp)||!Number.isInteger(frames)||frames<1||frames>8192||this.lastEnd!==null&&timestamp<this.lastEnd-1e6/this.rate)throw Error('Invalid mix clock');
  const output=[new Float32Array(frames),new Float32Array(frames)],end=timestamp+frames/this.rate*1e6;
  for(const s of this.sources.values()){
   while(s.queue.length&&s.queue[0].end<=timestamp){const old=s.queue.shift();s.frames-=old.frames;this.stats.retiredFrames+=old.frames;}
   let covered=0;
   for(const chunk of s.queue){
    if(chunk.timestamp>=end)break;
    const begin=Math.max(0,Math.round((chunk.timestamp-timestamp)*this.rate/1e6));
    const skip=Math.max(0,Math.round((timestamp-chunk.timestamp)*this.rate/1e6));
    const count=Math.max(0,Math.min(frames-begin,chunk.frames-skip));
    for(let c=0;c<2;c++)for(let i=0;i<count;i++)output[c][begin+i]+=chunk.planes[c][skip+i];
    covered+=count;
   }
   this.stats.missingSourceFrames+=Math.max(0,frames-covered);
  }
  this.lastEnd=end;this.stats.mixedFrames+=frames;return this.guard.process(output);
 }
 snapshot(){return {...this.stats,sources:[...this.sources].map(([id,s])=>({id,queuedFrames:s.frames,lastEnd:s.lastEnd,db:s.db,muted:s.muted}))};}
}
