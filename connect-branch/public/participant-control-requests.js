// HTTP acceptance and the guest's execution acknowledgement are separate steps.
export class ParticipantControlRequests {
 constructor({current,peer,post,schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id),milliseconds=11000}){Object.assign(this,{current,peer,post,schedule,cancel,milliseconds});this.pending=new Map();this.receipts=new Map();}
 async request(id,action,extra={}){
  const access=this.current(),peer=this.peer(id),token=access?.token;if(access?.role!=='host'||peer?.member?.role!=='guest')throw Error('Gastbedienung ist nicht erlaubt.');
  const response=await this.post({...extra,id,action});if(!response.accepted||typeof response.operation!=='string')throw Error('Gastbedienung wurde nicht angenommen.');
  if(this.current()?.token!==token||this.peer(id)!==peer)throw Error('Raum oder Teilnehmer wurde inzwischen beendet.');
  const receipt=this.receipts.get(response.operation);if(receipt){this.receipts.delete(response.operation);if(receipt.id!==id||!receipt.ok)throw Error(receipt.reason||'Gastbedienung wurde nicht ausgeführt.');return true;}
  return new Promise((resolve,reject)=>{const finish=error=>{const entry=this.pending.get(response.operation);if(!entry)return;this.pending.delete(response.operation);this.cancel(entry.timer);error?reject(error):resolve(true);};const timer=this.schedule(()=>finish(Error('Die Ausführung beim Gast wurde nicht bestätigt.')),this.milliseconds);this.pending.set(response.operation,{peer,token,timer,finish});});
 }
 receive(value){if(!value||typeof value.operation!=='string')return;const pending=this.pending.get(value.operation);if(pending){if(value.id!==pending.peer.id||this.peer(value.id)!==pending.peer||this.current()?.token!==pending.token)return;pending.finish(value.ok===true?null:Error(value.reason||'Gastbedienung ist fehlgeschlagen.'));}else{this.receipts.set(value.operation,value);if(this.receipts.size>64)this.receipts.delete(this.receipts.keys().next().value);}}
 disconnected(id){for(const entry of [...this.pending.values()])if(entry.peer.id===id)entry.finish(Error('Verbindung zum Gast wurde beendet.'));}
 close(){for(const entry of [...this.pending.values()])entry.finish(Error('Raumzugang wurde beendet.'));this.receipts.clear();}
}
