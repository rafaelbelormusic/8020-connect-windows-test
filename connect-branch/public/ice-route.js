// Report the selected path only, without candidate addresses or relay credentials.
export function iceRoute(stats){
 const transport=[...stats.values()].find(value=>value.type==='transport'&&value.selectedCandidatePairId);
 const pair=transport?stats.get(transport.selectedCandidatePairId):[...stats.values()].find(value=>value.type==='candidate-pair'&&value.nominated&&value.state==='succeeded');
 if(!pair)return null;
 const local=stats.get(pair.localCandidateId),remote=stats.get(pair.remoteCandidateId),kind=value=>['host','srflx','prflx','relay'].includes(value)?value:'unknown',protocol=value=>['udp','tcp','tls'].includes(value)?value:'unknown';
 return{local:kind(local?.candidateType),remote:kind(remote?.candidateType),protocol:protocol(local?.protocol),relayProtocol:local?.candidateType==='relay'?protocol(local.relayProtocol):undefined};
}
export function iceRouteLabel(route,{connected=true}={}){
 if(!route)return 'Verbindungsweg noch nicht gemessen';
 const relay=route.local==='relay'||route.remote==='relay',known=route.local!=='unknown'&&route.remote!=='unknown';
 return (connected?'Verbindungsweg: ':'Zuletzt gemessener Verbindungsweg: ')+(relay?'TURN':known?'direkt':'unbekannt')+' · '+route.protocol.toUpperCase()+' · '+route.local+' → '+route.remote+(relay&&route.relayProtocol&&route.relayProtocol!=='unknown'?' · Relay-Zugang '+route.relayProtocol.toUpperCase():'')+(connected?'':' · derzeit unterbrochen');
}
// Counts only: never expose addresses, mDNS names, candidate IDs or credentials.
export function iceCandidateSummary(stats){
 const result={local:0,remote:0,localMdns:0,remoteMdns:0,pairs:0,checking:0,succeeded:0,failed:0,localUdp:0,remoteUdp:0};
 for(const item of stats.values()){
  const side=item.type==='local-candidate'?'local':item.type==='remote-candidate'?'remote':null;
  if(side){result[side]++;if(typeof item.address==='string'&&item.address.toLowerCase().endsWith('.local'))result[side+'Mdns']++;if(item.protocol==='udp')result[side+'Udp']++;}
  else if(item.type==='candidate-pair'){result.pairs++;if(item.state==='in-progress')result.checking++;else if(item.state==='succeeded')result.succeeded++;else if(item.state==='failed')result.failed++;}
 }
 return result;
}
export function countSignaledCandidate(summary,side,value){
 if(!['local','remote'].includes(side)||typeof value?.candidate!=='string'||!value.candidate)return;
 const parts=value.candidate.trim().split(/\s+/),address=parts[4]??'',protocol=parts[2]?.toLowerCase();
 const row=summary[side]??={count:0,mdns:0,udp:0,ipv4:0,ipv6:0};row.count++;
 if(address.toLowerCase().endsWith('.local'))row.mdns++;else if(/^\d{1,3}(\.\d{1,3}){3}$/.test(address))row.ipv4++;else if(address.includes(':'))row.ipv6++;
 if(protocol==='udp')row.udp++;
}
// Which link carries the call, and how our audio arrives at the other end.
// Numbers and fixed labels only: no addresses, interface names or candidate IDs.
export function networkPath(stats){
 const values=[...stats.values()],transport=values.find(value=>value.type==='transport'&&value.selectedCandidatePairId);
 const pair=transport?stats.get(transport.selectedCandidatePairId):values.find(value=>value.type==='candidate-pair'&&value.nominated&&value.state==='succeeded');
 const route=iceRoute(stats);if(!pair||!route)return null;
 const local=stats.get(pair.localCandidateId),ms=value=>Number.isFinite(value)&&value>=0?Math.round(value*10000)/10:null;
 const remote=values.filter(value=>value.type==='remote-inbound-rtp'&&(value.kind??value.mediaType)==='audio');
 const worst=(key)=>{const list=remote.map(value=>value[key]).filter(value=>Number.isFinite(value)&&value>=0);return list.length?Math.max(...list):null;};
 const loss=worst('fractionLost');
 return{local:route.local,remote:route.remote,protocol:route.protocol,network:['wifi','ethernet','cellular','vpn'].includes(local?.networkType)?local.networkType:'unknown',rttMs:ms(pair.currentRoundTripTime),sentJitterMs:ms(worst('jitter')),sentLossPercent:loss!==null&&loss<=1?Math.round(loss*1000)/10:null,outgoingKbit:Number.isFinite(pair.availableOutgoingBitrate)&&pair.availableOutgoingBitrate>=0?Math.round(pair.availableOutgoingBitrate/1000):null};
}
