// Switching one link between the fast way (Opus over the HD channel) and RTP Opus without a hole (10.12.2026).
// Before: the sender stopped HD the moment the receiver asked for it, noticed that on its page up to a second later and
// only then built the RTP way. Cloud run 47745195936: 230-1010 ms of gaps per 48 s at 3-5 % loss although RTP itself has
// 0-50 ms. Now the new way starts first, the source catalog switches the receiver over (it keeps the way the catalog does
// not name silent, app.js applyRemoteMix), and the old way stops last.
//  hd        HD runs, no RTP                      catalog lossless
//  warming   HD runs, RTP starts (silent there)   catalog lossless   until RTP packets really flow
//  rtp       RTP runs, HD held after overlapMs    catalog speech
//  returning RTP runs, HD starts again (silent)   catalog speech     until backMs passed
// Going back to hd, RTP stays overlapMs longer.
export const HANDOVER=Object.freeze({overlapMs:400,backMs:1200});
export class LinkHandover{
 constructor({now=()=>performance.now(),...options}={}){Object.assign(this,HANDOVER,options,{now});this.state='hd';this.at=-Infinity;}
 go(state){this.state=state;this.at=this.now();}
 // opus: the link should be on RTP Opus; rtpFlowing: this side's RTP audio to the peer is being sent.
 // gradual=false (group tiers, room without the fast way): the old immediate switch.
 update({opus,rtpFlowing=false,gradual=true}){
  if(!gradual){const to=opus?'rtp':'hd';if(this.state!==to){this.state=to;this.at=-Infinity;}return this.view();}
  const age=this.now()-this.at;
  if(opus){
   if(this.state==='hd')this.go('warming');
   else if(this.state==='warming'&&rtpFlowing)this.go('rtp');
   else if(this.state==='returning')this.go('rtp');
  }else if(this.state==='rtp')this.go('returning');
  else if(this.state==='warming')this.go('hd');
  else if(this.state==='returning'&&age>=this.backMs)this.go('hd');
  return this.view();
 }
 // speech: RTP senders on; catalog: the mode named to the receiver; hold: HD stopped on this link.
 view(){
  const old=this.now()-this.at>=this.overlapMs;
  if(this.state==='warming')return{speech:true,catalog:'lossless',hold:false};
  if(this.state==='rtp')return{speech:true,catalog:'speech',hold:old};
  if(this.state==='returning')return{speech:true,catalog:'speech',hold:false};
  return{speech:!old,catalog:'lossless',hold:false};
 }
}
