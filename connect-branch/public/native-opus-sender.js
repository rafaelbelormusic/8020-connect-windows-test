// Distributes an already owned native source. Capture start/stop and device
// handoff remain with the source owner; adding a guest never opens a microphone.
export class NativeOpusSender{
 constructor({bridge,currentSource,currentPeer,send,networkForPeer=()=>null,onRoute=()=>{},onError=()=>{},onDiagnostic=()=>{},maxSources=8,maxPeers=8,timeoutMs=12000,schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id)}){
  Object.assign(this,{bridge,currentSource,currentPeer,send,networkForPeer,onRoute,onError,onDiagnostic,maxSources,maxPeers,timeoutMs,schedule,cancel});this.sources=new Map();this.detaching=new Map();this.serial=0;this.closed=false;this.initialSessions=new WeakSet();this.initialRetirements=new WeakMap();
 }
 diagnose(t,phase){try{this.onDiagnostic({peer:t.peer,phase});}catch{}}
 attach(source,session){
  if(this.closed||!this.currentSource(source)||!Number.isInteger(source?.id)||source.id<0||source.id>0xffffffff||this.sources.has(source.id)||this.detaching.has(source.id)||this.sources.size>=this.maxSources||
   !/^[a-f0-9]{48}$/.test(session?.id??'')||!/^[a-f0-9]{32}$/.test(session?.epoch??'')||session.peer!=='initial'||session.description?.type!=='offer'||typeof session.description.sdp!=='string'||session.expectedFormat?.sampleRate!==48000||![1,2].includes(session.expectedFormat.channels)||![120,240].includes(session.expectedFormat.frameSamples??120)||[...this.sources.values()].some(e=>e.session.id===session.id))throw Error('Native Audioquelle ist nicht verfügbar.');
  this.sources.set(source.id,{source,session,targets:new Map(),retirements:new Set(),rtpFallbacks:new WeakSet(),receiverRetries:new WeakSet(),receiverRetryTimers:new Map(),initialUsed:this.initialSessions.has(session)});
 }
 entry(source){const e=this.sources.get(source?.id);if(this.closed||e?.source!==source||e.cleanupFault||!this.currentSource(source))throw Error('Native Audioquelle wurde beendet.');return e;}
 live(e,t){return !this.closed&&this.sources.get(e.source.id)===e&&this.currentSource(e.source)&&e.targets.get(t.peer.id)===t&&!t.closed&&this.currentPeer(t.peer)&&t.peer.nativeOpusSupported===true&&(!t.directNegotiated||t.peer.nativeDirectOpusSupported===true);}
 route(e,t,phase){if(this.currentSource(e.source)&&this.currentPeer(t.peer))this.onRoute(e.source,t.peer,{phase,nativeStream:t.offer?e.session.id:null,epoch:t.offer?.epoch});}
 removeNative(e,t){if(t.skipRemove||!t.offer)return Promise.resolve();if(!t.nativeRemoval)t.nativeRemoval=Promise.resolve().then(()=>this.bridge.nativeAudioRemovePeer(e.session.id,{peer:t.offer.peer,epoch:t.offer.epoch})).then(value=>{if(value?.removed!==true)throw Error('Native Gegenstelle wurde nicht beendet.');return value;}).catch(error=>{e.cleanupFault=true;throw error;});return t.nativeRemoval;}
 connect(source,peer,{forceRtp=false}={}){
  const e=this.entry(source);if(!this.currentPeer(peer)||peer.nativeOpusSupported!==true)throw Error('Gegenstelle unterstützt diesen Audioweg nicht.');
  const previous=e.targets.get(peer.id);if(previous){if(previous.peer!==peer)throw Error('Alte Gegenstelle muss zuerst beendet werden.');return previous.opening;}
  if(e.targets.size>=this.maxPeers)throw Error('Zu viele native Gegenstellen.');
  const directNegotiated=!forceRtp&&!e.rtpFallbacks.has(peer)&&e.session.expectedFormat.directOpus===true&&peer.nativeDirectOpusSupported===true&&(peer.nativeDirectOpusChannels??[2]).includes(e.session.expectedFormat.channels);
  const t={peer,name:'target-'+(++this.serial),phase:'opening',closed:false,directNegotiated,transport:(forceRtp||e.rtpFallbacks.has(peer))?'rtp':directNegotiated?'direct-opus-v1':e.session.expectedFormat.transport??'rtp'};e.targets.set(peer.id,t);
  this.diagnose(t,'send-opening');
  t.timer=setTimeout(()=>{this.diagnose(t,'send-timeout');void this.disconnectTarget(e,t).catch(()=>{});this.onError(Error('Nativer Audioempfang wurde nicht bestätigt.'),{source,peer});},this.timeoutMs);
  t.opening=(async()=>{
   try{
    if(e.retirements.size)await Promise.all([...e.retirements]);
    if(!this.live(e,t))return false;
    const network=this.networkForPeer(source,peer);
    if(network!==null||t.directNegotiated){
     // The unassigned startup offer may be older than its TURN credentials.
     // Retire it once; new endpoints use a freshly sampled room configuration.
     let initial=this.initialRetirements.get(e.session);
     if(!e.initialUsed){
      e.initialUsed=true;this.initialSessions.add(e.session);
      initial=Promise.resolve().then(()=>this.bridge.nativeAudioRemovePeer(e.session.id,{peer:e.session.peer,epoch:e.session.epoch})).then(value=>{if(value?.removed!==true)throw Error('Native Gegenstelle wurde nicht beendet.');}).catch(error=>{e.cleanupFault=true;throw error;});
      this.initialRetirements.set(e.session,initial);
     }
     if(initial)await initial;
     if(!this.live(e,t))return false;
     const currentNetwork=this.networkForPeer(source,peer);if(network!==null&&currentNetwork===null)throw Error('Aktuelle native Verbindungsdaten fehlen.');
     t.offer=await this.bridge.nativeAudioAddPeer(e.session.id,{peer:t.name,...(currentNetwork===null?{}:{network:currentNetwork}),...(t.directNegotiated?{transport:t.transport}:{})});
    }else t.offer=e.initialUsed?await this.bridge.nativeAudioAddPeer(e.session.id,t.name):(e.initialUsed=true,this.initialSessions.add(e.session),e.session);
    if(!this.live(e,t)){await this.removeNative(e,t);return false;}
    if(t.directNegotiated&&t.offer.transport!==t.transport)throw Error('Direkter Audiotransport wurde nicht bestätigt.');
    t.phase='offered';this.route(e,t,'prepared');if(!this.live(e,t)){await this.removeNative(e,t);return false;}
    if(!this.send(peer,{kind:'native-opus-v1',action:'offer',source:e.session.id,epoch:t.offer.epoch,description:t.offer.description,format:{sampleRate:48000,channels:e.session.expectedFormat.channels,frameSamples:e.session.expectedFormat.frameSamples??120,...(t.transport==='direct-opus-v1'?{transport:'direct-opus-v1'}:{})}}))throw Error('Natives Audioangebot konnte nicht gesendet werden.');
    this.diagnose(t,'send-offer');
    return true;
   }catch(error){
    this.diagnose(t,'send-failed');
    clearTimeout(t.timer);if(e.targets.get(peer.id)===t)e.targets.delete(peer.id);t.closed=true;
    try{this.route(e,t,'fallback');}catch{}
    try{await this.removeNative(e,t);}catch{}
    if(this.currentSource(source)&&this.currentPeer(peer))this.onError(error,{source,peer});return false;
   }
  })();return t.opening;
 }
 activate(e,t){
  if(!this.live(e,t))return false;if(t.phase==='active')return true;
  try{this.route(e,t,'active');if(!this.live(e,t))return false;t.phase='active';clearTimeout(t.timer);this.diagnose(t,'send-active');return true;}
  catch(error){void this.disconnectTarget(e,t).catch(()=>{});this.onError(error,{source:e.source,peer:t.peer});return false;}
 }
 async receive(peer,value){
  if(this.closed||!this.currentPeer(peer)||value?.kind!=='native-opus-v1')return false;
  const e=[...this.sources.values()].find(e=>e.session.id===value.source),t=e?.targets.get(peer.id);
  if(!e||!t||t.peer!==peer||!this.live(e,t)||t.offer?.epoch!==value.epoch)return false;
  if(value.action==='failed'){
   this.diagnose(t,'send-receiver-failed');
   const retryRtp=t.directNegotiated&&!e.rtpFallbacks.has(peer);
   const retryReceiver=!t.directNegotiated&&t.phase==='active'&&value.retry==='native-receiver-once'&&!e.receiverRetries.has(peer);
   if(retryReceiver)e.receiverRetries.add(peer);
   if(retryRtp)e.rtpFallbacks.add(peer);
   await this.disconnectTarget(e,t);
   // Retry only an explicitly failed direct decoder, once for this owned
   // source/peer. Keep all other peers and the original capture untouched.
   if(retryRtp&&!this.closed&&this.sources.get(e.source.id)===e&&this.currentSource(e.source)&&this.currentPeer(peer)&&peer.nativeOpusSupported===true){
    this.diagnose(t,'send-rtp-fallback');await this.connect(e.source,peer,{forceRtp:true});
   }else if(retryReceiver&&!this.closed&&this.sources.get(e.source.id)===e&&this.currentSource(e.source)&&this.currentPeer(peer))this.queueReceiverRetry(e,peer);
   return true;
  }
  if(value.action==='ready'){
   this.diagnose(t,'send-ready-received');
   if(!t.answerStarted)return false;if(!t.answerAccepted){t.pendingReady=true;return true;}
   return this.activate(e,t);
  }
  if(value.action!=='answer'||t.answerStarted||value.description?.type!=='answer'||typeof value.description.sdp!=='string'||!value.description.sdp.length||value.description.sdp.length>65536)return false;
  t.answerStarted=true;t.phase='answering';this.diagnose(t,'send-answer-received');
  try{
   const accepted=await this.bridge.nativeAudioSignal(e.session.id,{peer:t.offer.peer,epoch:t.offer.epoch,type:'answer',sdp:value.description.sdp});if(accepted?.accepted!==true)throw Error('Native Audioantwort wurde nicht übernommen.');
   if(!this.live(e,t))return false;t.answerAccepted=true;t.phase='answered';this.diagnose(t,'send-answer-accepted');if(t.pendingReady)return this.activate(e,t);return true;
  }catch(error){await this.disconnectTarget(e,t).catch(()=>{});if(this.currentPeer(peer))this.onError(error,{source:e.source,peer});return false;}
 }
 cancelReceiverRetry(e,peer){const record=e.receiverRetryTimers.get(peer);if(!record)return;this.cancel(record.timer);e.receiverRetryTimers.delete(peer);}
 queueReceiverRetry(e,peer){
  if(e.receiverRetryTimers.has(peer))return;
  const record={timer:null};e.receiverRetryTimers.set(peer,record);
  record.timer=this.schedule(async()=>{
   if(e.receiverRetryTimers.get(peer)!==record)return false;e.receiverRetryTimers.delete(peer);
   if(this.closed||this.sources.get(e.source.id)!==e||!this.currentSource(e.source)||!this.currentPeer(peer)||peer.nativeOpusSupported!==true||e.targets.has(peer.id))return false;
   this.diagnose({peer},'send-native-receiver-retry');
   try{return await this.connect(e.source,peer,{forceRtp:true});}catch(error){if(this.currentPeer(peer))this.onError(error,{source:e.source,peer});return false;}
  },1000);record.timer?.unref?.();
 }
 async disconnectTarget(e,t){
  if(t.retirement)return t.retirement;t.closed=true;clearTimeout(t.timer);if(e.targets.get(t.peer.id)===t)e.targets.delete(t.peer.id);
  this.diagnose(t,'send-retired');
  try{this.route(e,t,'fallback');}catch{}
  if(t.offer&&this.currentPeer(t.peer))try{this.send(t.peer,{kind:'native-opus-v1',action:'stop',source:e.session.id,epoch:t.offer.epoch});}catch{}
  t.retirement=(async()=>{await t.opening;if(!t.skipRemove)await this.removeNative(e,t);})();e.retirements.add(t.retirement);t.retirement.then(()=>e.retirements.delete(t.retirement),()=>e.retirements.delete(t.retirement));return t.retirement;
 }
 async handle(value){
  const e=[...this.sources.values()].find(e=>e.session.id===value?.id);if(!e)return false;
  const targets=value.type==='fault'?[...e.targets.values()]:value.type==='peer-fault'?[...e.targets.values()].filter(t=>t.offer?.peer===value.peer&&t.offer?.epoch===value.epoch):[];
  for(const t of targets)t.skipRemove=true;
  if(value.type==='fault')await this.detach(e.source);else await Promise.all(targets.map(t=>this.disconnectTarget(e,t)));return targets.length>0;
 }
 disconnect(peer){return Promise.all([...this.sources.values()].flatMap(e=>{this.cancelReceiverRetry(e,peer);return[...e.targets.values()].filter(t=>t.peer===peer).map(t=>this.disconnectTarget(e,t));}));}
 detach(source,{captureEnding=false}={}){
  const pending=this.detaching.get(source?.id);if(pending?.source===source)return pending.promise;
  const e=this.sources.get(source?.id);if(e?.source!==source)return Promise.resolve();this.sources.delete(source.id);
  for(const peer of e.receiverRetryTimers.keys())this.cancelReceiverRetry(e,peer);
  if(captureEnding)for(const t of e.targets.values())t.skipRemove=true;
  const targets=[...e.targets.values()].map(t=>this.disconnectTarget(e,t)),promise=Promise.all([...e.retirements,...targets]).then(()=>{}),record={source,promise};
  this.detaching.set(source.id,record);const clear=()=>{if(this.detaching.get(source.id)===record)this.detaching.delete(source.id);};promise.then(clear,clear);return promise;
 }
 close(){
  if(this.closing)return this.closing;this.closed=true;
  for(const e of [...this.sources.values()])this.detach(e.source);
  this.closing=Promise.all([...this.detaching.values()].map(d=>d.promise)).then(()=>{});return this.closing;
 }
}
