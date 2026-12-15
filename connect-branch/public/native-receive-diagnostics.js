// Technical route/count evidence only; never retain candidate IDs or addresses.
const kind=value=>value==='server-reflexive'?'srflx':value==='peer-reflexive'?'prflx':['host','srflx','prflx','relay'].includes(value)?value:null;
const count=value=>Number.isSafeInteger(value)&&value>=0?value:null;
export function nativeOutputSignalMeasurements(value){
 if(!value||!['frames','values','toneFrames'].every(k=>count(value[k])!==null)||value.values<value.frames||value.values>value.frames*2||value.toneFrames>value.frames)return null;
 if(!Number.isFinite(value.energy)||value.energy<0||value.energy>value.values+1||!Number.isFinite(value.maximumPeak)||value.maximumPeak<0||value.maximumPeak>1||!Number.isFinite(value.tonePowerSum)||value.tonePowerSum<0||value.tonePowerSum>2*value.toneFrames+1)return null;
 return Object.fromEntries(['frames','values','toneFrames','energy','maximumPeak','tonePowerSum'].map(k=>[k,value[k]]));
}
export function receiveCandidateRoute(reports){
 const rows=[...(reports?.values?.()??[])],byId=new Map(rows.map(row=>[row.id,row]));
 const selectedIds=[...new Set(rows.filter(row=>row.type==='transport'&&typeof row.selectedCandidatePairId==='string').map(row=>row.selectedCandidatePairId))];
 const candidates=selectedIds.length?selectedIds.map(id=>byId.get(id)).filter(Boolean):rows.filter(row=>row.type==='candidate-pair'&&row.nominated===true&&row.state==='succeeded');
 if(candidates.length!==1||candidates[0].type!=='candidate-pair'||candidates[0].state!=='succeeded')return null;
 const pair=candidates[0],local=byId.get(pair.localCandidateId),remote=byId.get(pair.remoteCandidateId);
 return{selected:true,localKind:kind(local?.candidateType),remoteKind:kind(remote?.candidateType),protocol:['udp','tcp'].includes(local?.protocol)&&local.protocol===remote?.protocol?local.protocol:null};
}
export function nativePlayoutMeasurements(sources) {
 if (!Array.isArray(sources)) return [];
 const keys = ['packets', 'decodedFrames', 'concealedFrames', 'latePackets', 'reserveFrames',
  'decodeErrors', 'queueDrops', 'startupSilentFrames', 'staleSilentFrames',
  'caughtUpFrames', 'catchUpEvents'];
 return sources.slice(0, 8).filter(value => value && typeof value === 'object')
  .map(value => {const row=Object.fromEntries(keys.map(key => [key, count(value[key])]));for(const key of ['heldFrames','arrivalRecoveryEvents'])if(value[key]!==undefined)row[key]=count(value[key]);if(row.reserveFrames!==null)row.reserveFramesScope='configured-at-start';const policy=value.reservePolicy,fields=['finalTargetFrames','raised','lowered','insertedFrames','highReserveFrames'];if(policy&&fields.every(key=>count(policy[key])!==null))row.reservePolicy=Object.fromEntries(fields.map(key=>[key,policy[key]]));return row;});
}
export function nativeReceiveTerminalMeasurements(receipt){
 if(!receipt||typeof receipt!=='object')return null;const m=receipt.metrics;
 return{normal:receipt.normal===true,code:Number.isInteger(receipt.code)?receipt.code:null,
  route:m?{selected:m.selectedTransport===true,localKind:kind(m.selectedLocalCandidateType),remoteKind:kind(m.selectedRemoteCandidateType),protocol:null}:null,
  allOutputZero:typeof m?.silentProbe?.allOutputZero==='boolean'?m.silentProbe.allOutputZero:null,
  sources:nativePlayoutMeasurements(m?.sources)};
}
export function receiveRouteMeasurements(route){return route&&typeof route==='object'?{selected:route.selected===true,localKind:kind(route.localKind),remoteKind:kind(route.remoteKind),protocol:['udp','tcp'].includes(route.protocol)?route.protocol:null}:null;}

const seconds = value => Number.isFinite(value) && value >= 0 ? value : null;

export function browserPlayoutMeasurements(value) {
 if (!value || typeof value !== 'object') return null;
 const result = {};
 for (const key of ['packetsReceived', 'jitterBufferEmittedCount', 'concealedSamples']) {
  const valid = count(value[key]);
  if (valid !== null) result[key] = valid;
 }
 for (const key of ['jitterBufferDelay', 'jitterBufferTargetDelay', 'jitterBufferMinimumDelay', 'totalDecodeTime']) {
  const valid = seconds(value[key]);
  if (valid !== null) result[key] = valid;
 }
 return Object.keys(result).length ? result : null;
}

export async function browserReceivePlayout(pc, deadlineMs = 1200) {
 let timer;
 try {
  const reports = await Promise.race([
   pc.getStats(),
   new Promise(resolve => { timer = setTimeout(() => resolve(null), deadlineMs); })
  ]);
  const inbound = [...(reports?.values() ?? [])].filter(row =>
   row.type === 'inbound-rtp' && (row.kind ?? row.mediaType) === 'audio');
  return inbound.length === 1 ? browserPlayoutMeasurements(inbound[0]) : null;
 } catch {
  return null;
 } finally {
  clearTimeout(timer);
 }
}

export function browserOutputMeasurements(value) {
 if (!value || !['context', 'media-element', 'bridged-context'].includes(value.route)) return null;
 const result = {route: value.route};
 if(value.sinkType==='none')result.sinkType='none';
 for (const key of ['baseLatency', 'outputLatency']) {
  const valid = seconds(value[key]);
  if (valid !== null) result[key] = valid;
 }
 return result;
}
