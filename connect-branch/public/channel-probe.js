// A round trip on the actual PCM channel. No shared clock is assumed.
export class ChannelProbe {
  constructor(send,{now=()=>performance.now(),nonce=()=>crypto.randomUUID(),interval=1000,timeout=2000}={}) {
    this.send=send; this.now=now; this.nonce=nonce; this.interval=interval; this.timeout=timeout;
    this.enabled=false; this.pending=null; this.lastSent=-Infinity; this.lastEcho=-Infinity;
    this.firstSent=null;this.lastReply=null;this.samples=[]; this.total=0; this.timeouts=0; this.maximum=0; this.latest=undefined;
  }
  enable() { this.enabled=true; }
  tick() {
    if(!this.enabled) return;
    const now=this.now();
    if(this.pending && now-this.pending.at>=this.timeout) { this.timeouts++; this.pending=null; }
    if(this.pending || now-this.lastSent<this.interval) return;
    const nonce=this.nonce(); this.pending={nonce,at:now};if(this.firstSent===null)this.firstSent=now; this.lastSent=now;
    try { this.send(JSON.stringify({type:'timing-ping',nonce})); }
    catch { this.pending=null; }
  }
  receive(raw) {
    if(typeof raw!=='string' || raw.length>256) return false;
    let data; try { data=JSON.parse(raw); } catch { return false; }
    if(!['timing-ping','timing-pong'].includes(data?.type)) return false;
    if(typeof data.nonce!=='string' || data.nonce.length<1 || data.nonce.length>80) return true;
    const now=this.now();
    if(data.type==='timing-ping') {
      // Bound echo amplification independently of audio frame rate.
      if(now-this.lastEcho<100) return true;
      this.lastEcho=now;
      this.send(JSON.stringify({type:'timing-pong',nonce:data.nonce}));
    } else if(this.pending?.nonce===data.nonce) {
      const elapsed=now-this.pending.at; this.pending=null;
      if(elapsed<0 || !Number.isFinite(elapsed)) return true;
      if(elapsed>=this.timeout)this.timeouts++;else this.lastReply=now;
      this.latest=elapsed; this.maximum=Math.max(this.maximum,elapsed); this.samples.push(elapsed); this.total++;
      if(this.samples.length>60) this.samples.shift();
    }
    return true;
  }
  metrics() {
    const sorted=[...this.samples].sort((a,b)=>a-b),now=this.now(),base=this.lastReply??this.firstSent,age=base===null?null:now-base;
    const unresponsive=this.enabled&&age!==null&&Number.isFinite(age)&&age>=this.timeout;
    return {rtt:this.latest,p95:sorted.length?sorted[Math.ceil(sorted.length*.95)-1]:undefined,max:this.total?this.maximum:undefined,samples:this.total,timeouts:this.timeouts,enabled:this.enabled,unresponsive,replyAgeMs:this.lastReply===null?null:Math.max(0,now-this.lastReply)};
  }
  close() { this.enabled=false; this.pending=null;this.firstSent=null;this.lastReply=null; }
}
