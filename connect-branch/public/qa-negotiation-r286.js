// A bounded diagnostic-only video-direction stressor. No audio tracks, crypto,
// SDP lines or device settings are modified. Never imported by normal app pages.
export async function exerciseNegotiation(pc,{cycles=10,pause=ms=>new Promise(r=>setTimeout(r,ms)),record=()=>{},current=()=>true}={}){
 if(!Number.isInteger(cycles)||cycles<1||cycles>20)throw Error('Ungültige Prüfzahl.');
 const transceiver=pc.getTransceivers().find(t=>t.sender?.track?.kind==='video'&&t.sender.track.readyState==='live'&&!t.stopped);
 if(!transceiver)throw Error('Aktive eigene Videospur für diesen Test erforderlich.');
 const original=transceiver.direction;let finished=0;
 const valid=()=>current()&&pc.signalingState!=='closed'&&!transceiver.stopped;
 const observe=stage=>record('negotiation-test',{stage,finished,signaling:pc.signalingState,direction:transceiver.direction});
 try{
  for(let i=0;i<cycles;i++){
   if(!valid())throw Error('Prüfverbindung wurde ersetzt oder geschlossen.');
   transceiver.direction='inactive';observe('inactive');await pause(900);
   if(!valid())throw Error('Prüfverbindung wurde ersetzt oder geschlossen.');
   transceiver.direction=original;finished++;observe('restore');await pause(900);
  }
  observe('finished');return{finished,restored:transceiver.direction===original};
 }finally{if(valid())transceiver.direction=original;}
}
