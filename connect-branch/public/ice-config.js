import {negotiatedDtlsRole} from './ice-restart-coordinator.js';
// Keep existing sources, senders and data channels while refreshing ICE access.
export function updatePeerIce(peers,iceServers,iceTransportPolicy,{restartFor=()=>true,onEvent=()=>{},restartPeer=peer=>peer.pc.restartIce()}={}){
 const failed=[];let updated=0;
 for(const peer of peers){
  if(peer.removing||peer.pc.signalingState==='closed')continue;
  try{
   const previous=peer.pc.getConfiguration();
   const policy=iceTransportPolicy??previous.iceTransportPolicy;
   if(JSON.stringify(previous.iceServers)===JSON.stringify(iceServers)&&previous.iceTransportPolicy===policy)continue;
   peer.pc.setConfiguration({...previous,iceServers,...(policy?{iceTransportPolicy:policy}:{})});const restart=restartFor(peer,previous,policy);if(restart)restartPeer(peer);updated++;try{onEvent({id:peer.id,kind:'ice-refresh',reason:restart?'restart-required':'retained-direct'});}catch{}
  }catch{failed.push(peer.id);}
 }
 return{updated,failed};
}

function confirmedDirect(stats){
 const values=[...stats.values()],transport=values.find(row=>row.type==='transport'&&row.selectedCandidatePairId),pair=transport?stats.get(transport.selectedCandidatePairId):values.find(row=>row.type==='candidate-pair'&&row.nominated&&row.state==='succeeded');
 const local=pair&&stats.get(pair.localCandidateId),remote=pair&&stats.get(pair.remoteCandidateId),direct=new Set(['host','srflx','prflx']);
 return pair?.state==='succeeded'&&local?.protocol==='udp'&&direct.has(local?.candidateType)&&direct.has(remote?.candidateType);
}
// Credential rotation does not require disturbing an established direct route.
// Retain restart for relays, policy changes, failed/unknown routes and stats errors.
export async function refreshPeerIce(peers,iceServers,iceTransportPolicy,{current=()=>true,onEvent=()=>{},timeoutMs=1000,restartPeer=peer=>peer.pc.restartIce()}={}){
 if(!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>5000)throw Error('Ungültige Routenprüfdauer.');
 const results=await Promise.all([...peers].map(async peer=>{
  const pc=peer.pc;if(!current(peer)||peer.removing||pc.signalingState==='closed')return{updated:0,failed:[]};
  let direct=false,timer,stats;
  if(pc.connectionState==='connected')try{
   const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Routenprüfung abgelaufen.')),timeoutMs);});
   stats=await Promise.race([Promise.resolve().then(()=>pc.getStats()),timeout]);direct=confirmedDirect(stats);
  }catch{}finally{clearTimeout(timer);}
  if(!current(peer)||peer.removing||peer.pc!==pc||pc.signalingState==='closed')return{updated:0,failed:[]};
  const transport=stats&&[...stats.values()].find(row=>row.type==='transport'&&row.selectedCandidatePairId),dtlsRole=['client','server'].includes(transport?.dtlsRole)?transport.dtlsRole:negotiatedDtlsRole(pc);
  return updatePeerIce([peer],iceServers,iceTransportPolicy,{onEvent,restartPeer:peer=>restartPeer(peer,{dtlsRole}),restartFor:(_peer,previous,policy)=>!(direct&&pc.connectionState==='connected'&&previous.iceTransportPolicy===policy)});
 }));
 return{updated:results.reduce((n,r)=>n+r.updated,0),failed:results.flatMap(r=>r.failed)};
}
