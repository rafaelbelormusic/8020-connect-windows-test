// Zwei Teilnehmer in einem eigenen Testraum: Ton beide Richtungen, Bild, Chat, Raum beenden.
import {createRequire} from 'node:module';import {randomBytes} from 'node:crypto';import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
const {chromium}=createRequire((process.env.PLAYWRIGHT_DIR||process.cwd())+'/')('playwright');
const [base,expect,out,sec='60']=process.argv.slice(2);mkdirSync(out,{recursive:true});
const origin=new URL(base).origin,probe=readFileSync(new URL('./probe.js',import.meta.url),'utf8');
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),res={base,expect,start:new Date().toISOString()};
const build=(await (await fetch(base+'/build-commit.txt',{cache:'no-store'})).text()).trim();res.build=build;if(build!==expect)throw Error('Build '+build);
const room='test-a1512-'+randomBytes(8).toString('hex'),args=['--autoplay-policy=no-user-gesture-required','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--disable-background-timer-throttling','--disable-renderer-backgrounding','--mute-audio','--disable-features=WebRtcHideLocalIpsWithMdns'];
const bs=[];let host,guest,ok=false;
async function mk(cfg,ctxOpt){const p0=(res.alteDateien??={})[cfg.role]={};const b=await chromium.launch({channel:'chrome',headless:true,args});bs.push(b);const c=await b.newContext(ctxOpt);
 await c.route('**/*',r=>{const u=r.request().url();return u.startsWith('data:')||u.startsWith('blob:')||new URL(u).origin===origin?r.continue():r.abort();});
 // The live address rewrites its page to /connect/ and pins its own service origin; undo both here.
// Mixed pair: this side runs the files that are live on another address, like an app that still bundles the older client.
 if(cfg.files)await c.route(u=>u.origin===origin&&!u.pathname.startsWith('/api')&&/(^\/$|\.(js|css|html|mjs|wasm|json))$/.test(u.pathname),async r=>{const u=new URL(r.request().url());if(u.pathname==='/service-config.js')return r.continue();const f=await fetch(cfg.files+u.pathname);if(!f.ok)return r.continue();p0.alt=(p0.alt||0)+1;const h=Object.fromEntries([...f.headers].filter(([k])=>!/^(content-encoding|content-length|content-security-policy|transfer-encoding|connection)$/i.test(k)));return r.fulfill({status:200,headers:h,body:u.pathname==='/'||u.pathname==='/index.html'?(await f.text()).replaceAll('/connect/','/').replaceAll('"/room"','"/"'):Buffer.from(await f.arrayBuffer())});});
 await c.addInitScript(`window.__mobileSoakCfg=${JSON.stringify(cfg)};\n${probe}`);const p=await c.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(String(e.message).slice(0,200)));return p;}
async function join(p,name){await p.goto(base+'/',{waitUntil:'domcontentloaded',timeout:45000});await p.locator('#name').waitFor({state:'visible',timeout:25000});await p.locator('#name').fill(name);await p.locator('#room').fill(room);await p.locator('#enter-room').click();}
const inCall=(p,t=45000)=>p.waitForFunction(()=>document.body.classList.contains('in-call')&&!document.getElementById('session')?.hidden,null,{timeout:t});
async function openChat(p){const t=p.locator('#chat-settings textarea[aria-label="Nachricht"]');if(!await t.isVisible())await p.locator('#quick-chat').click();await t.waitFor({state:'visible',timeout:8000});return t;}
try{
 host=await mk({role:'host',freq:440,width:640,height:360,fps:12,color:'#1d4ed8',label:'HOST',fault:'none',files:process.env.DUO_OLD==='host'?process.env.DUO_FILES:''},{viewport:{width:1280,height:800}});
 guest=await mk({role:'ios',freq:660,width:640,height:360,fps:12,color:'#c2410c',label:'GAST',fault:'none',files:process.env.DUO_OLD==='guest'?process.env.DUO_FILES:''},{viewport:{width:1280,height:800}});
 await join(host,'TEST LehrerHost');await inCall(host);await join(guest,'TEST iPhone-Gast');
 const allow=host.locator('#waiting-dialog button').filter({hasText:/hereinlassen|einlassen|zulassen/i}).first();await allow.waitFor({state:'visible',timeout:30000});await allow.click();await inCall(guest);res.inCall=true;
 const s=()=>Promise.all([host,guest].map(p=>p.evaluate(()=>window.__mobileSoak.sampleAll())));
 const pick=a=>a.find(x=>x.connectionState==='connected'&&x.video)||a[0];
 for(let i=0;i<40;i++){const [h,g]=(await s()).map(pick);if(h?.audio.rmsDb>-45&&g?.audio.rmsDb>-45&&h.video?.width&&g.video?.width)break;await sleep(700);}
 await sleep(4000);const raw0=await Promise.all([host,guest].map(p=>p.evaluate(()=>window.__mobileSoak.rawAudio())));
 const rows=[];const t0=Date.now();while(Date.now()-t0<sec*1000){const [h,g]=(await s()).map(pick);rows.push({t:Date.now()-t0,gastZuLehrer:h,lehrerZuGast:g});await sleep(1000);}
 const raw1=await Promise.all([host,guest].map(p=>p.evaluate(()=>window.__mobileSoak.rawAudio())));res.raw={vorher:raw0,nachher:raw1};res.verlauf=rows.map(r=>[Math.round(r.t/1000),r.gastZuLehrer?.audio.rmsDb,r.gastZuLehrer?.audio.freqHz,r.lehrerZuGast?.audio.rmsDb,r.lehrerZuGast?.audio.freqHz]);
 for(const [k,f] of [['gastZuLehrer',660],['lehrerZuGast',440]]){const a=rows.map(r=>r[k]).filter(Boolean),db=a.map(x=>x.audio.rmsDb).sort((x,y)=>x-y),n=x=>x.filter(Number.isFinite);
  res[k]={proben:a.length,dbMin:db[0],dbMedian:db[db.length>>1],tonhoeheOk:a.filter(x=>Math.abs(x.audio.freqHz-f)<=2).length,stumm:a.filter(x=>x.audio.rmsDb<=-52).length,bufferMsMax:Math.max(...n(a.map(x=>x.audio.bufferMs))),ersatzMax:Math.max(...n(a.map(x=>x.audio.concealmentPct))),bild:[a.at(-1).video?.width,a.at(-1).video?.height],bilder:(a.at(-1).video?.presentedFrames??0)-(a[0].video?.presentedFrames??0),bewegt:a.filter(x=>x.video?.pixelDelta>0.5).length};}
 for(const [von,nach,text,k] of [[host,guest,'Test vom Lehrer A1512','chatLehrerZuGast'],[guest,host,'Test vom Gast A1512','chatGastZuLehrer']]){const t=await openChat(von);await t.fill(text);await t.press('Enter');await openChat(nach);await nach.locator('#chat-settings .chat-history').getByText(text).first().waitFor({state:'visible',timeout:10000});res[k]=true;}
 await Promise.all([host.screenshot({path:out+'/lehrer.png'}),guest.screenshot({path:out+'/gast.png'})]);
 const g=res.gastZuLehrer,l=res.lehrerZuGast;ok=[g,l].every(x=>x.proben>=sec*.5&&x.tonhoeheOk>=x.proben*.98&&x.stumm===0&&x.bild[0]>=320&&x.bilder>sec*5&&x.bewegt>=x.proben*.9)&&res.chatLehrerZuGast&&res.chatGastZuLehrer;
}catch(e){res.fehler=String(e.message).slice(0,400);for(const [n,p] of [['lehrer',host],['gast',guest]])await p?.screenshot({path:`${out}/${n}-fehler.png`}).catch(()=>{});}
finally{res.seitenfehler=[host?.errs,guest?.errs];
 try{const e=host.locator('#end-room');if(!await e.isVisible())await host.evaluate(()=>document.getElementById('end-room').click());else await e.click();await sleep(700);await host.evaluate(()=>document.getElementById('confirm-end-room').click());await sleep(2500);res.raumBeendet=await guest.evaluate(()=>!document.body.classList.contains('in-call'));}catch(e){res.beenden=String(e.message).slice(0,200);}
 for(const b of bs)await b.close().catch(()=>{});await sleep(3000);res.healthDanach=await (await fetch(base+'/api/health')).text();res.ok=ok;res.ende=new Date().toISOString();writeFileSync(out+'/ergebnis.json',JSON.stringify(res,null,1));const {raw,verlauf,...kurz}=res;console.log('VERLAUF '+JSON.stringify(verlauf));console.log(JSON.stringify(kurz,null,1));process.exit(ok?0:1);}
