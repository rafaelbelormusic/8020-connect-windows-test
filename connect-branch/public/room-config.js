export function validateRoomConfig(value){
  if(!value||typeof value!=='object'||!Array.isArray(value.iceServers)||value.iceServers.length>16)throw new Error('Ungültige Raumkonfiguration.');
  if(value.iceTransportPolicy!==undefined&&!['all','relay'].includes(value.iceTransportPolicy))throw new Error('Ungültiger Verbindungsweg.');
  for(const server of value.iceServers){
    const urls=typeof server?.urls==='string'?[server.urls]:server?.urls;
    if(!Array.isArray(urls)||!urls.length||urls.length>16||urls.some(url=>typeof url!=='string'||! /^(stun|stuns|turn|turns):[^\s]{1,2048}$/.test(url)))throw new Error('Ungültige Relay-Konfiguration.');
    for(const key of ['username','credential'])if(server[key]!==undefined&&(typeof server[key]!=='string'||server[key].length>4096))throw new Error('Ungültige Relay-Anmeldung.');
  }
  if(value.iceRefreshAfterMs!==undefined||value.iceExpiresAt!==undefined){if(!Number.isSafeInteger(value.iceExpiresAt)||value.iceExpiresAt<=0||!Number.isInteger(value.iceRefreshAfterMs)||value.iceRefreshAfterMs<1||value.iceRefreshAfterMs>3600000)throw new Error('Ungültige Relay-Laufzeit.');}
  return value;
}
// Retry only GET configuration for an already issued access. Never recreate a
// room or repeat join here; timed-out or retired responses have no authority.
export class RoomConfig {
  constructor({url,onReady=()=>{},onState=()=>{},onDenied=()=>{},onError=()=>{},fetcher=(url,options)=>fetch(url,options),controller=()=>new AbortController(),schedule=(fn,delay)=>setTimeout(fn,delay),cancel=id=>clearTimeout(id),now=()=>Date.now(),random=Math.random,timeoutMs=5000}){
    Object.assign(this,{url,onReady,onState,onDenied,onError,fetcher,controller,schedule,cancel,now,random,timeoutMs});this.current=null;this.retry=null;this.state='idle';this.stopped=true;this.attempts=0;this.serverUntil=0;
  }
  stateChanged(state,detail={}){this.state=state;this.onState(state,detail);}
  retire(){const current=this.current;this.current=null;if(current){this.cancel(current.timer);current.controller.abort();}}
  stop(notify=true){this.stopped=true;this.retire();if(this.retry!==null)this.cancel(this.retry);this.retry=null;if(notify)this.stateChanged('stopped');}
  start(access){this.stop(false);this.access={token:access?.token,expires:access?.expires};this.stopped=false;this.hasReady=false;this.attempts=0;this.serverUntil=0;this.load();}
  denied(event){this.stop(false);this.stateChanged('denied');this.onDenied(event);}
  retryDelay(response){
    const header=response?.headers?.get?.('retry-after');if(!header)return 0;
    const seconds=Number(header);const delay=Number.isFinite(seconds)&&seconds>=0?seconds*1000:Date.parse(header)-this.now();return Number.isFinite(delay)?Math.max(0,delay):0;
  }
  wait(response){
    if(this.stopped)return;const remaining=this.access.expires-this.now();if(remaining<=0){this.denied();return;}
    const serverDelay=this.retryDelay(response);this.serverUntil=this.now()+serverDelay;
    const delay=Math.min(remaining,Math.max(serverDelay,Math.min(15000,500*2**Math.min(5,this.attempts++))+this.random()*250));
    this.stateChanged(this.hasReady?'refresh-waiting':'waiting',{attempt:this.attempts,delayMs:delay});this.retry=this.schedule(()=>{this.retry=null;this.load();},delay);
  }
  online(){if(!this.stopped&&['waiting','refresh-waiting'].includes(this.state)&&this.now()>=this.serverUntil){if(this.retry!==null)this.cancel(this.retry);this.retry=null;this.load();}}
  async load(){
    if(this.stopped)return;
    if(typeof this.access.token!=='string'||!this.access.token||!Number.isFinite(this.access.expires)||this.access.expires<=this.now()){this.denied();return;}
    const request={controller:this.controller(),timer:null};this.current=request;
    const current=()=>!this.stopped&&this.current===request;
    this.stateChanged(this.hasReady?'refreshing':'loading',{attempt:this.attempts+1});
    request.timer=this.schedule(()=>{if(current()){this.retire();this.wait();}},Math.min(this.timeoutMs,this.access.expires-this.now()));
    let response;
    try{
      response=await this.fetcher(this.url,{method:'GET',headers:{Authorization:'Bearer '+this.access.token},cache:'no-store',redirect:'error',signal:request.controller.signal});
      if(!current())return;
      if([401,403].includes(response.status)){let event;try{const detail=await response.json();if(response.status===401&&detail?.code==='ROOM_ENDED_BY_HOST')event={code:4004};}catch{}if(!current())return;this.retire();this.denied(event);return;}
      if(!response.ok){this.retire();this.wait(response);return;}
      const config=validateRoomConfig(await response.json());if(!current())return;
      if(this.access.expires<=this.now()){this.retire();this.denied();return;}
      this.cancel(request.timer);this.current=null;this.attempts=0;const refresh=this.hasReady;this.hasReady=true;this.stateChanged('ready');
      if(config.iceRefreshAfterMs!==undefined){const delay=Math.min(config.iceRefreshAfterMs,this.access.expires-this.now());this.retry=this.schedule(()=>{this.retry=null;this.load();},delay);}
      try{this.onReady(config,{refresh});}catch(error){this.onError(error);}
    }catch{if(current()){this.retire();this.wait(response);}}
  }
}
