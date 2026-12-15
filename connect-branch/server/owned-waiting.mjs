// Owner-only presence observations; never creates a room member or admits a guest.
export class OwnedWaiting {
 constructor({rooms,entries,send}){Object.assign(this,{rooms,entries,send});this.watchers=new Map();}
 snapshot(room){return{room,...this.rooms.roomNameResult(room),waiting:[...this.entries.values()].filter(entry=>entry.member.room===room&&entry.ws.readyState===1&&this.rooms.authenticate(entry.token)?.admitted===0).map(entry=>({id:entry.member.id,name:entry.member.name}))};}
 set(ws,input){if(!Array.isArray(input)||input.length>100)throw Error('Ungültige Raumliste.');const owned=new Map();for(const item of input){try{const room=this.rooms.verifiedOwner(item);owned.set(room,item.ownerKey);}catch{}}if(!owned.size){this.watchers.delete(ws);ws.close(4001,'Gastgeberzugang erforderlich');return;}this.watchers.set(ws,owned);this.send(ws,{type:'owned-waiting',reset:true,rooms:[...owned.keys()].map(room=>this.snapshot(room))});}
 publish(room){for(const[ws,owned]of this.watchers){if(!owned.has(room))continue;try{this.rooms.verifiedOwner({room,ownerKey:owned.get(room)});}catch{owned.delete(room);this.send(ws,{type:'owned-waiting',reset:true,rooms:[...owned.keys()].map(id=>this.snapshot(id))});continue;}this.send(ws,{type:'owned-waiting',reset:false,rooms:[this.snapshot(room)]});}}
 remove(ws){this.watchers.delete(ws);}
 heartbeat(){for(const[ws]of this.watchers){if(ws.isAlive===false)ws.terminate();else{ws.isAlive=false;ws.ping();}}}
}
