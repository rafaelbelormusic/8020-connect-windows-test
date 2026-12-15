// Explicit local diagnostic only: stop RTP video encoding, not camera capture,
// microphone tracks, audio channels, signaling or application playback.
export class VideoSendTrial {
 constructor({peers,settle=()=>{}}){this.peers=peers;this.settle=settle;this.paused=false;this.busy=false;this.original=new Map();this.originalTracks=new Map();}
 senders(){return[...new Set(this.peers().flatMap(pc=>pc.getSenders()).filter(s=>s.track?.kind==='video'&&s.track.readyState==='live'))];}
 assertCurrent(){const senders=this.senders();if(senders.length!==this.original.size||senders.some(s=>!this.original.has(s)||this.originalTracks.get(s)!==s.track))throw Error('Videovergleich abgebrochen: Gegenstelle oder Videoquelle geändert.');for(const s of senders){const e=s.getParameters().encodings;if(e?.length!==this.original.get(s).length||e.some(v=>v.active!==false))throw Error('Videovergleich abgebrochen: Videoversand ist wieder aktiv.');}}
 abandon(){this.paused=false;this.original.clear();this.originalTracks.clear();}
 async setPaused(paused){
  if(this.busy)throw Error('Video-Versandprüfung läuft bereits.');
  if(typeof paused!=='boolean')throw Error('Ungültiger Prüfzustand.');
  this.busy=true;const before=new Map(),tracks=new Map();
  try{
   await this.settle();
   const senders=this.senders();
   if(!senders.length)throw Error('Keine aktive Videoquelle für die Prüfung.');
   if(!paused)this.assertCurrent();
   for(const sender of senders){const params=sender.getParameters();if(!params.encodings?.length||params.encodings.some(e=>typeof e.active!=='boolean'))throw Error('Video-Versandparameter nicht bestätigt.');before.set(sender,params.encodings.map(e=>e.active));tracks.set(sender,{track:sender.track,enabled:sender.track.enabled});}
   for(const sender of senders){
    const target=paused?before.get(sender).map(()=>false):this.original.get(sender),params=sender.getParameters();
    if(params.encodings.length!==target.length)throw Error('Videoformate haben sich während der Prüfung geändert.');
    await sender.setParameters({...params,encodings:params.encodings.map((e,i)=>({...e,active:target[i]}))});
    const confirmed=sender.getParameters().encodings,track=tracks.get(sender);
    if(confirmed?.length!==target.length||confirmed.some((e,i)=>e.active!==target[i]))throw Error('Browser hat den Video-Versandzustand nicht bestätigt.');
    if(sender.track!==track.track||sender.track.enabled!==track.enabled||sender.track.readyState!=='live')throw Error('Kameraaufnahme hat sich während der Prüfung geändert.');
   }
   const observation={paused,senders:senders.map(s=>{const settings=s.track.getSettings();return{active:s.getParameters().encodings.map(e=>e.active),capture:{width:settings.width,height:settings.height,frameRate:settings.frameRate},captureEnabled:s.track.enabled};})};
   if(paused){this.original=before;this.originalTracks=new Map(senders.map(s=>[s,s.track]));}else{this.original=new Map();this.originalTracks.clear();}this.paused=paused;return observation;
  }catch(error){
   const rollbackErrors=[];
   for(const [sender,active]of before){try{const params=sender.getParameters();if(params.encodings?.length!==active.length)throw Error('Format geändert');await sender.setParameters({...params,encodings:params.encodings.map((e,i)=>({...e,active:active[i]}))});if(sender.getParameters().encodings.some((e,i)=>e.active!==active[i]))throw Error('Rückfall nicht bestätigt');}catch{rollbackErrors.push('Video-Rückfall nicht bestätigt.');}}
   if(!paused)this.abandon();
   if(rollbackErrors.length)throw new AggregateError([error,...rollbackErrors.map(s=>Error(s))],'Video-Versandprüfung und Rückfall fehlgeschlagen.');throw error;
  }finally{this.busy=false;}
 }
}
export function mountVideoSendTrial({root,peers,settle,onError=()=>{},document:doc=root.ownerDocument}){
 const trial=new VideoSendTrial({peers,settle}),button=doc.createElement('button');button.type='button';button.className='secondary';
 const label=()=>{button.textContent=trial.paused?'PRÜFUNG · Video-Versand fortsetzen':'PRÜFUNG · Video-Versand pausieren';};label();
 button.onclick=async()=>{button.disabled=true;button.textContent='Video-Versand wird geprüft …';try{const result=await trial.setPaused(!trial.paused);button.dataset.videoSendTrial=JSON.stringify({...result,valid:true,at:Date.now()});}catch(error){button.dataset.videoSendTrial=JSON.stringify({valid:false,paused:trial.paused,at:Date.now(),reason:error.message});try{onError(error);}catch{}}finally{label();button.disabled=false;}};
 const hold=()=>{if(trial.busy)return true;if(!trial.paused)return false;try{trial.assertCurrent();return true;}catch(error){trial.abandon();button.dataset.videoSendTrial=JSON.stringify({valid:false,paused:false,at:Date.now(),reason:error.message});label();try{onError(error);}catch{}return false;}};
 root.prepend(button);return{trial,button,hold};
}
