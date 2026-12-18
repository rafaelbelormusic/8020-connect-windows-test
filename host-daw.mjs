// Probe teacher: the real Connect app (as on Rafael's Mac), driven over CDP for reading state, while every key
// and the test clicks are real HID events (probe-daw/hidkey) into the app window. node host-daw.mjs <room> <dir>
import {trace} from './trace.mjs';import {qaHooks} from './probe-daw/qa-hooks.mjs';import * as M from './probe-daw/metrics.mjs';
import {spawn,execFileSync} from 'node:child_process';import fs from 'node:fs';import path from 'node:path';
const room=process.argv[2],S=path.resolve(process.argv[3]),B=process.env.BASE||'https://connect.8020musicschool.com',port=9421,APP=process.env.HOST_APP,HID=path.resolve('hidkey');
const wait=ms=>new Promise(r=>setTimeout(r,ms)),say=(...a)=>console.log('QA',new Date().toISOString().slice(11,19),...a);
const R={};const result=(k,v,why,data)=>{R[k]={v,why,...(data?{data}:{})};say('RESULT',k,v,why??'');fs.writeFileSync(path.join(S,'host-results.json'),JSON.stringify(R,null,1));};
const osa=src=>{try{return execFileSync('osascript',['-e',src],{encoding:'utf8',timeout:20000}).trim();}catch(e){return 'OSAERR '+String(e.stderr??e.message).slice(0,160);}};
let hidOk=true;const hid=(...t)=>{if(!hidOk)return osaKeys(t);try{execFileSync(HID,t.map(String),{timeout:120000});}catch(e){say('hidkey error',String(e.stderr??e.message).slice(0,200));}};
const MOD={cmd:'command down',shift:'shift down',alt:'option down',ctrl:'control down'};
const osaKeys=t=>{for(const x of t){const p=x.split(':');if(p[0]==='w')execFileSync('sleep',[String(+p[1]/1000)]);else if(p[0]==='p'){const m=(p[2]||'').split('+').filter(Boolean).map(v=>MOD[v]);osa(`tell application "System Events" to key code ${p[1]}${m.length?' using {'+m.join(', ')+'}':''}`);}else if(p[0]==='c')say('no OS click without hidkey');}};
const KC={a:0,s:1,d:2,f:3,h:4,g:5,z:6,x:7,c:8,v:9,b:11,q:12,w:13,e:14,r:15,y:16,t:17,'1':18,'2':19,'3':20,'4':21,'6':22,'5':23,'9':25,'7':26,'8':28,'0':29,o:31,u:32,i:34,p:35,l:37,j:38,k:40,n:45,m:46,' ':49,'.':47,',':43,'/':44,'-':27};
const type=(s,gap=90)=>hid(...[...s].flatMap(ch=>['p:'+KC[ch],'w:'+gap]));
const key=(code,mods='',hold=60)=>hid(`p:${code}:${mods}:${hold}`);
const TEIL=process.env.TEIL||'alle';
const k=spawn(APP,['--remote-debugging-port='+port,'--use-fake-device-for-media-stream'],{stdio:'ignore'});
let snapshot=async()=>{};const bye=async c=>{say('FINAL',JSON.stringify(R));try{await snapshot(true);}catch(e){say('snapshot',e.message);}k.kill();process.exit(c);};process.on('uncaughtException',e=>{say('EXC',e.message);void bye(1);});process.on('unhandledRejection',e=>{say('REJ',e?.message);void bye(1);});setTimeout(()=>{say("TIMEOUT");bye(1);},+(process.env.HOST_MIN||80)*60000);
for(let i=0;i<30;i++){await wait(1000);try{await fetch(`http://127.0.0.1:${port}/json/version`);break;}catch{}}
await wait(10000);osa('tell application "System Events" to tell process "8020 Connect" to repeat with w in windows\ntry\nclick button "Cancel" of sheet 1 of w\nend try\nend repeat');
for(let i=0;i<60;i++){try{if((await(await fetch(`http://127.0.0.1:${port}/json/list`)).json()).some(p=>p.type==='page'&&p.url.startsWith(B)))break;}catch{}await wait(1000);}
const targets=async()=>JSON.stringify((await(await fetch(`http://127.0.0.1:${port}/json/list`)).json()).map(p=>p.type+':'+p.url.slice(0,50)));
const t=(await(await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(p=>p.type==='page'&&p.url.startsWith(B)),ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let id=0;const pend=new Map();
ws.onmessage=m=>{const d=JSON.parse(m.data);if(pend.has(d.id)){pend.get(d.id)(d.result);pend.delete(d.id);}if(d.method==='Runtime.exceptionThrown')say('EXC',d.params.exceptionDetails.exception?.description?.slice(0,300));if(d.method==='Page.frameNavigated'&&!d.params.frame.parentId)say('PAGE NAVIGATED (reload?)',d.params.frame.url.slice(0,80));};
ws.onclose=()=>{say('TEACHER PAGE CLOSED (window closed or reloaded?)');result('lehrer-fenster','nicht bestanden','Seite/Fenster der Lehrer-App geschlossen');bye(1);};
const call=(method,params={})=>new Promise(r=>{const n=++id;pend.set(n,r);setTimeout(()=>{if(pend.has(n)){pend.delete(n);r({});}},15000);ws.send(JSON.stringify({id:n,method,params}));});await call('Page.enable');await call('Runtime.enable');
const ev=async e=>{const r=await call('Runtime.evaluate',{expression:e,awaitPromise:true,returnByValue:true,userGesture:true});return r.result?.value??r.exceptionDetails?.exception?.description;};
const until=async(e,l,ms=60000)=>{const z=Date.now()+ms;for(;;){const v=await ev(e);if(v)return v;if(Date.now()>z){say('FAIL',l,await ev("document.body.innerText.slice(0,400)"));return null;}await wait(400);}};
const mouse=(type,[x,y],extra={})=>call('Input.dispatchMouseEvent',{type,x,y,button:type==='mouseMoved'?'none':'left',clickCount:1,...extra});
for(const src of [trace,qaHooks]){await call('Page.addScriptToEvaluateOnNewDocument',{source:src});await call('Runtime.evaluate',{expression:src});}say('qa hooks',await ev("typeof window.__qa+' '+typeof window.__e"));await until("!!document.getElementById('room-form')?.onsubmit",'load');await wait(2500);
for(let i=0;i<6&&!await ev("document.body.classList.contains('in-call')");i++){await ev(`(()=>{for(const [k,v] of [['name','QA-Lehrer'],['room','${room}']]){const n=document.getElementById(k);n.value=v;n.dispatchEvent(new Event('input',{bubbles:true}));}const u=document.getElementById('use-password');if(u?.checked)u.click();document.getElementById('enter-room').click();})()`);await wait(12000);}
if(!await until("document.body.classList.contains('in-call')",'host in call'))bye(1);
say('close permissions window',osa('tell application "System Events" to tell process "8020 Connect"\ntry\nclick (first button of (first window whose name contains "Berechtigungen") whose subrole is "AXCloseButton")\nreturn "closed"\non error e\nreturn e\nend try\nend tell'));say('host in call',await targets());
const admit=setInterval(()=>ev("document.getElementById('admit-all')?.click(),fetch('/api/admit',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+JSON.parse(sessionStorage.getItem('8020-session')).token},body:JSON.stringify({all:true})}).then(r=>r.status)"),3000);
const GC="(()=>{const me=document.getElementById('local-camera')?.dataset.member;return[...document.querySelectorAll('.video-card')].filter(c=>c.isConnected&&!c.hidden&&!c.id.startsWith('local')&&c.dataset.member&&c.dataset.member!==me)})()";
const V="document.querySelector('.video-card:not([id^=local]) > .screen-control-button')";
const MENU=go=>`(async()=>{const cards=${GC};for(const c of cards){const find=()=>[...c.querySelectorAll('.participant-video-controls button')].find(b=>/anfragen|angefragt/.test(b.ariaLabel||b.textContent||''));if(!c.classList.contains('controls-visible')){c.click();await new Promise(r=>setTimeout(r,700));}const b=find();if(b){const l=b.ariaLabel||b.textContent;if(b.disabled)return 'menu disabled '+l;${go?"b.click();return 'menu clicked '+l;":"return 'menu '+l;"}}}return 'menu none: '+cards.map(c=>c.id.slice(0,40)+' ['+[...c.querySelectorAll('.participant-video-controls button')].map(b=>b.ariaLabel).join(',')+']').join(' ; ');})()`;
const status=()=>ev("document.getElementById('control-status')?.textContent");const on="!!document.querySelector('video.controlled-screen')";
const DIAG=async()=>`on=${await ev(on)} status=${await status()} notice=${await ev("document.querySelector('#notice')?.textContent?.slice(0,140)")} tile=${await ev(`${V}?.ariaLabel??''`)}`;
{const z=Date.now()+25*60000;let n=0;while(!await ev(`${GC}.length>0`)){if(Date.now()>z){say('FAIL no guest');bye(1);}if(n++%60===0)say('waiting for guest');await wait(500);}}
say('guest present');{const z=Date.now()+5*60000;let last='';for(;;){const p=await ev(`${V}?.ariaLabel??''`)||await ev(MENU(false));if(p!==last){say('offer',p);last=p;}if(/anfragen/.test(p))break;if(Date.now()>z){say('FAIL no control offered');bye(1);}await wait(2000);}}
clearInterval(admit);await wait(5000);
// the real request button (tile „Steuerung anfragen“) or the menu entry „Bildschirmsteuerung anfragen“
const request=async()=>{const c=JSON.parse(await ev(`JSON.stringify((()=>{const b=${V};if(!b)return null;const r=b.getBoundingClientRect();return r.width>0?[r.x+r.width/2,r.y+r.height/2,b.ariaLabel]:null})())`));if(c){await mouse('mousePressed',c);await mouse('mouseReleased',c);say('pressed tile button',c[2]);}else say('request via menu',await ev(MENU(true)));};
const getControl=async(label)=>{for(let i=0;i<5;i++){if(await ev(on))return true;await request();const z=Date.now()+25000;while(Date.now()<z&&!await ev(on))await wait(500);}const ok=await ev(on);say(label,ok?'granted':'NOT granted',await DIAG());return ok;};
// screen point of a fraction of the guest picture, for real OS clicks
const box=async()=>JSON.parse(await ev("JSON.stringify((()=>{const v=document.querySelector('video.controlled-screen');if(!v)return null;const r=v.getBoundingClientRect(),s=Math.min(r.width/v.videoWidth,r.height/v.videoHeight),w=v.videoWidth*s,h=v.videoHeight*s,top=window.screenY+(window.outerHeight-window.innerHeight);return{x:window.screenX+r.x+(r.width-w)/2,y:top+r.y+(r.height-h)/2,w,h,vw:v.videoWidth,vh:v.videoHeight}})())"));
const raise=async()=>{osa('tell application "8020 Connect" to activate');await wait(500);osa('tell application "System Events" to tell process "8020 Connect"\nset frontmost to true\ntry\nperform action "AXRaise" of (first window whose name is "80/20 Connect")\nend try\nend tell');await wait(400);await ev("document.querySelector('video.controlled-screen')?.focus()");};
// real OS click when hidkey works, else a trusted renderer click (CDP) at the same picture point
const click=async(fx,fy)=>{const b=await box();if(!b)return say('no picture to click');
 if(hidOk){const x=Math.round(b.x+b.w*fx),y=Math.round(b.y+b.h*fy);hid(`c:${x}:${y}`);return [x,y];}
 const top=await ev('window.screenY+(window.outerHeight-window.innerHeight)'),left=await ev('window.screenX');const p=[b.x-left+b.w*fx,b.y-top+b.h*fy];
 await mouse('mouseMoved',p);await wait(60);await mouse('mousePressed',p);await wait(70);await mouse('mouseReleased',p);return p.map(Math.round);};
const front=()=>osa('tell application "System Events" to get {name of first process whose frontmost is true, name of every window of process "8020 Connect"}');
await ev("window.__k=[];document.addEventListener('keydown',e=>{window.__k.push([e.code,e.metaKey,e.shiftKey,e.isTrusted,(e.target.className||e.target.tagName||'').slice(0,24)]);},true);1");
await ev("window.__p=[];document.addEventListener('pointerdown',e=>window.__p.push([Math.round(e.clientX),Math.round(e.clientY),e.isTrusted,(e.target.className||e.target.tagName||'').slice(0,30)]),true);1");
{osa('tell application "8020 Connect" to activate');await wait(800);hid('p:7');await wait(800);const k=await ev('JSON.stringify(window.__k.splice(0))');say('hidkey self-check (x into the teacher page):',k);
 if(!/KeyX",false,false,true/.test(k)){say('hidkey NOT delivered: falling back to System Events keystrokes');hidOk=false;}}
// ===== A1: request, clicks, typing, Escape, Cmd+T, Cmd+W =====
// ===== A: request, clicks, typing, Escape, Cmd+T/W, idle, re-share, lock/unlock, Shift+Escape (typed words drive the student) =====
async function phaseA(){
await raise();say('picture',JSON.stringify(await box()),'front',front());
const pts=[];await click(.15,.35);await wait(600);for(const [x,y] of [[.25,.25],[.5,.4],[.75,.6],[.1,.7]]){pts.push(await click(x,y));await wait(500);}say('OS clicks at screen',JSON.stringify(pts),'teacher page saw pointerdown',await ev('JSON.stringify(window.__p.splice(0))'));
await raise();type('hallo');await wait(800);key(53);await wait(800);
const before={front:front(),targets:await targets()};
key(17,'cmd');await wait(1500);key(13,'cmd');await wait(2500);
const after={front:front(),targets:await targets(),incall:await ev("document.body.classList.contains('in-call')"),on:await ev(on)};
say('Cmd+T/W host before',JSON.stringify(before),'after',JSON.stringify(after),'page keys',await ev('JSON.stringify(window.__k.splice(0))'));
result('A1-lehrer-cmdTW',after.incall&&after.on&&before.targets===after.targets&&before.front===after.front?'bestanden':'nicht bestanden',`Lehrer-App: Fenster/Tabs vorher ${before.front} ${before.targets} nachher ${after.front} ${after.targets}, im Call ${after.incall}, Steuerung ${after.on}`);
// ===== A2: 65 s without any input =====
say('A2 idle 65 s');for(let i=0;i<13;i++){await wait(5000);if(i%4===0)say('idle',await DIAG());}
const idleOn=await ev(on);result('A2-60s-lehrer',idleOn?'bestanden':'nicht bestanden',await DIAG());await raise();type('idle');await wait(3000);
// ===== A3: the student ends sharing and shares again =====
type('share');say('A3 share typed');const t3=Date.now();let lastD='';while(Date.now()-t3<50000){const d=await DIAG();if(d!==lastD){say('A3',Math.round((Date.now()-t3)/1000)+'s',d);lastD=d;}await wait(700);}
const auto=await ev(on);say('A3 control after re-share without new request:',auto);if(!auto)await getControl('A3 re-request');
result('A3-lehrer',auto?'bestanden':'nur mit neuer Anfrage',`Steuerung nach Neu-Teilen ${auto?'lief von selbst weiter':'war beendet, neu angefragt'}: ${await DIAG()}`);
await raise();await click(.15,.35);await wait(600);type('weiter');await wait(3000);
// ===== A4: lock and unlock at the student =====
type('lock');const t4=Date.now();say('A4 lock typed');lastD='';while(Date.now()-t4<20000){const d=await DIAG();if(d!==lastD){say('A4 locked',Math.round((Date.now()-t4)/1000)+'s',d);lastD=d;}await wait(700);}
await raise();type('zu');say('A4 typed zu while locked',await DIAG());
// wait (without touching anything) until the control runs again after the student unlocked, at most 4 min
let wasOff=false,lockOn=false;while(Date.now()-t4<240000){const d=await DIAG();if(d!==lastD){say('A4',Math.round((Date.now()-t4)/1000)+'s',d);lastD=d;}const o=await ev(on);if(!o)wasOff=true;if(wasOff&&o&&Date.now()-t4>40000){lockOn=true;break;}await wait(700);}
say('A4 control after unlock without new request:',lockOn,'was paused',wasOff);if(!lockOn)await getControl('A4 re-request');
result('A4-lehrer',lockOn?'bestanden':'nur mit neuer Anfrage',await DIAG());
for(let i=0;i<8;i++){if(!await ev(on))await getControl('A4 re-request '+i);await raise();await click(.15,.35);await wait(600);type('offen');say('A4 offen',i,await DIAG());await wait(9000);}
// ===== A5: Shift+Escape ends the control =====
await raise();key(53,'shift');await wait(3000);const endOff=!await ev(on);result('A5-shift-escape',endOff?'bestanden':'nicht bestanden',await DIAG());
}
// ===== helpers for confirmed steps: gate (control running, lease fresh, no pause), student state, requests =====
const HQA={ctrlStats:[],phases:[],probes:[],moves:null,steps:[],waits:[],anim:null,window:null};
const pnow=()=>ev('Math.round(performance.now())');
const ctrlStats=async()=>ev("(async()=>{try{return typeof window.connectControlStats==='function'?JSON.parse(JSON.stringify(await window.connectControlStats())):null}catch(e){return {err:String(e).slice(0,100)}}})()");
const mark=async p=>{const t=await pnow();HQA.phases.push([t,p]);HQA.ctrlStats.push([t,p,await ctrlStats()??null]);say('PHASE',p,'connectControlStats',JSON.stringify(HQA.ctrlStats.at(-1)[2]).slice(0,300));};
snapshot=async(final)=>{const d=await ev("JSON.stringify({origin:__qa.origin,mvs:__qa.mvs,mvr:__qa.mvr,ci:__qa.ci,dom:__qa.dom,lease:__qa.lease,pause:__qa.pause,notice:__qa.notice,stats:__qa.stats})");if(!d||d[0]!=='{')return;
 const v={...JSON.parse(d),...HQA};fs.writeFileSync(path.join(S,'qa-host.json'),JSON.stringify(v));if(final)summarizeHost(v);};
setInterval(()=>snapshot(false).catch(()=>{}),20000).unref();
const GATE="(()=>{const q=__qa,n=performance.now();return{on:!!document.querySelector('video.controlled-screen'),lease:q.lease.length?Math.round(n-q.lease[q.lease.length-1]):-1,pause:q.pause.length?Math.round(n-q.pause[q.pause.length-1][0]):1e9,st:Math.round(n-q.stateAt),notice:/pausiert/.test(document.getElementById('notice')?.textContent??'')}})()";
const gate=async(label,ms=150000)=>{const t0=Date.now();let logged=Date.now();for(;;){const r=await ev(GATE);
 if(r?.on&&r.lease>=0&&r.lease<1500&&r.pause>3000&&r.st<5000){if(Date.now()-t0>1200)HQA.waits.push([label,Date.now()-t0]);return true;}
 if(r&&!r.on&&Date.now()-t0>8000)await getControl('gate '+label);
 if(Date.now()-t0>ms){say('GATE timeout',label,JSON.stringify(r));HQA.waits.push([label,Date.now()-t0,'timeout']);return false;}
 if(Date.now()-logged>10000){logged=Date.now();say('gate waits',label,JSON.stringify(r));}await wait(300);}};
const st=()=>ev('__qa.state');
const fresh=async(pred,ms=8000,minN=2)=>{const n0=(await st())?.n??0;const z=Date.now()+ms;for(;;){const s=await st();if(s&&s.n>=n0+minN){try{if(pred(s))return s;}catch{}}if(Date.now()>z)return null;await wait(300);}};
let rid=0;const qsend=o=>ev(`__qa.send(${JSON.stringify(o)})`);
const ask=async(what,extra={},ms=25000)=>{const r=++rid;let sent=await qsend({type:'qa-req',what,rid:r,...extra});const z=Date.now()+ms;let again=Date.now()+15000;
 for(;;){const s=await st();if(s?.res?.rid===r)return s.res.data;if(Date.now()>z){say('ask timeout',what,sent);return null;}if(Date.now()>again){again=Date.now()+15000;sent=await qsend({type:'qa-req',what,rid:r,...extra});}await wait(300);}};
const phaseTo=async(p,pred=()=>true,ms=120000)=>{await mark(p);const z=Date.now()+ms;let next=0;for(;;){if(Date.now()>next){next=Date.now()+8000;await qsend({type:'qa-phase',p});}const s=await st();if(s?.ph===p&&pred(s))return s;if(Date.now()>z){say('phase',p,'not confirmed',JSON.stringify(s??{}).slice(0,400));return null;}await wait(500);}};
const winOf=s=>s?.rp?.wins??[];const isMain=w=>/REAPER v\d/.test(w);const extra=s=>winOf(s).filter(w=>!isMain(w));
const waitWin=(re,ms=9000)=>fresh(s=>winOf(s).some(w=>re.test(w)),ms,1);
const summ=s=>s?.rp?`nt=${s.rp.nt} ps=${s.rp.ps} pos=${s.rp.pos} wins=${winOf(s).join(' / ').slice(0,220)} loud=${JSON.stringify(s.rp.loud)} files=${JSON.stringify(s.rp.files)} front=${s.front}`:'no state '+JSON.stringify(s??{}).slice(0,200);
const axClick=async(win,re,proc='REAPER')=>{const l=await ask('ax',{win,proc});const e=(l||[]).find(x=>(x.r==='Button'||x.r==='CheckBox')&&(re.test(x.n)||re.test(x.v)));say('ax',win,JSON.stringify(l??[]).slice(0,600),'->',e?.n);if(e){await raise();await click(e.f[0],e.f[1]);return e;}return null;};
async function clean(label){for(let i=0;i<6;i++){const s=await fresh(()=>true,6000,1);if(!s?.rp)return false;const x=extra(s);
 if(s.front!=='REAPER'){say('clean',label,'front is',s.front,'REAPER visible at',JSON.stringify(s.pick));await raise();if(s.pick){await click(s.pick[0],s.pick[1]);}else{key(48,'cmd');}await wait(1200);continue;}
 if(!x.length)return true;say('clean',label,x.join(' / '));await raise();
 if(x.some(w=>/Select files to save/i.test(w))){if(!await axClick('Select files',/save all/i))key(36);}
 else if(x.some(w=>/Virtual MIDI Keyboard/.test(w))&&x.length===1)key(11,'alt');
 else if(x.some(w=>/already exists|overwrite|replace/i.test(w)))key(36);
 else key(53);
 await wait(900);}return false;}
async function stepB(label,act,ok,{tries=3,ms=9000,pre=clean}={}){let first=null;
 for(let i=1;i<=tries;i++){if(!await gate(label))continue;const cur=await st();if(first&&ok(cur,first)){HQA.steps.push({label,try:i,ok:true,late:true});say('B step',label,'confirmed late');return cur;}
  if(pre)await pre(label);const s0=await st();first??=s0;await raise();say('B step',label,'try',i,summ(s0));const t0=Date.now();
  const note=await act(s0,i);const s=await fresh(x=>ok(x,first),ms,2);const good=!!s;HQA.steps.push({label,try:i,ok:good,ms:Date.now()-t0,note:note??''});
  say('B step',label,good?'OK':'NOT confirmed',note??'',summ(s??await st()));if(good)return s;}
 return null;}
// ===== M: measurement (round trip, input loss, pointer moves, video stats) =====
async function phaseM(){
 if(!await phaseTo('M',s=>s.m?.ready,180000)){result('M-messung','nicht prüfbar','Zielfenster beim Schüler nicht bereit');return;}
 await gate('M');await raise();const b0=await box();HQA.window=b0;say('M picture',JSON.stringify(b0));
 // a) click round trip: the teacher's own pointerdown until the colour flip shows in the received picture
 for(let i=0;i<24;i++){await gate('M-rtt');const fx=0.1+0.3*((i*7)%10)/10,fy=0.15+0.7*((i*3)%10)/10;
  await ev("window.__pr=null;__qa.probe(0.85,0.2,'click',4000).then(r=>window.__pr=r);1");await wait(150);await click(fx,fy);
  let r=null;for(let k=0;k<32&&!r;k++){await wait(150);r=await ev('window.__pr');}HQA.probes.push({kind:'klick',i,fx,fy,...(r??{err:'no result'})});await wait(350+(i%3)*200);}
 for(let i=0;i<10;i++){await gate('M-rtt-key');await raise();await ev("window.__pr=null;__qa.probe(0.85,0.2,'key',4000).then(r=>window.__pr=r);1");await wait(150);key(40);
  let r=null;for(let k=0;k<32&&!r;k++){await wait(150);r=await ev('window.__pr');}HQA.probes.push({kind:'taste',i,...(r??{err:'no result'})});await wait(400);}
 const rk=M.rttSummary(HQA.probes,'klick'),rt=M.rttSummary(HQA.probes,'taste');
 result('M-rundlauf-klick',rk.ok?`Median ${rk.medianMs} ms, P95 ${rk.p95Ms} ms`:'keine Messung',`n=${rk.ok}/${rk.n}, min ${rk.minMs}, max ${rk.maxMs}; Bild empfangen (Median) ${rk.empfangMedianMs} ms; Fehler ${rk.fehler.join(', ')}`,rk);
 result('M-rundlauf-taste',rt.ok?`Median ${rt.medianMs} ms, P95 ${rt.p95Ms} ms`:'keine Messung',`n=${rt.ok}/${rt.n}`,rt);
 // e) 200 OS pointer moves within 2 s across the picture
 {await gate('M-moves');await raise();const b=await box();await ev("window.__pm=[];document.addEventListener('pointermove',window.__pmh=e=>{if(e.target.classList?.contains('controlled-screen'))__pm.push(Math.round(e.timeStamp));},true);1");
  const t1=await pnow();await qsend({type:'qa-mark',name:'moves-start'});await wait(300);
  hid(`s:${Math.round(b.x+b.w*.15)}:${Math.round(b.y+b.h*.3)}:${Math.round(b.x+b.w*.45)}:${Math.round(b.y+b.h*.75)}:200:2000`);
  await wait(1500);await qsend({type:'qa-mark',name:'moves-end'});const t2=await pnow();
  const pm=JSON.parse(await ev("(()=>{document.removeEventListener('pointermove',window.__pmh,true);return JSON.stringify(__pm)})()"));
  const sent=(await ev('__qa.ci')).filter(c=>c[0]>=t1&&c[0]<=t2&&c[4]==='move');
  const mvs=(await ev('__qa.mvs')).filter(t=>t>=t1&&t<=t2).length;
  HQA.moves={erzeugt:200,seite:pm.length,gesendet:sent.length+mvs,gesendetControl:sent.length,gesendetMoveKanal:mvs,t1,t2,seq:sent.map(c=>c[1]+':'+c[2])};
  result('M-mauszeiger-lehrer',`200 erzeugt, ${pm.length} im Lehrerbild, ${sent.length+mvs} gesendet (control-v1 ${sent.length}, control-move ${mvs})`,'App drosselt Bewegungen auf ≥30 ms Abstand (app.js pointermove)',HQA.moves);}
 // d) video stats while the student's screen moves (animated block) and while it is still
 {const a0=await pnow();const r=await ask('animate');await wait(20000);const a1=await pnow();await ask('animate');HQA.anim=[a0,a1,!!r?.ok];await wait(8000);const s1=await pnow();
  const sa=M.statsSummary(await ev('__qa.stats'),a0,a1),ss=M.statsSummary(await ev('__qa.stats'),a1+2000,s1);
  result('M-video-bewegt',sa?`${sa.fpsMedian} fps, ${sa.aufloesung}`:'keine Werte',sa?`Jitterpuffer ${sa.jitterPufferMs} ms, Dekodieren ${sa.dekodierMsProBild} ms/Bild, Freezes ${sa.freezes} (${sa.freezeSek} s), verloren ${sa.paketeVerloren}, ${sa.kbps} kbit/s, RTT ${sa.rttMs} ms, Pfad ${sa.pfad}, Kachel ${sa.kachel}`:'',sa);
  result('M-video-ruhig',ss?`${ss.fpsMedian} fps, ${ss.aufloesung}`:'keine Werte',ss?`Jitterpuffer ${ss.jitterPufferMs} ms, Freezes ${ss.freezes}, ${ss.kbps} kbit/s`:'',ss);}
 await snapshot(false);}
// ===== B: REAPER song, every step confirmed through the student's REAPER web API =====
async function tempo(){let b=(await ask('bpm'))?.bpm;say('bpm before',b);let n=0;
 while(b&&b>100.5&&n<6){n++;if(!await gate('tempo'))break;await clean('tempo');await raise();key(44,'shift');
  if(!await waitWin(/^Actions/,6000)){say('tempo: no Actions window');HQA.steps.push({label:'Tempo -10 (Aktionsliste)',try:n,ok:false,note:'keine Aktionsliste'});continue;}
  key(0,'cmd');await wait(250);type('decrease current project tempo 10 bpm',45);await wait(1300);key(36);await wait(1500);await clean('tempo after');
  const nb=(await ask('bpm'))?.bpm;say('bpm',b,'->',nb);HQA.steps.push({label:'Tempo -10 (Aktionsliste)',try:n,ok:nb!=null&&nb<b-5,note:`${b} -> ${nb}`});if(nb!=null)b=nb;}
 for(let i=0;b&&Math.abs(b-100)>0.5&&i<3;i++){if(!await gate('tempo ps'))break;await clean('tempo ps');await raise();key(36,'alt');if(!await waitWin(/Project Settings/,6000)){HQA.steps.push({label:'Tempo (Projekteinstellungen)',try:i+1,ok:false,note:'Fenster fehlt'});continue;}
  const l=await ask('ax',{win:'Project Settings'});say('PS fields',JSON.stringify(l??[]).slice(0,900));
  const f=(l||[]).find(x=>x.r==='TextField'&&Math.abs(+x.v-b)<0.6)??(l||[]).find(x=>x.r==='TextField'&&/^\d{2,3}(\.\d+)?$/.test(x.v));
  if(f){await raise();await click(f.f[0],f.f[1]);await wait(400);key(0,'cmd');await wait(200);type('100');await wait(500);if(!await axClick('Project Settings',/^OK$/))key(36);}else key(53);
  await wait(1500);await clean('tempo ps after');b=(await ask('bpm'))?.bpm;HQA.steps.push({label:'Tempo (Projekteinstellungen)',try:i+1,ok:b!=null&&Math.abs(b-100)<0.6,note:'bpm '+b});}
 return b;}
const vkbOpen=s=>winOf(s).some(w=>/Virtual MIDI Keyboard/.test(w));
async function part(name,notes,hold){
 const add=await stepB(`${name}: Spur mit ReaSynth`,async()=>{key(44,'shift');if(!await waitWin(/^Actions/,6000))return 'keine Aktionsliste';key(0,'cmd');await wait(250);type('insert virtual instrument on new track',45);await wait(1300);key(36);
   // the first FX browser of a fresh REAPER scans the plug-ins: give it time
   if(!await waitWin(/Insert Virtual Instrument|FX Browser|Add FX/i,15000))return 'kein FX-Fenster';await wait(2500);type('reasynth',60);await wait(2500);key(36);return 'gesendet';},(s,s0)=>s.rp.nt>=(s0.rp?.nt??0)+1,{ms:15000,tries:4});
 if(!add)return false;const tr=add.rp.nt;
 const rec=await stepB(`${name}: Aufnahme (Home, Opt+B, Cmd+R)`,async()=>{const c=await st();key(115);await wait(500);if(!vkbOpen(c)){key(11,'alt');if(!await waitWin(/Virtual MIDI Keyboard/,5000))return 'keine Tastatur';}if((await st())?.rp?.ps!==5)key(15,'cmd');return 'gesendet';},
  s=>s.rp.ps===5&&vkbOpen(s),{ms:6000,pre:async l=>{const s=await st();if(s?.rp?.ps!==5)await clean(l);}});
 if(!rec)return false;
 // keyboard focus into the virtual keyboard: click its title bar (reported by the student)
 {const w=await ask('win',{win:'Virtual MIDI Keyboard'});if(w?.title){await raise();await click(w.title[0],w.title[1]);await wait(500);}}
 const l0=(await st())?.rp?.loud?.[tr]??0;await gate(name+' notes');await raise();
 hid(...[...notes].flatMap(ch=>[`p:${KC[ch]}::${hold}`,'w:90']));await wait(1500);
 const l1=(await fresh(()=>true,4000,1))?.rp?.loud?.[tr]??0;HQA.steps.push({label:`${name}: Noten gespielt`,try:1,ok:l1>l0,note:`Pegel-Proben Spur ${tr}: ${l0} -> ${l1}`});say(name,'notes loud',l0,'->',l1);
 const stop=await stepB(`${name}: Stopp (Opt+B, Leertaste)`,async()=>{const c=await st();if(vkbOpen(c)){key(11,'alt');await wait(800);}if((await st())?.rp?.ps)key(49);return 'gesendet';},s=>s.rp.ps===0,{ms:6000,pre:null});
 await clean(name+' after');return !!stop;}
async function phaseB(){
 const s=await phaseTo('B',s=>s.rp&&s.front==='REAPER',120000);if(!s){result('B-lehrer','nicht prüfbar','REAPER beim Schüler nicht bereit');return;}
 await gate('B');await clean('start');
 const bpm=await tempo();result('B-tempo',bpm!=null&&Math.abs(bpm-100)<0.6?'bestanden':'nicht bestanden',`Tempo laut REAPER-Web-API ${bpm}`);
 await part('melodie','zxcvbbnnnnbnnnnbvvvvccxxxxz',330);
 await stepB('alle Spuren entschärfen',async()=>{key(44,'shift');if(!await waitWin(/^Actions/,6000))return 'keine Aktionsliste';key(0,'cmd');await wait(250);type('unarm all tracks for recording',45);await wait(1300);key(36);await wait(800);key(53);return 'gesendet';},s=>s.rp.tracks.length>0&&s.rp.tracks.every(t=>!(t.flags&64)));
 await part('bass','zzbbvvzz',700);
 const lm=(await st())?.rp?.loud?.m??0;
 await stepB('Song abspielen (Home, Leertaste)',async()=>{key(115);await wait(400);key(49);return 'gesendet';},s=>s.rp.ps===1,{ms:5000});await wait(10000);
 const lm2=(await fresh(()=>true,4000,1))?.rp?.loud?.m??0;HQA.steps.push({label:'Song hörbar (Master-Pegel)',try:1,ok:lm2>lm,note:`${lm} -> ${lm2}`});
 await stepB('Stopp',async()=>{if((await st())?.rp?.ps)key(49);return 'gesendet';},s=>s.rp.ps===0,{ms:5000,pre:null});
 await stepB('Speichern als probesong (Cmd+S)',async()=>{key(1,'cmd');const w=await waitWin(/Save Project|Save As|Save/i,6000);if(w&&extra(w).some(x=>/Save/i.test(x))){key(0,'cmd');await wait(200);type('probesong');await wait(600);key(36);await wait(1500);
   const o=await st();if(extra(o).some(x=>/exists|overwrite|replace/i.test(x)))key(36);return 'Dialog';}return 'kein Dialog';},s=>!!s.rp.files?.rpp&&winOf(s).some(w=>/^probesong/i.test(w)),{ms:12000});
 await stepB('Rendern (Cmd+Opt+R, Return)',async()=>{key(15,'cmd+alt');if(!await waitWin(/Render to File/i,7000))return 'kein Renderfenster';await wait(800);key(36);return 'gesendet';},s=>!!s.rp.files?.wav,{ms:45000});
 await wait(2000);await clean('end');
 const ok=HQA.steps.filter(x=>x.ok).length;result('B-lehrer',(await ev(on))?'Ablauf gesendet':'Steuerung verloren',`${ok} bestätigte Schritte; `+HQA.steps.map(x=>`${x.label}${x.try>1?' (Versuch '+x.try+')':''}: ${x.ok?'ok':'NEIN'}`).join(' | '));}
// ===== C: BeepBox at the student; points come from the student's DOM (fractions of the student's screen) =====
async function phaseC(){
 const s=await phaseTo('C',s=>s.bb?.ok,150000);if(!s){result('C-lehrer','nicht prüfbar','BeepBox beim Schüler nicht bereit');return;}
 await gate('C');let g=await ask('bb');say('C layout',JSON.stringify(g));if(!g?.grid){result('C-lehrer','nicht prüfbar','kein Noteneditor');return;}
 const cfm=async(label,act,ok,tries=3,ms=5000)=>{for(let i=1;i<=tries;i++){await gate(label);const s0=await st();await act(s0?.bb??g,i);const s=await fresh(x=>ok(x.bb,s0?.bb),ms,2);HQA.steps.push({label,try:i,ok:!!s});if(s)return s;}return null;};
 const ys=[.62,.58,.54,.5,.46,.5,.54,.62];let step=1;
 for(let i=0;i<8;i++){const beat=i*step;if(beat>7)break;
  const r=await cfm(`BeepBox Note ${i+1}`,async b=>{await raise();await click(b.grid[0]+b.grid[2]*(beat+0.5)/8,b.grid[1]+b.grid[3]*ys[i]);},(b,b0)=>b?.notes>(b0?.notes??0));
  if(i===0&&r?.bb?.noteBeats>1.05){step=2;say('C: notes are',r.bb.noteBeats,'beats long, every 2nd beat');}}
 await cfm('BeepBox Tempo 100',async b=>{await raise();await click(b.tempo.r[0]+b.tempo.r[2]*0.6,b.tempo.r[1]+b.tempo.r[3]/2);await wait(400);for(let k=0;k<4;k++)key(124);for(let k=0;k<5;k++)key(51);type('100');await wait(300);key(36);await wait(800);},b=>b?.tempo?.v==='100');
 await cfm('BeepBox abspielen',async b=>{await raise();await click(b.play[0]+b.play[2]/2,b.play[1]+b.play[3]/2);},b=>b?.playing);await wait(6000);
 await cfm('BeepBox anhalten',async b=>{if(b.pause){await raise();await click(b.pause[0]+b.pause[2]/2,b.pause[1]+b.pause[3]/2);}},b=>!b?.playing);
 await cfm('BeepBox Export-Dialog (Ctrl+S; Cmd+S nimmt Chrome für „Seite speichern“)',async b=>{await raise();if(b.blank){await click(b.blank[0]+b.blank[2]/2,b.blank[1]+b.blank[3]/2);await wait(400);}key(1,'ctrl');},b=>b?.prompt&&b.exp?.some(e=>/^Export$/i.test(e.t)));
 await cfm('BeepBox exportieren (.wav)',async b=>{const e=b.exp?.find(e=>/^(Export|Save File)$/i.test(e.t));if(e){await raise();await click(e.r[0]+e.r[2]/2,e.r[1]+e.r[3]/2);}},b=>b?.dl?.length>0,3,20000);
 const f=await st();result('C-lehrer',f?.bb?.dl?.length?'Ablauf bestätigt':'teilweise',`Noten ${f?.bb?.notes}, Tempo ${f?.bb?.tempo?.v}, Download ${JSON.stringify(f?.bb?.dl??[])}; `+HQA.steps.filter(x=>/BeepBox/.test(x.label)).map(x=>`${x.label}${x.try>1?' ('+x.try+')':''}: ${x.ok?'ok':'NEIN'}`).join(' | '));}
function summarizeHost(v){
 const p=M.pauses(v.lease,v.notice,v.pause),drops=M.hostDrops(v.dom,v.ci,v.phases),all=M.statsSummary(v.stats);
 result('pausen-lehrer',`${p.leaseGaps6s} Pausen ≥6 s (${p.leaseGap6sSumSek} s), ${p.leaseGaps1_5s} Lücken ≥1,5 s, Hinweis „pausiert“ ${p.hinweisPausiert}×`,`längste Lücke ${p.leaseGapMaxSek} s, control-pause-Nachrichten ${p.pauseNachrichten}, Hinweis sichtbar ${p.hinweisSek} s`,p);
 result('eingaben-lehrer',`${drops.eingaben} Eingaben am Bild, ${drops.nichtGesendet} nicht gesendet`,drops.liste.slice(0,8).map(x=>`${x.phase} ${x.type} ${x.code}`).join(', '),drops);
 if(all)result('video-gesamt',`${all.fpsMedian} fps (P10 ${all.fpsP10}), ${all.aufloesung}`,`Jitterpuffer ${all.jitterPufferMs} ms, Dekodieren ${all.dekodierMsProBild} ms/Bild, Freezes ${all.freezes} (${all.freezeSek} s), verloren ${all.paketeVerloren}/${all.paketeEmpfangen}, ${all.kbps} kbit/s, RTT ${all.rttMs} ms, Pfad ${all.pfad}, Kachel ${all.kachel}, ${all.decoder}`,all);
 const waits=v.waits??[];if(waits.length)result('wartezeiten-steuerung',`${waits.length}× gewartet, zusammen ${Math.round(waits.reduce((a,w)=>a+w[1],0)/1000)} s`,waits.slice(0,12).map(w=>`${w[0]} ${Math.round(w[1]/1000)} s${w[2]?' '+w[2]:''}`).join(', '));}
// ===== run =====
// a bigger teacher window: the picture of the student's screen is what the teacher works with
{const b=osa('tell application "Finder" to get bounds of window of desktop').split(/,\s*/).map(Number);if(b.length===4)say('teacher window',osa(`tell application "System Events" to tell process "8020 Connect" to tell (first window whose name is "80/20 Connect")
set position to {0, 25}
set size to {${b[2]}, ${b[3]-25}}
end tell`)||'maximized');}
if(!await getControl('A1 request')){result('A0-anfragen','nicht bestanden',await DIAG());bye(1);}
result('A0-anfragen','bestanden','Knopf gedrückt, Schüler erlaubt: '+await status());await wait(6000);
if(TEIL==='alle'){await mark('A');try{await phaseA();}catch(e){say('phaseA error',e.message);}await wait(5000);if(!await getControl('M request')){result('M-messung','nicht prüfbar','keine Steuerung');bye(1);}}
if(TEIL==='alle'||TEIL==='messung')await phaseM().catch(e=>say('phaseM error',e.stack));
if(TEIL==='alle'||TEIL==='song'){await phaseB().catch(e=>say('phaseB error',e.stack));await phaseC().catch(e=>say('phaseC error',e.stack));}
await mark('ende');result('produkt-zaehler-lehrer',HQA.ctrlStats.some(x=>x[2])?'vorhanden':'fehlt (null)','window.connectControlStats() je Phase',HQA.ctrlStats);await phaseTo('done',()=>true,8000);await wait(3000);await raise();key(53,'shift');await wait(2000);bye(0);
