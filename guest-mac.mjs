// macOS guest: drives the installed Connect app over CDP, presses the native popups with System Events,
// and logs what macOS really delivers to a full-screen window (target-mac.swift). Counterpart of guest.mjs.
import {trace} from './trace.mjs';
import {spawn,execFileSync} from 'node:child_process';import fs from 'node:fs';import path from 'node:path';
const [exe,room]=process.argv.slice(2),B=process.env.BASE||'https://connect.8020musicschool.com',DAW=process.env.DAW,NOSHARE=process.env.NOSHARE==='1',here=import.meta.dirname;let logN=0,log,passed,target;
const wait=ms=>new Promise(r=>setTimeout(r,ms)),say=(...a)=>console.log('QA',new Date().toISOString().slice(11,19),...a);
const osa=src=>{try{return execFileSync('osascript',['-e',src],{encoding:'utf8',timeout:20000}).trim();}catch(e){return 'OSAERR '+String(e.stderr??e.message).slice(0,200);}};
const windows=()=>osa('tell application "System Events" to tell process "8020 Connect" to get {name, (name of buttons), (name of buttons of sheets)} of every window');
const press=async(label,secs)=>{const z=Date.now()+secs*1000;for(;;){const r=osa(`tell application "System Events" to tell process "8020 Connect"
 repeat with w in windows
  try
   click button "${label}" of w
   return "clicked " & (name of w)
  end try
  try
   click button "${label}" of sheet 1 of w
   return "clicked sheet"
  end try
 end repeat
end tell
return "none"`);if(r.startsWith('clicked')||Date.now()>z)return r+' | '+windows();await wait(1000);}};
{const z=Date.now()+20*60000;for(;;){try{if((await(await fetch(B+'/api/room-target?room='+encodeURIComponent(room))).json()).exists)break;}catch{}if(Date.now()>z){say('FAIL host never opened the room');process.exit(1);}await wait(3000);}say('room open, starting app');await wait(15000);}
const app=spawn(exe,['--remote-debugging-port=9333','--use-fake-device-for-media-stream'],{stdio:['ignore','pipe','pipe']});let out=0;for(const st of [app.stdout,app.stderr])st.on('data',d=>{if(out<60){out++;say('APP',String(d).trim().slice(0,300));}});app.on('exit',c=>{say('app exit',c);if(c)process.exit(1);});
setTimeout(()=>{say('TIMEOUT');process.exit(1);},14*60000);
await wait(8000);say('windows at start',windows());for(const b of ['Abbrechen','Cancel','Später','Nicht jetzt'])say('first-run',b,await press(b,1));
let page;for(let i=0;i<60&&!page;i++){await wait(1000);try{page=(await(await fetch('http://127.0.0.1:9333/json/list')).json()).find(p=>p.type==='page'&&(p.url.includes('8020musicschool')||p.url.startsWith(B)));}catch{}}
if(!page){say('FAIL no page',windows());process.exit(1);}
say('page',page.url);const ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let id=0;const pend=new Map();ws.onmessage=m=>{const d=JSON.parse(m.data);pend.get(d.id)?.(d.result);if(d.method==='Runtime.exceptionThrown')say('EXC',d.params.exceptionDetails.exception?.description?.slice(0,300));};
const call=(method,params={})=>new Promise(r=>{pend.set(++id,r);ws.send(JSON.stringify({id,method,params}));});await call('Runtime.enable');await call('Page.enable');await call('Page.addScriptToEvaluateOnNewDocument',{source:trace});await call('Runtime.evaluate',{expression:trace});
const ev=async e=>{const r=await call('Runtime.evaluate',{expression:e,awaitPromise:true,returnByValue:true,userGesture:true});return r.result?.value??r.exceptionDetails?.exception?.description;};
const until=async(e,l,ms=60000)=>{const z=Date.now()+ms;for(;;){const v=await ev(e);if(v)return v;if(Date.now()>z){say('FAIL',l,await ev("document.body.innerText.slice(0,600)"),windows());process.exit(1);}await wait(400);}};
await until("!!document.getElementById('name')",'loaded');await wait(30000);
say('caps',await ev("window.connectDesktop.capabilities().then(JSON.stringify)"));
const fill=()=>ev(`(()=>{for(const [k,v] of [['name','Mac-Gast'],['room','${room}']]){const n=document.getElementById(k);n.value=v;n.dispatchEvent(new Event('input',{bubbles:true}));}const u=document.getElementById('use-password');if(u?.checked)u.click();})()`);await wait(3000);
for(let i=0;i<40&&!await ev("document.body.classList.contains('in-call')");i++){if(i%6===0&&!await ev("!!sessionStorage.getItem('8020-session')")){await fill();await wait(700);await ev("document.getElementById('enter-room').click()");}await wait(3000);if(i%5===4)say('joining',await ev("(document.querySelector('#notice')?.textContent??'')+' | '+(document.querySelector('#app-status-message')?.textContent??'')"),windows());}
await until("document.body.classList.contains('in-call')",'in call',5000);say('in call');const GDIAG=`JSON.stringify({href:location.href,room:document.getElementById('room')?.value,body:document.body.className.slice(0,120),cards:[...document.querySelectorAll('.video-card')].map(c=>[c.id.slice(0,40),(c.dataset.member??'').slice(0,8),c.dataset.role,c.className.slice(0,60),c.hidden,c.querySelector('video')?.videoWidth??null]),participants:document.getElementById('participants')?.innerText.replace(/\\n/g,' | ').slice(0,300),camera:document.getElementById('start-camera')?.disabled,control:document.getElementById('control-status')?.textContent?.slice(0,120),notice:document.querySelector('#notice')?.textContent?.slice(0,150)})`;say('diag',await ev(GDIAG));setInterval(async()=>say('diag',await ev(GDIAG)),30000).unref();await wait(4000);
say('sources',await ev("window.connectDesktop.screenSources().then(JSON.stringify)"));
if(NOSHARE){say('no share: camera only',await ev("(()=>{document.getElementById('start-camera')?.click();return !!document.getElementById('start-camera')})()"));await wait(6000);}else{await ev("document.getElementById('screen').click()");await wait(3000);
for(let i=0;i<3;i++){say('pick',await ev("(()=>{const t=[...document.querySelectorAll('.call-source-menu .call-menu-item')].find(n=>/Entire screen|Ganzer Bildschirm|Bildschirm/i.test(n.textContent)&&n.ariaChecked!=='true');t?.click();return t?.textContent??'none'})()"));await wait(5000);if(await ev("/beenden/i.test(document.getElementById('screen').textContent)"))break;}
await until("/beenden/i.test(document.getElementById('screen').textContent)",'sharing',20000);say('sharing','dpr',await ev('devicePixelRatio+" "+screen.width+"x"+screen.height'));}
const nTracks=()=>{try{const t=execFileSync('curl',['-s','http://127.0.0.1:8080/_/NTRACK'],{encoding:'utf8',timeout:5000});const m=t.match(/NTRACK\s+(\d+)/);return m?m[1]:'RAW '+JSON.stringify(t);}catch{return 'ERR';}};
let base=0;if(DAW){setInterval(()=>{const r=osa(`tell application "System Events"
 set out to ""
 repeat with p in (every process whose background only is false)
  repeat with w in (windows of p)
   try
    click button "Allow" of w
    set out to out & (name of p) & " "
   end try
  end repeat
 end repeat
 try
  tell process "REAPER"
   repeat with w in windows
    if name of w is "" then
     try
      click button "No" of w
      set out to out & "REAPER-audio-question:No "
     end try
    else if name of w is "Error opening devices" then
     set out to out & "REAPER-error-dialog " & ((name of buttons of w) as text) & " "
     repeat with b in {"OK", "Close", "Ignore", "Cancel"}
      try
       click button (b as text) of w
       set out to out & "clicked " & b & " "
       exit repeat
      end try
     end repeat
    end if
   end repeat
  end tell
 end try
 return out
end tell`);if(r&&!r.startsWith('OSAERR'))say('dialogs handled',r);},6000).unref();base=+nTracks()||0;say('reaper before',base);let last=nTracks();setInterval(()=>{const n=nTracks();if(n!==last){say('REAPER tracks',last,'->',n);last=n;}},1000).unref();}
const start=()=>{if(DAW){try{execFileSync('open',['-a','/Applications/REAPER.app'],{timeout:10000});}catch(e){say('open REAPER',e.message);}setTimeout(()=>say('front',osa('tell application "System Events" to get name of first process whose frontmost is true'),'| REAPER windows',osa('tell application "System Events" to tell process "REAPER" to get {name, position, size} of every window')),1500);return;}log=path.join(process.env.RUNNER_TEMP??'.',`input${++logN}.log`);target=spawn(path.join(here,'target-mac'),[log],{stdio:'ignore'});};
const stopTarget=()=>{if(target)stopTarget();target=null;};
const dump=()=>{if(fs.existsSync(log)){const t=fs.readFileSync(log,'utf8'),c=k=>t.split('\n').filter(l=>l.startsWith(k)).length;if(!passed)passed={down:c('down '),up:c('up '),keys:t.split('\n').filter(l=>l.startsWith('keydown')).map(l=>(l.match(/chars=(\S*)/)||[])[1]).join('')};say('COUNT down',c('down '),'up',c('up '),'first',t.split('\n')[0]);say('INPUTLOG\n'+t);}else say('no input log');};
say('before consent, sharing:',await ev("/beenden/i.test(document.getElementById('screen').textContent)"));say('popup 1:',await press('Ablehnen',240));await wait(1500);say('after refusal, sharing:',await ev("/beenden/i.test(document.getElementById('screen').textContent)"));
await ev("window.__r=[];window.connectDesktop.onControl(v=>window.__r.push([Math.round(performance.now()),v.active,v.reason]))");
const why=async()=>say('guest state',await ev("JSON.stringify({r:window.__r.splice(0),vis:document.visibilityState})"));
say('before 2nd consent, sharing:',await ev("/beenden/i.test(document.getElementById('screen').textContent)"));say('popup 2:',await press('Kontrolle erlauben',90));start();say('sharing after grant',await ev("/beenden/i.test(document.getElementById('screen').textContent)"));await wait(35000);await wait(22000);
await why();dump();stopTarget();
say('popup 3:',await press('Kontrolle erlauben',90));start();await wait(8000);
{const t=(await(await fetch('http://127.0.0.1:9333/json/list')).json()).find(p=>p.url.startsWith('data:'));if(t){const w=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>w.onopen=r);w.send(JSON.stringify({id:1,method:'Runtime.evaluate',params:{expression:"document.getElementById('stop').click()",userGesture:true}}));say('guest pressed stop in indicator');}else say('FAIL no indicator');}await wait(3000);await why();dump();stopTarget();
say('popup 4:',await press('Kontrolle erlauben',90));start();await wait(22000);await why();dump();stopTarget();
const tracks=DAW?nTracks():'';if(DAW)say('reaper after',tracks);
const ok=DAW?/^\d+$/.test(tracks)&&+tracks-base>=3:passed&&passed.down>=60&&passed.up>=60&&/hallo/.test(passed.keys);say('DONE',ok?'PASS':'FAIL',JSON.stringify(passed));app.kill();process.exit(ok?0:1);
