// Reconcile an already selected capture when native Opus eligibility changes.
// SourceSwitch owns prepare/commit/rollback; this coordinator never stops the
// old input early and never touches video sources or grants guest device rights.
export function nativeCaptureDevice(source,info,inputs){
 const stable=info?.nativeId;
 if(stable&&inputs.catalog.has(stable)){
  if(inputs.aliases.get(source.deviceId)===stable)return source.deviceId;
  const aliases=[...inputs.aliases].filter(([,id])=>id===stable);
  return aliases.length===1?aliases[0][0]:stable;
 }
 return source.deviceId??info?.deviceId;
}
export class NativeCaptureProfile{
 constructor({enabled,sources,wanted,sessionFor,replace,onError=()=>{}}){Object.assign(this,{enabled,sources,wanted,sessionFor,replace,onError});this.failed=new WeakMap();this.pending=null;this.dirty=false;}
 current(source,wanted){return this.enabled()&&this.sources.get(source.id)===source&&!source.unavailable&&!source.synthetic&&this.wanted(source)===wanted;}
 transitionCurrent(source,captured,wanted,previousCurrent){const active=this.sources.get(source.id);return previousCurrent()||(active?.stream===captured.stream&&this.current(active,wanted));}
 sync(){
  this.dirty=true;if(this.pending)return this.pending;
  this.pending=Promise.resolve().then(async()=>{
   while(this.dirty){this.dirty=false;if(!this.enabled())continue;
    for(const id of [...this.sources.keys()]){
     const source=this.sources.get(id);if(!source||source.synthetic||source.unavailable)continue;
     const wanted=this.wanted(source);if(!!this.sessionFor(source)===wanted){this.failed.delete(source);continue;}
     if(this.failed.get(source)===wanted)continue;
     try{await this.replace(source,wanted,()=>this.current(source,wanted));}
     catch(error){if(!this.current(source,wanted))continue;if(error.code!=='SOURCE_SWITCH_BUSY')this.failed.set(source,wanted);this.onError(error);}
    }
   }
  }).finally(()=>{this.pending=null;});return this.pending;
 }
}
