// Host sync: every guest must hear the shared browser and my playing together.
// Two tracks have two independent receive buffers, so send one: the browser is
// added to my microphone track, delayed by my own loop (what I hear of the
// browser, I play to, the microphone brings it back this much later).
import {SteppedDelay} from './stepped-delay.js';
const ms=value=>Number.isFinite(value)&&value>0?value*1000:0;
export function ownLoopMs({context,outputContext=null,trackLatency,echoFrames=0,rate=48000}){
 const route=outputContext&&outputContext!==context?ms(outputContext.baseLatency)+ms(outputContext.outputLatency)+7:ms(context.outputLatency);
 const capture=ms(trackLatency)||10,echo=Number.isFinite(echoFrames)&&echoFrames>0?1000*echoFrames/rate:0;
 return Math.round(Math.min(250,ms(context.baseLatency)+route+capture+7+echo));
}
export function hostMixMicrophone(sources,{context,mode}){
 if(mode==='lossless')return null;
 // A microphone sent on Connect's native route (Audio-Priorität, own Opus/RTP) never carries this track to the guest:
 // mixing the browser into it would silence the browser for them (Rafael 30.11.2026: "wenn ich host sync an habe
 // scheint der browsersound garnicht beim guest anzukommen"). Then the browser keeps its own track.
 return [...sources].find(source=>!source.program&&!source.synthetic&&!source.unavailable&&!source.directSend&&!source.nativeRtpSession&&source.graph?.context===context&&typeof source.graph.setVoiceSend==='function')??null;
}
export class HostSyncMix{
 constructor({createDelay=context=>new SteppedDelay(context)}={}){this.createDelay=createDelay;this.current=null;}
 get mixed(){return this.current?.program??null;}
 snapshot(){return{mixed:!!this.current,delayMs:this.current?.delay.ms??null};}
 update({active,program,microphone,audible,delayMs}){
  const usable=active&&program&&microphone&&program.graph?.context===microphone.graph?.context;
  const same=this.current&&usable&&this.current.program===program&&this.current.programGraph===program.graph&&this.current.graph===microphone.graph;
  if(this.current&&!same)this.stop();
  if(!usable)return false;
  if(!this.current){
   const context=program.graph.context,delay=this.createDelay(context),gain=context.createGain();gain.gain.value=0;
   delay.set(delayMs,{immediate:true});program.graph.recordingNode.connect(delay.input);delay.connect(gain);gain.connect(microphone.graph.guard);
   program.graph.setVoiceSend(false);
   // The recording gets browser and microphone as the guest hears them.
   const monitor=program.monitorDelay,tap=program.recordingTap;let retapped=false;
   if(monitor&&tap&&tap.context===context){try{monitor.output.disconnect(tap);delay.connect(tap);retapped=true;}catch{}}
   this.current={program,programGraph:program.graph,graph:microphone.graph,delay,gain,audible:null,monitor,tap,retapped};
  }
  if(Math.abs(this.current.delay.ms-delayMs)>=10)this.current.delay.set(delayMs);
  if(this.current.audible!==audible){this.current.audible=audible;const {gain}=this.current;gain.gain.setTargetAtTime(audible?1:0,gain.context.currentTime,.008);}
  return true;
 }
 stop(){
  const c=this.current;if(!c)return;this.current=null;
  try{c.programGraph.recordingNode.disconnect(c.delay.input);}catch{}
  c.delay.dispose();if(c.retapped)try{c.monitor.connect(c.tap);}catch{}try{c.gain.disconnect();}catch{}
  c.programGraph.setVoiceSend(true);
 }
}
