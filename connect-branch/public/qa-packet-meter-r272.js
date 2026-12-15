class PacketMeter extends AudioWorkletProcessor{
 constructor(){super();this.frames=0;this.leftEnergy=0;this.rightEnergy=0;this.stereoFrames=0;this.port.onmessage=event=>this.port.postMessage({id:event.data.id,frames:this.frames,stereoFrames:this.stereoFrames,leftEnergy:this.leftEnergy,rightEnergy:this.rightEnergy});}
 process(inputs){const left=inputs[0]?.[0],right=inputs[0]?.[1];if(left){this.frames+=left.length;for(let i=0;i<left.length;i++)this.leftEnergy+=left[i]*left[i];}if(right){this.stereoFrames+=right.length;for(let i=0;i<right.length;i++)this.rightEnergy+=right[i]*right[i];}return true;}
}
registerProcessor('qa-packet-meter-r272',PacketMeter);
