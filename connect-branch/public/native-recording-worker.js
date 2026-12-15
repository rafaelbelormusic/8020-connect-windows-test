// Local decoded PCM only. No device access, network, output selection or gain.
let started=false;
self.onmessage=async({data})=>{
 if(started||!data.readable||!data.port)return;started=true;
 const port=data.port,reader=data.readable.getReader();let frame=0,sequence=0,lastForwardAt=null;
 const numeric=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=1e12;
 port.onmessage=({data})=>{if(data?.type==='player-fault')postMessage({type:'fault'});else if(data?.type==='playout-stats'){const metrics={};for(const[key,value]of Object.entries(data))if(numeric(value))metrics[key]=value;
  for(const[key,fields]of[['ingressGaps',['renderFrame','sequence','forwardGapMs','renderGapMs','excessMs']],['underrunFrames',['renderFrame','sequence','reserveMs']]])if(Array.isArray(data[key]))metrics[key]=data[key].slice(-16).map(event=>{const row={};for(const field of fields)if(numeric(event?.[field]))row[field]=event[field];return row;});
  postMessage({type:'stats',metrics});}};port.start();
 try{while(true){const {done,value}=await reader.read();if(done)break;try{
  if(value.numberOfChannels!==2||value.sampleRate!==48000||!Number.isInteger(value.numberOfFrames)||value.numberOfFrames<1||value.numberOfFrames>4096)throw Error('RECORDING_PCM_FORMAT');
  const samples=new Float32Array(value.numberOfFrames*2);
  for(let c=0;c<2;c++){const plane=new Float32Array(value.numberOfFrames);value.copyTo(plane,{planeIndex:c,format:'f32-planar'});for(let n=0;n<plane.length;n++)samples[n*2+c]=plane[n];}
  // Adjacent intervals on this worker's monotonic clock, never a subtraction
  // between unrelated worker/render time origins or a network-latency claim.
  const forwardedAt=performance.now(),gap=lastForwardAt===null?null:forwardedAt-lastForwardAt;
  lastForwardAt=Number.isFinite(forwardedAt)?forwardedAt:null;
  port.postMessage({source:'native-recording',revision:1,sequence:sequence++>>>0,frame,rate:48000,channels:2,samples,...(Number.isFinite(gap)&&gap>=0&&gap<=60000?{forwardGapMs:gap}:{})},[samples.buffer]);frame+=value.numberOfFrames;
 }finally{value.close();}}postMessage({type:'ended'});}catch{postMessage({type:'fault'});}finally{try{await reader.cancel();}catch{}port.close();}
};
