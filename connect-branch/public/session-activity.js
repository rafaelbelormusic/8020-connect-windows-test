import {readDeviceClientHints} from './device-diagnostics.js';
import {cleanActivity,cleanEnvironment,technicalEnvironment,redactBugText} from './activity-schema.js';
function mediaSignature(input){
 if(!input?.routing)return JSON.stringify(input);
 const r=input.routing,routing={...r};delete routing.outputClock;
 if(Array.isArray(r.inputs))routing.inputs=r.inputs.map(item=>{
  if(!item||typeof item!=='object')return item;
  const out={...item};
  if(item.ownEcho&&typeof item.ownEcho==='object'){
   const e=item.ownEcho;
   out.ownEcho={...e,frames:undefined,prePeak:undefined,postPeak:undefined,preSat:(e.preSat??0)>0,postOver:(e.postOver??0)>0,
    filters:Array.isArray(e.filters)?e.filters.map(f=>f&&typeof f==='object'?{...f,delayMs:undefined,erleDb:undefined,erlDb:undefined}:f):e.filters};
  }
  if(item.autoLeveler&&typeof item.autoLeveler==='object')out.autoLeveler={...item.autoLeveler,gainDb:undefined,lufs:undefined};
  return out;
 });
 return JSON.stringify({...input,routing});
}
export class SessionActivity {
 constructor({journal,started=performance.now(),now=()=>performance.now(),session=()=>null,slot=()=>null,send=()=>false,environment=technicalEnvironment(navigator,{desktopApp:!!globalThis.connectDesktop,outputSelection:typeof globalThis.AudioContext?.prototype?.setSinkId==='function'}),clientHints=globalThis.navigator?.userAgentData,limit=3600,persistBug=async()=>{},schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id)}={}){
  Object.assign(this,{journal,started,now,session,slot,send,environment,limit,persistBug,schedule,cancel});
  this.roles=new Map();this.actors=new Map([[0,cleanEnvironment(environment)]]);this.sourceSlots=new Map();this.stream=journal.run;this.sequence=0;this.events=[];this.pending=[];this.dropped=0;this.droppedRemote=0;this.seen=new Map();this.streams=new Map();this.streamSerial=0;this.access=null;this.lastMedia=null;this.lastMediaAt=-Infinity;this.flight=null;this.retry=null;this.closed=false;this.environmentRead=null;if(typeof clientHints?.getHighEntropyValues==='function')void this.refineEnvironment(clientHints);
 }
 refineEnvironment(clientHints){
  if(this.environmentRead)return this.environmentRead;
  this.environmentRead=readDeviceClientHints(clientHints,this.environment).then(hints=>{
   if(this.closed||!hints)return false;const next={...this.environment,clientHints:hints};
   if(hints.model)next.reportedModel=hints.model;
   if(hints.browserVersion)next.browserVersion=hints.browserVersion;
   // Windows exposes a UniversalApiContract number, not an OS version.
   const platform={android:'Android',macos:'macOS',ios:'iOS'}[next.os];
   if(platform&&hints.platform===platform&&hints.platformVersion){next.reportedOsVersion=hints.platformVersion;next.reportedOsMajor=Number(hints.platformVersion.split('.')[0]);}
   const clean=cleanEnvironment(next);if(JSON.stringify(clean)===JSON.stringify(cleanEnvironment(this.environment)))return false;
   this.environment=clean;this.actors.set(0,clean);this.record({kind:'environment',action:'environment',phase:'observed',environment:clean});return true;
  });return this.environmentRead;
 }
 append(value,actor=0,remote=null){const row={...value,actor,...(remote?{remote}:{} )};this.events.push(row);if(this.events.length>this.limit){this.events.shift();this.dropped++;}this.journal.append(row);return row;}
 record(input){const source=input.sourceReference;if(typeof source==='string'&&source.length<=128&&!this.sourceSlots.has(source)&&this.sourceSlots.size<512)this.sourceSlots.set(source,this.sourceSlots.size+1);const row=cleanActivity({...input,...(this.sourceSlots.has(source)?{source:this.sourceSlots.get(source)}:{}),sequence:++this.sequence,atMs:Math.max(0,this.now()-this.started)},{bug:input.kind==='bug'});if(!row)return null;
  const subject=/^[a-f0-9-]{36}$/i.test(input.targetMember??'')?input.targetMember:null,target=subject===this.session()?.id?0:subject?this.slot(subject):null;
  const local=this.append({...row,...(Number.isInteger(target)?{target}:{})});if(row.kind!=='bug'){this.pending.push({...row,...(subject?{subject}:{})});if(this.pending.length>3600){this.pending.shift();this.droppedRemote++;}this.flushRemote();}return local;}

 connected(){const access=this.session();if(!access?.token)return;this.roles.set(0,access.role);this.record({kind:'session',action:'welcome',phase:'confirmed'});if(this.access!==access.token){this.access=access.token;this.record({kind:'environment',action:'environment',phase:'observed',environment:this.environment});}this.flushRemote();}
 retryLater(){if(this.retry!==null||this.closed)return;this.retry=this.schedule(()=>{this.retry=null;this.flight=null;this.flushRemote();},1500);}
 flushRemote(){if(this.closed)return false;const access=this.session();if(!access||access.waiting)return false;if(access.role==='host'){this.pending=[];return true;}if(this.flight)return false;if(!this.pending.length)return true;
  const batch=this.pending.slice(0,16),last=batch.at(-1).sequence;try{if(!this.send({type:'qa-activity',stream:this.stream,events:batch})){this.retryLater();return false;}}catch{this.retryLater();return false;}
  this.flight=last;this.retryLater();return true;
 }
 acknowledge({stream,sequence}){if(stream!==this.stream||sequence!==this.flight)return false;this.pending=this.pending.filter(row=>row.sequence>sequence);this.flight=null;if(this.retry!==null){this.cancel(this.retry);this.retry=null;}this.flushRemote();return true;}
 async receive(id,events,{receivedAt=Date.now(),stream,role}={}){
  if(!/^[a-f0-9-]{36}$/i.test(stream??''))return false;const actor=this.slot(id);if(!Number.isInteger(actor)||actor<1)return false;
  for(const raw of (Array.isArray(events)?events:[]).slice(0,16)){const value=cleanActivity(raw);if(!value)continue;const key=id+':'+stream,last=this.seen.get(key)??-1;if(value.sequence<=last)continue;this.seen.set(key,value.sequence);if(!this.streams.has(key))this.streams.set(key,++this.streamSerial);const remote={atMs:value.atMs,sequence:value.sequence,receivedAt,stream:this.streams.get(key)};if(this.seen.size>256){const old=this.seen.keys().next().value;this.seen.delete(old);this.streams.delete(old);}if(value.environment){const before=this.actors.get(actor);this.actors.set(actor,value.environment);/* 1.12.2026: who joined how (Connect app or browser) right in the session log. */if(JSON.stringify(before)!==JSON.stringify(value.environment))globalThis.connectSessionLog?.event?.('guest-client',{slot:actor,role:['host','guest'].includes(role)?role:null,app:value.environment.desktopApp===true,device:value.environment.device??null,browser:value.environment.browser??null});}if(['host','guest'].includes(role))this.roles.set(actor,role);if(this.actors.size>256)this.actors.delete([...this.actors.keys()].find(key=>key!==0));const target=raw.subject===this.session()?.id?0:raw.subject?this.slot(raw.subject):null;this.append({...value,...(Number.isInteger(target)?{target}:{}),atMs:Math.max(0,this.now()-this.started)},actor,remote);}
  await this.journal.flush();return this.journal.state!=='unavailable';
 }
 observe(row){const input={kind:'media',action:'media',phase:'observed',routing:row.routing,audio:row.audio,connection:row.connection,recording:row.recording,sources:row.sources,players:row.players},signature=mediaSignature(input),at=this.now();if(signature===this.lastMedia&&at-this.lastMediaAt<10000)return;this.lastMedia=signature;this.lastMediaAt=at;this.record(input);}
 async bug(text,identities=[]){const sanitized=redactBugText(text,identities);if(!sanitized)throw Error('Bitte den Fehler beschreiben.');const row=this.pendingBug?.text===sanitized?this.pendingBug:this.record({kind:'bug',action:'bug',phase:'observed',text:sanitized});this.pendingBug=row;await this.journal.flush();if(this.journal.state==='unavailable')throw Error('Prüfbericht konnte nicht gespeichert werden.');try{await this.persistBug(row);}catch(error){this.record({kind:'error',action:'bug',phase:'failed',reference:row.sequence,error:typeof error.code==='string'?error.code:error.name});await this.journal.flush();throw error;}this.record({kind:'session',action:'bug',phase:'confirmed',reference:row.sequence});await this.journal.flush();this.pendingBug=null;return row;}
 stop(){this.closed=true;if(this.retry!==null)this.cancel(this.retry);this.retry=null;void this.journal.flush();}
 snapshot(){return{version:1,run:this.journal.run,actors:[...this.actors].map(([actor,environment])=>({actor,role:['host','guest'].includes(this.roles.get(actor))?this.roles.get(actor):null,environment})),scope:'Technical events only. Actor0 is this endpoint; remote actor slots match the audio timeline. Remote atMs is receipt time; original endpoint time is separately labelled, clocks are not assumed synchronized. Manual bug text is user supplied and common identifiers are removed.',dropped:this.dropped,droppedRemote:this.droppedRemote,pendingRemote:this.pending.length,events:structuredClone(this.events)};}
}
export function annotateActivityTimeline(timeline,activity){
 const chronology=[...(timeline.samples??[]).map((row,sample)=>({atMs:row.atMs,kind:'audio-sample',sample})),...(activity.events??[]).map((row,event)=>row.kind==='bug'?{atMs:row.atMs,kind:'bug',actor:row.actor,text:row.text,event}:{atMs:row.atMs,kind:'activity',event})].sort((a,b)=>a.atMs-b.atMs);
 return{...timeline,chronology};
}
export function mergeRecoveredActivity(audio,activity){return{...audio,runs:(audio.runs??[]).map(run=>{const matches=(activity.runs??[]).filter(item=>run.run&&item.run?run.run===item.run:run.startedAt===item.startedAt);if(matches.length!==1)return run;return{...run,activityRun:matches[0].run??null,chronology:annotateActivityTimeline(run,{events:matches[0].samples}).chronology};})};}
export function bugContext({row,run,startedAt,timeline,activity}){const samples=(timeline.samples??[]).filter(sample=>sample.atMs>=row.atMs-90000&&sample.atMs<=row.atMs).slice(-90),events=(activity.events??[]).filter(event=>event.atMs>=row.atMs-90000&&event.atMs<=row.atMs).slice(-300);return{id:run+':'+row.sequence,version:1,run,startedAt,atMs:row.atMs,bug:structuredClone(row),actors:structuredClone(activity.actors??[]),timeline:annotateActivityTimeline({samples},{events}),activity:structuredClone(events),scope:'Explicit bug note with up to90 preceding numeric audio samples and300 technical events. Hardware labels are included for diagnosis; no packet payloads, media, participant names or access credentials.'};}
