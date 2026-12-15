// Diagnostic-only selection of the input to the already-negotiated Opus sender.
// Graphs keep running, so this isolates the WebAudio-to-WebRTC hand-off, not CPU cost.
export function senderPathProbe({sources,peers,mode}){
 let path='processed',busy=false,active=null;
 const tracks=stream=>stream?.getAudioTracks?.()??[];
 const same=(a,b)=>a.length===b.length&&a.every((t,i)=>t===b[i]);
 const set=(stream,next)=>{for(const t of tracks(stream))if(!next.includes(t))stream.removeTrack(t);for(const t of next)if(!tracks(stream).includes(t))stream.addTrack(t);};
 const snapshot=()=>({path,busy,source:active?.source.id??null,stream:active?.stream.id??null,track:active?tracks(active.stream)[0]?.id??null:null,valid:!active||sources().includes(active.source)&&active.source.speechStream===active.stream&&same(tracks(active.stream),path==='raw'?active.raw:active.processed)});
 async function select(next){
  if(!['processed','raw'].includes(next))throw Error('Unbekannter Prüfweg.');
  if(busy)throw Error('Prüfwegwechsel läuft noch.');
  if(next===path)return snapshot();
  if(mode()!=='opus')throw Error('Dieser Vergleich benötigt ungefiltertes Opus.');
  const available=sources().filter(s=>!s.unavailable),source=available[0];
  if(available.length!==1||!source?.speechStream||!source.graph)throw Error('Genau einen verfügbaren Mikrofoneingang auswählen.');
  if(source.selectedChannel!==null&&source.selectedChannel!==undefined)throw Error('Kanalwahl für diesen Vergleich auf alle Kanäle stellen.');
  if(source.gainDb!==0||(source.graph.autoLeveler?.enabled===true||source.graph.autoLeveler?.requested===true))throw Error('Für diesen Vergleich 0 dB und Auto-Leveler aus wählen.');
  if(active&&(active.source!==source||active.stream!==source.speechStream||!snapshot().valid))throw Error('Quelle wurde während des Vergleichs verändert; neue Sitzung erforderlich.');
  const raw=tracks(source.stream),processed=tracks(source.graph.voice.stream);
  if(raw.length!==1||processed.length!==1||[...raw,...processed].some(t=>t.readyState!=='live'))throw Error('Beide Prüfwege benötigen eine aktive Audiospur.');
  active??={source,stream:source.speechStream,raw,processed};
  const connections=peers().filter(p=>p.pc.signalingState!=='closed');
  if(!connections.length)throw Error('Audiogegenstelle fehlt.');
  // Require an established sender: no addTrack or renegotiation is accepted here.
  const identities=connections.map(p=>{const entry=p.speech.senders.get(source.id);if(!entry)throw Error('Verhandelter Audiosender fehlt.');return{peer:p,entry,sender:entry.sender};});
  const previous=tracks(active.stream),oldPath=path;busy=true;
  try{
   set(active.stream,next==='raw'?raw:processed);
   await Promise.all(connections.map(p=>p.speech.sync()));
   for(const {peer,entry,sender}of identities)if(peer.speech.senders.get(source.id)!==entry||entry.sender!==sender||sender.track!==tracks(active.stream)[0])throw Error('Senderidentität beim Prüfwechsel verändert.');
   path=next;return snapshot();
  }catch(error){set(active.stream,previous);await Promise.allSettled(connections.map(p=>p.speech.sync()));path=oldPath;throw error;}
  finally{busy=false;}
 }
 return{select,snapshot};
}
