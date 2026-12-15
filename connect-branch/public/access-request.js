// A request ID identifies one intention. Passwords remain only in memory;
// storage keeps recovery metadata, never the request body or credentials.
export class AccessRequest {
  constructor({url,storage,fetcher=(url,options)=>fetch(url,options),uuid=()=>crypto.randomUUID(),now=()=>Date.now(),schedule=(fn,delay)=>setTimeout(fn,delay),cancel=id=>clearTimeout(id),controller=()=>new AbortController(),onState=()=>{},timeoutMs=5000,windowMs=10*60000,random=Math.random}){Object.assign(this,{url,storage,fetcher,uuid,now,schedule,cancel,controller,onState,timeoutMs,windowMs,random});this.current=null;}
  pending(action,input){
    let saved;try{saved=JSON.parse(this.storage.getItem('8020-pending-access'));}catch{}
    const match=JSON.stringify([action,input.room??'',input.name,...(input.roomName?[input.roomName.toLowerCase()]:[])]);
    if(saved?.match!==match||typeof saved.id!=='string'){saved={id:this.uuid(),match,started:this.now()};this.storage.setItem('8020-pending-access',JSON.stringify(saved));}
    return saved;
  }
  stop(){const task=this.current;if(!task)return;this.current=null;task.cancelled=true;task.abort?.();task.wake?.();}
  async run(action,input){
    this.stop();const saved=this.pending(action,input),task={cancelled:false};this.current=task;const body=JSON.stringify({...input,requestId:saved.id}),deadlineAt=Math.max(saved.started+this.windowMs,this.now()+this.timeoutMs);let attempts=0;
    const active=()=>this.current===task&&!task.cancelled;
    try{
      while(active()){
        const remaining=deadlineAt-this.now();if(remaining<=0)throw new Error('Zugangsversuch zeitlich beendet. Ergebnis unbekannt; bitte denselben Versuch erneut prüfen.');
        this.onState('loading');let response,delay=0;
        const control=this.controller();let timer;
        const deadline=new Promise((_,reject)=>{task.abort=()=>{control.abort();reject(new Error('Abruf beendet.'));};timer=this.schedule(task.abort,Math.min(this.timeoutMs,remaining));});
        try{
          const value=await Promise.race([(async()=>{response=await this.fetcher(this.url(action),{method:'POST',headers:{'Content-Type':'application/json'},body,signal:control.signal,cache:'no-store',redirect:'error'});return await response.json();})(),deadline]);
          if(!active())break;
          if(response.ok){
            if(typeof value?.token!=='string'||typeof value.room!=='string'||typeof value.id!=='string'||!Number.isFinite(value.expires))throw new Error('Ungültige Zugangsantwort.');
            return value;
          }
          if(response.status>=400&&response.status<500&&![408,429].includes(response.status)){this.storage.removeItem('8020-pending-access');throw Object.assign(new Error(value?.error||'Raumzugang abgelehnt.'),{terminal:true,status:response.status});}
        }catch(error){if(error.terminal)throw error;}finally{this.cancel(timer);task.abort=null;}
        if(!active())break;
        const retry=response?.headers?.get?.('retry-after');if(retry){const seconds=Number(retry);delay=Number.isFinite(seconds)?Math.max(0,seconds*1000):Math.max(0,Date.parse(retry)-this.now())||0;}
        delay=Math.min(deadlineAt-this.now(),Math.max(delay,Math.min(15000,500*2**Math.min(5,attempts++))+this.random()*250));
        if(delay<=0)continue;this.onState('waiting');
        await new Promise(resolve=>{const id=this.schedule(()=>{task.wake=null;resolve();},delay);task.wake=()=>{this.cancel(id);task.wake=null;resolve();};});
      }
      throw new Error('Zugangsversuch abgebrochen. Ein bereits erstellter Zugang bleibt für denselben Versuch wiederherstellbar.');
    }finally{if(this.current===task)this.current=null;}
  }
}
