import {PCMRangeTrace} from './pcm-range-trace.js';
const outcomes=['accepted','backlog','blocked','error'];
const fields=['requestedPackets','requestedBytes','requestedSourceMs',...outcomes.flatMap(kind=>[kind+'Packets',kind+'Bytes',kind+'SourceMs'])];
const empty=()=>Object.fromEntries(fields.map(key=>[key,0]));
// These bytes include our PCM header, not SCTP/DTLS/IP or RTP video overhead.
// Sample duration is summed across sources; it is never audio delivered to an ear.
export class PCMSendMetrics {
 constructor(now=()=>performance.now()){this.ranges=new PCMRangeTrace();this.now=now;this.totals=empty();this.baseline={at:now(),totals:empty()};this.lastAt=this.baseline.at;this.window=undefined;}
 record(packet,outcome){
  if(!outcomes.includes(outcome)||!(packet instanceof ArrayBuffer)||packet.byteLength<32)return false;
  const view=new DataView(packet),version=view.getUint8(4),header=version===2?40:32,channels=view.getUint8(5),rate=view.getUint32(16),frames=view.getUint32(20);
  if(view.getUint32(0)!==0x38303230||![1,2].includes(version)||channels<1||channels>8||rate<8000||rate>192000||!frames||frames*channels>8192||packet.byteLength!==header+frames*channels*4)return false;
  const bytes=packet.byteLength,ms=frames/rate*1000;
  this.ranges.record({source:view.getUint32(8),sequence:view.getUint32(12),revision:version===2?view.getFloat64(32):0,frame:view.getFloat64(24),frames,rate},outcome,this.now());
  for(const key of ['requested',outcome]){this.totals[key+'Packets']++;this.totals[key+'Bytes']+=bytes;this.totals[key+'SourceMs']+=ms;}
  return true;
 }
 snapshot(){
  const at=this.now();
  if(!Number.isFinite(at)||at<this.lastAt){this.window=undefined;this.baseline={at,totals:{...this.totals}};}
  else if(at-this.baseline.at>=3000){this.window={ms:at-this.baseline.at,from:this.baseline.at,to:at,...Object.fromEntries(fields.map(key=>[key,this.totals[key]-this.baseline.totals[key]]))};this.baseline={at,totals:{...this.totals}};}
  this.lastAt=at;return{...this.totals,at,ranges:this.ranges.snapshot(),window:this.window?{...this.window}:undefined};
 }
}
export function pcmSendLabel(value){
 if(!value)return 'PCM-Sendemessung noch nicht verfügbar.';
 const w=value.window;
 const detail=w?`Letzter Messabschnitt ${(w.ms/1000).toFixed(1)} s: angefordert ${(w.requestedBytes*8/(w.ms*1000)).toFixed(2)} Mbit/s, an Kanal übergeben ${(w.acceptedBytes*8/(w.ms*1000)).toFixed(2)} Mbit/s; Sendestau ${w.backlogPackets} Pakete / ${Math.round(w.backlogSourceMs)} ms Quellenzeit, ohne Quellenfreigabe ${w.blockedPackets} Pakete, Sendefehler ${w.errorPackets}.`:'Messabschnitt wird aufgebaut.';
 return `PCM-Sendebilanz: ${value.acceptedPackets}/${value.requestedPackets} Pakete an Kanal übergeben. ${detail} Quellenzeiten sind über Quellen summiert; keine Zustellbestätigung.`;
}
