// Persist only scoped access and the requested terminal action, never a password.
const actions=new Set(['leave','end-room']);
const valid=job=>job&&actions.has(job.action)&&typeof job.token==='string'&&job.token.length>0&&job.token.length<=200&&Number.isFinite(job.expires);
export class RoomActions {
 constructor({url,storage,fetcher=(...args)=>fetch(...args),now=Date.now,schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id),onState=()=>{}}){
  Object.assign(this,{url,storage,fetcher,now,schedule,cancel,onState});this.key='8020-room-actions';this.jobs=[];this.outcome=null;this.running=false;this.stopped=false;this.retry=null;this.deadline=null;this.attempts=0;this.epoch=0;
  try{const value=JSON.parse(storage.getItem(this.key)||'{}');if(Array.isArray(value.jobs))this.jobs=value.jobs.filter(valid).slice(0,8).map(({action,token,expires})=>({action,token,expires}));if(['confirmed','expired','rejected'].includes(value.outcome?.state)&&actions.has(value.outcome.action))this.outcome={action:value.outcome.action,state:value.outcome.state};}catch{}
 }
 publish(){this.onState({pending:this.jobs.length,outcome:this.outcome});}
 save(jobs=this.jobs,outcome=this.outcome){this.storage.setItem(this.key,JSON.stringify({jobs,outcome}));}
 enqueue(action,access){
  const job={action,token:access?.token,expires:access?.expires};if(!valid(job))throw Error('Raumaktion hat keinen gültigen Zugang.');
  const jobs=this.jobs.some(item=>item.action===action&&item.token===job.token)?this.jobs:[...this.jobs,job];if(jobs.length>8)throw Error('Zu viele noch offene Raumabschlüsse.');
  this.save(jobs,null);this.jobs=jobs;this.outcome=null;this.publish();this.start();
 }
 start(){this.stopped=false;this.publish();if(!this.running&&this.retry===null)void this.run();}
 finish(job,state){const jobs=this.jobs.filter(item=>item!==job),outcome={action:job.action,state};this.save(jobs,outcome);this.jobs=jobs;this.outcome=outcome;this.attempts=0;this.publish();}
 async run(){
  if(this.stopped||this.running||!this.jobs.length)return;const job=this.jobs[0];this.running=true;const epoch=++this.epoch;
  try{
   if(job.expires<=this.now()){this.finish(job,'expired');return;}
   const controller=new AbortController();this.controller=controller;
   const response=await Promise.race([
    (async()=>{const reply=await this.fetcher(this.url(job.action),{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+job.token},body:'{}',keepalive:true,signal:controller.signal});
     if([401,403].includes(reply.status))return{terminal:'rejected'};
     if(!reply.ok)throw Error('Raumabschluss noch nicht bestätigt.');const value=await reply.json();if(value[job.action==='leave'?'released':'ended']!==true)throw Error('Ungültige Abschlussbestätigung.');return{terminal:'confirmed'};})(),
    new Promise((_,reject)=>{this.deadline=this.schedule(()=>{controller.abort();reject(Error('Raumabschluss-Zeitlimit'));},5000);})
   ]);
   if(!this.stopped&&epoch===this.epoch)this.finish(job,response.terminal);
  }catch{if(!this.stopped&&epoch===this.epoch){const delay=Math.min(15000,500*2**Math.min(5,this.attempts++));this.retry=this.schedule(()=>{this.retry=null;void this.run();},delay);this.publish();}}
  finally{if(epoch===this.epoch){if(this.deadline!==null)this.cancel(this.deadline);this.deadline=null;this.controller=null;this.running=false;if(!this.stopped&&this.retry===null&&this.jobs.length)void this.run();}}
 }
 online(){if(this.stopped)return;if(this.retry!==null){this.cancel(this.retry);this.retry=null;}if(!this.running)void this.run();}
 stop(){this.stopped=true;this.epoch++;if(this.deadline!==null)this.cancel(this.deadline);if(this.retry!==null)this.cancel(this.retry);this.deadline=null;this.retry=null;this.controller?.abort();this.controller=null;this.running=false;}
}
export function roomActionStatus(value){
 if(value.pending)return `${value.pending} Raumabschluss noch nicht vom Server bestätigt. Die gespeicherte Anfrage wird bei Verbindung erneut gesendet.`;
 if(!value.outcome)return '';
 if(value.outcome.state==='confirmed')return value.outcome.action==='end-room'?'Zuletzt bestätigt: Der vorherige Raum wurde für alle beendet.':'Zuletzt bestätigt: Dein vorheriger Gastplatz wurde freigegeben.';
 return 'Der Serverabschluss konnte nicht bestätigt werden: Zugang abgelaufen oder Anfrage abgelehnt.';
}
