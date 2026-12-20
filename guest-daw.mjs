// Probe guest (student Mac): real Connect app, answers the consent popup like a student, logs what arrives
// (timestamped target window, control-input by ID in the page), and reports its state to the teacher over the
// control channel (qa-state: REAPER web API, windows, BeepBox DOM points), so every teacher step can be confirmed.
// Phases: A (TEIL=alle; typed words: share/lock), then whatever the teacher asks with qa-phase: M (measurement),
// B (REAPER song), C (BeepBox), done.
import {trace} from './trace.mjs';import {qaHooks} from './probe-daw/qa-hooks.mjs';
import {spawn,execFileSync,execFile} from 'node:child_process';import fs from 'node:fs';import path from 'node:path';
const [exe,room]=process.argv.slice(2),B=process.env.BASE||'https://connect.8020musicschool.com',here=import.meta.dirname,OUT=path.resolve(process.env.OUT||'gout'),TEIL=process.env.TEIL||'alle';fs.mkdirSync(OUT,{recursive:true});
const wait=ms=>new Promise(r=>setTimeout(r,ms)),say=(...a)=>console.log('QA',new Date().toISOString().slice(11,19),...a);
const R={};const result=(k,v,why,data)=>{R[k]={v,why,...(data?{data}:{})};say('RESULT',k,v,why??'');fs.writeFileSync(path.join(OUT,'guest-results.json'),JSON.stringify(R,null,1));};
const osa=src=>{try{return execFileSync('osascript',['-e',src],{encoding:'utf8',timeout:20000}).trim();}catch(e){return 'OSAERR '+String(e.stderr??e.message).slice(0,200);}};
const sh=(c,a,t=15000)=>{try{return execFileSync(c,a,{encoding:'utf8',timeout:t}).trim();}catch(e){return 'ERR '+String(e.stderr??e.message).slice(0,200);}};
// async variant for the state loop (never blocks the event loop)
const run=(c,a,t=6000)=>new Promise(r=>execFile(c,a,{encoding:'utf8',timeout:t},(e,o)=>r(e&&!o?'':String(o??'').trim())));
const aosa=src=>run('osascript',['-e',src],8000);
const lockState=()=>sh('python3',[path.join(here,'probe-daw/lockstate.py')]);
const isLocked=()=>/locked=(1|True)/.test(lockState());
const windows=()=>osa('tell application "System Events" to tell process "8020 Connect" to get {name, (name of buttons)} of every window');
const front=()=>osa('tell application "System Events" to get name of first process whose frontmost is true');
// System Events can keep naming the previous app for minutes (runs 50555384891, 50556044311, 50556844167: the video showed the
// target window in front, System Events said "8020 Connect"). LaunchServices is the second source.
const targetFront=()=>{if(front()==='target-log')return true;try{const a=execFileSync('lsappinfo',['front'],{encoding:'utf8',timeout:5000}).trim();return /"target-log"/.test(execFileSync('lsappinfo',['info','-only','name',a],{encoding:'utf8',timeout:5000}));}catch{return false;}};
const SCREEN=(()=>{const b=osa('tell application "Finder" to get bounds of window of desktop').split(/,\s*/).map(Number);return b.length===4&&b[2]>0?{w:b[2],h:b[3]}:{w:1024,h:768};})();say('screen',JSON.stringify(SCREEN));
{const z=Date.now()+20*60000;for(;;){try{if((await(await fetch(B+'/api/room-target?room='+encodeURIComponent(room))).json()).exists)break;}catch{}if(Date.now()>z){say('FAIL host never opened the room');process.exit(1);}await wait(3000);}say('room open, starting app');await wait(10000);}
const app=spawn(exe,['--remote-debugging-port=9333','--use-fake-device-for-media-stream'],{stdio:['ignore','pipe','pipe']});let out=0;for(const st of [app.stdout,app.stderr])st.on('data',d=>{if(out<80){out++;say('APP',String(d).trim().slice(0,300));}});app.on('exit',c=>say('app exit',c));
setTimeout(()=>{say('TIMEOUT');finish();},+(process.env.GUEST_MIN||60)*60000);
await wait(8000);say('windows at start',windows());
for(const b of ['Abbrechen','Cancel','Später','Nicht jetzt'])osa(`tell application "System Events" to tell process "8020 Connect" to repeat with w in windows\ntry\nclick button "${b}" of w\nend try\ntry\nclick button "${b}" of sheet 1 of w\nend try\nend repeat`);
let page;for(let i=0;i<60&&!page;i++){await wait(1000);try{page=(await(await fetch('http://127.0.0.1:9333/json/list')).json()).find(p=>p.type==='page'&&(p.url.includes('8020musicschool')||p.url.startsWith(B)));}catch{}}
if(!page){say('FAIL no page',windows());process.exit(1);}
const ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let id=0;const pend=new Map();ws.onmessage=m=>{const d=JSON.parse(m.data);if(pend.has(d.id)){pend.get(d.id)(d.result);pend.delete(d.id);}if(d.method==='Runtime.exceptionThrown')say('EXC',d.params.exceptionDetails.exception?.description?.slice(0,300));};
const call=(method,params={})=>new Promise(r=>{const n=++id;pend.set(n,r);setTimeout(()=>{if(pend.has(n)){pend.delete(n);r({});}},15000);ws.send(JSON.stringify({id:n,method,params}));});
await call('Runtime.enable');await call('Page.enable');for(const s of [trace,qaHooks]){await call('Page.addScriptToEvaluateOnNewDocument',{source:s});await call('Runtime.evaluate',{expression:s});}
const ev=async e=>{const r=await call('Runtime.evaluate',{expression:e,awaitPromise:true,returnByValue:true,userGesture:true});return r.result?.value??r.exceptionDetails?.exception?.description;};
say('qa hooks',await ev("typeof window.__qa+' '+typeof window.__e"));
const until=async(e,l,ms=60000)=>{const z=Date.now()+ms;for(;;){const v=await ev(e);if(v)return v;if(Date.now()>z){say('FAIL',l,await ev("document.body.innerText.slice(0,600)"),windows());return null;}await wait(400);}};
await until("!!document.getElementById('name')",'loaded');await wait(20000);
const fill=()=>ev(`(()=>{for(const [k,v] of [['name','Mac-Schueler'],['room','${room}']]){const n=document.getElementById(k);n.value=v;n.dispatchEvent(new Event('input',{bubbles:true}));}const u=document.getElementById('use-password');if(u?.checked)u.click();})()`);await wait(3000);
for(let i=0;i<40&&!await ev("document.body.classList.contains('in-call')");i++){if(i%6===0&&!await ev("!!sessionStorage.getItem('8020-session')")){await fill();await wait(700);await ev("document.getElementById('enter-room').click()");}await wait(3000);}
if(!await until("document.body.classList.contains('in-call')",'in call',5000)){finish();}
say('in call');const GDIAG=`JSON.stringify({sharing:/beenden/i.test(document.getElementById('screen')?.textContent??''),control:document.getElementById('control-status')?.textContent?.slice(0,120),notice:document.querySelector('#notice')?.textContent?.slice(0,150)})`;
setInterval(async()=>say('diag',await ev(GDIAG),'front',await aosa('tell application "System Events" to get name of first process whose frontmost is true')),30000).unref();
say('camera',await ev("(()=>{document.getElementById('start-camera')?.click();return !!document.getElementById('start-camera')})()"));
await ev("window.__r=[];window.connectDesktop.onControl(v=>window.__r.push([Date.now(),v.active,v.reason??'']))");
setInterval(async()=>{const r=await ev("JSON.stringify(window.__r.splice(0))");if(r&&r!=='[]')say('CONTROL EVENTS',r);},1000).unref();
// ---- measurement data of this side, collected from the page (page clock = performance.now(), origin for epoch) ----
const QA={ctrlStats:[],mvr:[],origin:await ev('__qa.origin'),rx:[],msgs:[],out:[],pause:[],notice:[],targets:[],grants:[],marks:[],phases:[]};
const pageNow=async()=>ev('Math.round(performance.now())');
const epochOf=t=>(QA.origin+t)/1000;
const saveQA=()=>{try{fs.writeFileSync(path.join(OUT,'qa-guest.json'),JSON.stringify(QA));}catch(e){say('saveQA',e.message);}};
let inbox=[];
setInterval(async()=>{const d=await ev("JSON.stringify({mvr:__qa.take('mvr'),rx:__qa.take('rx'),msgs:__qa.take('msgs'),out:__qa.take('out'),notice:__qa.take('notice')})");if(!d||d[0]!=='{')return;const v=JSON.parse(d);QA.rx.push(...v.rx);QA.mvr.push(...v.mvr);QA.out.push(...v.out);QA.notice.push(...v.notice);for(const m of v.msgs){QA.msgs.push(m);inbox.push(m);}},300).unref();
setInterval(saveQA,15000).unref();
const ctrlStats=async()=>ev("(async()=>{try{const f=window.connectDesktop?.controlStats;return typeof f==='function'?JSON.parse(JSON.stringify(await f.call(window.connectDesktop))):null}catch(e){return {err:String(e).slice(0,100)}}})()");
const phaseMark=async p=>{const t=await pageNow();const c=await ctrlStats()??null;QA.phases.push([t,p]);QA.ctrlStats.push([t,p,c]);say('PHASE',p,'controlStats',JSON.stringify(c).slice(0,300));};
// macOS asks „Allow “hosted-compute-…” to find devices on local networks?“ in the middle of the screen (it swallowed
// an A1 click in run 50243085762): the student answers „Don't Allow“ before the lesson starts and whenever it shows up.
// (Quartz window list + real click: System Events polling over all processes was slow and stalled the student page)
QA.lan=[];let lanBusy=false;const lanCheck=async()=>{if(lanBusy)return '';lanBusy=true;let r='';try{const q=await run('python3',[path.join(here,'probe-daw/lan.py'),'--click'],8000);if(q){r='Quartz: '+q.replace(/\n/g,' ');await wait(1000);}}finally{lanBusy=false;}if(r){QA.lan.push([Date.now()/1000,r.slice(0,200)]);say('LAN-DIALOG weggeklickt:',r.slice(0,200));}return r;};
for(let i=0;i<3;i++){await lanCheck();await wait(1000);}setInterval(()=>void lanCheck(),5000).unref();
// the student answers every consent popup with „Kontrolle erlauben“ (logged with time)
let grants=0;const consent=setInterval(()=>{const r=osa(`tell application "System Events" to tell process "8020 Connect"
 repeat with w in windows
  try
   click button "Kontrolle erlauben" of w
   return "clicked"
  end try
  try
   click button "Kontrolle erlauben" of sheet 1 of w
   return "clicked"
  end try
 end repeat
end tell
return "none"`);if(r==='clicked'){grants++;QA.grants.push(Date.now()/1000);say('GRANT',grants,'(student pressed Kontrolle erlauben)');if(grants===1){startTarget();void lanCheck().then(r=>say('LAN-Dialog bei Freigabe',r?'weggeklickt':'keiner'));}}},1500);
let target=null,log=path.join(OUT,'input.log');
function startTarget(){if(target)return;target=spawn(path.join(here,'target-log'),[log+'.part'+(QA.targets.length+1)],{stdio:'ignore'});QA.targets.push([Date.now()/1000,null,target.pid]);say('target window started');}
function stopTarget(){if(!target)return;target.kill();target=null;const t=QA.targets.at(-1);if(t)t[1]=Date.now()/1000;}
const lines=()=>{const f=log+'.part'+QA.targets.length;return fs.existsSync(f)?fs.readFileSync(f,'utf8').split('\n').filter(Boolean):[];};
const allLines=()=>QA.targets.flatMap((_,i)=>{const f=log+'.part'+(i+1);return fs.existsSync(f)?fs.readFileSync(f,'utf8').split('\n').filter(Boolean):[];});
const typed=()=>lines().filter(x=>/ keydown /.test(x)).map(x=>{const m=x.match(/^(\S+) keydown (\d+) chars=(\S*) mods=(\d+)/);return m&&{t:+m[1],code:+m[2],ch:m[3],mods:+m[4]};}).filter(Boolean);
const plain=k=>(k.mods&(0x100000|0x40000))===0;
const word=(w,after=0)=>{const k=typed().filter(x=>x.t>after&&plain(x));const s=k.map(x=>x.ch).join('');const i=s.indexOf(w);return i<0?null:k[i+w.length-1].t;};
const waitWord=async(w,after,ms)=>{const z=Date.now()+ms;for(;;){const t=word(w,after);if(t)return t;if(Date.now()>z)return null;await wait(500);}};
// ---- state reports to the teacher (qa-state on the control channel) ----
let phase='wait',stateN=0,lastRes=null,rp=null,bb=null,mInfo=null,files={rpp:null,wav:null},loud={},bbDl=null;
const songMark=path.join(OUT,'.songmark');
const reaper=async cmd=>run('curl',['-s','-m','2','http://127.0.0.1:8080/_/'+cmd],4000);
function parseReaper(t){const o={tracks:[]};for(const l of t.split('\n')){const f=l.split('\t');
 if(f[0]==='NTRACK')o.nt=+f[1];else if(f[0]==='TRANSPORT'){o.ps=+f[1];o.pos=+f[2];o.beats=f[5];}
 else if(f[0]==='BEATPOS'){o.fb=+f[3];o.bpos=+f[2];}
 else if(f[0]==='TRACK'&&+f[1]>0)o.tracks.push({i:+f[1],name:f[2],flags:+f[3],peak:+f[6]});
 else if(f[0]==='TRACK'&&+f[1]===0)o.master=+f[6];}
 if(o.ps&&o.pos>1&&o.fb)o.bpm=Math.round(o.fb/o.bpos*600)/10;return o;}
let fileTick=0;
async function reaperState(){const t=await reaper('NTRACK;TRANSPORT;BEATPOS;TRACK');const o=parseReaper(t);
 for(const tr of o.tracks)if(tr.peak>-500)loud[tr.i]=(loud[tr.i]??0)+1;if(o.master>-500)loud.m=(loud.m??0)+1;o.loud=loud;
 const w=await aosa('set AppleScript\'s text item delimiters to "||"\ntell application "System Events" to tell process "REAPER" to set n to name of every window\nreturn n as text');o.wins=w?w.split('||').map(s=>s.trim()).filter(Boolean):[];
 if(fileTick++%3===0){const f=await run('/bin/bash',['-c',`find ~/Documents ~/Desktop ~/Music -maxdepth 5 -newer "${songMark}" -type f \\( -iname '*.rpp' -o -iname '*.wav' \\) 2>/dev/null; true`]);for(const x of f.split('\n').filter(Boolean)){if(/\.rpp$/i.test(x))files.rpp=x;else files.wav=x;}}
 o.files=files;return o;}
const BBJS=`(()=>{const SW=screen.width,SH=screen.height,top=window.screenY+(window.outerHeight-window.innerHeight),left=window.screenX;
 const fr=r=>r&&r.width>0?[(left+r.x)/SW,(top+r.y)/SH,r.width/SW,r.height/SH].map(v=>Math.round(v*1e4)/1e4):null;
 const vis=e=>e&&e.offsetParent!==null&&e.getBoundingClientRect().width>0;
 const svg=[...document.querySelectorAll('svg')].find(s=>/pan-y/.test(s.getAttribute('style')||'')&&s.getBoundingClientRect().height>80);
 const inner=svg?[...svg.querySelectorAll('svg')]:[];const nc=inner.sort((a,b)=>b.querySelectorAll('path').length-a.querySelectorAll('path').length)[0];
 const paths=nc?[...nc.querySelectorAll('path')]:[];const gw=svg?svg.getBoundingClientRect().width:1;
 const row=[...document.querySelectorAll('.selectRow')].find(r=>/Tempo/.test(r.textContent));const tempo=row?.querySelector('input[type=number]');
 const play=document.querySelector('button.playButton'),pause=document.querySelector('button.pauseButton');
 const pc=document.querySelector('.promptContainer');const prompt=!!pc&&pc.style.display!=='none';
 const exp=[...document.querySelectorAll('.promptContainer button')].filter(vis).map(b=>({t:b.textContent.trim(),r:fr(b.getBoundingClientRect())}));
 let blank=null;for(const [x,y] of [[0.5,0.02],[0.3,0.02],[0.7,0.02],[0.9,0.5],[0.02,0.98]]){const e=document.elementFromPoint(innerWidth*x,innerHeight*y);if(e&&!e.closest('button,input,select,svg,a,canvas')){blank=fr({x:innerWidth*x-1,y:innerHeight*y-1,width:2,height:2});break;}}
 return {ok:!!svg,grid:fr(svg?.getBoundingClientRect()),notes:paths.length,noteBeats:paths.length?Math.round(paths[0].getBBox().width/(gw/8)*100)/100:null,
  tempo:tempo?{r:fr(tempo.getBoundingClientRect()),v:tempo.value}:null,play:vis(play)?fr(play.getBoundingClientRect()):null,pause:vis(pause)?fr(pause.getBoundingClientRect()):null,
  playing:vis(pause),prompt,exp,blank,hash:location.hash.length,focus:document.activeElement?.tagName,win:[window.screenX,window.screenY,outerWidth,outerHeight,innerWidth,innerHeight]};})()`;
let bev=async()=>null;
async function sendState(){if(!['M','B','C','A'].includes(phase))return;stateN++;const s={type:'qa-state',n:stateN,ph:phase,res:lastRes,front:await aosa('tell application "System Events" to get name of first process whose frontmost is true'),scr:SCREEN};
 if(phase==='B'){s.rp=rp=await reaperState();if(s.front!=='REAPER'){try{s.pick=JSON.parse(await run('python3',[path.join(here,'probe-daw/pick.py'),'REAPER'],5000)||'null');}catch{}}}
 if(phase==='C'){bb=await bev(BBJS);s.bb=bb?{...bb,dl:bbDl}:null;}
 if(phase==='M')s.m=mInfo;
 let j=JSON.stringify(s);if(j.length>3900){if(s.rp){s.rp.wins=s.rp.wins.slice(0,5).map(x=>x.slice(0,50));s.rp.tracks=s.rp.tracks.slice(0,4);}if(s.bb)s.bb.exp=s.bb.exp?.slice(0,3);if(s.res&&JSON.stringify(s).length>3900)s.res={rid:s.res.rid,what:s.res.what,data:JSON.parse(JSON.stringify(s.res.data??null)?.slice?.(0,0)||'null'),cut:1};j=JSON.stringify(s);}
 if(j.length>4000){say('state too long',j.length);return;}
 const ok=await ev(`__qa.send(${j})`);if(stateN%40===1)say('state',stateN,ok,j.slice(0,300));}
(async()=>{for(;;){try{await sendState();}catch(e){say('state error',e.message);}await wait(phase==='A'||phase==='wait'?2500:700);}})();
// ---- requests from the teacher ----
async function axList(proc,win){const r=await aosa(`tell application "System Events" to tell process "${proc}"
 set w to first window whose name contains "${win}"
 set out to ""
 repeat with e in (entire contents of w)
  try
   set r to role of e
   if r is in {"AXTextField","AXButton","AXCheckBox","AXPopUpButton","AXComboBox"} then
    set p to position of e
    set s to size of e
    set v to ""
    try
     set v to (value of e) as text
    end try
    set n to ""
    try
     set n to (name of e) as text
    end try
    set out to out & r & "|" & n & "|" & v & "|" & (item 1 of p) & "|" & (item 2 of p) & "|" & (item 1 of s) & "|" & (item 2 of s) & linefeed
   end if
  end try
 end repeat
 return out
end tell`);
 return r.split('\n').filter(Boolean).map(l=>{const f=l.split('|');const [x,y,w,h]=f.slice(3,7).map(Number);return{r:f[0].replace('AX',''),n:f[1].slice(0,30),v:f[2].slice(0,30),f:[(x+w/2)/SCREEN.w,(y+h/2)/SCREEN.h].map(v=>Math.round(v*1e4)/1e4)};}).slice(0,24);}
async function bpm(){let o=parseReaper(await reaper('TRANSPORT;BEATPOS'));if(o.bpm)return{bpm:o.bpm,how:'playing'};
 o=parseReaper(await reaper('SET/POS/6;TRANSPORT;BEATPOS'));let v=o.fb&&o.bpos?Math.round(o.fb/o.bpos*600)/10:null;
 if(!v&&o.beats){const [m,b,fr]=o.beats.split('.').map(Number);v=Math.round(((m-1)*4+(b-1)+fr/100)/o.pos*600)/10;}
 await reaper('SET/POS/0');return{bpm:v,how:'cursor 6 s',beats:o.beats,fb:o.fb};}
async function handle(m){const [t,v]=m;
 if(v.type==='qa-phase'){say('qa-phase',v.p);wantPhase=v.p;return;}
 if(v.type==='qa-mark'){QA.marks.push([t,v.name]);return;}
 if(v.type==='qa-req'){if(lastRes?.rid===v.rid){await sendState();return;}let data=null;try{
  if(v.what==='bpm')data=await bpm();
  else if(v.what==='ax')data=await axList(v.proc||'REAPER',v.win);
  else if(v.what==='animate'){if(target){process.kill(target.pid,'SIGUSR1');data={ok:true};}else data={ok:false};}
  else if(v.what==='bb')data=await bev(BBJS);
  else if(v.what==='win'){const o=(await aosa(`tell application "System Events" to tell process "${v.proc||'REAPER'}" to get {position, size} of (first window whose name contains "${v.win}")`)).split(/,\s*/).map(Number);data=o.length===4?{title:[(o[0]+o[2]/2)/SCREEN.w,(o[1]+8)/SCREEN.h],box:[o[0]/SCREEN.w,o[1]/SCREEN.h,o[2]/SCREEN.w,o[3]/SCREEN.h]}:null;}
  else if(v.what==='front-target'){osa('tell application "System Events" to set frontmost of process "target-log" to true');data={front:front()};}
 }catch(e){data={err:e.message};}lastRes={rid:v.rid,what:v.what,data};say('req',v.what,v.rid,JSON.stringify(data).slice(0,400));await sendState();}}
let wantPhase=null;
(async()=>{for(;;){const m=inbox.shift();if(m)await handle(m).catch(e=>say('handle',e.message));else await wait(150);}})();
// ===== A: words typed by the teacher drive share/lock (as before) =====
let shareStop=0;
async function phaseA(){
 phase='A';await phaseMark('A');
 const tH=await waitWord('hallo',0,25*60000);if(!tH){result('A1-tippen','nicht prüfbar','kein „hallo“ angekommen');return;}
 const L=lines(),clicks=L.filter(x=>/ down Left /.test(x)&&+x.split(' ')[0]<tH);result('A1-klicks',clicks.length>=4?'bestanden':'nicht bestanden',clicks.length+' Klicks: '+clicks.map(x=>x.split(' ').slice(3,5).join('/')).join(' '));
 result('A1-tippen','bestanden','„hallo“ angekommen');
 await wait(12000);const K=typed().filter(x=>x.t>=tH);
 const esc=K.find(x=>x.code===53&&plain(x)),ct=K.find(x=>x.code===17&&(x.mods&0x100000)),cw=K.find(x=>x.code===13&&(x.mods&0x100000));
 const eq=lines().filter(x=>/ keyequiv /.test(x)&&+x.split(' ')[0]>=tH);
 result('A1-escape',esc?'bestanden':'nicht bestanden');result('A1-cmdT',ct||eq.some(x=>/keyequiv 17 /.test(x))?'bestanden':'nicht bestanden',eq.map(x=>x.split(' ').slice(1).join(' ')).join(' | '));result('A1-cmdW',cw||eq.some(x=>/keyequiv 13 /.test(x))?'bestanden':'nicht bestanden');
 const tI=await waitWord('idle',tH,4*60000);result('A2-60s-ohne-eingabe',tI?'bestanden':'nicht bestanden',tI?`„idle“ ${Math.round(tI-tH)} s nach „hallo“ angekommen`:'„idle“ nicht angekommen');
 const tS=await waitWord('share',tH,3*60000);if(!tS){result('A3-freigabe-neu','nicht prüfbar','kein „share“');return;}
 say('SHARE: student ends sharing',await ev(GDIAG));await ev("(()=>{const b=document.getElementById('screen');if(/beenden/i.test(b.textContent))b.click();})()");shareStop=Date.now()/1000;await wait(6000);say('after end',await ev(GDIAG),windows());
 await wait(6000);await ev("document.getElementById('screen').click()");await wait(2500);
 for(let i=0;i<3;i++){say('pick',await ev("(()=>{const t=[...document.querySelectorAll('.call-source-menu .call-menu-item')].find(n=>/Entire screen|Ganzer Bildschirm|Bildschirm/i.test(n.textContent)&&n.ariaChecked!=='true');t?.click();return t?.textContent??'none'})()"));await wait(4000);if(await ev("/beenden/i.test(document.getElementById('screen').textContent)"))break;}
 say('SHARE: shared again',await ev(GDIAG),windows());osa('tell application "System Events" to set frontmost of process "target-log" to true');
 const tW=await waitWord('weiter',tS,4*60000);result('A3-freigabe-neu',tW?'bestanden':'nicht bestanden',tW?`„weiter“ ${Math.round(tW-shareStop)} s nach Freigabe-Ende angekommen (Grants bisher ${grants})`:'„weiter“ nicht angekommen');
 const tL=await waitWord('lock',tW??tS,4*60000);if(!tL){result('A4-sperren','nicht prüfbar','kein „lock“');return;}
 await wait(2000);say('LOCK before',lockState());QA.marks.push([await pageNow(),'lock']);osa('tell application "System Events" to keystroke "q" using {control down, command down}');await wait(4000);const lk=isLocked();say('LOCK after Ctrl+Cmd+Q',lockState());
 if(!lk){result('A4-sperren','nicht prüfbar','Bildschirm ließ sich nicht sperren');}
 {const z=Date.now()+30000;while(Date.now()<z){await wait(5000);say('locked phase',lockState(),await ev(GDIAG));}}
 let un=false;if(lk&&process.env.UNLOCK_PW){for(let i=0;i<3&&!un;i++){say('unlock',sh('bash',[path.join(here,'probe-daw/unlock.sh')],30000));await wait(7000);un=!isLocked();say('UNLOCK by student password, try',i+1,un,lockState());}}
 QA.marks.push([await pageNow(),'unlock']);
 const tUn=Date.now()/1000;const zu=word('zu',tL);say('typed while locked arrived?',!!zu);
 const tO=await waitWord('offen',tUn-1,4*60000);
 if(lk&&un)result('A4-sperren',tO?'bestanden':'nicht bestanden',`gesperrt (CGSession locked) ~35 s, entsperrt per Passwort; „offen“ ${tO?Math.round(tO-tUn)+' s nach dem Entsperren angekommen':'nicht angekommen'}; während der Sperre getipptes „zu“ ${zu?'kam an':'kam nicht an'}; Grants ${grants}`);
 else if(lk)result('A4-sperren','nicht prüfbar','gesperrt, aber Entsperren gelang nicht');
}
// ===== M: measurement (target window in front, colour flips on input; teacher measures) =====
async function phaseM(){
 phase='M';await phaseMark('M');mInfo={ready:false};
 if(!target)startTarget();await wait(1500);osa('tell application "System Events" to set frontmost of process "target-log" to true');await wait(800);
 mInfo={ready:targetFront(),front:front()};say('M ready',JSON.stringify(mInfo));
 // On a fresh runner (teil=messung) the window can come up after the first check: keep the answer current.
 while(wantPhase==='M'){await wait(500);const f=targetFront();if(f&&!mInfo.ready){mInfo={ready:true,front:front()};say('M ready',JSON.stringify(mInfo));}if(!f){osa('tell application "System Events" to set frontmost of process "target-log" to true');}}
 // guest side of the move test: page arrivals and OS moves between the teacher's marks
 const mk=n=>QA.marks.find(m=>m[1]===n)?.[0];const t1=mk('moves-start'),t2=mk('moves-end');
 if(t1&&t2){const pg=[...QA.rx.filter(r=>r[0]>=t1&&r[0]<=t2&&r[4]==='move').map(r=>r[0]),...QA.mvr.filter(t=>t>=t1&&t<=t2)].sort((a,b)=>a-b);const os=allLines().filter(l=>/ move /.test(l)).map(l=>+l.split(' ')[0]).filter(t=>t>=epochOf(t1)&&t<=epochOf(t2)+0.5);
  const gaps=a=>a.slice(1).map((x,i)=>x-a[i]).sort((a,b)=>a-b);const q=(a,p)=>a.length?Math.round(a[Math.min(a.length-1,Math.floor(p*a.length))]):null;
  const gp=gaps(pg),go=gaps(os.map(t=>t*1000));result('M-mauszeiger-schueler',`${pg.length} in der Seite, ${os.length} im System`,`Abstand Seite Median ${q(gp,.5)} ms, P95 ${q(gp,.95)} ms, max ${q(gp,1)} ms; System Median ${q(go,.5)} ms, max ${q(go,1)} ms`,{page:pg.length,os:os.length,gapPage:[q(gp,.5),q(gp,.95),q(gp,1)],gapOs:[q(go,.5),q(go,.95),q(go,1)]});}
 else result('M-mauszeiger-schueler','nicht prüfbar','keine Marken vom Lehrer');
 saveQA();
}
// ===== B: REAPER song, every step confirmed by the teacher through qa-state =====
async function phaseB(){
 fs.writeFileSync(songMark,'');say('SONG: student closes the target window, REAPER in front');stopTarget();await wait(1500);
 try{execFileSync('open',['-a','/Applications/REAPER.app'],{timeout:10000});}catch(e){say('open REAPER',e.message);}
 await wait(1500);phase='B';await phaseMark('B');let last='';
 while(wantPhase==='B'){await wait(2000);const s=`NTRACK ${rp?.nt} play ${rp?.ps} pos ${rp?.pos?.toFixed?.(1)} | wins ${rp?.wins?.join(' / ')} | files ${JSON.stringify(files)} | loud ${JSON.stringify(loud)}`;if(s!==last){say('REAPER',s.slice(0,500));last=s;}}
 await wait(3000);await reaperState();
 const rpp=files.rpp,wav=files.wav;say('RPP',rpp,'| RENDER',wav);
 for(const f of [rpp,wav].filter(Boolean))try{fs.copyFileSync(f,path.join(OUT,path.basename(f)));}catch(e){say('copy',e.message);}
 const lvl=wav?wavLevel(wav):null;
 if(rpp){const t=fs.readFileSync(rpp,'utf8');const tempo=+((t.match(/\n\s*TEMPO (\S+)/)||[])[1]),tracks=(t.match(/<TRACK/g)||[]).length,synth=(t.match(/reasynth/gi)||[]).length,notes=(t.match(/\n\s*[Ee] \d+ 9\d /g)||[]).length,items=(t.match(/<ITEM/g)||[]).length;
  const ok=notes>0&&synth>0&&tracks>=2&&Math.abs(tempo-100)<0.5&&lvl&&lvl.peak>-60;
  result('B-song',ok?'bestanden':'teilweise',`rpp: Tempo ${tempo}, Spuren ${tracks}, ReaSynth ${synth}, Items ${items}, Note-ons ${notes}; Render: ${wav?path.basename(wav)+` ${lvl?.sec} s, Spitze ${lvl?.peak} dBFS, RMS ${lvl?.rms} dBFS`:'keins'}`,{tempo,tracks,synth,items,notes,render:lvl});}
 else result('B-song','nicht bestanden','kein gespeichertes .rpp gefunden; '+JSON.stringify(rp??{}).slice(0,300));
}
function wavLevel(f){const t=path.join(OUT,'.lvl.wav');const r=sh('afconvert',['-f','WAVE','-d','LEI16',f,t],30000);if(r.startsWith('ERR'))return{err:r};
 const py=`import wave,array,math,sys\nw=wave.open(sys.argv[1]);n=w.getnframes();a=array.array('h',w.readframes(n));pk=max((abs(x) for x in a),default=0);rms=math.sqrt(sum(x*x for x in a)/max(1,len(a)));\nprint(round(n/w.getframerate(),2),round(20*math.log10(max(pk,1)/32768),1),round(20*math.log10(max(rms,1)/32768),1),w.getnchannels())`;
 const o=sh('python3',['-I','-c',py,t],60000).split(' ');try{fs.unlinkSync(t);}catch{}return o.length>=3?{sec:+o[0],peak:+o[1],rms:+o[2],ch:+o[3]}:{err:o.join(' ')};}
// ===== C: BeepBox in Chrome (kiosk); the teacher clicks DOM points the student reports =====
async function phaseC(){
 const prof=path.join(process.env.RUNNER_TEMP??'/tmp','bb');say('BEEPBOX: student opens beepbox.co in Chrome (kiosk)');
 const dlDir=path.join(process.env.HOME,'Downloads');const before=new Set(fs.existsSync(dlDir)?fs.readdirSync(dlDir):[]);
 const ch=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--kiosk','--no-first-run','--no-default-browser-check','--user-data-dir='+prof,'--remote-debugging-port=9555','--autoplay-policy=no-user-gesture-required','https://www.beepbox.co/'],{stdio:'ignore'});
 let bbp=null;for(let i=0;i<30&&!bbp;i++){await wait(1000);try{bbp=(await(await fetch('http://127.0.0.1:9555/json/list')).json()).find(p=>p.type==='page'&&/beepbox/.test(p.url));}catch{}}
 if(bbp){const w=new WebSocket(bbp.webSocketDebuggerUrl);await new Promise(r=>w.onopen=r);let n=0;const pd=new Map();w.onmessage=m=>{const d=JSON.parse(m.data);pd.get(d.id)?.(d.result);pd.delete(d.id);};
  bev=e=>new Promise(r=>{const k=++n;pd.set(k,v=>r(v?.result?.value));setTimeout(()=>{if(pd.has(k)){pd.delete(k);r(null);}},5000);w.send(JSON.stringify({id:k,method:'Runtime.evaluate',params:{expression:e,returnByValue:true}}));});}
 else say('beepbox cdp not reachable');
 for(let i=0;i<20;i++){await wait(1000);const g=await bev(BBJS);if(g?.ok){say('BEEPBOX layout',JSON.stringify(g));break;}}
 osa('tell application "Google Chrome" to activate');const h0=await bev('location.hash');phase='C';await phaseMark('C');
 while(wantPhase==='C'){await wait(1000);const now=fs.existsSync(dlDir)?fs.readdirSync(dlDir).filter(f=>!before.has(f)&&!/\.crdownload$/.test(f)):[];if(now.length)bbDl=now;}
 await wait(3000);const g=await bev(BBJS);const h1=await bev('location.hash');
 const dl=(fs.existsSync(dlDir)?fs.readdirSync(dlDir):[]).filter(f=>!before.has(f)&&!/\.crdownload$/.test(f));say('BEEPBOX downloads',dl,'state',JSON.stringify(g));
 for(const f of dl)try{fs.copyFileSync(path.join(dlDir,f),path.join(OUT,'beepbox-'+f));}catch{}
 try{fs.writeFileSync(path.join(OUT,'beepbox-song-url.txt'),'https://www.beepbox.co/'+(h1??''));}catch{}
 const wav=dl.find(f=>/\.wav$/i.test(f)),lvl=wav?wavLevel(path.join(dlDir,wav)):null;
 result('C-beepbox',h1&&h1!==h0&&g?.notes>0?(wav?'bestanden':'teilweise'):'nicht bestanden',`Noten ${g?.notes??'?'} (SVG-Pfade), Tempo ${g?.tempo?.v??'?'}, Song-URL ${h1&&h1!==h0?'durch Fernsteuerung geändert':'unverändert'}; Export: ${dl.join(', ')||'keiner'}${lvl?` (${lvl.sec} s, Spitze ${lvl.peak} dBFS)`:''}`,{notes:g?.notes,tempo:g?.tempo?.v,dl,render:lvl});
 try{execFileSync('screencapture',['-x',path.join(OUT,'beepbox-end.png')]);}catch{}ch.kill();phase='wait';
}
if(TEIL==='alle')await phaseA().catch(e=>say('phaseA error',e.message));
phase='wait';
for(;;){if(!wantPhase){await wait(300);continue;}const p=wantPhase;
 if(p==='M')await phaseM().catch(e=>say('phaseM error',e.message));
 else if(p==='B')await phaseB().catch(e=>say('phaseB error',e.message));
 else if(p==='C')await phaseC().catch(e=>say('phaseC error',e.message));
 else if(p==='done')break;
 if(wantPhase===p)wantPhase=null;}
await phaseMark('ende');result('produkt-zaehler-schueler',QA.ctrlStats.some(x=>x[2])?'vorhanden':'fehlt (null)','connectDesktop.controlStats() je Phase',QA.ctrlStats);await wait(3000);finish();
function finish(){say('FINAL',JSON.stringify(R));
 // all target-window logs as one input.log (phase parts in order)
 QA.input=allLines();try{fs.writeFileSync(path.join(OUT,'input.log'),QA.input.join('\n')+'\n');for(let i=1;i<=QA.targets.length;i++)fs.rmSync(log+'.part'+i,{force:true});}catch{}
 saveQA();clearInterval(consent);stopTarget();app.kill();setTimeout(()=>process.exit(0),1500);}
