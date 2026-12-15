// 10 ms packets save about 11 ms per direction, but cost dropouts on unsteady
// links (measured: recorded Wi-Fi 8 vs 2, 3 % loss 9 vs 1 in 160/112 s; clean
// and 1 % loss equal). Ask for them only after a proven steady minute of our own
// reception, and go back to 20 ms at the first sign of trouble.
const recent=(rows,since)=>rows.filter(row=>row.at>=since);
export class SteadyLink{
 constructor({steadyMs=60000,windowMs=30000,lockMs=300000,maxExits=2,enterTargetMs=45,exitTargetMs=80}={}){Object.assign(this,{steadyMs,windowMs,lockMs,maxExits,enterTargetMs,exitTargetMs});this.active=false;this.exits=0;this.lockedUntil=-Infinity;this.goodSince=null;this.rows=[];this.last=new Map();}
 // sources: one entry per received audio source, from SpeechMetrics.
 update(sources,now){
  if(!Number.isFinite(now))return this.active;
  const heard=(Array.isArray(sources)?sources:[]).filter(row=>row?.matched&&row.intervalPacketsReceived>0);
  let fresh=heard.length>0,target=0,concealed=0,lost=0,received=0;
  const seen=new Map();
  for(const row of heard){
   const before=this.last.get(row.trackId);seen.set(row.trackId,{lost:row.packetsLost,received:row.packetsReceived});
   if(!before||row.reset||!Number.isFinite(row.targetBufferMs)||!Number.isFinite(row.concealedPercent)||!Number.isSafeInteger(row.packetsLost)||!Number.isSafeInteger(before.lost)||row.packetsReceived===before.received){fresh=false;continue;}
   target=Math.max(target,row.targetBufferMs);concealed+=row.concealedPercent/100*(row.intervalMs??0);lost+=Math.max(0,row.packetsLost-before.lost);received+=Math.max(0,row.packetsReceived-before.received);
  }
  this.last=seen;
  if(!fresh){if(!heard.length){this.goodSince=null;this.rows=[];}return this.active;}
  const loss=lost/Math.max(1,lost+received);
  this.rows=recent(this.rows,now-this.windowMs);this.rows.push({at:now,target,concealed,lost,received});
  if(this.active){
   const sum=key=>this.rows.reduce((n,row)=>n+row[key],0),total=sum('lost')+sum('received');
   if(target>this.exitTargetMs||sum('concealed')>120||total>200&&sum('lost')/total>.02){this.active=false;this.exits++;this.lockedUntil=now+this.lockMs;this.goodSince=null;this.rows=[];}
   return this.active;
  }
  if(target>this.enterTargetMs||concealed>0||loss>.005)this.goodSince=null;else this.goodSince??=now;
  if(this.goodSince!==null&&now-this.goodSince>=this.steadyMs&&now>=this.lockedUntil&&this.exits<this.maxExits){this.active=true;this.rows=[];}
  return this.active;
 }
}
