export const sourceKey=card=>card.dataset.member&&card.dataset.source?JSON.stringify([card.dataset.member,card.dataset.source]):card.id;
// Retain first appearance for each participant and source. Status changes never
// reorder an existing card. Roles only place host sources first and self last.
export class VideoSourceOrder {
 constructor(){this.members=new Map();this.sources=new Map();this.cards=new WeakMap();this.nextCard=0;this.manual=[];}
 sort(cards){
  if(!cards.length){this.members.clear();this.sources.clear();this.cards=new WeakMap();this.nextCard=0;this.manual=[];return [];}
  for(const card of cards){
   const {member,source}=card.dataset;
   const participant=member||card.id;
   if(!this.members.has(participant))this.members.set(participant,this.members.size);
   if(!this.cards.has(card))this.cards.set(card,this.nextCard++);
   if(!member||!source)continue;
   const key=JSON.stringify([member,source]);
   if(this.sources.has(key))this.cards.set(card,this.sources.get(key));
   else{
    if(this.sources.size>=256)this.sources.delete(this.sources.keys().next().value);
    this.sources.set(key,this.cards.get(card));
   }
  }
  const rank=card=>card.dataset.role==='host'?0:card.id.startsWith('local-')?2:1;
  const manual=new Map(this.manual.map((key,index)=>[key,index]));
  return [...cards].sort((a,b)=>(manual.get(sourceKey(a))??Infinity)-(manual.get(sourceKey(b))??Infinity)||rank(a)-rank(b)||(Number(a.dataset.joinOrder)||this.members.get(a.dataset.member||a.id))-(Number(b.dataset.joinOrder)||this.members.get(b.dataset.member||b.id))||this.cards.get(a)-this.cards.get(b));
 }
 move(cards,source,target){
  if(!cards.includes(source)||!cards.includes(target)||source===target)return false;
  const ordered=this.sort(cards),index=ordered.indexOf(target);
  ordered.splice(ordered.indexOf(source),1);
  ordered.splice(index,0,source);
  this.manual=ordered.map(sourceKey);
  return true;
 }
 restore(keys){this.manual=keys.filter(key=>typeof key==='string');}
 reset(){this.manual=[];}
}
