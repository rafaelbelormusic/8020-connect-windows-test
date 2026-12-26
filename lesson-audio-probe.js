class LessonAudioProbe extends AudioWorkletProcessor {
  block = new Float32Array(4096);
  offset = 0;
  nextFrame = null;

  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel?.length) {
      this.offset = 0;
      this.nextFrame = null;
      return true;
    }
    if (currentFrame !== this.nextFrame) this.offset = 0;
    this.nextFrame = currentFrame + channel.length;
    let consumed = 0;
    while (consumed < channel.length) {
      const count = Math.min(this.block.length - this.offset, channel.length - consumed);
      this.block.set(channel.subarray(consumed, consumed + count), this.offset);
      consumed += count;
      this.offset += count;
      if (this.offset === this.block.length) {
        this.port.postMessage({ samples: this.block, endFrame: currentFrame + consumed }, [this.block.buffer]);
        this.block = new Float32Array(4096);
        this.offset = 0;
      }
    }
    return true;
  }
}

registerProcessor('lesson-audio-probe', LessonAudioProbe);
