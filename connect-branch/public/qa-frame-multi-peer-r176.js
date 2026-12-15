import {DirectMediaPeer} from './qa-direct-peer-r154.js';
import {createFrameAudioMix} from './frame-audio-mix-output.js';

// Fixed two-track remote comparison; normal call and device ownership unchanged.
export class FrameMultiPeer extends DirectMediaPeer {
 constructor(options){
  super({...options,receiveAudio:false});this.frameReady=false;this.listeningFrames=false;this.frameStats=null;this.audioTracks=new Map();this.originals=[];this.originalReady=[];this.mixEnabled=options.mixEnabled===true;this.expectedAudioTracks=options.expectedAudioTracks??2;this.makeElement=options.makeElement??(()=>document.createElement('audio'));this.makeStream=options.makeStream??(tracks=>new MediaStream(tracks));this.makeMix=options.frameMix??createFrameAudioMix;
  if(this.mixEnabled&&!options.stream.getAudioTracks().length)for(let i=0;i<this.expectedAudioTracks;i++)this.pc.addTransceiver('audio',{direction:'recvonly'});
  this.pc.ontrack=event=>{
   if(this.closed)return;const stream=event.streams[0];if(!stream){this.onError(Error('Empfangsspur ohne Stream'));return;}this.remoteStream=stream;if(this.element.srcObject!==stream)this.element.srcObject=stream;this.element.muted=true;void this.element.play().catch(e=>{if(!this.closed)this.onError(e);});
   if(!this.mixEnabled||event.track.kind!=='audio'||this.audioTracks.has(event.track.id))return;
   const order=this.pc.getTransceivers().indexOf(event.transceiver);this.audioTracks.set(event.track.id,{track:event.track,order,mid:event.transceiver?.mid??null});
   const audio=this.makeElement();audio.controls=true;audio.autoplay=true;audio.muted=true;audio.setAttribute('aria-label','Originale RTP-Audiospur');audio.srcObject=this.makeStream([event.track]);this.element.after(audio);this.originals.push(audio);
   const prepared=(async()=>{await audio.setSinkId(this.element.sinkId??'');if(!this.closed)await audio.play();})();void prepared.catch(()=>{});this.originalReady.push(prepared);
   if(this.audioTracks.size>this.expectedAudioTracks){this.onError(Error('Unerwartete zusätzliche RTP-Spur'));return;}
   if(this.audioTracks.size===this.expectedAudioTracks&&!this.initializing){this.initializing=true;this.frameInitialized=this.initialize(options).catch(e=>{if(!this.closed)this.onError(e);});}
  };
 }
 async initialize(options){
  this.sourceOrder=[...this.audioTracks.values()].sort((a,b)=>a.order-b.order);const tracks=this.sourceOrder.map(v=>v.track);
  this.adapter=this.makeMix(tracks,{onStats:value=>this.frameStats=value,onError:error=>{this.frameReady=false;this.onError(error);}});
  const audio=this.processedElement=this.makeElement();audio.controls=true;audio.autoplay=true;audio.muted=true;audio.setAttribute('aria-label','Geschützte RTP-Audiosumme');audio.srcObject=this.adapter.stream;this.element.after(audio);
  await Promise.all([this.adapter.ready,...this.originalReady]);if(this.closed)return;await audio.setSinkId(this.element.sinkId??'');if(this.closed)return;await audio.play();if(this.closed)return;this.frameReady=true;this.chooseFrames(false);options.onFrameReady?.();
 }
 chooseFrames(value){if(this.closed||!this.frameReady)throw Error('RTP-Summe noch nicht bereit');this.listeningFrames=value;this.element.muted=true;for(const audio of this.originals)audio.muted=value;this.processedElement.muted=!value;}
 setFrameGain(db){if(!this.frameReady)throw Error('RTP-Summe noch nicht bereit');for(let i=0;i<this.expectedAudioTracks;i++)this.adapter.gain(i,db);}
 muteFrameSource(index,value){if(!this.frameReady)throw Error('RTP-Summe noch nicht bereit');this.adapter.mute(index,value);}
 recordingStream(){if(!this.frameReady)throw Error('RTP-Aufnahmequelle noch nicht bereit');return this.makeStream([...this.adapter.stream.getAudioTracks(),...(this.remoteStream?.getVideoTracks()??[])]);}
 close(){if(this.closed)return;this.frameReady=false;this.adapter?.stop();for(const audio of [...this.originals,this.processedElement].filter(Boolean)){audio.pause();audio.srcObject=null;audio.remove();}super.close();}
}
export function multiFrameTrial({apply,current,onPhase=()=>{},onFinish=()=>{},onError=()=>{},schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id)}){
 let stopped=false,timer,resolve;const done=new Promise(r=>resolve=r),phases=[['original-before',false,[false,false],0,30000],['frames',true,[false,false],0,30000],['original-after',false,[false,false],0,30000],['first-only',true,[false,true],0,15000],['second-only',true,[true,false],0,15000],['frames-plus20',true,[false,false],20,20000],['frames-zero',true,[false,false],0,20000]];
 function finish(completed){if(stopped)return;stopped=true;cancel(timer);onFinish({completed});resolve(completed);}
 function step(index){if(stopped)return;if(!current()){finish(false);return;}if(index===phases.length){finish(true);return;}const[name,frames,muted,db,ms]=phases[index];try{apply({frames,muted,db});onPhase({name,frames,muted,db,ms});timer=schedule(()=>step(index+1),ms);}catch(error){onError(error);finish(false);}}
 step(0);return{done,cancel:()=>finish(false)};
}
