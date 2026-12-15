import{directProbeConfig}from'./qa-direct-config-r155.js';
import{opusStereoSdp}from'./opus-stereo.js';
const $=id=>document.getElementById(id),query=new URLSearchParams(location.search),port=query.get('turn-proxy'),requested=query.get('packet-ms')??'default';
if(!['default','10','5'].includes(requested)||!port)throw Error('Explicit own proxy and packet-time trial required');
let cancelled=false,running=false,objectURL;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function api(path,body,access){const response=await fetch(path,{method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json'}:{}),...(access?{Authorization:'Bearer '+access.token}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000)});if(!response.ok)throw Error('OWN_HTTP_'+response.status);return response.json();}
function receiverDescription(sdp){
 let value=opusStereoSdp(sdp);if(requested==='default')return value;
 const eol=value.includes('\r\n')?'\r\n':'\n',sections=[];let section=[];
 for(const line of value.split(/\r?\n/)){if(line.startsWith('m=')){sections.push(section);section=[];}section.push(line);}sections.push(section);
 return sections.map(lines=>{if(!lines[0]?.startsWith('m=audio '))return lines;const filtered=lines.filter(line=>!/^a=(?:maxptime|ptime):/.test(line));const at=filtered.at(-1)===''?filtered.length-1:filtered.length;filtered.splice(at,0,'a=ptime:'+requested,'a=maxptime:'+requested);return filtered;}).flat().join(eol);
}
async function summary(pc){const stats=await pc.getStats(),all=[...stats.values()],transport=all.find(s=>s.type==='transport'&&s.selectedCandidatePairId),pair=transport&&stats.get(transport.selectedCandidatePairId);return{state:pc.connectionState,localRelay:pair?stats.get(pair.localCandidateId)?.candidateType:null,remoteRelay:pair?stats.get(pair.remoteCandidateId)?.candidateType:null,audio:all.filter(s=>['inbound-rtp','outbound-rtp'].includes(s.type)&&s.kind==='audio').map(s=>({type:s.type,codec:stats.get(s.codecId)?.mimeType,clockRate:stats.get(s.codecId)?.clockRate,packetsSent:s.packetsSent,packetsReceived:s.packetsReceived,packetsLost:s.packetsLost,bytesSent:s.bytesSent,totalAudioEnergy:s.totalAudioEnergy,totalSamplesReceived:s.totalSamplesReceived,concealedSamples:s.concealedSamples,jitterBufferDelay:s.jitterBufferDelay,jitterBufferEmittedCount:s.jitterBufferEmittedCount,timestamp:s.timestamp}))};}
$('stop').onclick=()=>{cancelled=true;$('status').textContent='Wird beendet …';};
$('start').onclick=async()=>{
 if(running)return;running=true;cancelled=false;$('start').disabled=true;$('stop').disabled=false;$('save').hidden=true;
 let access,context,sender,receiver,stream,decodedNode,decodedRequest=0,oscillators=[],nodes=[],elements=[],errors=[];
 async function decodedSnapshot(){if(!decodedNode)return null;return new Promise((resolve,reject)=>{const id=++decodedRequest,timer=setTimeout(()=>reject(Error('DECODE_PROBE_TIMEOUT')),2000);decodedNode.port.onmessage=event=>{if(event.data.id===id){clearTimeout(timer);resolve(event.data);}};decodedNode.port.postMessage({id});});}
 const report={revision:'r272',probeVersion:3,requestedPacketMs:requested,userAgent:navigator.userAgent,scope:'Synthetic continuous stereo in one actual browser, two relay-only peers through own school TURN/proxy. Sender timestamp-step measurement and silent decoded-signal counter; no physical microphone, musical quality, dropout improvement or acoustic latency claim.',startedAt:Date.now(),samples:[]};
 try{
  $('status').textContent='Verbindung wird aufgebaut …';
  context=new AudioContext({sampleRate:48000,latencyHint:'interactive'});await context.resume();if(context.state!=='running')throw Error('AUDIO_CONTEXT_NOT_RUNNING');report.audioContextRate=context.sampleRate;await context.audioWorklet.addModule('/qa-packet-meter-r272.js');
  const merge=context.createChannelMerger(2),destination=context.createMediaStreamDestination();merge.connect(destination);stream=destination.stream;nodes.push(merge,destination);
  for(const [channel,frequency]of[330,550].entries()){const oscillator=context.createOscillator(),gain=context.createGain();oscillator.frequency.value=frequency;gain.gain.value=.15;oscillator.connect(gain);gain.connect(merge,0,channel);oscillator.start();oscillators.push(oscillator);nodes.push(gain);}
  access=await api('/api/enter',{room:'qa-native254-'+crypto.randomUUID().replaceAll('-','').slice(0,16),name:'PRÜFUNG Paketzeit r272',requestId:crypto.randomUUID(),selectedDevices:{microphone:false,camera:false}});if(access.role!=='host')throw Error('OWN_NEW_ROOM_REQUIRED');
  const config=directProbeConfig(await api('/api/config',null,access),port);sender=new RTCPeerConnection(config);receiver=new RTCPeerConnection(config);
  // Candidate delivery is deferred until the opposite description is present.
  const pending=new Map([[sender,[]],[receiver,[]]]);
  for(const [from,to]of[[sender,receiver],[receiver,sender]])from.onicecandidate=({candidate})=>{if(candidate){if(to.remoteDescription)void to.addIceCandidate(candidate).catch(()=>errors.push('ICE_ADD'));else pending.get(to).push(candidate);}};
  receiver.ontrack=event=>{const remote=event.streams[0],anchor=document.createElement('audio');anchor.muted=true;anchor.autoplay=true;anchor.srcObject=remote;anchor.hidden=true;document.body.append(anchor);elements.push(anchor);void anchor.play().catch(()=>errors.push('MEDIA_START'));const input=context.createMediaStreamSource(remote);decodedNode=new AudioWorkletNode(context,'qa-packet-meter-r272',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],channelCount:2,channelCountMode:'explicit',channelInterpretation:'discrete'});input.connect(decodedNode);decodedNode.connect(context.destination);nodes.push(input,decodedNode);};
  const track=stream.getAudioTracks()[0];report.captureSettings=track.getSettings();sender.addTrack(track,stream);
  await sender.setLocalDescription({type:'offer',sdp:opusStereoSdp((await sender.createOffer()).sdp)});await receiver.setRemoteDescription(sender.localDescription);for(const c of pending.get(receiver).splice(0))await receiver.addIceCandidate(c);
  const answer=receiverDescription((await receiver.createAnswer()).sdp);report.negotiation={ptime:answer.split(/\r?\n/).filter(l=>/^a=(?:maxptime|ptime):/.test(l)),opus:answer.split(/\r?\n/).filter(l=>/^a=rtpmap:\d+ opus\//i.test(l))};await receiver.setLocalDescription({type:'answer',sdp:answer});await sender.setRemoteDescription(receiver.localDescription);for(const c of pending.get(sender).splice(0))await sender.addIceCandidate(c);
  const deadline=Date.now()+20000;while(sender.connectionState!=='connected'||receiver.connectionState!=='connected'){if(cancelled)throw Error('CANCELLED');if(Date.now()>deadline)throw Error('CONNECT_DEADLINE');await sleep(100);}
  for(let second=0;second<=30;second++){if(cancelled)throw Error('CANCELLED');const sample={at:Date.now(),sender:await summary(sender),receiver:await summary(receiver),decoded:await decodedSnapshot()};report.samples.push(sample);if(sample.sender.localRelay!=='relay'||sample.receiver.localRelay!=='relay')throw Error('RELAY_REQUIRED');$('status').textContent=requested+' ms · '+second+'/30 s';if(second<30)await sleep(1000);}
  const decoded=report.samples.at(-1).decoded;if(!decoded||decoded.frames<480000||decoded.leftEnergy<=0||decoded.rightEnergy<=0)throw Error('STEREO_DECODE_NOT_CONFIRMED');
  report.complete=true;
 }catch(error){report.complete=false;report.error=error.message;}
 finally{
  for(const peer of[sender,receiver])if(peer){peer.onicecandidate=null;peer.ontrack=null;peer.close();}
  for(const oscillator of oscillators)oscillator.stop();for(const node of nodes)node.disconnect();for(const element of elements){element.pause();element.srcObject=null;element.remove();}for(const track of stream?.getTracks()??[])track.stop();if(context)await context.close();
  if(access)try{report.ownRoomEnded=(await api('/api/end-room',{},access)).ended===true;}catch{report.ownRoomEnded=false;}
  report.iceErrors=errors.length;report.endedAt=Date.now();$('report').textContent=JSON.stringify(report,null,2);if(objectURL)URL.revokeObjectURL(objectURL);objectURL=URL.createObjectURL(new Blob([$('report').textContent],{type:'application/json'}));$('save').href=objectURL;$('save').download='qa-packet-time-r272-'+requested+'.json';$('save').hidden=false;$('stop').disabled=true;$('start').disabled=false;running=false;$('status').textContent=report.complete&&report.ownRoomEnded?'Prüfung beendet; eigener Raum geschlossen.':'Prüfung nicht vollständig: '+(report.error??'Raumabschluss prüfen');
 }
};
