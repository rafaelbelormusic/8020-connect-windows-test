import {readPCMHeader} from './pcm.js';

// Private PCM data-channel extension, not the RTP format from RFC5109.
// Two originals plus one XOR packet can reconstruct exactly one lost original.
const MAGIC=0x38324631,HEADER=32,MAX_PCM=32808;
export const isRepairPacket=data=>data instanceof ArrayBuffer&&data.byteLength>=4&&new DataView(data).getUint32(0)===MAGIC;
export function repairHeader(data){
 if(!(data instanceof ArrayBuffer)||data.byteLength<HEADER)throw Error('Invalid PCM repair packet');
 const v=new DataView(data),a=v.getUint32(24),b=v.getUint32(28),revision=v.getFloat64(16),base=v.getUint32(12);
 if(v.getUint32(0)!==MAGIC||v.getUint8(4)!==1||v.getUint8(5)!==0||v.getUint16(6)!==HEADER||(base&1)||!Number.isSafeInteger(revision)||revision<1||[a,b].some(n=>n<44||n>MAX_PCM||n%4)||data.byteLength!==HEADER+Math.max(a,b))throw Error('Invalid PCM repair packet');
 return{source:v.getUint32(8),revision,base,lengths:[a,b]};
}
export function encodeRepair(first,second){
 const a=readPCMHeader(first),b=readPCMHeader(second);
 if(a.revision===undefined||a.source!==b.source||a.revision!==b.revision||(a.sequence&1)||b.sequence!==((a.sequence+1)>>>0))throw Error('Unmatched PCM repair pair');
 const data=new ArrayBuffer(HEADER+Math.max(first.byteLength,second.byteLength)),v=new DataView(data);v.setUint32(0,MAGIC);v.setUint8(4,1);v.setUint16(6,HEADER);v.setUint32(8,a.source);v.setUint32(12,a.sequence);v.setFloat64(16,a.revision);v.setUint32(24,first.byteLength);v.setUint32(28,second.byteLength);
 const x=new Uint32Array(first),y=new Uint32Array(second),out=new Uint32Array(data,HEADER);for(let i=0;i<out.length;i++)out[i]=(x[i]??0)^(y[i]??0);return data;
}
class Groups{
 constructor(now=()=>performance.now()){this.now=now;this.groups=new Map();this.maximum=32;this.lifetime=80;}
 get(source,revision,base){
  const now=this.now();for(const[key,g]of this.groups){const age=now-g.at;if(!Number.isFinite(age)||age<0||age>this.lifetime)this.groups.delete(key);}
  const key=source+':'+revision+':'+base;let g=this.groups.get(key);if(!g){while(this.groups.size>=this.maximum)this.groups.delete(this.groups.keys().next().value);g={source,revision,base,at:now,parts:[],parity:null,done:false};this.groups.set(key,g);}return g;
 }
 forget(source){for(const[key,g]of this.groups)if(g.source===source)this.groups.delete(key);}
 finish(g){g.done=true;g.parts=[];g.parity=null;}
 clear(){this.groups.clear();}
}
export class RepairSender extends Groups{
 accept(data){const p=readPCMHeader(data);if(p.revision===undefined)return null;const g=this.get(p.source,p.revision,(p.sequence&0xfffffffe)>>>0);if(g.done)return null;const slot=p.sequence&1;
  // Retain a private copy only while waiting. The arriving partner is consumed
  // synchronously before its caller can transfer/detach or reuse the buffer.
  if(g.parts[1-slot]){const parity=slot?encodeRepair(g.parts[0],data):encodeRepair(data,g.parts[1]);this.finish(g);return parity;}
  g.parts[slot]??=data.slice(0);return null;
 }
}
export class RepairReceiver extends Groups{
 remember(packet,data){const g=this.get(packet.source,packet.revision,(packet.sequence&0xfffffffe)>>>0);if(g.done)return null;const slot=packet.sequence&1;
  if(g.parts[1-slot]){this.finish(g);return null;}
  if(g.parity){g.parts[slot]=data;return this.recover(g);}
  g.parts[slot]??=data.slice(0);return null;
 }
 parity(data){const h=repairHeader(data),g=this.get(h.source,h.revision,h.base);if(g.done)return null;g.parity={data,lengths:h.lengths};return this.recover(g);}
 recover(g){
  if(g.parts[0]&&g.parts[1]){this.finish(g);return null;}
  if(!g.parity||(!g.parts[0]&&!g.parts[1]))return null;
  const missing=g.parts[0]?1:0,other=g.parts[1-missing],length=g.parity.lengths[missing];
  if(other.byteLength!==g.parity.lengths[1-missing]){this.finish(g);throw Error('PCM repair length mismatch');}
  const data=new ArrayBuffer(length),out=new Uint32Array(data),known=new Uint32Array(other),parity=new Uint32Array(g.parity.data,HEADER);for(let i=0;i<out.length;i++)out[i]=parity[i]^(known[i]??0);
  this.finish(g);const p=readPCMHeader(data);if(p.source!==g.source||p.revision!==g.revision||p.sequence!==((g.base+missing)>>>0))throw Error('PCM repair identity mismatch');
  return{data,sequence:p.sequence};
 }
}
export class RepairTransport{
 constructor(now=()=>performance.now()){this.sender=new RepairSender(now);this.enabled=false;this.generated=0;this.sent=0;this.bytes=0;this.skipped=0;this.errors=0;}
 setEnabled(enabled){this.enabled=enabled===true;if(!this.enabled)this.sender.clear();}
 forget(source){this.sender.forget(source);}
 afterSend(data,channel,budget){
  if(!this.enabled)return;
  try{const parity=this.sender.accept(data);if(!parity)return;this.generated++;
   if(channel.readyState!=='open'||!Number.isFinite(budget)||budget<=0||channel.bufferedAmount+parity.byteLength>budget){this.skipped++;return;}
   channel.send(parity);this.sent++;this.bytes+=parity.byteLength;
  }catch{this.errors++;}
 }
 snapshot(){return{enabled:this.enabled,generated:this.generated,sent:this.sent,bytes:this.bytes,skipped:this.skipped,errors:this.errors};}
 clear(){this.setEnabled(false);}
}
