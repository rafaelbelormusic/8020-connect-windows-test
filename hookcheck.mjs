// Syntax check of the page hook in latency.mjs for every switch combination (run before pushing): node hookcheck.mjs
import fs from 'node:fs';
const src=fs.readFileSync(new URL('./latency.mjs',import.meta.url),'utf8'),m=/const hook=role=>`([\s\S]*?)`;\n\n\/\/ -{10} browsers/.exec(src);
for(const TW of [{},{ptime:'10',rate:'48000',jbt:'0'}])for(const MUSIC of [null,'AAAA'])for(const route of ['direct','relay'])for(const role of ['host','guest']){
 const GAP=2,CHIRP=.04,F0=600,F1=3500,LOOP_FRAMES=128,code=eval('(role=>`'+m[1]+'`)')(role);new Function(code);
 if(TW.ptime){const f=/p\.setRemoteDescription=d=>\{([\s\S]*?)return sr\(d\);\};/.exec(code)[1],PTIME=10,EV=console.log;let d={type:'offer',sdp:'v=0\r\nm=audio 9 X 111\r\na=rtpmap:111 opus/48000/2\r\na=ptime:20\r\nm=video 9 X 96\r\na=x\r\n'};eval(f);if(d.sdp!=='v=0\r\nm=audio 9 X 111\r\na=rtpmap:111 opus/48000/2\r\na=ptime:10\r\na=maxptime:10\r\nm=video 9 X 96\r\na=x\r\n')throw Error('ptime rewrite '+JSON.stringify(d.sdp));}}
console.log('hook ok');
