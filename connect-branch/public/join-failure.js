// A guest whose join fails tells the room's host why (fixed reason codes only); the host's notice
// disappears when the same tab gets in after all (server/join-failures.mjs).
export function joinAttemptId(storage=globalThis.sessionStorage,random=()=>globalThis.crypto.getRandomValues(new Uint32Array(4))){
 try{const known=storage?.getItem('8020-join-attempt');if(/^[a-z0-9]{12,40}$/.test(known??''))return known;}catch{}
 const id=[...random()].map(value=>value.toString(36).padStart(7,'0')).join('').slice(0,24);
 try{storage?.setItem('8020-join-attempt',id);}catch{}
 return id;
}
export function joinFailureReason(error,{requirement=false}={}){
 if(requirement)return 'devices-required';
 const name=String(error?.name??''),text=String(error?.message??''),status=Number(error?.status)||0;
 if(/abgebrochen/i.test(text)||name==='AbortError')return 'cancelled';
 if(name==='NotAllowedError'||name==='SecurityError'||/permission|freigabe.*(verweigert|abgelehnt|blockiert)|nicht erlaubt/i.test(text))return 'permission-denied';
 if(name==='NotReadableError'||name==='TrackStartError'||/in use|wird.*verwendet|belegt/i.test(text))return 'device-busy';
 if(name==='NotFoundError'||name==='OverconstrainedError'||/nicht gefunden|kein(e)? (mikrofon|kamera)|nicht verfügbar/i.test(text)&&/(mikrofon|kamera|gerät)/i.test(text))return 'device-missing';
 if(error?.cameraTimedOut||/kamera antwortet nicht/i.test(text))return 'camera-timeout';
 if(/zu viele versuche/i.test(text)||status===429)return 'too-many';
 if(/passwort/i.test(text)||status===401||status===403)return 'password';
 if(status===404||/raum.*(nicht gefunden|existiert nicht|unbekannt)/i.test(text))return 'room-missing';
 if(status===409||status===410||/(beendet|geschlossen|gesperrt|abgelaufen)/i.test(text))return 'room-closed';
 if(status>=500)return 'server';
 if(name==='TypeError'&&/fetch|network|load failed/i.test(text)||/netzwerk|verbindung|offline|failed to fetch|load failed/i.test(text))return 'network';
 return 'other';
}
// Fire and forget: a failing report must never add a second error for the guest.
export function reportJoinFailure({url,room,attempt,name,reason,detail='',fetcher=globalThis.fetch}){
 if(!room||!attempt||!reason)return Promise.resolve(false);
 try{return Promise.resolve(fetcher(url,{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({room,attempt,reason,name:String(name??'').slice(0,40),detail:String(detail).slice(0,24)})})).then(()=>true,()=>false);}catch{return Promise.resolve(false);}
}
