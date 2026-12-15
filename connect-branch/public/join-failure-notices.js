// Host side: one line per failed join attempt, with the reason. The server removes an entry when the
// same guest tab gets in after all; the host can also close a line by hand.
export function mountJoinFailureNotices({document:doc=globalThis.document,parent=doc.body,now=()=>Date.now(),below=()=>[...(doc.querySelectorAll?.('header,#session-tools')??[])].reduce((low,node)=>Math.max(low,node.getBoundingClientRect?.().bottom||0),0)}={}){
 const box=doc.createElement('div');box.className='join-failures';box.hidden=true;box.setAttribute('role','status');box.setAttribute('aria-live','polite');parent.append(box);
 let entries=[],server=[],local=[];const closed=new Set();const merge=()=>{entries=[...server,...local];};
 const ago=at=>{const minutes=Math.max(0,Math.round((now()-at)/60000));return minutes<1?'gerade eben':minutes===1?'vor 1 Min.':`vor ${minutes} Min.`;};
 function render(){
  box.replaceChildren();const shown=entries.filter(entry=>!closed.has(entry.attempt));box.hidden=!shown.length;if(shown.length&&box.style){const edge=below();if(edge>0)box.style.top=Math.round(edge+8)+'px';}
  for(const entry of shown){const row=doc.createElement('div');row.className='join-failure';row.dataset.reason=entry.reason;
   const text=doc.createElement('span');text.textContent=entry.admitted?`⚠ ${entry.name||'Jemand'} ist im Raum, aber die Verbindung steht nicht: ${entry.text} · seit ${ago(entry.at).replace(/^vor /,'')}`:`⚠ ${entry.name||'Jemand'} konnte nicht beitreten: ${entry.text||'Unbekannter Fehler'} · ${ago(entry.at)}`;
   const close=doc.createElement('button');close.type='button';close.className='secondary join-failure-close';close.textContent='✕';close.setAttribute('aria-label','Meldung schließen');close.onclick=()=>{closed.add(entry.attempt);render();};
   row.append(text,close);box.append(row);}
 }
 const timer=globalThis.setInterval?.(()=>{if(!box.hidden)render();},30000);
 return{local(list){local=Array.isArray(list)?list:[];merge();render();},update(list){server=Array.isArray(list)?list:[];merge();for(const id of [...closed])if(!entries.some(entry=>entry.attempt===id))closed.delete(id);render();},entries:()=>entries.filter(entry=>!closed.has(entry.attempt)),reset(){server=[];local=[];entries=[];closed.clear();render();},destroy(){globalThis.clearInterval?.(timer);box.remove();}};
}
