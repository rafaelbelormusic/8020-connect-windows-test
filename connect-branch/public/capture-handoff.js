// Explicit local diagnostic only. Wall-clock stamps separate MessagePort
// residence from the render-clock age model; they never control audio expiry.
// Clock quantization/adjustment prevents an acoustic latency interpretation.
export class CaptureHandoff {
 constructor(){this.measuredPackets=0;this.invalidPackets=0;this.maxHandoffMs=0;this.expiredWithSlowHandoff=0;this.expiredWithShortHandoff=0;this.events=[];this.bursts=[];this.taskMaxMs={capture:0,send:0,receive:0,stats:0,'rtc-send':0};this.taskMaxEvents={};this.taskEvents=[];this.workerLoop={samples:0,maxGapMs:0,longGaps:0,events:[]};}
 task(kind,from,to){
  if(!Object.hasOwn(this.taskMaxMs,kind)||!Number.isFinite(from)||!Number.isFinite(to)||to<from)return;
  const elapsedMs=to-from;
  if(elapsedMs>this.taskMaxMs[kind]){this.taskMaxMs[kind]=elapsedMs;this.taskMaxEvents[kind]={from,to,elapsedMs};}
  if(elapsedMs>80){this.taskEvents.push({kind,from,to,elapsedMs});if(this.taskEvents.length>32)this.taskEvents.shift();}
 }
 heartbeat(at){
  if(!Number.isFinite(at)||this.lastBeat!==undefined&&at<this.lastBeat)return;
  if(this.lastBeat!==undefined){const gapMs=at-this.lastBeat;if(gapMs>this.workerLoop.maxGapMs){this.workerLoop.maxGapMs=gapMs;this.workerLoop.maxGapEvent={from:this.lastBeat,to:at,gapMs};}if(gapMs>400){this.workerLoop.longGaps++;this.workerLoop.events.push({from:this.lastBeat,to:at,gapMs});if(this.workerLoop.events.length>32)this.workerLoop.events.shift();}}
  this.lastBeat=at;this.workerLoop.samples++;
 }
 record(packet,at,lowerMs){
  const handoffMs=at-packet.emittedAt;
  if(!Number.isFinite(packet.emittedAt)||!Number.isFinite(handoffMs)||handoffMs< -10||handoffMs>60000){this.invalidPackets++;return;}
  const ms=Math.max(0,handoffMs);this.measuredPackets++;this.maxHandoffMs=Math.max(this.maxHandoffMs,ms);
  if(lowerMs>80){if(ms>80)this.expiredWithSlowHandoff++;else this.expiredWithShortHandoff++;}
  if(ms>80||lowerMs>80){
   this.events.push({at,sequence:packet.sequence,frame:packet.frame,rate:packet.rate,handoffMs:ms,captureLowerMs:lowerMs??null});if(this.events.length>32)this.events.shift();
   // Compact diagnostic-only history survives a later busy period that fills
   // the detailed ring. Group only consecutive packets of the same source.
   let burst=this.bursts.at(-1);const same=burst&&burst.source===(packet.source??null)&&Number.isFinite(at)&&at>=burst.endAt&&at-burst.endAt<=250&&packet.sequence===burst.lastSequence+1;
   if(!same){burst={source:packet.source??null,startAt:at,endAt:at,count:0,firstSequence:packet.sequence,lastSequence:packet.sequence,maxHandoffMs:0,maxCaptureLowerMs:null};this.bursts.push(burst);if(this.bursts.length>64)this.bursts.shift();}
   burst.endAt=at;burst.count++;burst.lastSequence=packet.sequence;burst.maxHandoffMs=Math.max(burst.maxHandoffMs,ms);if(Number.isFinite(lowerMs))burst.maxCaptureLowerMs=Math.max(burst.maxCaptureLowerMs??0,lowerMs);
  }
 }
 snapshot(){return {scope:'Optional same-host handoff and elapsed task/heartbeat spans. Task spans include descheduling or GC, not CPU execution time. Adjustable producer wall clock; no expiry policy, network or acoustic latency claim.',measuredPackets:this.measuredPackets,invalidPackets:this.invalidPackets,maxHandoffMs:this.maxHandoffMs,expiredWithSlowHandoff:this.expiredWithSlowHandoff,expiredWithShortHandoff:this.expiredWithShortHandoff,events:this.events.map(v=>({...v})),bursts:this.bursts.map(v=>({...v})),taskMaxMs:{...this.taskMaxMs},taskMaxEvents:structuredClone(this.taskMaxEvents),taskEvents:this.taskEvents.map(v=>({...v})),workerLoop:structuredClone(this.workerLoop)};}
}
