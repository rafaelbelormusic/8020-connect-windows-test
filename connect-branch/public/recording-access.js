// A notification receipt belongs to one recording intent and socket generation.
// Serialize writes so a retired request cannot erase a newer room notification.
export class RecordingAccess {
 constructor({announce,allowed=()=>true,onChange=()=>{}}){Object.assign(this,{announce,allowed,onChange});this.generation=0;this.connected=false;this.wanted=false;this.remote=false;this.queue=Promise.resolve();}
 gate(value){this.remote=value;this.onChange(value);}
 write(active,generation=this.generation){
  const task=this.queue.then(async()=>{
   if(active&&(generation!==this.generation||!this.connected||!this.wanted||!this.allowed()))return false;
   const receipt=await this.announce(active);
   if(!active)return false;
   const current=generation===this.generation&&this.connected&&this.wanted&&this.allowed()&&receipt?.active===true;
   if(current)this.gate(true);
   return current;
  });
  this.queue=task.catch(()=>{});return task;
 }
 connect({retained=false}={}){this.connected=true;this.generation++;if(retained&&this.remote&&this.wanted&&this.allowed())return Promise.resolve(true);this.gate(false);return this.wanted?this.write(true):Promise.resolve(false);}
 disconnect(){this.connected=false;this.generation++;this.gate(false);if(this.wanted)void this.write(false).catch(()=>{});}
 async start(){this.wanted=true;this.generation++;this.gate(false);if(!await this.write(true))throw Error('Die Raumverbindung oder Aufnahmefreigabe hat sich während des Aufnahmestarts geändert.');}
 stop(){this.wanted=false;this.generation++;this.gate(false);return this.write(false);}
}
