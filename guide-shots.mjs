// Screenshots for the student guide "8020 Connect einrichten" (macOS runner, German UI).
// Phases: installer → first start without permissions → system prompts → granted → System Settings panes →
// start screen → waiting room → call → screen share → control request → "Steuerung aktiv".
// node guide-shots.mjs <pkg> <room>
import {spawn,execFileSync} from 'node:child_process';import fs from 'node:fs';
const [pkg,room]=process.argv.slice(2),B='https://connect.8020musicschool.com',EXE='/Applications/8020 Connect.app/Contents/MacOS/8020 Connect',OUT='out';
fs.mkdirSync(OUT,{recursive:true});
const wait=ms=>new Promise(r=>setTimeout(r,ms)),say=(...a)=>console.log('G',new Date().toISOString().slice(11,19),...a);
const sh=(cmd,args,o={})=>{try{return execFileSync(cmd,args,{encoding:'utf8',timeout:60000,...o}).trim();}catch(e){return 'ERR '+String(e.stderr??e.message).slice(0,300);}};
const osa=src=>sh('osascript',['-e',src]);
const jxa=src=>sh('osascript',['-l','JavaScript','-e',src]);
const wins=proc=>{const r=jxa(`const p=Application("System Events").processes.byName(${JSON.stringify(proc)});JSON.stringify(p.windows().map(w=>({n:w.name(),p:w.position(),s:w.size()})))`);try{return JSON.parse(r);}catch{return [];}};
const allWins=()=>jxa(`JSON.stringify(Application("System Events").processes.whose({visible:true})().map(p=>[p.name(),p.windows().map(w=>{try{return [w.name(),w.position(),w.size()]}catch(e){return 'x'}})]))`);
let n=0;
const full=name=>{const f=`${OUT}/${String(++n).padStart(2,'0')}-${name}-full.png`;say('shot',f,sh('screencapture',['-x',f]));};
const win=(name,proc,match)=>{const list=wins(proc),w=list.find(x=>!match||(x.n??'').includes(match))??list[0];if(!w){say('no window',proc,match,JSON.stringify(list));full(name);return;}
 const pad=24,R=[w.p[0]-pad,w.p[1]-pad,w.s[0]+2*pad,w.s[1]+2*pad].map(v=>Math.max(0,Math.round(v)));const f=`${OUT}/${String(++n).padStart(2,'0')}-${name}.png`;say('shot',f,w.n,R.join(','),sh('screencapture',['-x','-R'+R.join(','),f]));};
const click=(proc,label)=>osa(`tell application "System Events" to tell process "${proc}"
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
return "none"`);
const grant=(services,clients)=>{const T=Math.floor(Date.now()/1000);for(const db of ['/Library/Application Support/com.apple.TCC/TCC.db',process.env.HOME+'/Library/Application Support/com.apple.TCC/TCC.db'])for(const [c,t] of clients)for(const s of services)
 say('tcc',db.startsWith('/Lib')?'sys':'user',s,c,sh(db.startsWith('/Lib')?'sudo':'sqlite3',[...(db.startsWith('/Lib')?['sqlite3']:[]),db,`INSERT OR REPLACE INTO access VALUES('${s}','${c}',${t},2,4,1,NULL,NULL,0,'UNUSED',NULL,0,${T},NULL,NULL,'UNUSED',${T});`]));};
// Runner-only system alerts (e.g. local network access for the CI agent) must not cover the guide windows.
const dismissForeign=()=>jxa(`const se=Application("System Events");const r=[];for(const p of se.processes()){let n;try{n=p.name();}catch(e){continue;}if(n==="8020 Connect")continue;let ws=[];try{ws=p.windows();}catch(e){}for(const w of ws){let bs=[];try{bs=w.buttons();}catch(e){}for(const b of bs){let t="";try{t=b.name()||b.title()||"";}catch(e){}if(/^(Allow|Erlauben|OK)$/.test(t)){try{b.click();r.push(n+":"+t);}catch(e){}}}}}JSON.stringify(r)`);
const HELPER='/Applications/8020 Connect.app/Contents/Resources/native/connect-control-macos';

// 1) Installer (German), then the real install on the command line.
say('lang',sh('defaults',['read','-g','AppleLanguages']));
sh('open',[pkg]);await wait(12000);say('windows',allWins());win('installer-start','Installer');
say('continue',click('Installer','Fortfahren'));await wait(4000);win('installer-2','Installer');
say('continue',click('Installer','Fortfahren'));await wait(4000);win('installer-3','Installer');
say('install click',click('Installer','Installieren'));await wait(5000);say('windows',allWins());full('installer-password');
for(const proc of ['SecurityAgent','Installer'])say('cancel',proc,click(proc,'Abbrechen'));await wait(3000);
osa('tell application "Installer" to quit');await wait(2000);sh('pkill',['-x','Installer']);
say('install',sh('sudo',['installer','-pkg',pkg,'-target','/'],{timeout:300000}));
if(process.env.PATCH==='true')say('patch',sh('sudo',['bash','-c',`A="/Applications/8020 Connect.app/Contents/Resources";clang -fobjc-arc -framework Foundation -framework ApplicationServices -O2 -o "$A/native/connect-control-macos" mac-patch/control-macos.m && npx -y @electron/asar@3 extract "$A/app.asar" app && cp mac-patch/control-authority.cjs mac-patch/main.cjs mac-patch/preload.cjs app/desktop/ && npx -y @electron/asar@3 pack app "$A/app.asar" && rm -rf app && (codesign --force --deep -s - "/Applications/8020 Connect.app" || true) && echo patched`],{timeout:300000}));
say('app owner',sh('ls',['-ld','/Applications/8020 Connect.app']));

// 2) First start: the permissions window opens by itself; nothing is granted yet.
const app=spawn(EXE,['--remote-debugging-port=9333','--use-fake-device-for-media-stream'],{stdio:['ignore','pipe','pipe']});let lines=0;for(const st of [app.stdout,app.stderr])st.on('data',d=>{if(lines++<40)say('APP',String(d).trim().slice(0,200));});
setTimeout(()=>{say('TIMEOUT');full('timeout');process.exit(1);},24*60000);
const targets=async()=>{try{return (await(await fetch('http://127.0.0.1:9333/json/list')).json()).map(p=>p.type+' '+p.url.slice(0,90));}catch(e){return [String(e)];}};
await wait(15000);say('windows',JSON.stringify(wins('8020 Connect')),await targets());full('first-start');win('first-start-window','8020 Connect');
// First start asks for a recording folder (sheet): accept the suggested folder like a student.
say('folder',click('8020 Connect','Aufnahmeordner verwenden'));await wait(6000);say('windows',JSON.stringify(wins('8020 Connect')),await targets());full('after-folder');
win('permissions-empty','8020 Connect','Berechtigungen');
const target=async match=>{for(let i=0;i<40;i++){try{const t=(await(await fetch('http://127.0.0.1:9333/json/list')).json()).find(p=>p.type==='page'&&match(p.url));if(t)return t;}catch{}await wait(1000);}return null;};
const cdp=async t=>{const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let id=0;const pend=new Map();ws.onmessage=m=>{const d=JSON.parse(m.data);pend.get(d.id)?.(d.result);};
 const call=(method,params={})=>new Promise(r=>{pend.set(++id,r);ws.send(JSON.stringify({id,method,params}));});
 const ev=async e=>{const r=await call('Runtime.evaluate',{expression:e,awaitPromise:true,returnByValue:true,userGesture:true});return r.result?.value??r.exceptionDetails?.exception?.description;};return {call,ev,ws};};
const perm=await target(u=>u.includes('permissions.html'));
if(perm){const p=await cdp(perm);
 say('rows',await p.ev("document.getElementById('rows').innerText"));
 // Each request shows the real macOS question; capture it, then answer like a student would.
 for(const [kind,answer] of [['microphone','Erlauben'],['camera','Erlauben'],['screen',''],['control','']]){
  void p.ev(`document.getElementById('request-${kind}')?.click()`);await wait(6000);say('after request',kind,allWins());full('prompt-'+kind);
  if(answer){for(const proc of ['UserNotificationCenter','universalAccessAuthWarn','tccd','SecurityAgent','8020 Connect'])say('answer',proc,click(proc,answer));}
  else{for(const proc of ['UserNotificationCenter','universalAccessAuthWarn'])say('dismiss',proc,click(proc,'Ablehnen'));}
  await wait(4000);for(const proc of ['System Settings','Systemeinstellungen'])if(wins(proc).length){win('settings-opened-'+kind,proc);}
  sh('pkill',['-x','System Settings']);await wait(2000);
 }
 win('permissions-partial','8020 Connect','Berechtigungen');
 grant(['kTCCServiceMicrophone','kTCCServiceCamera','kTCCServiceScreenCapture','kTCCServiceAccessibility','kTCCServicePostEvent'],[['com.paparafa.connect',0],[HELPER,1]]);
 await wait(6000);say('rows',await p.ev("document.getElementById('rows').innerText"));win('permissions-granted','8020 Connect','Berechtigungen');
 p.ws.close();
}else say('no permissions page');

// 3) System Settings panes with 8020 Connect switched on.
for(const pane of ['Privacy_Microphone','Privacy_Camera','Privacy_ScreenCapture','Privacy_Accessibility']){
 sh('open',['x-apple.systempreferences:com.apple.preference.security?'+pane]);await wait(9000);
 const proc=wins('System Settings').length?'System Settings':'Systemeinstellungen';win('settings-'+pane,proc);
}
sh('pkill',['-x','System Settings']);

// 4) Start screen with an example room, then the real QA room.
{const pt=await target(u=>u.includes('permissions.html'));if(pt){const p=await cdp(pt);void p.ev('window.connectPermissions.finish()');await wait(1500);}}
const main=await target(u=>!u.includes('permissions.html')&&!u.startsWith('devtools')&&(u.startsWith(B)||u.includes('8020musicschool')||u.startsWith('file:')||u.startsWith('app:')));if(!main){say('FAIL no main page',allWins(),await targets());full('no-main');process.exit(1);}
const g=await cdp(main);await g.call('Runtime.enable');
for(let i=0;i<60&&!await g.ev("!!document.getElementById('name')");i++)await wait(1000);await wait(8000);
for(const b of ['Abbrechen','Später','Nicht jetzt'])say('first-run sheet',b,click('8020 Connect',b));
const fill=(name,r)=>g.ev(`(()=>{for(const [k,v] of [['name',${JSON.stringify(name)}],['room',${JSON.stringify(r)}]]){const n=document.getElementById(k);n.value=v;n.dispatchEvent(new Event('input',{bubbles:true}));}const u=document.getElementById('use-password');if(u?.checked)u.click();})()`);
await fill('Max','https://www.8020musicschool.com/room/rafaelbelor');await wait(4000);win('start-screen','8020 Connect');say('start text',await g.ev("document.body.innerText.slice(0,500)"));
// Hide the secret QA room name wherever the page prints it.
const mask=()=>g.ev(`(()=>{const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let c=0;for(let t;(t=w.nextNode());)if(t.nodeValue.includes(${JSON.stringify(room)})){t.nodeValue=t.nodeValue.split(${JSON.stringify(room)}).join('rafaelbelor');c++;}for(const i of document.querySelectorAll('input'))if(i.value.includes(${JSON.stringify(room)}))i.value=i.value.split(${JSON.stringify(room)}).join('rafaelbelor');document.title=document.title.split(${JSON.stringify(room)}).join('rafaelbelor');return c;})()`);
fs.writeFileSync('guest-ready','1');
{const z=Date.now()+8*60000;for(;;){try{if((await(await fetch(B+'/api/room-target?room='+encodeURIComponent(room))).json()).exists)break;}catch{}if(Date.now()>z){say('FAIL host never opened the room');process.exit(1);}await wait(3000);}}
await fill('Max',room);await wait(1500);await g.ev("document.getElementById('enter-room').click()");
for(let i=0;i<8;i++){await wait(2500);say('mask',await mask());if(i===3){win('waiting-room','8020 Connect');say('waiting text',await g.ev("document.body.innerText.slice(0,400)"));}}
for(let i=0;i<90&&(!await g.ev("document.body.classList.contains('in-call')")||await g.ev("/Warteraum/.test(document.body.innerText)"));i++)await wait(2000);
say('admitted',!await g.ev("/Warteraum/.test(document.body.innerText)"));fs.writeFileSync('guest-admitted','1');
say('in call',await g.ev("document.body.classList.contains('in-call')"));await wait(8000);say('mask',await mask());win('in-call','8020 Connect');
// Share the whole screen, the precondition for control on the live web side today.
await g.ev("document.getElementById('screen').click()");await wait(3000);
for(let i=0;i<3;i++){say('pick',await g.ev("(()=>{const t=[...document.querySelectorAll('.call-source-menu .call-menu-item')].find(n=>/Entire screen|Ganzer Bildschirm|Bildschirm/i.test(n.textContent)&&n.ariaChecked!=='true');t?.click();return t?.textContent??'none'})()"));await wait(5000);if(await g.ev("/beenden/i.test(document.getElementById('screen').textContent)"))break;}
say('mask',await mask());win('sharing','8020 Connect');fs.writeFileSync('guest-sharing','1');
// The host now asks for control: the native question appears as a sheet on the main window.
for(let i=0;i<60;i++){say('dismiss',dismissForeign());const r=osa('tell application "System Events" to tell process "8020 Connect" to get name of every button of sheet 1 of window 1');if(/Kontrolle erlauben/.test(r)){say('dialog',r);break;}await wait(2000);}
for(let i=0;i<3;i++){say('dismiss',dismissForeign());await wait(1000);}
await wait(1500);win('control-request','8020 Connect');full('control-request');
say('allow',click('8020 Connect','Kontrolle erlauben'));await wait(5000);say('dismiss',dismissForeign());await wait(1500);say('windows',JSON.stringify(wins('8020 Connect')));
win('control-active','8020 Connect','Steuerung aktiv');full('control-active');
await wait(3000);say('DONE');app.kill();process.exit(0);
