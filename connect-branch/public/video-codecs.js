// A bounded local experiment; never infer hardware encoding from codec support.
// Retain every offered codec and repair capability, in its original object form.
export function configureVideoCodec(pc,preferred,capabilities=()=>globalThis.RTCRtpReceiver?.getCapabilities?.('video')){
 if(!preferred)return {state:'default'};
 let codecs;try{codecs=capabilities()?.codecs;}catch{return {state:'unavailable'};}
 if(!codecs?.some(c=>c.mimeType?.toLowerCase()===preferred.toLowerCase()))return {state:'unavailable'};
 const ordered=[...codecs.filter(c=>c.mimeType?.toLowerCase()===preferred.toLowerCase()),...codecs.filter(c=>c.mimeType?.toLowerCase()!==preferred.toLowerCase())];
 let applied=0,unsupported=0,failed=0;
 for(const transceiver of pc.getTransceivers()){
  if(transceiver.stopped||!(transceiver.sender?.track?.kind==='video'||transceiver.receiver?.track?.kind==='video'))continue;
  if(typeof transceiver.setCodecPreferences!=='function'){unsupported++;continue;}
  try{transceiver.setCodecPreferences(ordered);applied++;}catch{failed++;}
 }
 return {state:failed?'failed':applied?'applied':unsupported?'unsupported':'pending',preferred,applied,failed};
}
