// Probe teacher: the real Connect app (as on Rafael's Mac), driven over CDP for reading state, while every key
// and the test clicks are real HID events (probe-daw/hidkey) into the app window. node host-daw.mjs <room> <dir>
import {trace} from './trace.mjs';
import {spawn,execFileSync} from 'node:child_process';import fs from 'node:fs';import path from 'node:path';
const room=process.argv[2],S=path.resolve(process.argv[3]),B=process.env.BASE||'https://connect.8020musicschool.com',port=9421,APP=process.env.HOST_APP,HID=path.resolve('hidkey');
const wait=ms=>new Promise(r=>setTimeout(r,ms)),say=(...a)=>console.log('QA',new Date().toISOString().slice(11,19),...a);
const R={};const result=(k,v,why)=>{R[k]={v,why};say('RESULT',k,v,why??'');fs.writeFileSync(path.join(S,'host-results.json'),JSON.stringify(R,null,1));};
const osa=src=>{try{return execFileSync('osascript',['-e',src],{encoding:'utf8',timeout:20000}).trim();}catch(e){return 'OSAERR '+String(e.stderr??e.message).slice(0,160);}};
let hidOk=true;const hid=(...t)=>{if(!hidOk)return osaKeys(t);try{execFileSync(HID,t.map(String),{timeout:120000});}catch(e){say('hidkey error',String(e.stderr??e.message).slice(0,200));}};
const MOD={cmd:'command down',shift:'shift down',alt:'option down',ctrl:'control down'};
const osaKeys=t=>{for(const x of t){const p=x.split(':');if(p[0]==='w')execFileSync('sleep',[String(+p[1]/1000)]);else if(p[0]==='p'){const m=(p[2]||'').split('+').filter(Boolean).map(v=>MOD[v]);osa(`tell application "System Events" to key code ${p[1]}${m.length?' using {'+m.join(', ')+'}':''}`);}else if(p[0]==='c')say('no OS click without hidkey');}};
const KC={a:0,s:1,d:2,f:3,h:4,g:5,z:6,x:7,c:8,v:9,b:11,q:12,w:13,e:14,r:15,y:16,t:17,'1':18,'2':19,'3':20,'4':21,'6':22,'5':23,'9':25,'7':26,'8':28,'0':29,o:31,u:32,i:34,p:35,l:37,j:38,k:40,n:45,m:46,' ':49,'.':47,',':43,'/':44,'-':27};
const type=(s,gap=90)=>hid(...[...s].flatMap(ch=>['p:'+KC[ch],'w:'+gap]));
const key=(code,mods='',hold=60)=>hid(`p:${code}:${mods}:${hold}`);
let shotN=0;setInterval(()=>{try{execFileSync('screencapture',['-x','-t','jpg',path.join(S,`h${String(++shotN).padStart(4,'0')}.jpg`)],{timeout:8000});}catch{}},4000).unref();
const k=spawn(APP,['--remote-debugging-port='+port,'--use-fake-device-for-media-stream'],{stdio:'ignore'});
const bye=async c=>{say('FINAL',JSON.stringify(R));k.kill();process.exit(c);};process.on('uncaughtException',e=>{say('EXC',e.message);void bye(1);});process.on('unhandledRejection',e=>{say('REJ',e?.message);void bye(1);});setTimeout(()=>{say('TIMEOUT');bye(1);},55*60000);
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
await call('Page.addScriptToEvaluateOnNewDocument',{source:trace});await until("!!document.getElementById('room-form')?.onsubmit",'load');await wait(2500);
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
if(!await getControl('A1 request')){result('A0-anfragen','nicht bestanden',await DIAG());bye(1);}
result('A0-anfragen','bestanden','Knopf gedrückt, Schüler erlaubt: '+await status());await wait(6000);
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
// ===== B: REAPER song over the remote control =====
await wait(5000);if(!await getControl('B request')){result('B-lehrer','nicht prüfbar','keine Steuerung');bye(0);}
await raise();await click(.15,.35);await wait(500);type('song');const songT=Date.now();say('B song typed, REAPER comes to the front');await wait(9000);
const step=async(l,fn,after=1500)=>{await raise();say('B step',l);await fn();await wait(after);say('B after',l,await DIAG());};
await step('escape stray dialogs',()=>{key(53);key(53);});
await step('tempo 100 via project settings (Opt+Return)',async()=>{key(36,'alt');await wait(2000);key(0,'cmd');type('100');await wait(400);key(36);},2500);
for(const [n,notes] of [['melodie','zxcvbbnnnnbnnnnbvvvvccxxxxz'],['bass','zzbbvvzz']]){
 await step(`${n}: ? action list, insert virtual instrument on new track`,async()=>{key(44,'shift');await wait(2000);type('insert virtual instrument',60);await wait(1200);key(36);},3000);
 await step(`${n}: ReaSynth in the FX browser`,async()=>{type('reasynth',70);await wait(1200);key(36);},3500);
 await step(`${n}: close FX and action windows`,async()=>{key(53);await wait(800);key(53);},1500);
 await step(`${n}: to start, virtual keyboard (Opt+B), record (Cmd+R)`,async()=>{key(115);await wait(500);key(11,'alt');await wait(1500);key(15,'cmd');},1200);
 await step(`${n}: play notes on the virtual keyboard`,async()=>{const hold=n==='bass'?700:330;hid(...[...notes].flatMap(ch=>[`p:${KC[ch]}::${hold}`,'w:90']));},500);
 await step(`${n}: hide keyboard, stop (Space)`,async()=>{key(11,'alt');await wait(800);key(49);},2500);
 if(n==='melodie')await step('unarm all tracks via action list',async()=>{key(44,'shift');await wait(2000);type('unarm all',60);await wait(1200);key(36);await wait(1500);key(53);},2000);
}
await step('play the song from the start',async()=>{key(115);await wait(400);key(49);},12000);await step('stop',()=>key(49),1500);
await step('save (Cmd+S) as probesong',async()=>{key(1,'cmd');await wait(2500);key(0,'cmd');type('probesong');await wait(600);key(36);},4000);
await step('render (Cmd+Opt+R), Return',async()=>{key(15,'cmd+alt');await wait(3500);key(36);},20000);
await step('close render window',()=>key(53),2000);
result('B-lehrer',(await ev(on))?'Ablauf gesendet':'Steuerung verloren',await DIAG());
// ===== C: BeepBox in Chrome at the student (opens at song+8 min), notes by real clicks into the picture =====
while(Date.now()<songT+9*60000){await wait(5000);if(!await ev(on)){say('control lost before BeepBox',await DIAG());await getControl('C request');}}
{const b=await box();say('C picture',JSON.stringify(b));const W=b?.vw??1024,ed=(W-710)/2,H=b?.vh??768;
 const at=async(px,py)=>{await raise();await click(px/W,py/H);await wait(700);};
 const pitch=[473.6,447.6,421.6,382.6,356.6,382.6,421.6,473.6];for(let i=0;i<8;i++)await at(ed+64*i+10,pitch[i]);say('C 8 notes clicked','teacher pointerdowns',await ev('JSON.stringify(window.__p.splice(0).length)'));
 await at(ed+687,271);key(0,'cmd');type('100');key(36);await wait(1000);say('C tempo 100 typed');
 await at(ed+565,38);await wait(6000);await at(ed+565,38);say('C played 6 s');
 await raise();key(1,'ctrl');await wait(2000);await at(ed+410,447);say('C export clicked',await DIAG());}
while(Date.now()<songT+13*60000)await wait(5000);result('C-lehrer',(await ev(on))?'Ablauf gesendet':'Steuerung verloren',await DIAG());
await raise();key(53,'shift');await wait(2000);bye(0);
