// Page hook of the lesson test (unterricht.mjs). Works in Chrome, Firefox and Safari; installed before the app
// loads (Playwright) or right after every page load before the join click (Safari over WebDriver).
// Config in window.__utCfg: {role, freq, source:'device'|'osc', music:<base64 s16 48 kHz mono>|null}
// ICE test (branch unterricht-ice, 18.12.2026: a Firefox guest stops receiving the host after the TURN refresh), both optional:
//   iceRefreshMs:<ms>  the answer of /api/config gets this iceRefreshAfterMs, so the app renews its TURN access that often
//                      (longer than the run = no renewal at all: do relay allocations outlive their TURN access? run P, 18.12.2026)
//   iceRefreshSpread:true  keep the service's natural spread of that time (0-750 ms shorter per fetch) on the shortened time
//   relay:true         the answer of /api/config gets iceTransportPolicy 'relay'
//   turnOnly:'udp'|'tcp'|'tls443'|'tls5349'  the TURN list of that answer is cut down to its one address of that kind (STUN stays):
//                      one relay allocation per connection instead of four (run N4), or a relay path of one chosen kind (run P-TCP)
// The TURN access itself stays the server's. Without these keys fetch is not touched.
// ICE diagnosis (always on, passive): U.ice = [time, kind, ...]; kinds: 'st' pc ice|conn|gath state · 'cerr' pc code kind-of-address server-kind
// (never an address) · 'uf' pc L|R offer|answer new-ufrag? hash · 'cfg' status old-ms new-ms policy servers ms-until-expiry [turn addresses before, after] (never the content) · 'sc' pc signalling-state = setConfiguration
// · 'cand' pc type protocol relay-protocol server-kind for every local candidate gathered ('ende' = gathering finished).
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
const CFG=window.__utCfg||{},U=window.__ut={cfg:CFG,keep:[],ev:[],chs:new Map(),pcs:[],appCtx:[],spk:'keine',gum:0,clicksSent:[],responses:0,ice:[],iceTaken:0,cerr:{}};
// 20000 (was 6000, before that 1500): with a short TURN refresh every round adds offers and answers; the late 'pc'/'spur' rows must not fall off the end,
// and run LANG lasts 65 minutes
const EV=(...a)=>{if(U.ev.length<20000)U.ev.push([Date.now(),...a]);};
// ---------- ICE diagnosis: own list, fetched by the runner with every poll (survives a page that goes away)
const ICE=(...a)=>{if(U.ice.length<30000)U.ice.push([Date.now(),...a]);};
U.takeIce=()=>{const r=U.ice.slice(U.iceTaken);U.iceTaken=U.ice.length;return r;};
// a short one-way mark of an ice-ufrag: both ends of one connection carry the same mark, the ufrag itself is not written
const mark=s=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>8).toString(16).padStart(6,'0');};
const adrKind=a=>!a?'keine':/\.local$/i.test(a)?'mdns':a.includes(':')?'ipv6':/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|127\.)/.test(a)?'ipv4-privat':/^\d+\.\d+\.\d+\.\d+$/.test(a)?'ipv4':'name';
const srvKind=u=>{const m=/^(stuns?|turns?):/i.exec(u||'');if(!m)return '?';const port=/:(\d{1,5})(?:\?|$)/.exec(u)?.[1];return m[1].toLowerCase()+(/transport=tcp/i.test(u)?'/tcp':/transport=udp/i.test(u)?'/udp':'')+(port?':'+port:'');};
const ufrags=new WeakMap();
const noteUfrag=(pc,i,local,type,sdp)=>{try{const u=/^a=ice-ufrag:(\S+)/m.exec(sdp||'')?.[1];if(!u)return;let M=ufrags.get(pc);if(!M){M={};ufrags.set(pc,M);}const k=local?'l':'r',neu=M[k]===undefined?null:M[k]!==u;M[k]=u;ICE('uf',i,local?'L':'R',type,neu,mark(u));}catch{}};
function watchIce(pc,i){try{ICE('st',i,'ice',pc.iceConnectionState);ICE('st',i,'conn',pc.connectionState);
 pc.addEventListener('iceconnectionstatechange',()=>ICE('st',i,'ice',pc.iceConnectionState));
 pc.addEventListener('connectionstatechange',()=>ICE('st',i,'conn',pc.connectionState));
 pc.addEventListener('icegatheringstatechange',()=>ICE('st',i,'gath',pc.iceGatheringState));
 // error code, kind of the local address and kind of the server only; every single one counted, the first 400 per connection with their time
 // (60 until 18.12.: a connection that lives through every round of a short refresh has more, and each round needs its own count)
 let n=0;pc.addEventListener('icecandidateerror',e=>{try{const a=adrKind(e.address),s=srvKind(e.url),k=i+'|'+e.errorCode+'|'+a+'|'+s;U.cerr[k]=(U.cerr[k]||0)+1;if(n++<400)ICE('cerr',i,e.errorCode,a,s);}catch{}});
 // every local candidate the browser gathers: type, protocol, relay protocol and kind of the server, never the address. A relay candidate
 // is one granted TURN allocation, so their number per gathering round is the number of allocations this connection got.
 let m=0;pc.addEventListener('icecandidate',e=>{try{const c=e.candidate;if(m++>=600)return;if(!c||!c.candidate){ICE('cand',i,'ende');return;}
  const t=c.type||/ typ (\w+)/.exec(c.candidate)?.[1]||'?',pr=(c.protocol||/^candidate:\S+ \d+ (\w+)/i.exec(c.candidate)?.[1]||'?').toLowerCase();
  ICE('cand',i,t,pr,c.relayProtocol??null,c.url?srvKind(c.url):null);}catch{}});}catch{}}
// workflow inputs ice_refresh_* / relay: change two fields in the answer of /api/config, nothing else
if((CFG.iceRefreshMs>0||CFG.relay||CFG.turnOnly)&&typeof window.fetch==='function'){const F0=window.fetch;window.fetch=async function(...a){const r=await F0.apply(this,a);
 try{const u=new URL(typeof a[0]==='string'?a[0]:a[0]?.url??String(a[0]),location.href);if(u.pathname!=='/api/config')return r;if(!r.ok){ICE('cfg',r.status);return r;}
  const j=await r.clone().json(),old=j.iceRefreshAfterMs;
  // only where the server gives a refresh time (validateRoomConfig wants it together with iceExpiresAt); at most the 3 600 000 ms it accepts.
  // The value may be later than the server's: then the access runs out while the links stand (that is the question of run P).
  // iceRefreshSpread: the service's own value differs from fetch to fetch by up to 750 ms (75 % of a lifetime that is cut to whole
  // seconds). With it the shortened time keeps exactly that spread (base - 750 ms ... base), so two ends with the same input drift
  // against each other as they do in a real room with 450 s on both sides; without it both get the same fixed number.
  if(CFG.iceRefreshMs>0&&Number.isInteger(old))j.iceRefreshAfterMs=Math.max(1000,Math.min(3600000,Math.round(CFG.iceRefreshMs)-(CFG.iceRefreshSpread?Math.max(0,Math.min(750,450000-old)):0)));
  if(CFG.relay)j.iceTransportPolicy='relay';
  // runs N4 and P-TCP: keep only one kind of TURN address. udp = turn:<host>:3478 (no transport parameter = UDP), tcp = the same with
  // transport=tcp, tls443 = turns:<host>:443, tls5349 = turns:<host>:5349. User name and credential stay untouched.
  // If the list has no such address it is left as it is and the count in the log shows it.
  let tn=null;if(CFG.turnOnly&&Array.isArray(j.iceServers)){const isTurn=u=>/^turns?:/i.test(u),port=u=>/:(\d{1,5})(?:\?|$)/.exec(u)?.[1]??null,
   KEEP={udp:u=>/^turn:/i.test(u)&&!/transport=tcp/i.test(u)&&(port(u)===null||port(u)==='3478'),tcp:u=>/^turn:/i.test(u)&&/transport=tcp/i.test(u)&&(port(u)===null||port(u)==='3478'),
    tls443:u=>/^turns:/i.test(u)&&port(u)==='443',tls5349:u=>/^turns:/i.test(u)&&(port(u)===null||port(u)==='5349')},keep=KEEP[CFG.turnOnly];
   if(keep){let before=0,after=0;const list=j.iceServers.map(sv=>{const urls=typeof sv?.urls==='string'?[sv.urls]:Array.isArray(sv?.urls)?sv.urls:[];if(!urls.some(isTurn))return sv;const k=urls.filter(u=>!isTurn(u)||keep(u));before+=urls.filter(isTurn).length;after+=k.filter(isTurn).length;return k.length?{...sv,urls:k}:null;}).filter(Boolean);
    if(after>0)j.iceServers=list;tn=[before,after>0?after:before];}}
  // last field: milliseconds until the TURN access of this answer runs out (the server's iceExpiresAt against this page's clock)
  ICE('cfg',r.status,Number.isInteger(old)?old:null,j.iceRefreshAfterMs??null,j.iceTransportPolicy??null,Array.isArray(j.iceServers)?j.iceServers.length:null,Number.isSafeInteger(j.iceExpiresAt)?j.iceExpiresAt-Date.now():null,tn);
  const h=new Headers(r.headers);h.delete('content-length');h.delete('content-encoding');
  return new Response(JSON.stringify(j),{status:r.status,statusText:r.statusText,headers:h});}catch(e){ICE('cfg-fehler',String(e?.name||e).slice(0,40));return r;}};}
addEventListener('error',e=>EV('fehler',String(e.message).slice(0,160)));
addEventListener('unhandledrejection',e=>EV('abgelehnt',String(e.reason?.message??e.reason).slice(0,200)));
// the app's own session log (issues, reported errors, recovery) joins the event list; the app creates it itself, possibly after this hook
{let n=0;const cnt={};const w=setInterval(()=>{const l=globalThis.connectSessionLog;if(l&&typeof l.event==='function'&&!l.__ut){const f=l.event.bind(l);l.__ut=1;l.event=(k,v)=>{try{const key=String(k).slice(0,40),c=cnt[key]=(cnt[key]||0)+1;
   // run LANG (65 minutes): the periodic rows ('guest' every 5 s per guest) used up the old limit of 500 after 20 minutes and the later
   // 'ice-refresh' rows fell off. Now: everything about ICE, links and guests leaving always (up to 6000), every other kind its
   // first 200 rows and then every 12th.
   if(/^ice-|^guest-left|^link-|^peer-/.test(key)?n++<6000:c<=200||c%12===0)EV('log',key,JSON.stringify(v??null).slice(0,240));}catch{}return f(k,v);};}},500);setTimeout(()=>clearInterval(w),120000);}
// data channels (19.12.2026): 'dk' pc label beobachtet|close|error signalling-state connection-state. A channel that closes while its
// connection is still open (signalling state not 'closed') went first: the app then rebuilds the link (reason 'channel-closed').
// The label is the app's own channel name, never an address.
const watchDk=(pc,i,c)=>{try{const l=String(c?.label??'?').slice(0,24);c.addEventListener('close',()=>EV('dk',i,l,'close',pc.signalingState,pc.connectionState));c.addEventListener('error',()=>EV('dk',i,l,'error',pc.signalingState,pc.connectionState));EV('dk',i,l,'beobachtet',pc.signalingState,pc.connectionState);}catch{}};
// refused descriptions (19.12.2026): 'sdp-fehler' pc sld|srd type kind error-name. The kinds are the app's own (negotiation-failure.js: ssl-role,
// dtls-role, extmap-reassignment make it rebuild the link, reason 'negotiation-failed') plus a few coarse ones; never the browser's text or any SDP.
const sdpFehler=(i,was,t,e)=>{try{const s=String(e?.message??'');EV('sdp-fehler',i,was,t,/Failed to set SSL role for the transport/i.test(s)?'ssl-role':/DTLS[^\n]{0,100}role[^\n]{0,100}(?:conflict|mismatch)/i.test(s)?'dtls-role':/RTP extension ID reassignment not supported\b/i.test(s)?'extmap-reassignment':/\bsetup\b/i.test(s)?'setup':/wrong state|invalid state|signaling state/i.test(s)?'state':/\bICE\b|ufrag/i.test(s)?'ice':/m-line|m= section|\bmid\b/i.test(s)?'m-line':'other',String(e?.name??'?').slice(0,24));}catch{}};
// peer connections (prototype patch also catches connections made after a late install)
for(const m of ['setLocalDescription','setRemoteDescription','addTrack','addTransceiver','removeTrack','createDataChannel','createOffer','createAnswer','setConfiguration']){const f=RTCPeerConnection.prototype[m];if(!f)continue;
 RTCPeerConnection.prototype[m]=function(...a){if(!U.pcs.includes(this)){U.pcs.push(this);const i=U.pcs.length-1;EV('pc',i);try{this.addEventListener('negotiationneeded',()=>EV('nn',i,this.signalingState));}catch{}try{this.addEventListener('datachannel',e=>watchDk(this,i,e.channel));}catch{}watchIce(this,i);}
  // every setConfiguration of the app, with the signalling state it met (K1: only right before a real restart, or before the answer to one)
  if(m==='setConfiguration')ICE('sc',U.pcs.indexOf(this),this.signalingState);
  // diagnosis 18.12.2026 (Safari guest sent no sound): which tracks reach the connection, and in which state
  if(m==='addTrack'||m==='addTransceiver'||m==='removeTrack'){const x=a[0],k=typeof x==='string'?x:x?.kind??x?.track?.kind??'?';EV('spur',U.pcs.indexOf(this),m,k,this.signalingState);}
  // offers and answers with the state they met: 'crossed' = the other side's offer while the own one is open (its application takes the own one back)
  if(/Description$/.test(m)){const t=a[0]?.type??'auto',st=this.signalingState;EV(m==='setLocalDescription'?'sld':'srd',U.pcs.indexOf(this),t,st);if(t==='rollback'||m==='setRemoteDescription'&&t==='offer'&&st==='have-local-offer')EV('zurueckgenommen',U.pcs.indexOf(this),t);
   // does this offer/answer carry a new ice-ufrag (= an ICE restart)? Without an argument the description exists only after the call;
   // it is read on a side branch, the app gets the original promise
   if(t!=='rollback'){const pc=this,i=U.pcs.indexOf(this),loc=m==='setLocalDescription';if(a[0]?.sdp)noteUfrag(pc,i,loc,t,a[0].sdp);
    else if(loc){const p=f.apply(this,a);try{p?.then?.(()=>{const d=pc.pendingLocalDescription||pc.currentLocalDescription||pc.localDescription;noteUfrag(pc,i,true,d?.type??t,d?.sdp);},e=>sdpFehler(i,'sld',t,e));}catch{}return p;}}}
  if(m==='createDataChannel'){const c=f.apply(this,a);watchDk(this,U.pcs.indexOf(this),c);return c;}
  const out=f.apply(this,a);
  // a description the browser refuses (side branch, the app gets the original promise): only a fixed kind and the error's name
  if(/Description$/.test(m))try{const i=U.pcs.indexOf(this),t=a[0]?.type??'auto';out?.then?.(null,e=>sdpFehler(i,m==='setLocalDescription'?'sld':'srd',t,e));}catch{}
  return out;};}
try{const rt=RTCRtpSender.prototype.replaceTrack;RTCRtpSender.prototype.replaceTrack=function(t){EV('ersetzt',this.track?.kind??null,t?.kind??null);return rt.call(this,t);};}catch{}
// state of every connection: signalling, directions per media line, own track per sender, audio packets sent
U.dump=async()=>{const out=[];for(const [i,pc] of U.pcs.entries()){const o={pc:i,sig:pc.signalingState,conn:pc.connectionState,ice:pc.iceConnectionState,tr:[],ao:0};
 try{for(const t of pc.getTransceivers()){const s=t.sender.track;o.tr.push([t.mid,t.receiver.track?.kind??s?.kind??'?',t.direction,t.currentDirection,s?[s.readyState,s.enabled,s.muted]:null]);}}catch(e){o.err=String(e.message||e);}
 try{if(pc.connectionState!=='closed'){const st=await pc.getStats();st.forEach(r=>{if(r.type==='outbound-rtp'&&(r.kind||r.mediaType)==='audio')o.ao+=r.packetsSent||0;});}}catch{}
 out.push(o);}return out;};
const AC=window.AudioContext||window.webkitAudioContext;
const ac=()=>{if(!U.ctx){U.ctx=new AC({latencyHint:'interactive'});U.sr=U.ctx.sampleRate;EV('ctx',U.sr,U.ctx.state);}if(U.ctx.state!=='running')U.ctx.resume().catch(()=>{});return U.ctx;};
U.kick=()=>{ac();for(const c of U.appCtx)if(c.state!=='running')c.resume().catch(()=>{});return U.ctx.state;};
// ---------- analysis channel: 1 s windows on the shared clock
const BUF=2048;// main-thread ScriptProcessor: a larger buffer drops fewer blocks under load; dropped blocks are detected (gap) and their window is not used
function channel(key,node,info){const c=ac();if(U.chs.has(key))return U.chs.get(key);
 const sp=c.createScriptProcessor(BUF,1,1),z=c.createGain();z.gain.value=0;node.connect(sp);sp.connect(z);z.connect(c.destination);
 const s={key,info,sp,rows:[],clicks:[],taken:0,takenC:0,n:0,q:0,pk:0,d2:0,prev:0,gap:0,gaps:0,lastPt:-1,jmp:0,lastJump:-9,armed:false,cnt:0,tf:-1,tl:-1,clk:0,lastClick:-9,dHist:[.01],pHist:[.05],g:0,onClick:null};
 sp.onaudioprocess=e=>{const x=e.inputBuffer.getChannelData(0),sr=c.sampleRate,t0=e.playbackTime-BUF/sr;
  if(s.lastPt>=0&&Math.abs(e.playbackTime-s.lastPt-BUF/sr)>.5*BUF/sr){s.gap++;s.gaps++;s.prev=x[0];s.armed=false;s.tf=-1;s.tl=-1;s.cnt=0;}s.lastPt=e.playbackTime;
  const dr=Math.sqrt(s.dHist.reduce((a,b)=>a+b,0)/s.dHist.length),thr=Math.max(.03,10*dr),base=Math.max(.001,Math.min(...s.pHist)),h=.25*base;
  for(let i=0;i<x.length;i++){const v=x[i],d=v-s.prev,av=v<0?-v:v;s.q+=v*v;s.d2+=d*d;if(av>s.pk)s.pk=av;
   // a test click is a noise burst louder than the tone (|x| > 1.5x the tone's peak) with a steep edge; a steep edge alone is a jump (crackle)
   if((d>thr||d<-thr)&&!(s.gap&&i===0)){const tt=t0+i/sr;if(av>1.5*base&&tt-s.lastClick>.4){s.lastClick=tt;s.clk++;s.clicks.push([+tt.toFixed(5),Date.now()]);if(s.onClick)try{s.onClick();}catch{}}else if(av<=1.5*base&&tt-s.lastJump>.05&&tt-s.lastClick>.05){s.lastJump=tt;s.jmp++;}}
   if(v<-h)s.armed=true;else if(s.armed&&v>=0&&s.prev<0){const tc=s.g+i-1+s.prev/(s.prev-v);if(s.tf<0)s.tf=tc;s.tl=tc;s.cnt++;s.armed=false;}
   s.prev=v;}
  s.g+=x.length;s.n+=x.length;
  if(s.n>=sr){const db=s.q>0?10*Math.log10(s.q/s.n):-150,f=s.cnt>2&&s.tl-s.tf>.5*sr&&!s.clk&&!s.gap?(s.cnt-1)*sr/(s.tl-s.tf):null;
   s.rows.push([Date.now(),+db.toFixed(1),f===null?null:+f.toFixed(3),s.clk,+(20*Math.log10(s.pk||1e-8)).toFixed(1),s.gap,s.jmp]);
   s.dHist.push(s.d2/s.n);if(s.dHist.length>5)s.dHist.shift();if(!s.clk){s.pHist.push(s.pk);if(s.pHist.length>3)s.pHist.shift();}
   s.n=0;s.q=0;s.pk=0;s.d2=0;s.cnt=0;s.tf=-1;s.tl=-1;s.clk=0;s.gap=0;s.jmp=0;}};
 U.chs.set(key,s);EV('kanal',key);return s;}
// received audio tracks: one channel per track, scanned every 2 s
const playing=new Set();
setInterval(()=>{if(!U.ctx)return;U.pcs.forEach((pc,i)=>{if(pc.connectionState==='closed')return;for(const r of pc.getReceivers()){const t=r.track;if(!t||t.kind!=='audio'||t.readyState!=='live')continue;const key='pc'+i+':'+t.id.slice(0,8);if(U.chs.has(key))continue;
 // Chrome only feeds remote WebRTC audio into Web Audio while the track also plays in a media element (muted here)
 if(!playing.has(t.id)){playing.add(t.id);try{const a=new Audio();a.muted=true;a.srcObject=new MediaStream([t]);a.play().catch(()=>{});U.keep.push(a);}catch{}}
 try{const n=U.ctx.createMediaStreamSource(new MediaStream([t]));U.keep.push(n);channel(key,n,{pc:i,remote:true});}catch(e){EV('kanal-fehler',String(e.message||e));}}});},2000);
// ---------- mixer behind getUserMedia
function mixer(){if(U.mix)return U.mix;const c=ac(),M={};
 M.out=c.createMediaStreamDestination();M.sum=c.createGain();M.sum.connect(M.out);
 M.tone=c.createGain();M.tone.connect(M.sum);M.dev=c.createGain();M.dev.connect(M.tone);
 M.osc=c.createOscillator();M.osc.frequency.value=CFG.freq||440;const og=c.createGain();og.gain.value=CFG.source==='osc'?.3:0;M.osc.connect(og);og.connect(M.tone);M.osc.start();
 M.echo=c.createGain();M.echo.gain.value=0;M.dl=c.createDelay(1);M.dl.delayTime.value=.015;M.dl.connect(M.echo);M.echo.connect(M.sum);
 M.musicG=c.createGain();M.musicG.gain.value=0;M.musicG.connect(M.sum);
 if(CFG.music){const raw=atob(CFG.music),n=raw.length>>1,b=c.createBuffer(1,n,48000),d=b.getChannelData(0);for(let i=0;i<n;i++){const lo=raw.charCodeAt(2*i),hi=raw.charCodeAt(2*i+1);d[i]=((hi<<24>>16)|lo)/32768;}const src=c.createBufferSource();src.buffer=b;src.loop=true;src.connect(M.musicG);src.start();}
 const nb=c.createBuffer(1,Math.round(.0025*c.sampleRate),c.sampleRate),nd=nb.getChannelData(0);let seed=7;for(let i=0;i<nd.length;i++){seed=(seed*1103515245+12345)&0x7fffffff;nd[i]=(seed/0x7fffffff*2-1)*.7;}
 M.click=(after=0)=>{const s=c.createBufferSource();s.buffer=nb;s.connect(M.sum);s.start(after?c.currentTime+after:0);};
 M.devSrc=[];U.mix=M;channel('eigen',M.sum,{own:true});channel('schleife',M.echo,{loop:true});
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
md.getUserMedia=async c=>{const s=await G(c);camInfo(s);if(!c||!c.audio)return s;const real=s.getAudioTracks()[0];if(!real)return s;U.gum++;
 const M=mixer();if(CFG.source==='device'){const src=U.ctx.createMediaStreamSource(new MediaStream([real]));src.connect(M.dev);M.devSrc.push(src);real.addEventListener('ended',()=>{try{src.disconnect();}catch{}});}
 const t=M.out.stream.getAudioTracks()[0].clone();
 for(const k of ['getSettings','getConstraints','getCapabilities'])if(real[k])Object.defineProperty(t,k,{configurable:true,value:()=>real[k]()});
 Object.defineProperty(t,'applyConstraints',{configurable:true,value:o=>real.applyConstraints(o)});Object.defineProperty(t,'label',{configurable:true,get:()=>real.label});
 const st=t.stop.bind(t);Object.defineProperty(t,'stop',{configurable:true,value:()=>{st();real.stop();}});
 EV('mikrofon',U.gum,real.label.slice(0,40),JSON.stringify(c.audio).slice(0,120));U.micLabel=real.label;
 return new MediaStream([t,...s.getVideoTracks()]);};
// ---------- controls for the runner
U.mute=on=>{if(U.mix)U.mix.tone.gain.value=on?0:1;return !!U.mix;};
U.loop=on=>{if(!U.mix)return 'kein mixer';if(on&&U.spk==='keine')U.spkFallback();U.mix.echo.gain.value=on?2:0;return U.spk;};
U.music=on=>{if(!U.mix)return false;U.mix.musicG.gain.value=on?.5:0;U.mix.dev.gain.value=on?0:1;return true;};
U.clicker=on=>{clearInterval(U.ci);if(on&&U.mix)U.ci=setInterval(()=>{U.mix.click();U.clicksSent.push(Date.now());},2000);return !!U.mix;};
// guest: answer every click heard on the host's channel with an own click (reaction path for the round trip)
U.respond=(key)=>{for(const s of U.chs.values())s.onClick=null;const s=U.chs.get(key);if(!s||!U.mix)return false;s.onClick=()=>{U.mix.click(.15);U.responses++;};return true;};
U.take=()=>{const o={};for(const [k,s] of U.chs){o[k]={info:s.info,rows:s.rows.slice(s.taken),clicks:s.clicks.slice(s.takenC)};s.taken=s.rows.length;s.takenC=s.clicks.length;}return o;};
U.clock=()=>({perf:performance.now(),ctx:U.ctx?U.ctx.currentTime:null,app:U.appCtx.map(c=>c.currentTime),sr:U.sr,state:U.ctx?.state,appState:U.appCtx.map(c=>c.state)});
U.video=async()=>{const out=[];for(const [i,pc] of U.pcs.entries()){if(pc.connectionState!=='connected')continue;const o={pc:i,vi:[],vo:[],ai:0,codec:null};
 try{const st=await pc.getStats();// codec as 'H264 64001f' / 'VP8' (fields 4+ are new: older reports read only 0-3)
  const cod=r=>{const c=st.get(r.codecId)||{};const m=String(c.mimeType||'').replace(/^video\//i,'');const prof=/profile-level-id=([0-9a-f]{6})/i.exec(c.sdpFmtpLine||'')?.[1];return m?(prof?m+' '+prof.toLowerCase():m):null;};
  st.forEach(r=>{const k=r.kind||r.mediaType;if(r.type==='inbound-rtp'&&k==='video')o.vi.push([r.frameWidth||0,r.frameHeight||0,r.framesDecoded||0,r.timestamp,cod(r),r.decoderImplementation||null,r.pliCount||0,r.mid??null]);
  else if(r.type==='outbound-rtp'&&k==='video'&&r.frameWidth)o.vo.push([r.frameWidth,r.frameHeight,r.framesEncoded||0,r.timestamp,cod(r),r.encoderImplementation||null,r.totalEncodeTime||0,r.mid??null]);
  else if(r.type==='inbound-rtp'&&k==='audio'){o.ai+=r.packetsReceived||0;o.codec=(st.get(r.codecId)||{}).mimeType||o.codec;}});
  // chosen candidate pair (new field, older reports ignore it): [local type, remote type, protocol, relay protocol, rtt ms, bytes received,
  // bytes sent, dtls role, pair state] - types only, never an address. Firefox has no transport row with selectedCandidatePairId:
  // there the pair marked 'selected', else the first nominated pair that succeeded
  try{let tr=null,sel=null,nom=null;st.forEach(r=>{if(r.type==='transport'&&r.selectedCandidatePairId)tr=r;else if(r.type==='candidate-pair'){if(r.selected)sel=r;else if(r.nominated&&r.state==='succeeded'&&!nom)nom=r;}});
   // local candidates the statistics still list: [relay, all] (do old relay candidates pile up after an ICE restart?)
   let lr=0,la=0;st.forEach(r=>{if(r.type==='local-candidate'){la++;if(r.candidateType==='relay')lr++;}});o.lc=[lr,la];
   const p=(tr&&st.get(tr.selectedCandidatePairId))||sel||nom;if(p){const l=st.get(p.localCandidateId)||{},rm=st.get(p.remoteCandidateId)||{};
    o.pair=[l.candidateType??null,rm.candidateType??null,l.protocol??null,l.relayProtocol??null,p.currentRoundTripTime!=null?Math.round(p.currentRoundTripTime*1000):null,p.bytesReceived??null,p.bytesSent??null,tr?.dtlsRole??null,p.state??null];}}catch{}
  }catch(e){o.err=String(e.message||e);}out.push(o);}return out;};
U.state=()=>{let ss={};try{ss=JSON.parse(sessionStorage.getItem('8020-session')||'{}');}catch{}return {inCall:document.body.classList.contains('in-call'),waiting:ss.waiting===true,role:ss.role||null,mode:document.getElementById('mode')?.value??null,path:location.pathname,tap:!!document.querySelector('.tap-to-start-button')&&document.querySelector('.tap-to-start')?.hidden===false,status:(document.getElementById('app-status-message')?.textContent||'').slice(0,160),notice:[...document.querySelectorAll('#notice,[role=alert]')].map(n=>n.textContent.trim()).filter(Boolean).join(' | ').slice(0,200),ctx:U.ctx?.state||null};};
// a real click target that (re)starts the audio contexts where the browser needs a gesture (Safari)
const addKick=()=>{if(document.getElementById('ut-kick')||!document.body)return;const b=document.createElement('button');b.id='ut-kick';b.textContent='•';b.style.cssText='position:fixed;right:2px;bottom:2px;width:24px;height:24px;z-index:2147483647;opacity:.4';b.onclick=()=>U.kick();document.body.append(b);};
if(document.body)addKick();else addEventListener('DOMContentLoaded',addKick);
})();
