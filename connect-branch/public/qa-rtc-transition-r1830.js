
import{setCompatibleLocalDescription}from './bundled-extmaps.js';
window.runTransitionProbe=async()=>{
 const out=[];const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 const changed=(a,b)=>{const clean=s=>new Set(s.split(/\r?\n/).filter(l=>!/^a=(candidate:|end-of-candidates)/.test(l))),x=clean(a),y=clean(b);return[...new Set([...x].filter(l=>!y.has(l)).concat([...y].filter(l=>!x.has(l))).map(l=>l.split(/[ :]/)[0]))];};
 for(let i=0;i<4;i++){
  const a=new RTCPeerConnection({iceServers:[]}),b=new RTCPeerConnection({iceServers:[]});
  try{
   a.createDataChannel('qa-only');await a.setLocalDescription(await a.createOffer());await b.setRemoteDescription(a.localDescription);await b.setLocalDescription(await b.createAnswer());const before=b.currentLocalDescription.sdp;await a.setRemoteDescription(b.localDescription);
   b.addTransceiver('audio',{direction:'sendonly'});const original=b.createOffer.bind(b);b.createOffer=async()=>{const offer=await original();await sleep(250);return offer;};let discarded;
   const accepted=await setCompatibleLocalDescription(b,{opusStereo:true,onDiscard:value=>discarded=value});
   out.push({trial:i,accepted,discarded,changedFields:changed(before,b.currentLocalDescription.sdp),gathering:b.iceGatheringState,localType:b.localDescription?.type,localHasAudio:b.localDescription?.sdp.includes('m=audio'),noHardwareCapture:true});
  }finally{a.close();b.close();}
 }
 return out;
};
