// HD on a host that is itself overloaded (5.12.2026, lesson 3.12. 15:08-15:10, connect-probe/hd-stoerung-2026-12-03.md):
// a second screen share on the software encoder (250-4013 ms per frame) stalled the host's audio clock by 421, 710 and
// 521 ms on a near route (RTT 24-35 ms). HD broke up; two rebuilds did not help (a rebuild cannot remove CPU load) and
// hd-degrade.js only acts on far routes. Opus at 15:10:07, chosen by hand, ended it.
// Rule: while HD runs, two clock stalls (render-slip) of at least slipMs within windowMs, or one such stall while the HD
// playout worker of a peer has reported nothing for staleMs, mean local overload -> Opus right away, without a rebuild.
// In the whole 3.12. session this held only at 15:09:03 (in HD: 64 s before the manual switch) and twice in Opus.
// Earlier variant (5.12.2026, lesson 16:18-16:25): HD was choppy for minutes with only small stalls (20-80 ms) before an 18.8 s
// stall; the rule above fired only after it. So also: one stall of at least smallSlipMs within smallWindowMs and at least
// burstIssues HD playout disturbances (gap, catchup, underrun, stale, overflow) within burstWindowMs. Replayed on all logs
// since 25.11.: 5.12. 16:23:33 (51 s earlier, before the long stall), 3.12. 15:09:13 (the first rule still fires at 15:09:03),
// no other hit, also not in 718 minutes of HD of an empty room overnight.
export const HD_PLAYOUT_ISSUES=new Set(['gap','catchup','underrun','stale-playout','overflow']);
export class HdOverload{
 constructor({now=()=>performance.now(),windowMs=30000,slipMs=200,count=2,staleMs=2500,smallSlipMs=30,smallWindowMs=60000,burstIssues=40,burstWindowMs=30000}={}){Object.assign(this,{now,windowMs,slipMs,count,staleMs,smallSlipMs,smallWindowMs,burstIssues,burstWindowMs});this.slips=[];this.small=[];this.issues=[];}
 reset(){this.slips=[];this.small=[];this.issues=[];}
 // One HD playout disturbance (the app's issue kinds); other kinds are ignored.
 issue(kind){if(!HD_PLAYOUT_ISSUES.has(kind))return;const now=this.now();this.issues.push(now);if(this.issues.length>400)this.issues.splice(0,this.issues.length-400);}
 // ms: how far the audio clock fell behind (RenderSlip.slipMs).
 slip(ms){if(!Number.isFinite(ms))return;const now=this.now();if(ms>=this.smallSlipMs)this.small.push({at:now,ms:Math.round(ms)});if(ms>=this.slipMs)this.slips.push({at:now,ms:Math.round(ms)});this.trim(now);}
 trim(now){while(this.slips.length&&now-this.slips[0].at>this.windowMs)this.slips.shift();if(this.slips.length>16)this.slips.splice(0,this.slips.length-16);
  while(this.small.length&&now-this.small[0].at>this.smallWindowMs)this.small.shift();if(this.small.length>16)this.small.splice(0,this.small.length-16);
  while(this.issues.length&&now-this.issues[0]>this.burstWindowMs)this.issues.shift();}
 // hd: this side sends or receives HD now; staleMs: the longest time any HD playout worker of a peer has been silent.
 // Returns the evidence when this side is overloaded, else null.
 check({hd=false,staleMs=0}={}){
  const now=this.now();this.trim(now);if(!hd)return null;
  const stale=Number.isFinite(staleMs)&&staleMs>=this.staleMs;
  if(this.slips.length&&(this.slips.length>=this.count||stale))return{reason:'hd-local-overload',slips:this.slips.map(item=>item.ms),staleMs:stale?Math.round(staleMs):null};
  if(this.small.length&&this.issues.length>=this.burstIssues)return{reason:'hd-local-overload',slips:this.small.map(item=>item.ms),staleMs:null,issues:this.issues.length};
  return null;
 }
}
