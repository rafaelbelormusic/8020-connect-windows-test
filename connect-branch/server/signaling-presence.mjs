import {randomUUID} from 'node:crypto';
// A short signaling outage need not retire an already authenticated media pair.
// A page nonce distinguishes a reconnect from a reload/new device using that access.
export const mediaSessionId=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value)?value:null;
export class SignalingPresence {
 constructor({entries,valid,removed,windowMs=15000,now=()=>Date.now(),schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id)}){
  if(!Number.isInteger(windowMs)||windowMs<1||windowMs>15000)throw Error('Ungültige Wiederverbindungsfrist.');Object.assign(this,{entries,valid,removed,windowMs,now,schedule,cancel});this.stopped=false;
 }
 register(id,entry){
  const old=this.entries.get(id),resumed=!!entry.mediaSession&&old?.mediaSession===entry.mediaSession&&this.valid(old)&&(!old.resumeUntil||old.resumeUntil>this.now());
  if(entry.mediaSession)entry.mediaEpoch=resumed?old.mediaEpoch:randomUUID();
  if(old){this.cancel(old.resumeTimer);if(!resumed)this.remove(id,old,{retainRecording:!old.mediaSession&&!entry.mediaSession,replacement:true});}
  this.entries.set(id,entry);old?.ws.close(4000,'Neue Verbindung');return resumed;
 }
 remove(id,expected=this.entries.get(id),options={}){
  if(!expected||this.entries.get(id)!==expected)return false;this.cancel(expected.resumeTimer);this.entries.delete(id);this.removed(id,expected,options);return true;
 }
 disconnect(id,ws,code){
  const entry=this.entries.get(id);if(!entry||entry.ws!==ws)return;
  if(!this.stopped&&entry.mediaSession&&entry.member.admitted===1&&this.valid(entry)&&([1006,1011,1012,1013,4005,4008].includes(code)||entry.passwordHost&&![4000,4001,4003,4004,4006].includes(code))){
   if(entry.resumeTimer!==undefined)return;entry.resumeUntil=this.now()+this.windowMs;entry.resumeTimer=this.schedule(()=>this.remove(id,entry,{recoverable:entry.passwordHost===true}),this.windowMs);return;
  }
  this.remove(id,entry);
 }
 stop(){this.stopped=true;for(const[id,entry]of [...this.entries])this.remove(id,entry,{recoverable:entry.passwordHost===true});}
}
