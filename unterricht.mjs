// Lesson test ("Unterrichts-Gesamttest"): one host and one guest per operating system in one room, on a shared wall clock.
// ROLE=host|linux|windows|mac BROWSER=chrome|firefox|safari START=<epoch ms> TON=<s> BASE=<url> node unterricht.mjs <room> <mediaDir>
// Writes out/ut-<role>.json (room name masked); unterricht-report.mjs evaluates all of them. Measurement hook: unterricht-hook.js.
import fs from 'node:fs';import path from 'node:path';
const ROLE=process.env.ROLE||'host',BR=process.env.BROWSER||'chrome',BASE=(process.env.BASE||'https://connect.8020musicschool.com:8443').replace(/\/$/,''),ROOM=process.argv[2],MD=path.resolve(process.argv[3]||'media');
const START=+(process.env.START||Date.now()+30000),TON=Math.max(180,+(process.env.TON||190)),TON_MODE=process.env.TON_MODE||'opus';
// ICE test (workflow inputs ice_refresh_host / ice_refresh_gast / relay; 18.12.2026: Firefox guest deaf after the TURN refresh):
// ICE_REFRESH=<s> the app renews its TURN access that often (0 or empty = the server's time), RELAY=1 forces the relay. Both act in the hook.
const ICE_REFRESH=+(process.env.ICE_REFRESH||0)>0?Math.min(3600,+process.env.ICE_REFRESH):0,RELAY=process.env.RELAY==='1',ICE_STREUUNG=process.env.ICE_STREUUNG==='1';
// HALTEN=<s> (workflow input halten): everybody stays that much longer in the room before the end (host plays its music, the measurement runs on).
// For run P: do relay links outlive the 600 s of their TURN access? Empty or 0 = the schedule as it always was.
// Up to 3300 s since 19.12.2026 (run LANG: every guest more than 60 minutes in the room, end at 3860 s with halten=3200).
const HOLD=Math.max(0,Math.min(3300,Math.round(+(process.env.HALTEN||0)||0)));
// TURN_NUR=udp|tcp|tls443|tls5349 (workflow inputs turn_nur for the guests, turn_nur_host for the host): the hook cuts the TURN list of
// /api/config down to the one address of that kind (run N4: one allocation per connection; run P-TCP: relay over TCP or TLS).
// Empty = the list as the service gives it.
const TURN_NUR=['udp','tcp','tls443','tls5349'].includes(process.env.TURN_NUR)?process.env.TURN_NUR:'';
// LUECKE=<s>:<dauer>[:ein|beide][,…] (workflow inputs luecke_host / luecke_gast; Linux runners only): at <s> after START this runner drops
// UDP except DNS for <dauer> seconds (iptables). 'ein' (default) drops incoming UDP only: the browser keeps sending and simply hears
// nothing, a silent outage. 'beide' also drops outgoing UDP: there every send fails at once, and Firefox then reports 'failed' within
// 0.2 s by itself (run 50409645549). Signalling (TCP) stays: the app has to notice and restart ICE on its own (run K-b: a real restart
// after the first TURN access has run out). Nothing is called inside the page for this.
const LUECKEN=(process.env.LUECKE||'').split(',').map(x=>x.trim().split(':')).map(x=>[Number(x[0]),Number(x[1]),x[2]==='beide'?'beide':'ein']).filter(x=>x[0]>0&&x[1]>0&&x[1]<=60);
// KAMERA_BEI=<s>[,<s>] (workflow input kamera_bei): at these seconds this participant switches its camera off with the app's own button
// and on again 8 s later, an ordinary renegotiation of its own (run K-b: the next own offer after an answered ICE restart must keep its ice-ufrag).
// Every participant switches at its own second (Firefox guest +0, Chrome guest +2, Safari guest +4, Android +6, host +16): offers that cross make
// the polite side rebuild the link (offer-turns.js), which would be the test's own doing.
const KAMERA_BEI=(process.env.KAMERA_BEI||'').split(',').map(Number).filter(x=>x>0),KAMERA_VERSATZ={host:16,windows:2,mac:4,android:6}[process.env.ROLE]??0;
const FREQ={host:440,linux:550,windows:660,mac:770,android:880},GUESTS=['linux','windows','mac','android'],NAME={host:'Lehrer Test',linux:'Gast Linux',windows:'Gast Windows',mac:'Gast Mac',android:'Gast Android'};
// HOST_APP=<path to the 8020 Connect binary>: the host is the real Mac app (driven over CDP), FREIGABE=1: it shares its whole screen
// from shortly before the tone phase to the end (lesson 16.12.2026: screen share + sound; hardware H.264 for screens since 0.2.99).
const HOST_APP=ROLE==='host'?process.env.HOST_APP||'':'',FREIGABE=ROLE==='host'&&process.env.FREIGABE==='1';
// schedule in seconds after START (the report reads it from the JSON)
const S=(()=>{const ton=[150,150+TON],still=[150+TON-40,150+TON],lat=[ton[1]+5,ton[1]+50],echoOpus={},echoSpeech={};let t=lat[1]+5;for(const g of GUESTS){echoOpus[g]=[t,t+30];t+=30;}const speechAt=t+5;t=speechAt+15;for(const g of GUESTS){echoSpeech[g]=[t,t+30];t+=30;}
 return {join:0,leave:25,admit:120,ton,still,lat,echoOpus,speechAt,echoSpeech,end:t+5+HOLD,close:t+20+HOLD,...(HOLD?{halten:HOLD}:{})};})();
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),rel=()=>((Date.now()-START)/1000).toFixed(1),mask=s=>ROOM?String(s).split(ROOM).join('<raum>'):String(s);
const say=(...a)=>console.log(new Date().toISOString().slice(11,19),rel().padStart(7),...a.map(x=>mask(typeof x==='string'?x:JSON.stringify(x))));
const at=async s=>{const d=START+s*1000-Date.now();if(d>0)await sleep(d);};
const res={role:ROLE,browser:HOST_APP?'mac-app':BR,base:BASE,start:START,sched:S,freq:FREQ,ev:[],chs:{},video:[],clock:[],states:[],warteraum:{},policy:[],fehler:[],ice:[],iceTest:{refreshS:ICE_REFRESH||null,relay:RELAY,...(ICE_STREUUNG?{streuung:true}:{}),...(HOLD?{halten:HOLD}:{}),...(TURN_NUR?{turnNur:TURN_NUR}:{}),...(LUECKEN.length?{luecken:LUECKEN}:{})}};
try{res.build=(await (await fetch(BASE+'/build-commit.txt')).text()).trim().slice(0,40);}catch(e){res.build='?';}
// which kind of runner this was (the Mac guest falls back to macos-15-intel when macos-15 has no capacity): image and architecture only
res.runner={os:process.env.RUNNER_OS||process.platform,arch:process.env.RUNNER_ARCH||process.arch,image:process.env.ImageOS||null};
const HOOK=fs.readFileSync(new URL('./unterricht-hook.js',import.meta.url),'utf8');
const music=ROLE==='host'?(()=>{const b=fs.readFileSync(new URL('./music-salamander.wav',import.meta.url));let o=12;while(o<b.length-8&&b.toString('ascii',o,o+4)!=='data')o+=8+b.readUInt32LE(o+4);return b.subarray(o+8,o+8+b.readUInt32LE(o+4)).toString('base64');})():null;
const source=BR==='chrome'?'device':'osc';// Android: oscillator like Firefox// Chrome: fake device plays ton.wav; Firefox/Safari: tone from an oscillator in the page
const SRC=`window.__utCfg=${JSON.stringify({role:ROLE,freq:FREQ[ROLE],source,music,...(ICE_REFRESH?{iceRefreshMs:Math.round(ICE_REFRESH*1000),...(ICE_STREUUNG?{iceRefreshSpread:true}:{})}:{}),...(RELAY?{relay:true}:{}),...(TURN_NUR?{turnOnly:TURN_NUR}:{})})};\n`+HOOK;
res.quelle={ton:source==='device'?'Chrome-Testgerät spielt ton.wav ('+FREQ[ROLE]+' Hz) über den echten Aufnahmeweg':'Oszillator in der Seite ('+FREQ[ROLE]+' Hz), Gerätespur bleibt offen',kamera:BR==='chrome'?'Chrome-Testgerät, cam.y4m 1280x720@25':BR==='firefox'?'Firefox-Testgerät (media.navigator.streams.fake)':'Safari-Testgerät unter WebDriver (Mock-Kamera)'};
const {startLoad}=await import('./load.mjs');const LOAD=startLoad(()=>{},5000);res.last=[];
let fin=false;setTimeout(()=>{say('ZEIT ABGELAUFEN');finish('zeit').then(()=>process.exit(1));},START+(S.close+240)*1000-Date.now()).unref();

// ---------- driver: Playwright (Chrome, Firefox) or WebDriver (Safari); one command at a time
let D,lock=Promise.resolve();const one=f=>{const p=lock.then(f,f);lock=p.catch(()=>{});return p;};
if(BR==='safari'){const {Builder,By}=await import('selenium-webdriver');let d;for(let k=1;;k++){try{d=await new Builder().forBrowser('safari').build();break;}catch(e){if(k>=3)throw e;say('Safari-Start fehlgeschlagen',String(e.message).slice(0,90));await sleep(8000);}}
 D={ev:(f,a)=>one(()=>d.executeScript(`return (${f.toString()})(arguments[0])`,a)),raw:s=>one(()=>d.executeScript(s)),goto:u=>one(()=>d.get(u)),click:sel=>one(async()=>(await d.findElement(By.css(sel))).click()),close:()=>d.quit()};
 await D.goto('about:blank').catch(()=>{});}
else if(HOST_APP){const pw=await import('playwright');const {spawn}=await import('node:child_process');const port=9333;
 const app=spawn(HOST_APP,['--remote-debugging-port='+port,'--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',`--use-file-for-fake-video-capture=${MD}/cam.y4m`,`--use-file-for-fake-audio-capture=${MD}/ton.wav`,'--autoplay-policy=no-user-gesture-required'],{stdio:['ignore','pipe','pipe']});
 let n=0;for(const x of [app.stdout,app.stderr])x.on('data',d=>{if(n++<40)say('APP',String(d).trim().slice(0,200));});app.on('exit',c=>say('App beendet',c));
 for(let i=0;i<60;i++){await sleep(1000);try{await fetch(`http://127.0.0.1:${port}/json/version`);break;}catch{}}
 // first start on a fresh Mac: close the app's first-run sheet (as host.mjs does)
 await sleep(10000);try{const {execFileSync}=await import('node:child_process');for(const k of ['Cancel','Abbrechen','Später','Nicht jetzt'])say('Erststart',k,execFileSync('osascript',['-e',`tell application "System Events" to tell process "8020 Connect" to repeat with w in windows\ntry\nclick button "${k}" of sheet 1 of w\nend try\ntry\nclick button "${k}" of w\nend try\nend repeat`],{encoding:'utf8',timeout:20000}).trim());}catch(e){say('Erststart',String(e.message).slice(0,120));}
 const b=await pw.chromium.connectOverCDP(`http://127.0.0.1:${port}`);const origin=new URL(BASE).origin;let p=null;
 for(let i=0;i<90&&!p;i++){for(const c of b.contexts())for(const q of c.pages())if(q.url().startsWith(origin))p=q;if(!p)await sleep(1000);}
 if(!p)throw Error('App-Seite des Dienstes nicht gefunden: '+b.contexts().flatMap(c=>c.pages().map(q=>q.url())).join(' '));
 const c=p.context();await c.addInitScript(()=>{try{localStorage.setItem('8020-fast-way','0');}catch{}});await c.addInitScript(SRC);
 // H264_SCREEN=on|off: the app's switch, for a service that does not yet carry the default (on since 16.12.2026); empty = the service's default
 if(/^(on|off)$/.test(process.env.H264_SCREEN||''))await c.addInitScript(v=>{try{localStorage.setItem('8020-h264-screen',v);}catch{}},process.env.H264_SCREEN);
 res.h264Screen=process.env.H264_SCREEN||'standard';res.app={seite:mask(p.url()),version:await p.evaluate(()=>window.connectDesktop?.version??null).catch(()=>null)};
 p.on('pageerror',e=>res.fehler.length<30&&res.fehler.push(String(e.message).slice(0,160)));res.konsole=[];p.on('console',m=>{if(m.type()==='error'&&res.konsole.length<40)res.konsole.push(m.text().slice(0,200));});
 D={ev:(f,a)=>one(()=>p.evaluate(f,a)),raw:s=>one(()=>p.evaluate(s)),goto:u=>one(()=>p.goto(u)),click:sel=>one(()=>p.click(sel,{timeout:10000})),close:async()=>{await b.close().catch(()=>{});app.kill();}};}
else if(BR==='android'){const {_android}=await import('playwright');let dev=null;for(let i=0;i<60&&!dev;i++){dev=(await _android.devices().catch(()=>[]))[0]||null;if(!dev)await sleep(2000);}
 if(!dev)throw Error('Kein Android-Gerät');res.geraet={modell:dev.model(),seriell:dev.serial()};await dev.shell('am force-stop com.android.chrome').catch(()=>{});
 const c=await dev.launchBrowser({args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required'],permissions:['camera','microphone']});
 await c.addInitScript(()=>{try{localStorage.setItem('8020-fast-way','0');}catch{}});await c.addInitScript(SRC);
 // newPage() fails on older Android Chrome (113: "reading '_page'"); launchBrowser already opened a tab
 let p=c.pages()[0]||null;for(let i=0;i<20&&!p;i++){await sleep(500);p=c.pages()[0]||null;}if(!p)p=await c.newPage();res.geraet.chrome=await p.evaluate(()=>navigator.userAgent).catch(()=>null);
 p.on('pageerror',e=>res.fehler.length<30&&res.fehler.push(String(e.message).slice(0,160)));res.konsole=[];p.on('console',m=>{if(m.type()==='error'&&res.konsole.length<40)res.konsole.push(m.text().slice(0,200));});
 // the emulator's network can come up after Chrome (run 5, 16.12.2026: ERR_NAME_NOT_RESOLVED at the first page): retry network errors
 const go=async u=>{for(let k=1;;k++){try{return await p.goto(u);}catch(e){if(k>=12||!/ERR_(NAME_NOT_RESOLVED|INTERNET_DISCONNECTED|NETWORK_CHANGED|CONNECTION_(RESET|REFUSED|TIMED_OUT)|ADDRESS_UNREACHABLE)/.test(String(e.message)))throw e;say('Netz noch nicht bereit',k,String(e.message).slice(0,60));await sleep(5000);}}};
 D={ev:(f,a)=>one(()=>p.evaluate(f,a)),raw:s=>one(()=>p.evaluate(s)),goto:u=>one(()=>go(u)),click:sel=>one(()=>p.click(sel,{timeout:10000})),close:async()=>{await c.close().catch(()=>{});await dev.close().catch(()=>{});}};}
else{const pw=await import('playwright');const eng=BR==='firefox'?pw.firefox:pw.chromium;
 const b=await eng.launch(BR==='firefox'?{firefoxUserPrefs:{'media.navigator.streams.fake':true,'media.navigator.permission.disabled':true,'media.autoplay.default':0,'media.autoplay.block-webaudio':false}}:{channel:'chrome',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',`--use-file-for-fake-video-capture=${MD}/cam.y4m`,`--use-file-for-fake-audio-capture=${MD}/ton.wav`,'--autoplay-policy=no-user-gesture-required','--mute-audio']});
 const c=await b.newContext({viewport:{width:1280,height:850},...(BR==='chrome'?{permissions:['camera','microphone']}:{})});
 // switch the fast way off: audio stays on RTP, so every received track can be measured on its own
 await c.addInitScript(()=>{try{localStorage.setItem('8020-fast-way','0');}catch{}});await c.addInitScript(SRC);const p=await c.newPage();p.on('pageerror',e=>res.fehler.length<30&&res.fehler.push(String(e.message).slice(0,160)));res.konsole=[];p.on('console',m=>{if(['error','warning'].includes(m.type())&&res.konsole.length<60)res.konsole.push([+rel(),m.type(),m.text().slice(0,200)]);});
 D={ev:(f,a)=>one(()=>p.evaluate(f,a)),raw:s=>one(()=>p.evaluate(s)),goto:u=>one(()=>p.goto(u)),click:sel=>one(()=>p.click(sel,{timeout:10000})),close:()=>b.close()};}
const inject=async()=>{for(let i=0;i<20;i++){try{if(await D.ev(()=>!!window.__ut))return true;if(BR==='safari')await D.raw("try{localStorage.setItem('8020-fast-way','0')}catch(e){};"+SRC);}catch(e){}await sleep(500);}return false;};
const st=()=>D.ev(()=>window.__ut?.state()).catch(()=>null);
const kick=()=>D.click('#ut-kick').catch(()=>D.ev(()=>window.__ut?.kick()).catch(()=>{}));
const policy=async body=>{const r=await D.ev(async b=>{const t=JSON.parse(sessionStorage.getItem('8020-session')).token;let last='';for(let v=0;v<30;v++){const r=await fetch('/api/policy',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+t},body:JSON.stringify({version:v,...b})});if(r.ok)return 'ok';last=r.status;}return 'nein '+last;},body).catch(e=>'fehler '+String(e.message).slice(0,80));res.policy.push([+rel(),body,r]);say('Raumregel',body,r);return r;};
const ready=async()=>{for(let i=0;i<80;i++){if(await D.ev(()=>{const b=document.getElementById('enter-room'),f=document.getElementById('room-form');return !!b&&!b.disabled&&typeof(f&&f.onsubmit)==='function';}).catch(()=>false))return true;await sleep(500);}return false;};
const fill=(name,room)=>D.ev(([n,r])=>{const set=(k,v)=>{const e=document.getElementById(k);if(e&&v!=null){e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));}};set('name',n);if(r)set('room',r);return true;},[name,room||null]);
let pollN=0;const dump=async()=>{try{const v=await D.ev(()=>window.__ut?.dump());if(v)(res.dump??=[]).push([+rel(),v]);}catch{}};
async function poll(){pollN++;if([2,5,12,30].includes(pollN)||pollN%45===0)await dump();try{const t=await D.ev(()=>window.__ut?.take());for(const [k,v] of Object.entries(t||{})){const c=res.chs[k]??={info:v.info,rows:[],clicks:[]};c.rows.push(...v.rows);c.clicks.push(...v.clicks);}}catch(e){}
 try{const v=await D.ev(()=>window.__ut?.video());if(v)res.video.push([Date.now(),v]);}catch{}
 // ICE diagnosis of the hook (state changes, candidate errors, ufrag changes, /api/config fetches): fetched with every poll
 try{const x=await D.ev(()=>window.__ut?.takeIce?.());if(x?.length)res.ice.push(...x);}catch{}
try{const k=await D.ev(()=>window.__ut?.clock());if(k?.ctx!=null)res.last.push([+rel(),LOAD.recent(),+k.ctx.toFixed(3),Math.round(k.perf)]);}catch{}
 const s=await st();if(s){res.states.push([+rel(),s.inCall,s.waiting,s.mode,s.ctx,s.status.slice(0,100),s.notice]);if(s.tap){say('tippt „Ton starten“');await D.click('.tap-to-start-button').catch(()=>{});}}}
const clock=async label=>{try{const c=await D.ev(()=>window.__ut?.clock());res.clock.push({label,t:Date.now(),...c});}catch{}};
let poller=null;const startPoll=()=>{if(poller)return;let busy=false;poller=setInterval(async()=>{if(busy)return;busy=true;try{await poll();}finally{busy=false;}},5000);};
// hook state is read while the call still runs (after leaving, the page is a new document)
const hookInfo=async()=>{try{res.ev=await D.ev(()=>window.__ut?.ev??[]);res.ua=await D.ev(()=>navigator.userAgent);res.hook=await D.ev(()=>({gum:__ut.gum,spk:__ut.spk,mic:__ut.micLabel,cam:__ut.camLabel,camSettings:__ut.camSettings,sr:__ut.sr,responses:__ut.responses,clicksSent:__ut.clicksSent.length,gaps:Object.fromEntries([...__ut.chs].map(([k,c])=>[k,c.gaps])),cerr:__ut.cerr}));}catch{}};
// network gap: rules in, wait, rules out; the result of both commands is kept (no address is involved)
const NETZ_EIN='sudo -n iptables -I INPUT 1 -p udp ! --sport 53 -j DROP',NETZ_AN=NETZ_EIN+' && sudo -n iptables -I OUTPUT 1 -p udp ! --dport 53 -j DROP',NETZ_AUS='sudo -n iptables -D OUTPUT -p udp ! --dport 53 -j DROP; sudo -n iptables -D INPUT -p udp ! --sport 53 -j DROP; true';
let netz=null;const sh=async c=>{netz??=(await import('node:child_process')).execFile;return new Promise(r=>netz('bash',['-c',c],{timeout:15000},(e,so,se)=>r(e?'fehler '+String(se||e.message).trim().slice(0,120):'ok')));};
if(LUECKEN.length){res.luecken=[];if(process.platform!=='linux')res.luecken.push({fehler:'nur auf Linux-Runnern'});else for(const [t,d,art] of LUECKEN)(async()=>{await at(t);if(fin)return;const e={soll:t,dauer:d,art,von:+rel(),an:await sh(art==='beide'?NETZ_AN:NETZ_EIN)};res.luecken.push(e);say('NETZLÜCKE AN',e);await sleep(d*1000);e.aus=await sh(NETZ_AUS);e.bis=+rel();say('NETZLÜCKE AUS',e);})();}
const knopf=id=>D.ev(i=>{const b=document.getElementById(i);if(!b)return 'kein Knopf';b.click();return 'ok';},id).catch(e=>'fehler '+String(e.message).slice(0,60));
if(KAMERA_BEI.length){res.kamera=[];for(const t of KAMERA_BEI)(async()=>{await at(t+KAMERA_VERSATZ);if(fin)return;const e={soll:t+KAMERA_VERSATZ,von:+rel(),aus:await knopf('stop-camera')};res.kamera.push(e);await sleep(8000);if(fin)return;e.an=await knopf('start-camera');e.bis=+rel();say('KAMERA AUS/AN',e);})();}
async function finish(why){if(fin)return;fin=true;clearInterval(poller);res.ende=why;if(LUECKEN.length&&process.platform==='linux'&&res.luecken.some(e=>e.an&&!e.aus))await sh(NETZ_AUS);try{await poll();}catch{}await dump();if(!res.hook)await hookInfo();
 res.cpu=LOAD.summary();LOAD.stop();fs.mkdirSync('out',{recursive:true});fs.writeFileSync(`out/ut-${ROLE}.json`,mask(JSON.stringify(res)));say('GESCHRIEBEN',`out/ut-${ROLE}.json`,why,JSON.stringify(res.hook||{}));await D.close().catch(()=>{});}
const median=a=>{const s=[...a].sort((x,y)=>x-y);return s.length?s[s.length>>1]:null;};

try{
if(ROLE==='host'){
 await at(-45);await D.goto(BASE+'/');await inject();await ready();await fill(NAME.host,ROOM);await D.click('#enter-room');
 for(let i=0;i<120&&!(await st())?.inCall;i++)await sleep(500);say('HOST IM RAUM',await st());await kick();
 await policy({waitingRoom:true});await policy({audioMode:TON_MODE});res.tonModus=TON_MODE;
 // waiting room: count the waiting guests until the admit time, then admit with the real button (API only as a fallback)
 const waiting=()=>D.ev(()=>[...document.querySelectorAll('#waiting-dialog button')].filter(b=>/^Hereinlassen/.test(b.textContent)).length).catch(()=>-1);
 res.warteraum.verlauf=[];while(Date.now()<START+S.admit*1000){res.warteraum.verlauf.push([+rel(),await waiting()]);await sleep(3000);}
 res.warteraum.vorEinlass=await waiting();let admitted=0;
 while(Date.now()<START+(S.ton[0]-10)*1000){const n=await D.ev(()=>{let n=0;for(const b of document.querySelectorAll('#waiting-dialog button'))if(/^Hereinlassen/.test(b.textContent)){b.click();n++;}return n;}).catch(()=>0);if(n){admitted+=n;say('hereingelassen',n);res.warteraum.verlauf.push([+rel(),-n]);}await sleep(3000);}
 res.warteraum.hereingelassen=admitted;say('MIKROFON-HAKEN',await D.ev(()=>({gum:__ut.gum,mix:!!__ut.mix,spk:__ut.spk})));
 startPoll();
 // screen share (FREIGABE=1): the real button and the app's own source menu, "Ganzer Bildschirm"
 const sharing=()=>D.ev(()=>/beenden/i.test(document.getElementById('screen')?.textContent||'')).catch(()=>false);
 // outbound video mids before the share: the new ones afterwards are the screen (the report finds the screen by them at the guests)
 const outMids=async()=>{const v=await D.ev(()=>window.__ut?.video()).catch(()=>null);return [...new Set((v||[]).flatMap(x=>x.vo.map(r=>r[7])).filter(m=>m!=null))];};
 // after the tone phase (16.12.2026 run 2: on the 3-core cloud Mac without a hardware encoder the share during the tone phase
 // left most pitch windows of the host with gaps): latency, echo and mode changes run with the share
 if(FREIGABE){await at(S.ton[1]+2);const before=await outMids();res.freigabe={start:Date.now(),versuche:[]};
  // the app's share button can sit outside Playwright's actionability (first run 16.12.: click timeout): a DOM click like guest-mac.mjs
  res.freigabe.versuche.push(await D.ev(()=>{const b=document.getElementById('screen');if(!b)return 'kein #screen';b.click();return 'klick '+b.textContent.trim().slice(0,30)+(b.hidden||b.offsetParent===null?' (unsichtbar)':'');}).catch(e=>'klick '+String(e.message).slice(0,80)));await sleep(3000);
  for(let i=0;i<4&&!await sharing();i++){res.freigabe.versuche.push(await D.ev(()=>{const t=[...document.querySelectorAll('.call-source-menu .call-menu-item')].find(n=>/Entire screen|Ganzer Bildschirm|Bildschirm/i.test(n.textContent)&&n.ariaChecked!=='true');t?.click();return t?.textContent?.trim()??'kein Eintrag';}).catch(e=>'fehler '+String(e.message).slice(0,80)));await sleep(5000);}
  res.freigabe.laeuft=await sharing();res.freigabe.ab=+rel();await sleep(8000);const after=await outMids();res.freigabe.mids=after.filter(m=>!before.includes(m));res.freigabe.midsVorher=before;say('FREIGABE',res.freigabe);}
 await at(S.ton[0]);await clock('ton');
 await at(S.ton[1]-40);say('GASTGEBER STILL',await D.ev(()=>__ut.mute(true)));
 if(TON_MODE!=='opus'){await at(S.ton[1]+1);await policy({audioMode:'opus'});}
 await at(S.lat[0]);say('KLICKS AN',await D.ev(()=>__ut.clicker(true)));await at(S.lat[1]);await D.ev(()=>__ut.clicker(false));await D.ev(()=>__ut.mute(false));
 await at(S.lat[1]+3);say('MUSIK AN',await D.ev(()=>__ut.music(true)));
 await at(S.speechAt);await policy({audioMode:'speech'});
 await at(S.end);await D.ev(()=>__ut.music(false));await clock('ende');await poll();
 if(FREIGABE){res.freigabe.amEnde=await sharing();if(res.freigabe.amEnde){await D.click('#screen').catch(()=>{});await sleep(2000);}res.freigabe.bis=+rel();say('FREIGABE ENDE',res.freigabe.amEnde);}
 await hookInfo();
 await at(S.close);const ended=await D.ev(async()=>{document.getElementById('leave')?.click();await new Promise(r=>setTimeout(r,1500));const b=[...document.querySelectorAll('dialog button')].find(x=>/Für alle beenden/.test(x.textContent));if(b){b.click();return 'für alle beendet';}return 'kein Knopf';}).catch(e=>'fehler');res.raumEnde=ended;say('RAUM',ended);
}else{
 const link=BASE+'/room/'+ROOM,W=res.warteraum;
 const join=async label=>{await inject();await kick();const ok=await ready();await fill(NAME[ROLE]);await D.click('#enter-room').catch(e=>say('Klick',String(e.message).slice(0,80)));let s=null;
  for(let i=0;i<120;i++){s=await st();if(s&&(s.waiting||s.inCall))break;await sleep(500);}W[label]={s:+rel(),bereit:ok,wartet:!!s?.waiting,imRaum:!!s?.inCall&&!s?.waiting};say('BEITRITT',label,W[label]);return s;};
 await at(S.join);await D.goto(link);await join('anklopfen1');
 // "Verlassen" while waiting: where does the guest land?
 await at(S.leave);await D.ev(()=>{window.__utAlt=1;}).catch(()=>{});let how='knopf';try{await D.click('#leave');}catch{how='js';await D.ev(()=>document.getElementById('leave')?.click()).catch(()=>{});}
 await sleep(1200);const dlg=await D.ev(()=>{const d=[...document.querySelectorAll('dialog[open]')].find(x=>/verlassen/i.test(x.textContent));if(!d)return null;const b=[...d.querySelectorAll('button')].find(x=>/Verlassen/.test(x.textContent));const t=d.querySelector('h2')?.textContent||'';if(b)b.click();return t;}).catch(()=>null);
 // the old document carries a mark; wait for the new one (same path is the expected outcome, so the path alone says nothing)
 let neu=false;for(let i=0;i<40&&!neu;i++){await sleep(500);neu=await D.ev(()=>!window.__utAlt).catch(()=>false);}
 await sleep(2500);const p=await D.ev(()=>location.pathname).catch(()=>'?');
 W.verlassen={klick:how,dialog:dlg,neueSeite:neu,pfad:mask(p),ziel:p==='/room/'+ROOM?'raumlink':p==='/'||p===''?'startseite':'anderes',eigenerRaum:await D.ev(()=>{try{return JSON.parse(sessionStorage.getItem('8020-session')||'{}').role||null;}catch{return null;}}).catch(()=>null)};say('VERLASSEN',W.verlassen);
 if(W.verlassen.ziel!=='raumlink')await D.goto(link);
 await join('anklopfen2');const since=Date.now();
 let s=null;for(;Date.now()<START+(S.ton[0]+60)*1000;){s=await st();if(s?.inCall&&!s.waiting)break;await sleep(1000);}
 W.eingelassen=!!(s?.inCall&&!s.waiting);W.gewartetS=+((Date.now()-since)/1000).toFixed(1);say('EINLASS',W.eingelassen,'gewartet',W.gewartetS,'s');await kick();
 startPoll();await at(S.ton[0]);await clock('ton');
 // round trip: answer the clicks on the host's channel (the received channel nearest to 440 Hz in the tone phase)
 await at(S.lat[0]-3);await poll();const hk=Object.entries(res.chs).filter(([,c])=>c.info?.remote).map(([k,c])=>[k,median(c.rows.filter(r=>r[0]>=START+S.ton[0]*1000&&r[2]).map(r=>r[2]))]).filter(([,f])=>f).sort((a,b)=>Math.abs(a[1]-440)-Math.abs(b[1]-440))[0];
 res.hostKanal=hk||null;say('HOST-KANAL',hk,'antwortet',hk?await D.ev(k=>__ut.respond(k),hk[0]):false);
 await at(S.lat[1]);await D.ev(()=>__ut.respond(null)).catch(()=>{});
 await at(S.lat[1]+3);say('EIGENER TON STUMM',await D.ev(()=>__ut.mute(true)));
 (async()=>{await at(S.speechAt-5);await D.ev(()=>__ut.mute(false)).catch(()=>{});await at(S.speechAt+10);await D.ev(()=>__ut.mute(true)).catch(()=>{});})();
 for(const [label,slots] of [['opus',S.echoOpus],['speech',S.echoSpeech]]){const [a,b]=slots[ROLE];await at(a);say('SCHLEIFE AN',label,await D.ev(()=>__ut.loop(true)),'Modus',(await st())?.mode);
  // the app's own output can stay silent in a browser (seen: Firefox); then the received tracks are the speaker, noted in the result
  await sleep(4000);const lv=await D.ev(()=>__ut.loopLevel()).catch(()=>null);if(lv!=null&&lv<-60){const w=await D.ev(()=>__ut.spkFallback(true));(res.lautsprecherWechsel??=[]).push([label,lv,w]);say('LAUTSPRECHER STUMM',lv,'-> ',w);}await at(b);await D.ev(()=>__ut.loop(false));}
 await at(S.end);await D.ev(()=>__ut.mute(false));await clock('ende');await poll();await hookInfo();res.ende_zustand=await st();
 await at(S.close+5);
}
await finish('ok');process.exit(0);
}catch(e){say('FEHLER',e.stack?.slice(0,400));res.fehler.push(String(e.message).slice(0,300));await finish('fehler');process.exit(1);}
