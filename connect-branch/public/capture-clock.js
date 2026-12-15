// Local render-clock mapping only. A probe bounds asynchronous message RTT;
// render quantum and ahead-of-device scheduling prevent an acoustic latency claim.
export class CaptureClock {
 constructor(now){this.now=now;this.serial=0;this.pending=null;this.samples=[];this.mapping=null;this.resets=0;this.timeouts=0;this.measured=0;this.unknown=0;this.late=0;this.maxLowerMs=0;this.maxUpperMs=0;}
 invalidate(){this.pending=null;this.mapping=null;this.samples=[];this.resets++;}
 probe(send,{urgent=false}={}){const now=this.now();if(this.pending){if(now-this.pending.at<=250)return;this.pending=null;this.timeouts++;}if(this.lastProbe!==undefined&&now-this.lastProbe<(urgent?50:1000))return;this.lastProbe=now;this.pending={nonce:++this.serial,at:now};send({type:'capture-clock',nonce:this.serial});}
 receive(value){
  const now=this.now(),pending=this.pending;if(!pending||value.nonce!==pending.nonce)return false;this.pending=null;
  if(!Number.isSafeInteger(value.frame)||value.frame<0||!Number.isInteger(value.rate)||value.rate<8000||value.rate>192000||now<pending.at||now-pending.at>250){this.timeouts++;return false;}
  const audioMs=value.frame/value.rate*1000,quantumMs=128/value.rate*1000,rtt=now-pending.at;
  const sample={at:now,lo:pending.at-audioMs-quantumMs,hi:now-audioMs+quantumMs,rtt,rate:value.rate};
  // A tighter old RTT cannot justify a mapping contradicted by a new probe.
  // Even a sub25ms render-clock pause can otherwise falsely expire live PCM.
  if(this.mapping&&(this.mapping.rate!==sample.rate||sample.lo>this.mapping.hi||sample.hi<this.mapping.lo)){this.samples=[];this.mapping=null;this.resets++;}
  this.samples=this.samples.filter(s=>now-s.at<=10000);this.samples.push(sample);if(this.samples.length>16)this.samples.shift();this.mapping=this.samples.reduce((best,item)=>item.rtt<best.rtt?item:best,sample);this.lastReply=now;return true;
 }
 observe(packet){
  const now=this.now(),map=this.mapping;
  if(!map||now-this.lastReply>3000||map.rate!==packet.rate){this.unknown++;return null;}
  const end=(packet.frame+packet.samples.length/packet.channels)/packet.rate*1000,lo=now-map.hi-end,hi=now-map.lo-end;
  if(!Number.isFinite(lo)||!Number.isFinite(hi)||hi< -20){this.invalidate();this.unknown++;return null;}
  const value={lowerMs:Math.max(0,lo),upperMs:Math.max(0,hi)};this.measured++;this.maxLowerMs=Math.max(this.maxLowerMs,value.lowerMs);this.maxUpperMs=Math.max(this.maxUpperMs,value.upperMs);if(value.lowerMs>100)this.late++;return value;
 }
 metrics(){const fresh=this.mapping&&this.now()-this.lastReply<=3000;return{calibrated:!!fresh,uncertaintyMs:fresh?this.mapping.hi-this.mapping.lo:null,measured:this.measured,unknown:this.unknown,late:this.late,maxLowerMs:this.maxLowerMs,maxUpperMs:this.maxUpperMs,resets:this.resets,timeouts:this.timeouts};}
}
export function captureClockLabel(metrics=[],ageMs=0){
 if(!metrics.length)return 'Aufnahme-Uhrenabgleich noch nicht verfügbar.';
 const fresh=metrics.filter(m=>m.calibrated&&Number.isFinite(ageMs)&&ageMs>=0&&ageMs<=1000),measured=metrics.reduce((n,m)=>n+m.measured,0),unknown=metrics.reduce((n,m)=>n+m.unknown,0),resets=metrics.reduce((n,m)=>n+m.resets,0),late=metrics.reduce((n,m)=>n+m.late,0);
 return `Lokaler Uhrenabgleich: ${fresh.length}/${metrics.length} Quellen frisch · ${measured} Blöcke zugeordnet, ${unknown} ohne gültige Zuordnung · ${resets} Neuabgleiche. Historischer größter Rechnerzeit-Abstand: ${Math.round(Math.max(...metrics.map(m=>m.maxLowerMs)))}–${Math.round(Math.max(...metrics.map(m=>m.maxUpperMs)))} ms · ${late} Blöcke über 100 ms nach lokalem Modell. Aktuelle Unsicherheit bis ${fresh.length?Math.ceil(Math.max(...fresh.map(m=>m.uncertaintyMs))):'?'} ms. Keine akustische Ende-zu-Ende-Messung.`;
}
