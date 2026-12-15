// Audio packet preference only. Never change tracks, video settings or ICE.
export class OpusPacketPolicy {
 constructor({request,current=()=>true,ready=()=>true,onError=()=>{}}){this.request=request;this.current=current;this.ready=ready;this.onError=onError;this.preference='20';this.records=new Map();}
 observe(peer){
  let entry=this.records.get(peer);if(entry)return entry;
  entry={steady:false,applied:null,pending:false,busy:false,blocked:false,revision:0};
  entry.changed=()=>this.flush(peer,entry);peer.pc.addEventListener('signalingstatechange',entry.changed);
  this.records.set(peer,entry);return entry;
 }
 preferenceFor(peer){return this.records.get(peer)?.steady===true?'10':this.preference;}
 // A proven steady link may use 10 ms without Blitz, for this one peer.
 steady(peer,value){const entry=this.records.get(peer);if(!entry||entry.steady===(value===true))return;entry.steady=value===true;entry.revision++;entry.blocked=false;entry.pending=entry.applied!==this.preferenceFor(peer);this.flush(peer,entry);}
 sync(enabled){const next=enabled===true?'10':'20';if(next===this.preference)return;this.preference=next;
  for(const [peer,entry]of this.records){entry.revision++;entry.blocked=false;entry.pending=entry.applied!==this.preferenceFor(peer);this.flush(peer,entry);}
 }
 resume(){for(const [peer,entry]of this.records){entry.revision++;entry.blocked=false;entry.pending=entry.applied!==this.preferenceFor(peer);this.flush(peer,entry);}}
 prepared(peer,preference){if(!['10','20'].includes(preference))throw Error('Explicit prepared Opus packet preference required');const entry=this.observe(peer);entry.applied=preference;entry.pending=entry.applied!==this.preferenceFor(peer);this.flush(peer,entry);}
 defer(peer){const entry=this.observe(peer);entry.pending=entry.applied!==this.preferenceFor(peer);this.flush(peer,entry);}
 flush(peer,entry){
  if(this.records.get(peer)!==entry||!this.current(peer)){this.forget(peer);return;}
  if(entry.applied===this.preferenceFor(peer)){entry.pending=false;return;}
  if(!entry.pending||entry.busy||entry.blocked||!this.ready()||!peer.pc.localDescription||peer.pc.signalingState!=='stable')return;
  entry.pending=false;entry.busy=true;
  let sentRevision;
  const failed=()=>{
   if(this.records.get(peer)!==entry||!this.current(peer))return false;
   entry.pending=entry.applied!==this.preferenceFor(peer);
   entry.blocked=sentRevision===entry.revision;
   return entry.blocked;
  };
  Promise.resolve().then(()=>{
   if(this.records.get(peer)!==entry||!this.current(peer))return;
   if(!this.ready()||peer.pc.signalingState!=='stable'){entry.pending=true;return;}
   if(entry.applied!==this.preferenceFor(peer)){sentRevision=entry.revision;return this.request(peer);}
  }).then(sent=>{if(sent===false)failed();}).catch(error=>{if(failed())this.onError(error);}).finally(()=>{entry.busy=false;if(entry.pending)this.flush(peer,entry);});
 }
 forget(peer){const entry=this.records.get(peer);if(!entry)return;this.records.delete(peer);peer.pc.removeEventListener('signalingstatechange',entry.changed);}
}
