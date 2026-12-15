import {audioRouteMeasurements} from './audio-routing-snapshot.js';
// Bounded numeric metadata only. No media, room/device names or access credentials.
import {videoSendMeasurements,videoReceiveMeasurements} from './video-stats.js';
import {nativeAudioMetrics} from './native-audio-metrics.js';
import {browserSendMeasurements,nativeTransportMeasurements} from './native-transport-diagnostics.js';
const states=new Set(['idle','connecting','authenticating','ready','waiting','reconnecting','ended','stopped']);
const audioStates=new Set(['running','suspended','interrupted','closed']);
const transportStates=new Set(['new','connecting','connected','disconnected','failed','closed']);
const channelStates=new Set(['connecting','open','closing','closed']);
const finite=value=>Number.isFinite(value)&&value>=0?value:null;
const count=value=>Number.isSafeInteger(value)&&value>=0?value:null;
function packetRanges(values,stage){
 const integers=['source','revision','firstSequence','lastSequence','firstFrame','lastFrame','frames','rate','packets'];
 return (Array.isArray(values)?values:[]).filter(value=>value?.stage===stage&&integers.every(key=>Number.isSafeInteger(value[key])&&value[key]>=0)&&value.source<=0xffffffff&&value.firstSequence<=0xffffffff&&value.lastSequence<=0xffffffff&&value.frames>0&&value.rate>=8000&&value.rate<=192000&&value.packets>0&&Number.isFinite(value.firstAt)&&value.firstAt>=0&&Number.isFinite(value.lastAt)&&value.lastAt>=value.firstAt).slice(-64).map(value=>({stage,...Object.fromEntries(integers.map(key=>[key,value[key]])),firstAt:value.firstAt,lastAt:value.lastAt,precedingGapMs:finite(value.precedingGapMs),previousSequence:count(value.previousSequence),previousFrame:count(value.previousFrame),previousAt:finite(value.previousAt)}));
}
function localNetworkMeasurements(value){
 const ping=value.ping??{};
 return{level:['ok','wifi-spikes','network-spikes','unknown'].includes(value.level)?value.level:'unknown',wifi:value.wifi===true,ageMs:finite(value.ageMs),medianMs:finite(ping.median),p95Ms:finite(ping.p95),maxMs:finite(ping.max),lost:count(ping.lost)};
}
function networkMeasurements(value){
 const pick=(list,item)=>list.includes(item)?item:'unknown';
 return{local:pick(['host','srflx','prflx','relay'],value.local),remote:pick(['host','srflx','prflx','relay'],value.remote),protocol:pick(['udp','tcp','tls'],value.protocol),network:pick(['wifi','ethernet','cellular','vpn'],value.network),rttMs:finite(value.rttMs),sentJitterMs:finite(value.sentJitterMs),sentLossPercent:finite(value.sentLossPercent),outgoingKbit:finite(value.outgoingKbit)};
}
const speechCodecs=new Set(['audio/opus','audio/PCMU','audio/PCMA','audio/G722','audio/L16']);
function speechMeasurements(rows){
 return rows.slice(0,8).map(row=>{
  row=row??{};
  const counters=Object.fromEntries(['packetsReceived','packetsDiscarded','totalSamplesReceived','concealedSamples','concealmentEvents','jitterBufferEmittedCount'].map(key=>[key,count(row[key])]));
  return{matched:row.matched===true,...counters,intervalPacketsReceived:count(row.intervalPacketsReceived),intervalSamplesReceived:count(row.intervalSamplesReceived),packetsLost:Number.isSafeInteger(row.packetsLost)?row.packetsLost:null,concealedPercent:Number.isFinite(row.concealedPercent)&&row.concealedPercent>=0&&row.concealedPercent<=100?row.concealedPercent:null,bufferMs:finite(row.bufferMs),browserReportedRms:Number.isFinite(row.browserReportedRms)&&row.browserReportedRms>=0&&row.browserReportedRms<=1?row.browserReportedRms:null,browserReportedDurationSeconds:finite(row.browserReportedDurationSeconds),targetBufferMs:finite(row.targetBufferMs),minimumBufferMs:finite(row.minimumBufferMs),targetAboveMinimumMs:finite(row.targetAboveMinimumMs),jitterMs:finite(row.jitterMs),intervalMs:finite(row.intervalMs),reset:row.reset===true,codecs:[...new Set((Array.isArray(row.codecs)?row.codecs:[]).filter(codec=>speechCodecs.has(codec)))]};
 });
}
export class AudioTimeline {
 constructor({now=()=>performance.now(),limit=1800,onSample=()=>{},packetDetails=false,dropDetails=false}={}){this.dropDetails=dropDetails===true;this.packetDetails=packetDetails===true;this.packetHistory=[];this.onSample=onSample;this.now=now;this.limit=Number.isInteger(limit)?Math.max(1,Math.min(1800,limit)):1800;this.started=now();this.last=null;this.rows=[];this.slots=new Map();this.serial=0;this.total=0;}
 capture(value){
  const at=this.now();if(!Number.isFinite(at)||at<this.started)return false;
  const peers=[],packetPeers=[];for(const peer of (Array.isArray(value.peers)?value.peers:[]).slice(0,8)){
   if(typeof peer.id!=='string'||peer.id.length>100)continue;
   const flow=peer.flow??{},playout=peer.playout??{},send=peer.send??{},probe=peer.probe??{};
   const reserveMs=finite(playout.reserveMs),dispatchModes=Array.isArray(playout.formats)?playout.formats.map(format=>format?.dispatchReserve).filter(value=>typeof value==='boolean'):[];
   const slot=this.slot(peer.id);if(this.packetDetails)packetPeers.push({slot,sendRanges:packetRanges(send.ranges,'accepted'),receiveRanges:packetRanges(flow.ranges,'received'),...(this.dropDetails?{sendDropRanges:['backlog','blocked','error'].flatMap(stage=>packetRanges(send.ranges,stage)).sort((a,b)=>a.firstAt-b.firstAt).slice(-64)}:{})});
   peers.push({slot,...(peer.network?{network:networkMeasurements(peer.network)}:{}),...(Array.isArray(peer.browserMix)?{browserMix:peer.browserMix.slice(0,8).map(row=>({mounted:row.mounted===true,native:row.native===true,peak:finite(row.peak)}))}:{}),...(Array.isArray(peer.browserAudioSend)?{browserAudioSend:browserSendMeasurements(peer.browserAudioSend)}:{}),...(Array.isArray(peer.speech)?{speech:speechMeasurements(peer.speech)}:{}),...(Array.isArray(peer.videoSend)?{videoSend:videoSendMeasurements(peer.videoSend)}:{}),...(Array.isArray(peer.videoReceive)?{videoReceive:videoReceiveMeasurements(peer.videoReceive)}:{}),worker:peer.worker===true,connection:transportStates.has(peer.connection)?peer.connection:null,channel:channelStates.has(peer.channel)?peer.channel:null,workerAgeMs:finite(peer.workerAgeMs),receivedPackets:count(flow.originalPackets),stalePackets:count(flow.sourceStale),missingPackets:count(flow.gaps),stalledSources:Array.isArray(flow.stalledSources)?flow.stalledSources.length:null,interruptedSources:Array.isArray(flow.interruptedSources)?flow.interruptedSources.length:null,acceptedPackets:count(send.acceptedPackets),backlogPackets:count(send.backlogPackets),blockedPackets:count(send.blockedPackets),sendErrors:count(send.errorPackets),ingressMeasuredPackets:count(playout.ingressMeasuredPackets),dispatchDelayedPackets:count(playout.dispatchDelayedPackets),maxForwardGapMs:finite(playout.maxForwardGapMs),maxArrivalRenderGapMs:finite(playout.maxArrivalRenderGapMs),maxDispatchExcessMs:finite(playout.maxDispatchExcessMs),queuedMs:finite(playout.queuedMs),...(reserveMs!==null?{reserveMs}:{}),...(dispatchModes.length?{dispatchReserve:dispatchModes.includes(true)}:{}),renderedAudioMs:finite(playout.renderedAudioMs),underrunMs:finite(playout.underrunMs),discardedMs:finite(playout.discardedMs),probeTimeouts:count(probe.timeouts),probeUnresponsive:typeof probe.unresponsive==='boolean'?probe.unresponsive:null});
  }
  const localCapture=(Array.isArray(value.localCapture)?value.localCapture:[]).slice(0,8).map(source=>({slot:this.slot(source.source),revision:count(source.revision),frame:count(source.frame),rate:finite(source.rate),inputFrames:count(source.inputFrames),missingFrames:count(source.missingFrames),meterAgeMs:finite(source.meterAgeMs),peak:finite(source.peak),rms:finite(source.rms),enabled:typeof source.enabled==='boolean'?source.enabled:null,muted:typeof source.muted==='boolean'?source.muted:null,ready:['live','ended'].includes(source.ready)?source.ready:null,graphCurrent:typeof source.graphCurrent==='boolean'?source.graphCurrent:null}));
  this.rows.push({...(value.nativeTransport?{nativeTransport:nativeTransportMeasurements(value.nativeTransport)}:{}),...(value.routing?{routing:audioRouteMeasurements(value.routing)}:{}),atMs:at-this.started,sampleGapMs:this.last===null?null:Math.max(0,at-this.last),audioTimeMs:finite(value.audioTimeMs),audioRate:finite(value.audioRate),localCapture,...(value.localNetwork?{localNetwork:localNetworkMeasurements(value.localNetwork)}:{}),connection:states.has(value.connection)?value.connection:null,audio:audioStates.has(value.audio)?value.audio:null,recording:value.recording===true,recordingRemote:value.recordingRemote===true,recordingInputs:count(value.recordingInputs),players:count(value.players),sources:count(value.sources),captureExpiredPackets:count(value.captureExpiredPackets),nativeCapture:nativeAudioMetrics(value.nativeCapture,source=>this.slot('native:'+source)),peers});this.last=at;this.total++;
  // Keep detailed packet identities out of the persisted ordinary journal.
  if(this.packetDetails){this.packetHistory.push({atMs:at-this.started,peers:packetPeers,...(this.dropDetails?{captureExpiredRanges:packetRanges(value.captureExpiredRanges,'expired')}:{})});if(this.packetHistory.length>360)this.packetHistory.shift();}
  try{this.onSample(this.rows[this.rows.length-1]);}catch{}
  if(this.rows.length>this.limit)this.rows.shift();return true;
 }
 slot(id){if(typeof id!=='string'||id.length>100)return null;if(!this.slots.has(id)){if(this.slots.size>=128)this.slots.delete(this.slots.keys().next().value);this.slots.set(id,++this.serial);}return this.slots.get(id);}
 event(value){
  const kinds=new Set(['requested','rebuilt','failed','limited']),reasons=new Set(['audio-stalled','channel-closed','manual','remote-request','remote-reset','negotiation-failed']);
  const negotiation=value?.kind==='negotiation-error'&&['ssl-role','dtls-role','extmap-reassignment'].includes(value?.reason);
  const renewal=value?.kind==='ice-refresh'&&['retained-direct','restart-required'].includes(value?.reason);
  const coordination=value?.kind==='ice-coordination'&&['coalesced','local-offer','delegated','remote-offer','acknowledged','retired','fallback','failed'].includes(value?.reason);
  const native=value?.kind==='native-audio'&&['send-opening','send-offer','send-answer-received','send-answer-accepted','send-ready-received','send-active','send-timeout','send-failed','send-retired','send-receiver-failed','receive-offer','receive-await-catalog','receive-catalog-timeout','receive-native','receive-browser','receive-answer','receive-ready','receive-failed','receive-fault-notification','receive-health-check-failed','receive-retired'].includes(value?.reason);
  if(!native&&!negotiation&&!renewal&&!coordination&&(!kinds.has(value?.kind)||!reasons.has(value?.reason)))return;
  this.events??=[];this.events.push({atMs:Math.max(0,this.now()-this.started),kind:value.kind,reason:value.reason,slot:this.slot(value.id)});if(this.events.length>64)this.events.shift();
 }
 snapshot({packets=true}={}){return {...(this.packetDetails&&packets?{packetSamples:structuredClone(this.packetHistory),packetScope:'Explicit local numeric packet ranges, bounded to360 page samples. Endpoint clock origins are independent; compare matched packet intervals, not absolute timestamps.'}:{}),version:1,scope:'Local numeric timeline; no media content, peer names, addresses or credentials. Local timing does not measure acoustic latency.',totalSamples:this.total,retainedSamples:this.rows.length,droppedSamples:this.total-this.rows.length,events:structuredClone(this.events??[]),samples:structuredClone(this.rows)};}
}
