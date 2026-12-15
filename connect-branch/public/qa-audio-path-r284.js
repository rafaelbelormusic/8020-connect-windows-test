import {reserveAudioFirst,readStatsBounded} from './qa-transport-order-r290.js';
import {observeDescriptions} from './qa-negotiation-trace-r288.js';
import {mountCatalogProbe} from './qa-catalog-r287.js';
import {exerciseNegotiation} from './qa-negotiation-r286.js';
import {senderPathProbe} from './qa-sender-path-r285.js';
// Separate diagnostic entry. Ordinary app pages never import this module.
export function receiverPreference(pc,target){
 if(![null,0,120].includes(target))throw Error('Ungültiger Prüfwert.');
 const receivers=pc.getReceivers().filter(r=>r.track?.kind==='audio');
 if(!receivers.length)return{pending:true,supported:null,target};
 if(receivers.some(r=>!('jitterBufferTarget'in r)))return{pending:false,supported:false,target};
 const old=receivers.map(r=>r.jitterBufferTarget);
 try{for(const r of receivers)r.jitterBufferTarget=target;
  if(receivers.some(r=>r.jitterBufferTarget!==target))throw Error('Prüfwert nicht bestätigt.');
  return{pending:false,supported:true,target,readback:receivers.map(r=>r.jitterBufferTarget)};
 }catch(error){for(let i=0;i<receivers.length;i++)try{receivers[i].jitterBufferTarget=old[i];}catch{}throw error;}
}
export function receiverInterval(previous,current){
 const n=current.jitterBufferEmittedCount-previous.jitterBufferEmittedCount;
 const keys=['jitterBufferDelay','jitterBufferTargetDelay','jitterBufferMinimumDelay'];
 if(!Number.isFinite(n)||n<=0)return null;
 const result={emitted:n};
 for(const key of keys){const a=previous[key],b=current[key];result[key+'Ms']=Number.isFinite(a)&&Number.isFinite(b)&&b>=a?1000*(b-a)/n:null;}
 return result;
}
export function mountReceiverProbe({root,document:doc=document,now=Date.now,schedule=setInterval,cancel=clearInterval}={}){
 const peers=new Map(),events=[],samples=[],previous=new Map();let target=null,busy=false,closed=false,senderProbe=null;
 const route=doc.createElement('button');route.type='button';route.setAttribute('aria-label','TURN für Prüfsitzung erzwingen');route.value='all';route.textContent='Weg: automatisch';route.setAttribute('aria-pressed','false');route.onclick=()=>{route.value=route.value==='all'?'relay':'all';route.textContent=route.value==='relay'?'Weg: TURN':'Weg: automatisch';route.setAttribute('aria-pressed',String(route.value==='relay'));};
 const audioFirst=doc.createElement('button');audioFirst.type='button';audioFirst.textContent='Audio zuerst · Diagnose';audioFirst.setAttribute('aria-pressed','false');audioFirst.onclick=()=>audioFirst.setAttribute('aria-pressed',String(audioFirst.getAttribute('aria-pressed')!=='true'));
 const select=doc.createElement('select'),status=doc.createElement('output'),roles=doc.createElement('output'),save=doc.createElement('button');roles.setAttribute('aria-label','SDP-Rollen der Prüfverbindung');
 select.setAttribute('aria-label','Empfangspuffer-Prüfziel');for(const[value,label]of[['auto','Auto'],['0','0 ms angefragt'],['120','120 ms Kontrollwert']]){const o=doc.createElement('option');o.value=value;o.textContent=label;select.append(o);}
 const senderSelect=doc.createElement('select');senderSelect.setAttribute('aria-label','Sendepfad-Prüfweg');
 for(const[value,label]of[['processed','Verarbeitet'],['raw','Direkter Eingang · Diagnose ohne Pegelbearbeitung']]){const o=doc.createElement('option');o.value=value;o.textContent=label;senderSelect.append(o);}
 senderSelect.onchange=async()=>{if(!senderProbe){status.textContent='Warte auf Audiogegenstelle.';senderSelect.value='processed';return;}senderSelect.disabled=true;try{const result=await senderProbe.select(senderSelect.value);record('sender-path',result);status.textContent='Prüfweg bestätigt: '+result.path;}catch(error){senderSelect.value=senderProbe.snapshot().path;status.textContent=error.message;record('sender-path-error',{message:error.message});}finally{senderSelect.disabled=false;}};
 const stress=doc.createElement('button');stress.textContent='Video-Aushandlung prüfen';
 stress.onclick=async()=>{stress.disabled=true;try{const pc=[...peers.keys()].find(pc=>pc.connectionState==='connected');if(!pc)throw Error('Verbundene Gegenstelle fehlt.');const result=await exerciseNegotiation(pc,{record,current:()=>!closed&&peers.has(pc)});status.textContent='Prüfwechsel abgeschlossen: '+result.finished;}catch(error){record('negotiation-test-error',{message:error.message});status.textContent=error.message;}finally{stress.disabled=false;}};
 const ice=doc.createElement('button');ice.textContent='ICE-Neusuche prüfen';ice.onclick=()=>{const pc=[...peers.keys()].find(pc=>pc.connectionState==='connected');if(!pc){status.textContent='Verbundene Gegenstelle fehlt.';return;}pc.restartIce();record('ice-restart-test',{phase:'requested'});status.textContent='ICE-Neusuche angefragt; Ergebnis im Prüfbericht prüfen.';};
 const renew=doc.createElement('button');renew.textContent='Relay-Zugang erneuern';renew.onclick=async()=>{renew.disabled=true;try{const entry=[...peers.values()].find(e=>e.refresh);if(!entry)throw Error('Prüfverbindung fehlt.');record('ice-config-refresh-test',{phase:'requested'});const result=await entry.refresh();record('ice-config-refresh-test',{phase:'returned',state:result.state});status.textContent='Zugangserneuerung: '+result.state;}catch(error){status.textContent=error.message;record('ice-config-refresh-test',{phase:'failed'});}finally{renew.disabled=false;}};
 save.textContent='Messbericht speichern';root.append(route,audioFirst,select,senderSelect,stress,ice,renew,save,status,roles);
 const record=(kind,value={})=>{if(events.length<20000)events.push({kind,at:now(),...value});};
 mountCatalogProbe({root,record,document:doc});
 const apply=(pc)=>{const result=receiverPreference(pc,target);record('receiver-preference',result);return result;};
 function change(value){
  const next=value==='auto'?null:Number(value),old=target;target=next;
  try{const results=[...peers.keys()].map(apply);if(results.some(r=>r.supported===false))throw Error('Prüfziel auf dieser Engine nicht unterstützt.');status.textContent=results.length?'Angefragt; tatsächliche Verzögerung separat messen.':'Warte auf Audiogegenstelle.';record('phase',{target});}
  catch(error){target=old;for(const pc of peers.keys())try{apply(pc);}catch{}select.value=old===null?'auto':String(old);status.textContent=error.message;record('error',{message:error.message});}
 }
 select.onchange=()=>change(select.value);
 function attach({pc,read,sender,refresh}){
  if(sender&&!senderProbe)senderProbe=senderPathProbe(sender);
  if(closed||peers.has(pc))return;const onTrack=()=>{try{apply(pc);}catch(error){record('error',{message:error.message});}};
  const onState=()=>{record('peer-state',{state:pc.connectionState,signaling:pc.signalingState});if(pc.connectionState==='closed'){pc.removeEventListener('track',onTrack);pc.removeEventListener('connectionstatechange',onState);peers.get(pc)?.stopTrace();peers.delete(pc);if(!peers.size){route.disabled=false;audioFirst.disabled=false;}}};
  const layout=reserveAudioFirst(pc,audioFirst.getAttribute('aria-pressed')==='true');record('initial-transport-order',layout);route.disabled=true;audioFirst.disabled=true;const key=crypto.randomUUID(),stopTrace=observeDescriptions(pc,(kind,value)=>record(kind,{peer:key,...value}));peers.set(pc,{read,refresh,onTrack,onState,key,stopTrace});record('peer-created',{key});pc.addEventListener('track',onTrack);pc.addEventListener('connectionstatechange',onState);onTrack();
 }
 async function sample(){if(closed||busy||samples.length>=14400)return;busy=true;
  try{for(const[pc,entry]of peers){if(pc.signalingState==='closed'){entry.stopTrace?.();pc.removeEventListener('track',entry.onTrack);pc.removeEventListener('connectionstatechange',entry.onState);peers.delete(pc);record('peer-retired',{peer:entry.key});continue;}const stats=await readStatsBounded(pc);if(closed||!peers.has(pc)||pc.signalingState==='closed')continue;
   const audio=[...stats.values()].filter(s=>s.type==='inbound-rtp'&&(s.kind??s.mediaType)==='audio').map(s=>{const key=entry.key+':'+s.id,old=previous.get(key);previous.set(key,s);return{...Object.fromEntries(['id','timestamp','packetsReceived','packetsLost','packetsDiscarded','concealedSamples','totalSamplesReceived','concealmentEvents','jitter','jitterBufferDelay','jitterBufferTargetDelay','jitterBufferMinimumDelay','jitterBufferEmittedCount','insertedSamplesForDeceleration','removedSamplesForAcceleration'].map(k=>[k,s[k]??null])),codec:stats.get(s.codecId)?.mimeType,interval:old?receiverInterval(old,s):null};});
   const transport=[...stats.values()].find(s=>s.type==='transport'&&s.selectedCandidatePairId),pair=transport&&stats.get(transport.selectedCandidatePairId),local=pair&&stats.get(pair.localCandidateId),remote=pair&&stats.get(pair.remoteCandidateId),runtime=entry.read();
   const role=d=>/^a=setup:(active|passive|actpass)$/m.exec((d?.sdp??'').replaceAll('\r',''))?.[1]??null;
   roles.textContent='Lokal '+(pc.currentLocalDescription?.type??'?')+' / '+(role(pc.currentLocalDescription)??'?')+' · Gegenstelle '+(role(pc.currentRemoteDescription)??'?');
   const outbound=[...stats.values()].filter(s=>s.type==='outbound-rtp'&&(s.kind??s.mediaType)==='audio').map(s=>({id:s.id,packetsSent:s.packetsSent??null,bytesSent:s.bytesSent??null}));
   const transports=[...stats.values()].filter(s=>s.type==='transport').map(s=>({id:s.id,dtlsState:s.dtlsState??null,dtlsRole:['client','server','unknown'].includes(s.dtlsRole)?s.dtlsRole:null,iceRole:['controlling','controlled','unknown'].includes(s.iceRole)?s.iceRole:null,selectedPair:!!s.selectedCandidatePairId,packetsSent:s.packetsSent??null,packetsReceived:s.packetsReceived??null,bytesSent:s.bytesSent??null,bytesReceived:s.bytesReceived??null}));
   samples.push({at:now(),peer:entry.key,outbound,transports,description:{localType:pc.currentLocalDescription?.type??null,remoteType:pc.currentRemoteDescription?.type??null,localRole:role(pc.currentLocalDescription),remoteRole:role(pc.currentRemoteDescription)},target,sender:senderProbe?.snapshot()??null,connection:pc.connectionState,audio,route:pair?{localType:local?.candidateType,remoteType:remote?.candidateType,protocol:local?.protocol,rtt:pair.currentRoundTripTime}:null,context:runtime.context?{state:runtime.context.state,sampleRate:runtime.context.sampleRate,baseLatency:runtime.context.baseLatency,outputLatency:runtime.context.outputLatency}:null,routing:runtime.routing});
  }}catch(error){record('error',{message:error.message});}finally{busy=false;}
 }
 const timer=schedule(()=>void sample(),1000);
 save.onclick=()=>{const blob=new Blob([JSON.stringify({version:1,at:now(),agent:navigator.userAgent,scope:'Same ordinary application capture/mix and peer connection; requested target is not a forced playback deadline or measured acoustic latency.',events,samples},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=doc.createElement('a');a.href=url;a.download='8020-receiver-r284-'+now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);status.textContent='Speichern angefordert.';};
 function stop(){if(closed)return;closed=true;cancel(timer);for(const[pc,e]of peers){e.stopTrace?.();pc.removeEventListener('track',e.onTrack);pc.removeEventListener('connectionstatechange',e.onState);}peers.clear();}
 return{attach,stop,change,configure:config=>{if(route.value==='relay')config.iceTransportPolicy='relay';record('test-route-policy',{policy:config.iceTransportPolicy});},snapshot:()=>({events,samples,target})};
}
if(typeof document!=='undefined'&&document.getElementById('qa-audio-path-controls')){
 const probe=mountReceiverProbe({root:document.getElementById('qa-audio-path-controls')});
 window.addEventListener('connect-qa-ice-config',event=>probe.configure(event.detail));
 window.addEventListener('connect-qa-audio-peer',event=>probe.attach(event.detail));
 window.addEventListener('pagehide',()=>probe.stop(),{once:true});
 document.title='PRÜFUNG r284 · 80/20 Connect';
 await import('./app.js');
}
