// Numeric recording measurements only; the existing journal owns local storage.
const fields=['ingressMeasuredPackets','dispatchDelayedPackets','maxForwardGapMs','maxArrivalRenderGapMs','maxDispatchExcessMs','reportedFrame','underrunEpisodes','reserveMs','queuedMs','discardedMs','maxResidenceMs','overflowDiscardedMs','catchupDiscardedMs','staleDiscardedMs','underrunMs','sourceChannels','sourceRate','outputChannels','outputRate'];
const numeric=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=1e12;
export class RecordingDiagnostics{
 constructor({recorder,journal,now=()=>performance.now(),wall=()=>Date.now()}={}){Object.assign(this,{recorder,journal,now,wall});this.recording=0;this.last=null;this.running=false;this.slots=new WeakMap();this.nextSlot=0;this.state='ready';}
 capture(kind='sample'){
  try{
   const active=this.recorder.active===true;
   if(kind==='sample'&&!active||kind==='recording'&&this.running)return null;
   if(active&&!this.running){this.recording++;this.running=true;this.slots=new WeakMap();this.nextSlot=0;}
   if(!this.recording)return null;
   const sources=[];let available=0;
   for(const input of this.recorder.inputs.values()){
    let raw;try{raw=input.diagnostics?.();}catch{continue;}if(!raw)continue;available++;
    if(sources.length>=8)continue;if(!this.slots.has(input))this.slots.set(input,this.nextSlot++);
    const row={slot:this.slots.get(input)};for(const key of fields)if(numeric(raw[key]))row[key]=raw[key];
    for(const[key,keys]of[['ingressGaps',['renderFrame','sequence','forwardGapMs','renderGapMs','excessMs']],['underrunFrames',['renderFrame','sequence','reserveMs']]])if(Array.isArray(raw[key]))row[key]=raw[key].slice(-8).map(event=>{const clean={};for(const key of keys)if(numeric(event?.[key]))clean[key]=event[key];return clean;});
    sources.push(row);
   }
   const stage=['sample','recording','complete','error','stopped','pagehide'].includes(kind)?kind:'other';
   const atMs=this.now(),wallMs=this.wall();if(!numeric(atMs)||!Number.isFinite(wallMs)||wallMs<0||wallMs>8.64e15)return null;
   const previous=this.last?.recording===this.recording?this.last:null;
   const retained=!sources.length&&!active&&previous;
   this.last={recording:this.recording,kind:stage,active,atMs,wallMs,sources:sources.length?sources:retained?structuredClone(previous.sources):[],omittedSources:retained?previous.omittedSources:Math.max(0,available-8)};
   if(!active)this.running=false;
   this.journal.append(this.last);
   if(['complete','error','stopped','pagehide'].includes(stage))void Promise.resolve(this.journal.flush?.()).catch(()=>{this.state='unavailable';});
   return structuredClone(this.last);
  }catch{this.state='unavailable';return null;}
 }
 async report(){
  if(this.recorder.active)this.capture('sample');
  let retained;try{retained=await this.journal.snapshot();}catch{retained={state:'unavailable',runs:[]};}
  return{version:1,state:this.state,current:this.last?structuredClone(this.last):null,retained,scope:'Local recording-only numeric measurements. Missing diagnostics are not zero delay/loss. At most8sources and8events per list; retained history is bounded by the local journal.'};
 }
}
