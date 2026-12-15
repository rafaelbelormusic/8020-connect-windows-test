// Exact original tracks, separate native RTP connections and native elements.
// New stream containers do not open devices or process audio/video samples.
export function directMediaLanes(stream,comparison,make=tracks=>new MediaStream(tracks)){
 if(!comparison)return[{lane:'combined',stream,receiveAudio:true}];
 return[{lane:'combined',stream,receiveAudio:true},{lane:'audio',stream:make(stream.getAudioTracks()),receiveAudio:true},{lane:'video',stream:make(stream.getVideoTracks()),receiveAudio:false}];
}
export function laneKey(id,lane,comparison){
 if(typeof id!=='string'||!['combined','audio','video'].includes(lane))throw Error('Invalid direct media lane');
 if(!comparison&&lane!=='combined')throw Error('Unexpected separate media lane');
 return comparison?id+':'+lane:id;
}
export function selectDirectPlayback(peers,choice){
 if(!['combined','split'].includes(choice))throw Error('Invalid direct playback choice');
 for(const p of peers)p.element.volume=p.mediaLane===(choice==='split'?'audio':'combined')?1:0;
}
export function directRecordingStream(peers,comparison,make=tracks=>new MediaStream(tracks)){
 const all=[...peers],audio=all.find(p=>p.mediaLane===(comparison?'audio':'combined')&&p.remoteStream?.getAudioTracks().length);
 if(!audio)throw Error('Direct recording audio missing');
 if(!comparison)return audio.remoteStream;
 const video=all.find(p=>p.participantId===audio.participantId&&p.mediaLane==='video'&&p.remoteStream?.getVideoTracks().length);
 if(!video)throw Error('Separate recording video missing');
 return make([...audio.remoteStream.getAudioTracks(),...video.remoteStream.getVideoTracks()]);
}
export function directPlaybackTrial({apply,current,onPhase=()=>{},onFinish=()=>{},schedule=(fn,ms)=>setTimeout(fn,ms),clear=id=>clearTimeout(id),now=Date.now}){
 let cancelled=false,timer=null,wake=null;
 const cancel=()=>{cancelled=true;if(timer!==null)clear(timer);timer=null;wake?.(false);wake=null;};
 const done=(async()=>{try{
  for(const choice of ['combined','split','combined']){
   if(cancelled||!current())return false;apply(choice);onPhase({choice,at:now()});
   if(!await new Promise(resolve=>{wake=resolve;timer=schedule(()=>{timer=null;wake=null;resolve(true);},45000);}))return false;
  }return !cancelled&&current();
 }finally{cancel();onFinish({at:now()});}})();return{cancel,done};
}
