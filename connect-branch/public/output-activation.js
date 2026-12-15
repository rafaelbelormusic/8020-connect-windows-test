// Output is automatic for an admitted room. A gesture is requested only after
// an actual failed/interrupted activation, never as a normal session toggle.
export class OutputActivation {
 constructor({activate,allowed,snapshot,onState=()=>{},now=()=>performance.now(),blockedAfterMs=1000}){Object.assign(this,{activate,allowed,snapshot,onState,now,blockedAfterMs});this.generation=0;this.pending=null;this.state='off';this.error='';this.active=false;this.emit();}
 emit(){this.onState({state:this.state,error:this.error,tapped:this.tapped===true,visible:this.state==='blocked'||this.state==='failed',allowed:this.allowed()});}
 refresh(){
  if(!this.allowed()){if(this.active||this.pending||this.state!=='off'){this.generation++;this.pending=null;this.active=false;this.state='off';this.error='';this.emit();}return;}
  if(this.state==='failed')return;
  const value=this.snapshot();
  if(value.ready){if(this.state!=='ready'){this.state='ready';this.error='';this.emit();}this.active=true;return;}
  if(!this.active){this.active=true;void this.start();return;}
  if(this.pending){if(this.now()-this.started>=this.blockedAfterMs&&['suspended','interrupted','closed','media-blocked'].includes(value.state)&&this.state!=='blocked'){this.state='blocked';this.emit();}return;}
  if(this.state==='ready')void this.start();
 }
 // The browser refused to start sound without a tap (Safari/iPad, autoplay rules).
 needGesture(){if(!this.allowed()||this.state==='ready'&&this.snapshot().ready)return;this.tapped=false;this.generation++;this.pending=null;this.active=true;this.state='blocked';this.error='';this.emit();}
 fail(error){this.generation++;this.pending=null;this.active=true;this.state='failed';this.error=error?.message??String(error);this.emit();}
 start(gesture=false){
  if(!this.allowed())return Promise.resolve();if(gesture)this.tapped=true;if(this.pending&&!gesture)return this.pending;
  const generation=++this.generation;this.started=this.now();this.state='starting';this.error='';this.emit();let operation;
  // Invoke before any await: resume must retain the real click/keyboard gesture.
  try{operation=this.activate();}catch(error){operation=Promise.reject(error);}
  const pending=Promise.resolve(operation).then(()=>{if(generation!==this.generation||!this.allowed())return;if(!this.snapshot().ready)throw Error('Tonausgabe ist noch unterbrochen.');this.state='ready';this.error='';this.emit();}).catch(error=>{if(generation!==this.generation||!this.allowed())return;this.state='failed';this.error=error.message;this.emit();}).finally(()=>{if(this.pending===pending)this.pending=null;});this.pending=pending;return pending;
 }
}
