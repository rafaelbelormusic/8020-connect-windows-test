import{validChannelSelection}from'./channel-selection.js';
import{receiveRouteMeasurements,nativePlayoutMeasurements,browserPlayoutMeasurements,browserOutputMeasurements,nativeOutputSignalMeasurements}from'./native-receive-diagnostics.js';
// Bounded technical state only: no source/peer IDs, physical UIDs, SDP or PCM.
// Actual selected device labels are retained for user-requested diagnostics.
function udpThreadPolicyMeasurements(value){
 if(!value||value.ownedFreshThread!==true||typeof value.requestedRealtime!=='boolean')return null;
 const counts=['started','applied','declined','ended','machRightsReleased','policyErrors','notRetainedAtExit'],priorities=['originalKernelPriority','activeKernelPriority','finalKernelPriority'];
 if(!counts.every(k=>Number.isSafeInteger(value[k])&&value[k]>=0&&value[k]<=4096)||!priorities.every(k=>Number.isInteger(value[k])&&value[k]>=-1&&value[k]<=127)||!Number.isInteger(value.declineCode)||value.declineCode<0||value.declineCode>7)return null;
 if(value.applied+value.declined>value.started||value.ended>value.started||value.machRightsReleased>value.started)return null;
 return{ownedFreshThread:true,requestedRealtime:value.requestedRealtime,...Object.fromEntries([...counts,...priorities,'declineCode'].map(k=>[k,value[k]]))};
}
function outputMeasurements(value){
 const o=value?.output,a=value?.playbackAck,result={};
 if(value?.backend==='native'&&value.notifications===true)result.notifications=true;
 const browserPlayout=browserPlayoutMeasurements(value?.browserPlayout);
 if(browserPlayout)result.browserPlayout=browserPlayout;
 const nativePlayout=nativePlayoutMeasurements(value?.outputCallbacks?.sources??value?.nativePlayout);
 if(value?.backend==='native'&&nativePlayout.length)result.nativePlayout=nativePlayout;
 const direct=value?.outputCallbacks??value?.directPlayout;if(value?.backend==='direct'&&direct){const w=direct.worklet??direct;result.directPlayout={sharedBudgetAvailable:direct.sharedBudgetAvailable===true,budgetedSorting:direct.budgetedSorting===true,...Object.fromEntries(['frames','uncoveredFrames','concealedFrames','latePlayoutFrames','reserveFrames','catchUpEvents','catchUpFrames','queuedFrames'].map(key=>[key,Number.isSafeInteger(w[key])&&w[key]>=0?w[key]:null]))};}
 const c=value?.outputCallbacks;if(c){const current=c.callbackFrames??c.currentFrames,minimum=c.minimumCallbackFrames??c.minimumFrames,maximum=c.maximumCallbackFrames??c.maximumFrames,overruns=c.callbackBudgetOverruns??c.budgetOverruns;if([current,minimum,maximum].every(n=>Number.isInteger(n)&&n>=1&&n<=5760)&&Number.isSafeInteger(overruns)&&overruns>=0&&Number.isSafeInteger(c.renderedFrames)&&c.renderedFrames>=0)result.outputCallbacks={currentFrames:current,minimumFrames:minimum,maximumFrames:maximum,budgetOverruns:overruns,renderedFrames:c.renderedFrames};}
 const signal=nativeOutputSignalMeasurements(c?.selectedOutputSignal??value?.outputSignal);if(value?.backend==='native'&&signal)result.outputSignal=signal;
 const udpPolicy=udpThreadPolicyMeasurements(value?.outputCallbacks?.udpThreadPolicy??value?.udpThreadPolicy);if(value?.backend==='native'&&udpPolicy)result.udpThreadPolicy=udpPolicy;
 const h=value?.outputHardware;if(h&&[h.originalFrames,h.activeFrames].every(n=>Number.isInteger(n)&&n>=1&&n<=8192)&&h.requestedFrames===64&&typeof h.runningBeforeOpen==='boolean')result.outputHardware={originalFrames:h.originalFrames,activeFrames:h.activeFrames,requestedFrames:64,runningBeforeOpen:h.runningBeforeOpen};
 if(o&&typeof o.name==='string'&&Number.isInteger(o.channels)&&o.channels>0&&o.channels<=256){const selection=o.selection;if(validChannelSelection(selection,o.channels))result.output={name:o.name.slice(0,256).replace(/[\x00-\x1f\x7f]/g,' '),channels:o.channels,selection};}
 if(a&&Number.isFinite(a.gain)&&a.gain>=0&&a.gain<=100&&typeof a.outputEnabled==='boolean'&&typeof a.muted==='boolean'&&Number.isSafeInteger(a.firstFrame)&&a.firstFrame>=0)result.playbackAck={gain:a.gain,muted:a.muted,outputEnabled:a.outputEnabled,firstFrame:a.firstFrame};
 return result;
}
const trackStates=['live','ended'];
const nonnegative=value=>Number.isFinite(value)&&value>=0?value:null;
export function browserSendMeasurements(rows){
 return rows.slice(0,8).map(row=>({
  matchesDesired:row.matchesDesired===true,
  trackState:trackStates.includes(row.trackState)?row.trackState:null,
  enabled:typeof row.enabled==='boolean'?row.enabled:null,
  muted:typeof row.muted==='boolean'?row.muted:null,
  packetsSent:Number.isSafeInteger(row.packetsSent)&&row.packetsSent>=0?row.packetsSent:null,
  audioEnergy:nonnegative(row.audioEnergy),
  audioDuration:nonnegative(row.audioDuration)
 }));
}
export function browserAudioSendSnapshot(stats,senders,desiredTrack){
 const rows=[...stats.values()],byMid=new Map(),byTrack=new Map();
 for(const row of rows){
  if((row.kind??row.mediaType)!=='audio')continue;
  if(row.type==='outbound-rtp'&&typeof row.mid==='string')byMid.set(row.mid,row);
  if(row.type==='media-source'&&typeof row.trackIdentifier==='string')byTrack.set(row.trackIdentifier,row);
 }
 return browserSendMeasurements([...senders].map(([source,entry])=>{
  const track=entry.sender.track;
  const outbound=byMid.get(entry.mid);
  const media=outbound?.mediaSourceId?stats.get(outbound.mediaSourceId):byTrack.get(track?.id);
  return{
   matchesDesired:!!track&&track===desiredTrack(source),
   trackState:track?.readyState,enabled:track?.enabled,muted:track?.muted,
   packetsSent:outbound?.packetsSent,audioEnergy:media?.totalAudioEnergy,audioDuration:media?.totalSamplesDuration
  };
 }));
}
export function nativeTransportMeasurements(value){
 if(!value||typeof value!=='object')return null;
 const bool=key=>value[key]===true;
 const browserOutput=browserOutputMeasurements(value.browserOutput);
 return{...(browserOutput?{browserOutput}:{}),...(Array.isArray(value.receiveFailures)&&value.receiveFailures.length?{receiveFailures:value.receiveFailures.slice(-8).map(v=>({backend:['native','direct','browser'].includes(v.backend)?v.backend:null,code:typeof v.code==='string'&&/^[A-Z][A-Z0-9_]{1,63}$/.test(v.code)?v.code:'NATIVE_RECEIVE_FAILED',...(['OPEN','CONTEXT','OUTPUT_CATALOG','OUTPUT_PLAN','OUTPUT_OWNERSHIP','INPUT','INPUT_VALIDATION','MOUNT','ANSWER','MONITOR'].includes(v.stage)?{stage:v.stage}:{}),cause:['Error','TypeError','NotSupportedError','OperationError','InvalidStateError','SecurityError','AbortError'].includes(v.cause)?v.cause:'Error'}))}:{}),...(typeof value.networkEnabled==='boolean'?{networkEnabled:value.networkEnabled}:{}),...(Array.isArray(value.retiredReceivers)?{retiredReceivers:value.retiredReceivers.slice(-8).filter(v=>v&&typeof v==='object').map(v=>({normal:v.normal===true,code:Number.isInteger(v.code)?v.code:null,route:receiveRouteMeasurements(v.route),allOutputZero:typeof v.allOutputZero==='boolean'?v.allOutputZero:null,sources:nativePlayoutMeasurements(v.sources)}))}:{}),enabled:bool('enabled'),desktopReceive:bool('desktopReceive'),audioPriority:bool('audioPriority'),autoLeveler:bool('autoLeveler'),mode:['speech','opus','lossless'].includes(value.mode)?value.mode:null,
  senders:Array.isArray(value.senders)?value.senders.slice(0,8).filter(v=>v&&typeof v==='object').map(v=>({channels:[1,2].includes(v.channels)?v.channels:null,targets:Array.isArray(v.targets)?v.targets.slice(0,8).filter(t=>t&&typeof t==='object').map(t=>({phase:['opening','offered','answering','answered','active'].includes(t.phase)?t.phase:'unknown',closed:t.closed===true})):[]})):[],
  receivers:Array.isArray(value.receivers)?value.receivers.slice(0,8).filter(v=>v&&typeof v==='object').map(v=>({backend:['native','direct'].includes(v.backend)?v.backend:'browser',mounted:v.mounted===true,ready:v.ready===true,...outputMeasurements(v),...(v.browserState?{browserState:{connection:['new','connecting','connected','disconnected','failed','closed'].includes(v.browserState.connection)?v.browserState.connection:null,ice:['new','checking','connected','completed','disconnected','failed','closed'].includes(v.browserState.ice)?v.browserState.ice:null,gathering:['new','gathering','complete'].includes(v.browserState.gathering)?v.browserState.gathering:null}}:{}),...(v.route?{route:receiveRouteMeasurements(v.route)}:{})})):[],
  pendingOffers:Number.isInteger(value.pendingOffers)&&value.pendingOffers>=0?Math.min(value.pendingOffers,64):0};
}
