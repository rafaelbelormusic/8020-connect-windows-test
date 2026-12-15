// Audio first on a weak link. 27.11.2026: one phone on a thin link (send rate down to
// 72 kbit/s, 3 % loss, RTT up to 1.4 s) kept its full picture and lost 6–7 % of the sound in
// both directions. Each sender judges its own link to one peer from what the other end
// reports (round trip, loss) and steps what it sends to that peer only:
//   0 normal · 1 picture capped · 2 picture small, Opus 32 kbit/s · 3 camera paused, screen
//   small, Opus 24 kbit/s · 4 no picture at all (only while a screen is sent).
// The redundant copy (RED) stays: it is what turns 3 % loss into hardly any gap; the two
// copies only have to fit the link. The bitrate estimate says nothing without video and
// stays low while little is sent, so it only counts together with a long round trip and
// never for going up. Going up is a timed trial after a short round trip; steady random loss
// (Wi-Fi with a few percent) does not block it, the trial itself shows whether the link carries
// more, and a failed one waits twice as long.
// The round trip counts as its rise over the link's own lowest value (replay of the lessons of
// 25.11.–2.12.2026: a relay student at a steady 430 ms would otherwise have lost the camera for
// the whole lesson). After an interruption or a change of route the first readings describe
// the gap, not the link: they are skipped.
export const LINK_LEVELS=[
 {camera:null,screen:null,audio:null},
 {camera:{maxBitrate:500000},screen:{maxBitrate:800000},audio:null},
 {camera:{maxBitrate:150000},screen:{maxBitrate:300000},audio:32000},
 {camera:{active:false,maxBitrate:null},screen:{maxBitrate:100000},audio:24000},
 {camera:{active:false,maxBitrate:null},screen:{active:false,maxBitrate:null},audio:24000}];
const PAUSE=3,row=level=>LINK_LEVELS[Number.isInteger(level)&&level>=0&&level<LINK_LEVELS.length?level:0];
// What one video sender may do at this level; null = no restriction from the link.
export const linkLimit=(level,kind)=>row(level)[kind==='screen'?'screen':'camera'];
// Ceiling for the Opus senders to this peer; null = none.
export const linkAudioCap=level=>row(level).audio;
// Round trip and loss as the receiver reports them for our own streams: the candidate pair
// measures only every few seconds and its checks wait in the same queue. Only fresh reports
// count: a paused or ended stream keeps its last report, and a value from the jam would hold
// the link down for good.
export function reportedLink(stats,freshMs=10000){
 let newest=-Infinity,rtt=null,loss=null;const rows=[];
 for(const r of stats?.values?.()??[]){if(Number.isFinite(r.timestamp))newest=Math.max(newest,r.timestamp);if(r.type==='remote-inbound-rtp')rows.push(r);}
 for(const r of rows){
  if(!Number.isFinite(r.timestamp)||newest-r.timestamp>freshMs)continue;
  if(Number.isFinite(r.roundTripTime)&&r.roundTripTime>=0)rtt=Math.max(rtt??0,r.roundTripTime*1000);
  // Loss from audio reports only: a video report covers few packets and jumps on plain random loss
  // (seen: 3 % loss at 5 Mbit/s paused a camera). Without Opus on this connection (lossless mode)
  // there is no loss reading and only the round trip counts.
  if((r.kind??r.mediaType)!=='video'&&Number.isFinite(r.fractionLost)&&r.fractionLost>=0&&r.fractionLost<=1)loss=Math.max(loss??0,r.fractionLost*100);
 }
 return{rttMs:rtt===null?null:Math.round(rtt),lossPct:loss===null?null:Math.round(loss*10)/10};
}
// Test switch, never set by the product UI: pins the level of every link of this client (host or
// guest) without a bad network. URL ?link-adapt-pin=0…4 (read at start) or localStorage
// '8020-link-adapt-pin' = '0'…'4' (read in every stats round, so a test can change it while the call
// runs; remove the entry to hand control back). Level 4 needs a shared screen, otherwise it is 3.
export function linkAdaptPin(location=globalThis.location,storage){
 const read=value=>/^[0-4]$/.test(String(value??''))?Number(value):null;
 try{const url=read(new URLSearchParams(location?.search??'').get('link-adapt-pin'));if(url!==null)return url;}catch{}
 try{return read((storage??globalThis.localStorage)?.getItem('8020-link-adapt-pin'));}catch{return null;}
}
const known=value=>Number.isFinite(value)&&value>=0?value:null;
export class LinkAdapt{
 constructor({now=()=>performance.now(),badRiseMs=250,badLossPct=2,lowKbit=250,severeRiseMs=600,aloneRiseMs=800,aloneLossPct=10,goodRiseMs=100,goodLossPct=5,baseMaxMs=500,downMs=2500,lossMs=9000,stepMs=6000,graceMs=10000,upMs=20000,upMaxMs=320000,failMs=30000}={}){
  Object.assign(this,{now,badRiseMs,badLossPct,lowKbit,severeRiseMs,aloneRiseMs,aloneLossPct,goodRiseMs,goodLossPct,baseMaxMs,downMs,lossMs,stepMs,graceMs,upMs,upMaxMs,failMs});
  this.level=0;this.since={};this.changedAt=-Infinity;this.raisedAt=-Infinity;this.wait=upMs;this.base=null;this.route=undefined;this.quietUntil=-Infinity;
 }
 held(key,on,now){if(!on){this.since[key]=null;return -1;}this.since[key]??=now;return now-this.since[key];}
 // The link is down or being repaired: nothing counts, and neither do the first readings afterwards.
 interrupted(){this.since={};this.quietUntil=this.now()+this.graceMs;}
 // One reading per stats round. video: a picture is being sent to this peer right now;
 // screen: one of them is a screen; route: any value that changes with the network path;
 // pin: test switch (linkAdaptPin). Returns {level,reason} when the level changed.
 update({rttMs,lossPct,kbit,video=false,screen=false,route,pin=null}={}){
  const now=this.now(),rtt=known(rttMs),loss=known(lossPct),rate=video&&Number.isFinite(kbit)&&kbit>0?kbit:null,top=screen?LINK_LEVELS.length-1:PAUSE;
  if(Number.isInteger(pin)&&pin>=0){const level=Math.min(pin,top);this.since={};return level===this.level?null:this.set(level,'pinned',now);}
  if(this.level>top)return this.set(top,'screen-ended',now);
  // Another path has another round trip of its own.
  if(route!==this.route){if(this.route!==undefined){this.base=null;this.interrupted();}this.route=route;}
  if(now<this.quietUntil)return null;
  // Missing reports are neither trouble nor recovery.
  if(rtt===null&&loss===null){this.since={};return null;}
  // A link is never taken to be slower by nature than baseMaxMs: a call that starts in a jam must still be seen.
  if(rtt!==null)this.base=Math.min(this.base??Infinity,rtt,this.baseMaxMs);
  const rise=rtt===null?null:rtt-this.base,lossy=loss!==null&&loss>=this.badLossPct,thin=rate!==null&&rate<this.lowKbit,slow=rise!==null&&rise>=this.badRiseMs,long=rise!==null&&rise>=this.aloneRiseMs;
  const severe=rise!==null&&(rise>=this.aloneRiseMs*1.5||rise>=this.severeRiseMs&&lossy);
  // Heavy loss alone must last over more than one report before it counts.
  const heavy=loss!==null&&loss>=this.aloneLossPct,lasting=this.held('heavy',heavy,now)>=this.lossMs;
  // The estimate may only reduce the picture, never pause it (level 2 at most).
  const bad=severe||slow&&(lossy||thin&&this.level<2)||lasting||long;
  const good=!bad&&!heavy&&rise!==null&&rise<this.goodRiseMs&&(loss===null||loss<this.goodLossPct);
  const severeFor=this.held('severe',severe,now),badFor=this.held('bad',bad,now),goodFor=this.held('good',good,now);
  if(severeFor>=this.downMs&&this.level<PAUSE)return this.set(PAUSE,'severe',now);
  // Past the camera pause only a jam takes the screen too, not the base level of a lossy, distant link.
  if(badFor>=this.downMs&&now-this.changedAt>=this.stepMs&&this.level<(severeFor>=this.downMs?top:PAUSE))return this.set(this.level+1,slow&&lossy?'rtt-loss':slow&&thin?'rtt-bitrate':long?'rtt':'loss',now);
  if(goodFor>=this.wait&&this.level>0)return this.set(this.level-1,'recovered',now);
  return null;
 }
 set(level,reason,now){
  if(level>this.level){
   // Trouble right after a step up: that trial failed, wait twice as long for the next one.
   this.wait=now-this.raisedAt<this.failMs?Math.min(this.wait*2,this.upMaxMs):this.upMs;this.raisedAt=-Infinity;
  }else this.raisedAt=now;
  this.level=level;this.changedAt=now;this.since={};return{level,reason};
 }
}
// One line for the status strip while any link is held back (never silently).
export function linkAdaptText(peers){
 const held=(Array.isArray(peers)?peers:[]).filter(peer=>peer?.level>0);if(!held.length)return '';
 const names=held.map(peer=>String(peer.name??'').trim()).filter(Boolean).slice(0,4).join(', ');
 return 'Schwache Verbindung'+(names?' zu '+names:'')+': Bild '+(held.some(peer=>peer.level>=PAUSE)?'pausiert':'reduziert')+', der Ton hat Vorrang.';
}
