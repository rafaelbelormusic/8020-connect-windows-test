// QA prototype: local stream IDs are sent only on the existing peer channel.
// Missing, ambiguous or duplicate associations are excluded, never made zero.
const count=x=>Number.isSafeInteger(x)&&x>=0;
const validStream=x=>typeof x==='string'&&x.length>0&&x.length<=128&&!/[\u0000-\u001f\u007f]/.test(x);
export async function collectOutbound(sources,senders){
 const eligible=sources.filter(s=>!s.muted&&!s.unavailable&&validStream(s.speechStream?.id));
 if(eligible.length>16)return [];
 const result=[];
 for(const source of eligible){
  const observedStream=source.speechStream,tracks=observedStream.getAudioTracks();if(tracks.length!==1)continue;
  const matched=senders.filter(s=>s.track===tracks[0]);if(matched.length!==1)continue;
  let stats;try{stats=await matched[0].getStats()}catch{continue}
  if(source.muted||source.unavailable||source.speechStream!==observedStream||matched[0].track!==tracks[0]||observedStream.getAudioTracks().length!==1||observedStream.getAudioTracks()[0]!==tracks[0])continue;
  const rows=[...stats.values()].filter(x=>x.type==='outbound-rtp'&&(x.kind??x.mediaType)==='audio'&&count(x.packetsSent));
  if(rows.length===1&&eligible.filter(s=>s.speechStream.id===source.speechStream.id).length===1)result.push({stream:source.speechStream.id,packets:rows[0].packetsSent});
 }
 return result;
}
export async function collectInbound(sources,mounts){
 const eligible=sources.filter(s=>s.mode==='speech'&&!s.muted&&!s.unavailable&&validStream(s.stream));
 if(eligible.length>16)return [];
 const result=[];
 for(const source of eligible){
  const matched=mounts.filter(m=>m.stream===source.stream&&m.track?.readyState==='live');
  if(matched.length!==1||eligible.filter(s=>s.stream===source.stream).length!==1)continue;
  const receiver=matched[0].transceiver?.receiver;if(!receiver?.getStats)continue;
  let stats;try{stats=await receiver.getStats()}catch{continue}
  const reports=[...stats.values()],inbound=reports.filter(x=>x.type==='inbound-rtp'&&(x.kind??x.mediaType)==='audio'),rows=inbound.filter(x=>count(x.packetsReceived));
  if(inbound.length===1&&rows.length===1)result.push({stream:source.stream,packets:rows[0].packetsReceived});else if(inbound.length===0&&matched[0].track.muted===true&&(stats.size===0||reports.some(x=>x.type==='transport'&&(x.dtlsState===undefined||x.dtlsState==='connected'))))result.push({stream:source.stream,packets:0,initial:true});
 }
 return result;
}
export function validateCounterMessage(value){
 if(!value||value.type!=='opus-counter-v1'||!Number.isSafeInteger(value.sequence)||value.sequence<0||!Array.isArray(value.sources)||value.sources.length>16)return null;
 const seen=new Set(),sources=[];for(const x of value.sources){if(!x||!validStream(x.stream)||!count(x.packets)||seen.has(x.stream))return null;seen.add(x.stream);sources.push({stream:x.stream,packets:x.packets})}
 return {sequence:value.sequence,sources};
}
