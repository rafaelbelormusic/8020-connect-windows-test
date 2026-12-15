// Isolated SPSC sample handoff. One producer, one consumer; never waits.
// Slots stay consumer-owned until consume(). Metadata is published by Atomics.
const FRAMES=512,CHANNELS=8,METADATA=5,CONTROL=8;
const bytes=slots=>CONTROL*4+slots*METADATA*8+slots*FRAMES*CHANNELS*4;
export function createSharedCaptureRing(slots=16){
 if(!Number.isInteger(slots)||slots<2||slots>64||(slots&(slots-1)))throw Error('Invalid shared capture capacity');
 return{slots,buffer:new SharedArrayBuffer(bytes(slots))};
}
export class SharedCaptureRing{
 constructor(config){
  if(!config||!Number.isInteger(config.slots)||config.slots<2||config.slots>64||(config.slots&(config.slots-1))||!(config.buffer instanceof SharedArrayBuffer)||config.buffer.byteLength!==bytes(config.slots))throw Error('Invalid shared capture ring');
  this.config=config;this.slots=config.slots;this.control=new Int32Array(config.buffer,0,CONTROL);this.metadata=new Float64Array(config.buffer,CONTROL*4,config.slots*METADATA);this.offset=CONTROL*4+config.slots*METADATA*8;
  this.samples=Array.from({length:config.slots},(_,i)=>new Float32Array(config.buffer,this.offset+i*FRAMES*CHANNELS*4,FRAMES*CHANNELS));this.reserved=null;
 }
 reserve(){
  const written=Atomics.load(this.control,0)>>>0,read=Atomics.load(this.control,1)>>>0;
  if(((written-read)>>>0)>=this.slots){this.reserved=null;return null;}
  this.reserved=written;return this.samples[written&(this.slots-1)];
 }
 publish({channels,frames,rate,frame,emittedAt}){
  if(!Number.isInteger(channels)||channels<1||channels>CHANNELS||!Number.isInteger(frames)||frames<1||frames>FRAMES||!Number.isInteger(rate)||rate<8000||rate>192000||!Number.isSafeInteger(frame)||frame<0||!Number.isFinite(emittedAt))throw Error('Invalid shared capture metadata');
  if(this.reserved===null){Atomics.add(this.control,2,1);Atomics.add(this.control,3,frames);return false;}
  const written=this.reserved,i=(written&(this.slots-1))*METADATA;
  this.metadata[i]=channels;this.metadata[i+1]=frames;this.metadata[i+2]=rate;this.metadata[i+3]=frame;this.metadata[i+4]=emittedAt;
  this.reserved=null;Atomics.store(this.control,0,(written+1)|0);return true;
 }
 peek(){
  const read=Atomics.load(this.control,1)>>>0,written=Atomics.load(this.control,0)>>>0;if(read===written)return null;
  if(((written-read)>>>0)>this.slots)throw Error('Invalid shared capture ownership');
  const slot=read&(this.slots-1),i=slot*METADATA,channels=this.metadata[i],frames=this.metadata[i+1],rate=this.metadata[i+2],frame=this.metadata[i+3],emittedAt=this.metadata[i+4];
  if(!Number.isInteger(channels)||channels<1||channels>CHANNELS||!Number.isInteger(frames)||frames<1||frames>FRAMES||!Number.isInteger(rate)||rate<8000||rate>192000||!Number.isSafeInteger(frame)||frame<0||!Number.isFinite(emittedAt))throw Error('Corrupt shared capture metadata');
  // View allocation is on the network worker, not the audio render callback.
  // The samples themselves remain in shared storage until encoding completes.
  return{channels,rate,frame,emittedAt,samples:new Float32Array(this.config.buffer,this.offset+slot*FRAMES*CHANNELS*4,frames*channels)};
 }
 consume(){const read=Atomics.load(this.control,1)>>>0;if(read===(Atomics.load(this.control,0)>>>0))throw Error('Empty shared capture consume');Atomics.store(this.control,1,(read+1)|0);}
 metrics(){return{written:Atomics.load(this.control,0)>>>0,consumed:Atomics.load(this.control,1)>>>0,droppedPackets:Atomics.load(this.control,2)>>>0,droppedFrames:Atomics.load(this.control,3)>>>0,capacity:this.slots};}
}
