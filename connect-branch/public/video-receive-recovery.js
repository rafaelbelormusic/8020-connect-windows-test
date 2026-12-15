import {inboundVideoForTrack} from './video-stats.js';

// Count decoded frames, not an enabled camera icon or the presence of a tile.
// One selected MID has one bounded repair budget even if recapture changes its ID.
export class VideoReceiveRecovery {
 constructor({repair,onRecovered=()=>{},now=()=>performance.now(),stallMs=12000,cooldownMs=30000,windowMs=300000,maxAttempts=2}){Object.assign(this,{repair,onRecovered,now,stallMs,cooldownMs,windowMs,maxAttempts});this.entries=new Map();this.migrations=new Map();this.closed=false;}
 cancelPresentation(entry){
  const probe=entry?.presentationProbe;
  if(!probe)return;
  entry.presentationProbe=null;
  if(probe.handle!==null)probe.video.cancelVideoFrameCallback?.(probe.handle);
 }
 observe({connected,eligible=true,sources,transceivers,stats,playbackFor=()=>null}){
  if(this.closed)return;
  const now=this.now(),active=new Set();
  for(const [source,value]of this.migrations)if(now-value.lastAttempt>=this.windowMs)this.migrations.delete(source);
  if(!connected||!eligible){for(const entry of this.entries.values()){entry.suspended=true;this.cancelPresentation(entry);}return;}
  for(const source of sources){
   if(source.kind!=='camera'||source.active!==true||!source.source)continue;
   const receiver=transceivers.find(value=>value.mid===source.mid)?.receiver,track=receiver?.track;
   // A signaled camera can lose its receiver while its old RTP row remains.
   const unavailable=!track||track.readyState==='ended';
   if(!unavailable&&track.enabled===false)continue;
   const reportedMuted=unavailable||track.muted===true;
   active.add(source.mid);
   const rows=unavailable?[]:inboundVideoForTrack(stats,source.mid,track.id);
   // Unknown counters alone are not proof of a stalled camera. Initial zero is valid.
   const decoded=rows.filter(row=>Number.isFinite(row.framesDecoded));
   const unknown=!unavailable&&(rows.length&&!decoded.length||!rows.length&&(!stats.size||[...stats.values()].some(row=>row.type==='inbound-rtp'&&(row.kind??row.mediaType)==='video'&&row.mid===undefined&&row.trackIdentifier===undefined)));
   // Browsers can omit framesDecoded. A muted receiver is independent evidence
   // that no media is arriving. A running player that has never received an
   // image is another signal; otherwise preserve the attempt budget and reset
   // the grace period instead of guessing from missing counters alone.
   const playback=!unavailable&&(unknown||reportedMuted)?playbackFor(source.mid):null;
   const noFirstFrame=playback?.paused===false&&playback.readyState<2&&playback.videoWidth===0&&playback.videoHeight===0;
   let displayedFrames=null,presentedFrames=null;
   if(playback?.paused===false&&playback.videoWidth>0&&playback.videoHeight>0){try{
    const quality=playback.getVideoPlaybackQuality?.(),total=quality?.totalVideoFrames,dropped=quality?.droppedVideoFrames;
    if(Number.isFinite(total)&&total>=0)displayedFrames=total;
    if(displayedFrames!==null&&Number.isFinite(dropped)&&dropped>=0&&dropped<=total)presentedFrames=total-dropped;
   }catch{}}
   let entry=this.entries.get(source.mid);
   const previousReceive=entry&&!entry.suspended&&entry.track===track&&entry.source===source.source?entry.firstFrameArrival:null;
   const samePlayback=entry&&entry.track===track&&entry.source===source.source&&entry.playback===playback;
   // Firefox can present frames while its quality counter stays at zero.
   const probeVideo=reportedMuted&&playback?.paused===false&&playback.videoWidth>0&&playback.videoHeight>0&&!(presentedFrames>0)&&typeof playback.requestVideoFrameCallback==='function'?playback:null;
   if(entry?.presentationProbe&&(!samePlayback||!probeVideo))this.cancelPresentation(entry);
   const probe=samePlayback&&entry.presentationProbe;
   const presenting=samePlayback&&(probe?.seen===true||entry.presentedFrames!==null&&presentedFrames!==null&&presentedFrames>entry.presentedFrames);
   if(probe)probe.seen=false;
   const muted=reportedMuted&&!presenting;
   if(unknown&&!muted&&!noFirstFrame&&displayedFrames===null){const entry=this.entries.get(source.mid);if(entry){entry.lastProgress=now;entry.mutedSince=null;entry.stalled=false;entry.firstFrameArrival=null;}continue;}
   const frames=unknown?(displayedFrames??0):decoded.reduce((sum,row)=>sum+row.framesDecoded,0),counter=unavailable?'no-receiver':unknown?(displayedFrames===null?'no-first-frame':'displayed-frames'):decoded.map(row=>row.id).sort().join('|');
   const ended=track?.readyState==='ended';
   const staleEndedTrack=ended&&entry?.track===track&&(entry.source!==source.source||entry.staleEndedTrack);
   const endedSince=ended&&!staleEndedTrack
    ?(entry?.source===source.source&&entry.track===track&&!entry.suspended?entry.endedSince??now:now)
    :null;
   const endedAfterPlayback=ended&&!staleEndedTrack&&entry?.source===source.source&&(entry.frames>0||entry.endedAfterPlayback);
   if(!entry){const migration=this.migrations.get(source.source);entry={source:source.source,frames,counter,lastProgress:now,attempts:migration?.attempts.filter(at=>now-at<this.windowMs)??[],pending:false,lastAttempt:migration?.lastAttempt??-Infinity,...(migration?{repairing:true,lastRepair:'receiver'}:{})};this.entries.set(source.mid,entry);}
   else if(entry.suspended){entry.suspended=false;if(entry.repairing&&!muted&&(frames>entry.frames||counter!==entry.counter&&frames>0)){entry.repairing=false;this.onRecovered({mid:source.mid,source:source.source});}entry.source=source.source;entry.frames=frames;entry.counter=counter;entry.lastProgress=now;entry.mutedSince=null;}
   else if(source.source!==entry.source||frames!==entry.frames||counter!==entry.counter){if(source.source!==entry.source)entry.mutedSince=null;const emptyCounterChange=source.source===entry.source&&frames===0&&entry.frames===0&&counter!=='no-receiver'&&entry.counter!=='no-receiver';if(entry.repairing&&!muted&&(frames>entry.frames||counter!==entry.counter&&frames>0)){entry.repairing=false;this.onRecovered({mid:source.mid,source:source.source});}entry.source=source.source;entry.frames=frames;entry.counter=counter;if(!emptyCounterChange)entry.lastProgress=now;}
   // A progressing RTP counter can belong to an old or mismatched receiver.
   // A continuously muted selected track is independent evidence that this
   // receiver cannot deliver video, even if that counter continues advancing.
   if(presenting)entry.lastProgress=now;
   if(muted){if(entry.mutedSince==null)entry.mutedSince=now;}else entry.mutedSince=null;
   // Complete frames reaching this exact track with no decoded picture point
   // to the receive path. Require progress across two consecutive samples.
   const firstFrame=frames===0?decoded.find(row=>row.mid===source.mid
    &&(row.trackIdentifier===undefined||row.trackIdentifier===track?.id)
    &&Number.isFinite(row.framesReceived)):null;
   const advances=firstFrame&&previousReceive?.id===firstFrame.id
    &&firstFrame.framesReceived>previousReceive.total;
   entry.firstFrameArrival=firstFrame?{id:firstFrame.id,total:firstFrame.framesReceived,
    advances:advances?previousReceive.advances+1:0}:null;
   entry.track=track;
   entry.playback=playback;
   entry.presentedFrames=presentedFrames;
   if(probeVideo){
    const sample=entry.presentationProbe??={video:probeVideo,seen:false,handle:null};
    if(sample.handle===null)sample.handle=probeVideo.requestVideoFrameCallback(()=>{
     if(entry.presentationProbe!==sample)return;
     sample.handle=null;sample.seen=true;
    });
   }
   entry.staleEndedTrack=staleEndedTrack;
   entry.endedSince=endedSince;
   entry.endedAfterPlayback=endedAfterPlayback;
   const stalled=entry.stalled=endedAfterPlayback||(endedSince!=null&&now-endedSince>=2000)||now-entry.lastProgress>=this.stallMs||(entry.mutedSince!=null&&now-entry.mutedSince>=this.stallMs);
   entry.attempts=entry.attempts.filter(at=>now-at<this.windowMs);
   if([...this.entries.values()].some(value=>value.pending)||!stalled||now-entry.lastAttempt<this.cooldownMs||entry.attempts.length>=this.maxAttempts)continue;
   entry.pending=true;
   // A live receiver can stay wedged after capture is replaced. Escalate the
   // next still-unrecovered attempt; a later independent stall starts fresh.
   const decodeStalled=!entry.repairing&&entry.firstFrameArrival?.advances>=2;
   const target={mid:source.mid,source:source.source,...(unavailable||decodeStalled||entry.repairing&&entry.lastRepair==='capture'?{renewReceiver:true}:{})};
   Promise.resolve().then(()=>{
    if(this.closed||entry.suspended||this.entries.get(target.mid)!==entry||entry.source!==target.source||entry.track!==track||!entry.stalled)return;
    const dispatchedAt=this.now();
    entry.repairing=true;entry.lastRepair=target.renewReceiver?'receiver':'capture';entry.lastAttempt=dispatchedAt;entry.attempts.push(dispatchedAt);
    if(target.renewReceiver){this.migrations.set(target.source,{attempts:[...entry.attempts],lastAttempt:dispatchedAt});while(this.migrations.size>32)this.migrations.delete(this.migrations.keys().next().value);}
    return this.repair(target);
   }).catch(()=>{}).finally(()=>{entry.pending=false;});
  }
  for(const [mid,entry] of this.entries)if(!active.has(mid)){this.cancelPresentation(entry);this.entries.delete(mid);}
 }
 close(){this.closed=true;for(const entry of this.entries.values())this.cancelPresentation(entry);this.entries.clear();this.migrations.clear();}
}
