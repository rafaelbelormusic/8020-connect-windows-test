// During every call in the Mac app, re-check the local network every minute
// and surface a concrete hint when Wi-Fi spikes raise latency.
// Blitz reports from 15 ms; other modes only report spikes large enough to
// visibly raise the receive buffer, so lessons are not disturbed needlessly.
export function networkNotice(result,jam){
 const text=typeof result?.notice==='string'?result.notice:'';
 if(jam||!text)return text;
 return Number.isFinite(result.ping?.spread)&&result.ping.spread>=40?text.replace(/^Jam-Netzcheck/,'Netzcheck'):'';
}
export function jamNetworkCheck({check,active,show,notice=result=>typeof result?.notice==='string'?result.notice:'',now=()=>performance.now(),schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id),intervalMs=60000,onError=()=>{}}){
 if(typeof check!=='function')return{supported:false,sync(){},stop(){},last(){return null;}};
 let timer=null,serial=0,running=false,latest=null;
 const isActive=()=>{try{return active()===true;}catch{return false;}};
 async function tick(){
  timer=null;if(!isActive())return;
  const mine=++serial;running=true;let text='';
  try{const result=await check();if(mine===serial&&isActive())latest={result,at:now()};text=notice(result)||'';}catch(error){onError(error);}
  running=false;if(mine!==serial)return;
  if(!isActive()){show('');return;}
  show(text);timer=schedule(tick,intervalMs);
 }
 function stop(){serial++;if(timer!==null)cancel(timer);timer=null;show('');}
 function sync(){if(!isActive()){if(timer!==null||running)stop();else show('');return;}if(timer===null&&!running)timer=schedule(tick,0);}
 function last(){return latest?{...latest.result,ageMs:Math.max(0,now()-latest.at)}:null;}
 return{supported:true,sync,stop,last};
}
