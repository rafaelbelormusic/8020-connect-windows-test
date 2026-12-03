// Per-sender codec choice (encodings[].codec) on a loopback pair: set H.264, remove it again,
// choose the first negotiated codec explicitly. Prints what the browser keeps and what it sends.
import {chromium,firefox} from 'playwright';
const B=process.env.BROWSER||'chrome',eng=B==='firefox'?firefox:chromium;
const b=await eng.launch(B==='firefox'?{firefoxUserPrefs:{'media.navigator.streams.fake':true,'media.navigator.permission.disabled':true}}:{channel:B==='edge'?'msedge':'chrome',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
const p=await (await b.newContext()).newPage();await p.goto('https://connect.8020musicschool.com:8443/build-commit.txt');
const out=await p.evaluate(async()=>{
 const log=[],wait=ms=>new Promise(r=>setTimeout(r,ms)),stream=await navigator.mediaDevices.getUserMedia({video:{width:640,height:360}});
 const a=new RTCPeerConnection(),c=new RTCPeerConnection();a.onicecandidate=e=>e.candidate&&c.addIceCandidate(e.candidate);c.onicecandidate=e=>e.candidate&&a.addIceCandidate(e.candidate);
 const sender=a.addTrack(stream.getVideoTracks()[0],stream);await a.setLocalDescription();await c.setRemoteDescription(a.localDescription);await c.setLocalDescription();await a.setRemoteDescription(c.localDescription);
 const sent=async()=>{await wait(2500);for(const r of (await a.getStats()).values())if(r.type==='outbound-rtp'&&r.kind==='video'){const st=await a.getStats();return (st.get(r.codecId)?.mimeType??'?')+' '+(r.encoderImplementation??'?')+' '+r.frameWidth+'x'+r.frameHeight+' frames '+r.framesEncoded;}return 'no outbound';};
 const kept=()=>JSON.stringify(sender.getParameters().encodings.map(e=>e.codec??null));
 const write=async(name,change)=>{const q=sender.getParameters();change(q);try{await sender.setParameters(q);log.push(name+': ok, kept '+kept()+', sends '+await sent());}catch(e){log.push(name+': REJECTED '+e.name+' '+e.message+', kept '+kept()+', sends '+await sent());}};
 const codecs=sender.getParameters().codecs??[];log.push('negotiated: '+codecs.map(x=>x.mimeType.replace('video/','')+(x.sdpFmtpLine&&/H264/i.test(x.mimeType)?'('+(/profile-level-id=(\w+)/.exec(x.sdpFmtpLine)?.[1])+'/'+(/packetization-mode=(\d)/.exec(x.sdpFmtpLine)?.[1])+')':'')).join(' '));log.push('start: kept '+kept()+', sends '+await sent());
 const h=codecs.find(x=>/h264/i.test(x.mimeType)&&/packetization-mode=1/.test(x.sdpFmtpLine??'')&&/42e01f/i.test(x.sdpFmtpLine??'')),first=codecs[0];
 try{const info=await navigator.mediaCapabilities.encodingInfo({type:'webrtc',video:{contentType:h.mimeType+';'+h.sdpFmtpLine,width:640,height:360,framerate:30,bitrate:1000000}});log.push('encodingInfo: '+JSON.stringify({supported:info.supported,powerEfficient:info.powerEfficient,smooth:info.smooth}));}catch(e){log.push('encodingInfo: '+e.name+' '+e.message);}
 if(!h){log.push('no H.264 negotiated');return log;}
 const pick=x=>({mimeType:x.mimeType,clockRate:x.clockRate,...(x.sdpFmtpLine?{sdpFmtpLine:x.sdpFmtpLine}:{})});
 await write('set h264',q=>{for(const e of q.encodings)e.codec=pick(h);});
 await write('scale only (codec passed back as read)',q=>{for(const e of q.encodings)e.scaleResolutionDownBy=2;});
 await write('delete codec',q=>{for(const e of q.encodings)delete e.codec;});
 await write('codec undefined',q=>{for(const e of q.encodings)e.codec=undefined;});
 await write('set first negotiated ('+first.mimeType+')',q=>{for(const e of q.encodings)e.codec=pick(first);});
 await write('set h264 again',q=>{for(const e of q.encodings)e.codec=pick(h);});
 await write('delete codec again',q=>{for(const e of q.encodings)delete e.codec;});
 return log;
}).catch(e=>['FEHLER '+e.message]);
for(const line of out)console.log('PROBE',B,process.platform,line);await b.close();
