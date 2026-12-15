// Pre-join capture stays local until take() hands the exact stream to admitted media scope.
export class ScreenPreview {
 constructor({media,video,onState=()=>{},watch=()=>()=>{}}){Object.assign(this,{media,video,onState,watch});this.stream=null;this.additional=[];this.generation=0;this.pending=false;this.watches=new Map();}
 unwatch(){for(const stop of this.watches.values())stop();this.watches.clear();}
 watchAdopted(){
  const generation=this.generation;
  for(const stream of this.streams()){
   if(this.watches.has(stream))continue;
   const current=()=>this.generation===generation&&this.streams().includes(stream)&&stream.getVideoTracks()[0]?.readyState==='live';
   const stop=this.watch(stream,{current,replace:replacement=>{
    if(!current())return false;
    const extra=this.additional.find(entry=>entry.stream===stream),video=extra?extra.video:this.video;
    const track=replacement.getVideoTracks()[0];if(!video||!track||track.readyState!=='live')return false;
    // ScreenMemory has independently verified a decoded replacement image.
    // Ownership changes synchronously, so take/stop cannot capture the old
    // stream while an asynchronous playback promise is pending.
    if(extra)extra.stream=replacement;else this.stream=replacement;
    video.srcObject=replacement;
    const previousStop=this.watches.get(stream);this.watches.delete(stream);previousStop?.();
    for(const old of stream.getTracks()){old.onended=null;old.stop();}
    track.onended=()=>{if(this.streams().includes(replacement))this.stop();};
    try{Promise.resolve(video.play()).catch(error=>{if(this.streams().includes(replacement))this.onState('error',error.message);});}catch(error){this.onState('error',error.message);}
    this.watchAdopted();this.onState('ready','');return true;
   }});
   this.watches.set(stream,stop);
  }
 }
 stop(){this.generation++;this.unwatch();for(const value of this.additional){value.video?.remove();for(const track of value.stream.getTracks()){track.onended=null;track.stop();}}this.additional=[];const stream=this.stream;this.stream=null;this.video.pause();this.video.srcObject=null;this.video.hidden=true;for(const track of stream?.getTracks()??[]){track.onended=null;track.stop();}this.onState('idle','');}
 async start(){if(this.pending)return;this.stop();const generation=this.generation;this.pending=true;this.onState('loading','Quelle auswählen …');let stream;try{stream=await this.media.getDisplayMedia({video:{resizeMode:'none'},audio:false});if(generation!==this.generation){stream.getTracks().forEach(track=>track.stop());return;}const track=stream.getVideoTracks()[0];if(!track||track.readyState==='ended')throw Error('Bildschirmquelle nicht verfügbar.');this.stream=stream;track.onended=()=>{if(this.stream===stream)this.stop();};this.video.srcObject=stream;this.video.hidden=false;await this.video.play();if(generation===this.generation){this.watchAdopted();this.onState('ready','');}}catch(error){if(generation===this.generation){this.stop();this.onState('error',error.message);}}finally{this.pending=false;}}
 async restore(streams){this.stop();const generation=this.generation;const [primary,...additional]=streams;if(!primary)return;try{this.stream=primary;this.video.srcObject=primary;this.video.hidden=false;for(const stream of additional){const video=this.video.cloneNode?.(false);if(video){video.removeAttribute?.('id');video.srcObject=stream;video.hidden=false;video.muted=true;video.autoplay=true;video.playsInline=true;this.video.after(video);}this.additional.push({stream,video});}await Promise.all([this.video.play(),...this.additional.map(value=>value.video?.play())]);if(generation===this.generation){this.watchAdopted();this.onState('ready','');}}catch(error){if(generation===this.generation){this.stop();this.onState('error',error.message);}throw error;}}
 streams(){return[this.stream,...this.additional.map(value=>value.stream)].filter(Boolean);}
 takeAll(){const streams=this.streams();for(const stream of streams)for(const track of stream.getTracks())track.onended=null;this.additional.forEach(value=>value.video?.remove());this.additional=[];this.take();return streams;}
 take(){this.unwatch();const stream=this.stream;this.stream=null;this.generation++;this.video.pause();this.video.srcObject=null;this.video.hidden=true;if(stream)for(const track of stream.getTracks())track.onended=null;this.onState('idle','');return stream;}
}
