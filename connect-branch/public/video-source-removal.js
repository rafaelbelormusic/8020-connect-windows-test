// Resolve the live source again at activation time; a hidden video is not removed.
export class VideoSourceRemoval {
 constructor({current,allowed,local,removeLocal,peer,request}){Object.assign(this,{current,allowed,local,removeLocal,peer,request});}
 action(view){
  const access=this.current(),member=view?.card?.dataset.member,source=view?.card?.dataset.source;
  if(!access||!source)return null;
  const own=member===access.id;
  if(own?!this.allowed('camera'):access.role!=='host'||this.peer(member)?.member.role!=='guest')return null;
  return {id:'remove-source',icon:'trash',label:'Videoquelle entfernen',run:async()=>{
   if(this.current()?.token!==access.token||view.card.dataset.member!==member||view.card.dataset.source!==source)throw Error('Videoquelle ist nicht mehr aktiv.');
   if(own){if(!this.allowed('camera')||!this.local(source))throw Error('Videoquelle kann nicht entfernt werden.');await this.removeLocal(source);}
   else{if(this.current()?.role!=='host'||this.peer(member)?.member.role!=='guest')throw Error('Gastbedienung ist nicht erlaubt.');await this.request(member,'video-source-remove',{videoSource:source});}
  }};
 }
}
