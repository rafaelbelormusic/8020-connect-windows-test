// Measuring hooks for both Connect pages (teacher and student), evaluated before joining the room.
// They only read what the product already sends on the control channel „control-v1“:
//  - control-input (with id + seq) sent by the teacher and received by the student page, so input loss is counted by ID
//  - control-lease (twice per second from the student) and control-pause: pause gaps without any clock sync
//  - qa-* messages: a side channel for the test itself (student reports REAPER/BeepBox state, teacher asks).
//    The product ignores unknown message types on this channel (app.js onmessage chain).
// Also: DOM input on the controlled picture, the #notice text over time, getStats of the controlled screen video,
// and a click/key -> colour change round trip probe based on requestVideoFrameCallback.
export const qaHooks=String.raw`(()=>{if(window.__qa)return 'already';
const Q=window.__qa={mvs:[],mvr:[],ci:[],rx:[],dom:[],lease:[],pause:[],msgs:[],notice:[],stats:[],out:[],state:null,stateAt:0,ch:null,pcs:[],origin:performance.timeOrigin};
const now=()=>Math.round(performance.now());
const noticeNow=()=>/pausiert/.test(document.getElementById('notice')?.textContent??'');
const leaseAge=()=>Q.lease.length?now()-Q.lease[Q.lease.length-1]:-1;
const ev=e=>{e=e||{};return [e.kind,e.kind==='pointer'?e.action:(e.kind==='key'?(e.down?'down':'up'):e.kind),e.kind==='key'?e.code:(e.button??''),e.kind==='pointer'?[Math.round(e.x*1e4)/1e4,Math.round(e.y*1e4)/1e4]:0];};
const sourceKinds=new WeakMap(),screenStreams=new WeakMap();
let nextStream=0;
const dc=RTCDataChannel.prototype,ds=dc.send;
dc.send=function(x){try{if(/^control-move/.test(this.label))Q.mvs.push(now());if(this.label==='control-v1'&&typeof x==='string'){if(!x.startsWith('{"type":"qa-'))Q.ch=this;if(x.startsWith('{"type":"video-source"')){
 const {mid,kind,active}=JSON.parse(x);
 if(!sourceKinds.has(this))sourceKinds.set(this,new Map());
 if(typeof mid==='string'&&['screen','camera'].includes(kind))sourceKinds.get(this).set(mid,active===false?null:kind);
}if(x.startsWith('{"type":"control-input"')){const v=JSON.parse(x);Q.ci.push([now(),v.id,v.seq,...ev(v.event),noticeNow()?1:0,leaseAge()]);}}}catch{}return ds.call(this,x);};
const od=Object.getOwnPropertyDescriptor(dc,'onmessage');
const seen=function(e){try{if(/^control-move/.test(this.label)){Q.mvr.push(now());return false;}if(this.label!=='control-v1'||typeof e.data!=='string')return false;const d=e.data;
 if(d.startsWith('{"type":"control-input"')){const v=JSON.parse(d);Q.rx.push([now(),v.id,v.seq,...ev(v.event)]);}
 else if(d.startsWith('{"type":"control-lease"'))Q.lease.push(now());
 else if(d.startsWith('{"type":"control-pause"')){Q.pause.push([now(),String(JSON.parse(d).reason??'').slice(0,80)]);}
 else if(d.startsWith('{"type":"qa-')){const v=JSON.parse(d);if(v.type==='qa-state'){Q.state=v;Q.stateAt=now();}else Q.msgs.push([now(),v]);return true;}}catch{}return false;};
Object.defineProperty(dc,'onmessage',{...od,set(f){od.set.call(this,typeof f==='function'?function(e){if(seen.call(this,e))return;return f.call(this,e);}:f);}});
const ael=dc.addEventListener;dc.addEventListener=function(t,f,...r){if(t==='message'&&/^control-move/.test(this.label)&&typeof f==='function'){const g=function(e){Q.mvr.push(now());return f.call(this,e);};return ael.call(this,t,g,...r);}return ael.call(this,t,f,...r);};
Q.send=o=>{const c=Q.ch;if(!c||c.readyState!=='open')return false;c.send(JSON.stringify(o));return true;};
const P=window.RTCPeerConnection;window.RTCPeerConnection=function(...a){const p=new P(...a);Q.pcs.push(p);return p;};RTCPeerConnection.prototype=P.prototype;Object.setPrototypeOf(RTCPeerConnection,P);
// teacher: what the user did on the controlled picture (before the product decides to send)
for(const t of ['pointerdown','pointerup','keydown','keyup'])document.addEventListener(t,e=>{const v=e.target;if(!(v instanceof HTMLVideoElement)||!v.classList.contains('controlled-screen'))return;Q.dom.push([Math.round(e.timeStamp),t,t[0]==='k'?e.code:e.button,e.isTrusted?1:0,noticeNow()?1:0,leaseAge()]);},true);
let lastNotice='';setInterval(()=>{const t=(document.getElementById('notice')?.textContent??'').slice(0,90);if(t!==lastNotice){lastNotice=t;Q.notice.push([now(),t]);}},250);
// getStats every 2 s: teacher = inbound video of the controlled screen, student = outbound video
setInterval(async()=>{Q.pcs=Q.pcs.filter(p=>p.connectionState!=='closed');const v=document.querySelector('video.controlled-screen');const tid=v?.srcObject?.getVideoTracks?.()[0]?.id;
 for(const p of Q.pcs){if(p.connectionState!=='connected')continue;let r;try{r=[...(await p.getStats()).values()];}catch{continue;}
  const cp=r.find(x=>x.type==='candidate-pair'&&x.nominated&&x.state==='succeeded'),lc=r.find(x=>x.id===cp?.localCandidateId);
  if(tid){const s=r.find(x=>x.type==='inbound-rtp'&&x.kind==='video'&&x.trackIdentifier===tid);if(s){const b=v.getBoundingClientRect();Q.stats.push([now(),s.frameWidth,s.frameHeight,s.framesPerSecond,s.framesDecoded,s.jitterBufferDelay,s.jitterBufferEmittedCount,s.totalDecodeTime,s.freezeCount,s.totalFreezesDuration,s.framesDropped,s.packetsLost,s.packetsReceived,s.nackCount,s.pliCount,Math.round(b.width),Math.round(b.height),cp?.currentRoundTripTime,lc?.candidateType,s.bytesReceived,s.totalProcessingDelay,s.decoderImplementation]);}}
  for(const s of r){
   if(s.type!=='outbound-rtp'||s.kind!=='video'||!s.frameWidth||!s.bytesSent)continue;
   const sender=p.getTransceivers().find(t=>t.mid===s.mid)?.sender;
   const track=sender?.track;
   const settings=track?.getSettings()??{};
   const parameters=sender?.getParameters()??{};
   const encoding=parameters.encodings?.find(item=>!s.rid||item.rid===s.rid);
   if(!screenStreams.has(p))screenStreams.set(p,new Map());
   const streams=screenStreams.get(p);
   if(!streams.has(s.id))streams.set(s.id,++nextStream);
   const detail={
    stream:streams.get(s.id),kind:settings.displaySurface?'screen':sourceKinds.get(Q.ch)?.get(s.mid)??null,
    captureWidth:settings.width??null,captureHeight:settings.height??null,
    scale:encoding?.scaleResolutionDownBy??null,maxBitrate:encoding?.maxBitrate??null,
    degradation:parameters.degradationPreference??null,targetBitrate:s.targetBitrate??null
   };
   Q.out.push([now(),s.mid,s.frameWidth,s.frameHeight,s.framesPerSecond,s.qualityLimitationReason,s.encoderImplementation,s.bytesSent,s.framesEncoded,s.totalEncodeTime,cp?.currentRoundTripTime,lc?.candidateType,detail]);
  }}
 if(Q.stats.length>4000)Q.stats.splice(0,1000);if(Q.out.length>8000)Q.out.splice(0,2000);},2000);
// round trip: from the teacher's own pointerdown/keydown on the picture until the sampled spot of the received video
// changes colour (the student's target window flips its colour on every mouseDown/keyDown).
Q.probe=(sx,sy,kind,ms)=>new Promise(res=>{const v=document.querySelector('video.controlled-screen');if(!v||!v.requestVideoFrameCallback)return res({err:'no video'});
 const c=Q.cv??=document.createElement('canvas');c.width=6;c.height=6;const g=c.getContext('2d',{willReadFrequently:true});
 const sample=()=>{const W=v.videoWidth,H=v.videoHeight;g.drawImage(v,Math.max(0,sx*W-3),Math.max(0,sy*H-3),6,6,0,0,6,6);const d=g.getImageData(0,0,6,6).data;let a=[0,0,0];for(let i=0;i<d.length;i+=4){a[0]+=d[i];a[1]+=d[i+1];a[2]+=d[i+2];}return a.map(x=>Math.round(x/36));};
 let base=sample(),t0=null,frames=0,done=false;const dist=s=>Math.hypot(s[0]-base[0],s[1]-base[1],s[2]-base[2]);
 const on=e=>{if(t0==null&&e.target===v&&(kind==='key'?e.type==='keydown':e.type==='pointerdown'))t0=e.timeStamp;};
 document.addEventListener('pointerdown',on,true);document.addEventListener('keydown',on,true);
 const end=r=>{if(done)return;done=true;document.removeEventListener('pointerdown',on,true);document.removeEventListener('keydown',on,true);res({...r,frames,base,w:v.videoWidth,h:v.videoHeight});};
 const tick=(t,m)=>{if(done)return;frames++;const s=sample(),d=dist(s);
  if(t0==null){if(d>90)base=s;}else if(d>90)return end({rtt:Math.round(t-t0),shown:m.expectedDisplayTime?Math.round(m.expectedDisplayTime-t0):null,recv:m.receiveTime?Math.round(m.receiveTime-t0):null,col:s});
  v.requestVideoFrameCallback(tick);};
 v.requestVideoFrameCallback(tick);setTimeout(()=>end({err:t0==null?'no input seen':'no colour change',t0}),ms||4000);});
Q.take=k=>Q[k].splice(0);
return 'ok';})()`;
