import {directMediaLanes,laneKey,selectDirectPlayback,directRecordingStream,directPlaybackTrial} from './qa-media-lanes-r157.js';
import {setAudioReceiverTarget} from './qa-receiver-target-r156.js';
import {receiverBufferTrial as receiverTargetTrial} from './qa-receiver-buffer-r180.js';
import {videoSendSnapshot} from './video-stats.js';
import {directProbeConfig} from './qa-direct-config-r155.js';
import {SignalingSession} from './signaling-session.js';
import {FrameMultiPeer,multiFrameTrial} from './qa-frame-multi-peer-r176.js';
const $=id=>document.getElementById(id),query=new URLSearchParams(location.search),host=query.get('role')==='host';
if(!location.pathname.endsWith('/qa-receiver-multi-r180.html'))throw Error('Nur eigene Prüfseite');
const comparison=false;let listeningChoice='combined',playbackTrial=null;
$('path-setting').hidden=!host||!comparison;$('path-trial').hidden=!host||!comparison;
$('motion-reference').hidden=query.get('motion')!=='1';$('buffer-setting').hidden=!host;$('buffer-order-setting').hidden=!host;$('buffer-trial').hidden=!host;$('second-input-setting').hidden=host;
$('send-audio').checked=!host;$('name').value=host?'PRÜFUNG Direkt Gastgeber':'PRÜFUNG Direkt Gast';
$('room').value=query.get('room')??'qa-direkt154-'+crypto.randomUUID().replaceAll('-','').slice(0,8);
let access=null,connection=null,local=null,config=null,closed=true,recording=null,recorded=null,downloadRequested=false,previewUrl=null,serial=Promise.resolve(),statsBusy=false,pendingDownloadName=null;
let audioBufferTarget=null,bufferTrial=null,recording2=null,recorded2=null,downloadRequested2=false,recordChunks2=[],recordStarted2=0;
const peers=new Map(),events=[],samples=[];let sampleTimer;
const note=(type,value={})=>events.push({type,at:Date.now(),...value}),status=text=>$('status').textContent=text;
const fail=error=>{note('error',{name:error.name,message:String(error.message).slice(0,180)});status(error.message);};
async function api(path,body){const response=await fetch(path,{...(body?{method:'POST',body:JSON.stringify(body)}:{}),headers:{...(body?{'Content-Type':'application/json'}:{}),...(access?{Authorization:'Bearer '+access.token}:{})}});const value=await response.json();if(!response.ok)throw Error(value.error??'Prüfanfrage fehlgeschlagen');return value;}
function settings(stream){return stream.getTracks().map(track=>{const s=track.getSettings();return{kind:track.kind,label:track.label,readyState:track.readyState,enabled:track.enabled,...Object.fromEntries(['channelCount','sampleRate','echoCancellation','noiseSuppression','autoGainControl','width','height','frameRate'].filter(k=>s[k]!==undefined).map(k=>[k,s[k]]))};});}
async function devices(){
 const grant=await navigator.mediaDevices.getUserMedia({audio:!host,video:true});grant.getTracks().forEach(t=>t.stop());
 const all=await navigator.mediaDevices.enumerateDevices();
 for(const [id,kind,wanted]of[['input','audioinput','BlackHole 2ch'],['input2','audioinput','BlackHole 16ch'],['output','audiooutput',host?'BlackHole 64ch':'Default'],['camera','videoinput','Rafa Virtual Cam 2']]){
  const select=$(id);select.replaceChildren();if(id==='output')select.append(new Option('Systemausgabe','default'));
  for(const d of all.filter(d=>d.kind===kind))select.append(new Option(d.label||kind,d.deviceId));
  const pick=[...select.options].find(o=>o.text.includes(wanted));if(pick)select.value=pick.value;
 }
 $('start').disabled=false;status('Quellen verfügbar');
}
async function output(element){const sink=$('output').value;if(element.setSinkId)await element.setSinkId(sink==='default'?'':sink);else if(sink!=='default')throw Error('Gezielte Ausgabe hier nicht verfügbar');}
async function peer(member){
 if(closed)return;
 for(const plan of directMediaLanes(local,comparison)){
  const key=laneKey(member.id,plan.lane,comparison);if(peers.has(key))continue;
  const element=document.createElement(plan.lane==='audio'?'audio':'video');element.autoplay=true;element.playsInline=true;element.controls=true;element.setAttribute('aria-label','Direkter Empfang '+plan.lane+' '+member.name);await output(element);if(closed)return;
  $('videos').append(element);const value=new FrameMultiPeer({mixEnabled:host,expectedAudioTracks:2,id:member.id,self:access.id,stream:plan.stream,receiveAudio:plan.receiveAudio,config,element,onFrameReady:()=>{note('frame-output-ready');status('RTP-Frame-Ausgabe bereit');$('frame-trial').disabled=false;},send:payload=>connection.send({type:'signal',to:member.id,payload:{...payload,lane:plan.lane}}),onError:fail});
  Object.assign(value,{participantId:member.id,mediaLane:plan.lane});peers.set(key,value);
  value.pc.addEventListener('track',()=>{if(closed||peers.get(key)!==value)return;try{note('receiver-buffer-applied',{lane:plan.lane,...setAudioReceiverTarget(value.pc,audioBufferTarget)});selectDirectPlayback(peers.values(),listeningChoice);}catch(error){fail(error);}});
 }
 selectDirectPlayback(peers.values(),listeningChoice);
}
async function message(value){
 if(closed)return;
 if(value.type==='waiting'){status('Warteraum');return;}
 if(value.type==='admitted'){connection.stop();connect();return;}
 if(value.type==='welcome'){const supplied=await api('/api/config');config=directProbeConfig(supplied,query.get('turn-proxy'));for(const member of value.peers)await peer(member);status('Raumzugang bestätigt');$('record').disabled=false;return;}
 if(value.type==='peer-joined'){await peer(value.peer);return;}
 if(value.type==='peer-left'){for(const [key,p]of peers)if(p.participantId===value.id){p.close();p.element.remove();peers.delete(key);}return;}
 if(value.type==='signal'){const p=peers.get(laneKey(value.from,value.payload?.lane??'combined',comparison));if(!p)throw Error('Signal vor Teilnehmerbestätigung');await p.receive(value.payload);return;}
 if(value.type==='waiting-list'){
  $('waiting').replaceChildren();for(const person of value.waiting){const row=document.createElement('div'),button=document.createElement('button');row.textContent=person.name;button.textContent='Hereinlassen';button.onclick=async()=>{button.disabled=true;try{await api('/api/admit',{id:person.id});}catch(error){button.disabled=false;fail(error);}};row.append(button);$('waiting').append(row);}return;
 }
}
function chooseBufferTarget(requested){
 try{for(const p of peers.values()){const receipt=setAudioReceiverTarget(p.pc,requested);note('receiver-buffer-applied',receipt);if(receipt.supported===false)throw Error('Puffer-Pruefziel hier nicht unterstuetzt');}audioBufferTarget=requested;$('buffer-target').value=requested===null?'auto':String(requested);}
 catch(error){for(const p of peers.values())try{setAudioReceiverTarget(p.pc,audioBufferTarget);}catch{}throw error;}
}
$('buffer-target').onchange=()=>{try{const requested=$('buffer-target').value==='auto'?null:Number($('buffer-target').value);chooseBufferTarget(requested);note('receiver-buffer-selected',{requestedMs:requested});status(requested===null?'Puffer: Auto':'Puffer-Pruefziel: '+requested+' ms');}catch(error){$('buffer-target').value=audioBufferTarget===null?'auto':String(audioBufferTarget);fail(error);}};
$('buffer-trial').onclick=()=>{
 if(bufferTrial||!host||closed||recording?.state!=='recording')return fail(Error('Zuerst Empfangsaufnahme starten'));
 if(![...peers.values()].some(p=>p.remoteStream?.getAudioTracks().length))return fail(Error('Direktes Empfangsaudio fehlt'));
 $('buffer-target').disabled=true;$('buffer-order').disabled=true;$('buffer-trial').disabled=true;const reverse=$('buffer-order').value==='reverse';
 bufferTrial=receiverTargetTrial({reverse,warmupMs:reverse?60000:0,onWarmup:value=>{note('receiver-buffer-warmup',value);status('Aufwärmen: 60 s · 120 ms');},apply:chooseBufferTarget,current:()=>!closed&&recording?.state==='recording',onPhase:value=>{note('receiver-buffer-phase',value);status(value.requestedMs===null?'Puffervergleich: Auto':'Puffervergleich: '+value.requestedMs+' ms');},onFinish:value=>note('receiver-buffer-trial-stop',value)});
 bufferTrial.done.then(async completed=>{if(!closed){chooseBufferTarget(null);if(completed)await stopRecord();status(completed?'Puffervergleich und Aufnahme beendet':'Puffervergleich abgebrochen');}}).catch(fail).finally(()=>{bufferTrial=null;$('buffer-order').disabled=false;$('buffer-target').disabled=false;$('buffer-trial').disabled=false;});
};
function choosePlayback(choice){selectDirectPlayback(peers.values(),choice);listeningChoice=choice;$('path-choice').value=choice;note('direct-playback-selected',{choice});}
$('path-choice').onchange=()=>{try{choosePlayback($('path-choice').value);}catch(error){fail(error);}};
$('path-trial').onclick=()=>{
 if(playbackTrial||!comparison||!host||closed||recording?.state!=='recording')return fail(Error('Zuerst Empfangsaufnahme starten'));
 try{directRecordingStream(peers.values(),true);if(![...peers.values()].some(p=>p.mediaLane==='combined'&&p.remoteStream?.getAudioTracks().length))throw Error('Gemeinsamer Vergleichsempfang fehlt');}catch(error){fail(error);return;}
 $('path-choice').disabled=true;$('path-trial').disabled=true;const trialRecorder=recording;
 playbackTrial=directPlaybackTrial({apply:choosePlayback,current:()=>!closed&&recording===trialRecorder&&recording?.state==='recording',onPhase:value=>{note('direct-playback-phase',value);status(value.choice==='combined'?'Hoervergleich: gemeinsam':'Hoervergleich: getrennt');},onFinish:value=>note('direct-playback-trial-stop',value)});
 playbackTrial.done.then(async done=>{if(!closed&&recording===trialRecorder){choosePlayback('combined');if(done&&recording?.state==='recording'){await stopRecord();status('Hoervergleich und Aufnahme beendet');}}}).catch(fail).finally(()=>{playbackTrial=null;$('path-choice').disabled=closed;$('path-trial').disabled=closed;});
};
let frameTrial=null;
$('frame-trial').hidden=true;$('frame-trial').onclick=()=>{
 if(frameTrial||!host||closed||recording?.state!=='recording')return fail(Error('Zuerst Empfangsaufnahme starten'));
 const values=[...peers.values()];if(values.length!==1||!values[0].frameReady)return fail(Error('Genau eine bestätigte RTP-Frame-Quelle erforderlich'));
 $('frame-trial').disabled=true;const activeRecording=recording;
 frameTrial=multiFrameTrial({current:()=>!closed&&recording===activeRecording&&recording.state==='recording',apply:({frames,db,muted})=>{for(const p of peers.values()){p.setFrameGain(db);muted.forEach((v,i)=>p.muteFrameSource(i,v));p.chooseFrames(frames);}},onPhase:phase=>{note('frame-output-phase',phase);status('Ausgangsvergleich: '+phase.name);},onFinish:value=>note('frame-output-finished',value),onError:fail});
 frameTrial.done.then(async completed=>{if(completed){await stopRecord();status('RTP-Summenvergleich beendet');}}).catch(fail).finally(()=>{frameTrial=null;});
};
function connect(){connection=new SignalingSession({url:location.origin.replace(/^http/,'ws')+'/signal',token:()=>access.token,onMessage:value=>{serial=serial.then(()=>message(value)).catch(fail);},onState:value=>note('signaling',{state:value}),onDisconnect:()=>{for(const p of peers.values()){p.close();p.element.remove();}peers.clear();},onEnded:()=>{void finishMedia();status('Der Host hat den Call beendet.');},onError:fail});connection.start();}
$('start').onclick=async()=>{
 if(!/^qa-direkt154-[a-z0-9]{8}$/.test($('room').value))return fail(Error('Nur ausdrücklich benannten Prüfraum verwenden'));
 $('start').disabled=true;status('Verbindung wird vorbereitet …');
 try{
  if(!host&&$('input').value===$('input2').value)throw Error('Zwei unterschiedliche Audioeingänge wählen');
  const audio=$('send-audio').checked?{deviceId:{exact:$('input').value},channelCount:{exact:2},sampleRate:{ideal:48000},echoCancellation:false,noiseSuppression:false,autoGainControl:false}:false;
  local=await navigator.mediaDevices.getUserMedia({audio,video:{deviceId:{exact:$('camera').value},width:{ideal:1920},height:{ideal:1080},frameRate:{ideal:30}}});
  if(audio){const second=await navigator.mediaDevices.getUserMedia({audio:{...audio,deviceId:{exact:$('input2').value}},video:false});for(const t of second.getAudioTracks())local.addTrack(t);}
  if(audio&&local.getAudioTracks().some(t=>t.getSettings().channelCount!==2))throw Error('Direkter Stereo-Eingang nicht bestätigt');
  $('local').srcObject=local;note('capture',{settings:settings(local)});
  access=await api('/api/enter',{room:$('room').value,name:$('name').value,requestId:crypto.randomUUID(),selectedDevices:{microphone:!!audio,camera:true}});
  closed=false;for(const id of ['name','room','input','input2','output','camera','send-audio'])$(id).disabled=true;$('end').disabled=false;connect();sampleTimer=setInterval(()=>void sample(),1000);
 }catch(error){local?.getTracks().forEach(t=>t.stop());local=null;$('start').disabled=false;fail(error);}
};
async function sample(){if(statsBusy||closed||samples.length>=600)return;statsBusy=true;try{const row={at:Date.now(),local:local?settings(local):[],recording:recording?.state==='recording',peers:[]};for(const p of peers.values()){const stats=await p.pc.getStats(),audio=[];stats.forEach(s=>{if(s.type==='inbound-rtp'&&s.kind==='audio')audio.push({ssrc:s.ssrc,mid:s.mid,trackIdentifier:s.trackIdentifier,sourceIndex:p.sourceOrder?.findIndex(v=>v.track.id===s.trackIdentifier),clockRate:stats.get(s.codecId)?.clockRate,channels:stats.get(s.codecId)?.channels,packetsDiscarded:s.packetsDiscarded,silentConcealedSamples:s.silentConcealedSamples,packetsReceived:s.packetsReceived,packetsLost:s.packetsLost,concealedSamples:s.concealedSamples,totalSamplesReceived:s.totalSamplesReceived,jitter:s.jitter,jitterBufferDelay:s.jitterBufferDelay,jitterBufferTargetDelay:s.jitterBufferTargetDelay,jitterBufferMinimumDelay:s.jitterBufferMinimumDelay,insertedSamplesForDeceleration:s.insertedSamplesForDeceleration,removedSamplesForAcceleration:s.removedSamplesForAcceleration,concealmentEvents:s.concealmentEvents,jitterBufferEmittedCount:s.jitterBufferEmittedCount,codec:stats.get(s.codecId)?.mimeType});});row.peers.push({lane:p.mediaLane,listeningChoice,volume:p.element.volume,connection:p.pc.connectionState,ice:p.pc.iceConnectionState,usesSctp:p.pc.sctp!==null,exactInputTracks:p.pc.getSenders().filter(s=>s.track).every(s=>local.getTracks().includes(s.track)),exactRemoteStream:p.element.srcObject===p.remoteStream,frameReady:p.frameReady,frameStats:p.frameStats,mixSources:p.sourceOrder?.map((v,i)=>({index:i,mid:v.mid})),listeningFrames:p.listeningFrames,route:(()=>{let pair=null;stats.forEach(s=>{if(s.type==='transport'&&s.selectedCandidatePairId)pair=stats.get(s.selectedCandidatePairId);});if(!pair)return null;const l=stats.get(pair.localCandidateId),r=stats.get(pair.remoteCandidateId);return{localType:l?.candidateType,remoteType:r?.candidateType,protocol:l?.protocol,relayProtocol:l?.relayProtocol,currentRoundTripTime:pair.currentRoundTripTime};})(),audioBufferTarget,receiverTargets:p.pc.getReceivers().filter(r=>r.track?.kind==='audio').map(r=>({supported:'jitterBufferTarget'in r,requestedMs:r.jitterBufferTarget??null})),videoSend:videoSendSnapshot(stats,p.pc.getTransceivers()),videoReceive:[...stats.values()].filter(s=>s.type==='inbound-rtp'&&s.kind==='video').map(s=>({framesReceived:s.framesReceived,framesDecoded:s.framesDecoded,framesDropped:s.framesDropped,framesPerSecond:s.framesPerSecond,freezeCount:s.freezeCount,totalFreezesDuration:s.totalFreezesDuration,frameWidth:s.frameWidth,frameHeight:s.frameHeight})),videoTime:p.element.currentTime,videoWidth:p.element.videoWidth,videoHeight:p.element.videoHeight,paused:p.element.paused,audio});}samples.push(row);}catch(error){fail(error);}finally{statsBusy=false;}}
$('play').onclick=()=>{if(!peers.size)return fail(Error('Noch kein Empfang vorhanden'));return Promise.all([...peers.values()].map(async p=>{await output(p.element);await p.element.play();})).then(()=>status('Wiedergabe gestartet')).catch(fail);};
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);}
$('report').onclick=()=>download(new Blob([JSON.stringify({version:1,comparison,recordedPath:host?'mixed-audio+remote-video':'source0+video and separate original source1',scope:'Quarantined two remote RTP sources through protected AudioData mix. Receiver recording always mixed audio plus original received video. No normal call integration or lesson acceptance.',events,samples},null,2)],{type:'application/json'}),'8020-Receiver-Buffer-r180-'+Date.now()+'.json');
let recordChunks=[],recordStarted=0,recordStopped=null;
async function stopRecord(){playbackTrial?.cancel();bufferTrial?.cancel();if(recording?.state!=='recording'&&recording2?.state!=='recording')return;await Promise.all([recording,recording2].filter(r=>r?.state==='recording').map(recorder=>new Promise((resolve,reject)=>{recorder.addEventListener('stop',resolve,{once:true});recorder.addEventListener('error',e=>reject(e.error),{once:true});recorder.stop();})));}
$('record').onclick=async()=>{
 try{if(recording?.state==='recording'){await stopRecord();return;}
  if(recorded&&!downloadRequested||recorded2&&!downloadRequested2)throw Error('Zuerst vorherige Aufnahme speichern');
  const stream=host?[...peers.values()][0]?.recordingStream():new MediaStream([local.getAudioTracks()[0],...local.getVideoTracks()]);
  if(!stream?.getAudioTracks().length)throw Error('Kein direktes Audio zum Aufnehmen');
  const mime=['video/webm;codecs=vp8,opus','video/webm','video/mp4'].find(value=>MediaRecorder.isTypeSupported(value));if(!mime)throw Error('Aufnahmeformat nicht verfügbar');
  recordChunks=[];recorded=null;downloadRequested=false;recordStarted=Date.now();recording=new MediaRecorder(stream,{mimeType:mime,audioBitsPerSecond:256000,videoBitsPerSecond:4000000});
  recording.ondataavailable=({data})=>{if(data.size)recordChunks.push(data);};recording.onerror=event=>fail(event.error);
  recording.onstop=()=>{recordStopped=Date.now();recorded=new Blob(recordChunks,{type:mime});recordChunks=[];if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=URL.createObjectURL(recorded);$('preview').src=previewUrl;$('preview').hidden=false;$('save').hidden=false;$('record').textContent='Aufnahme starten';note('recording-stop',{started:recordStarted,stopped:recordStopped,bytes:recorded.size,mime});status('Aufnahme beendet');};
  if(!host){recordChunks2=[];recorded2=null;downloadRequested2=false;recordStarted2=Date.now();recording2=new MediaRecorder(new MediaStream([local.getAudioTracks()[1]]),{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:256000});recording2.ondataavailable=({data})=>{if(data.size)recordChunks2.push(data);};recording2.onstop=()=>{recorded2=new Blob(recordChunks2,{type:recording2.mimeType});recordChunks2=[];$('save2').hidden=false;note('source2-recording-stop',{started:recordStarted2,stopped:Date.now(),bytes:recorded2.size});};recording2.start(1000);note('source2-recording-start',{started:recordStarted2});}
  recording.start(1000);$('record').textContent='Aufnahme beenden';$('save').hidden=true;note('recording-start',{started:recordStarted,mime});status('Aufnahme läuft');
 }catch(error){fail(error);}
};
$('save').onclick=()=>{if(!recorded?.size)return;const ext=recorded.type.startsWith('video/mp4')?'mp4':'webm';pendingDownloadName='8020-Connect-'+new Date(recordStarted).toISOString().replace(/[:.]/g,'-')+'.'+ext;download(recorded,pendingDownloadName);downloadRequested=true;$('save').textContent='Download angefordert';};
$('save2').onclick=()=>{if(!recorded2?.size)return;download(recorded2,'8020-Connect-'+new Date(recordStarted2).toISOString().replace(/[:.]/g,'-')+'-source2.webm');downloadRequested2=true;$('save2').textContent='Download 2 angefordert';};
window.connectDesktop?.onRecordingDownload?.(value=>{if(value.name!==pendingDownloadName)return;if(value.state==='completed'&&value.verified){$('save').textContent='Gespeichert';status('Aufnahme gespeichert');}else if(value.state==='failed')fail(Error(value.error));});
async function finishMedia(){frameTrial?.cancel();playbackTrial?.cancel();bufferTrial?.cancel();closed=true;clearInterval(sampleTimer);await stopRecord();for(const p of peers.values()){p.close();p.element.remove();}peers.clear();local?.getTracks().forEach(t=>t.stop());$('local').srcObject=null;$('record').disabled=true;$('end').disabled=true;}
$('end').onclick=async()=>{try{$('end').disabled=true;await stopRecord();await api(access.role==='host'?'/api/end-room':'/api/leave',{});connection.stop();await finishMedia();status('Prüfung beendet');}catch(error){$('end').disabled=false;fail(error);}};
$('home').onclick=event=>{if(recording?.state==='recording'||recorded&&!downloadRequested||recorded2&&!downloadRequested2||!closed){event.preventDefault();status('Zuerst Aufnahme sichern und Prüfung beenden');}};
addEventListener('beforeunload',event=>{if(recording?.state==='recording'||recorded&&!downloadRequested||recorded2&&!downloadRequested2){event.preventDefault();event.returnValue='';}});
devices().catch(fail);
