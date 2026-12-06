// WebCodecs Opus availability per client (experiment B, latenz-hd-weg): AudioEncoder/AudioDecoder in the page and in a
// module Worker (the app encodes/decodes in its audio Worker), isConfigSupported for 48 kHz stereo with 10 and 5 ms frames,
// low-delay mode, and a real encode -> decode of 1 s of a music-like signal (frames out, first-output delay).
// usage: GUEST=chrome|edge|firefox|webkit|safari node webcodecs.mjs
const G=process.env.GUEST||'chrome',URL_=process.env.BASE||'https://connect.8020musicschool.com:8443/download.html';
const probe=async()=>{const run=async scope=>{const o={enc:typeof scope.AudioEncoder,dec:typeof scope.AudioDecoder,engine:(scope.navigator?.userAgent?.match(/(Chrome|Firefox|Version|Edg)\/[\d.]+/g)||[]).join(' ')};
  const cfg=f=>({codec:'opus',sampleRate:48000,numberOfChannels:2,bitrate:128000,opus:{frameDuration:f*1000,application:'lowdelay',signal:'music'}});
  if(o.enc!=='function'||o.dec!=='function')return o;
  for(const f of[10,5]){try{const r=await scope.AudioEncoder.isConfigSupported(cfg(f));o['enc'+f]=r.supported;o['echo'+f]=r.config?.opus?{frameDuration:r.config.opus.frameDuration,application:r.config.opus.application??null}:null;}catch(e){o['enc'+f]='err '+e.message;}}
  try{o.decOk=(await scope.AudioDecoder.isConfigSupported({codec:'opus',sampleRate:48000,numberOfChannels:2})).supported;}catch(e){o.decOk='err '+e.message;}
  for(const f of[10,5]){try{const chunks=[],outs=[];let t0=null,tFirst=null,dFirst=null;
   const dec=new scope.AudioDecoder({output:d=>{outs.push(d.numberOfFrames);if(dFirst===null)dFirst=performance.now()-t0;d.close();},error:e=>{o['run'+f]='dec err '+e.message;}});dec.configure({codec:'opus',sampleRate:48000,numberOfChannels:2});
   const enc=new scope.AudioEncoder({output:c=>{if(tFirst===null)tFirst=performance.now()-t0;chunks.push(c.byteLength);dec.decode(c);},error:e=>{o['run'+f]='enc err '+e.message;}});enc.configure(cfg(f));
   t0=performance.now();for(let k=0;k<94;k++){const s=new Float32Array(1024);for(let i=0;i<512;i++){const v=.3*Math.sin((k*512+i)*.05)+.1*Math.sin((k*512+i)*.31);s[2*i]=v;s[2*i+1]=v*.8;}const a=new scope.AudioData({format:'f32',sampleRate:48000,numberOfFrames:512,numberOfChannels:2,timestamp:Math.round(k*512/48*1000),data:s});enc.encode(a);a.close();}
   await enc.flush();await dec.flush();const bytes=chunks.reduce((a,b)=>a+b,0);o['run'+f]??={chunks:chunks.length,kbit:Math.round(bytes*8/1000/(94*512/48000)),framesOut:outs.reduce((a,b)=>a+b,0),firstEncMs:Math.round(tFirst),firstDecMs:Math.round(dFirst),frameSizes:[...new Set(outs)].slice(0,4)};enc.close();dec.close();}catch(e){o['run'+f]='err '+e.message;}}
  return o;};
 const page=await run(globalThis);
 let worker=null;try{const src='('+run.toString()+')(self).then(r=>postMessage(r),e=>postMessage({error:String(e)}));';const w=new Worker(URL.createObjectURL(new Blob([src],{type:'text/javascript'})));worker=await new Promise(r=>{w.onmessage=e=>r(e.data);w.onerror=e=>r({error:e.message});setTimeout(()=>r({error:'timeout'}),20000);});w.terminate();}catch(e){worker={error:String(e)};}
 return JSON.stringify({page,worker});};
let out;
if(G==='safari'){const {Builder}=await import('selenium-webdriver');const d=await new Builder().forBrowser('safari').build();try{await d.get(URL_);await d.manage().setTimeouts({script:60000});out=await d.executeAsyncScript(`const cb=arguments[arguments.length-1];(${probe.toString()})().then(cb,e=>cb(String(e)));`);}finally{await d.quit();}}
else{const {chromium,firefox,webkit}=await import('playwright');const eng=G==='firefox'?firefox:G==='webkit'?webkit:chromium;const b=await eng.launch(G==='chrome'||G==='edge'?{channel:G==='edge'?'msedge':'chrome'}:{});const p=await (await b.newContext()).newPage();await p.goto(URL_);out=await p.evaluate(probe);await b.close();}
console.log('WEBCODECS',G,process.platform,out);
