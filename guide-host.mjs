// Teacher side for guide-shots.mjs: headless Chrome joins as "Rafael", admits the guest after a pause
// (waiting-room screenshot), then asks for control once the guest shares. node guide-host.mjs <room>
import {spawn} from 'node:child_process';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
const room=process.argv[2],B='https://connect.8020musicschool.com',port=9421;
const wait=ms=>new Promise(r=>setTimeout(r,ms)),say=(...a)=>console.log('H',new Date().toISOString().slice(11,19),...a);
const k=spawn(process.env.CHROME??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--remote-debugging-port='+port,'--user-data-dir='+path.join(os.tmpdir(),'host'+Date.now()),'--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required','--no-first-run','--mute-audio','--window-size=1280,900','about:blank'],{stdio:'ignore'});
const bye=c=>{k.kill();process.exit(c);};setTimeout(()=>{say('TIMEOUT');bye(1);},25*60000);
for(let i=0;i<30;i++){await wait(1000);try{await fetch(`http://127.0.0.1:${port}/json/version`);break;}catch{}}
const t=(await(await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(p=>p.type==='page'),ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let id=0;const pend=new Map();ws.onmessage=m=>{const d=JSON.parse(m.data);pend.get(d.id)?.(d.result);};
const call=(method,params={})=>new Promise(r=>{pend.set(++id,r);ws.send(JSON.stringify({id,method,params}));});await call('Page.enable');await call('Runtime.enable');
const ev=async e=>{const r=await call('Runtime.evaluate',{expression:e,awaitPromise:true,returnByValue:true,userGesture:true});return r.result?.value??r.exceptionDetails?.exception?.description;};
const until=async(e,l,ms=60000)=>{const z=Date.now()+ms;for(;;){if(await ev(e))return;if(Date.now()>z){say('FAIL',l,await ev("document.body.innerText.slice(0,300)"));bye(1);}await wait(500);}};
while(!fs.existsSync('guest-ready'))await wait(1000);
await call('Page.navigate',{url:B+'/'});await until("!!document.getElementById('room-form')?.onsubmit",'load');await wait(2500);
for(let i=0;i<6&&!await ev("document.body.classList.contains('in-call')");i++){await ev(`(()=>{for(const [k,v] of [['name','Rafael'],['room','${room}']]){const n=document.getElementById(k);n.value=v;n.dispatchEvent(new Event('input',{bubbles:true}));}const u=document.getElementById('use-password');if(u?.checked)u.click();document.getElementById('enter-room').click();})()`);await wait(12000);}
await until("document.body.classList.contains('in-call')",'host in call');say('host in call');
await wait(40000);say('admitting');
const admitOnce=()=>ev("fetch('/api/admit',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+JSON.parse(sessionStorage.getItem('8020-session')).token},body:JSON.stringify({all:true})}).then(r=>r.status)").then(r=>say('admit',r));
await admitOnce();const admit=setInterval(admitOnce,3000);
const V="document.querySelector('.screen-control-button')";
while(!fs.existsSync('guest-admitted'))await wait(1000);clearInterval(admit);while(!fs.existsSync('guest-sharing'))await wait(1000);
await until(`!!${V}`,'control button',3*60000);await wait(4000);
const c=JSON.parse(await ev(`JSON.stringify((()=>{const b=${V}.getBoundingClientRect();return[b.x+b.width/2,b.y+b.height/2]})())`));
for(const type of ['mousePressed','mouseReleased'])await call('Input.dispatchMouseEvent',{type,x:c[0],y:c[1],button:'left',clickCount:1});
say('asked',await ev("document.getElementById('control-status')?.textContent"));
for(let i=0;i<60;i++){await wait(2000);if(await ev("!!document.querySelector('video.controlled-screen')")){say('granted');break;}}
await wait(30000);bye(0);
