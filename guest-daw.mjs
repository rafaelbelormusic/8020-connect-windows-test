// Probe guest (student Mac): real Connect app, answers the consent popup like a student, logs what arrives
// (timestamped target window, REAPER web API), reacts to words the teacher types into the target window:
// share = end sharing and share again, lock = lock the screen and unlock it with the password, song = REAPER in front.
import {trace} from './trace.mjs';
import {spawn,execFileSync} from 'node:child_process';import fs from 'node:fs';import path from 'node:path';
const [exe,room]=process.argv.slice(2),B=process.env.BASE||'https://connect.8020musicschool.com',here=import.meta.dirname,OUT=path.resolve(process.env.OUT||'gout');fs.mkdirSync(OUT,{recursive:true});
const wait=ms=>new Promise(r=>setTimeout(r,ms)),say=(...a)=>console.log('QA',new Date().toISOString().slice(11,19),...a);
const R={};const result=(k,v,why)=>{R[k]={v,why};say('RESULT',k,v,why??'');fs.writeFileSync(path.join(OUT,'guest-results.json'),JSON.stringify(R,null,1));};
const osa=src=>{try{return execFileSync('osascript',['-e',src],{encoding:'utf8',timeout:20000}).trim();}catch(e){return 'OSAERR '+String(e.stderr??e.message).slice(0,200);}};
const sh=(c,a,t=15000)=>{try{return execFileSync(c,a,{encoding:'utf8',timeout:t}).trim();}catch(e){return 'ERR '+String(e.stderr??e.message).slice(0,200);}};
const lockState=()=>sh('python3',[path.join(here,'probe-daw/lockstate.py')]);
const isLocked=()=>/locked=(1|True)/.test(lockState());
const windows=()=>osa('tell application "System Events" to tell process "8020 Connect" to get {name, (name of buttons)} of every window');
const front=()=>osa('tell application "System Events" to get name of first process whose frontmost is true');
// screenshot series (the student's screen as the teacher sees it)
let shotN=0;setInterval(()=>{try{execFileSync('screencapture',['-x','-t','jpg',path.join(OUT,`g${String(++shotN).padStart(4,'0')}.jpg`)],{timeout:8000});}catch{}},3000).unref();
{const z=Date.now()+20*60000;for(;;){try{if((await(await fetch(B+'/api/room-target?room='+encodeURIComponent(room))).json()).exists)break;}catch{}if(Date.now()>z){say('FAIL host never opened the room');process.exit(1);}await wait(3000);}say('room open, starting app');await wait(10000);}
const app=spawn(exe,['--remote-debugging-port=9333','--use-fake-device-for-media-stream'],{stdio:['ignore','pipe','pipe']});let out=0;for(const st of [app.stdout,app.stderr])st.on('data',d=>{if(out<80){out++;say('APP',String(d).trim().slice(0,300));}});app.on('exit',c=>say('app exit',c));
setTimeout(()=>{say('TIMEOUT');finish();},50*60000);
await wait(8000);say('windows at start',windows());
for(const b of ['Abbrechen','Cancel','Später','Nicht jetzt'])osa(`tell application "System Events" to tell process "8020 Connect" to repeat with w in windows\ntry\nclick button "${b}" of w\nend try\ntry\nclick button "${b}" of sheet 1 of w\nend try\nend repeat`);
let page;for(let i=0;i<60&&!page;i++){await wait(1000);try{page=(await(await fetch('http://127.0.0.1:9333/json/list')).json()).find(p=>p.type==='page'&&(p.url.includes('8020musicschool')||p.url.startsWith(B)));}catch{}}
if(!page){say('FAIL no page',windows());process.exit(1);}
const ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let id=0;const pend=new Map();ws.onmessage=m=>{const d=JSON.parse(m.data);pend.get(d.id)?.(d.result);if(d.method==='Runtime.exceptionThrown')say('EXC',d.params.exceptionDetails.exception?.description?.slice(0,300));};
const call=(method,params={})=>new Promise(r=>{pend.set(++id,r);ws.send(JSON.stringify({id,method,params}));});await call('Runtime.enable');await call('Page.enable');await call('Page.addScriptToEvaluateOnNewDocument',{source:trace});await call('Runtime.evaluate',{expression:trace});
const ev=async e=>{const r=await call('Runtime.evaluate',{expression:e,awaitPromise:true,returnByValue:true,userGesture:true});return r.result?.value??r.exceptionDetails?.exception?.description;};
const until=async(e,l,ms=60000)=>{const z=Date.now()+ms;for(;;){const v=await ev(e);if(v)return v;if(Date.now()>z){say('FAIL',l,await ev("document.body.innerText.slice(0,600)"),windows());return null;}await wait(400);}};
await until("!!document.getElementById('name')",'loaded');await wait(20000);
const fill=()=>ev(`(()=>{for(const [k,v] of [['name','Mac-Schueler'],['room','${room}']]){const n=document.getElementById(k);n.value=v;n.dispatchEvent(new Event('input',{bubbles:true}));}const u=document.getElementById('use-password');if(u?.checked)u.click();})()`);await wait(3000);
for(let i=0;i<40&&!await ev("document.body.classList.contains('in-call')");i++){if(i%6===0&&!await ev("!!sessionStorage.getItem('8020-session')")){await fill();await wait(700);await ev("document.getElementById('enter-room').click()");}await wait(3000);}
if(!await until("document.body.classList.contains('in-call')",'in call',5000)){finish();}
say('in call');const GDIAG=`JSON.stringify({sharing:/beenden/i.test(document.getElementById('screen')?.textContent??''),control:document.getElementById('control-status')?.textContent?.slice(0,120),notice:document.querySelector('#notice')?.textContent?.slice(0,150)})`;
setInterval(async()=>say('diag',await ev(GDIAG),'front',front()),30000).unref();
say('camera',await ev("(()=>{document.getElementById('start-camera')?.click();return !!document.getElementById('start-camera')})()"));
await ev("window.__r=[];window.connectDesktop.onControl(v=>window.__r.push([Date.now(),v.active,v.reason??'']))");
setInterval(async()=>{const r=await ev("JSON.stringify(window.__r.splice(0))");if(r&&r!=='[]')say('CONTROL EVENTS',r);},1000).unref();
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
return "none"`);if(r==='clicked'){grants++;say('GRANT',grants,'(student pressed Kontrolle erlauben)');if(grants===1)startTarget();}},1500);
const nTracks=()=>{const t=sh('curl',['-s','-m','3','http://127.0.0.1:8080/_/NTRACK;TRANSPORT;TRACK']);return t.replace(/\s+/g,' ').slice(0,600);};
let target,log=path.join(OUT,'input.log'),seen=0;
function startTarget(){if(target)return;target=spawn(path.join(here,'target-log'),[log],{stdio:'ignore'});say('target window started');}
const lines=()=>fs.existsSync(log)?fs.readFileSync(log,'utf8').split('\n').filter(Boolean):[];
// typed characters (no Cmd/Ctrl) with their times
const typed=()=>{const l=lines().filter(x=>/ keydown /.test(x)).map(x=>{const m=x.match(/^(\S+) keydown (\d+) chars=(\S*) mods=(\d+)/);return m&&{t:+m[1],code:+m[2],ch:m[3],mods:+m[4]};}).filter(Boolean);return l;};
const plain=k=>(k.mods&(0x100000|0x40000))===0;
const word=(w,after=0)=>{const k=typed().filter(x=>x.t>after&&plain(x));const s=k.map(x=>x.ch).join('');const i=s.indexOf(w);return i<0?null:k[i+w.length-1].t;};
const waitWord=async(w,after,ms)=>{const z=Date.now()+ms;for(;;){const t=word(w,after);if(t)return t;if(Date.now()>z)return null;await wait(500);}};
let rec=null,shareStop=0,songAt=0,foundWav=0;
async function phaseA(){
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
 await wait(2000);say('LOCK before',lockState());osa('tell application "System Events" to keystroke "q" using {control down, command down}');await wait(4000);const lk=isLocked();say('LOCK after Ctrl+Cmd+Q',lockState());
 if(!lk){result('A4-sperren','nicht prüfbar','Bildschirm ließ sich nicht sperren');}
 {const z=Date.now()+30000;while(Date.now()<z){await wait(5000);say('locked phase',lockState(),await ev(GDIAG));}}
 // the student types the login password (sequence proven in lock-probe: probe-daw/unlock.sh)
 let un=false;if(lk&&process.env.UNLOCK_PW){for(let i=0;i<3&&!un;i++){say('unlock',sh('bash',[path.join(here,'probe-daw/unlock.sh')],30000));await wait(7000);un=!isLocked();say('UNLOCK by student password, try',i+1,un,lockState());}}
 const tUn=Date.now()/1000;const zu=word('zu',tL);say('typed while locked arrived?',!!zu);
 const tO=await waitWord('offen',tUn-1,4*60000);
 if(lk&&un)result('A4-sperren',tO?'bestanden':'nicht bestanden',`gesperrt (CGSession locked) ~35 s, entsperrt per Passwort; „offen“ ${tO?Math.round(tO-tUn)+' s nach dem Entsperren angekommen':'nicht angekommen'}; während der Sperre getipptes „zu“ ${zu?'kam an':'kam nicht an'}; Grants ${grants}`);
 else if(lk)result('A4-sperren','nicht prüfbar','gesperrt, aber Entsperren gelang nicht');
}
async function phaseB(){
 const tS=await waitWord('song',0,45*60000);if(!tS){result('B-song','nicht prüfbar','kein „song“');return;}songAt=tS;
 say('SONG: student closes the target window, REAPER in front');target?.kill();target=null;await wait(1500);
 try{execFileSync('open',['-a','/Applications/REAPER.app'],{timeout:10000});}catch(e){say('open REAPER',e.message);}
 rec=spawn('screencapture',['-v','-x','-V','900',path.join(OUT,'student-screen.mov')],{stdio:'ignore'});say('screen recording started');
 const reaperWins=()=>osa('tell application "System Events" to tell process "REAPER" to get name of every window');let last='',stable=0;const t0=Date.now();
 for(;;){await wait(2000);const s=nTracks()+' | front '+front()+' | windows '+reaperWins();if(s!==last){say('REAPER',s);last=s;stable=0;}else stable+=2;
  const wavs=sh('/bin/bash',['-c','find ~/Documents ~/Desktop ~/Music -newer '+log+' \\( -name "*.wav" -o -name "*.mp3" \\) 2>/dev/null | head -5']);if(wavs&&!wavs.startsWith('ERR')&&!foundWav){foundWav=1;say('render found',wavs);}
  if(Date.now()/1000>tS+7.5*60){say('song phase time over (schedule: BeepBox from song+8 min)');break;}}
 const rpp=sh('/bin/bash',['-c','find ~ -iname "*.rpp" -newer '+log+' -not -path "*/Library/*" 2>/dev/null | head -3']);const wav=sh('/bin/bash',['-c','find ~/Documents ~/Desktop ~/Music -newer '+log+' \\( -name "*.wav" -o -name "*.mp3" \\) 2>/dev/null | head -3']);
 say('RPP',rpp,'| RENDER',wav);for(const f of [...rpp.split('\n'),...wav.split('\n')].filter(x=>x&&!x.startsWith('ERR')))try{fs.copyFileSync(f,path.join(OUT,path.basename(f)));}catch(e){say('copy',e.message);}
 if(rpp&&!rpp.startsWith('ERR')){const t=fs.readFileSync(rpp.split('\n')[0],'utf8');const tempo=(t.match(/\n\s*TEMPO (\S+)/)||[])[1],tracks=(t.match(/<TRACK/g)||[]).length,synth=(t.match(/reasynth/gi)||[]).length,notes=(t.match(/\n\s*[Ee] \d+ 9\d /g)||[]).length,items=(t.match(/<ITEM/g)||[]).length;
  result('B-song',notes>0&&synth>0?'bestanden':'teilweise',`rpp: Tempo ${tempo}, Spuren ${tracks}, ReaSynth ${synth}, Items ${items}, Note-ons ${notes}; Render: ${wav||'keins'}`);}
 else result('B-song','nicht bestanden','kein gespeichertes .rpp gefunden; '+nTracks());
}
// C: BeepBox (browser DAW without account) at the student, steered by the teacher from song+8 min (fixed schedule)
async function phaseC(){
 if(!songAt)return;while(Date.now()/1000<songAt+8*60)await wait(1000);
 const prof=path.join(process.env.RUNNER_TEMP??'/tmp','bb');say('BEEPBOX: student opens beepbox.co in Chrome (kiosk)');
 const ch=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--kiosk','--no-first-run','--no-default-browser-check','--user-data-dir='+prof,'--remote-debugging-port=9555','--autoplay-policy=no-user-gesture-required','https://www.beepbox.co/'],{stdio:'ignore'});
 await wait(15000);let bb=null;try{bb=(await(await fetch('http://127.0.0.1:9555/json/list')).json()).find(p=>p.type==='page'&&/beepbox/.test(p.url));}catch(e){say('beepbox cdp',e.message);}
 let bev=async()=>null;if(bb){const w=new WebSocket(bb.webSocketDebuggerUrl);await new Promise(r=>w.onopen=r);let n=0;const pd=new Map();w.onmessage=m=>{const d=JSON.parse(m.data);pd.get(d.id)?.(d.result);};
  bev=e=>new Promise(r=>{pd.set(++n,v=>r(v?.result?.value));w.send(JSON.stringify({id:n,method:'Runtime.evaluate',params:{expression:e,returnByValue:true}}));});}
 const geo="JSON.stringify({vw:innerWidth,vh:innerHeight,pe:(()=>{const s=[...document.querySelectorAll('svg')].find(s=>s.getBoundingClientRect().height>200);const b=s?.getBoundingClientRect();return b&&[b.x,b.y,b.width,b.height].map(Math.round)})(),hash:location.hash.length,screen:[screen.width,screen.height]})";
 say('BEEPBOX layout',await bev(geo));const h0=await bev('location.hash');
 for(let i=0;i<14;i++){await wait(15000);say('BEEPBOX state',await bev("JSON.stringify({hash:location.hash.slice(0,80),tempo:document.querySelector('input[type=number]')?.value,prompt:!!document.querySelector('.promptContainer:not([style*=none])')})"));}
 const h1=await bev('location.hash');await wait(10000);
 const dl=sh('/bin/bash',['-c','find ~/Downloads -newer '+log+' -type f 2>/dev/null | head -5']);say('BEEPBOX downloads',dl);
 for(const f of dl.split('\n').filter(x=>x&&!x.startsWith('ERR')))try{fs.copyFileSync(f,path.join(OUT,'beepbox-'+path.basename(f)));}catch{}
 try{fs.writeFileSync(path.join(OUT,'beepbox-song-url.txt'),'https://www.beepbox.co/'+(h1??''));}catch{}
 result('C-beepbox',h1&&h1!==h0?(dl&&!dl.startsWith('ERR')?'bestanden':'teilweise'):'nicht bestanden',`Song-URL ${h1&&h1!==h0?'durch Fernsteuerung geändert':'unverändert'}; Export: ${dl||'keiner'}`);
 await bev("document.body.innerText.length");try{execFileSync('screencapture',['-x',path.join(OUT,'beepbox-end.png')]);}catch{}ch.kill();
}
const phase=phaseA().catch(e=>say('phaseA error',e.message));await phase;await phaseB().catch(e=>say('phaseB error',e.message));await phaseC().catch(e=>say('phaseC error',e.message));rec?.kill('SIGINT');await wait(5000);
finish();
function finish(){say('FINAL',JSON.stringify(R));try{fs.copyFileSync(log,path.join(OUT,'input.log'));}catch{}clearInterval(consent);target?.kill();app.kill();setTimeout(()=>process.exit(0),1500);}
