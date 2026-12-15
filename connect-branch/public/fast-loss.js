// Fallback of the fast way (Opus over the HD data channel, pcm-opus.js) to normal Opus (RTP) on a lossy link
// (6.12.2026, latenz-hd-weg). Decided by the RECEIVER of a link from frames that stayed missing after the redundancy (RED)
// rebuilt what it could. Reordering within the 8 ms sorting window is no gap at all. A frame that comes after its slot was
// skipped (SCTP retransmission within the message lifetime, lateAfterGap in realtime-audio.js, logged only) is just as
// missing for the listener: counting it out (7.12., first try) made the guard blind even at 5 % loss. Measured with music (connect-probe/latenz-hd-weg-2026-12-06.md, netem 10±2 ms): with RED the fast way had
// as few gaps as RTP Opus at 1 % loss, 50-100 ms per 45 s at 3 % and 150-220 ms at 5 % (RTP 0-50 ms). The first version held
// on a single missing frame (share 1/998 > 0.1 %) and fell back already at 1 %. Now: at least minGaps missing frames and a
// missing share above holdShare (0.1 %) in 20 s. Measured with this rule's predecessor (0.3 %/10 s, 7.12.): it never held,
// also not at 5 % (90-210 ms gaps per 45 s against 0-50 ms on RTP); at 3 % 1-2 frames per 10 s stay missing, at 1 % 0-1.
//  - window: windowMs of counters, at least minPackets; missing share > holdShare -> hold
//  - hold: the receiver adds 'hold' to its offer (source-ack wire); the sender holds that link (PcmLinkGate) and the
//    receiver mounts the RTP Opus stream, exactly as for the group tiers
//  - hysteresis: after holdMs one new try; a new hold within retryWindowMs of a try doubles holdMs (up to maxHoldMs)
export const FAST_LOSS_DEFAULTS=Object.freeze({windowMs:20000,minPackets:400,holdShare:.001,minGaps:3,holdMs:60000,maxHoldMs:300000,retryWindowMs:120000});
export class FastLossGuard{
 constructor({now=()=>performance.now(),...options}={}){Object.assign(this,FAST_LOSS_DEFAULTS,options,{now});this.samples=[];this.hold=false;this.until=0;this.wait=this.holdMs;this.retriedAt=null;this.holds=0;this.last=null;}
 // packets: cumulative fast-way packets delivered (originals and rebuilt); gaps: cumulative packets that stayed missing.
 // Returns true while the link should be held.
 // expected (optional, cumulative): frames the active sources should have sent. A link that carries almost nothing (relay over
 // TCP, 290 ms: group run 6.12., one guest pair 77-81 % empty) shows few gaps, because gaps only count between arrivals.
 update({packets,gaps,expected}){
  const now=this.now();
  if(this.hold){if(now<this.until)return true;this.hold=false;this.retriedAt=now;this.samples=[];return false;}
  if(!Number.isFinite(packets)||!Number.isFinite(gaps))return false;
  const prev=this.samples.at(-1);if(prev&&(packets<prev.packets||gaps<prev.gaps))this.samples=[];
  this.samples.push({at:now,packets,gaps,expected:Number.isFinite(expected)?expected:null});while(this.samples.length>2&&now-this.samples[1].at>=this.windowMs)this.samples.shift();
  const first=this.samples[0],span=now-first.at,p=packets-first.packets,g=gaps-first.gaps,e=first.expected!==null&&Number.isFinite(expected)?expected-first.expected:0;
  const share=Math.max(p+g>0?g/(p+g):0,e>=this.minPackets?Math.max(0,1-p/e):0);
  this.last={share:Math.round(share*1000)/1000,spanMs:Math.round(span),packets:p,gaps:g};
  const starved=e>=this.minPackets&&1-p/e>this.holdShare;
  if(span<this.windowMs||Math.max(p+g,e)<this.minPackets||share<=this.holdShare||g<this.minGaps&&!starved)return false;
  this.wait=this.retriedAt!==null&&now-this.retriedAt<this.retryWindowMs?Math.min(this.maxHoldMs,this.wait*2):this.holdMs;
  this.hold=true;this.holds++;this.until=now+this.wait;this.samples=[];return true;
 }
 snapshot(){return{hold:this.hold,holds:this.holds,holdMs:this.hold?this.wait:0,...(this.last?{loss:this.last}:{})};}
}
