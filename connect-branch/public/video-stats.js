// Source capture, encoded output and receive dimensions are different evidence.
// Keep this snapshot local and omit device IDs, addresses, SDP and track IDs.
export function videoSendSnapshot(stats,transceivers=[]){
 const senders=new Map(transceivers.filter(t=>t.sender?.track?.kind==='video'&&t.sender.track.readyState!=='ended').map(t=>[String(t.mid),t.sender]));
 return [...stats.values()].filter(s=>s.type==='outbound-rtp'&&(s.kind??s.mediaType)==='video'&&s.active!==false).map(s=>{
  const source=stats.get(s.mediaSourceId),sender=senders.get(String(s.mid));
  let parameters;try{parameters=sender?.getParameters();}catch{}
  return {mid:s.mid??null,sourceWidth:source?.width??null,sourceHeight:source?.height??null,sourceFramesPerSecond:source?.framesPerSecond??null,sourceFrames:source?.frames??null,encodedWidth:s.frameWidth??null,encodedHeight:s.frameHeight??null,framesPerSecond:s.framesPerSecond??null,framesEncoded:s.framesEncoded??null,...(Number.isFinite(s.qpSum)?{qpSum:s.qpSum}:{}),qualityLimitationReason:s.qualityLimitationReason??'unknown',qualityLimitationDurations:s.qualityLimitationDurations??null,resolutionChanges:s.qualityLimitationResolutionChanges??null,targetBitrate:s.targetBitrate??null,pli:Number.isFinite(s.pliCount)?s.pliCount:null,fir:Number.isFinite(s.firCount)?s.firCount:null,encoder:s.encoderImplementation??null,powerEfficient:typeof s.powerEfficientEncoder==='boolean'?s.powerEfficientEncoder:null,codec:stats.get(s.codecId)?.mimeType??null,degradationPreference:parameters?.degradationPreference??null,encodings:parameters?.encodings?.map(e=>({active:e.active??true,scaleResolutionDownBy:e.scaleResolutionDownBy??null,maxBitrate:e.maxBitrate??null,maxFramerate:e.maxFramerate??null}))??null};
 });
}
export function videoSendLabel(streams){
 const reason={none:'keine gemeldete Begrenzung',cpu:'Rechenleistung',bandwidth:'Netzkapazität',other:'sonstiger Grund',unknown:'Grund nicht gemeldet'};
 return streams.map(s=>`Video gesendet ${s.encodedWidth??'?'} × ${s.encodedHeight??'?'} aus ${s.sourceWidth??'?'} × ${s.sourceHeight??'?'} · Quelle ${s.sourceFramesPerSecond==null?'Bildrate unbekannt':s.sourceFramesPerSecond.toFixed(1)+' Bilder/s'} · Versand ${s.framesPerSecond==null?'Bildrate unbekannt':s.framesPerSecond.toFixed(1)+' Bilder/s'} · Browserbegrenzung: ${reason[s.qualityLimitationReason]??reason.unknown}`).join('; ');
}

export function videoSendMeasurements(streams){
 const numeric=value=>Number.isFinite(value)&&value>=0?value:null;
 return (Array.isArray(streams)?streams:[]).slice(0,16).map(stream=>({...Object.fromEntries(['sourceWidth','sourceHeight','sourceFramesPerSecond','encodedWidth','encodedHeight','framesPerSecond','framesEncoded'].map(key=>[key,numeric(stream?.[key])])),encodings:(Array.isArray(stream?.encodings)?stream.encodings:[]).slice(0,8).map(encoding=>({active:typeof encoding?.active==='boolean'?encoding.active:null,maxFramerate:numeric(encoding?.maxFramerate)}))}));
}

// Reception counters distinguish packets arriving from frames actually decoding.
// A report for an old track can remain under the same MID as its replacement.
export function inboundVideoForTrack(stats,mid,trackId){
 return [...stats.values()].filter(row=>row.type==='inbound-rtp'&&(row.kind??row.mediaType)==='video'
  &&(row.trackIdentifier==null?row.mid===mid:row.trackIdentifier===trackId));
}

// Persist only numeric metadata and receiver flags, never track/device/peer IDs.
export function videoReceiveMeasurements(streams){
 const numeric=value=>Number.isFinite(value)&&value>=0?value:null;
 return(Array.isArray(streams)?streams:[]).slice(0,16).map(row=>({...Object.fromEntries(['mid','packetsReceived','packetsLost','bytesReceived','framesReceived','framesDecoded','keyFramesDecoded','framesDropped','frameWidth','frameHeight','framesPerSecond','pliCount','nackCount','freezeCount','totalFreezesDuration','totalDecodeTime'].map(key=>[key,numeric(row?.[key])])),receiverPresent:typeof row?.receiverPresent==='boolean'?row.receiverPresent:null,receiverLive:typeof row?.receiverLive==='boolean'?row.receiverLive:null,receiverMuted:typeof row?.receiverMuted==='boolean'?row.receiverMuted:null}));
}
export function videoReceiveSnapshot(stats,transceivers=[]){
 const rows=[...stats.values()].filter(row=>row.type==='inbound-rtp'&&(row.kind??row.mediaType)==='video').map(row=>{const track=transceivers.find(t=>String(t.mid)===String(row.mid))?.receiver?.track;return{...row,mid:/^\d{1,5}$/.test(String(row.mid))?Number(row.mid):null,receiverPresent:!!track,receiverLive:track?track.readyState==='live':null,receiverMuted:typeof track?.muted==='boolean'?track.muted:null};});return videoReceiveMeasurements(rows);
}
