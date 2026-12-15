// The host's 80/20 account, only for Connect Pro. Guests never see or need it.
// The website hands an installed app or this page its own access ("device") after the person agreed in the browser
// (/piano-app?link=…, or with a dashboard account /dashboard/app-anmeldung?link=…). That access stays here and is
// only exchanged at the website for a short signed pass (15 min). Connect's server sees the pass, never the access.
// On the web this works only on the website's own address (www…/room): there the account routes are same-origin.
// The Mac app does all of it in its main process (desktop/account-store.cjs) and offers the same calls.
export const SCHOOL='https://www.8020musicschool.com';
export const DEVICE_KEY='connect-account-device-v1',PENDING_KEY='connect-account-link-v1';
export const PASS_RENEW_MS=10*60_000;
const POLL_MS=2000,api='/api/piano-account';
const tokenPattern=/^[A-Za-z0-9_-]{43}$/;

function read(storage,key){try{const value=JSON.parse(storage?.getItem(key)??'null');return value&&typeof value==='object'?value:null;}catch{return null;}}
function keep(storage,key,value){try{if(value===undefined)storage?.removeItem(key);else storage?.setItem(key,JSON.stringify(value));}catch{}}
const email=value=>typeof value==='string'&&value.length<=320&&/^[^\s@<>]+@[^\s@<>]+$/.test(value)?value:null;

export function createAccountSession({location=globalThis.location,storage=globalThis.localStorage,fetcher=globalThis.fetch?.bind(globalThis),desktop=globalThis.connectDesktop?.account,open=url=>globalThis.open?.(url,'_blank','noopener'),prepareTab=()=>{const tab=globalThis.open?.('about:blank','_blank');if(tab)tab.opener=null;return tab??null;},wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),now=Date.now}={}){
 if(desktop)return{available:true,desktop:true,status:()=>desktop.status(),signIn:options=>desktop.signIn({ops:options?.ops===true}),cancelSignIn:()=>desktop.cancelSignIn(),signOut:()=>desktop.signOut(),pass:()=>desktop.getPass(),requestPro:()=>desktop.requestPro()};
 const available=location?.origin===SCHOOL&&typeof fetcher==='function';
 let attempt=0;
 const device=()=>{const value=read(storage,DEVICE_KEY);return value&&tokenPattern.test(value.token)?value:null;};
 const call=(path,{method='POST',body,token}={})=>fetcher(api+path,{method,credentials:'omit',cache:'no-store',headers:{...(token?{Authorization:'Device '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000)});
 const forget=()=>keep(storage,DEVICE_KEY,undefined);
 const status=async()=>{const value=available&&device();return{available,signedIn:!!value,email:value?.email??null};};
 async function signIn({ops=false}={}){
  if(!available)throw Error('Anmeldung nur auf www.8020musicschool.com/room oder in der Mac-App.');
  // The tab opens right in the click: Safari blocks windows opened after waiting for the network.
  const tab=prepareTab(),go=url=>{if(tab&&!tab.closed)tab.location.href=url;else open(url);};
  const mine=++attempt;let pending=read(storage,PENDING_KEY);
  if(!pending||!(pending.until>now())||!tokenPattern.test(pending.secret)){
   const response=await call('/link');if(!response.ok){tab?.close?.();throw Error(response.status===429?'Zu viele Versuche. Bitte später noch einmal.':'Anmeldung gerade nicht möglich.');}
   const made=await response.json();if(typeof made.code!=='string'||!tokenPattern.test(made.secret))throw Error('Anmeldung gerade nicht möglich.');
   pending={code:made.code,secret:made.secret,until:now()+1000*(Number(made.expires)||600)};keep(storage,PENDING_KEY,pending);
  }
  go(SCHOOL+(ops?'/dashboard/app-anmeldung':'/piano-app')+'?link='+pending.code+'&app=connect');
  while(mine===attempt&&pending.until>now()){
   await wait(POLL_MS);if(mine!==attempt)break;
   const response=await call('/link/claim',{body:{secret:pending.secret}}).catch(()=>null);
   if(!response||response.status===202||response.status>=500)continue;
   keep(storage,PENDING_KEY,undefined);
   if(!response.ok)throw Error('Die Anmeldung ist abgelaufen. Bitte noch einmal.');
   const value=await response.json();if(!tokenPattern.test(value.token))throw Error('Anmeldung nicht bestätigt.');
   keep(storage,DEVICE_KEY,{token:value.token,email:email(value.email)});return status();
  }
  if(mine===attempt){keep(storage,PENDING_KEY,undefined);throw Error('Die Anmeldung ist abgelaufen. Bitte noch einmal.');}
  return status();
 }
 function cancelSignIn(){attempt++;const pending=read(storage,PENDING_KEY);keep(storage,PENDING_KEY,undefined);if(pending&&tokenPattern.test(pending.secret))void call('/link',{method:'DELETE',body:{secret:pending.secret}}).catch(()=>{});}
 async function signOut(){const value=device();forget();if(value)await call('/link/device',{method:'DELETE',token:value.token}).catch(()=>{});return status();}
 // A short pass for the room, or null when signed out or the website cannot hand one out right now (then the room stays free).
 async function pass(){
  const value=available&&device();if(!value)return null;
  const response=await call('/connect-pass',{token:value.token}).catch(()=>null);
  if(response&&(response.status===401||response.status===410)){forget();return null;}
  if(!response?.ok)return null;
  const result=await response.json();return typeof result.pass==='string'&&result.pass.length<=2048?{pass:result.pass,plan:result.plan==='pro'?'pro':'free',proUntil:result.proUntil??null}:null;
 }
 async function requestPro(){const value=device();if(!value)throw Error('Bitte zuerst anmelden.');const response=await call('/connect-pro-request',{token:value.token,body:{email:value.email}});if(!response.ok)throw Error(response.status===429?'Anfrage schon gesendet.':'Anfrage nicht gesendet.');return true;}
 return{available,desktop:false,status,signIn,cancelSignIn,signOut,pass,requestPro};
}

// Links the room to the host's account and renews the pass every ten minutes while the room is open. Failures are
// silent: without a fresh pass the server keeps the last plan for seven days, then the room counts as free.
export function renewRoomPass({session,url,room,ownerKey,fetcher=globalThis.fetch?.bind(globalThis),schedule=setTimeout,cancel=clearTimeout,every=PASS_RENEW_MS}){
 let timer=null,stopped=false;
 async function once(action='refresh'){
  if(stopped)return null;const value=await session.pass().catch(()=>null);if(!value||stopped)return null;
  const response=await fetcher(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({room,ownerKey,action,pass:value.pass}),signal:AbortSignal.timeout(10000)}).catch(()=>null);
  return response?.ok?response.json():null;
 }
 const loop=async()=>{try{await once();}finally{if(!stopped)timer=schedule(loop,every);}};
 timer=schedule(loop,0);
 return{link:()=>once('link'),stop(){stopped=true;cancel(timer);}};
}
