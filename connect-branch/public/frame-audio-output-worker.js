import {FrameAudioProcessing} from './frame-audio-processing.js';
let reader,writer,processing,stopped=false,db=0,muted=false,timer;const stats={inputFrames:0,outputFrames:0,blocks:0,formatChanges:0,maxWriteMs:0,sourceGaps:0,maxSourceGapMs:0};let previousEnd=null;
const stop=async()=>{if(stopped)return;stopped=true;clearInterval(timer);await Promise.allSettled([reader?.cancel(),writer?.abort()]);};
async function run(readable,writable){reader=readable.getReader();writer=writable.getWriter();postMessage({type:'ready'});timer=setInterval(()=>postMessage({type:'stats',stats}),1000);
 try{while(!stopped){const {done,value:frame}=await reader.read();if(done)break;let output;try{
   if(!processing||processing.rate!==frame.sampleRate||processing.channels!==frame.numberOfChannels){processing=new FrameAudioProcessing({rate:frame.sampleRate,channels:frame.numberOfChannels,db,muted});stats.formatChanges++;Object.assign(stats,{rate:frame.sampleRate,inputChannels:frame.numberOfChannels,outputChannels:processing.outputChannels});previousEnd=null;}
   if(!Number.isInteger(frame.numberOfFrames)||frame.numberOfFrames<1||frame.numberOfFrames>8192)throw Error('Invalid frame length');
   const input=Array.from({length:frame.numberOfChannels},(_,planeIndex)=>{const data=new Float32Array(frame.numberOfFrames);frame.copyTo(data,{planeIndex,format:'f32-planar'});return data;});
   const planes=processing.process(input),packed=new Float32Array(planes.length*frame.numberOfFrames);for(let c=0;c<planes.length;c++)packed.set(planes[c],c*frame.numberOfFrames);
   output=new AudioData({format:'f32-planar',sampleRate:frame.sampleRate,numberOfFrames:frame.numberOfFrames,numberOfChannels:planes.length,timestamp:frame.timestamp,data:packed});
   if(previousEnd!==null&&frame.timestamp-previousEnd>1000){stats.sourceGaps++;stats.maxSourceGapMs=Math.max(stats.maxSourceGapMs,(frame.timestamp-previousEnd)/1000);}previousEnd=frame.timestamp+frame.numberOfFrames/frame.sampleRate*1e6;
   stats.inputFrames+=frame.numberOfFrames;const at=performance.now();await writer.write(output);stats.maxWriteMs=Math.max(stats.maxWriteMs,performance.now()-at);stats.outputFrames+=frame.numberOfFrames;stats.blocks++;
  }finally{output?.close();frame.close();}}
 }catch(error){if(!stopped)postMessage({type:'fault',message:String(error.message).slice(0,160)});}finally{await stop();postMessage({type:'ended',stats});}}
onmessage=({data})=>{if(data.type==='init'){if(reader||stopped)return;void run(data.readable,data.writable);}else if(data.type==='gain'){try{if(!Number.isFinite(data.db)||data.db< -60||data.db>20)throw Error('Invalid gain');db=data.db;processing?.setGain(db);}catch{postMessage({type:'fault',message:'Invalid gain'});}}else if(data.type==='mute'){muted=data.muted===true;if(processing)processing.muted=muted;}else if(data.type==='stop')void stop();};
