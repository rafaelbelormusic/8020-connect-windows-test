// HD (PCM over the data channel) that a far route does not carry.
// Measured 4.12.2026 (latency harness, staging, 250 ms PCM lifetime):
//  - step from a clean link to 150 ms one way ("0,150", runs 47226484858, 47228148294): the HD playout
//    of the peer ran empty for 1.3-1.6 s in total right after the step, then HD stayed clean
//    (27-33 of 27-33 tones, 395-416 ms); a call that starts on 150 ms: 1.2-1.3 s empty, then clean;
//  - step to profile "fern" (150 ms, 15 ms jitter, 0.5 % loss, 6 Mbit/s): the playout ran empty about
//    1 s per second from the step on and stayed so (0 of 31 tones). The music never stood still
//    completely (60-500 kbit/s still arrived), so the stall watch in media-recovery.js fired late
//    or not at all (3 of 4 calls kept silent HD for 80 s, run 47226484858).
// One fern call started on the route showed no growing underrun at all for a minute while no tone
// arrived (run 47228148294): the player rendered concealment gaps instead. So this counts what
// matters: the time the player rendered received audio, per mounted HD source of the peer.
// The evidence must be sustained: the share of time without received audio over a window of
// windowMs that is fully covered by samples, at or above emptyShare (3 of 4 s: about twice the worst
// healthy 150 ms transient), on a far route only (on a near route a rebuild may help; that stays with
// MediaRecovery). Counters that go backwards (a new channel or player) start the window again.
// "No received audio" alone could also mean the guest stopped sending (stalled capture, a phone in
// the background) or this side's worker stats went stale. So the window must also contain transport
// evidence (packet gaps or an unanswered probe on the music channel: every measured fern sample had
// it), and stale stats are no evidence at all (the window starts again).
export class HdDegrade{
 constructor({now=()=>performance.now(),windowMs=4000,emptyShare=.75,farRttMs=150}={}){Object.assign(this,{now,windowMs,emptyShare,farRttMs});this.peers=new Map();}
 reset(){this.peers.clear();}
 // peers: [{id, hd (this peer is in HD both ways), sources (unmuted HD sources of the peer that are mounted),
 //          audioMs (cumulative received audio the HD playout of this peer rendered), rtt (ms),
 //          fault (packet gaps or unanswered probe now), stale (this side's stats of the peer are stale)}]
 // Returns the peers whose window is over the limit now, with the evidence.
 update(peers=[]){
  const now=this.now(),seen=new Set(),out=[];if(!Number.isFinite(now))return out;
  for(const peer of peers.slice(0,16)){
   if(typeof peer?.id!=='string')continue;seen.add(peer.id);
   const audio=Number.isFinite(peer.audioMs)&&peer.audioMs>=0?peer.audioMs:null,sources=Number.isInteger(peer.sources)&&peer.sources>0?Math.min(8,peer.sources):0;
   let s=this.peers.get(peer.id);
   const off=peer.hd!==true||!sources||audio===null||peer.stale===true;
   if(off||s&&s.sources!==sources){this.peers.delete(peer.id);if(off)continue;s=null;}
   if(!s){s={samples:[],sources};this.peers.set(peer.id,s);}
   const last=s.samples.at(-1);if(last&&(audio<last.audio||now<=last.at))s.samples=[];
   s.samples.push({at:now,audio,fault:peer.fault===true});
   while(s.samples.length>2&&now-s.samples[1].at>=this.windowMs)s.samples.shift();
   const first=s.samples[0],span=now-first.at,far=Number.isFinite(peer.rtt)&&peer.rtt>=this.farRttMs;
   const share=span>0?Math.max(0,Math.min(1,1-(audio-first.audio)/(span*sources))):null;
   s.last={share:share===null?null:Math.round(share*100)/100,spanMs:Math.round(span),rtt:Number.isFinite(peer.rtt)?Math.round(peer.rtt):null,far,over:false};
   const fault=s.samples.some(sample=>sample.fault);s.last.fault=fault;
   if(span>=this.windowMs&&far&&fault&&share>=this.emptyShare){s.last.over=true;out.push({id:peer.id,reason:'hd-receive-empty',emptyShare:s.last.share,windowMs:s.last.spanMs,rtt:s.last.rtt});}
  }
  for(const id of this.peers.keys())if(!seen.has(id))this.peers.delete(id);
  return out;
 }
 snapshot(id){return this.peers.get(id)?.last??null;}
}
