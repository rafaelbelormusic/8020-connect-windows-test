import {negotiationFailureKind} from './negotiation-failure.js';
// Metadata only. Never log SDP, fingerprints, ICE credentials or candidate addresses.
export function descriptionRoles(description){
 const sdp=typeof description?.sdp==='string'?description.sdp.slice(0,262144):'',parts=sdp.split(/(?=^m=)/m),session=parts[0].startsWith('m=')?'':parts.shift(),setup=text=>/^a=setup:(active|passive|actpass)\r?$/m.exec(text)?.[1]??null;
 const media=parts.slice(0,32).map(text=>({kind:/^m=(audio|video|application)\s/.exec(text)?.[1]??'other',role:setup(text)??setup(session),mid:/^a=mid:([^\r\n]+)\r?$/m.exec(text)?.[1]}));
 const bundles=[...session.matchAll(/^a=group:BUNDLE ([^\r\n]+)\r?$/gm)].slice(0,32).map(m=>m[1].trim().split(/\s+/).slice(0,32).map(mid=>media.find(s=>s.mid===mid)?.kind??'other'));
 return{type:['offer','answer','pranswer','rollback'].includes(description?.type)?description.type:null,roles:[...sdp.matchAll(/^a=setup:(active|passive|actpass)\r?$/gm)].slice(0,32).map(m=>m[1]),sections:media.map(({kind,role})=>({kind,role})),bundles};
}
export function observeDescriptions(pc,record){
 const restored=[];
 for(const action of ['createOffer','createAnswer','setLocalDescription','setRemoteDescription']){
  const original=pc[action];if(typeof original!=='function')continue;
  const wrapped=async function(...args){
   const before={local:descriptionRoles(pc.currentLocalDescription),remote:descriptionRoles(pc.currentRemoteDescription)};
   const emit=(phase,description,error)=>{try{record('description-operation',{action,phase,state:pc.signalingState,before,description:descriptionRoles(description),local:descriptionRoles(pc.localDescription),remote:descriptionRoles(pc.remoteDescription),...(error?{error:negotiationFailureKind(error)??'other'}:{})});}catch{}};
   emit('intent',args[0]);try{const value=await original.apply(pc,args);emit('confirmed',value??args[0]);return value;}catch(error){emit('failed',args[0],error);throw error;}
  };
  pc[action]=wrapped;restored.push(()=>{if(pc[action]===wrapped)pc[action]=original;});
 }
 return()=>{for(const restore of restored)restore();};
}
