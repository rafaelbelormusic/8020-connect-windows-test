export class ChatUnread {
 constructor({onChange=()=>{},onIncoming=()=>{}}={}){Object.assign(this,{onChange,onIncoming});this.reset();}
 reset(){this.token=null;this.highest=null;this.unread=new Set();this.onChange(0);}
 read(){this.unread.clear();this.onChange(0);}
 update(messages,{member,visible=false,previous=false}){
  if(!member)return;if(this.token!==member.token){this.reset();this.token=member.token;}
  if(previous)return;
  const newest=messages.reduce((n,m)=>Math.max(n,m.id),0),initial=this.highest===null;
  const incoming=initial?[]:messages.filter(m=>m.id>this.highest&&m.author!==member.id);
  this.highest=Math.max(this.highest??0,newest);
  const retained=new Set(messages.map(m=>m.id));for(const id of this.unread)if(!retained.has(id))this.unread.delete(id);
  if(visible)this.unread.clear();else for(const m of incoming)this.unread.add(m.id);
  this.onChange(this.unread.size);if(incoming.length)this.onIncoming(incoming);
 }
}
