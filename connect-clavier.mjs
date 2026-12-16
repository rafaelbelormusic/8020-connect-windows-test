// Clavier inside the real Connect browser (installed app on a macOS runner): host opens the shared browser,
// a headless Chrome guest joins, the Clavier tab must ask "Womit spielst du?" and get the microphone through the lobby.
// MIDI: a CoreMIDI virtual source "QA Keyboard" (midi-keyboard.swift) plays C4 E4 G4; the Clavier tab inside Connect must
// receive the note-on/note-off messages. Control: the same check in the headless Chrome guest proves the runner's MIDI works.
import {spawn,execFileSync} from 'node:child_process';import fs from 'node:fs';import path from 'node:path';import os from 'node:os';
const [exe,room,url]=process.argv.slice(2),B='https://connect.8020musicschool.com';
const wait=ms=>new Promise(r=>setTimeout(r,ms)),say=(...a)=>console.log('QA',new Date().toISOString().slice(11,19),...a);
setTimeout(()=>{say('TIMEOUT');process.exit(1);},20*60000);
async function cdp(port,match,tries=90){for(let i=0;i<tries;i++){try{const t=(await(await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(match);if(t){const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let id=0;const pend=new Map();ws.onmessage=m=>{const d=JSON.parse(m.data);if(d.id)pend.get(d.id)?.(d);if(d.method==='Runtime.consoleAPICalled'&&/mikro|micro|lobby|worklet/i.test(JSON.stringify(d.params.args)))say('CONSOLE',JSON.stringify(d.params.args.map(a=>a.value)).slice(0,300));if(d.method==='Log.entryAdded'&&/violat|worklet|denied|Permission/i.test(d.params.entry.text))say('LOG',d.params.entry.text.slice(0,300));};
  const send=(method,params={})=>new Promise(r=>{pend.set(++id,r);ws.send(JSON.stringify({id,method,params}));});const ev=async e=>{const r=(await send('Runtime.evaluate',{expression:e,awaitPromise:true,returnByValue:true,userGesture:true})).result;return r?.result?.value??r?.exceptionDetails?.exception?.description;};
  const click=async sel=>{const at=JSON.parse(await ev(`JSON.stringify((()=>{const b=[...document.querySelectorAll('button')].find(b=>${sel});if(!b)return null;const r=b.getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2]})())`)??'null');if(!at)return false;for(const type of['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,x:at[0],y:at[1],button:'left',clickCount:1});return true;};
  return{send,ev,click,url:t.url};}}catch{}await wait(1000);}throw Error('no target');}
// requestMIDIAccess in the page, find "QA Keyboard", listen 5 s; ok = C4/E4/G4 each with note-on and note-off.
const midiProbe=`(async()=>{const to=new Promise(r=>setTimeout(()=>r('timeout'),20000));try{const a=await Promise.race([navigator.requestMIDIAccess(),to]);if(a==='timeout')return JSON.stringify({ok:false,reason:'requestMIDIAccess timeout'});const ins=[...a.inputs.values()],names=ins.map(i=>i.name),k=ins.find(i=>/QA Keyboard/.test(i.name));if(!k)return JSON.stringify({ok:false,reason:'port QA Keyboard missing',names});const got=[];k.onmidimessage=e=>got.push([...e.data]);await new Promise(r=>setTimeout(r,5000));k.onmidimessage=null;const on=got.filter(d=>(d[0]&240)===144&&d[2]>0),off=got.filter(d=>(d[0]&240)===128||((d[0]&240)===144&&d[2]===0)),notes=n=>[...new Set(n.map(d=>d[1]))].sort();const need=[60,64,67];return JSON.stringify({ok:need.every(n=>notes(on).includes(n)&&notes(off).includes(n)),names,on:on.length,off:off.length,onNotes:notes(on),offNotes:notes(off)});}catch(e){return JSON.stringify({ok:false,reason:e.name+': '+e.message});}})()`;
const app=spawn(exe,['--remote-debugging-port=9333','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'],{stdio:['ignore','pipe','pipe']});let n=0;for(const s of[app.stdout,app.stderr])s.on('data',d=>{if(n++<40)say('APP',String(d).trim().slice(0,200));});
const osa=src=>{try{return execFileSync('osascript',['-e',src],{encoding:'utf8',timeout:20000}).trim();}catch(e){return 'OSAERR '+String(e.stderr??e.message).slice(0,160);}};
await wait(8000);for(const b of ['Cancel','Abbrechen'])say('first-run',b,osa(`tell application "System Events" to tell process "8020 Connect"
 repeat with w in windows
  try
   click button "${b}" of sheet 1 of w
   return "clicked"
  end try
  try
   click button "${b}" of w
   return "clicked"
  end try
 end repeat
end tell
return "none"`));
say('targets',JSON.stringify((await(await fetch('http://127.0.0.1:9333/json/list')).json()).map(t=>[t.type,t.url.slice(0,60)])));
const H=await cdp(9333,t=>t.type==='page'&&t.url.startsWith(B));say('host page',H.url);await wait(20000);
await H.ev("document.getElementById('prejoin-browser-open')?.click()");await wait(6000);
await H.ev(`(()=>{for(const [k,v] of [['name','QA-Lehrer'],['room','${room}']]){const n=document.getElementById(k);if(n){n.value=v;n.dispatchEvent(new Event('input',{bubbles:true}));}}const u=document.getElementById('use-password');if(u?.checked)u.click();document.getElementById('enter-room').click();})()`);
for(let i=0;i<40&&!await H.ev("document.body.classList.contains('in-call')");i++)await wait(1000);say('host in call',await H.ev("document.body.classList.contains('in-call')"));
// guest: headless Chrome on the same runner
const gp=9444,g=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--remote-debugging-port='+gp,'--user-data-dir='+fs.mkdtempSync(path.join(os.tmpdir(),'g-')),'--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--no-first-run','--mute-audio','about:blank'],{stdio:'ignore'});
const G=await cdp(gp,t=>t.type==='page');await G.send('Page.navigate',{url:B+'/'});await wait(8000);
for(let i=0;i<6&&!await G.ev("document.body.classList.contains('in-call')");i++){await G.ev(`(()=>{for(const [k,v] of [['name','QA-Schueler'],['room','${room}']]){const n=document.getElementById(k);n.value=v;n.dispatchEvent(new Event('input',{bubbles:true}));}const u=document.getElementById('use-password');if(u?.checked)u.click();document.getElementById('enter-room').click();})()`);await wait(5000);await H.ev("fetch('/api/admit',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+JSON.parse(sessionStorage.getItem('8020-session')).token},body:JSON.stringify({all:true})}).then(r=>r.status)");await wait(5000);}
say('guest in call',await G.ev("document.body.classList.contains('in-call')"));

let tab;for(let i=0;i<30&&!tab;i++){const l=(await(await fetch('http://127.0.0.1:9333/json/list')).json()).filter(t=>t.type==='page'&&/^https?:/.test(t.url)&&!t.url.startsWith(B));say('tabs',JSON.stringify(l.map(t=>t.url.slice(0,60))));if(l.length)tab=l[0];else{await H.ev("document.getElementById('quick-shared-browser')?.click()");await wait(3000);}}
if(!tab){say('FAIL no browser tab');process.exit(1);}
const T=await cdp(9333,t=>t.id===tab.id);await T.send('Log.enable');await T.send('Runtime.enable');await T.send('Page.enable');await T.send('Page.navigate',{url});say('clavier',url);
const st=`JSON.stringify((()=>{const c=document.querySelector('.input-chooser');if(!document.querySelector('.toolbar-settings'))document.querySelector('[aria-label="Einstellungen"]')?.click();return{chooser:!!c,title:c?.querySelector('h2')?.textContent??null,centered:c?(r=>Math.abs(r.x+r.width/2-innerWidth/2)<40)(c.getBoundingClientRect()):null,problem:document.querySelector('.input-chooser-problem')?.textContent??null,state:document.querySelector('.input-chooser-state')?.textContent??null,mic:document.querySelector('.toolbar-settings [aria-label="Mikrofon"]')?.title??null,name:document.querySelector('.microphone-picker-name')?.textContent??null,perm:null,times:document.querySelector('.practice-times')?.textContent??null}})())`;
await wait(12000);say('nach Laden',await T.ev(st));say('permission',await T.ev("navigator.permissions.query({name:'microphone'}).then(s=>s.state)"));
fs.writeFileSync('tab1.png',Buffer.from((await T.send('Page.captureScreenshot',{format:'png'})).result.data,'base64'));
say('UA',await T.ev('navigator.userAgent'));say('midi perm',await T.ev("navigator.permissions.query({name:'midi'}).then(s=>s.state,e=>e.name)"));say('Klick Mikrofon aktivieren',await T.click("b.textContent==='Mikrofon aktivieren'"));
// The teacher answers in the browser toolbar (lobby panel): first participant(s) checked, then "Erlauben".
await wait(4000);say('Hinweis beim Warten',await T.ev("document.querySelector('.input-chooser-hint')?.textContent??null"));
{const TB=await cdp(9333,t=>t.type==='page'&&t.url.startsWith('file:'));say('toolbar',TB.url.slice(-40),await TB.ev("JSON.stringify({lobbyHidden:document.getElementById('lobby')?.hidden,panel:!!document.getElementById('lobby-allow')})"));
 await TB.ev("document.getElementById('lobby')?.click()");await wait(1500);
 say('lobby panel',await TB.ev("JSON.stringify([...document.querySelectorAll('#lobby-participants input')].map(i=>[i.value,i.checked,i.closest('label')?.textContent?.trim()]))"));
 await TB.ev("(()=>{const boxes=[...document.querySelectorAll('#lobby-participants input')];if(!boxes.some(b=>b.checked))boxes[0]?.click();document.getElementById('lobby-allow').click();})()");say('lobby erlaubt');}
let ok=false;for(let i=0;i<24;i++){await wait(5000);const s=JSON.parse(await T.ev(st));say(i,JSON.stringify(s));if(s.mic==='Mikrofon aktiv'){ok=true;break;}if(s.chooser&&i%4===3)say('erneut klicken',await T.click("b.textContent==='Mikrofon aktivieren'"));}
fs.writeFileSync('tab2.png',Buffer.from((await T.send('Page.captureScreenshot',{format:'png'})).result.data,'base64'));
// The keyboard is plugged in only now (hot-plug): with a keyboard present from the start Clavier skips "Womit spielst du?"
// and goes straight to MIDI, which would hide the microphone flow tested above.
let kb=null;if(fs.existsSync('./midi-keyboard')){kb=spawn('./midi-keyboard',[],{stdio:['ignore','pipe','pipe']});for(const st of[kb.stdout,kb.stderr])st.on('data',d=>{if(!/round (?!1 )/.test(d))say('KB',String(d).trim().slice(0,200));});await wait(3000);}else say('KB missing');
{const go=await G.ev('location.origin');say('control origin',go);const v=await(await fetch(`http://127.0.0.1:${gp}/json/version`)).json(),bw=new WebSocket(v.webSocketDebuggerUrl);await new Promise(r=>bw.onopen=r);
 await new Promise(r=>{bw.onmessage=m=>{const d=JSON.parse(m.data);if(d.id){say('control grant',d.id,JSON.stringify(d.error??'ok'));if(d.id===2)r();}};for(const [k,name] of [[1,{name:'midi',sysex:true}],[2,{name:'midi'}]])bw.send(JSON.stringify({id:k,method:'Browser.setPermission',params:{origin:go,permission:name,setting:'granted'}}));});bw.close();}
say('control perm',await G.ev("Promise.all([{name:'midi'},{name:'midi',sysex:true}].map(d=>navigator.permissions.query(d).then(s=>s.state,e=>e.name))).then(JSON.stringify)"));
const control=JSON.parse(await G.ev(midiProbe));say('MIDI control (headless Chrome)',JSON.stringify(control));
say('midi perm vor Probe',await T.ev("navigator.permissions.query({name:'midi'}).then(s=>s.state,e=>e.name)"));
const midi=JSON.parse(await T.ev(midiProbe));say('MIDI in Clavier (Connect)',JSON.stringify(midi));
fs.writeFileSync('tab3-midi.png',Buffer.from((await T.send('Page.captureScreenshot',{format:'png'})).result.data,'base64'));
const midiVerdict=midi.ok?'PASS Noten kommen in Clavier an':/NotAllowedError/.test(midi.reason??'')?'FAIL Connect verweigert Web MIDI ('+midi.reason+')':!control.ok?'RUNNER: virtuelles Keyboard kommt auch in Chrome nicht an (kein Urteil über Connect)':'FAIL '+(midi.reason??`Noten fehlen (on=${midi.on} off=${midi.off})`);say('MIDI-URTEIL',midiVerdict);
say('reload: second load');await T.send('Page.reload');await wait(15000);say('nach Neuladen',await T.ev(st));for(let i=0;i<12;i++){await wait(5000);const s=JSON.parse(await T.ev(st));if(s.mic==='Mikrofon aktiv'||s.chooser){say('reload state',JSON.stringify(s));break;}}
const pass=ok&&midi.ok;say('DONE',pass?'PASS':'FAIL',JSON.stringify({mikrofon:ok,midiControl:control.ok,midiConnect:midi.ok}));app.kill();g.kill();kb?.kill();process.exit(pass?0:1);
