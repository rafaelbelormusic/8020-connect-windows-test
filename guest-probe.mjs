// Live rehearsal: the installed Connect app on a cloud Mac waits as a student in a real room,
// shares its screen, accepts every control request and logs what arrives (probe-target-mac.swift).
// node guest-probe.mjs <exe> <room>   env MIN (minutes, default 45), BASE
import {spawn,execFileSync} from 'node:child_process';import fs from 'node:fs';import path from 'node:path';
const [exe,room]=process.argv.slice(2),B=process.env.BASE||'https://connect.8020musicschool.com',MIN=+(process.env.MIN||45),WAITMIN=+(process.env.WAITMIN||60),here=import.meta.dirname,waitEnd=Date.now()+WAITMIN*60000;let end=waitEnd;
const dir=process.env.OUT||'out';fs.mkdirSync(dir,{recursive:true});const log=path.resolve(dir,'input.log'),tl=path.resolve(dir,'timeline.log');
const wait=ms=>new Promise(r=>setTimeout(r,ms)),stamp=()=>new Date().toLocaleTimeString('de-DE',{timeZone:'Europe/Berlin'});
const say=(...a)=>{const l=stamp()+' '+a.map(x=>typeof x==='string'?x:JSON.stringify(x)).join(' ');console.log('QA',l);fs.appendFileSync(tl,l+'\n');};
const note=s=>{try{fs.appendFileSync(log+'.note',s+'\n');}catch{}say('NOTE',s);};
const osa=src=>{try{return execFileSync('osascript',['-e',src],{encoding:'utf8',timeout:20000}).trim();}catch(e){return 'OSAERR '+String(e.stderr??e.message).slice(0,200);}};
const windows=()=>osa('tell application "System Events" to tell process "8020 Connect" to get {name, (name of buttons)} of every window');
const pressOnce=label=>osa(`tell application "System Events" to tell process "8020 Connect"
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
const shot=f=>{try{execFileSync('screencapture',['-x',path.join(dir,f)]);}catch{}};
say('minutes',MIN,'wait budget',WAITMIN);
{for(;;){try{if((await(await fetch(B+'/api/room-target?room='+encodeURIComponent(room))).json()).exists)break;}catch{}if(Date.now()>end){say('FAIL room never opened');process.exit(1);}await wait(3000);}say('room open, starting app');}
const app=spawn(exe,['--remote-debugging-port=9333','--use-fake-device-for-media-stream'],{stdio:['ignore','pipe','pipe']});let outN=0;for(const st of [app.stdout,app.stderr])st.on('data',d=>{if(outN<80){outN++;say('APP',String(d).trim().slice(0,300));}});app.on('exit',c=>say('app exit',c));
await wait(8000);for(const b of ['Abbrechen','Cancel','Später','Nicht jetzt'])pressOnce(b);
let page;for(let i=0;i<90&&!page;i++){await wait(1000);try{page=(await(await fetch('http://127.0.0.1:9333/json/list')).json()).find(p=>p.type==='page'&&(p.url.includes('8020musicschool')||p.url.startsWith(B)));}catch{}}
if(!page){say('FAIL no page',windows());process.exit(1);}
const ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let id=0;const pend=new Map();ws.onmessage=m=>{const d=JSON.parse(m.data);pend.get(d.id)?.(d.result);if(d.method==='Runtime.exceptionThrown')say('EXC',d.params.exceptionDetails.exception?.description?.slice(0,300));};
const call=(method,params={})=>new Promise(r=>{pend.set(++id,r);ws.send(JSON.stringify({id,method,params}));});await call('Runtime.enable');await call('Page.enable');
const ev=async e=>{const r=await call('Runtime.evaluate',{expression:e,awaitPromise:true,returnByValue:true,userGesture:true});return r.result?.value??r.exceptionDetails?.exception?.description;};
for(let i=0;i<60&&!await ev("!!document.getElementById('name')");i++)await wait(1000);await wait(20000);
say('caps',await ev("window.connectDesktop.capabilities().then(JSON.stringify)"));say('version',await ev("window.connectDesktop.version?.()??navigator.userAgent"));
const fill=()=>ev(`(()=>{for(const [k,v] of [['name','Cloud-Mac Probe'],['room','${room}']]){const n=document.getElementById(k);n.value=v;n.dispatchEvent(new Event('input',{bubbles:true}));}const u=document.getElementById('use-password');if(u?.checked)u.click();})()`);
const inCall="document.body.classList.contains('in-call')";let entered=0;
for(let i=0;!await ev(inCall);i++){if(Date.now()>waitEnd){say('FAIL never admitted');shot('lobby.png');process.exit(1);}
 if(!await ev("!!sessionStorage.getItem('8020-session')")&&Date.now()-entered>45000){await fill();await wait(700);await ev("document.getElementById('enter-room').click()");entered=Date.now();say('knocked');}
 if(i%20===0)say('waiting for admission',await ev("(document.querySelector('#notice')?.textContent??'')+' | '+(document.querySelector('#app-status-message')?.textContent??'')"));await wait(3000);}
end=Date.now()+MIN*60000;say('in call, probe runs',MIN,'min');shot('in-call.png');await wait(4000);
const sharing=()=>ev("/beenden/i.test(document.getElementById('screen')?.textContent??'')");
const share=async()=>{if(await sharing())return true;await ev("document.getElementById('screen').click()");await wait(3000);for(let i=0;i<3;i++){say('pick',await ev("(()=>{const t=[...document.querySelectorAll('.call-source-menu .call-menu-item')].find(n=>/Entire screen|Ganzer Bildschirm|Bildschirm/i.test(n.textContent)&&n.ariaChecked!=='true');t?.click();return t?.textContent??'none'})()"));await wait(5000);if(await sharing())return true;}return sharing();};
if(process.env.SHARE==='screen')say('sharing',await share());else{say('camera only (the app shares the screen on grant)',await ev("(()=>{document.getElementById('start-camera')?.click();return !!document.getElementById('start-camera')})()"));await wait(6000);}
await ev("window.__r=[];window.connectDesktop.onControl(v=>window.__r.push([new Date().toLocaleTimeString('de-DE',{timeZone:'Europe/Berlin'}),v.active,v.reason??'']))");
const target=spawn(path.join(here,'probe-target-mac'),[log],{stdio:'ignore'});await wait(2000);note('im Raum – Steuerung wird automatisch erlaubt, Probe bis '+new Date(end).toLocaleTimeString('de-DE',{timeZone:'Europe/Berlin',hour:'2-digit',minute:'2-digit'})+' Uhr');
let active=false,firstGrant=0,tests={reshare:0,cae:0},lastStatus=0,pages=0;
const tabCount=async()=>{try{return (await(await fetch('http://127.0.0.1:9333/json/list')).json()).filter(p=>p.type==='page').length;}catch{return -1;}};
pages=await tabCount();say('connect pages at start',pages);
while(Date.now()<end){
 const r=pressOnce('Kontrolle erlauben');if(r.startsWith('clicked')){note('Anfrage erlaubt');say('granted popup',r);}
 for(const [t,a,why] of JSON.parse(await ev("JSON.stringify(window.__r.splice(0))")||'[]')){active=a;say('CONTROL',t,a?'aktiv':'aus',why);note('Steuerung '+(a?'aktiv':'aus')+(why?' – '+why:''));if(a&&!firstGrant)firstGrant=Date.now();}
 const n=await tabCount();if(n!==pages){say('CONNECT PAGES',pages,'->',n);note('Connect-Seiten '+pages+' -> '+n);pages=n;}
 if(Date.now()-lastStatus>30000){lastStatus=Date.now();say('status',{active,sharing:await sharing(),inCall:await ev(inCall),pages:n,lines:fs.existsSync(log)?fs.readFileSync(log,'utf8').split('\n').length:0,left:Math.round((end-Date.now())/60000)});}
 const since=firstGrant?Date.now()-firstGrant:0;
 // automatic checks once the teacher steers: share again, display sleep, student hotkey near the end
 if(firstGrant&&!tests.reshare&&end-Date.now()<6*60000){tests.reshare=1;if(!await sharing()){tests.reshare=2;note('TEST Freigabe neu: übersprungen, nichts geteilt');}else{note('TEST: Freigabe wird beendet und neu geteilt');await ev("document.getElementById('screen').click()");await wait(5000);say('share stopped',!await sharing());say('reshared',await share());await wait(2000);note('TEST Freigabe neu: fertig – Steuerung '+(active?'läuft':'aus'));}}
 if(firstGrant&&!tests.cae&&end-Date.now()<3*60000&&active){tests.cae=1;note('TEST: Schüler drückt Ctrl+Alt+Escape');osa('tell application "System Events" to key code 53 using {control down, option down}');await wait(4000);for(const [t,a,why] of JSON.parse(await ev("JSON.stringify(window.__r.splice(0))")||'[]')){active=a;say('CONTROL',t,a?'aktiv':'aus',why);}note('nach Ctrl+Alt+Escape: Steuerung '+(active?'läuft noch (FEHLER)':'beendet'));}
 await wait(1000);}
note('Probe-Zeit vorbei');shot('end.png');target.kill();await wait(500);
const t=fs.existsSync(log)?fs.readFileSync(log,'utf8'):'',L=t.split('\n'),c=re=>L.filter(l=>re.test(l)).length;
const keys=L.filter(l=>/ keydown /.test(l)).map(l=>{const m=l.match(/keydown (\d+) chars=(\S*) mods=(\d+)/);return m?m[1]+':'+(m[3]!=='0'?'m'+m[3]+':':'')+m[2]:'';});
say('SUMMARY',{clicks:c(/ down (Left|Right)/),right:c(/ down Right/),wheel:c(/ wheel /),keydowns:keys.length,escape:c(/ keydown 53 /),fkeys:c(/ keydown (122|120|99|118|96|97|98|100|101|109|103|111) /),cmd:L.filter(l=>/ keydown /.test(l)&&(+(l.match(/mods=(\d+)/)?.[1]??0)&0x100000)).length,tests});
// the input log stays in the artifact only (public repo)
app.kill();process.exit(0);
