// Pre-join camera preview while nobody looks (preview-idle.js): hidden releases the camera and keeps
// a still picture, coming back reopens the same camera without the picture disappearing, a minute
// out of focus does the same, and a join out of the paused state still brings the camera into the call.
// GRANT=0: no standing camera permission, the preview must never pause.
import {chromium} from 'playwright';
const BASE=process.env.BASE||'https://connect.8020musicschool.com:8443',room=process.argv[2],GRANT=process.env.GRANT!=='0',t0=Date.now(),say=(...a)=>console.log(((Date.now()-t0)/1000).toFixed(1).padStart(6),'PREJOIN',GRANT?'erlaubt':'ohne Dauererlaubnis',...a);
const b=await chromium.launch({channel:'chrome',args:['--use-fake-device-for-media-stream',...(GRANT?[]:['--use-fake-ui-for-media-stream']),'--autoplay-policy=no-user-gesture-required','--mute-audio']});
const c=await b.newContext({viewport:{width:1500,height:950},...(GRANT?{permissions:['camera','microphone']}:{})});
await c.addInitScript(`(()=>{window.__vis='visible';window.__focus=true;Object.defineProperty(document,'visibilityState',{get:()=>window.__vis});Object.defineProperty(document,'hidden',{get:()=>window.__vis==='hidden'});document.hasFocus=()=>window.__focus;const G=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);window.__gum=[];navigator.mediaDevices.getUserMedia=async o=>{const s=await G(o);if(o&&o.video)window.__gum.push({t:Date.now(),track:s.getVideoTracks()[0]});return s;};})()`);
const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(String(e.message).slice(0,160)));await p.goto(BASE+'/');
const state=()=>p.evaluate(()=>{const v=document.querySelector('video.prejoin-camera-preview'),t=v?.srcObject?.getVideoTracks?.()[0];return{state:v?.dataset.state??null,hidden:v?.hidden??null,live:t?.readyState==='live',device:t?.getSettings?.().deviceId?.slice(0,6)??null,poster:(v?.poster||'').slice(0,22),note:v?.nextElementSibling?.textContent??null,opened:window.__gum.length,liveTracks:window.__gum.filter(g=>g.track.readyState==='live').length,size:v?[v.clientWidth,v.clientHeight]:null};});
const until=async(f,ms=15000)=>{const end=Date.now()+ms;let s;while(Date.now()<end){s=await state();if(f(s))return s;await p.waitForTimeout(250);}return s;};
const set=(vis,focus,event)=>p.evaluate(([vis,focus,event])=>{window.__vis=vis;window.__focus=focus;window.__hid??=[];const v=document.querySelector('video.prejoin-camera-preview');if(!window.__obs){window.__obs=new MutationObserver(()=>window.__hid.push([Date.now(),v.hidden]));window.__obs.observe(v,{attributes:true,attributeFilter:['hidden']});}(event==='visibilitychange'?document:window).dispatchEvent(new Event(event));},[vis,focus,event]);
const results={};const check=(name,ok,detail)=>{results[name]=ok;say(ok?'OK  ':'FEHL',name,JSON.stringify(detail));};
say('Kameraerlaubnis laut Browser',await p.evaluate(()=>navigator.permissions.query({name:'camera'}).then(s=>s.state,e=>'Fehler '+e.name)));
const ready=await until(s=>s.state==='ready'&&s.live,30000);check('Vorschau läuft',ready.state==='ready'&&ready.live,ready);
await set('hidden',false,'visibilitychange');const hid=await until(s=>s.state==='paused',5000);
if(GRANT){check('versteckt: Kamera frei, Standbild bleibt',hid.state==='paused'&&!hid.live&&hid.liveTracks===0&&hid.hidden===false&&hid.poster.startsWith('data:image/jpeg'),hid);check('Standbild hält die Größe',JSON.stringify(hid.size)===JSON.stringify(ready.size),[ready.size,hid.size]);}
else check('ohne Dauererlaubnis: versteckt ändert nichts',hid.state==='ready'&&hid.live&&hid.opened===ready.opened,hid);
await set('visible',true,'visibilitychange');const back=await until(s=>s.state==='ready'&&s.live,15000);const flick=await p.evaluate(()=>window.__hid);
check('wieder sichtbar: dieselbe Kamera läuft, Bild war nie weg',back.state==='ready'&&back.live&&back.device===ready.device&&back.poster===''&&back.liveTracks===1&&!flick.some(([,h])=>h)&&back.opened===ready.opened+(GRANT?1:0),{back,flick});
if(GRANT){await set('visible',false,'blur');const soon=await until(s=>s.state==='paused',20000);check('ohne Fokus: 20 s später läuft sie noch',soon.state==='ready'&&soon.live,soon);
 const late=await until(s=>s.state==='paused',50000);check('ohne Fokus: nach einer Minute pausiert',late.state==='paused'&&late.liveTracks===0,late);
 await set('visible',true,'focus');const again=await until(s=>s.state==='ready'&&s.live,15000);check('Fokus zurück: läuft wieder',again.state==='ready'&&again.live&&again.device===ready.device,again);
 await set('hidden',false,'visibilitychange');const before=await until(s=>s.state==='paused',5000);
 await p.evaluate(r=>{for(const [k,v] of [['name','Host Test'],['room',r]]){const n=document.getElementById(k);n.value=v;n.dispatchEvent(new Event('input',{bubbles:true}));}document.getElementById('enter-room').click();},room);
 const inCall=await p.waitForFunction(()=>document.body.classList.contains('in-call'),null,{timeout:60000}).then(()=>true,()=>false);await p.waitForTimeout(6000);
 const call=await p.evaluate(()=>({videos:[...document.querySelectorAll('#videos video')].map(v=>[v.videoWidth,v.srcObject?.getVideoTracks?.()[0]?.readyState??null]),live:window.__gum.filter(g=>g.track.readyState==='live').length,opened:window.__gum.length,preview:document.querySelector('video.prejoin-camera-preview')?.dataset.state}));
 check('Beitritt aus der Pause: Kamera ist im Raum, genau eine läuft',inCall&&before.state==='paused'&&call.live===1&&call.videos.some(([w,s])=>w>0&&s==='live'),{before:before.state,call});}
say('Seitenfehler',JSON.stringify(errors.slice(0,5)));const ok=Object.values(results).every(Boolean)&&errors.length===0;say('ERGEBNIS',ok?'BESTANDEN':'NICHT BESTANDEN',JSON.stringify(results));await b.close();process.exit(ok?0:1);
