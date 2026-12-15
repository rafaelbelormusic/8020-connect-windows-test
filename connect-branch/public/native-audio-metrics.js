import{nativeAudioFaultCodes}from'./native-audio-fault.js';
// Deliberately omit device identities, frame payloads and arbitrary extra fields.
const counts=['nativeMeasuredPackets','nativeCallbackLatePackets','nativeQueueLatePackets','nativePipeLatePackets','nativeRingLatePackets','nativeOutputWaitLatePackets','expiredPackets','expiredFrames','sourceMissingBlocks','nativeQueueDroppedBlocks','deliveryDroppedBlocks','deliveryDroppedFrames','receivedPackets','receivedFrames','writtenPackets','writtenFrames','silentInputPackets','silentInputFrames','stageMeasuredPackets','serviceLatePackets','portLatePackets'];
const durations=['maxNativeCallbackMs','maxNativeWriterQueueMs','maxNativePipeWriteMs','maxNativeWriterLoopMs','maxNativeServiceBatchMs','maxNativeRingResidenceMs','maxNativeOutputWaitMs','expiredMs','maxExcessMs','maxQueueMs','maxWriteMs','maxServiceExcessMs','maxPortExcessMs'];
export function nativeAudioMetrics(value,slotFor=(_source,index)=>index+1){
 const result=[];
 for(const [index,entry]of(Array.isArray(value)?value:[]).slice(0,16).entries()){
  if(!Number.isInteger(entry?.source)||entry.source<0||entry.source>0xffffffff||!entry.stats||typeof entry.stats!=='object')continue;
  const stats=entry.stats,row={slot:slotFor(entry.source,index)};
  row.faultCode=nativeAudioFaultCodes.includes(stats.faultCode)?stats.faultCode:null;
  for(const key of counts)row[key]=Number.isSafeInteger(stats[key])&&stats[key]>=0?stats[key]:null;
  for(const key of durations)row[key]=Number.isFinite(stats[key])&&stats[key]>=0?stats[key]:null;
  row.sourceMissingFrames=typeof stats.sourceMissingFrames==='string'&&/^\d{1,32}$/.test(stats.sourceMissingFrames)?stats.sourceMissingFrames:null;
  row.initialAbsoluteDelayKnown=typeof stats.initialAbsoluteDelayKnown==='boolean'?stats.initialAbsoluteDelayKnown:null;
  row.threaded=typeof stats.threaded==='boolean'?stats.threaded:null;
  result.push(row);
 }
 return result;
}
