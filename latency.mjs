// Round-trip audio latency ("Hin und zurück") of a Connect call, measured acoustically inside the two pages.
//
//   host: probe (chirp every 2 s) -> the app's microphone path -> network -> guest
//   guest: what the app sends to its audio output -> looped into the guest's microphone path -> network -> host
//   host: what the app sends to its audio output is recorded next to the probe, sample-synchronous
//
// The delay between probe and return is found by cross-correlation per burst. No app change: everything is
// installed with Page.addScriptToEvaluateOnNewDocument before the app loads.
//
// Included: the app's capture graph (leveler, gain, peak guard), Opus encode / PCM packets, the network, the
// jitter buffer (NetEq) or the HD playback worklet, decode, the app's mix and output guard - on both sides.
// Not included: microphone and loudspeaker hardware (driver, converter, air), the browser's own
// echo canceller / noise suppression, the Mac app's native audio path.
//
// usage: node latency.mjs <mode speech|opus|lossless> <route direct|relay> <netem phases> <room>
//   netem phases: comma list, one phase each: "0" | "<delay ms>" | "<delay>:<jitter>:<loss %>:<rate kbit>" | weak.mjs profile name
//   env: BASE, CHROME, BURSTS (per phase, 35: at least 20 remain after the recorder's own gaps are taken out), SETTLE (s before each phase is measured, 12), VIDEO (1), NETEM=off (no tc),
//        CHROME_ARGS (extra browser switches, e.g. --audio-buffer-size=256), TWEAK (what-if of the harness: jbt=<ms> jitter buffer target, ptime=<10|20> Opus packet time)
import {spawn,execFileSync} from 'node:child_process';import fs from 'node:fs';import path from 'node:path';
const [mode='opus',route='direct',phaseArg='0',room='qa-lat-local']=process.argv.slice(2);
const B=process.env.BASE||'https://connect.8020musicschool.com',BURSTS=Number(process.env.BURSTS||35),SETTLE=Number(process.env.SETTLE||12),VIDEO=process.env.VIDEO!=='0',SHAPE=process.env.NETEM!=='off';
const GAP=2,CHIRP=.04,F0=600,F1=3500,LOOP_FRAMES=128,out=path.resolve('out');fs.mkdirSync(out,{recursive:true});
const wait=ms=>new Promise(r=>setTimeout(r,ms)),say=(...a)=>console.log(new Date().toISOString().slice(11,19),...a);
const PROFILES={handy:[120,60,3,300],schwach:[20,12,1,4000],engpass:[30,5,.3,1200],fern:[150,15,.5,6000],gut:[10,1,0,40000],mittel:[30,3,.1,20000],wlan:[20,5,3,5000]};
// "loop<ms>": no network change, but the guest's loop is made longer by exactly <ms> - the instrument must show exactly that much more
const phases=phaseArg.split(',').map(name=>{const loop=/^loop(\d+)$/.exec(name);if(loop)return{name,d:0,j:0,l:0,r:0,loop:Number(loop[1]),tc:'delay 0ms limit 2000'};const v=PROFILES[name]??name.split(':').map(Number);if(v.some(x=>!Number.isFinite(x)))throw Error('netem phase '+name);const [d,j=0,l=0,r=0]=v;
 return{name,d,j,l,r,tc:`delay ${d}ms${j?` ${j}ms distribution normal`:''}${l?` loss ${l}%`:''}${r?` rate ${r}kbit`:''} limit 2000`};});

// ---------- network shaping: one sudo shell for the whole run (a later sudo can hang on name resolution over a shaped loopback)
const flag=i=>'/tmp/lat-step-'+i;let step=0,shaper=null;
if(SHAPE){for(let i=0;i<40;i++)try{fs.rmSync(flag(i));}catch{}try{fs.rmSync('/tmp/lat-end');}catch{}
 let dev='';try{dev=/dev (\S+)/.exec(execFileSync('ip',['route','show','default'],{encoding:'utf8'}))?.[1]??'';}catch{}
 // relay: the media leaves through the default interface (to the TURN server), so shape UDP there as well (not DNS).
 const devs=route==='relay'&&dev?['lo',dev]:['lo'];say('netem auf',devs.join(' + '));
 shaper=spawn('sudo',['sh','-c',`for d in ${devs.join(' ')}; do tc qdisc add dev $d root handle 1: prio bands 4 priomap 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 && tc qdisc add dev $d parent 1:4 handle 40: netem delay 0ms limit 2000 && tc filter add dev $d parent 1: protocol ip prio 1 u32 match ip protocol 17 0xff match ip dport 53 0xffff flowid 1:1 && tc filter add dev $d parent 1: protocol ip prio 2 u32 match ip protocol 17 0xff flowid 1:4; done; echo netem bereit
i=0; while [ ! -f /tmp/lat-end ]; do if [ -f /tmp/lat-step-$i ]; then for d in ${devs.join(' ')}; do tc qdisc change dev $d parent 1:4 handle 40: netem $(cat /tmp/lat-step-$i) || echo "tc FEHLER $d"; done; echo "netem $i: $(cat /tmp/lat-step-$i)"; i=$((i+1)); fi; sleep 0.2; done; for d in ${devs.join(' ')}; do tc qdisc del dev $d root; done`],{stdio:'inherit'});}
const shape=p=>{if(SHAPE)fs.writeFileSync(flag(step++),p.tc);};

// What-if switches of the harness (no app change): jbt=<ms> jitter buffer target on the audio receivers, ptime=<10|20> Opus packet time both ways, rate=<Hz> sample rate of the app's audio contexts.
const TW=Object.fromEntries((process.env.TWEAK||'').split(',').filter(Boolean).map(x=>x.split('=')));
// music=1: the host's probe is a 16 s piano piece (music-salamander.wav, CC BY 3.0, see MUSIC-LICENSE.txt) with the chirps on top
// (timing marks), in place of the quiet 200 Hz bed. The return is then also scored for sound quality (SNR after a gain fit) and gaps.
const MUSIC=TW.music==='1'?(()=>{const b=fs.readFileSync(new URL('./music-salamander.wav',import.meta.url));let o=12;while(o<b.length-8&&b.toString('ascii',o,o+4)!=='data')o+=8+b.readUInt32LE(o+4);return b.subarray(o+8,o+8+b.readUInt32LE(o+4)).toString('base64');})():null;
// ls=<key>:<value>+<key>:<value>: localStorage entries on both pages before the app loads (app switches, e.g. 8020-hd-wire:s16)
const LS=(TW.ls||'').split('+').filter(Boolean).map(kv=>{const i=kv.indexOf(':');return[kv.slice(0,i),kv.slice(i+1)];});
// ---------- the page hook
const hook=role=>`(()=>{const MUSIC=${role==='host'&&MUSIC?JSON.stringify(MUSIC):'null'},ROLE=${JSON.stringify(role)},DIRECT=${TW.blitz==='1'},RELAY=${route==='relay'},PTIME=${Number(TW.ptime)||0},RATE=${Number(TW.rate)||0},GAP=${GAP},CHIRP=${CHIRP},F0=${F0},F1=${F1},LOOP=${LOOP_FRAMES};
const L=window.__lat={ev:[],ctx:[],rec:false};const EV=(...a)=>{if(L.ev.length<400)L.ev.push([Math.round(performance.now()),...a]);};
window.__err=[];addEventListener('error',e=>__err.push(e.message));addEventListener('unhandledrejection',e=>__err.push(String(e.reason?.message??e.reason)));
// peer connections: keep a list; for the relay route force the policy (also when the app refreshes its ICE servers)
const P=RTCPeerConnection;window.__pc=[];window.RTCPeerConnection=function(c,...r){if(RELAY)c={...(c||{}),iceTransportPolicy:'relay'};const p=new P(c,...r);__pc.push(p);if(RELAY){const sc=p.setConfiguration.bind(p);p.setConfiguration=v=>sc({...v,iceTransportPolicy:'relay'});}
 // what-if: the Opus packet time this browser sends with is what the other side asks for in its description
 if(PTIME){const sr=p.setRemoteDescription.bind(p);p.setRemoteDescription=d=>{try{if(d?.sdp){const parts=d.sdp.split(/(?=^m=)/m).map(sec=>/^m=audio/.test(sec)&&/opus.48000/i.test(sec)?sec.replace(/^a=(?:max)?ptime:.*\\r?\\n/gm,'')+'a=ptime:'+PTIME+'\\r\\na=maxptime:'+PTIME+'\\r\\n':sec);d={type:d.type,sdp:parts.join('')};}}catch(e){EV('fehler ptime',String(e));}return sr(d);};}
 return p;};RTCPeerConnection.prototype=P.prototype;Object.setPrototypeOf(RTCPeerConnection,P);
// microphone tracks are remembered; their place in the app's audio graph is taken by the probe (host) or the loop (guest)
const mic=new WeakSet(),mark=t=>{mic.add(t);const c=t.clone.bind(t);t.clone=()=>{const n=c();mark(n);return n;};},D=navigator.mediaDevices,gum=D.getUserMedia.bind(D);
D.getUserMedia=async o=>{const s=await gum(o);for(const t of s.getAudioTracks())mark(t);return s;};
// what-if: the runner's audio device runs at 44.1 kHz; rate=48000 lets the app's contexts run at the rate of most real devices
if(RATE){const A=AudioContext;window.AudioContext=function(o){return new A(o&&o.sampleRate?o:{...(o||{}),sampleRate:RATE});};AudioContext.prototype=A.prototype;Object.setPrototypeOf(AudioContext,A);}
const oc=AudioNode.prototype.connect,od=AudioNode.prototype.disconnect,S=new WeakMap();
const state=ctx=>{let s=S.get(ctx);if(!s){s={id:L.ctx.length,ctx,sr:ctx.sampleRate,blocks:[],conn:0,inj:0,n:0,e2:0,pk:0,dropped:0};
 // everything the app connects to the context's output is also summed here (mono)
 const mono={channelCount:1,channelCountMode:'explicit',channelInterpretation:'speakers'};s.tap=new GainNode(ctx,mono);
 // two more points inside the app's graph: what enters a stream destination (the Opus sender's input) and what arrives from the network (remote track, HD player)
 s.send=new GainNode(ctx,mono);s.recv=new GainNode(ctx,mono);S.set(ctx,s);L.ctx.push(s);EV('ctx',s.id,ctx.sampleRate);}return s;};
const recorder=(s,ref)=>{const ctx=s.ctx,m=new ChannelMergerNode(ctx,{numberOfInputs:4}),sp=ctx.createScriptProcessor(16384,4,1),z=new GainNode(ctx,{gain:0});
 if(ref)oc.call(ref,m,0,0);oc.call(s.tap,m,0,1);oc.call(s.send,m,0,2);oc.call(s.recv,m,0,3);oc.call(m,sp);oc.call(sp,z);oc.call(z,ctx.destination);
 sp.onaudioprocess=e=>{const ch=[0,1,2,3].map(i=>e.inputBuffer.getChannelData(i)),b=ch[1],n=b.length;let q=0,pk=0;for(let i=0;i<n;i++){q+=b[i]*b[i];const v=Math.abs(b[i]);if(v>pk)pk=v;}s.e2=q/n;s.pk=Math.max(s.pk*.9,pk);s.n++;
  if(L.rec&&ROLE==='host'){const o=new Int16Array(4*n);for(let c=0;c<4;c++){const x=ch[c];for(let i=0;i<n;i++)o[4*i+c]=Math.max(-32767,Math.min(32767,x[i]*32767));}s.blocks.push([e.playbackTime,o]);if(s.blocks.length>200){s.blocks.shift();s.dropped++;}}};s.sp=sp;};
const feed=s=>{if(s.feed)return s.feed;const ctx=s.ctx,sr=ctx.sampleRate;
 if(ROLE==='host'){// 4 s loop: upward chirp at 0 s, downward chirp at 2 s, quiet 200 Hz bed so the sender never sees silence
  // (music=1: 16 s loop, the piano piece at -9 dB under the chirps, chirps every GAP alternating as before)
  let mus=null;if(MUSIC){const raw=atob(MUSIC),q=new Int16Array(raw.length>>1);for(let i=0;i<q.length;i++){const lo=raw.charCodeAt(2*i),hi=raw.charCodeAt(2*i+1);q[i]=(hi<<24>>16)|lo;}mus={q,sr:48000};}
  const loops=mus?Math.round(mus.q.length/mus.sr/GAP):2,n=Math.round(loops*GAP*sr),buf=ctx.createBuffer(1,n,sr),d=buf.getChannelData(0),m=Math.round(CHIRP*sr),T=m/sr;
  if(mus)for(let i=0;i<n;i++){const p=i*mus.sr/sr,k=Math.floor(p),f=p-k,a=mus.q[k]??0,b=mus.q[k+1]??a;d[i]=.35*(a+(b-a)*f)/32768;}
  for(let k=0;k<loops;k++){const a=k%2?F1:F0,b=k%2?F0:F1;for(let i=0;i<m;i++){const t=i/sr;d[Math.round(k*GAP*sr)+i]+=.5*Math.sin(2*Math.PI*(a*t+(b-a)*t*t/(2*T)))*Math.sin(Math.PI*i/m)**2;}}
  if(!mus)for(let i=0;i<n;i++)d[i]+=.02*Math.sin(2*Math.PI*200*i/sr);
  const src=new AudioBufferSourceNode(ctx,{buffer:buf,loop:true}),g=new GainNode(ctx);oc.call(src,g);s.t0=ctx.currentTime+.2;src.start(s.t0);s.feed=g;recorder(s,g);
 }else{// exactly one render quantum of delay: the smallest a loop inside one audio graph may have; subtracted from the result
  const dl=new DelayNode(ctx,{delayTime:LOOP/sr,maxDelayTime:1});oc.call(s.tap,dl);s.feed=dl;s.dl=dl;recorder(s,null);}
 return s.feed;};
AudioNode.prototype.connect=function(d,...r){const x=oc.call(this,d,...r);try{if(d instanceof AudioDestinationNode){const s=state(d.context);s.conn++;EV('ziel',s.id,this.constructor.name);oc.call(this,s.tap,r[0]??0);}else if(d instanceof MediaStreamAudioDestinationNode){EV('strom',state(d.context).id,this.constructor.name);oc.call(this,state(d.context).send,r[0]??0);}}catch(e){EV('fehler connect',String(e));}return x;};
AudioNode.prototype.disconnect=function(...a){try{if(a[0] instanceof AudioDestinationNode){const t=S.get(a[0].context)?.tap;if(t)od.call(this,t,...(a.length>1?[a[1]]:[]));}}catch{}return od.apply(this,a);};
const cms=AudioContext.prototype.createMediaStreamSource;
AudioContext.prototype.createMediaStreamSource=function(stream){try{if(stream.getAudioTracks().some(t=>mic.has(t))){const s=state(this);s.inj++;EV('mikrofon',s.id);const n=new GainNode(this);oc.call(feed(s),n);n.mediaStream=stream;return n;}}catch(e){EV('fehler quelle',String(e));}const n=cms.call(this,stream);try{EV('fern',state(this).id);oc.call(n,state(this).recv);}catch{}return n;};
{const W=window.AudioWorkletNode;window.AudioWorkletNode=class extends W{constructor(c,name,o){super(c,name,o);if(name==='pcm-playback')try{EV('hd',state(c).id);oc.call(this,state(c).recv);}catch{}}};}
// blitz: the app sends the raw microphone track (direct send, no app graph), past the probe/loop above. Then the
// sender gets, in place of a remembered microphone track, a track that carries the probe (host) or the loop (guest)
// from the context the app opened that microphone in; the app still sees its own track on the sender.
if(DIRECT){const ST=Object.getOwnPropertyDescriptor(RTCRtpSender.prototype,'track').get,orig=new WeakMap(),sub=t=>{try{if(!t||!mic.has(t))return t;const s=[...L.ctx].reverse().find(x=>x.inj&&x.ctx.state!=='closed');if(!s)return t;if(!s.out){const d=new MediaStreamAudioDestinationNode(s.ctx,{channelCount:1,channelCountMode:'explicit'});oc.call(feed(s),d);s.out=d.stream.getAudioTracks()[0];}EV('direkt',s.id);return s.out;}catch(e){EV('fehler direkt',String(e));return t;}};
 Object.defineProperty(RTCRtpSender.prototype,'track',{configurable:true,get(){const t=ST.call(this);return orig.get(this)?.[0]===t?orig.get(this)[1]:t;}});
 const rt=RTCRtpSender.prototype.replaceTrack;RTCRtpSender.prototype.replaceTrack=function(t){const n=sub(t);if(n!==t)orig.set(this,[n,t]);else orig.delete(this);return rt.call(this,n);};
 const at=P.prototype.addTrack;P.prototype.addTrack=function(t,...r){const n=sub(t),x=at.call(this,n,...r);if(n!==t)orig.set(x,[n,t]);return x;};
 const ax=P.prototype.addTransceiver;P.prototype.addTransceiver=function(t,...r){const n=typeof t==='string'?t:sub(t),x=ax.call(this,n,...r);if(n!==t)orig.set(x.sender,[n,t]);return x;};}
L.info=()=>L.ctx.map(s=>({id:s.id,state:s.ctx.state,sr:s.sr,base:s.ctx.baseLatency,out:s.ctx.outputLatency,ziel:s.conn,mik:s.inj,rms:+Math.sqrt(s.e2).toFixed(5),peak:+s.pk.toFixed(4),bloecke:s.n,verworfen:s.dropped,t0:s.t0??null,now:s.ctx.currentTime}));
L.loop=ms=>L.ctx.filter(s=>s.dl).map(s=>(s.dl.delayTime.value=LOOP/s.sr+ms/1000));
L.main=()=>{let b=null;for(const s of L.ctx)if(s.ctx.state==='running'&&s.inj&&(!b||s.conn>b.conn))b=s;return b;};
L.drain=()=>{const s=L.main();if(!s)return null;const bl=s.blocks.splice(0);let n=0;for(const b of bl)n+=b[1].length;const all=new Int16Array(n),t=[];let o=0;for(const [pt,d] of bl){all.set(d,o);o+=d.length;t.push(pt);}
 const u=new Uint8Array(all.buffer);let str='';for(let i=0;i<u.length;i+=32768)str+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return{id:s.id,sr:s.sr,t,b:btoa(str)};};
// statistics of the connected peer connection, raw counters (the harness takes differences per phase)
L.stat=async()=>{const pc=__pc.find(p=>p.connectionState==='connected');if(!pc)return null;const st=await pc.getStats(),v=[...st.values()],o={at:Date.now()};
 const c=st.get(v.find(x=>x.type==='transport'&&x.selectedCandidatePairId)?.selectedCandidatePairId)??v.find(x=>x.type==='candidate-pair'&&x.nominated&&x.state==='succeeded');
 if(c){const l=st.get(c.localCandidateId),r=st.get(c.remoteCandidateId);o.rtt=c.currentRoundTripTime??null;o.cp={tx:c.bytesSent??null,rx:c.bytesReceived??null};o.rttSum=c.totalRoundTripTime??null;o.rttN=c.responsesReceived??null;o.local=l?.candidateType;o.remote=r?.candidateType;o.proto=l?.protocol;o.relayProto=l?.relayProtocol??null;o.remoteLoop=/^127\\.|^::1$/.test(r?.address??'');}
 for(const r of v){if(r.type==='inbound-rtp'&&r.kind==='audio'&&(r.packetsReceived??0)>(o.rx?.pk??-1))o.rx={pk:r.packetsReceived,lost:r.packetsLost,jb:r.jitterBufferDelay,jbT:r.jitterBufferTargetDelay,jbM:r.jitterBufferMinimumDelay,em:r.jitterBufferEmittedCount,conc:r.concealedSamples,tot:r.totalSamplesReceived,ins:r.insertedSamplesForDeceleration,rem:r.removedSamplesForAcceleration,jit:r.jitter,codec:st.get(r.codecId)?.mimeType,fmtp:st.get(r.codecId)?.sdpFmtpLine};
  if(r.type==='outbound-rtp'&&r.kind==='audio'&&(r.packetsSent??0)>(o.tx?.pk??-1))o.tx={pk:r.packetsSent,bytes:r.bytesSent,delay:r.totalPacketSendDelay,codec:st.get(r.codecId)?.mimeType,fmtp:st.get(r.codecId)?.sdpFmtpLine};
  if(r.type==='media-playout'&&r.kind==='audio')o.play={d:r.totalPlayoutDelay,n:r.totalSamplesCount,synth:r.synthesizedSamplesDuration,dur:r.totalSamplesDuration};
  if(r.type==='media-source'&&r.kind==='audio')o.src={lvl:r.audioLevel,dur:r.totalSamplesDuration};
  if(r.type==='data-channel'){o.dc??={rx:0,tx:0,n:0,mrx:0,mtx:0};o.dc.rx+=r.bytesReceived??0;o.dc.tx+=r.bytesSent??0;o.dc.mrx+=r.messagesReceived??0;o.dc.mtx+=r.messagesSent??0;o.dc.n++;}}
 try{o.ptime=/a=ptime:(\\d+)/.exec(pc.localDescription?.sdp??'')?.[1]??null;}catch{}
 try{o.app=globalThis.connectAudioDebug?.();}catch{}o.mode=document.getElementById('mode')?.value;
 const m=L.main();if(m)o.ctx={id:m.id,base:m.ctx.baseLatency,out:m.ctx.outputLatency,sr:m.sr,same:globalThis.connectAudioDebug?.()?.ctxSame??null};return o;};
// the app's own estimate for its "browser sync" delay, computed with the app's module from the same statistics
L.est=async remote=>{try{const pc=__pc.find(p=>p.connectionState==='connected'),m=L.main();if(!pc||!m)return null;
 L.mod??=await import(performance.getEntriesByType('resource').map(r=>r.name).find(n=>/browser-sync-delay\\.js/.test(n))??'/browser-sync-delay.js');L.prev??=new Map();
 const reports=[...(await pc.getStats()).values()],base={baseLatency:m.ctx.baseLatency??.01,outputLatency:m.ctx.outputLatency??.01},alone={},pair={},p1=new Map(L.prev);
 const a=L.mod.syncDelayFromStats(reports,{...base,previous:p1,parts:alone,remote:null}),b=L.mod.syncDelayFromStats(reports,{...base,previous:L.prev,parts:pair,remote:remote?{...remote,at:Date.now()}:null});
 // the app's own value (its own timer, its own path per audio mode, the guest's report) where the app exposes it
 let own=null;try{own=globalThis.connectSyncDebug?.()??null;}catch{}
 return{alone:a,pair:remote?b:null,parts:remote?pair:alone,app:Number.isFinite(own?.measuredMs)&&Date.now()-own.at<6000?own.measuredMs:null,appParts:own?.parts??null};}catch(e){return{error:String(e?.message??e)};}};
})()`;

// ---------- browsers
async function chrome(name,port,role){const p=spawn(process.env.CHROME,['--no-sandbox','--headless=new','--remote-debugging-port='+port,'--user-data-dir=/tmp/lat'+name,'--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required','--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns','--no-first-run','--mute-audio','--window-size=1280,900',...(process.env.CHROME_ARGS||'').split(' ').filter(Boolean),'about:blank'],{stdio:'ignore'});
 let t;for(let i=0;i<60&&!t;i++){await wait(1000);try{t=(await(await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(x=>x.type==='page');}catch{}}
 const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let id=0;const m=new Map(),on=new Map();ws.onmessage=e=>{const d=JSON.parse(e.data);if(d.method){on.get(d.method)?.(d.params);return;}m.get(d.id)?.(d.result);m.delete(d.id);};
 const send=(method,params={})=>new Promise(r=>{m.set(++id,r);ws.send(JSON.stringify({id,method,params}));setTimeout(()=>r({}),30000);});
 await send('Page.enable');
 // TWEAK guestassets=<origin>: the guest's page files (html, js, css, worklets) come from that origin, the room service
 // (/api, /signal, service-config.js) stays at BASE. That is an older client (e.g. live) in a room of the BASE service.
 if(role==='guest'&&TW.guestassets){const alt=TW.guestassets.replace(/\/$/,''),served=new Map();on.set('Fetch.requestPaused',async q=>{try{const u=new URL(q.request.url);
  if(q.request.method!=='GET'||u.pathname.startsWith('/api/')||u.pathname==='/signal'){send('Fetch.continueRequest',{requestId:q.requestId});return;}
  // the older page may live under a prefix (live: /connect/...); its service address must still name BASE
  if(u.pathname.endsWith('/service-config.js')){send('Fetch.continueRequest',{requestId:q.requestId,url:B+'/service-config.js'});served.set(u.pathname,'base');return;}
  const r=await fetch(alt+u.pathname+u.search),b=Buffer.from(await r.arrayBuffer());served.set(u.pathname,r.status);
  send('Fetch.fulfillRequest',{requestId:q.requestId,responseCode:r.status,responseHeaders:[{name:'Content-Type',value:r.headers.get('content-type')||'application/octet-stream'},{name:'Cache-Control',value:'no-store'}],body:b.toString('base64')});}catch(e){send('Fetch.continueRequest',{requestId:q.requestId});}});
  await send('Fetch.enable',{patterns:[{urlPattern:B+'/*',requestStage:'Request'}]});globalThis.__served=served;}await send('Page.addScriptToEvaluateOnNewDocument',{source:hook(role)+`;try{let sl;Object.defineProperty(window,'connectSessionLog',{configurable:true,get:()=>sl,set:v=>{sl=v;const e=v?.event?.bind(v);if(e)v.event=(k,d)=>{(window.__slog??=[]).push([Date.now(),k,d]);if(window.__slog.length>400)window.__slog.shift();return e(k,d);};}});}catch{};try{const k='8020-device-preferences-v1';if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify({inputs:['default'],outputs:['default'],microphoneEnabled:true,cameraEnabled:${VIDEO}}));${TW.hdstart==='0'?"localStorage.setItem('8020-hd-start','0');":''}${TW.autoopus==='0'?"localStorage.setItem('8020-auto-opus','0');":''}${TW.hdwatch?"localStorage.setItem('8020-hd-watch',"+JSON.stringify(TW.hdwatch)+");":''}${LS.map(([k,v])=>'localStorage.setItem('+JSON.stringify(k)+','+JSON.stringify(v)+');').join('')}}catch{}`});await send('Page.navigate',{url:B+'/'});
 const ev=async e=>{const r=await send('Runtime.evaluate',{expression:e,awaitPromise:true,returnByValue:true,userGesture:true});return r.result?.value??r.exceptionDetails?.exception?.description;};
 return{name,p,ev,json:async e=>{const v=await ev(`(async()=>JSON.stringify(await (${e})))()`);try{return JSON.parse(v);}catch{return null;}}};}
// The first phase is set before the call starts: its buffers never see a step in the delay.
if(SHAPE){shape(phases[0]);await wait(1500);}
const H=await chrome('Host',9511,'host'),G=await chrome('Gast',9512,'guest');
async function join(c){for(let i=0;i<8&&!await c.ev("document.body.classList.contains('in-call')");i++){await wait(3000);await c.ev(`(()=>{for(const [k,v] of [['name','${c.name}'],['room','${room}']]){const n=document.getElementById(k);n.value=v;n.dispatchEvent(new Event('input',{bubbles:true}));}const u=document.getElementById('use-password');if(u?.checked)u.click();document.getElementById('enter-room').click();})()`);await wait(9000);}return c.ev("document.body.classList.contains('in-call')");}
say('START',JSON.stringify({mode,route,phases:phases.map(p=>p.name),base:B,bursts:BURSTS,settle:SETTLE,video:VIDEO}),'host',await join(H));
// The room mode is set before the guest arrives. Set later, it overrode the app's own fallback to Opus
// (3.12.2026: in every 150 ms / fern call the app had switched after ~2 s and the harness set HD again).
say('modus',await H.ev(`(async()=>{if(document.getElementById('mode')?.value==='${mode}')return 'schon ${mode}';const t=JSON.parse(sessionStorage.getItem('8020-session')).token;for(let v=1;v<9;v++){const r=await fetch('/api/policy',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+t},body:JSON.stringify({version:v,audioMode:'${mode}'})});if(r.ok)return 'gesetzt '+v;}return 'nicht'})()`));
// blitz=1: room policy audioPriority (the lightning switch) on the host, before the guest joins, the same way as the mode.
if(TW.blitz==='1')say('BLITZ',await H.ev(`(async()=>{const t=JSON.parse(sessionStorage.getItem('8020-session')).token;for(let v=1;v<12;v++){const r=await fetch('/api/policy',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+t},body:JSON.stringify({version:v,audioPriority:true})});if(r.ok){const j=await r.json().catch(()=>null);return 'gesetzt '+v+' '+JSON.stringify({audioPriority:j?.policy?.audioPriority,autoLeveler:j?.policy?.autoLeveler,audioMode:j?.policy?.audioMode});}}return 'nicht'})()`));
const admit=setInterval(()=>H.ev("fetch('/api/admit',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+JSON.parse(sessionStorage.getItem('8020-session')).token},body:JSON.stringify({all:true})}).then(r=>r.status)"),4000);
say('gast',await join(G));clearInterval(admit);
if(TW.guestassets)say('GASTDATEIEN von',TW.guestassets,JSON.stringify([...(globalThis.__served??new Map())].slice(0,12)),'Version',await G.ev("fetch('/build-commit.txt').then(r=>r.text()).catch(e=>String(e))"));
// PCM channel policy per side: [message lifetime ms, what the other side announced] (0.2.82: 250 only if announced)
const kanal=async()=>{for(const c of[H,G])say('KANAL',c.name,await c.ev("JSON.stringify(connectAudioDebug()?.peers?.map(p=>[p.lifetime??null,p.peerAccepts??null,p.pcm]))"));};
// from the guest's arrival on: the host's HD state every 2-3 s (empty playout, overload window, fallback timing)
const early=[],t0=Date.now(),sampleEarly=async()=>{const d=await H.json('connectAudioDebug()'),p=d?.peers?.[0],po=p?.workerStats?.playout,h=p?.health;early.push([Math.round((Date.now()-t0)/1000),d?.mode,po?Math.round(po.underrunMs/100)/10:null,po?.underrunEpisodes??null,h?.overload?[h.overload.backlogShare,h.overload.underrunShare,h.overload.over]:null,h?.fallback?[h.fallback.hdForMs,h.fallback.detectedAfterMs,h.fallback.switchedAfterMs]:null,h?[h.farRoute?'F':'',h.audioUnresponsive?'U':'',h.audioStarved?'S':'',h.audioInterrupted?'I':'',h.hopeless?'H':''].join(''):null,h?.stall?h.stall.ageMs:null,(await H.json('__lat.stat()'))?.dc?.rx??null,h?.degraded??null]);};
// (the room mode was set before the guest joined: a later write would undo the app's own switch to Opus)
if(VIDEO)for(const c of[H,G])if(!await c.ev("(async()=>{const s=__pc.find(p=>p.connectionState==='connected');return s?.getSenders().some(x=>x.track?.kind==='video')})()"))say(c.name,'Kamera',await c.ev("(()=>{document.getElementById('start-camera')?.click();return 'Start'})()"));
for(let i=0;i<4;i++){await wait(3000);await sampleEarly();say('WARM',JSON.stringify((await H.json('__lat.info()'))?.map(x=>[x.id,x.state,x.ziel,x.mik,x.rms,x.peak])),JSON.stringify((await G.json('__lat.info()'))?.map(x=>[x.id,x.state,x.ziel,x.mik,x.rms,x.peak])));}
await kanal();
if(TW.blitz!==undefined)for(const c of[H,G])say('BLITZ',c.name,await c.ev(`(async()=>{const r=[];for(const p of __pc)if(p.connectionState==='connected'){const sd=p.localDescription?.sdp??'',rd=p.remoteDescription?.sdp??'';r.push({lokal:(sd.match(/a=ptime:\\d+|minptime=\\d+/g)||[]).join(' '),fern:(rd.match(/a=ptime:\\d+|minptime=\\d+/g)||[]).join(' '),audioSender:p.getSenders().filter(s=>s.track?.kind==='audio').map(s=>s.track.label.slice(0,40))});}return JSON.stringify(r)})()`));
say('KONTEXTE Host',JSON.stringify(await H.json('__lat.info()')));say('KONTEXTE Gast',JSON.stringify(await G.json('__lat.info()')));
say('HAKEN Host',await H.ev('JSON.stringify(__lat.ev.slice(0,60))'));say('HAKEN Gast',await G.ev('JSON.stringify(__lat.ev.slice(0,60))'));

// ---------- measurement: record, per phase take statistics at start and end
let SR=48000,ctxId=null;const chunks=[];let glitches=0,nextPos=null;
async function drain(){const d=await H.json('__lat.drain()');if(!d||!d.t.length)return;if(ctxId===null)ctxId=d.id;if(d.id!==ctxId){say('KONTEXT GEWECHSELT',ctxId,'->',d.id);ctxId=d.id;nextPos=null;}SR=d.sr;const raw=Buffer.from(d.b,'base64'),all=new Int16Array(raw.buffer,raw.byteOffset,raw.length/2),per=all.length/d.t.length;
 d.t.forEach((pt,i)=>{const pos=Math.round(pt*SR);// The blocks are laid end to end: the node's playbackTime wanders by whole render quanta and is no sample position.
  // A block the page really lost shows as a shifted probe in the reference channel (see below).
  const fr=per/4,at=nextPos??pos;nextPos=at+fr;chunks.push({pos:at,data:all.subarray(i*per,(i+1)*per)});});}
const snap=async()=>{const g=await G.json('__lat.stat()'),h=await H.json('__lat.stat()');return{h,g};};
const estimates=[];async function estimate(){const g=await G.json('__lat.est(null)'),gp=g?.parts,h=await H.json(`__lat.est(${JSON.stringify(gp&&Number.isFinite(gp.outputMs)?{jitterBufferMs:gp.jitterBufferMs,playoutMs:gp.playoutMs,outputMs:gp.outputMs,inputMs:null}:null)})`);return{h,g};}
const tweak=async()=>{if(TW.jbt===undefined)return;for(const c of[H,G])say('TWEAK',c.name,'jitterBufferTarget',await c.ev(`(()=>{const r=[];clearInterval(window.__jbt);const f=()=>{for(const p of __pc)if(p.connectionState==='connected')for(const x of p.getReceivers())if(x.track?.kind==='audio'){try{x.jitterBufferTarget=${Number(TW.jbt)};}catch(e){r.push(String(e));}r.push(x.jitterBufferTarget);}};f();window.__jbt=setInterval(f,1000);return JSON.stringify(r)})()`));};
await H.ev('__lat.rec=true');await estimate();const results=[];
const phaseAt=[];for(const [pi,ph] of phases.entries()){if(pi)shape(ph);phaseAt.push([ph.name,Date.now()]);await G.ev(`__lat.loop(${ph.loop??0})`);await tweak();say('PHASE',ph.name,ph.tc,'einschwingen',SETTLE,'s');for(let t=0;t<SETTLE;t+=2){await wait(2000);await drain();await sampleEarly();}await estimate();
 const a=await snap(),from=(await H.json('__lat.main()?.ctx.currentTime'))??0,est=[],rows=[];
 for(let t=0;t<BURSTS*GAP+GAP;t+=2){await wait(2000);await drain();if(t%6===0)await sampleEarly();const e=await estimate();est.push(e);const s=await snap();rows.push(s);}
 const wallTo=Date.now(),b=rows.at(-1),to=(await H.json('__lat.main()?.ctx.currentTime'))??0;results.push({ph,a,b,rows,from,to,est,wallTo});}
await drain();await H.ev('__lat.rec=false');say('FRUEH [s seit Gast, Modus, leer s, Leerlaeufe, Ueberlast [Stau, leer, ueber], Rueckfall [HD seit ms, erkannt nach ms, umgeschaltet nach ms], Zustand FUSIH, Stau seit ms, DC-Empfang Bytes, HD-Abbau]',JSON.stringify(early));
say('KONTEXTE Host',JSON.stringify(await H.json('__lat.info()')));say('KONTEXTE Gast',JSON.stringify(await G.json('__lat.info()')));
// the app's own session-log events of the audio decisions (channel policy, HD degradation, automatic Opus), ms after each phase start
for(const c of[H,G]){const ev=await c.json("(window.__slog??[]).filter(x=>['pcm-channel','hd-degraded','auto-opus','audio-mode','fast-loss','fast-blitz','link-handover'].includes(x[1]))");say('SITZUNGSLOG',c.name,JSON.stringify((ev??[]).slice(0,60).map(([t,k,d])=>[k,...phaseAt.map(([n,at])=>n+'+'+(t-at)),d])));}
for(const c of[H,G]){const ev=await c.json("(()=>{const l=window.__slog??[],last=k=>{for(let i=l.length-1;i>=0;i--)if(l[i][1]===k)return l[i][2];return null;};const g=last('guest');return{syncCheck:l.filter(x=>x[1]==='sync-check').length,lastSyncCheck:last('sync-check'),guestRate:g?g.rate??'fehlt':null}})()");say('LOGFELDER',c.name,JSON.stringify(ev));}
 say('Fehlertexte',await H.ev('JSON.stringify([...new Set(__err)].slice(0,8))'),await G.ev('JSON.stringify([...new Set(__err)].slice(0,8))'));
for(const c of[H,G])c.p.kill('SIGKILL');if(SHAPE){fs.writeFileSync('/tmp/lat-end','1');await wait(1500);}

// ---------- analysis
if(!chunks.length){say('LATENZ',JSON.stringify({mode,route,error:'keine Aufnahme (kein laufender Audiokontext mit Mikrofonpfad am Host)'}));process.exit(1);}
const p0=chunks[0].pos,len=chunks.at(-1).pos+chunks.at(-1).data.length/4-p0,[ref,tap,snd,rcv]=[0,1,2,3].map(()=>new Float32Array(len));
for(const c of chunks){const o=c.pos-p0;for(let i=0;i<c.data.length/4;i++){if(o+i<0||o+i>=len)continue;ref[o+i]=c.data[4*i]/32767;tap[o+i]=c.data[4*i+1]/32767;snd[o+i]=c.data[4*i+2]/32767;rcv[o+i]=c.data[4*i+3]/32767;}}
const M=Math.round(CHIRP*SR),tpl=[0,1].map(k=>{const a=k?F1:F0,b=k?F0:F1,T=M/SR,v=new Float32Array(M);for(let i=0;i<M;i++){const t=i/SR;v[i]=Math.sin(2*Math.PI*(a*t+(b-a)*t*t/(2*T)))*Math.sin(Math.PI*i/M)**2;}return v;}),tplE=Math.sqrt(tpl[0].reduce((s,x)=>s+x*x,0));
// correlation of a template with x over lags [a,b): position of the largest absolute value (parabola between samples), strength against the rest
function find(x,t,a,b){a=Math.max(0,a);b=Math.min(x.length-M,b);if(b<=a)return null;const c=new Float32Array(b-a);let best=0,bi=-1;for(let l=a;l<b;l++){let s=0;for(let i=0;i<M;i++)s+=t[i]*x[l+i];c[l-a]=s;if(Math.abs(s)>best){best=Math.abs(s);bi=l-a;}}
 if(bi<0)return null;let q=0,n=0;const guard=Math.round(.004*SR);for(let i=0;i<c.length;i++)if(Math.abs(i-bi)>guard){q+=c[i]*c[i];n++;}const floor=Math.sqrt(q/Math.max(1,n));
 let e=0;for(let i=0;i<M;i++){const v=x[a+bi+i];e+=v*v;}let frac=0;if(bi>0&&bi<c.length-1){const y0=Math.abs(c[bi-1]),y1=Math.abs(c[bi]),y2=Math.abs(c[bi+1]),den=y0-2*y1+y2;if(den<0)frac=.5*(y0-y2)/den;}
 return{pos:a+bi+frac,psr:floor>0?best/floor:Infinity,rho:e>0?best/(tplE*Math.sqrt(e)):0,amp:best/(tplE*tplE)};}
// bursts in the reference channel: every GAP seconds, alternating upward / downward
let first=-1;if(MUSIC){// the music is louder than .12 itself: find the first chirp by correlation over the first loop
 let best=null;for(const k of[0,1]){const r=find(ref,tpl[k],0,Math.round(2.2*GAP*SR));if(r&&(!best||r.rho>best.rho))best=r;}first=best?Math.round(best.pos):-1;}
else for(let i=0;i<len;i++)if(Math.abs(ref[i])>.12){first=i;break;}
const bursts=[];if(first>=0){const r0=[0,1].map(k=>find(ref,tpl[k],first-M,first+M)),W=Math.round(.5*SR);let kind=r0[1]&&(!r0[0]||r0[1].rho>r0[0].rho)?1:0,exp=r0[kind].pos;
 for(let k=0;exp+GAP*SR<len;k++,kind=1-kind){let e=find(ref,tpl[kind],Math.round(exp)-64,Math.round(exp)+64);if(!e||e.rho<.9)e=find(ref,tpl[kind],Math.round(exp)-W,Math.round(exp)+W);
  if(!e||e.rho<.9){bursts.push({k,kind,emit:exp,bad:true});exp+=GAP*SR;continue;}
  // the probe repeats exactly every GAP seconds: any other distance means the recording lost samples in between
  const shift=Math.round(e.pos-exp),prev=bursts.at(-1);if(k&&(Math.abs(shift)>2||prev?.bad)){glitches++;if(prev)prev.cut=true;}
  const r=find(tap,tpl[kind],Math.round(e.pos+.012*SR),Math.round(e.pos+(GAP-.1)*SR)),sd=find(snd,tpl[kind],Math.round(e.pos)-8,Math.round(e.pos+.2*SR)),rc=r?find(rcv,tpl[kind],Math.round(r.pos-.25*SR),Math.round(r.pos)+8):null;bursts.push({k,kind,emit:e.pos,shift,ret:r,sd,rc});exp=e.pos+GAP*SR;}}
const PSR=Number(process.env.PSR||8),RHO=Number(process.env.RHO||.25),loopMs=LOOP_FRAMES/SR*1000;
for(const b of bursts){b.t=(b.emit+p0)/SR;b.found=!!b.ret&&b.ret.psr>=PSR&&b.ret.rho>=RHO;b.ms=b.ret?(b.ret.pos-b.emit)/SR*1000-loopMs:null;
 // inside the host's own graph: probe -> input of the Opus sender; arrival from the network -> output
 b.sendMs=b.sd&&b.sd.psr>=PSR&&b.sd.rho>=.5?(b.sd.pos-b.emit)/SR*1000:null;b.outMs=b.found&&b.rc&&b.rc.psr>=PSR&&b.rc.rho>=RHO?(b.ret.pos-b.rc.pos)/SR*1000:null;}
say('BURSTS [nr, ms, Spitze/Rest, Ähnlichkeit, Sendegraph ms, Ausgabegraph ms]',JSON.stringify(bursts.map(b=>b.bad?[b.k,'Referenz fehlt']:b.cut?[b.k,'Aufnahmelücke']:[b.k,b.found?+b.ms.toFixed(2):'VERLOREN',b.ret?Math.round(b.ret.psr):null,b.ret?+b.ret.rho.toFixed(2):null,b.sendMs===null?null:+b.sendMs.toFixed(2),b.outMs===null?null:+b.outMs.toFixed(2)])));
const q=(v,p)=>{if(!v.length)return null;const s=[...v].sort((a,b)=>a-b),i=(s.length-1)*p,l=Math.floor(i);return s[l]+(s[Math.min(s.length-1,l+1)]-s[l])*(i-l);},r1=x=>x===null||x===undefined||!Number.isFinite(x)?null:Math.round(x*10)/10,avg=v=>v.length?v.reduce((a,b)=>a+b,0)/v.length:null;
// music=1: sound quality per burst. Each 100 ms of the probe (chirp excluded) is aligned with the return (±2 ms around the
// burst's delay), fitted for gain; SNR = fitted probe / residual. A 10 ms piece where the probe plays but the return carries
// less than 5 % of its energy is a gap (Tonlücke). Bursts with recorder gaps are not scored.
function quality(b){if(!MUSIC||!b.found||b.cut||b.bad)return null;const d=b.ret.pos-b.emit,W=Math.round(.1*SR),P=Math.round(.01*SR),L=Math.round(.002*SR),snr=[];let gaps=0,act=0;
 for(let s=Math.round(b.emit+.06*SR);s+W<b.emit+(GAP-.02)*SR;s+=W){const base=Math.round(s+d);if(base-L<0||base+W+L>=len||s<0)continue;let rr=0;for(let i=0;i<W;i++)rr+=ref[s+i]*ref[s+i];if(rr/W<1e-5)continue;act++;
  let best=-Infinity,bl=0;for(let l=-L;l<=L;l++){let c=0;const o=base+l;for(let i=0;i<W;i++)c+=ref[s+i]*tap[o+i];if(c>best){best=c;bl=l;}}
  const o=base+bl;let rt=0,tt=0;for(let i=0;i<W;i++){rt+=ref[s+i]*tap[o+i];tt+=tap[o+i]*tap[o+i];}const g=rt/rr,res=Math.max(1e-12,tt-2*g*rt+g*g*rr);
  for(let p=0;p<W;p+=P){let e=0,t=0;for(let i=p;i<p+P;i++){e+=ref[s+i]*ref[s+i];t+=tap[o+i]*tap[o+i];}if(e/P>1e-5&&t<.05*Math.max(g*g,.25)*e)gaps++;}
  snr.push(10*Math.log10(Math.max(1e-12,g*g*rr)/res));}
 return{snr:snr.length?q(snr,.5):null,gapMs:gaps*10,activeMs:act*100};}
for(const b of bursts)b.q=quality(b);
// where the gaps are: ms after the first phase start (same clock as SITZUNGSLOG), so a switch of the audio way can be told from loss
if(MUSIC)say('LUECKEN [ms seit Phase 1, Luecke ms, Laufzeit ms]',JSON.stringify(bursts.filter(b=>!b.bad&&(b.q?.gapMs>0||!b.found)).map(b=>{const R=results.find(r=>b.t<r.to+3)??results.at(-1);return[Math.round(R.wallTo-phaseAt[0][1]+(b.t-R.to)*1000),b.q?.gapMs??'VERLOREN',b.found?Math.round(b.ms):null];})));
const delta=(a,b,f)=>{const x=f(a),y=f(b);return Number.isFinite(x)&&Number.isFinite(y)?y-x:null;},ratio=(n,d,k=1000)=>Number.isFinite(n)&&d>0?k*n/d:null;
const side=(a,b,rows,n)=>{const rtts=rows.map(r=>r[n]?.rtt).filter(Number.isFinite),A=a[n],Z=b[n];if(!A||!Z)return null;const sec=(Z.at-A.at)/1000;return{
 weg:`${Z.local}/${Z.remote}`+(Z.relayProto?` relay-${Z.relayProto}`:'')+(Z.local==='host'&&Z.remoteLoop?' (loopback)':''),rttMs:r1(1000*avg(rtts)),
 jbMs:r1(ratio(delta(A,Z,x=>x.rx?.jb),delta(A,Z,x=>x.rx?.em))),jbZielMs:r1(ratio(delta(A,Z,x=>x.rx?.jbT),delta(A,Z,x=>x.rx?.em))),jbMinMs:r1(ratio(delta(A,Z,x=>x.rx?.jbM),delta(A,Z,x=>x.rx?.em))),
 playoutMs:r1(ratio(delta(A,Z,x=>x.play?.d),delta(A,Z,x=>x.play?.n))),concProz:r1(ratio(delta(A,Z,x=>x.rx?.conc),delta(A,Z,x=>x.rx?.tot),100)),verlust:delta(A,Z,x=>x.rx?.lost),
 beschleunigtMs:r1(ratio(delta(A,Z,x=>x.rx?.rem),SR)),gedehntMs:r1(ratio(delta(A,Z,x=>x.rx?.ins),SR)),rxPps:r1(delta(A,Z,x=>x.rx?.pk)/sec),txPps:r1(delta(A,Z,x=>x.tx?.pk)/sec),txKbit:r1(delta(A,Z,x=>x.tx?.bytes)/sec/125),
 sendDelayMs:r1(ratio(delta(A,Z,x=>x.tx?.delay),delta(A,Z,x=>x.tx?.pk))),dcRxKbit:r1(delta(A,Z,x=>x.dc?.rx)/sec/125),dcTxKbit:r1(delta(A,Z,x=>x.dc?.tx)/sec/125),dcRxPps:r1(delta(A,Z,x=>x.dc?.mrx)/sec),dcTxPps:r1(delta(A,Z,x=>x.dc?.mtx)/sec),
 wireTxKbit:r1(delta(A,Z,x=>x.cp?.tx)/sec/125),wireRxKbit:r1(delta(A,Z,x=>x.cp?.rx)/sec/125),
 hdQueuedMs:r1(q(rows.map(r=>r[n]?.app?.peers?.[0]?.workerStats?.playout?.queuedMs).filter(Number.isFinite),.5)),hdTargetMs:r1(q(rows.map(r=>r[n]?.app?.peers?.[0]?.workerStats?.playout?.targetMs).filter(Number.isFinite),.5)),
 hdUnderrunMs:r1(delta(A,Z,x=>x.app?.peers?.[0]?.workerStats?.playout?.underrunMs)),hdGapMs:r1(delta(A,Z,x=>x.app?.peers?.[0]?.workerStats?.playout?.renderedGapMs)),wire:Z.app?.peers?.map(p=>p.wire??null)??null,fast:Z.app?.peers?.[0]?.fast??null,
 hdTx:(()=>{const t=x=>x.app?.peers?.[0]?.tx;const a=t(A),z=t(Z);if(!z)return null;const d=k=>Number.isFinite(z[k])&&Number.isFinite(a?.[k])?r1((z[k]-a[k])/sec):null;return{requestedPps:d('requested'),acceptedPps:d('accepted'),backlogPps:d('backlog'),blockedPps:d('blocked'),skippedPps:d('skipped'),peakBuffered:z.peakBuffered,buffered:z.buffered,rttMs:z.rttMs,budget:z.budget??null,mode:Z.app?.mode};})(),codec:Z.rx?.codec??null,fmtp:Z.rx?.fmtp??null,ptime:Z.ptime,appMode:Z.mode,ctx:Z.ctx,quellen:Z.app?.peers?.flatMap(p=>p.sources?.map(s=>s.mode+(s.player?'+player':'')))??null,hd:Z.app?.peers?.map(p=>p.workerStats)??null};};
const report={mode,route,base:B,tweak:process.env.TWEAK||null,chromeArgs:process.env.CHROME_ARGS||null,sampleRate:SR,loopCorrectionMs:r1(loopMs),recordingGaps:glitches,recordingShifts:bursts.filter(b=>Math.abs(b.shift??0)>2).map(b=>b.shift).slice(0,12),refBad:bursts.filter(b=>b.bad).length,phases:[]};
for(const R of results){const inPhase=bursts.filter(b=>b.t>=R.from&&b.t<R.to-GAP),mine=inPhase.filter(b=>!b.bad&&!b.cut),ok=mine.filter(b=>b.found),v=ok.map(b=>b.ms),med=q(v,.5);
 // drift: straight line through delay over time
 let drift=null;if(ok.length>3){const mt=avg(ok.map(b=>b.t)),mv=avg(v);let sxy=0,sxx=0;for(const b of ok){sxy+=(b.t-mt)*(b.ms-mv);sxx+=(b.t-mt)**2;}drift=sxx?sxy/sxx*60:null;}
 const h=side(R.a,R.b,R.rows,'h'),g=side(R.a,R.b,R.rows,'g'),eh=R.est.map(e=>e.h).filter(e=>e&&!e.error),num=f=>r1(q(eh.map(f).filter(Number.isFinite),.5));
 // like with like: the measured loop has no guest output device and no guest microphone; the app's real value includes both
 const appEst={app:num(e=>e.app),appOhneGastGeraete:num(e=>Number.isFinite(e.app)&&e.appParts?e.app-(e.appParts.remoteOutputMs??0)-(e.appParts.remoteInputUsedMs??0):null),appMode:eh.map(e=>e.appParts?.mode).filter(Boolean).at(-1)??null,appParts:eh.map(e=>e.appParts).filter(Boolean).at(-1)??null,allein:num(e=>e.alone),mitGast:num(e=>e.pair),gastAusgabeMs:num(e=>e.parts?.remoteOutputMs),eigeneAusgabeMs:num(e=>e.parts?.outputMs),fehler:R.est.find(e=>e.h?.error)?.h.error??null};
 // what the statistics explain: network both ways + jitter buffer and playout on both receiving sides
 const stats=h&&g&&[h.rttMs,h.jbMs,g.jbMs].every(Number.isFinite)?h.rttMs+h.jbMs+g.jbMs+(h.playoutMs??0)+(g.playoutMs??0):null;
 report.phases.push({netem:R.ph.name,einwegMs:R.ph.d,schleifePlusMs:R.ph.loop??0,unbrauchbar:inPhase.length-mine.length,bursts:mine.length,found:ok.length,lost:mine.length-ok.length,meanMs:r1(avg(v)),medianMs:r1(med),p95Ms:r1(q(v,.95)),minMs:r1(v.length?Math.min(...v):null),maxMs:r1(v.length?Math.max(...v):null),
  sdMs:r1(v.length>1?Math.sqrt(avg(v.map(x=>(x-avg(v))**2))):null),driftMsPerMin:r1(drift),psrMedian:r1(q(mine.map(b=>b.ret?.psr).filter(Number.isFinite),.5)),rhoMedian:r1(q(mine.map(b=>b.ret?.rho).filter(Number.isFinite),.5)),
  sendeGraphMs:r1(q(mine.map(b=>b.sendMs).filter(Number.isFinite),.5)),...(MUSIC?{snrDb:r1(q(mine.map(b=>b.q?.snr).filter(Number.isFinite),.5)),snrP10Db:r1(q(mine.map(b=>b.q?.snr).filter(Number.isFinite),.1)),luecken:{ms:mine.reduce((a,b)=>a+(b.q?.gapMs??0),0),musikMs:mine.reduce((a,b)=>a+(b.q?.activeMs??0),0)}}:{}),ausgabeGraphMs:r1(q(mine.map(b=>b.outMs).filter(Number.isFinite),.5)),statsSumMs:r1(stats),restMs:stats!==null&&med!==null?r1(med-stats):null,ohneNetzMs:med!==null&&h?.rttMs!=null?r1(med-h.rttMs):null,appEst,host:h,gast:g,werte:mine.map(b=>b.found?r1(b.ms):null)});}
// short excerpt of the recording for listening / inspection: left = probe, right = what came back
{const n=Math.min(len,24*SR),w=Buffer.alloc(44+n*4);w.write('RIFF',0);w.writeUInt32LE(36+n*4,4);w.write('WAVEfmt ',8);w.writeUInt32LE(16,16);w.writeUInt16LE(1,20);w.writeUInt16LE(2,22);w.writeUInt32LE(SR,24);w.writeUInt32LE(SR*4,28);w.writeUInt16LE(4,32);w.writeUInt16LE(16,34);w.write('data',36);w.writeUInt32LE(n*4,40);const s=Math.max(0,len-n);for(let i=0;i<n;i++){w.writeInt16LE(Math.round(ref[s+i]*32767),44+4*i);w.writeInt16LE(Math.round(tap[s+i]*32767),46+4*i);}fs.writeFileSync(path.join(out,`latenz-${mode}-${route}.wav`),w);}
console.log('LATENZ '+JSON.stringify(report));
const cols=['netem','einweg','n','verloren','Mittel','Median','p95','min','max','Drift/min','RTT','JB Host','JB Gast','Playout H/G','Statistik-Summe','Rest','App-Schätzung','HD-Puffer H/G','Leitung kbit/s H→G','Format','SNR dB','Lücken ms/Musik s'],
 line=p=>[p.netem,p.einwegMs,p.found+'/'+p.bursts,p.lost,p.meanMs,p.medianMs,p.p95Ms,p.minMs,p.maxMs,p.driftMsPerMin,p.host?.rttMs,p.host?.jbMs,p.gast?.jbMs,(p.host?.playoutMs??'-')+'/'+(p.gast?.playoutMs??'-'),p.statsSumMs,p.restMs,(p.appEst.app!==null?'App '+p.appEst.app+' / ohne Gast-Geräte '+p.appEst.appOhneGastGeraete+' ('+(p.appEst.appMode??'?')+')':(p.appEst.mitGast??'-')+' ('+(p.appEst.allein??'-')+')'),(p.host?.hdQueuedMs??'-')+'/'+(p.gast?.hdQueuedMs??'-'),p.host?.wireTxKbit,JSON.stringify(p.host?.wire??null),p.snrDb===undefined?'-':p.snrDb+' (p10 '+p.snrP10Db+')',p.luecken?p.luecken.ms+'/'+Math.round(p.luecken.musikMs/1000):'-'].map(x=>x??'-');
const md=[`### Latenz ${mode} · ${route}${process.env.TWEAK?' · '+process.env.TWEAK:''}${process.env.CHROME_ARGS?' · '+process.env.CHROME_ARGS:''} · ${report.phases[0]?.host?.weg??'?'} · ${B.replace('https://','')}`,'','| '+cols.join(' | ')+' |','|'+cols.map(()=>'---').join('|')+'|',...report.phases.map(p=>'| '+line(p).join(' | ')+' |'),'',`Alle Werte in ms, Hin und zurück. Aufnahmelücken: ${glitches} (betroffene Bursts nicht gewertet: ${report.phases.reduce((a,p)=>a+p.unbrauchbar,0)}). Abgezogen: ${r1(loopMs)} ms Schleifenverzögerung im Gast.`,''].join('\n');
console.log(md);if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,md+'\n');
for(const p of report.phases)say('DETAIL',p.netem,'HOST',JSON.stringify(p.host),'GAST',JSON.stringify(p.gast));
// time series per 2 s step: HD sender (requested/accepted/backlog packets), data channel messages out/in, the app's fallback state
for(const R of results){const row=(x,y)=>{if(!x||!y)return null;const s=(y.at-x.at)/1000,t=v=>v?.app?.peers?.[0]?.tx,a=t(x),b=t(y),h=y.app?.peers?.[0]?.health,po=y.app?.peers?.[0]?.workerStats?.playout,d=k=>a&&b&&Number.isFinite(b[k])&&Number.isFinite(a[k])?Math.round((b[k]-a[k])/s):null;return[y.app?.mode,d('requested'),d('accepted'),d('backlog'),Math.round((y.dc?.mtx-x.dc?.mtx)/s),Math.round((y.dc?.mrx-x.dc?.mrx)/s),Math.round((y.dc?.rx-x.dc?.rx)/s/125),b?.rttMs==null?null:Math.round(b.rttMs),po?Math.round(po.underrunMs/100)/10:null,h?[h.farRoute?'F':'',h.audioUnresponsive?'U':'',h.audioStarved?'S':'',h.audioInterrupted?'I':'',h.expectedAudio?'E':'',h.hopeless?'H':''].join(''):null,h?.start?[h.start.ageMs,h.start.done,h.start.hopeless,h.start.far,h.start.dead]:null,h?.stall?[h.stall.ageMs,h.stall.hopeless]:null,h?.autoOpus||null];};
 const series=n=>R.rows.map((r,i)=>row(i?R.rows[i-1][n]:R.a[n],r[n]));say('SERIE',R.ph.name,'[mode,req,acc,backlog,dcTx,dcRx,rxKbit,rtt,underrunS,health,start,stall,autoOpus] HOST',JSON.stringify(series('h')),'GAST',JSON.stringify(series('g')));}
process.exit(0);
