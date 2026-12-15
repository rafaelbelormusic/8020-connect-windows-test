// The trusted bridge enables this only in the private owned-output profile.
// Release the hint-only device before starting the room's receiving engine.
export class NativeNotificationOutput {
 constructor({bridge,output,enabled=()=>false}){Object.assign(this,{bridge,output,enabled});this.session=null;this.starting=null;}
 async ensure(){
  if(!this.enabled()||(await this.bridge?.capabilities?.())?.nativeNotificationOutput!==true)throw Error('Nativer Hinweisausgang ist nicht verfügbar.');
  const selected=await this.output();
  if(!selected)throw Error('Gewählter Hinweisausgang ist nicht verfügbar.');
  const key=JSON.stringify([selected.id,selected.selection]);
  if(this.session){if(this.session.key!==key)throw Error('Hinweisausgang wurde geändert.');return this.session;}
  if(this.starting){await this.starting;return this.ensure();}
  this.starting=(async()=>{
   const value=await this.bridge.nativeAudioReceiveStart({purpose:'notification-only',outputDeviceId:selected.id,outputChannel:selected.selection});
   if(value?.notifications!==true||value.purpose!=='notification-only'||typeof value.id!=='string'){
    if(value?.id)await this.bridge.nativeAudioStop(value.id);throw Error('Nativer Hinweisausgang wurde nicht bestätigt.');
   }
   this.session={id:value.id,key,outputHardware:value.outputHardware};return this.session;
  })();
  try{return await this.starting;}finally{this.starting=null;}
 }
 async notify(notification){
  if(!['arrival','chat'].includes(notification))throw Error('Unbekannter Hinweiston.');
  const session=await this.ensure();return this.bridge.nativeAudioReceiveControl(session.id,{notification});
 }
 async cancel(){
  if(this.starting)await this.starting;
  if(!this.session)return;
  const ack=await this.bridge.nativeAudioReceiveControl(this.session.id,{notification:'cancel'});
  if(ack?.applied!==true||ack.notification!=='cancel'||ack.played!==false)throw Error('Hinweiston wurde nicht beendet.');
  this.lastCancel=ack;
 }
 async release(){
  if(this.releasing)return this.releasing;
  this.releasing=(async()=>{
   await this.cancel();if(!this.session)return;
   const previous=this.session;
   const receipt=await this.bridge.nativeAudioStop(previous.id);
   if(receipt?.normal!==true)throw Error('Hinweisausgang wurde nicht vollständig beendet.');
   if(this.session===previous)this.session=null;this.lastRelease={normal:true};
  })();
  try{return await this.releasing;}finally{this.releasing=null;}
 }
}
