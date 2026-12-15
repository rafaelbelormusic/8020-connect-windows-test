const setupFeatures=new Set(['devices','microphone','camera','sources','sourceMix']);
export class GuestSetup {
 constructor({storage}){this.storage=storage;this.id=null;this.active=false;}
 begin(member,policy){if(member?.role!=='guest')return false;const needs=policy.state?.controlsLocked===true||[...setupFeatures].some(feature=>!policy.allowed(feature,member));if(!needs)return false;let done=false;try{done=this.storage.getItem('8020-setup-confirmed')===member.id;}catch{}if(done)return false;this.id=member.id;this.active=true;return true;}
 allows(feature){return this.active&&setupFeatures.has(feature);}
 confirm(check){if(!this.active)return false;const result=check();if(!result.ok)throw Error(result.reason);try{this.storage.setItem('8020-setup-confirmed',this.id);}catch{throw Error('Gerätebestätigung konnte nicht gespeichert werden.');}this.active=false;return true;}
 end(){this.active=false;this.id=null;}
}
export function deviceSetupReadiness({inputs=[],cameras=[],sources=[],streams=[],microphoneEnabled=true,cameraEnabled=true}){
 if(microphoneEnabled)for(const id of inputs){const source=sources.find(s=>s.deviceId===id&&!s.unavailable),track=source?.stream.getAudioTracks()[0];if(!track||track.readyState!=='live'||track.muted||!source.meter)return{ok:false,reason:'Audioeingang wird noch geprüft.'};}
 if(cameraEnabled)for(const id of cameras){const stream=streams.find(s=>s.getVideoTracks()[0]?.getSettings().deviceId===id),track=stream?.getVideoTracks()[0];if(!track||track.readyState!=='live'||track.muted)return{ok:false,reason:'Videoquelle ist noch nicht bereit.'};}
 return{ok:true};
}
