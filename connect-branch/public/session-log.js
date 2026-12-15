// Running log of a call for later fault analysis, written to disk while the
// call runs (not only at its end). Numbers and fixed labels only: no media,
// addresses, chat texts or credentials.
const num=value=>Number.isFinite(value)?Math.round(value*100)/100:null;
export class SessionLog{
 constructor({native,run,now=()=>performance.now(),wall=()=>Date.now(),schedule=(fn,wait)=>setInterval(fn,wait),flushMs=5000,maxQueue=4000,onError=()=>{}}={}){
  Object.assign(this,{native,run,now,wall,maxQueue,onError});this.queue=[];this.dropped=0;this.busy=false;this.supported=typeof native?.appendSessionLog==='function'&&typeof run==='string';
  this.lag=0;this.lastTick=null;if(this.supported){schedule(()=>void this.flush(),flushMs);schedule(()=>this.tick(),250);}
 }
 tick(){const t=this.now();if(this.lastTick!==null)this.lag=Math.max(this.lag,t-this.lastTick-250);this.lastTick=t;}
 push(row){if(!this.supported)return;if(this.queue.length>=this.maxQueue){this.queue.shift();this.dropped++;}this.queue.push(row);}
 event(kind,data={}){this.push({t:this.wall(),p:num(this.now()),e:String(kind).slice(0,40),...data});}
 sample(data){const row={t:this.wall(),p:num(this.now()),lagMs:num(this.lag),...data};this.lag=0;this.push(row);}
 async flush(){
  if(!this.supported||this.busy||!this.queue.length)return false;
  this.busy=true;const rows=this.queue.splice(0,400),lost=this.dropped;this.dropped=0;
  try{await this.native.appendSessionLog(this.run,[...(lost?[{t:this.wall(),e:'log-dropped',rows:lost}]:[]),...rows].map(row=>JSON.stringify(row)).join('\n')+'\n');return true;}
  catch(error){this.queue.unshift(...rows);const over=Math.max(0,this.queue.length-this.maxQueue);this.queue.splice(0,over);this.dropped+=lost+over;this.onError(error);return false;}
  finally{this.busy=false;}
 }
}
// Per received audio track: what the jitter buffer did in this interval.
export class ReceiveCounters{
 constructor(){this.last=new Map();}
 read(stats){
  const rows=[],next=new Map();
  for(const r of stats.values())if(r.type==='inbound-rtp'&&(r.kind??r.mediaType)==='audio'){
   const o=this.last.get(r.id)??{},d=key=>Number.isFinite(r[key])&&Number.isFinite(o[key])?r[key]-o[key]:null;next.set(r.id,r);
   const emitted=d('jitterBufferEmittedCount');
   rows.push({mid:typeof r.mid==='string'?r.mid.slice(0,8):null,bufMs:emitted>0?num(1000*d('jitterBufferDelay')/emitted):null,targetMs:emitted>0?num(1000*d('jitterBufferTargetDelay')/emitted):null,faster:d('removedSamplesForAcceleration'),slower:d('insertedSamplesForDeceleration'),concealed:d('concealedSamples'),concealEvents:d('concealmentEvents'),lost:d('packetsLost'),packets:d('packetsReceived'),samples:d('totalSamplesReceived'),jitterMs:num(r.jitter*1000)});
  }
  this.last=next;return rows.slice(0,6);
 }
}
const bounded=(value,max)=>Number.isFinite(value)&&value>=-max&&value<=max?value:null;
// What a guest tells the host about its own side every few seconds.
export function readGuestDiagnostics(value){
 if(value?.type!=='session-diag-v1'||!Array.isArray(value.audio))return null;
 const keys=['bufMs','targetMs','faster','slower','concealed','concealEvents','lost','packets','samples','jitterMs'];
 return{lagMs:bounded(value.lagMs,1e6),clockMs:bounded(value.clockMs,1e12),...(Number.isInteger(value.rate)&&value.rate>=8000&&value.rate<=192000?{rate:value.rate}:{}),...(Number.isFinite(value.hd?.ms)&&value.hd.ms>0&&value.hd.ms<=60000&&Number.isFinite(value.hd?.emptyMs)&&value.hd.emptyMs>=0&&value.hd.emptyMs<=value.hd.ms?{hd:{ms:Math.round(value.hd.ms),emptyMs:Math.round(value.hd.emptyMs)}}:{}),mode:['opus','speech','lossless','filtered'].includes(value.mode)?value.mode:null,hidden:value.hidden===true,audio:value.audio.slice(0,6).map(row=>({mid:typeof row?.mid==='string'?row.mid.slice(0,8):null,...Object.fromEntries(keys.map(key=>[key,bounded(row?.[key],1e9)]))}))};
}
const pick=(value,list,other='unknown')=>list.includes(value)?value:other;
const whole=value=>Number.isFinite(value)&&value>=0&&value<1e6?Math.round(value):null;
const lean=row=>Object.fromEntries(Object.entries(row).filter(([,value])=>value!==null&&value!==undefined));
const videoCodec=mime=>pick(String(mime??'').toLowerCase().replace('video/',''),['vp8','vp9','h264','h265','av1']);
// Hardware or software only, never the raw implementation name.
const coderKind=(name,efficient)=>{const text=String(name??'');return /videotoolbox|mediafoundation|mediacodec|vaapi|nvenc|nvdec|qsv|d3d11|dxva|v4l2|external|hardware/i.test(text)||efficient===true?'hardware':/libvpx|openh264|libaom|dav1d|ffmpeg|svt|rav1e|software/i.test(text)||efficient===false?'software':'unknown';};
// Per link and stats window: the picture as sent and as received, plus the
// audio playout delay. Deltas use the reports' own timestamps, because the
// app reads statistics at uneven distances. Empty fields are left out.
export class VideoCounters{
 constructor(){this.last=new Map();}
 read(stats){
  const tx=[],rx=[],next=new Map();let window=null,delay=0,samples=0;
  for(const r of stats.values()){
   const out=r.type==='outbound-rtp',playout=r.type==='media-playout';
   if(!(playout?r.kind==='audio':(out||r.type==='inbound-rtp')&&(r.kind??r.mediaType)==='video'))continue;
   next.set(r.id,r);const o=this.last.get(r.id),ms=o&&Number.isFinite(r.timestamp)&&Number.isFinite(o.timestamp)?r.timestamp-o.timestamp:null;if(!(ms>0))continue;window=Math.max(window??0,ms);
   const d=key=>Number.isFinite(r[key])&&Number.isFinite(o[key])&&r[key]>=o[key]?r[key]-o[key]:null,rate=(key,scale)=>{const value=d(key);return value===null?null:num(value*scale/ms);},per=(sum,count)=>{const n=d(count),value=d(sum);return n>0&&value!==null?num(1000*value/n):null;},scaled=(value,scale)=>value===null?null:num(value*scale);
   if(playout){const n=d('totalSamplesCount'),value=d('totalPlayoutDelay');if(n>0&&value!==null){delay+=value;samples+=n;}continue;}
   const mid=typeof r.mid==='string'?r.mid.slice(0,8):null,codec=videoCodec(stats.get(r.codecId)?.mimeType);
   if(out){
    if(r.active===false)continue;const source=stats.get(r.mediaSourceId),limits=key=>{const a=r.qualityLimitationDurations?.[key],b=o.qualityLimitationDurations?.[key];return Number.isFinite(a)&&Number.isFinite(b)&&a>=b?num((a-b)*1000):null;};
    // A sender without a picture source and without traffic says nothing.
    if(!d('bytesSent')&&!(source?.framesPerSecond>0))continue;
    tx.push(lean({mid,what:r.contentType==='screenshare'?'screen':null,w:whole(r.frameWidth),h:whole(r.frameHeight),fps:num(r.framesPerSecond),encFps:rate('framesEncoded',1000),srcW:whole(source?.width),srcH:whole(source?.height),srcFps:num(source?.framesPerSecond),kbit:rate('bytesSent',8),targetKbit:scaled(Number.isFinite(r.targetBitrate)?r.targetBitrate:null,.001),limit:pick(r.qualityLimitationReason,['none','cpu','bandwidth','other']),cpuMs:limits('cpu'),bwMs:limits('bandwidth'),resChanges:d('qualityLimitationResolutionChanges'),nack:d('nackCount'),pli:d('pliCount'),fir:d('firCount'),encMs:per('totalEncodeTime','framesEncoded'),enc:coderKind(r.encoderImplementation,r.powerEfficientEncoder),codec}));
   }else{
    // Reports of ended tracks stay in the statistics; only moving ones count.
    if(!d('packetsReceived')&&!d('framesDecoded')&&!d('freezeCount'))continue;
    const lost=Number.isFinite(r.packetsLost)&&Number.isFinite(o.packetsLost)?r.packetsLost-o.packetsLost:null;
    rx.push(lean({mid,w:whole(r.frameWidth),h:whole(r.frameHeight),fps:rate('framesDecoded',1000),kbit:rate('bytesReceived',8),freezes:d('freezeCount'),freezeMs:scaled(d('totalFreezesDuration'),1000),bufMs:per('jitterBufferDelay','jitterBufferEmittedCount'),dropped:d('framesDropped'),lost,nack:d('nackCount'),pli:d('pliCount'),decMs:per('totalDecodeTime','framesDecoded'),dec:coderKind(r.decoderImplementation,r.powerEfficientDecoder),codec}));
   }
  }
  this.last=next;return{ms:window===null?null:Math.round(window),tx:tx.slice(0,6),rx:rx.slice(0,6),playoutMs:samples>0?num(1000*delay/samples):null};
 }
}
const guestVideoKeys=['w','h','fps','kbit','freezes','freezeMs','bufMs','dropped','lost','nack','pli','decMs'];
// The picture a guest receives from us, as that guest measured it.
export function readGuestVideo(value){
 if(!Array.isArray(value?.video))return null;
 return{videoMs:bounded(value.videoMs,1e6),video:value.video.slice(0,6).map(row=>lean({mid:typeof row?.mid==='string'?row.mid.slice(0,8):null,...Object.fromEntries(guestVideoKeys.map(key=>[key,bounded(row?.[key],1e9)])),dec:pick(row?.dec,['hardware','software','unknown'],null),codec:pick(row?.codec,['vp8','vp9','h264','h265','av1','unknown'],null)}))};
}
// The guest's own view of the link: round trip and kind of route, no addresses.
export function readGuestLink(value){
 const kinds=['host','srflx','prflx','relay'],route=value?.route;if(!Number.isFinite(value?.rttMs)&&!route)return null;
 return{rttMs:bounded(value.rttMs,1e6),route:route&&typeof route==='object'?{local:pick(route.local,kinds),remote:pick(route.remote,kinds),protocol:pick(route.protocol,['udp','tcp','tls'])}:null};
}
// Test rooms are told apart by name; the name itself never reaches the log.
export function sessionFlags({names=[],role,desktop,build}={}){
 return{test:names.some(name=>/^(qa-|dauerraumpruefung)/i.test(String(name??''))),role:pick(role,['host','guest'],null),desktop:desktop===true,build:typeof build==='string'&&/^\d{1,4}(\.\d{1,5}){1,3}(-[a-z0-9.]{1,16})?$/i.test(build)?build:null};
}
const audioModes=['opus','speech','lossless','filtered'];
export const audioModeRow=(desired,state)=>({mode:pick(desired,audioModes,null),actual:pick(state?.actual,audioModes,null),phase:pick(state?.phase,['pending','applied','failed'],null)});
export function leftRow(peer,reason,now=Date.now()){
 const since=value=>Number.isFinite(value)&&now>=value?Math.round(now-value):null;
 return{role:pick(peer?.member?.role,['host','guest'],null),reason:pick(reason,['left','lost','removed','replaced','rebuild','resync','signal-lost','session-end']),state:pick(peer?.pc?.connectionState,['new','connecting','connected','disconnected','failed','closed']),connectedMs:since(peer?.connectedAt),aliveMs:since(peer?.createdAt)};
}
