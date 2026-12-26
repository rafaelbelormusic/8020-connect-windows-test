// Page hook of the lesson test (unterricht.mjs). Works in Chrome, Firefox and Safari; installed before the app
// loads (Playwright) or right after every page load before the join click (Safari over WebDriver).
// Config in window.__utCfg: {role, freq, source:'device'|'osc', music:<base64 s16 48 kHz mono>|null}
//
// Microphone: getUserMedia is wrapped. The real device track (Chrome: fake device playing a WAV tone; Safari/Firefox:
// their test devices) still opens with the app's constraints; the app gets a track from a small mixer instead:
//   own tone (device track or oscillator) + clicks + music (host) + "speaker" loop (guest) -> MediaStreamDestination.
// getSettings/getConstraints/applyConstraints/label of that track are those of the real device track.
// Speaker loop: everything the app connects to its AudioContext destination is also sent here (delay 15 ms, +6 dB: a loud laptop speaker),
// i.e. a laptop speaker that the laptop microphone hears. Digital and linear: no room, no browser echo canceller.
// Analysis: every received audio track, the own outgoing mix and the loop are measured in 1 s windows
// (level dBFS, frequency by interpolated zero crossings, clicks) on one AudioContext clock.
(()=>{if(window.__ut)return;
const CFG=window.__utCfg||{},U=window.__ut={cfg:CFG,keep:[],ev:[],chs:new Map(),pcs:[],appCtx:[],spk:'keine',gum:0,clicksSent:[],responses:0};
const EV=(...a)=>{if(U.ev.length<1500)U.ev.push([Date.now(),...a]);};
addEventListener('error',e=>EV('fehler',String(e.message).slice(0,160)));
addEventListener('unhandledrejection',e=>EV('abgelehnt',String(e.reason?.message??e.reason).slice(0,200)));
// the app's own session log (issues, reported errors, recovery) joins the event list; the app creates it itself, possibly after this hook
{let n=0;const w=setInterval(()=>{const l=globalThis.connectSessionLog;if(l&&typeof l.event==='function'&&!l.__ut){const f=l.event.bind(l);l.__ut=1;l.event=(k,v)=>{try{if(n++<500)EV('log',String(k).slice(0,40),JSON.stringify(v??null).slice(0,240));}catch{}return f(k,v);};}},500);setTimeout(()=>clearInterval(w),120000);}
U.remoteSourceAvailability=new WeakMap();
function observeCatalog(pc,channel){
 if(!CFG.incident||channel?.label!=='control-v1')return;
 channel.addEventListener('message',({data})=>{
  if(typeof data!=='string'||data.length>4096)return;
  try{
   const value=JSON.parse(data);
   if(value.type!=='audio-sources'||!Array.isArray(value.sources))return;
   const microphone=value.sources.filter(source=>!source.program);
   if(microphone.length)U.remoteSourceAvailability.set(pc,microphone.some(source=>source.unavailable===true));
  }catch{}
 });
}
// peer connections (prototype patch also catches connections made after a late install)
for(const m of ['setLocalDescription','setRemoteDescription','addTrack','addTransceiver','removeTrack','createDataChannel','createOffer','createAnswer']){const f=RTCPeerConnection.prototype[m];if(!f)continue;
 RTCPeerConnection.prototype[m]=function(...a){if(!U.pcs.includes(this)){U.pcs.push(this);const i=U.pcs.length-1;EV('pc',i);try{this.addEventListener('negotiationneeded',()=>EV('nn',i,this.signalingState));this.addEventListener('datachannel',e=>observeCatalog(this,e.channel));}catch{}}
  // diagnosis 18.12.2026 (Safari guest sent no sound): which tracks reach the connection, and in which state
  if(m==='addTrack'||m==='addTransceiver'||m==='removeTrack'){const x=a[0],k=typeof x==='string'?x:x?.kind??x?.track?.kind??'?';EV('spur',U.pcs.indexOf(this),m,k,this.signalingState);}
  // offers and answers with the state they met: 'crossed' = the other side's offer while the own one is open (its application takes the own one back)
  if(/Description$/.test(m)){const t=a[0]?.type??'auto',st=this.signalingState;EV(m==='setLocalDescription'?'sld':'srd',U.pcs.indexOf(this),t,st);if(t==='rollback'||m==='setRemoteDescription'&&t==='offer'&&st==='have-local-offer')EV('zurueckgenommen',U.pcs.indexOf(this),t);}
  const result=f.apply(this,a);if(m==='createDataChannel')observeCatalog(this,result);return result;};}
try{const rt=RTCRtpSender.prototype.replaceTrack;RTCRtpSender.prototype.replaceTrack=function(t){EV('ersetzt',this.track?.kind??null,t?.kind??null);return rt.call(this,t);};}catch{}
// state of every connection: signalling, directions per media line, own track per sender, audio packets sent
U.dump=async()=>{const out=[];for(const [i,pc] of U.pcs.entries()){const o={pc:i,sig:pc.signalingState,conn:pc.connectionState,ice:pc.iceConnectionState,tr:[],ao:0};
 try{for(const t of pc.getTransceivers()){const s=t.sender.track;o.tr.push([t.mid,t.receiver.track?.kind??s?.kind??'?',t.direction,t.currentDirection,s?[s.readyState,s.enabled,s.muted]:null]);}}catch(e){o.err=String(e.message||e);}
 try{if(pc.connectionState!=='closed'){const st=await pc.getStats();st.forEach(r=>{if(r.type==='outbound-rtp'&&(r.kind||r.mediaType)==='audio')o.ao+=r.packetsSent||0;});}}catch{}
 out.push(o);}return out;};
const AC=window.AudioContext||window.webkitAudioContext;
U.measuredAppContexts=[];
if(CFG.rate){
  const configure=Constructor=>new Proxy(Constructor,{construct(target,args,newTarget){
    const c=Reflect.construct(target,[{...args[0],sampleRate:CFG.rate}],newTarget);
    U.measuredAppContexts.push(c);
    return c;
  }});
  if(window.AudioContext)window.AudioContext=configure(window.AudioContext);
  if(window.webkitAudioContext)window.webkitAudioContext=configure(window.webkitAudioContext);
}
const ac=()=>{if(!U.ctx){U.ctx=new AC({latencyHint:'interactive',...(CFG.rate?{sampleRate:CFG.rate}:{})});U.sr=U.ctx.sampleRate;EV('ctx',U.sr,U.ctx.state);}if(U.ctx.state!=='running')U.ctx.resume().catch(()=>{});return U.ctx;};
U.startProbeClock=()=>ac().state;
U.kick=()=>{ac();for(const c of U.appCtx)if(c.state!=='running')c.resume().catch(()=>{});return U.ctx.state;};
// ---------- analysis channel: 1 s windows on the shared clock
const BUF=CFG.cam==='canvas'||CFG.incident?4096:2048;// main-thread ScriptProcessor: a larger buffer drops fewer blocks under load; dropped blocks are detected (gap) and their window is not used
let workletReady;
function channel(key,node,info,stopWhen=null){const c=ac();if(U.chs.has(key))return U.chs.get(key);
 const z=c.createGain();z.gain.value=0;
 const s={key,info,rows:[],clicks:[],taken:0,takenC:0,n:0,q:0,pk:0,d2:0,prev:0,gap:0,gaps:0,lastPt:-1,jmp:0,lastJump:-9,armed:false,cnt:0,tf:-1,tl:-1,clk:0,lastClick:-9,dHist:[.01],pHist:[.05],g:0,onClick:null,stopped:false};
 const examine=(sp,x,playbackTime,wallTime)=>{
  if(s.stopped)return;
  if(stopWhen?.()){s.stopped=true;try{node.disconnect(sp);sp.disconnect();z.disconnect();sp.port?.close();}catch{}return;}
  const sr=c.sampleRate,t0=playbackTime-x.length/sr;
  if(s.lastPt>=0&&Math.abs(playbackTime-s.lastPt-x.length/sr)>.5*x.length/sr){s.gap++;s.gaps++;s.prev=x[0];s.armed=false;s.tf=-1;s.tl=-1;s.cnt=0;}s.lastPt=playbackTime;
  const dr=Math.sqrt(s.dHist.reduce((a,b)=>a+b,0)/s.dHist.length),thr=Math.max(.03,10*dr),base=Math.max(.001,Math.min(...s.pHist)),h=.25*base;
  for(let i=0;i<x.length;i++){const v=x[i],d=v-s.prev,av=v<0?-v:v;s.q+=v*v;s.d2+=d*d;if(av>s.pk)s.pk=av;
   // a test click is a noise burst louder than the tone (|x| > 1.5x the tone's peak) with a steep edge; a steep edge alone is a jump (crackle)
   if((d>thr||d<-thr)&&!(s.gap&&i===0)){const tt=t0+i/sr;if(av>1.5*base&&tt-s.lastClick>.4){s.lastClick=tt;s.clk++;s.clicks.push([+tt.toFixed(5),Date.now()]);if(s.onClick)try{s.onClick();}catch{}}else if(av<=1.5*base&&tt-s.lastJump>.05&&tt-s.lastClick>.05){s.lastJump=tt;s.jmp++;}}
   if(v<-h)s.armed=true;else if(s.armed&&v>=0&&s.prev<0){const tc=s.g+i-1+s.prev/(s.prev-v);if(s.tf<0)s.tf=tc;s.tl=tc;s.cnt++;s.armed=false;}
   s.prev=v;}
  s.g+=x.length;s.n+=x.length;
  if(s.n>=sr){const db=s.q>0?10*Math.log10(s.q/s.n):-150,f=s.cnt>2&&s.tl-s.tf>.5*sr&&!s.clk&&!s.gap?(s.cnt-1)*sr/(s.tl-s.tf):null;
   s.rows.push([wallTime,+db.toFixed(1),f===null?null:+f.toFixed(3),s.clk,+(20*Math.log10(s.pk||1e-8)).toFixed(1),s.gap,s.jmp]);
   s.dHist.push(s.d2/s.n);if(s.dHist.length>5)s.dHist.shift();if(!s.clk){s.pHist.push(s.pk);if(s.pHist.length>3)s.pHist.shift();}
   s.n=0;s.q=0;s.pk=0;s.d2=0;s.cnt=0;s.tf=-1;s.tl=-1;s.clk=0;s.gap=0;s.jmp=0;}};
 const connect=sp=>{s.sp=sp;node.connect(sp);sp.connect(z);z.connect(c.destination);};
 U.chs.set(key,s);EV('kanal',key);
 if(CFG.workletProbe&&info.remote){
  workletReady??=c.audioWorklet.addModule('/capture-worklet.js');
  workletReady.then(()=>{
   const sp=new AudioWorkletNode(c,'pcm-capture',{channelCount:1,channelCountMode:'explicit'});
   const clockAnchor=performance.timeOrigin+performance.now()-1000*c.currentTime;
   const block=new Float32Array(BUF);
   let used=0,nextFrame;
   const emit=()=>{
    const time=nextFrame/c.sampleRate;
    examine(sp,block.subarray(0,used),time,clockAnchor+1000*time);
    used=0;
   };
   sp.port.onmessage=({data})=>{
    if(!(data.samples instanceof Float32Array)||data.channels!==1||data.rate!==c.sampleRate)return;
    if(used&&data.frame!==nextFrame)emit();
    nextFrame=data.frame;
    let consumed=0;
    while(consumed<data.samples.length){
     const count=Math.min(block.length-used,data.samples.length-consumed);
     block.set(data.samples.subarray(consumed,consumed+count),used);
     consumed+=count;used+=count;nextFrame+=count;
     if(used===block.length)emit();
    }
   };
   connect(sp);s.worklet=true;
  }).catch(()=>EV('kanal-fehler','AudioWorklet test probe unavailable'));
 }else{
  const sp=c.createScriptProcessor(BUF,1,1);
  sp.onaudioprocess=e=>examine(sp,e.inputBuffer.getChannelData(0),e.playbackTime,Date.now());
  connect(sp);
 }
 return s;
}
// received audio tracks: one channel per track, scanned every 2 s
const playing=new Set();
setInterval(()=>{if(!U.ctx)return;U.pcs.forEach((pc,i)=>{if(pc.connectionState==='closed')return;for(const r of pc.getReceivers()){const t=r.track;if(!t||t.kind!=='audio'||t.readyState!=='live')continue;const key='pc'+i+':'+t.id.slice(0,8);if(U.chs.has(key))continue;
 // Chrome only feeds remote WebRTC audio into Web Audio while the track also plays in a media element (muted here)
 if(!playing.has(t.id)){playing.add(t.id);try{const a=new Audio();a.muted=true;a.srcObject=new MediaStream([t]);a.play().catch(()=>{});U.keep.push(a);}catch{}}
 try{const n=U.ctx.createMediaStreamSource(new MediaStream([t]));U.keep.push(n);channel(key,n,{pc:i,remote:true},()=>pc.connectionState==='closed'||t.readyState==='ended');}catch(e){EV('kanal-fehler',String(e.message||e));}}});},2000);
// ---------- mixer behind getUserMedia
function mixer(){if(U.mix)return U.mix;const c=ac(),M={};
 M.out=c.createMediaStreamDestination();M.sum=c.createGain();M.sum.connect(M.out);
 M.tone=c.createGain();M.tone.connect(M.sum);M.dev=c.createGain();M.dev.connect(M.tone);
 M.osc=c.createOscillator();M.osc.frequency.value=CFG.freq||440;const og=c.createGain();og.gain.value=CFG.source==='osc'?.3:0;M.osc.connect(og);og.connect(M.dev);M.osc.start();
 M.echo=c.createGain();M.echo.gain.value=0;M.dl=c.createDelay(1);M.dl.delayTime.value=.015;M.dl.connect(M.echo);M.echo.connect(M.sum);
 M.musicG=c.createGain();M.musicG.gain.value=0;M.musicG.connect(M.sum);
 if(CFG.music){const raw=atob(CFG.music),n=raw.length>>1,b=c.createBuffer(1,n,48000),d=b.getChannelData(0);for(let i=0;i<n;i++){const lo=raw.charCodeAt(2*i),hi=raw.charCodeAt(2*i+1);d[i]=((hi<<24>>16)|lo)/32768;}const src=c.createBufferSource();src.buffer=b;src.loop=true;src.connect(M.musicG);src.start();}
 const nb=c.createBuffer(1,Math.round(.0025*c.sampleRate),c.sampleRate),nd=nb.getChannelData(0);let seed=7;for(let i=0;i<nd.length;i++){seed=(seed*1103515245+12345)&0x7fffffff;nd[i]=(seed/0x7fffffff*2-1)*.7;}
 M.click=(after=0)=>{const s=c.createBufferSource();s.buffer=nb;s.connect(M.sum);s.start(after?c.currentTime+after:0);};
 M.devSrc=[];U.mix=M;
 if(!CFG.workletProbe){channel('eigen',M.sum,{own:true});channel('schleife',M.echo,{loop:true});}
 // speaker source: the app's own output (see connect hook); without one (app plays through media elements), the received tracks
 M.spkIn=c.createGain();M.spkIn.connect(M.dl);for(const p of pendingSpk)p();pendingSpk.length=0;
 return M;}
const pendingSpk=[],spkDone=new WeakSet();
function tapApp(ctx){if(spkDone.has(ctx))return null;spkDone.add(ctx);U.appCtx.push(ctx);const d=ctx.createMediaStreamDestination();
 const hook=()=>{try{const s=U.ctx.createMediaStreamSource(d.stream);U.keep.push(s,d);s.connect(U.mix.spkIn);U.spk='app-ausgabe';EV('lautsprecher','app',ctx.sampleRate);}catch(e){EV('lautsprecher-fehler',String(e.message||e));}};
 if(U.mix)hook();else pendingSpk.push(hook);return d;}
const taps=new WeakMap(),oc=AudioNode.prototype.connect,od=AudioNode.prototype.disconnect;
AudioNode.prototype.connect=function(dest,...r){const x=oc.call(this,dest,...r);try{if(dest instanceof AudioDestinationNode&&dest.context!==U.ctx){let d=taps.get(dest.context);if(!d){d=tapApp(dest.context);if(d)taps.set(dest.context,d);}if(d)oc.call(this,d,r[0]??0);}}catch(e){EV('connect-fehler',String(e.message||e));}return x;};
AudioNode.prototype.disconnect=function(...a){try{if(a[0] instanceof AudioDestinationNode){const d=taps.get(a[0].context);if(d)od.call(this,d);}}catch{}return od.apply(this,a);};
U.spkFallback=(force)=>{if(!U.mix||U.spk==='empfangsspuren'||U.spk!=='keine'&&!force)return U.spk;for(const pc of U.pcs)for(const r of pc.getReceivers())if(r.track?.kind==='audio'&&r.track.readyState==='live'){try{const n=U.ctx.createMediaStreamSource(new MediaStream([r.track]));U.keep.push(n);n.connect(U.mix.spkIn);}catch{}}U.spk='empfangsspuren';EV('lautsprecher','empfangsspuren',!!force);return U.spk;};
U.loopLevel=()=>{const s=[...U.chs.values()].find(c=>c.info?.loop);return s?.rows.at(-1)?.[1]??null;};
const md=navigator.mediaDevices,G=md.getUserMedia.bind(md);
const camInfo=s=>{const v=s.getVideoTracks()[0];if(v){U.camLabel=v.label;try{const q=v.getSettings();U.camSettings=[q.width,q.height,q.frameRate&&Math.round(q.frameRate)];}catch{}}};
// Camera replacement for macOS-15 Electron host (CFG.cam==='canvas'): Chromium's FileVideoCaptureDevice
// drops to ~7 fps under macOS VM timer coalescing; a textured+moving 640x360@25 canvas keeps real encoder
// load while leaving Electron desktop screen capture (chromeMediaSource) and real device track open.
function makeCanvasCam(real){
 const W=640,H=CFG.dynamicCamera?480:360,cv=document.createElement('canvas');cv.width=W;cv.height=H;const ctx=cv.getContext('2d');
 const bg=document.createElement('canvas');bg.width=W;bg.height=H;const bctx=bg.getContext('2d'),img=bctx.createImageData(W,H),d=img.data;
 let seed=12345;const rnd=()=>(seed=(seed*1103515245+12345)&0x7fffffff)/0x7fffffff;
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const v=Math.max(16,Math.min(235,(110+38*Math.sin(x/7.3)*Math.cos(y/10.7)+26*Math.sin((x+y)/31)+((rnd()*15)|0)-7)|0)),p=(y*W+x)*4;d[p]=v;d[p+1]=v;d[p+2]=v;d[p+3]=255;}
 bctx.putImageData(img,0,0);
 for(let k=0;k<120;k++){const c=(40+rnd()*170)|0;bctx.fillStyle=`rgb(${c},${(c+30)&255},${(255-c)&255})`;bctx.fillRect((rnd()*W)|0,(rnd()*H)|0,8+((rnd()*36)|0),8+((rnd()*28)|0));}
 let f=0,stopped=false,last=0;
 const draw=()=>{if(stopped)return;if(CFG.blackCamera){ctx.fillStyle='#000';ctx.fillRect(0,0,cv.width,cv.height);return;}
  const ph=2*Math.PI*(f%100)/100,bx=(W/2+W/4*Math.sin(ph))|0,by=(H/2+H/6*Math.cos(ph*2))|0;
  ctx.setTransform(cv.width/W,0,0,cv.height/H,0,0);ctx.drawImage(bg,0,0);ctx.fillStyle=`rgb(${180+(f*7)%70},${140+(f*11)%90},${90+(f*13)%120})`;ctx.fillRect(bx-55,by-45,110,90);
  ctx.fillStyle='#111';ctx.fillRect(10,10,130,28);ctx.fillStyle='#fff';ctx.font='16px monospace';ctx.fillText('CAM #'+(f++),18,30);};
 draw();
 // 15 fps via setInterval avoids 60 Hz rAF main-thread wakeups on the 3-core cloud Mac VM
 // while staying comfortably above the >=10 fps camera requirement with realistic texture/motion.
 const iv=setInterval(()=>{if(!stopped)draw();},67);
 const track=cv.captureStream(15).getVideoTracks()[0];
 const settings=()=>({width:cv.width,height:cv.height,frameRate:15,aspectRatio:cv.width/cv.height,resizeMode:'none',deviceId:real.getSettings?.().deviceId||'canvas-cam'});
 Object.defineProperty(track,'getSettings',{configurable:true,value:settings});
 if(CFG.dynamicCamera)U.resizeCamera=()=>{cv.width=1280;cv.height=960;draw();return true;};
 Object.defineProperty(track,'getCapabilities',{configurable:true,value:()=>({width:{min:W,max:CFG.dynamicCamera?1280:W},height:{min:H,max:CFG.dynamicCamera?960:H},frameRate:{min:15,max:15},resizeMode:['none']})});
 Object.defineProperty(track,'getConstraints',{configurable:true,value:()=>({width:W,height:H,frameRate:15})});
 Object.defineProperty(track,'applyConstraints',{configurable:true,value:async()=>undefined});
 Object.defineProperty(track,'label',{configurable:true,get:()=>real.label||'Canvas Test Camera 640x360'});
 const stop=track.stop.bind(track);
 Object.defineProperty(track,'stop',{configurable:true,value:()=>{stopped=true;clearInterval(iv);stop();try{real.stop();}catch{}}});
 U.keep.push(cv,bg,real);
 return track;
}
U.realInputs=[];
U.returnedInputs=[];
U.endTestInputs=()=>{
 const active=U.returnedInputs.filter(t=>t.readyState==='live');
 for(const t of active){t.stop();t.dispatchEvent(new Event('ended'));}
 return {ended:active.length,generation:U.gum};
};
if(CFG.initialFault)U.fault=CFG.initialFault;
md.getUserMedia=async c=>{
 if (CFG.incident && c?.video && !c.video?.mandatory?.chromeMediaSource && U.fault) {
  if(U.fault==='stale-device'){
   try{
    const stale=await G({...c,video:{...c.video,deviceId:{exact:'qa-stale-camera'}}});
    stale.getTracks().forEach(track=>track.stop());
    throw Error('Stale camera ID was accepted');
   }catch(error){if(error.name==='OverconstrainedError')U.faultSeen=U.fault;throw error;}
  }else{
   U.faultSeen=U.fault;
   const err=new DOMException('Synthetic device failure',U.fault);
   if(err.name==='OverconstrainedError')Object.defineProperty(err,'constraint',{value:'width'});
   throw err;
  }
 }
 const s=await G(c);
 const isDesktop=!!(c?.video&&(c.video.mandatory?.chromeMediaSource||c.video.chromeMediaSource));
 let vTracks=s.getVideoTracks();
 if(CFG.cam==='canvas'&&c?.video&&!isDesktop&&vTracks[0]){vTracks=[makeCanvasCam(vTracks[0])];}
 camInfo(new MediaStream(vTracks));
 if(!c||!c.audio)return new MediaStream([...s.getAudioTracks(),...vTracks]);
 const real=s.getAudioTracks()[0];if(!real)return new MediaStream(vTracks);U.gum++;
 if(CFG.incident)U.realInputs.push(real);
 const M=mixer();if(CFG.source==='device'){const src=U.ctx.createMediaStreamSource(new MediaStream([real]));src.connect(M.dev);M.devSrc.push(src);real.addEventListener('ended',()=>{try{src.disconnect();}catch{}});}
 const t=M.out.stream.getAudioTracks()[0].clone();
 if(CFG.incident)U.returnedInputs.push(t);
 for(const k of ['getSettings','getConstraints','getCapabilities'])if(real[k])Object.defineProperty(t,k,{configurable:true,value:()=>real[k]()});
 Object.defineProperty(t,'applyConstraints',{configurable:true,value:o=>real.applyConstraints(o)});Object.defineProperty(t,'label',{configurable:true,get:()=>real.label});
 const st=t.stop.bind(t);Object.defineProperty(t,'stop',{configurable:true,value:()=>{st();real.stop();}});
 EV('mikrofon',U.gum,real.label.slice(0,40),JSON.stringify(c.audio).slice(0,120));U.micLabel=real.label;
 return new MediaStream([t,...vTracks]);};
// ---------- controls for the runner
U.mute=on=>{if(U.mix)U.mix.tone.gain.value=on?0:1;return !!U.mix;};
U.loop=on=>{if(!U.mix)return 'kein mixer';if(on&&U.spk==='keine')U.spkFallback();U.mix.echo.gain.value=on?2:0;return U.spk;};
U.music=on=>{if(!U.mix)return false;U.mix.musicG.gain.value=on?.5:0;U.mix.dev.gain.value=on?0:1;return true;};
U.clicker=on=>{clearInterval(U.ci);if(on&&U.mix)U.ci=setInterval(()=>{U.mix.click();U.clicksSent.push(Date.now());},2000);return !!U.mix;};
// guest: answer every click heard on the host's channel with an own click (reaction path for the round trip)
U.respond=(key)=>{for(const s of U.chs.values())s.onClick=null;const s=U.chs.get(key);if(!s||!U.mix)return false;s.onClick=()=>{U.mix.click(.15);U.responses++;};return true;};
U.take=pcIndex=>{const o={};for(const [k,s] of U.chs){if(Number.isInteger(pcIndex)&&s.info.pc!==pcIndex)continue;o[k]={info:s.info,worklet:s.worklet===true,rows:s.rows.slice(s.taken),clicks:s.clicks.slice(s.takenC)};s.taken=s.rows.length;s.takenC=s.clicks.length;}return o;};
U.clock=()=>({perf:performance.now(),ctx:U.ctx?U.ctx.currentTime:null,app:U.appCtx.map(c=>c.currentTime),sr:U.sr,state:U.ctx?.state,appState:U.appCtx.map(c=>c.state)});
U.video=async()=>{const out=[];for(const [i,pc] of U.pcs.entries()){if(pc.connectionState!=='connected')continue;const o={pc:i,vi:[],vo:[],ai:0,codec:null};
 try{const st=await pc.getStats();// codec as 'H264 64001f' / 'VP8' (fields 4+ are new: older reports read only 0-3)
  const cod=r=>{const c=st.get(r.codecId)||{};const m=String(c.mimeType||'').replace(/^video\//i,'');const prof=/profile-level-id=([0-9a-f]{6})/i.exec(c.sdpFmtpLine||'')?.[1];return m?(prof?m+' '+prof.toLowerCase():m):null;};
  st.forEach(r=>{const k=r.kind||r.mediaType;if(r.type==='inbound-rtp'&&k==='video')o.vi.push([r.frameWidth||0,r.frameHeight||0,r.framesDecoded||0,r.timestamp,cod(r),r.decoderImplementation||null,r.pliCount||0,r.mid??null]);
  else if(r.type==='outbound-rtp'&&k==='video'&&r.frameWidth)o.vo.push([r.frameWidth,r.frameHeight,r.framesEncoded||0,r.timestamp,cod(r),r.encoderImplementation||null,r.totalEncodeTime||0,r.mid??null]);
  else if(r.type==='inbound-rtp'&&k==='audio'){o.ai+=r.packetsReceived||0;o.codec=(st.get(r.codecId)||{}).mimeType||o.codec;}});}catch(e){o.err=String(e.message||e);}out.push(o);}return out;};
U.state=()=>{let ss={};try{ss=JSON.parse(sessionStorage.getItem('8020-session')||'{}');}catch{}return {inCall:document.body.classList.contains('in-call'),waiting:ss.waiting===true,role:ss.role||null,mode:document.getElementById('mode')?.value??null,path:location.pathname,tap:!!document.querySelector('.tap-to-start-button')&&document.querySelector('.tap-to-start')?.hidden===false,status:(document.getElementById('app-status-message')?.textContent||'').slice(0,160),notice:[...document.querySelectorAll('#notice,[role=alert]')].map(n=>n.textContent.trim()).filter(Boolean).join(' | ').slice(0,200),ctx:U.ctx?.state||null};};
// a real click target that (re)starts the audio contexts where the browser needs a gesture (Safari)
const addKick=()=>{if(document.getElementById('ut-kick')||!document.body)return;const b=document.createElement('button');b.id='ut-kick';b.textContent='•';b.style.cssText='position:fixed;right:2px;bottom:2px;width:24px;height:24px;z-index:2147483647;opacity:.4';b.onclick=()=>CFG.incident?U.startProbeClock():U.kick();document.body.append(b);};
if(document.body)addKick();else addEventListener('DOMContentLoaded',addKick);
})();
