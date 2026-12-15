import {DirectMediaPeer} from './qa-direct-peer-r154.js';
import {createFrameAudioOutput} from './frame-audio-output.js';
// Quarantined original-RTP versus decoded-frame comparison. One remote source.
export class FrameMediaPeer extends DirectMediaPeer {
 constructor(options){super(options);this.frameStats=null;this.frameReady=false;this.listeningFrames=false;this.makeFrameOutput=options.frameOutput??createFrameAudioOutput;this.makeElement=options.makeElement??(()=>document.createElement('audio'));this.makeStream=options.makeStream??(tracks=>new MediaStream(tracks));const original=this.pc.ontrack;
  this.pc.ontrack=event=>{original(event);const track=event.streams[0]?.getAudioTracks()[0];if(!track||this.adapter||this.closed)return;try{this.adapter=this.makeFrameOutput(track,{onStats:value=>this.frameStats=value,onError:error=>{this.frameReady=false;this.onError(error);}});const audio=this.processedElement=this.makeElement();audio.controls=true;audio.muted=true;audio.autoplay=true;audio.setAttribute('aria-label','Verarbeiteter RTP-Audioempfang');audio.srcObject=this.adapter.stream;this.element.after(audio);this.frameInitialized=(async()=>{await this.adapter.ready;if(this.closed)return;const sink=this.element.sinkId;if(typeof audio.setSinkId!=='function')throw Error('Frame-Ausgabe kann das gewählte Gerät nicht verwenden');await audio.setSinkId(sink??'');if(this.closed)return;await audio.play();if(this.closed)return;this.frameReady=true;options.onFrameReady?.();})().catch(error=>{if(!this.closed)this.onError(error);});}catch(error){this.onError(error);}};
 }
 chooseFrames(value){if(this.closed||value&&!this.frameReady)throw Error('Frame-Ausgabe noch nicht bereit');this.listeningFrames=value;this.element.muted=value;if(this.processedElement)this.processedElement.muted=!value;}
 setFrameGain(db){if(!this.adapter||!this.frameReady)throw Error('Frame-Ausgabe noch nicht bereit');this.adapter.setGain(db);}
 recordingStream(){if(!this.frameReady||!this.adapter)throw Error('Verarbeitete Aufnahmequelle noch nicht bereit');return this.makeStream([...this.adapter.stream.getAudioTracks(),...(this.remoteStream?.getVideoTracks()??[])]);}
 close(){if(this.closed)return;this.frameReady=false;this.adapter?.stop();if(this.processedElement){this.processedElement.pause();this.processedElement.srcObject=null;this.processedElement.remove();}super.close();}
}
export function frameOutputTrial({apply,current,onPhase=()=>{},onFinish=()=>{},schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id),duration=45000}){
 let stopped=false,timer,resolve;const phases=[['original-before',false,0,duration],['frames',true,0,duration],['original-after',false,0,duration],['frames-plus20',true,20,20000],['frames-zero',true,0,20000]],done=new Promise(r=>resolve=r);
 function finish(completed){if(stopped)return;stopped=true;cancel(timer);onFinish({completed});resolve(completed);}
 function step(index){if(stopped)return;if(!current()){finish(false);return;}if(index===phases.length){finish(true);return;}const[name,frames,db,ms]=phases[index];try{apply({frames,db});onPhase({name,frames,db,ms});timer=schedule(()=>step(index+1),ms);}catch(error){finish(false);throw error;}}
 step(0);return{done,cancel:()=>finish(false)};
}
