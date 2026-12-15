// A guest's sound arrives but is not played: packets are counted, not one sample is taken from the
// jitter buffer. Silence, a muted microphone or a pause never look like this: as long as a player is
// attached, samples are counted no matter what they contain, and without packets nothing counts here.
// Lesson 10.12.2026 15:42: the player of an iPad guest was gone (app.js acceptSourceCatalog), mounting
// after 12 s found nothing to mount, the rebuild after 21 s cured it.
// First step after one full window without playout (3 s): mount the track again. That costs nothing,
// because nothing of it is playing. Second step: rebuild the link, only when mounting did not help.
// In all lessons of 24.11.-10.12.2026 the faults that cured themselves lasted 3 and 5 s, the others
// 20-92 s; 11 s therefore interrupts nobody who would have come back alone.
export const SILENT_TRACK={minPackets:20,remountMs:2500,rebuildMs:11000,rebuildEveryMs:300000};
export class SilentTrackWatch{
 // id and rebuilds: a rebuilt link has a new watch; the pause between two rebuilds must outlive it, or a fault that a
 // rebuild cannot cure (the host's own output stands still) would rebuild the link over and over.
 constructor({now=()=>Date.now(),id='',rebuilds=new Map(),...limits}={}){this.now=now;this.id=id;this.rebuilds=rebuilds;Object.assign(this,SILENT_TRACK,limits);this.tracks=new Map();}
 // rows: ReceiveCounters of this round; playing:false = nothing of these tracks is meant to be heard (HD).
 // stuck: the output of this device stands still, so no link is at fault: mount, but do not rebuild.
 // Returns [{mid,forMs,action:'remount'|'rebuild'|'rebuild-skipped'}] for the tracks due now.
 get silent(){return this.tracks.size>0;}
 update(rows,{playing=true,stuck=false}={}){
  const now=this.now(),due=[];
  for(const row of rows??[]){
   const mid=String(row?.mid);
   if(!playing||!(Number(row?.packets)>this.minPackets)||Number(row?.samples)>0){this.tracks.delete(mid);continue;}
   const track=this.tracks.get(mid);if(!track){this.tracks.set(mid,{since:now,step:0});continue;}
   const forMs=Math.round(now-track.since);
   if(forMs>=this.rebuildMs&&track.step===1){track.step=2;const ok=!stuck&&now-(this.rebuilds.get(this.id)??-Infinity)>this.rebuildEveryMs;if(ok){this.rebuilds.delete(this.id);this.rebuilds.set(this.id,now);while(this.rebuilds.size>32)this.rebuilds.delete(this.rebuilds.keys().next().value);}due.push({mid,forMs,action:ok?'rebuild':'rebuild-skipped'});}
   else if(forMs>=this.remountMs&&track.step===0){track.step=1;due.push({mid,forMs,action:'remount'});}
  }
  return due;
 }
}
