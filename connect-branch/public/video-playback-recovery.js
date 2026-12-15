import {inboundVideoForTrack} from './video-stats.js';

function presentedFrames(video){
 try{
  const quality=video.getVideoPlaybackQuality?.();
  const total=quality?.totalVideoFrames,dropped=quality?.droppedVideoFrames;
  if(Number.isFinite(total)&&total>0)return Number.isFinite(dropped)&&dropped>=0&&dropped<=total?total-dropped:total;
 }catch{}
 return null;
}

// Repair the local player only when the selected receiver is still decoding.
// Missing network frames remain the responsibility of VideoReceiveRecovery.
export class VideoPlaybackRecovery {
 constructor({repair,onRecovered=()=>{},now=()=>performance.now(),stallMs=3000,cooldownMs=30000,windowMs=300000,maxAttempts=2}){Object.assign(this,{repair,onRecovered,now,stallMs,cooldownMs,windowMs,maxAttempts});this.entries=new Map();this.closed=false;}
 cancelPresentation(entry){
  const probe=entry?.presentationProbe;
  if(!probe)return;
  entry.presentationProbe=null;
  if(probe.handle!==null)probe.video.cancelVideoFrameCallback?.(probe.handle);
 }
 observe({connected,eligible=true,sources,transceivers,stats,playbackFor=()=>null}){
  if(this.closed)return;const now=this.now(),active=new Set();
  if(!connected||!eligible){for(const entry of this.entries.values()){entry.suspended=true;this.cancelPresentation(entry);}return;}
  for(const source of sources){
   if(source.kind!=='camera'||source.active!==true||!source.source)continue;
   active.add(source.mid);
   const track=transceivers.find(value=>value.mid===source.mid)?.receiver?.track,video=playbackFor(source.mid);
   if(!track||track.readyState!=='live'||track.enabled===false||!video||video.isConnected===false||video.hidden||video.webkitDisplayingFullscreen===true){const entry=this.entries.get(source.mid);if(entry){entry.suspended=true;this.cancelPresentation(entry);}continue;}
   const rows=inboundVideoForTrack(stats,source.mid,track.id).filter(row=>Number.isFinite(row.framesDecoded));
   if(!rows.length){const entry=this.entries.get(source.mid);if(entry){entry.suspended=true;this.cancelPresentation(entry);}continue;}
   const decoded=rows.reduce((sum,row)=>sum+row.framesDecoded,0),counter=rows.map(row=>row.id).sort().join('|');
   const displayed=presentedFrames(video);
   const healthy=video.paused===false&&video.readyState>=2&&video.videoWidth>0&&video.videoHeight>0;
   // Firefox can show video while its quality counter remains zero.
   const usePresentationProbe=healthy&&displayed===null&&typeof video.requestVideoFrameCallback==='function';
   let entry=this.entries.get(source.mid);
   if(!entry){entry={source:source.source,track,video,decoded,counter,displayed,lastNetwork:-Infinity,lastPresentation:now,badSince:null,attempts:[],lastAttempt:-Infinity,pending:false,repairing:false};this.entries.set(source.mid,entry);}
   else{
    const changed=entry.source!==source.source||entry.track!==track||entry.video!==video||entry.suspended;
    const networkProgress=decoded>entry.decoded||counter!==entry.counter&&decoded>0;
    if(changed||!usePresentationProbe)this.cancelPresentation(entry);
    const probe=entry.presentationProbe;
    const presentationProgress=probe?.seen===true||displayed!==null&&displayed>0&&displayed!==entry.displayed;
    if(probe)probe.seen=false;
    if(changed){entry.lastNetwork=-Infinity;entry.lastPresentation=now;entry.badSince=null;entry.suspended=false;entry.repairing=false;}
    else{if(networkProgress)entry.lastNetwork=now;if(presentationProgress)entry.lastPresentation=now;if(entry.repairing&&healthy&&presentationProgress){entry.repairing=false;this.onRecovered({mid:source.mid,source:source.source});}}
    Object.assign(entry,{source:source.source,track,video,decoded,counter,displayed});
   }
   if(usePresentationProbe){
    const probe=entry.presentationProbe??={video,seen:false,handle:null};
    if(probe.handle===null)probe.handle=video.requestVideoFrameCallback(()=>{
     if(entry.presentationProbe!==probe)return;
     probe.handle=null;probe.seen=true;
    });
   }
   if(healthy&&(displayed===null&&!usePresentationProbe||now-entry.lastPresentation<this.stallMs)){entry.badSince=null;continue;}
   entry.badSince??=now;
   entry.attempts=entry.attempts.filter(at=>now-at<this.windowMs);
   if(decoded<=0||now-entry.lastNetwork>6000||now-entry.badSince<this.stallMs||entry.pending||now-entry.lastAttempt<this.cooldownMs||entry.attempts.length>=this.maxAttempts)continue;
   entry.pending=true;
   const target={mid:source.mid,source:source.source,track,video};
   const current=()=>!this.closed&&!entry.suspended&&this.entries.get(target.mid)===entry&&entry.source===target.source&&entry.track===target.track&&entry.video===target.video;
   Promise.resolve().then(()=>{
    if(!current()||entry.badSince===null)return false;
    const displayed=presentedFrames(video);
    if(entry.presentationProbe?.seen||displayed!==null&&displayed>(entry.displayed??0))return false;
    const dispatchedAt=this.now();
    entry.repairing=true;entry.lastAttempt=dispatchedAt;entry.attempts.push(dispatchedAt);
    return this.repair(target);
   }).then(receipt=>{if(current()&&entry.repairing&&receipt?.presented===true){entry.repairing=false;entry.lastPresentation=this.now();entry.badSince=null;this.onRecovered({mid:target.mid,source:target.source});}}).catch(()=>false).finally(()=>{entry.pending=false;});
  }
  for(const [mid,entry] of this.entries)if(!active.has(mid)){this.cancelPresentation(entry);this.entries.delete(mid);}
 }
 close(){this.closed=true;for(const entry of this.entries.values())this.cancelPresentation(entry);this.entries.clear();}
}

export async function reconnectVideoPlayback(video,track,{current=()=>true,stream=tracks=>new MediaStream(tracks),milliseconds=4000,schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id)}={}){
 const valid=()=>current()&&track?.readyState==='live'&&track.enabled!==false&&video?.isConnected!==false;
 if(!valid())return{started:false,presented:false};
 // Keep this exact video element/card, receiver track and peer connection.
 const replacement=stream([track]);video.srcObject=null;video.srcObject=replacement;video.muted=true;video.playsInline=true;
 let timer,frame;
 const presentation=typeof video.requestVideoFrameCallback==='function'?new Promise(resolve=>{frame=video.requestVideoFrameCallback(()=>{frame=undefined;resolve(valid()&&video.srcObject===replacement);});}):Promise.resolve(false);
 try{return await Promise.race([Promise.all([Promise.resolve(video.play()),presentation]).then(([,presented])=>({started:valid()&&video.srcObject===replacement,presented})),new Promise(resolve=>{timer=schedule(()=>resolve({started:false,presented:false}),milliseconds);})]);}catch{return{started:false,presented:false};}finally{cancel(timer);if(frame!==undefined)video.cancelVideoFrameCallback?.(frame);}
}
