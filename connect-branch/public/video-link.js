// Read only when a report is exported. Never retain track IDs, labels, SDP or addresses.
const states=new Set(['stable','have-local-offer','have-remote-offer','have-local-pranswer','have-remote-pranswer','closed']);
const directions=new Set(['sendrecv','sendonly','recvonly','inactive','stopped']);
const descriptions=new Set(['offer','answer','pranswer','rollback']);
const finite=v=>Number.isFinite(v)&&v>=0?v:null;
const track=value=>{if(!value)return null;let settings;try{settings=value.getSettings?.()??{};}catch{settings={};}return{state:['live','ended'].includes(value.readyState)?value.readyState:null,enabled:typeof value.enabled==='boolean'?value.enabled:null,muted:typeof value.muted==='boolean'?value.muted:null,width:finite(settings.width),height:finite(settings.height),frameRate:finite(settings.frameRate)};};
const playback=video=>{
 if(!video)return null;let quality=null;try{quality=video.getVideoPlaybackQuality?.()??null;}catch{}
 return{currentTime:finite(video.currentTime),paused:typeof video.paused==='boolean'?video.paused:null,ended:typeof video.ended==='boolean'?video.ended:null,readyState:Number.isInteger(video.readyState)&&video.readyState>=0&&video.readyState<=4?video.readyState:null,width:finite(video.videoWidth),height:finite(video.videoHeight),totalFrames:finite(quality?.totalVideoFrames),droppedFrames:finite(quality?.droppedVideoFrames)};
};
export function videoLinkReport(peers,streams=[]){
 const local=[...new Set(streams.filter(Boolean).flatMap(s=>s.getVideoTracks()))].slice(0,16);
 return [...peers].slice(0,8).map((peer,slot)=>{
  const pc=peer.pc,result={slot,signaling:states.has(pc.signalingState)?pc.signalingState:null,localDescription:descriptions.has(pc.localDescription?.type)?pc.localDescription.type:null,remoteDescription:descriptions.has(pc.remoteDescription?.type)?pc.remoteDescription.type:null};
  try{
   const sources=peer.videoState?.sources,watched=peer.videoRecovery?.entries;
   result.repair={peerRole:['host','guest'].includes(peer.member?.role)?peer.member.role:null,capable:peer.videoRepair===true,control:['connecting','open','closing','closed'].includes(peer.control?.readyState)?peer.control.readyState:null,announcedCameras:sources instanceof Map?[...sources.values()].filter(s=>s.kind==='camera'&&s.active===true).length:0,watchedCameras:watched instanceof Map?watched.size:0};
   const senders=pc.getSenders(),attached=new Set(senders.map(s=>s.track));
   result.localTracks=local.map(t=>({...track(t),attached:attached.has(t)}));
   result.videoSenders=senders.filter(s=>s.track?.kind==='video').slice(0,16).map(s=>track(s.track));
   result.transceivers=pc.getTransceivers().filter(t=>t.sender.track?.kind==='video'||t.receiver.track?.kind==='video').slice(0,16).map(t=>{let encodings=null;try{encodings=(t.sender.getParameters?.().encodings??[]).slice(0,8).map(e=>({active:e.active!==false,maxFramerate:finite(e.maxFramerate)}));}catch{}const source=sources?.get(t.mid),entry=watched?.get(t.mid);let timing={};try{if(entry&&Number.isFinite(entry.lastProgress)&&typeof peer.videoRecovery?.now==='function'){const now=peer.videoRecovery.now();timing={progressAgeMs:finite(now-entry.lastProgress),frameCount:finite(entry.frames),counterAvailable:typeof entry.counter==='string'&&entry.counter.length>0};}}catch{}return{direction:directions.has(t.direction)?t.direction:null,currentDirection:directions.has(t.currentDirection)?t.currentDirection:null,sender:track(t.sender.track),receiver:track(t.receiver.track),playback:playback(peer.videoViews?.get(t.receiver.track?.id)?.element),encodings,repair:{announced:!!source,active:source?.active===true,sourcePresent:typeof source?.source==='string'&&source.source.length>0,watched:!!entry,attempts:Array.isArray(entry?.attempts)?entry.attempts.length:0,pending:entry?.pending===true,...timing}};});
   result.available=true;
  }catch{result.available=false;}
  return result;
 });
}
