// QA only: update configuration locally, then manually request ICE on the counterpart.
// One intercepted restart; normal fallback remains armed until a changed remote ICE offer is observed.
const ufrags=description=>[...new Set([...(description?.sdp??'').slice(0,262144).matchAll(/^a=ice-ufrag:([^\r\n]+)\r?$/gm)].map(m=>m[1]))].sort().join('\n');
export function deferOneRestart(pc,{record=()=>{},current=()=>true,timeoutMs=20000}={}){
 if(!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>60000)throw Error('Ungültige Koordinationsfrist.');
 if(pc.connectionState!=='connected'||pc.signalingState!=='stable'||typeof pc.restartIce!=='function'||!ufrags(pc.currentRemoteDescription))throw Error('Stabile bestehende Prüfverbindung fehlt.');
 const original=pc.restartIce,before=ufrags(pc.currentRemoteDescription);let intercepted=false,finished=false,resolve,reject,timer;
 const ready=new Promise((yes,no)=>{resolve=yes;reject=no;});ready.catch(()=>{});
 const emit=phase=>{try{record({phase});}catch{}};
 const restore=()=>{if(pc.restartIce===wrapped)pc.restartIce=original;};
 const finish=phase=>{if(finished)return;finished=true;clearTimeout(timer);restore();pc.removeEventListener('signalingstatechange',state);pc.removeEventListener('connectionstatechange',state);if(!intercepted)reject(Error('Kein lokaler Restart abgefangen.'));emit(phase);};
 const state=()=>{if(!current()||pc.signalingState==='closed'){finish('retired');return;}const description=pc.pendingRemoteDescription??pc.remoteDescription;if(intercepted&&description?.type==='offer'&&ufrags(description)&&ufrags(description)!==before)finish('remote-offer');};
 function wrapped(){if(finished){restore();return original.call(pc);}if(!current()||pc.signalingState==='closed'){finish('retired');return;}intercepted=true;restore();emit('deferred');resolve();}
 pc.restartIce=wrapped;pc.addEventListener('signalingstatechange',state);pc.addEventListener('connectionstatechange',state);
 timer=setTimeout(()=>{const fallback=intercepted&&current()&&pc.signalingState!=='closed';finish(fallback?'fallback':intercepted?'retired':'not-requested');if(fallback)original.call(pc);},timeoutMs);emit('armed');
 return{ready,dispose:()=>finish('cancelled')};
}
