class Capture extends AudioWorkletProcessor {
  constructor(options={}) { super();this.captureTiming=options.processorOptions?.captureTiming===true;this.smallPackets=options.processorOptions?.smallPackets===true; this.size = 0; this.used = 0; this.channels = 0; this.firstFrame = 0; this.stopped = false; this.active=true; this.transportPort=null;
    this.levelPeak=0;this.levelSquares=0;this.levelSamples=0;this.levelFrames=0;this.levelClipped=0;this.inputFrames=0;this.missingFrames=0;
    this.port.onmessage = ({data}) => {
      if(this.stopped){data.bind?.close?.();return;}
      if(data.bind) { if(this.transportPort&&this.transportPort!==data.bind)this.transportPort.close();this.transportPort=data.bind;const clockPort=this.transportPort;clockPort.onmessage=({data:probe})=>{if(this.transportPort===clockPort&&!this.stopped&&probe.type==='capture-clock'&&Number.isSafeInteger(probe.nonce))clockPort.postMessage({type:'capture-clock',nonce:probe.nonce,frame:currentFrame,rate:sampleRate});};this.transportPort.start?.(); this.active=data.enabled; this.used=0; this.transportPort.postMessage({type:'state',enabled:this.active}); }
      if(typeof data.enabled==='boolean' && !data.bind) { this.active=data.enabled; this.used=0; this.transportPort?.postMessage({type:'state',enabled:this.active}); }
      if(typeof data.smallPackets==='boolean'&&data.smallPackets!==this.smallPackets){this.flush();this.smallPackets=data.smallPackets;if(this.channels>0){this.size=this.smallPackets?2**Math.floor(Math.log2(256/this.channels)):512;this.samples=new Float32Array(this.size*this.channels);this.used=0;}}
      if(data.unbind) { this.transportPort?.close(); this.transportPort=null; this.active=true; this.used=0; }
      if(data.dispose) { this.stopped=true; this.samples=null; this.used=0; this.transportPort?.postMessage({dispose:true}); this.transportPort?.close(); this.transportPort=null; this.port.close?.(); }
    };
  }
  flush() {
    if(!this.used)return;
    const samples=this.used===this.size?this.samples:this.samples.slice(0,this.used*this.channels);
    (this.transportPort??this.port).postMessage({channels:this.channels,rate:sampleRate,frame:this.firstFrame,samples,...(this.captureTiming?{emittedAt:Date.now()}: {})},[samples.buffer]);
    this.samples=new Float32Array(this.size*this.channels);this.used=0;
  }
  // Legacy meter field "clipped" counts samples above unity, not hard clipping
  // in this Float32 path. Keep finite headroom untouched for the final sum.
  reportLevel(frames) {
    this.levelFrames+=frames;if(this.levelFrames<sampleRate/5)return;
    this.port.postMessage({type:'level',peak:this.levelPeak,rms:this.levelSamples?Math.sqrt(this.levelSquares/this.levelSamples):0,clipped:this.levelClipped,frame:currentFrame+frames,rate:sampleRate,inputFrames:this.inputFrames,missingFrames:this.missingFrames});
    this.levelPeak=0;this.levelSquares=0;this.levelSamples=0;this.levelFrames=0;this.levelClipped=0;
  }
  process(inputs,outputs) {
    if (this.stopped) return false;
    const input = inputs[0];
    // A missing render block is a real source-time hole, never contiguous PCM.
    // Emit the existing partial packet so valid music is retained on both sides.
    if(!input?.length||!input[0]?.length){const frames=outputs?.[0]?.[0]?.length??128;this.missingFrames+=frames;this.flush();this.reportLevel(frames);return true;}
    if(this.used&&currentFrame!==this.firstFrame+this.used)this.flush();
    const channels = Math.min(8, input.length);
    for(let c=0;c<channels;c++)for(let i=0;i<input[c].length;i++){
      const raw=input[c][i],value=Number.isFinite(raw)?raw:0,absolute=Math.abs(value);this.levelPeak=Math.max(this.levelPeak,absolute);this.levelSquares+=value*value;this.levelSamples++;if(absolute>1)this.levelClipped++;
    }
    this.inputFrames+=input[0].length;this.reportLevel(input[0].length);
    if(this.transportPort && !this.active)return true;
    if (channels !== this.channels) { this.channels = channels;this.size=this.smallPackets?2**Math.floor(Math.log2(256/channels)):512; this.samples = new Float32Array(this.size * channels); this.used = 0; }
    for (let i = 0; i < input[0].length; i++) {
      if (!this.used) this.firstFrame = currentFrame + i;
      for (let c = 0; c < channels; c++) { const value=input[c][i];this.samples[this.used * channels + c] = Number.isFinite(value)?value:0; }
      if (++this.used === this.size) {
        this.flush();
      }
    }
    return true;
  }
}
registerProcessor('pcm-capture', Capture);
