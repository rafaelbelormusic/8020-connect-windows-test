// Connect existing capture ownership to the existing sender. This class never
// opens/stops a device: the normal source scope owns the local stream/worker.
export class NativeSourceOwner{
 constructor({sender,sessionFor,current,eligible,attach,forget,mute,onError=()=>{}}){Object.assign(this,{sender,sessionFor,current,eligible,attach,forget,mute,onError});this.records=new Map();this.closed=false;}
 sync(sources){
  const selected=new Set(this.closed?[]:sources);for(const [source,r]of this.records)if(!selected.has(source)){r.present=false;this.schedule(source,r);}
  for(const source of selected){let r=this.records.get(source);if(!r){r={present:true,dirty:false,pending:null,blocked:null};this.records.set(source,r);}r.present=true;this.schedule(source,r);}
  return this.settled();
 }
 schedule(source,r){
  r.dirty=true;if(r.pending)return r.pending;
  r.pending=Promise.resolve().then(async()=>{
   while(r.dirty){
    r.dirty=false;const current=!this.closed&&r.present&&this.current(source),session=current?this.sessionFor(source):null,desired=current&&this.eligible(source)?session:null;
    const attached=this.sender.sources.get(source.id);
    if(attached?.source===source&&(!desired||attached.session!==desired)){this.forget(source);await this.sender.detach(source,{captureEnding:!current});source.nativeRtpSession=null;}
    if(!desired){r.blocked=null;continue;}
    if(r.blocked===desired)continue;
    const muted=source.muted===true;
    if(r.muteSession!==desired||r.muted!==muted){const ack=await this.mute(desired,muted);if(ack?.applied!==true||ack.muted!==muted)throw Error('Native Stummschaltung wurde nicht übernommen.');r.muteSession=desired;r.muted=muted;}
    const barrier=this.sender.detaching.get(source.id)?.promise;if(barrier)await barrier;
    if(this.closed||!r.present||!this.current(source)||!this.eligible(source)||this.sessionFor(source)!==desired||(source.muted===true)!==muted){r.dirty=true;continue;}
    const active=this.sender.sources.get(source.id);if(active?.source===source&&active.session===desired)continue;
    await this.attach(source,desired);source.nativeRtpSession=desired;
   }
  }).catch(async error=>{
   r.blocked=this.sessionFor(source);this.forget(source);try{await this.sender.detach(source,{captureEnding:!this.current(source)});}catch{}
   if(!this.closed&&r.present&&this.current(source))this.onError(error,{source});
  }).finally(()=>{r.pending=null;if(r.dirty)this.schedule(source,r);else if(!r.present&&this.records.get(source)===r)this.records.delete(source);});return r.pending;
 }
 async settled(){while([...this.records.values()].some(r=>r.pending))await Promise.all([...this.records.values()].map(r=>r.pending));}
 remove(source){const r=this.records.get(source);if(!r)return Promise.resolve();r.present=false;return this.schedule(source,r);}
 close(){this.closed=true;return this.sync([]);}
}
