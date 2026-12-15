// Metadata only: bounded contiguous packet ranges, never PCM samples or addresses.
export class PCMRangeTrace {
 constructor(limit=64){this.limit=limit;this.ranges=[];this.latest=new Map();}
 record(packet,stage,at){
  const {source,sequence,frame,rate}=packet,frames=packet.frames??packet.samples?.length/packet.channels,revision=packet.revision??0;
  if(!Number.isInteger(source)||source<0||source>0xffffffff||!Number.isInteger(sequence)||sequence<0||sequence>0xffffffff||!Number.isSafeInteger(frame)||frame<0||!Number.isSafeInteger(revision)||revision<0||!Number.isInteger(frames)||frames<1||!Number.isInteger(rate)||rate<8000||rate>192000||!Number.isFinite(at)||typeof stage!=='string'||stage.length>24)return;
  const key=source+':'+stage,last=this.latest.get(key),gap=last?at-last.lastAt:null;
  if(last&&last.revision===revision&&last.rate===rate&&last.frames===frames&&((last.lastSequence+1)>>>0)===sequence&&last.lastFrame+frames===frame&&gap>=0&&gap<=Math.max(20,frames/rate*1500)){
   last.lastSequence=sequence;last.lastFrame=frame;last.lastAt=at;last.packets++;return;
  }
  const previous=last&&last.revision===revision&&last.rate===rate?last:null;
  const range={source,revision,stage,previousSequence:previous?.lastSequence??null,previousFrame:previous?.lastFrame??null,previousAt:previous?.lastAt??null,firstSequence:sequence,lastSequence:sequence,firstFrame:frame,lastFrame:frame,frames,rate,firstAt:at,lastAt:at,packets:1,precedingGapMs:Number.isFinite(gap)&&gap>=0?gap:null};
  this.ranges.push(range);this.latest.set(key,range);
  if(this.ranges.length>this.limit){const old=this.ranges.shift(),oldKey=old.source+':'+old.stage;if(this.latest.get(oldKey)===old)this.latest.delete(oldKey);}
 }
 snapshot(){return this.ranges.map(range=>({...range}));}
}
