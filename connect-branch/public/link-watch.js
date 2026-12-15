// A link that does not come up (or stays down) must never be nobody's problem: rebuild it,
// tell the people on both sides, and as a last step let the guest reconnect completely.
// 25.11.2026: one guest stood at "failed" for three minutes, another at "new" for 70 s,
// without a repair or a word to the host.
export class LinkWatch {
 constructor({rebuild=()=>{},rejoin=()=>{},message=()=>{},clear=()=>{},now=()=>performance.now(),rebuildAfter=15000,tellAfter=20000,lostAfter=50000,every=15000,rejoinAfter=35000,rejoinEvery=60000}={}){Object.assign(this,{rebuild,rejoin,message,clear,now,rebuildAfter,tellAfter,lostAfter,every,rejoinAfter,rejoinEvery});this.down=new Map();this.rejoinedAt=-Infinity;}
 reset(){for(const[id,e]of this.down)if(e.told)this.clear(id);this.down.clear();this.rejoinedAt=-Infinity;}
 // peers: [{id,name,role,connected}]
 update({ready=false,role,peers=[]}){
  const now=this.now(),ids=new Set(peers.map(peer=>peer.id));
  for(const[id,e]of [...this.down])if(!ids.has(id)){if(e.told)this.clear(id);this.down.delete(id);}
  for(const peer of peers){
   let e=this.down.get(peer.id);
   if(peer.connected){if(e){if(e.told)this.clear(peer.id);this.down.delete(peer.id);}continue;}
   // Without the room service nothing can be repaired; its own reconnect reports itself.
   if(!ready){if(e){e.since=now;e.rebuiltAt=now;}continue;}
   // The peer object is replaced by a rebuild; the person waiting is the same.
   if(!e){this.down.set(peer.id,{since:now,rebuiltAt:null,told:0});continue;}
   const age=now-e.since;
   if(age>=this.rebuildAfter&&(e.rebuiltAt===null||now-e.rebuiltAt>=this.every)){e.rebuiltAt=now;this.rebuild(peer.id);}
   if(role==='guest'&&peer.role==='host'&&age>=this.rejoinAfter&&now-this.rejoinedAt>=this.rejoinEvery){this.rejoinedAt=now;this.rejoin(peer.id);}
   const stage=age>=this.lostAfter?2:age>=this.tellAfter?1:0;
   if(stage>e.told){e.told=stage;this.message({id:peer.id,name:peer.name,stage,seconds:Math.round(age/1000),role});}
  }
 }
}
export function linkWatchText({name,stage,role}){
 const who=String(name??'').trim()||'Die Gegenstelle';
 if(role==='host')return stage===1?`${who}: Verbindung steht noch nicht, sie wird neu aufgebaut.`:`${who} ist hereingelassen, aber nicht verbunden. Bitte beim Gast die Seite neu laden.`;
 return stage===1?'Verbindung steht noch nicht, sie wird neu aufgebaut.':'Verbindung kommt nicht zustande. Bitte diese Seite neu laden.';
}
