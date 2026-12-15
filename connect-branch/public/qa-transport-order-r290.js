// QA-only controlled construction order. Ordinary app pages do not import it.
export function reserveAudioFirst(pc,enabled){
 if(!enabled)return{mode:'ordinary',reserved:false};
 if(pc.signalingState!=='stable'||pc.getTransceivers().length)throw Error('Audiotransport muss vor der ersten Medien-Aushandlung angelegt werden.');
 pc.addTransceiver('audio',{direction:'sendrecv'});
 return{mode:'audio-first',reserved:true};
}
// Retired browser peers can leave a stats request pending. Never freeze the diagnostic sampler.
export async function readStatsBounded(pc,{timeoutMs=1000}={}){
 if(!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>5000)throw Error('Ungültige Statistik-Prüfdauer.');
 let timer;
 try{return await Promise.race([Promise.resolve().then(()=>pc.getStats()),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('RTC-Statistik hat nicht rechtzeitig geantwortet.')),timeoutMs);})]);}
 finally{clearTimeout(timer);}
}
