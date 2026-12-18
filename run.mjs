// One headless Chrome, a static server for the Connect modules, results by POST. usage: node run.mjs <public dir> <page.html>
import {createServer} from 'node:http';import {readFile,mkdtemp,rm} from 'node:fs/promises';import {join,normalize} from 'node:path';import {spawn} from 'node:child_process';import {tmpdir} from 'node:os';
const [pub,page]=process.argv.slice(2),type={js:'text/javascript',html:'text/html',wasm:'application/wasm',css:'text/css'};let done;const finished=new Promise(r=>done=r);
const server=createServer(async(q,s)=>{if(q.method==='POST'){let b='';for await(const c of q)b+=c;s.end();if(q.url==='/log')console.log(b);else done(b);return;}
 const p=q.url.split('?')[0],f=p==='/'?page:join(pub,normalize(p));try{const b=await readFile(f);s.writeHead(200,{'Content-Type':type[f.split('.').pop()]??'application/octet-stream'}).end(b);}catch{s.writeHead(404).end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const dir=await mkdtemp(join(tmpdir(),'glare-'));
const c=spawn(process.env.CHROME,['--headless=new','--no-sandbox','--mute-audio','--no-first-run','--allow-loopback-in-peer-connection','--user-data-dir='+dir,'--autoplay-policy=no-user-gesture-required','--disable-features=WebRtcHideLocalIpsWithMdns','http://127.0.0.1:'+server.address().port+'/'],{stdio:'ignore'});
const t=setTimeout(()=>done('ZEIT'),900000);console.log(await finished);clearTimeout(t);c.kill();await new Promise(r=>c.once('exit',r));server.close();await rm(dir,{recursive:true,force:true}).catch(()=>{});process.exit(0);
