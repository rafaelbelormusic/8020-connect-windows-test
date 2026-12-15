// HD (PCM) for one link can be held while the rest of the room keeps it (group-tier.js: guest ↔
// guest goes to Opus, the host link keeps HD). One gate per music channel, on the single path that
// every state and packet of that channel passes (worker 'send', main-thread channel wrapper).
// A held link sees each source disabled, so its receiver neither waits for music nor reports a stall
// (room-health.js) and mounts the Opus stream named in the catalog instead.
// Source revisions are per source and shared by all links; a receiver rejects the same revision
// with another enabled value. A gate therefore adds its own offset: every hold change raises it by
// one, the link sees a new revision, and packets to it carry revision + offset. A link that was
// never held has offset 0 and gets the very same states and packet objects as before (host link,
// rooms with 1–2 guests): nothing is copied or rewritten there.
const REVISION_AT=32;
export class PcmLinkGate{
 constructor(){this.hold=false;this.offset=0;this.states=new Map();}
 // A source state as published to every link → the state for this link.
 state(value){
  if(Number.isInteger(value?.source)){this.states.delete(value.source);this.states.set(value.source,value);if(this.states.size>128)for(const [id,item]of this.states){if(item.enabled)continue;this.states.delete(id);if(this.states.size<=64)break;}}
  return this.view(value);
 }
 view(value){return!this.hold&&this.offset===0?value:{...value,enabled:value.enabled===true&&!this.hold,revision:value.revision+this.offset};}
 // A PCM packet → the packet for this link, or null while it is held.
 packet(data){
  if(this.hold)return null;if(this.offset===0||!(data instanceof ArrayBuffer)||data.byteLength<REVISION_AT+8)return data;
  const view=new DataView(data);if(view.getUint8(4)!==2)return data;
  const copy=data.slice(0);new DataView(copy).setFloat64(REVISION_AT,view.getFloat64(REVISION_AT)+this.offset);return copy;
 }
 // Returns the states to publish on this link again (each with a new revision), [] if unchanged.
 setHold(hold){hold=hold===true;if(hold===this.hold)return[];this.hold=hold;this.offset++;return[...this.states.values()].map(value=>this.view(value));}
}
