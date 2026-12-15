// An ICE restart reuses the iceServers the RTCPeerConnection already has. TURN access is
// time-limited and normally renewed by RoomConfig at 75 % of its lifetime, but that timer
// stands still while a laptop sleeps. So before an automatic ICE restart the age of the
// access is checked on the wall clock; old access is fetched anew once (shared by all
// links, bounded in time) and only then the restart runs. A failed or slow fetch never
// blocks the restart for longer than timeoutMs: it then runs with the access it has. The
// limit stays at 2 s so the deferred restart never falls into the coordinator's 2 s
// coalescing window of the watch's next attempt (4 s later).
const relayAccess=servers=>Array.isArray(servers)&&servers.some(server=>typeof server?.credential==='string'&&server.credential!==''&&[].concat(server.urls??[]).some(url=>typeof url==='string'&&/^turns?:/i.test(url)));
const bucket=ms=>Number.isFinite(ms)?Math.max(-1e9,Math.min(1e9,Math.round(ms/1000)*1000)):null;
export class IceConfigFreshness{
 constructor({load,onEvent=()=>{},wall=()=>Date.now(),schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id),timeoutMs=2000,unknownMaxAgeMs=600000,relayRetryMinAgeMs=60000,cooldownMs=20000}={}){
  if(typeof load!=='function'||![timeoutMs,unknownMaxAgeMs,relayRetryMinAgeMs,cooldownMs].every(v=>Number.isFinite(v)&&v>=0)||timeoutMs<1||timeoutMs>5000)throw Error('Ungültige ICE-Zugangsprüfung.');
  Object.assign(this,{load,onEvent,wall,schedule,cancel,timeoutMs,unknownMaxAgeMs,relayRetryMinAgeMs,cooldownMs});this.noted=null;this.flight=null;this.lastAt=null;this.generation=0;
 }
 // Every configuration the room service delivers. The server sets iceRefreshAfterMs to 75 % of
 // the remaining lifetime, which gives the lifetime without comparing two different clocks.
 note(config){const after=config?.iceRefreshAfterMs;this.noted={at:this.wall(),relay:relayAccess(config?.iceServers),ttlMs:Number.isFinite(after)&&after>0?after/.75:null};}
 age(){return this.noted?this.wall()-this.noted.at:null;}
 // Fixed label why the access should be fetched anew, or null while it is fresh enough.
 reason({relayRetry=false}={}){
  const noted=this.noted;if(!noted?.relay)return null;
  const age=this.wall()-noted.at;if(age<-5000)return'clock';
  // Only when the regular renewal (at 75 % of the lifetime) is overdue by 5 s (at most 5 % of the lifetime), e.g. after laptop sleep: normal restarts never wait.
  if(noted.ttlMs!==null?age>noted.ttlMs*.75+Math.min(5000,noted.ttlMs*.05):age>this.unknownMaxAgeMs)return noted.ttlMs!==null?'age':'unknown-age';
  return relayRetry&&age>this.relayRetryMinAgeMs?'relay-retry':null;
 }
 event(row){try{this.onEvent(row);}catch{}}
 // One fetch for all links; resolves 'ok', 'failed' or 'timeout' and never rejects.
 refresh(reason){
  if(this.flight)return this.flight.promise;
  const started=this.wall(),ageMs=bucket(this.age()),generation=this.generation,flight={promise:null,waiters:0};let finish,timer=null,done=false;
  const settle=phase=>{if(done)return;done=true;if(timer!==null)this.cancel(timer);if(this.flight===flight)this.flight=null;if(generation===this.generation)this.event({phase,reason,ageMs,tookMs:Math.max(0,Math.round(this.wall()-started)),links:flight.waiters});finish(phase);};
  flight.promise=new Promise(resolve=>{finish=resolve;});this.flight=flight;this.lastAt=started;
  timer=this.schedule(()=>{timer=null;settle('timeout');},this.timeoutMs);
  let task;try{task=Promise.resolve(this.load());}catch(error){task=Promise.reject(error);}
  task.then(()=>settle('ok'),()=>settle('failed'));
  return flight.promise;
 }
 // run(refreshed) is the restart itself. Fresh access: it runs at once and its result is returned,
 // exactly as without this check. Old access: true is returned and it runs after the fetch
 // (at most timeoutMs later), provided the link is still the same and still needs it.
 before(run,{current=()=>true,needed=()=>true,relayRetry=false}={}){
  if(!current())return false;
  const reason=this.reason({relayRetry});if(!reason)return run(false);
  if(!this.flight&&this.lastAt!==null&&Math.abs(this.wall()-this.lastAt)<this.cooldownMs){this.event({phase:'skipped',reason:'cooldown',ageMs:bucket(this.age())});return run(false);}
  const generation=this.generation,task=this.refresh(reason);if(this.flight)this.flight.waiters++;
  void task.then(phase=>{if(generation!==this.generation||!current()||!needed())return;try{run(phase==='ok');}catch{}});
  return true;
 }
 // Session end: restarts that still wait for a fetch are dropped.
 clear(){this.generation++;this.flight=null;this.noted=null;this.lastAt=null;}
}
