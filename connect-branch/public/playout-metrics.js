// Per-peer history survives individual playback-node replacement/removal.
const durations=['catchupDiscardedMs','overflowDiscardedMs','staleDiscardedMs','renderedAudioMs','renderedGapMs','gapCoveredByUnderrunMs','startupWaitMs','underrunMs'];
const counters=[...durations,'underrunEpisodes','ingressMeasuredPackets','dispatchDelayedPackets','lateFilledFrames'];
const ingressMaxima=['maxForwardGapMs','maxArrivalRenderGapMs','maxDispatchExcessMs'];
export class PlayoutMetrics {
 constructor(){this.ingressMaxima=Object.fromEntries(ingressMaxima.map(key=>[key,0]));this.episodeCountsKnown=true;this.active=new Map();this.peakMs=0;this.discardedMs=0;this.maxResidenceMs=0;this.peakArrivalMs=0;this.totals=Object.fromEntries(counters.map(key=>[key,0]));}
 update(id,value){
  if(!['queuedMs','peakMs','discardedMs','maxResidenceMs'].every(key=>Number.isFinite(value[key])&&value[key]>=0))return;
  if(![...counters,...ingressMaxima,'peakArrivalMs','reserveMs','targetMs','reportedFrame'].every(key=>value[key]===undefined||Number.isFinite(value[key])&&value[key]>=0))return;
  if(value.targetMs!==undefined&&value.targetMs>(value.dispatchReserve===true?112:80))return;
  if(['ingressMeasuredPackets','dispatchDelayedPackets','lateFilledFrames'].some(key=>value[key]!==undefined&&!Number.isSafeInteger(value[key])))return;
  if(value.ingressGaps!==undefined&&(!Array.isArray(value.ingressGaps)||value.ingressGaps.length>16||!value.ingressGaps.every(e=>e&&['renderFrame','sequence','forwardGapMs','renderGapMs','excessMs'].every(key=>Number.isFinite(e[key])&&e[key]>=0))))return;
  if(value.underrunEpisodes!==undefined&&!Number.isSafeInteger(value.underrunEpisodes))return;
  if(value.underrunFrames!==undefined&&(!Array.isArray(value.underrunFrames)||value.underrunFrames.length>8||!value.underrunFrames.every(e=>['renderFrame','sequence','reserveMs'].every(key=>Number.isFinite(e[key])&&e[key]>=0))))return;
  if(value.underrunEpisodes===undefined)this.episodeCountsKnown=false;
  for(const key of ingressMaxima)this.ingressMaxima[key]=Math.max(this.ingressMaxima[key],value[key]??0);
  for(const key of counters)this.totals[key]+=Math.max(0,(value[key]??0)-(this.active.get(id)?.[key]??0));
  this.peakArrivalMs=Math.max(this.peakArrivalMs,value.peakArrivalMs??0);
  this.discardedMs+=Math.max(0,value.discardedMs-(this.active.get(id)?.discardedMs??0));
  this.peakMs=Math.max(this.peakMs,value.peakMs);this.maxResidenceMs=Math.max(this.maxResidenceMs,value.maxResidenceMs);this.active.set(id,{...value,...(value.ingressGaps?{ingressGaps:value.ingressGaps.map(e=>Object.fromEntries(['renderFrame','sequence','forwardGapMs','renderGapMs','excessMs'].map(key=>[key,e[key]])))}:{}),...(value.underrunFrames?{underrunFrames:value.underrunFrames.map(e=>({...e}))}:{})});
 }
 retire(id){this.active.delete(id);}
 snapshot(){return {...this.ingressMaxima,targetMs:this.active.size&&[...this.active.values()].every(s=>Number.isFinite(s.targetMs))?Math.max(...[...this.active.values()].map(s=>s.targetMs)):null,reserveMs:Math.max(0,...[...this.active.values()].map(s=>s.reserveMs??20)),queuedMs:Math.max(0,...[...this.active.values()].map(s=>s.queuedMs)),peakMs:this.peakMs,discardedMs:this.discardedMs,maxResidenceMs:this.maxResidenceMs,peakArrivalMs:this.peakArrivalMs,...this.totals,underrunEpisodes:this.episodeCountsKnown?this.totals.underrunEpisodes:null,underrunHistory:[...this.active.entries()].filter(([,s])=>s.underrunFrames?.length).map(([source,s])=>({source,outputRate:s.outputRate??null,reportedFrame:s.reportedFrame??null,episodes:s.underrunFrames.map(e=>({...e}))})),formats:[...this.active.values()].filter(s=>s.outputChannels)};}
}
