// Bounded, local-only diagnostic history; adjacent repeated events are grouped.
export class AudioEvents {
 constructor(limit=32,{fairKinds=false}={}){this.limit=limit;this.events=[];this.fairKinds=fairKinds;}
 record(kind,source,at,details={}){
  if(typeof kind!=='string'||!Number.isFinite(at))return;
  const previous=this.events.at(-1),values=Object.fromEntries(Object.entries(details).filter(([,value])=>Number.isFinite(value)));
  if(previous&&previous.kind===kind&&previous.source===source&&at>=previous.endAt&&at-previous.endAt<1000){previous.endAt=at;previous.count++;Object.assign(previous,values);return;}
  this.events.push({kind,source,at,endAt:at,count:1,...values});if(this.events.length>this.limit){
   // A high-rate two-source catchup burst must not erase every rare underrun
   // or residence expiry. Evict the oldest of the most represented kind.
   let remove=0;
   if(this.fairKinds){const counts=new Map();for(const event of this.events)counts.set(event.kind,(counts.get(event.kind)??0)+1);let largest=0;for(let i=0;i<this.events.length;i++){const count=counts.get(this.events[i].kind);if(count>largest){largest=count;remove=i;}}}
   this.events.splice(remove,1);
  }
 }
 snapshot(){return this.events.map(event=>({...event}));}
}
