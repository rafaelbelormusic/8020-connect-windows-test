// Local QA candidate; no normal call integration or unsupported-browser fallback.
export function createFrameAudioMix(tracks,{runtime=globalThis,rate=48000,onStats=()=>{},onError=()=>{}}={}){
 if(!Array.isArray(tracks)||!tracks.length||tracks.length>16||tracks.some(t=>t?.kind!=='audio'||t.readyState!=='live')||typeof runtime.MediaStreamTrackProcessor!=='function'||typeof runtime.MediaStreamTrackGenerator!=='function'||typeof runtime.AudioData!=='function')throw Error('Audio frame mixing unavailable');
 let inputs=[],generated,worker,disposed=false,timer,resolveReady,rejectReady;const ready=new Promise((a,b)=>{resolveReady=a;rejectReady=b;});void ready.catch(()=>{});
 const notify=(fn,value)=>{try{fn(value);}catch{}};
 const stop=()=>{if(disposed)return;disposed=true;runtime.clearTimeout(timer);try{worker?.terminate();}catch{}for(const t of inputs)t.stop();generated?.stop();rejectReady(Error('Mix stopped'));};
 const fail=error=>{if(disposed)return;rejectReady(error);notify(onError,error);stop();};
 try{
  for(const track of tracks)inputs.push(track.clone());const processors=inputs.map(track=>new runtime.MediaStreamTrackProcessor({track}));generated=new runtime.MediaStreamTrackGenerator({kind:'audio'});
  worker=new runtime.Worker(new URL('./frame-audio-mix-worker.js',import.meta.url),{type:'module',name:'8020 frame sum candidate'});
  worker.onerror=e=>{e.preventDefault?.();fail(Error(e.message||'Frame mix failed'));};worker.onmessageerror=()=>fail(Error('Invalid mix message'));
  worker.onmessage=({data})=>{if(disposed)return;if(data.type==='ready'){runtime.clearTimeout(timer);resolveReady();}else if(data.type==='stats')notify(onStats,data.stats);else if(data.type==='fault')fail(Error(data.message));else if(data.type==='ended')stop();};
  timer=runtime.setTimeout(()=>fail(Error('Frame mix did not initialize')),5000);
  const list=processors.map((p,i)=>({id:String(i),readable:p.readable}));worker.postMessage({type:'init',rate,inputs:list,writable:generated.writable},[...list.map(v=>v.readable),generated.writable]);
  const post=(type,index,value)=>{if(disposed)throw Error('Mix stopped');if(!Number.isInteger(index)||index<0||index>=tracks.length)throw Error('Invalid mix source');worker.postMessage({type,id:String(index),...value});};
  return{stream:new runtime.MediaStream([generated]),ready,stop,gain(index,db){if(!Number.isFinite(db)||db< -60||db>20)throw Error('Invalid gain');post('gain',index,{db});},mute(index,value){post('mute',index,{value:value===true});}};
 }catch(error){stop();throw error;}
}
