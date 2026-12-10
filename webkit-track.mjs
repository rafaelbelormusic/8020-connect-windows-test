// Does WebKit reuse a sender after removeTrack+addTrack (same MediaStream)? Compared with Chromium. Lesson 10.12.2026 15:42.
import {webkit,chromium} from 'playwright';import http from 'node:http';
const srv=http.createServer((q,r)=>{r.setHeader('content-type','text/html');r.end('<!doctype html><button>x</button>');}).listen(8123);
for(const [n,t] of [['webkit',webkit],['chromium',chromium]])try{const b=await t.launch(),p=await b.newPage();await p.goto('http://127.0.0.1:8123/');await p.click('button');
console.log(n,b.version(),await p.evaluate(async()=>{if(!window.RTCPeerConnection)return 'kein WebRTC';const a=new RTCPeerConnection(),c=new RTCPeerConnection(),seen=[];c.ontrack=e=>seen.push(e.transceiver.mid);
 const cx=new AudioContext(),mk=()=>cx.createMediaStreamDestination().stream.getAudioTracks()[0],s=new MediaStream([mk()]);
 const neg=async()=>{await a.setLocalDescription(await a.createOffer());await c.setRemoteDescription(a.localDescription);await c.setLocalDescription(await c.createAnswer());await a.setRemoteDescription(c.localDescription);};
 const snd=a.addTrack(s.getAudioTracks()[0],s);await neg();const erst=[...seen];a.removeTrack(snd);const t2=mk();s.removeTrack(s.getAudioTracks()[0]);s.addTrack(t2);const s2=a.addTrack(t2,s);await neg();
 return JSON.stringify({gleicherSender:s2===snd,transceiver:a.getTransceivers().length,trackEreignisseErst:erst,trackEreignisseDanach:seen.slice(erst.length)});}));await b.close();}catch(e){console.log(n,'FEHLER',String(e.message).slice(0,300));}
process.exit(0);
