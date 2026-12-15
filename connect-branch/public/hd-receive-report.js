// HD from the host that a far route does not carry to the guest (4.12.2026).
// hd-degrade.js judges what arrives at the host. The other direction (host -> guest) can only be judged by
// the guest, so the guest runs the same HdDegrade over the HD playout of the host and reports a finding over
// the control channel ({type:'hd-receive-empty-v1'}). The host adds a fresh report to the AutoOpus list.
// Old hosts ignore the unknown type; old guests never send it. No server change.
// Counter-check against a false switch: the host acts only when its own round trip to that guest is far
// as well (rttMs at or above farRttMs) and the report itself is over the limits of hd-degrade.js.
export const HD_RECEIVE_REPORT='hd-receive-empty-v1';

// Guest side: the message for one finding, at most every intervalMs while the finding lasts.
export class HdReceiveSender{
 constructor({now=()=>performance.now(),intervalMs=2000}={}){Object.assign(this,{now,intervalMs});this.lastAt=-Infinity;}
 reset(){this.lastAt=-Infinity;}
 message(finding){
  if(!finding)return null;const now=this.now();if(now-this.lastAt<this.intervalMs)return null;this.lastAt=now;
  const round=(value,digits=0)=>Number.isFinite(value)?Math.round(value*10**digits)/10**digits:null;
  return{type:HD_RECEIVE_REPORT,emptyShare:round(finding.emptyShare,2),windowMs:round(finding.windowMs),rtt:round(finding.rtt)};
 }
}

// Host side: reports per guest, valid for freshMs.
export class HdReceiveReports{
 constructor({now=()=>performance.now(),freshMs=3000,emptyShare=.75,windowMs=4000,farRttMs=150}={}){Object.assign(this,{now,freshMs,emptyShare,windowMs,farRttMs});this.reports=new Map();}
 reset(){this.reports.clear();}
 // value: parsed control message; returns true when it was accepted.
 receive(id,value){
  if(typeof id!=='string'||value?.type!==HD_RECEIVE_REPORT)return false;
  const share=Number(value.emptyShare),window=Number(value.windowMs),rtt=Number(value.rtt);
  if(!(share>=this.emptyShare&&share<=1)||!(window>=this.windowMs&&window<=60000)||!(rtt>=this.farRttMs&&rtt<=10000))return false;
  if(this.reports.size>=16&&!this.reports.has(id))return false;
  this.reports.set(id,{at:this.now(),emptyShare:share,windowMs:Math.round(window),rtt:Math.round(rtt)});return true;
 }
 // peers: [{id, hd (both in HD), rtt (this side's round trip to the guest)}] -> findings like HdDegrade.update.
 fresh(peers=[]){
  const now=this.now(),out=[],ids=new Set();
  for(const peer of peers){
   ids.add(peer?.id);const report=this.reports.get(peer?.id);if(!report)continue;
   if(now-report.at>this.freshMs||peer.hd!==true){this.reports.delete(peer.id);continue;}
   if(!(Number.isFinite(peer.rtt)&&peer.rtt>=this.farRttMs))continue;
   out.push({id:peer.id,reason:'hd-send-empty',emptyShare:report.emptyShare,windowMs:report.windowMs,rtt:Math.round(peer.rtt),guestRtt:report.rtt});
  }
  for(const id of this.reports.keys())if(!ids.has(id))this.reports.delete(id);
  return out;
 }
}
