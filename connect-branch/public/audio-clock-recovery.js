// A running AudioContext can still have a frozen render clock. Require recent
// consecutive observations; never infer a stall from a delayed page timer.
// Only contexts explicitly owned by this AudioSession may be suspended/resumed.
const slowWindowMs = 4000;
const minimumClockRate = 0.25;
export class AudioClockRecovery {
 constructor({owned,onStuck=()=>{},now=()=>performance.now(),schedule=(fn,ms)=>globalThis.setTimeout(fn,ms),cancel=id=>globalThis.clearTimeout(id),stallMs=1500,cooldownMs=10000,timeoutMs=3000}={}){Object.assign(this,{owned,onStuck,now,schedule,cancel,stallMs,cooldownMs,timeoutMs});this.records=new Map();this.serial=0;this.epoch=0;this.allowed=()=>false;this.pending=null;this.totals={requested:0,confirmed:0,failed:0,timedOut:0,cancelled:0,timerFailures:0};}
 contexts(){try{return [...new Set(this.owned())].filter(Boolean).slice(0,9);}catch{return[];}}
 active(){try{return this.allowed()===true;}catch{return false;}}
 read(context){try{const time=context.currentTime;return context.state==='running'&&Number.isFinite(time)&&time>=0?time:null;}catch{return null;}}
 reset(record){record.lastAt=null;record.lastClock=null;record.frozenSince=null;record.frozenForMs=0;record.rateSince=null;}
 observe({active=()=>false,now=this.now(),checkSlow=()=>false}={}){
  this.allowed=typeof active==='function'?active:()=>active===true;
  const contexts=this.contexts(),present=new Set(contexts);
  for(const context of this.records.keys())if(!present.has(context))this.records.delete(context);
  for(const context of contexts){
   let record=this.records.get(context);if(!record){record={slot:++this.serial,state:'watching',tries:[],lastAttempt:-Infinity};this.reset(record);this.records.set(context,record);}
   const time=this.read(context),gap=now-record.lastAt;
   if(!this.active()||!Number.isFinite(now)||time===null){this.reset(record);continue;}
   const watchRate=checkSlow(context);
   if(record.state==='awaiting-progress'){
    if(record.confirmAfter===null||watchRate&&record.lastAt===null)record.confirmAfter=time;
    else if(time>record.confirmAfter+.000001&&(!watchRate||gap>0&&gap<=2500&&(time-record.lastClock)*1000>=gap*minimumClockRate)){record.state='watching';this.totals.confirmed++;}
   }
   if(record.lastAt===null||gap<=0||gap>2500||time<record.lastClock){this.reset(record);record.lastAt=now;record.lastClock=time;continue;}
   if(time>record.lastClock+.000001){record.frozenSince=null;record.frozenForMs=0;record.stuckReported=false;}
   else{record.frozenSince??=record.lastAt;record.frozenForMs=now-record.frozenSince;}
   let slow=false;
   if(watchRate){
    record.rateSince??={at:record.lastAt,time:record.lastClock};
    const elapsed=now-record.rateSince.at;
    if(elapsed>=slowWindowMs){
     slow=(time-record.rateSince.time)*1000<elapsed*minimumClockRate;
     record.rateSince={at:now,time};
    }
   }else record.rateSince=null;
   record.lastAt=now;record.lastClock=time;record.tries=record.tries.filter(at=>now<at||now-at<300000);
   // Fable review 2.12.2026: after 3 tries a still frozen clock is tried again every minute instead of never (1.12.: guest unheard).
   const exhausted=record.tries.length>=3,stuck=exhausted&&record.frozenForMs>=5000;
   if(stuck&&!record.stuckReported){record.stuckReported=true;try{this.onStuck({slot:record.slot,frozenForMs:Math.round(record.frozenForMs)});}catch{}}
   if((record.frozenForMs>=this.stallMs||slow)&&!this.pending&&(!exhausted||stuck&&now-record.lastAttempt>=60000)&&now-record.lastAttempt>=this.cooldownMs)this.repair(context,record,now);
  }
  return this.snapshot();
 }
 repair(context,record,at){
  const permitted=this.allowed;const ticket={context,record,permitted,epoch:this.epoch,timer:null,operation:null};this.pending=ticket;record.lastAttempt=at;record.tries.push(at);record.state='restarting';this.totals.requested++;
  const current=()=>this.pending===ticket&&this.epoch===ticket.epoch&&(()=>{try{return permitted()===true;}catch{return false;}})()&&this.contexts().includes(context)&&context.state!=='closed';
  try{ticket.timer=this.schedule(()=>{if(current()){record.state='timed-out';this.totals.timedOut++;}},this.timeoutMs);}catch{record.state='failed';this.totals.failed++;this.totals.timerFailures++;this.pending=null;this.reset(record);return;}
  // A timed-out suspend cannot be cancelled. Keep ownership until it settles;
  // resume it once if still owned, but never after call end or route retirement.
  ticket.operation=(async()=>{
   let resumeAttempted=false;
   try{
    await context.suspend();if(!current()){this.totals.cancelled++;return;}
    resumeAttempted=true;await context.resume();if(!current()){this.totals.cancelled++;return;}
    if(context.state!=='running')throw Error('CLOCK_NOT_RUNNING');
    record.confirmAfter=this.read(context);record.state='awaiting-progress';this.reset(record);
   }catch{
    if(!current()){this.totals.cancelled++;return;}
    if(!resumeAttempted&&context.state==='suspended'){try{resumeAttempted=true;await context.resume();}catch{}}
    if(current()){record.state='failed';this.totals.failed++;this.reset(record);}
   }finally{this.clearTimer(ticket);if(this.pending===ticket)this.pending=null;}
  })();
 }
 pendingFor(context){const ticket=this.pending;try{return!!ticket&&ticket.context===context&&ticket.epoch===this.epoch&&ticket.permitted()===true&&this.contexts().includes(context)&&context.state!=='closed';}catch{return false;}}
 snapshot(){return{...this.totals,pending:this.pending!==null,targets:[...this.records.values()].slice(0,9).map(record=>({slot:record.slot,state:record.state,attempts:record.tries.length,frozenForMs:record.frozenForMs}))};}
 clearTimer(ticket){if(ticket.timer!==null)try{this.cancel(ticket.timer);}catch{this.totals.timerFailures++;}}
 stop(){this.epoch++;this.allowed=()=>false;if(this.pending)this.clearTimer(this.pending);this.pending=null;this.records.clear();}
}
