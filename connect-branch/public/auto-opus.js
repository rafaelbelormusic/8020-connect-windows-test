// HD needs a short route. When music stands still for ten seconds and a rebuild cannot
// help, the host moves that participant and itself to Opus. Never silently, once per
// person and call, never back by itself; a later manual choice of HD stands.
export class AutoOpus{
 constructor({self,effective,choose,show=()=>{},event=()=>{},now=()=>performance.now(),retryMs=15000,maxTries=3}){Object.assign(this,{self,effective,choose,show,event,now,retryMs,maxTries});this.message='';this.reset();}
 reset(){this.switched=new Set();this.warning=false;this.tries=new Map();this.busy=false;this.names=new Map();this.run=(this.run??0)+1;this.text('');}
 text(value){if(value===this.message)return;this.message=value;this.show(value);}
 update(slow=[]){
  const self=this.self();if(!self||this.busy)return;
  // Back in HD by hand, or nobody affected any more: the hint has served its purpose.
  if(this.names.size&&this.effective(self)==='lossless'&&[...this.names.keys()].every(id=>this.effective(id)==='lossless')){this.names.clear();this.text('');}
  let warn=null;
  for(const peer of slow){
   const targets=[peer.id,self].filter(id=>this.effective(id)==='lossless');if(!targets.length)continue;
   const open=targets.filter(id=>!this.switched.has(id));
   if(!open.length){warn=peer.name;continue;}
   const state=this.tries.get(peer.id)??{count:0,at:-Infinity};if(state.count>=this.maxTries||this.now()-state.at<this.retryMs)continue;
   this.tries.set(peer.id,{count:state.count+1,at:this.now()});void this.change(peer,open);return;
  }
  if(warn){this.warning=true;this.text('HD stockt bei '+warn+'. Deine Wahl HD bleibt; mit Opus läuft der Ton.');}
  else if(this.warning){this.warning=false;this.text('');}
 }
 async change(peer,targets){
  const run=this.run;this.busy=true;
  try{
   for(const id of targets){await this.choose(id);if(run!==this.run)return;this.switched.add(id);}
   this.warning=false;this.names.set(peer.id,peer.name);
   this.text(peer.reason==='hd-local-overload'?'Opus statt HD: Dieser Rechner war ausgelastet, der Ton setzte aus. Zurück über den Audiomodus.':'Opus statt HD bei '+[...this.names.values()].join(', ')+': HD kam nicht rechtzeitig an. Zurück über den Audiomodus.');
   this.event({peer:peer.id,far:peer.far===true,rtt:peer.rtt??null,targets:targets.length,...(peer.reason?{reason:peer.reason,...peer.detail}:{})});
  }catch{if(run===this.run)this.text('HD stockt bei '+peer.name+'. Bitte den Audiomodus Opus wählen.');}
  finally{if(run===this.run)this.busy=false;}
 }
}
