// Guest-limit test: how many guests a room carries (mesh, no SFU). One Chrome per runner.
// ROLE=host|guest IDX=<1..> N=<guests> START=<epoch ms> SECS=<window> node gaeste.mjs <room> <mediaDir>
// Wall-clock schedule (START from the plan job): host enters before START, guest i joins at START+3 s*(i-1).
// Host window: as soon as N guest connections stand (latest START+150 s), +15 s settle, SECS long.
// Guests stay until END=START+165+SECS+15 and measure the last SECS seconds before leaving.
// Output: PROBE lines every 5 s and out/res-<role>-<idx>.json (read by gaeste-report.mjs).
import {chromium} from 'playwright';import fs from 'node:fs';import path from 'node:path';import os from 'node:os';
const BASE=process.env.BASE||'https://connect.8020musicschool.com:8443',room=process.argv[2],MD=path.resolve(process.argv[3]||'media');
const ROLE=process.env.ROLE||'guest',IDX=+(process.env.IDX||0),N=+(process.env.N||1),SECS=+(process.env.SECS||90),START=+(process.env.START||Date.now()+20000);
const END=START+(165+SECS+15)*1000,sleep=ms=>new Promise(r=>setTimeout(r,ms)),t0=Date.now(),say=(...a)=>console.log(new Date().toISOString().slice(11,19),((Date.now()-START)/1000).toFixed(1).padStart(7),...a);
const {startLoad}=await import('./load.mjs');const LOAD=startLoad(()=>{},5000);const cpu=[];// CPU busy % of the runner per 5 s (load.mjs), kept per phase
setTimeout(()=>{say('ZEIT ABGELAUFEN');finish('timeout').then(()=>process.exit(1));},(END-Date.now())+240000).unref();
const res={role:ROLE,idx:IDX,n:N,secs:SECS,runner:{cores:os.cpus().length,memGB:+(os.totalmem()/2**30).toFixed(1),cpu:os.cpus()[0]?.model,browsersPerRunner:1},base:BASE};
const hook=`(()=>{const L=window.__pcl=[];window.__pcs=new Set();for(const m of ['setLocalDescription','setRemoteDescription','addTrack','addTransceiver','createDataChannel']){const f=RTCPeerConnection.prototype[m];if(!f)continue;RTCPeerConnection.prototype[m]=function(...a){if(!window.__pcs.has(this)){window.__pcs.add(this);L.push({pc:this,id:L.length,t0:Date.now(),fv:0,fa:0});}return f.apply(this,a);};}
setInterval(async()=>{for(const e of L){if(e.fv&&e.fa||e.pc.connectionState==='closed')continue;try{for(const r of (await e.pc.getStats()).values()){if(r.type!=='inbound-rtp')continue;const k=r.kind??r.mediaType;if(k==='video'&&!e.fv&&r.framesDecoded>0)e.fv=Date.now();if(k==='audio'&&!e.fa&&r.totalSamplesReceived>0&&r.packetsReceived>0)e.fa=Date.now();}}catch{}}},250);
// HD (lossless) audio: the app computes per peer and second how long the HD playout had no audio (hd-empty.js) and passes it to
// connectSessionLog.sample(); wrap that to add up {ms, emptyMs} per peer slot (Opus loss comes from RTP concealment instead)
window.__hd={ms:0,emptyMs:0,first:0,rows:0,slots:{}};setInterval(()=>{const l=globalThis.connectSessionLog;if(!l||l.__w||typeof l.sample!=='function')return;const f=l.sample.bind(l);l.__w=1;l.sample=o=>{try{for(const p of o?.peers||[]){if(!p.hd)continue;const h=window.__hd,k=String(p.slot);h.ms+=p.hd.ms;h.emptyMs+=p.hd.emptyMs;h.rows++;const z=h.slots[k]??={ms:0,emptyMs:0};z.ms+=p.hd.ms;z.emptyMs+=p.hd.emptyMs;if(!h.first&&p.hd.emptyMs<p.hd.ms)h.first=Date.now();}}catch{}return f(o);};},500);})()`;
// one snapshot of every peer connection (cumulative counters; Node computes the deltas)
const snap=()=>P.evaluate(async()=>{const out=[];for(const e of window.__pcl||[]){const pc=e.pc,o={id:e.id,st:pc.connectionState,t0:e.t0,fv:e.fv,fa:e.fa,tx:0,rx:0,vo:[],vi:[],ai:null,ao:0,dcRx:0,dcTx:0};if(pc.connectionState==='closed'){out.push(o);continue;}
 let s;try{s=await pc.getStats();}catch{out.push(o);continue;}
 for(const r of s.values()){const k=r.kind??r.mediaType;
  if(r.type==='transport'){o.tx+=r.bytesSent||0;o.rx+=r.bytesReceived||0;const p=s.get(r.selectedCandidatePairId);if(p){const l=s.get(p.localCandidateId),rm=s.get(p.remoteCandidateId);o.route=(l?.candidateType||'?')+'/'+(rm?.candidateType||'?')+(l?.relayProtocol?':'+l.relayProtocol:'');o.rtt=p.currentRoundTripTime??null;o.out=p.availableOutgoingBitrate??null;}}
  else if(r.type==='outbound-rtp'&&k==='video')o.vo.push({w:r.frameWidth||0,h:r.frameHeight||0,fps:r.framesPerSecond||0,b:r.bytesSent||0,enc:r.framesEncoded||0,et:r.totalEncodeTime||0,q:r.qualityLimitationReason||null,impl:r.encoderImplementation||null,act:r.active!==false,rid:r.rid||null,codec:(s.get(r.codecId)?.mimeType||'').replace('video/','')});
  else if(r.type==='outbound-rtp'&&k==='audio')o.ao+=r.bytesSent||0;
  else if(r.type==='inbound-rtp'&&k==='video')o.vi.push({w:r.frameWidth||0,h:r.frameHeight||0,dec:r.framesDecoded||0,frz:r.freezeCount||0,frzD:r.totalFreezesDuration||0,lost:r.packetsLost||0,b:r.bytesReceived||0});
  else if(r.type==='inbound-rtp'&&k==='audio'){const a=o.ai??={samp:0,conc:0,lost:0,rcv:0,jbd:0,jbe:0,lvl:0};a.samp+=r.totalSamplesReceived||0;a.conc+=r.concealedSamples||0;a.lost+=r.packetsLost||0;a.rcv+=r.packetsReceived||0;a.jbd+=r.jitterBufferDelay||0;a.jbe+=r.jitterBufferEmittedCount||0;a.lvl=Math.max(a.lvl,r.audioLevel||0);}
  else if(r.type==='data-channel'){o.dcRx+=r.bytesReceived||0;o.dcTx+=r.bytesSent||0;}}
 out.push(o);}
 const tiles=[...document.querySelectorAll('#videos video')].filter(v=>!v.closest('[id^=local-]')).map(v=>v.videoWidth);
 return {t:Date.now(),hd:JSON.parse(JSON.stringify(window.__hd||null)),pcs:out,mode:document.getElementById('mode')?.value??null,tiles,status:(document.getElementById('app-status-message')?.textContent||'').slice(0,200),inCall:document.body.classList.contains('in-call')};});
// window statistics between two snapshots
function window_(a,b){const dt=(b.t-a.t)/1000,prev=new Map(a.pcs.map(p=>[p.id,p])),peers=[];let up=0,down=0,upV=0,upA=0;
 for(const p of b.pcs){if(p.st!=='connected')continue;const q=prev.get(p.id);if(!q||q.st!=='connected')continue;
  const vo=p.vo.map((v,i)=>{const w=q.vo[i]||{b:0,enc:0,et:0};return {res:v.w+'x'+v.h,fps:+((v.enc-w.enc)/dt).toFixed(1),kbps:Math.round((v.b-w.b)*8/dt/1000),encMs:v.enc>w.enc?+((v.et-w.et)/(v.enc-w.enc)*1000).toFixed(1):null,q:v.q,impl:v.impl,codec:v.codec,act:v.act};}).filter(v=>v.act);
  const vi=p.vi.map((v,i)=>{const w=q.vi[i]||{dec:0,frz:0,frzD:0,b:0};return {res:v.w+'x'+v.h,fps:+((v.dec-w.dec)/dt).toFixed(1),kbps:Math.round((v.b-w.b)*8/dt/1000),frz:v.frz-w.frz,frzS:+(v.frzD-w.frzD).toFixed(2)};});
  const ai=p.ai&&q.ai?{concPct:p.ai.samp>q.ai.samp?+(100*(p.ai.conc-q.ai.conc)/(p.ai.samp-q.ai.samp)).toFixed(2):null,lost:p.ai.lost-q.ai.lost,pkts:p.ai.rcv-q.ai.rcv,jbMs:p.ai.jbe>q.ai.jbe?Math.round(1000*(p.ai.jbd-q.ai.jbd)/(p.ai.jbe-q.ai.jbe)):null}:null;
  const txK=Math.round((p.tx-q.tx)*8/dt/1000),rxK=Math.round((p.rx-q.rx)*8/dt/1000);up+=txK;down+=rxK;upV+=vo.reduce((s,v)=>s+v.kbps,0);upA+=Math.round((p.ao-q.ao)*8/dt/1000);
  peers.push({id:p.id,route:p.route,rtt:p.rtt,outEstKbps:p.out?Math.round(p.out/1000):null,upKbps:txK,downKbps:rxK,dcKbpsIn:Math.round((p.dcRx-q.dcRx)*8/dt/1000),vo,vi,ai});}
 const hd=a.hd&&b.hd&&b.hd.ms>a.hd.ms?{ms:b.hd.ms-a.hd.ms,emptyPct:+(100*(b.hd.emptyMs-a.hd.emptyMs)/(b.hd.ms-a.hd.ms)).toFixed(2),slotMaxPct:Math.max(0,...Object.entries(b.hd.slots).map(([k,z])=>{const y=a.hd.slots[k]||{ms:0,emptyMs:0};return z.ms>y.ms?+(100*(z.emptyMs-y.emptyMs)/(z.ms-y.ms)).toFixed(2):0;}))}:null;
 return {dt:+dt.toFixed(1),hd,connected:peers.length,upKbps:up,downKbps:down,upVideoKbps:upV,upAudioKbps:upA,peers};}
const firsts=s=>s.pcs.filter(p=>p.t0).map(p=>({id:p.id,st:p.st,videoS:p.fv?+((p.fv-p.t0)/1000).toFixed(1):null,audioS:p.fa?+((p.fa-p.t0)/1000).toFixed(1):null}));
let P,B,finished=false;
async function finish(why){if(finished)return;finished=true;res.ende=why;res.cpu=LOAD.summary();try{res.letzteMeldung=(await snap()).status;}catch{}fs.mkdirSync('out',{recursive:true});fs.writeFileSync(`out/res-${ROLE}-${IDX}.json`,JSON.stringify(res,null,1));say('ERGEBNIS',JSON.stringify({role:ROLE,idx:IDX,ende:why,beitritt:res.beitritt,fenster:res.fenster?.summary,cpu:res.cpu}));try{await P?.screenshot({path:`shots/${ROLE}-${IDX}.png`});}catch{}/* not uploaded: the page shows the room name with ROOM_KEY */LOAD.stop();await B?.close().catch(()=>{});}
B=await chromium.launch({channel:'chrome',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',`--use-file-for-fake-video-capture=${MD}/cam.y4m`,`--use-file-for-fake-audio-capture=${MD}/tone.wav`,'--autoplay-policy=no-user-gesture-required','--mute-audio']});
const C=await B.newContext({viewport:{width:1280,height:850},permissions:['camera','microphone']});await C.addInitScript(hook);P=await C.newPage();P.on('pageerror',e=>say('SEITENFEHLER',String(e.message).slice(0,160)));
const wait=async until=>{const d=until-Date.now();if(d>0){say('warte',Math.round(d/1000),'s');await sleep(d);}};
const sample=async label=>{const s=await snap();cpu.push(LOAD.recent());say('PROBE',label,JSON.stringify({mode:s.mode,inCall:s.inCall,tiles:s.tiles,pcs:s.pcs.map(p=>p.st[0]+(p.route?':'+p.route:'')).join(','),status:s.status.slice(0,100),cpu:LOAD.recent()}));return s;};
const measure=async(fromS,len)=>{let a=await sample('fenster-start');const t1=Date.now(),rows=[],first=a;LOAD.phase('messung');while(Date.now()-t1<len*1000){await sleep(5000);const b=await sample('fenster');const w=window_(a,b);rows.push({t:+((b.t-START)/1000).toFixed(0),connected:w.connected,hdEmptyPct:w.hd?.emptyPct??null,upKbps:w.upKbps,cpu:LOAD.recent(),minInFps:Math.min(...w.peers.flatMap(p=>p.vi.map(v=>v.fps))),status:b.status.slice(0,120)});a=b;}
 LOAD.phase('nach-messung');const whole=window_(first,a),fpsIn=whole.peers.flatMap(p=>p.vi.map(v=>v.fps)),fpsOut=whole.peers.flatMap(p=>p.vo.map(v=>v.fps)),conc=whole.peers.map(p=>p.ai?.concPct).filter(x=>x!=null);
 const med=x=>{const s=[...x].sort((p,q)=>p-q);return s.length?s[s.length>>1]:null;};
 return {vonS:fromS,rows,whole,mode:a.mode,status:a.status,summary:{verbunden:whole.connected,upKbps:whole.upKbps,upVideoKbps:whole.upVideoKbps,downKbps:whole.downKbps,routes:[...new Set(whole.peers.map(p=>p.route))],sendRes:[...new Set(whole.peers.flatMap(p=>p.vo.map(v=>v.res)))],sendFpsMin:fpsOut.length?Math.min(...fpsOut):null,sendFpsMed:med(fpsOut),encMsMed:med(whole.peers.flatMap(p=>p.vo.map(v=>v.encMs)).filter(x=>x!=null)),qLimit:[...new Set(whole.peers.flatMap(p=>p.vo.map(v=>v.q)))],impl:[...new Set(whole.peers.flatMap(p=>p.vo.map(v=>v.impl+'/'+v.codec)))],recvRes:[...new Set(whole.peers.flatMap(p=>p.vi.map(v=>v.res)))],recvFpsMin:fpsIn.length?Math.min(...fpsIn):null,recvFpsMed:med(fpsIn),freezes:whole.peers.reduce((s,p)=>s+p.vi.reduce((t,v)=>t+v.frz,0),0),freezeS:+whole.peers.reduce((s,p)=>s+p.vi.reduce((t,v)=>t+v.frzS,0),0).toFixed(1),concPctMax:conc.length?Math.max(...conc):null,concPctMed:med(conc),audioLost:whole.peers.reduce((s,p)=>s+(p.ai?.lost||0),0),jbMsMed:med(whole.peers.map(p=>p.ai?.jbMs).filter(x=>x!=null)),rttMsMed:med(whole.peers.map(p=>p.rtt).filter(x=>x!=null).map(x=>Math.round(x*1000))),hdEmptyPct:whole.hd?.emptyPct??null,hdEmptySlotMaxPct:whole.hd?.slotMaxPct??null,hdMs:whole.hd?.ms??0,schlechtFenster:rows.filter(r=>r.minInFps<10||r.connected<whole.connected).length,mode:a.mode,cpuMed:med(rows.map(r=>r.cpu).filter(x=>x!=null)),cpuMax:Math.max(...rows.map(r=>r.cpu??0))}};};
try{
if(ROLE==='host'){
 LOAD.phase('host-start');await wait(START-45000);await P.goto(BASE+'/');await P.waitForTimeout(4000);
 await P.evaluate(r=>{for(const [k,v] of [['name','Host Test'],['room',r]]){const n=document.getElementById(k);n.value=v;n.dispatchEvent(new Event('input',{bubbles:true}));}document.getElementById('enter-room').click();},room);
 await P.waitForFunction(()=>document.body.classList.contains('in-call'),null,{timeout:60000});say('HOST IM RAUM');res.hostImRaumS=+((Date.now()-START)/1000).toFixed(1);
 // waiting room off so the timed joins are not serialised by admit clicks; admit loop below as fallback
 res.warteraumAus=await P.evaluate(async()=>{const t=JSON.parse(sessionStorage.getItem('8020-session')).token;for(let v=0;v<20;v++){const r=await fetch('/api/policy',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+t},body:JSON.stringify({version:v,waitingRoom:false})});if(r.ok)return true;}return false;}).catch(()=>false);say('Warteraum aus',res.warteraumAus);
 if(process.env.AUDIO_MODE){res.audioModeSet=await P.evaluate(async m=>{const t=JSON.parse(sessionStorage.getItem('8020-session')).token;let last='';for(let v=0;v<20;v++){const r=await fetch('/api/policy',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+t},body:JSON.stringify({version:v,audioMode:m})});if(r.ok)return true;last=r.status+' '+(await r.text()).slice(0,80);}return last;},process.env.AUDIO_MODE).catch(e=>String(e.message));say('Audiomodus',process.env.AUDIO_MODE,res.audioModeSet);}
 const admit=()=>P.evaluate(()=>{let n=0;for(const b of document.querySelectorAll('#waiting-dialog button'))if(/^Hereinlassen/.test(b.textContent)){b.click();n++;}return n;}).catch(()=>0);
 LOAD.phase('beitritte');let ok=0,s;const joinUntil=START+150000;res.verlauf=[];
 while(Date.now()<joinUntil){const n=await admit();if(n)say('hereingelassen',n);s=await sample('beitritte');const c=s.pcs.filter(p=>p.st==='connected').length;res.verlauf.push([+((s.t-START)/1000).toFixed(0),c]);ok=c>=N?ok+1:0;if(ok>=2)break;await sleep(2500);}
 res.alleDaS=ok>=2?+((Date.now()-START)/1000).toFixed(1):null;say('ALLE DA',res.alleDaS,'verbunden',s?.pcs.filter(p=>p.st==='connected').length);
 await sleep(15000);await admit();res.fenster=await measure((Date.now()-START)/1000,SECS);res.beitritt={erstesBildJeGast:firsts(await snap())};
 await wait(END+5000);
}else{
 LOAD.phase('warten');await wait(START+3000*(IDX-1));const link=BASE+'/room/'+room;let tries=0,inCall=false,why='';res.beitritt={};
 while(!inCall&&Date.now()<START+150000){tries++;await P.goto(link);let ready=false;for(let i=0;i<60&&!ready;i++){ready=await P.evaluate(()=>{const b=document.getElementById('enter-room'),f=document.getElementById('room-form');return !!b&&!b.disabled&&typeof(f&&f.onsubmit)==='function';}).catch(()=>false);if(!ready)await sleep(500);}
  if(!ready){why=await P.evaluate(()=>document.getElementById('room-target-status')?.textContent||'').catch(()=>'');say('Knopf nicht bereit',why);await sleep(8000);continue;}
  await P.evaluate(i=>{const n=document.getElementById('name');n.value='Gast '+i;n.dispatchEvent(new Event('input',{bubbles:true}));},IDX);const tc=Date.now();await P.click('#enter-room',{timeout:10000}).catch(()=>{});LOAD.phase('beitritt');
  for(let i=0;i<80&&!inCall;i++){await sleep(250);inCall=await P.evaluate(()=>document.body.classList.contains('in-call')).catch(()=>false);}
  why=await P.evaluate(()=>[...document.querySelectorAll('#notice,[role=status],[role=alert],#app-status-message')].map(n=>n.textContent.trim()).filter(Boolean).join(' | ').slice(0,240)).catch(()=>'');
  if(inCall){res.beitritt={ok:true,versuche:tries,klickS:+((tc-START)/1000).toFixed(1),imRaumS:+((Date.now()-tc)/1000).toFixed(1)};say('IM RAUM',JSON.stringify(res.beitritt));
   // first picture/sound from anyone, then from all present peers, measured from the click
   let firstV=null,firstA=null;const t1=Date.now();while(Date.now()-t1<40000){const s=await snap();const v=s.pcs.map(p=>p.fv).filter(Boolean),a=[...s.pcs.map(p=>p.fa),s.hd?.first].filter(Boolean);if(v.length&&!firstV)firstV=Math.min(...v);if(a.length&&!firstA)firstA=Math.min(...a);if(firstV&&firstA&&Date.now()-t1>15000)break;await sleep(500);}
   Object.assign(res.beitritt,{erstesBildS:firstV?+((firstV-tc)/1000).toFixed(1):null,ersterTonS:firstA?+((firstA-tc)/1000).toFixed(1):null});say('ERSTES BILD/TON',res.beitritt.erstesBildS,res.beitritt.ersterTonS);break;}
  say('nicht im Raum (Versuch',tries+')',why);res.beitritt={ok:false,versuche:tries,grund:why};if(/höchstens acht|voll/i.test(why))break;await sleep(6000);}
 if(inCall){LOAD.phase('im-raum');const from=END-15000-SECS*1000;while(Date.now()<from-5000){await sleep(10000);await sample('halten');}await wait(from);res.fenster=await measure((Date.now()-START)/1000,SECS);res.beitritt.erstesBildJePeer=firsts(await snap());await wait(END);}
}
await finish('ok');process.exit(0);
}catch(e){say('FEHLER',e.stack?.slice(0,400));res.fehler=String(e.message).slice(0,300);await finish('fehler');process.exit(1);}
