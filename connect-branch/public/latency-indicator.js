// Round-trip probes on the actual music data channel, never acoustic latency.
export function latencyRows(peers,now){
 return [...peers].filter(peer=>peer.member?.role==='guest').map(peer=>{
  const probe=peer.background?peer.probeMetrics:peer.probe?.metrics(),age=peer.background?now-peer.workerStatsAt:0;
  const fresh=peer.pc?.connectionState==='connected'&&peer.pcm?.readyState==='open'&&Number.isFinite(age)&&age>=0&&age<2000&&probe?.enabled===true&&probe.samples>0&&probe.unresponsive===false&&Number.isFinite(probe.replyAgeMs)&&probe.replyAgeMs>=0&&probe.replyAgeMs+age<2000&&Number.isFinite(probe.rtt)&&probe.rtt>=0;
  return{name:String(peer.member.name??'Gast').slice(0,80),ms:fresh?Math.round(probe.rtt):null};
 });
}
export function mountLatencyIndicator({anchor,document:doc=anchor.ownerDocument}){
 const root=doc.createElement('span');root.id='round-trip-latency';root.className='round-trip-latency';root.hidden=true;root.setAttribute('role','group');root.setAttribute('aria-label','Rundlaufzeit Gastgeber–Gast–Gastgeber');anchor.before(root);
 let signature='';
 function update({active,role,peers,now}){
  const rows=active&&role==='host'?latencyRows(peers,now):[];root.hidden=!rows.length;
  // The workspace moves the permission button into the call header on join.
  if(root.nextElementSibling!==anchor)anchor.before(root);
  const next=JSON.stringify(rows);if(next===signature)return;signature=next;
  root.replaceChildren(...rows.map(row=>{const item=doc.createElement('span');item.className='round-trip-peer';const text=(row.ms===null?'—':String(row.ms))+' ms';item.textContent=(rows.length>1?row.name+' ':'↔ ')+text;item.title=row.name+': '+(row.ms===null?'noch kein aktueller Messwert':text+' Rundlaufzeit')+' · Verbindungsweg hin und zurück, ohne Mikrofon- und Lautsprecherverzögerung';item.setAttribute('aria-label',row.name+': '+(row.ms===null?'Rundlaufzeit noch nicht gemessen':text+' Rundlaufzeit'));item.setAttribute('data-measured',String(row.ms!==null));return item;}));
 }
 return{root,update};
}
