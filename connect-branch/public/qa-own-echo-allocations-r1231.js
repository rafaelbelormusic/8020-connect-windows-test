const button=document.querySelector('#start'),status=document.querySelector('#status'),report=document.querySelector('#report');
button.addEventListener('click',async()=>{
 button.disabled=true;status.textContent='Läuft';report.textContent='';
 let before,after;
 try{
  const rate=48000,frames=32*rate,context=new OfflineAudioContext(4,frames,rate);
  const [wasmBytes,musicBytes]=await Promise.all(['/vendor/own-echo/aec3.wasm','/qa-native-async-r1225-reference.wav'].map(async path=>{const r=await fetch(path);if(!r.ok)throw Error('INPUT_UNAVAILABLE');return r.arrayBuffer();}));
  const [module,music]=await Promise.all([WebAssembly.compile(wasmBytes),context.decodeAudioData(musicBytes)]);
  if(music.sampleRate!==rate||music.length<frames||music.numberOfChannels!==2)throw Error('MUSIC_FORMAT');
  await context.audioWorklet.addModule('/qa-own-echo-worklet-before-r1231.js');
  await context.audioWorklet.addModule('/own-echo-worklet.js');
  const options={numberOfInputs:2,numberOfOutputs:1,outputChannelCount:[2],channelCount:2,channelCountMode:'explicit',channelInterpretation:'discrete',processorOptions:{module,channels:2}};
  before=new AudioWorkletNode(context,'own-echo-before-r1231',options);
  after=new AudioWorkletNode(context,'own-echo',options);
  const ready=node=>new Promise((resolve,reject)=>{node.port.onmessage=({data})=>{if(data.error)reject(Error(data.error));else if(data.ready)resolve(data);};node.onprocessorerror=()=>reject(Error('PROCESSOR_ERROR'));});
  const readiness=Promise.all([ready(before),ready(after)]);
  const mic=context.createBuffer(2,frames,rate),reference=context.createBuffer(2,frames,rate);
  const leftRef=reference.getChannelData(0),rightRef=reference.getChannelData(1);
  for(let i=0;i<frames;i++){leftRef[i]=.02*Math.sin(i*.1308996938995747);rightRef[i]=.02*Math.sin(i*.095556038844); }
  for(let c=0;c<2;c++){const input=mic.getChannelData(c),piano=music.getChannelData(c);for(let i=0;i<frames;i++)input[i]=piano[i]*(c===0?1:.7)+(i>=3840?(leftRef[i-3840]+rightRef[i-3840])*.25:0);}
  const near=context.createBufferSource(),far=context.createBufferSource();near.buffer=mic;far.buffer=reference;
  near.connect(before,0,0);near.connect(after,0,0);far.connect(before,0,1);far.connect(after,0,1);
  const merge=context.createChannelMerger(4),splitBefore=context.createChannelSplitter(2),splitAfter=context.createChannelSplitter(2);
  before.connect(splitBefore);after.connect(splitAfter);
  for(let c=0;c<2;c++){splitBefore.connect(merge,c,c);splitAfter.connect(merge,c,c+2);}
  merge.connect(context.destination);near.start(0);far.start(0);
  const started=performance.now(),audio=await context.startRendering(),readyReports=await readiness;
  let mismatches=0,maximumDifference=0,energy=0,nonFinite=0;const first=[null,null,null,null];
  for(let c=0;c<2;c++){
   const a=audio.getChannelData(c),b=audio.getChannelData(c+2);
   for(let i=0;i<frames;i++){
    if(!Number.isFinite(a[i])||!Number.isFinite(b[i]))nonFinite++;
    if(a[i]!==b[i])mismatches++;
    maximumDifference=Math.max(maximumDifference,Math.abs(a[i]-b[i]));energy+=a[i]*a[i];
    if(first[c]===null&&Math.abs(a[i])>1e-8)first[c]=i;
    if(first[c+2]===null&&Math.abs(b[i])>1e-8)first[c+2]=i;
   }
  }
  const hashes=[];
  for(let c=0;c<4;c++){const digest=await crypto.subtle.digest('SHA-256',audio.getChannelData(c));hashes.push([...new Uint8Array(digest)].map(n=>n.toString(16).padStart(2,'0')).join(''));}
  const stereoDistinct=hashes[0]!==hashes[1]&&hashes[2]!==hashes[3];
  const passed=mismatches===0&&nonFinite===0&&energy>1e-6&&stereoDistinct&&readyReports.every(row=>row.configuration===1&&row.channels===2);
  const result={passed,scope:'Actual browser OfflineAudioContext and production AudioWorklet. Same own synthetic piano with distinct left/right gain plus synthetic80ms echo in both branches. No physical devices, acoustic cancellation, network or live deadline acceptance.',browser:navigator.userAgent,sampleRate:audio.sampleRate,frames:audio.length,seconds:audio.duration,channelsPerVariant:2,stereoDistinct,comparisons:frames*2,mismatches,maximumDifference,nonFinite,energy,firstNonzeroFrames:first,sha256PerChannel:hashes,processorReady:readyReports,renderAndAnalysisWallMs:performance.now()-started};
  report.textContent=JSON.stringify(result,null,2);status.textContent=passed?'Bestanden':'Fehlgeschlagen';button.dataset.phase=passed?'passed':'failed';
 }catch(error){report.textContent=JSON.stringify({passed:false,error:error.message});status.textContent='Fehlgeschlagen';button.dataset.phase='failed';}
 finally{for(const node of [before,after])if(node){node.port.onmessage=null;node.port.postMessage({dispose:true});node.disconnect();}button.disabled=false;}
});
