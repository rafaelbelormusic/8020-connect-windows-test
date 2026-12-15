export const sessionAudioModes=Object.freeze(['speech','opus','lossless']);
export function validateSessionAudioMode(value){if(!sessionAudioModes.includes(value))throw Error('Ungültiger Raum-Audiomodus.');return value;}
export const participantAudioMode=(policy,id)=>policy.audioOverrides?.[id]??policy.audioMode;
// The room policy is authoritative. A failed capture change is never an acknowledgement.
// A single queue orders welcome, policy updates and host choices without UI refresh loops.
export class SessionAudioMode {
 constructor({session,policy,mode,apply,save,saveOverride,allowed=()=>false,changed=()=>{},failed=()=>{},observed=()=>{}}){Object.assign(this,{session,policy,mode,apply,save,saveOverride,allowed,changed,failed,observed});this.tail=Promise.resolve();this.attempt=null;this.choosing=0;}
 enqueue(job){const next=this.tail.then(job);this.tail=next.catch(()=>{});return next;}
 choose(value,{target}={}){validateSessionAudioMode(value);const access=this.session(),master=access?.role==='host'&&target===undefined;if(!access?.token||!master&&access.role!=='host'&&(!this.allowed()||target!==undefined&&target!==access.id))return Promise.reject(Error('Dieser Audiomodus ist nicht freigegeben.'));const id=target??access.id,own=master||id===access.id;this.choosing++;return this.enqueue(async()=>{
  if(this.session()?.token!==access.token)throw Error('Raumzugang wurde geändert.');if(!master&&access.role!=='host'&&!this.allowed())throw Error('Dieser Audiomodus ist nicht freigegeben.');const previous=this.mode();if(own)await this.apply(value);
  try{if(this.session()?.token!==access.token)throw Error('Raumzugang wurde geändert.');if(master)await this.save({audioMode:value});else await this.saveOverride({target:id,mode:value});this.changed();}
  catch(error){if(own&&this.session()?.token===access.token)await this.apply(previous);throw error;}
 }).finally(()=>{this.choosing--;if(!this.choosing&&this.policy.state.audioMode!==undefined)void this.reconcile();});}
 reconcile(){const access=this.session();if(!access?.token)return Promise.resolve();if(this.choosing)return this.tail;const state=this.policy.state,value=participantAudioMode(state,access.id);
  const key=access.token+':'+state.version+':'+value;if(this.attempt===key)return this.tail;this.attempt=key;
  if(value===undefined&&access.role==='host')return this.choose(this.mode()).catch(error=>this.failed(error));
  const next=value??'lossless';validateSessionAudioMode(next);return this.enqueue(async()=>{
   if(this.session()?.token!==access.token||this.policy.state.version!==state.version||participantAudioMode(this.policy.state,access.id)!==value)return;
   this.observed({phase:'pending',version:state.version,desired:next,actual:this.mode()});
   try{if(this.mode()!==next)await this.apply(next);if(this.session()?.token===access.token){this.changed();this.observed({phase:'applied',version:state.version,desired:next,actual:this.mode()});}}
   catch(error){if(this.session()?.token===access.token){this.failed(error);this.observed({phase:'failed',version:state.version,desired:next,actual:this.mode()});}}
  });
 }
}

export function audioModeReceipt(value,policy,id){if(!['pending','applied','failed'].includes(value?.phase)||value.version!==policy.version||value.desired!==participantAudioMode(policy,id)||!sessionAudioModes.includes(value.actual)||value.phase==='applied'&&value.actual!==value.desired)return null;return{phase:value.phase,version:value.version,desired:value.desired,actual:value.actual};}
