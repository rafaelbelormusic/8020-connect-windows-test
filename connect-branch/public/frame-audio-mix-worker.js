import {FrameAudioMixer} from './frame-audio-mixer.js';
import {CountedFrameTimeline} from './frame-input-timeline.js';
let mixer,writer,stopped=false,draining=false,cursor=null,clock=null,timer,primed=false,warmStarted=null,inputCount=0;
const timelines=new Map(),readers=new Map(),live=new Set(),stats={inputs:{},outputFrames:0,outputBlocks:0,maxWriteMs:0,clockPromotions:0,skippedClockFrames:0};
const notify=()=>postMessage({type:'stats',stats:{...stats,mix:mixer?.snapshot()}});
async function stop(){if(stopped)return;stopped=true;clearInterval(timer);await Promise.allSettled([...readers.values()].map(r=>r.cancel()).concat(writer?.abort()??[]));}
function fail(error){if(stopped)return;postMessage({type:'fault',message:String(error.message).slice(0,160)});void stop();}
async function drain(){
 if(stopped||draining||!clock||!primed)return;draining=true;
 try{while(!stopped&&clock){
   const last=mixer.source(clock).lastEnd;if(last===null)break;
   const available=last-20000,frames=Math.round(mixer.rate*.01),duration=frames/mixer.rate*1e6;
   if(cursor===null||cursor+duration>available)break;
   if(available-cursor>250000){const skip=Math.floor((available-cursor-20000)/duration);cursor+=skip*duration;stats.skippedClockFrames+=skip*frames;}
   const planes=mixer.render(cursor,frames),packed=new Float32Array(frames*2);packed.set(planes[0]);packed.set(planes[1],frames);
   const output=new AudioData({format:'f32-planar',sampleRate:mixer.rate,numberOfFrames:frames,numberOfChannels:2,timestamp:cursor,data:packed});
   try{const at=performance.now();await writer.write(output);stats.maxWriteMs=Math.max(stats.maxWriteMs,performance.now()-at);stats.outputFrames+=frames;stats.outputBlocks++;}finally{output.close();}
   cursor+=duration;
  }
 }catch(error){fail(error);}finally{draining=false;}
}
async function input(id,readable){
 const timeline=new CountedFrameTimeline(mixer.rate);timelines.set(id,timeline);live.add(id);stats.inputs[id]={frames:0,blocks:0,firstTimestamp:null,lastEnd:null,maxTimestampGapMs:0};
 try{const reader=readable.getReader();readers.set(id,reader);while(!stopped){const {done,value:frame}=await reader.read();if(done)break;
   try{if(frame.sampleRate!==mixer.rate||!Number.isInteger(frame.numberOfFrames)||frame.numberOfFrames<1||frame.numberOfFrames>8192||frame.numberOfChannels<1||frame.numberOfChannels>2)throw Error('Unsupported mix input format');const timestamp=timeline.stamp({timestamp:frame.timestamp,frames:frame.numberOfFrames},performance.now()*1000);const planes=Array.from({length:frame.numberOfChannels},(_,planeIndex)=>{const p=new Float32Array(frame.numberOfFrames);frame.copyTo(p,{planeIndex,format:'f32-planar'});return p;});
    const s=stats.inputs[id];s.firstTimestamp??=frame.timestamp;if(s.lastEnd!==null)s.maxTimestampGapMs=Math.max(s.maxTimestampGapMs,(frame.timestamp-s.lastEnd)/1000);s.lastEnd=frame.timestamp+frame.numberOfFrames/frame.sampleRate*1e6;s.frames+=frame.numberOfFrames;s.blocks++;
    s.clock=timeline.snapshot();mixer.push(id,{timestamp,rate:frame.sampleRate,planes});if(!clock)clock=id;warmStarted??=performance.now();
    if(!primed&&performance.now()-warmStarted>=150&&timelines.size===inputCount&&[...timelines.values()].every(t=>t.frames>0)){
     for(const [key,t]of timelines)mixer.shiftBeforeStart(key,t.calibrate());cursor=Math.min(...[...mixer.sources.values()].map(v=>v.lastEnd))-30000;primed=true;postMessage({type:'ready'});
    }
    if(clock===id)await drain();
   }finally{frame.close();}
  }
 }catch(error){fail(error);}finally{live.delete(id);if(clock===id){clock=[...live][0]??null;if(clock){stats.clockPromotions++;void drain();}}if(!live.size&&!stopped){notify();await stop();postMessage({type:'ended'});}}
}
onmessage=({data})=>{
 if(data.type==='init'){
  if(mixer||stopped)return;
  try{mixer=new FrameAudioMixer({rate:data.rate});writer=data.writable.getWriter();if(!Array.isArray(data.inputs)||!data.inputs.length||data.inputs.length>16)throw Error('Invalid input count');inputCount=data.inputs.length;for(const item of data.inputs)mixer.add(item.id);for(const item of data.inputs)void input(item.id,item.readable);timer=setInterval(notify,1000);}catch(error){fail(error);}
 }else if(data.type==='gain'){try{mixer.gain(data.id,data.db);}catch(error){fail(error);}}
 else if(data.type==='mute'){try{mixer.mute(data.id,data.value);}catch(error){fail(error);}}
 else if(data.type==='stop')void stop();
};
