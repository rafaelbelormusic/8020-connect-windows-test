import {brandingForm} from './branding-settings.js';
import {SCHOOL} from './account-session.js';
// "Pro kaufen" opens the purchase page directly instead of sending a request to Rafael (Rafael 12.12.2026).
export const PRO_PAGE=SCHOOL+'/connect-pro';
// "Mit 80/20-Konto anmelden (für Pro)" inside the owner's room settings. Stays hidden while Connect Pro is off on
// the server (the account route answers 404), where no account can be used, and for everybody without the owner key.
const day=value=>new Date(value).toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric'});

export function mountRoomAccountSettings({root,url,session,fetcher=fetch,brandingURL,logoURL,openPage=href=>globalThis.open?.(href,'_blank','noopener')}){
 const doc=root.ownerDocument,make=(tag,text)=>{const element=doc.createElement(tag);if(text)element.textContent=text;return element;};
 const line=make('p'),actions=make('div'),status=make('p');
 root.className='room-account';root.hidden=true;actions.className='room-account-actions';status.setAttribute('role','status');status.setAttribute('aria-live','polite');root.append(line,actions,status);
 let current=null,serial=0,busy=false;
 const button=(label,run,{quiet=false,always=false}={})=>{const element=make('button',label);element.type='button';element.className=quiet?'room-account-quiet':'secondary';element.disabled=busy&&!always;element.onclick=()=>always?void run():void act(run);return element;};
 async function room(action,pass){
  const s=current;const response=await fetcher(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({room:s.room,ownerKey:s.ownerKey,action,...(pass?{pass}:{})}),signal:AbortSignal.timeout(10000)});
  if(response.status===404&&action==='status')return null;
  const value=await response.json().catch(()=>({}));if(!response.ok)throw Error(value.error??'Konto-Verbindung nicht bestätigt.');return value;
 }
 async function act(run){if(busy)return;const mine=serial;busy=true;status.textContent='';await render(mine);try{await run();}catch(error){if(mine===serial)status.textContent=error.message;}finally{busy=false;if(mine===serial)await render(mine);}}
 async function link(action){const value=await session.pass();if(!value)throw Error('Kein Konto-Nachweis. Bitte neu anmelden.');current.plan=await room(action,value.pass);}
 async function render(mine){
  if(mine!==serial||!current)return;const account=await session.status().catch(()=>({signedIn:false}));if(mine!==serial)return;
  const plan=current.plan;actions.replaceChildren();
  if(!account.signedIn){
   line.textContent='';
   if(current.signingIn){line.textContent='Dein Browser ist offen: Melde dich dort an und bestätige „App verbinden“.';actions.append(button('Abbrechen',()=>{session.cancelSignIn();},{always:true}));return;}
   const start=ops=>async()=>{current.signingIn=true;void render(serial);let result;try{result=await session.signIn({ops});}finally{current.signingIn=false;}if(result?.signedIn&&!plan.linked)await link('link');};
   actions.append(button('Mit 80/20-Konto anmelden (für Pro)',start(false),{quiet:true}),button('Lehrkräfte: mit OPS-Konto',start(true),{quiet:true}));return;
  }
  line.textContent='80/20-Konto: '+(account.email??'angemeldet')+' · Dieser Raum: '+(plan.plan==='pro'?'Pro bis '+day(plan.proUntil):plan.linked?'Free':'nicht verbunden');
  if(!plan.linked)actions.append(button('Raum mit Konto verbinden',()=>link('link')));
  else actions.append(button('Trennen',async()=>{current.plan=await room('unlink');}));
  if(plan.plan!=='pro')actions.append(button('Pro kaufen',()=>{openPage(PRO_PAGE);status.textContent='Die Pro-Seite ist in deinem Browser offen.';},{always:true}));
  actions.append(button('Abmelden',async()=>{await session.signOut();}));
  if(plan.plan==='pro'&&brandingURL&&logoURL)actions.append(brandingForm({doc,room:current.room,ownerKey:current.ownerKey,url:brandingURL,logoURL,session,fetcher,say:text=>{status.textContent=text;}}));
 }
 return{
  async open(target){
   const mine=++serial;current=null;root.hidden=true;status.textContent='';
   if(!target?.ownerKey||!session?.available)return;
   current={room:target.room,ownerKey:target.ownerKey,plan:null,signingIn:false};
   const plan=await room('status').catch(()=>null);
   if(mine!==serial)return;
   if(!plan){current=null;return;}
   current.plan=plan;root.hidden=false;await render(mine);
  },
  close(){serial++;current=null;root.hidden=true;},
 };
}
