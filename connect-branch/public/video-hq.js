// HQ image mode per received video (UX25). The receiver asks the sender to give
// only its own copy of that video the highest useful quality; other receivers and
// videos stay unchanged. Without Blitz, A/V sync keeps priority as before; with
// Blitz, audio latency keeps priority and video adapts only to measured bandwidth.
export const HQ_VIDEO_BITRATE=8_000_000;
const MID=/^[a-zA-Z0-9_-]{1,64}$/;
export function readHqRequest(value){
 if(value?.type!=='video-hq'||typeof value.mid!=='string'||!MID.test(value.mid)||typeof value.active!=='boolean')throw Error('Ungültige HQ-Anfrage.');
 return {mid:value.mid,active:value.active};
}
// Sender-side parameters for one transceiver: HQ keeps resolution (sharp text and
// notes) and lifts the bitrate ceiling; normal mode keeps the existing behaviour.
export function hqSendPolicy(hq){return hq?{profile:'original',maxBitrate:HQ_VIDEO_BITRATE}:{profile:'auto',maxBitrate:null};}
export function hqPolicyApplied(parameters,hq){
 const {profile,maxBitrate}=hqSendPolicy(hq),preference=profile==='auto'?'maintain-framerate':'maintain-resolution';
 return parameters?.degradationPreference===preference&&parameters.encodings?.length>0&&parameters.encodings.every(e=>(e.maxBitrate??null)===maxBitrate);
}
// Receiver-side wishes, kept per peer object so a rebuilt peer starts clean.
export class HqWishes {
 constructor(send){this.send=send;this.wanted=new WeakMap();}
 has(peer,mid){return this.wanted.get(peer)?.has(mid)===true;}
 toggle(peer,mid){
  if(!peer||typeof mid!=='string'||!MID.test(mid))throw Error('Video ist noch nicht bereit.');
  const set=this.wanted.get(peer)??new Set(),active=!set.has(mid);
  if(!this.send(peer,{type:'video-hq',mid,active}))throw Error('Verbindung zum Sender noch nicht bereit.');
  if(active)set.add(mid);else set.delete(mid);this.wanted.set(peer,set);return active;
 }
 // Re-announce after the control channel (re)opens.
 resend(peer){for(const mid of this.wanted.get(peer)??[])this.send(peer,{type:'video-hq',mid,active:true});}
}
