// Browsers send stereo Opus at 64 kbit/s by default. In the unfiltered Opus
// mode use 128 kbit/s, but only while the other end reports hardly any loss and,
// next to video, the estimated uplink leaves room for the doubled stream (RED).
// Without video the estimate is application-limited and says nothing.
export const MUSIC_BITRATE=128000,ROOM_KBIT=1500,KEEP_KBIT=900;
export class OpusMusicBitrate{
 constructor(){this.applied=new WeakMap();this.busy=new WeakSet();this.refused=new WeakSet();}
 wanted(sender,{mode,outgoingKbit,lossPercent,video}){
  if(mode!=='opus'||!Number.isFinite(lossPercent))return false;
  const on=this.applied.get(sender)?.value===MUSIC_BITRATE;
  return lossPercent<(on?5:2)&&(!video||Number.isFinite(outgoingKbit)&&outgoingKbit>=(on?KEEP_KBIT:ROOM_KBIT));
 }
 // cap: ceiling from the weak-link steps (link-adapt.js), in every audio mode; it wins over
 // the music bitrate. This class stays the only writer of an audio sender's bitrate.
 async sync(sender,state){
  if(typeof sender?.getParameters!=='function'||sender.track?.kind!=='audio'||this.busy.has(sender))return false;
  // A browser that refused the ceiling once is not asked again every three seconds.
  const cap=Number.isFinite(state?.cap)&&state.cap>0&&!this.refused.has(sender)?state.cap:null,want=cap??(this.wanted(sender,state)?MUSIC_BITRATE:null),now=this.applied.get(sender);
  if((now?.value??null)===want)return false;
  this.busy.add(sender);
  try{
   const parameters=sender.getParameters(),encodings=parameters.encodings;if(!encodings?.length)return false;
   const before=now?.before??encodings.map(e=>e.maxBitrate);
   encodings.forEach((e,i)=>{const value=want??before[i];if(value===undefined)delete e.maxBitrate;else e.maxBitrate=value;});
   await sender.setParameters(parameters);
   if(want===null)this.applied.delete(sender);else this.applied.set(sender,{before,value:want});return true;
  }catch{if(cap!==null){this.refused.add(sender);try{state.onRefused?.();}catch{}}return false;}
  finally{this.busy.delete(sender);}
 }
}
