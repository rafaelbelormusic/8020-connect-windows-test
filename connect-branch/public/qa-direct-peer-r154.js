import {opusStereoSdp} from './opus-stereo.js';
// Intentionally no AudioContext, worklet, PCM channel, source graph or player.
// The exact original device track enters RTP; the exact remote stream enters
// the native media element. This is a scoped comparison, not the complete app.
export class DirectMediaPeer {
 constructor({id,self,stream,config,send,element,receiveAudio=true,onError=()=>{},factory=value=>new RTCPeerConnection(value)}){
  Object.assign(this,{id,self,stream,send,element,onError});this.pc=factory(config);this.pending=[];this.closed=false;this.chain=Promise.resolve();this.offered=false;
  if(receiveAudio&&!stream.getAudioTracks().length)this.pc.addTransceiver('audio',{direction:'recvonly'});
  for(const track of stream.getTracks())this.pc.addTrack(track,stream);
  this.pc.onicecandidate=({candidate})=>{if(candidate&&!this.closed)this.send({kind:'candidate',candidate:candidate.toJSON()});};
  this.pc.ontrack=({streams,track})=>{if(this.closed)return;const stream=streams[0];if(!stream){this.onError(Error('Empfangsspur ohne Stream'));return;}this.remoteStream=stream;if(this.element.srcObject!==stream)this.element.srcObject=stream;this.element.muted=false;this.element.play().catch(error=>{if(!this.closed)this.onError(error);});};
  this.pc.onnegotiationneeded=()=>{if(self<id&&!this.offered&&!this.closed){this.offered=true;this.enqueue(async()=>{const offer=await this.pc.createOffer();if(this.closed)return;await this.pc.setLocalDescription({type:offer.type,sdp:opusStereoSdp(offer.sdp)});if(!this.closed)this.send({kind:'offer',description:this.pc.localDescription});});}};
 }
 enqueue(operation){this.chain=this.chain.then(async()=>{if(!this.closed)await operation();}).catch(error=>{if(!this.closed)this.onError(error);});return this.chain;}
 receive(value){return this.enqueue(async()=>{
  if(value.kind==='candidate'){if(!this.pc.remoteDescription)this.pending.push(value.candidate);else await this.pc.addIceCandidate(value.candidate);return;}
  if(!['offer','answer'].includes(value.kind)||value.description?.type!==value.kind)throw Error('Ungültige direkte Medienbeschreibung');
  await this.pc.setRemoteDescription(value.description);if(this.closed)return;
  for(const candidate of this.pending.splice(0)){if(this.closed)return;await this.pc.addIceCandidate(candidate);}
  if(value.kind==='offer'){const answer=await this.pc.createAnswer();if(this.closed)return;await this.pc.setLocalDescription({type:answer.type,sdp:opusStereoSdp(answer.sdp)});if(!this.closed)this.send({kind:'answer',description:this.pc.localDescription});}
 });}
 close(){if(this.closed)return;this.closed=true;this.pending=[];this.pc.ontrack=this.pc.onicecandidate=this.pc.onnegotiationneeded=null;this.pc.close();this.element.pause();this.element.srcObject=null;}
}
