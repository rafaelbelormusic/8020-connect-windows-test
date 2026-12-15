// Remembers, on this device only, how videos were arranged: per room and per "who is
// here". Member and track ids change every lesson, so a video is known by person, kind
// and number; names are stored as a short fingerprint. Nothing here may stop a call.
const KEY='8020-video-layouts-v1',ROOMS=40,ENTRIES=24,LEAVES=16;
const text=value=>typeof value==='string'&&value.length>0&&value.length<=120;
export function fingerprint(name){let a=0x811c9dc5,b=0x1000193;const value=String(name??'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');for(const c of value){const n=c.codePointAt(0);a=Math.imul(a^n,16777619)>>>0;b=Math.imul(b+n,2654435761)>>>0;}return a.toString(36)+b.toString(36);}
// cards: [{key,member,self,role,name,kind,join}] -> Map key -> stable label.
export function describe(cards){
 const people=new Map(),labels=new Map(),count=new Map();
 for(const c of [...cards].sort((a,b)=>(a.join??0)-(b.join??0))){if(people.has(c.member))continue;const base=c.self?'self':(c.role==='host'?'host':'guest')+':'+fingerprint(c.name),n=(count.get(base)??0)+1;count.set(base,n);people.set(c.member,base+(n>1?'#'+n:''));}
 const kinds=new Map();for(const c of cards){const base=people.get(c.member)+'|'+c.kind,n=(kinds.get(base)??0)+1;kinds.set(base,n);labels.set(c.key,base+(n>1?'#'+n:''));}
 return labels;
}
// The same group with the guests' names left out, for a first lesson with somebody new.
export function anonymous(labels){const map=new Map(),out=new Map();for(const label of labels){const [who,kind]=label.split('|');if(!who.startsWith('guest:')){out.set(label,label);continue;}if(!map.has(who))map.set(who,'guest~'+(map.size+1));out.set(label,map.get(who)+'|'+kind);}return out;}
const isLeaf=node=>node?.id!==undefined;
function validTree(node,depth=0,state={n:0,ids:new Set()}){
 if(!node||typeof node!=='object'||depth>LEAVES)return false;
 if(isLeaf(node)){if(!text(node.id)||state.ids.has(node.id)||++state.n>LEAVES)return false;state.ids.add(node.id);return true;}
 return(node.axis==='x'||node.axis==='y')&&Array.isArray(node.children)&&Array.isArray(node.shares)&&node.children.length>=2&&node.children.length<=LEAVES&&node.children.length===node.shares.length&&node.shares.every(v=>Number.isFinite(v)&&v>0&&v<=1)&&Math.abs(node.shares.reduce((a,b)=>a+b,0)-1)<1e-3&&node.children.every(child=>validTree(child,depth+1,state));
}
const validBounds=b=>b&&['x','y','width','height'].every(k=>Number.isFinite(b[k])&&b[k]>=-.01&&b[k]<=1.01)&&b.width>.05&&b.height>.05;
const ids=node=>isLeaf(node)?[node.id]:node.children.flatMap(ids);
const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
function validEntry(e){
 if(!e||!Array.isArray(e.who)||!e.who.length||e.who.length>LEAVES||!e.who.every(text)||!Number.isFinite(e.at)||typeof e.variant!=='string'||e.variant.length>8)return false;
 if(e.type==='auto')return true;
 if(e.type==='order')return Array.isArray(e.order)&&same([...e.order].sort(),e.who);
 return e.type==='tree'&&validTree(e.tree)&&validBounds(e.bounds)&&same(ids(e.tree).sort(),e.who);
}
export class LayoutMemory {
 constructor(storage,{now=Date.now}={}){this.storage=storage;this.now=now;}
 read(){try{const raw=JSON.parse(this.storage.getItem(KEY));if(raw?.v!==1||!Array.isArray(raw.rooms))return[];return raw.rooms.filter(r=>text(r?.room)&&Array.isArray(r.entries)).slice(0,ROOMS).map(r=>({room:r.room,entries:r.entries.filter(validEntry).slice(0,ENTRIES)}));}catch{return[];}}
 write(rooms){try{this.storage.setItem(KEY,JSON.stringify({v:1,rooms}));return true;}catch{return false;}}
 // value: {type:'tree',tree,bounds} | {type:'order',order} | {type:'auto'}; labels as ids.
 save(room,who,variant,value){
  if(!text(room))return false;const entry={...value,who:[...who].sort(),variant,at:this.now()};if(!validEntry(entry))return false;
  const rooms=this.read(),old=rooms.find(r=>r.room===room),entries=(old?.entries??[]).filter(e=>!(e.variant===variant&&same(e.who,entry.who)));
  return this.write([{room,entries:[entry,...entries].slice(0,ENTRIES)},...rooms.filter(r=>r.room!==room)].slice(0,ROOMS));
 }
 // Exactly these videos; else the newest arrangement that contains them all; else the
 // newest one of an equal group with other names. ids of the result are labels of `who`.
 find(room,who,variant){
  if(!text(room)||!who.length)return null;const wanted=[...who].sort(),entries=(this.read().find(r=>r.room===room)?.entries??[]).filter(e=>e.variant===variant).sort((a,b)=>b.at-a.at);
  const exact=entries.find(e=>same(e.who,wanted));if(exact)return exact;
  const trees=entries.filter(e=>e.type==='tree'),more=trees.find(e=>wanted.every(label=>e.who.includes(label)));if(more)return more;
  const mine=anonymous(who),key=[...mine.values()].sort();
  for(const e of trees){const theirs=anonymous(ids(e.tree));if(!same([...theirs.values()].sort(),key))continue;const back=new Map([...mine].map(([label,anon])=>[anon,label])),map=node=>isLeaf(node)?{id:back.get(theirs.get(node.id))}:{axis:node.axis,shares:[...node.shares],children:node.children.map(map)};return{...e,who:wanted,tree:map(e.tree),borrowed:true};}
  return null;
 }
}
