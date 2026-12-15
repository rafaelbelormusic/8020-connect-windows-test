// Connect Pro: name, colour and logo for the owner's rooms, inside the room settings. Each change carries a fresh
// pass; the logo goes up as raw bytes with a one-time upload id. PNG, JPEG or WebP up to 256 KB, never SVG.
export const LOGO_TYPES=['image/png','image/jpeg','image/webp'],LOGO_MAX_BYTES=256*1024;

export function brandingForm({doc,room,ownerKey,url,logoURL,session,fetcher=fetch,say}){
 const make=(tag,text)=>{const element=doc.createElement(tag);if(text)element.textContent=text;return element;};
 const box=make('details'),summary=make('summary','Eigenes Logo und eigener Name (Pro)'),name=make('input'),color=make('input'),file=make('input'),save=make('button','Speichern'),remove=make('button','Logo entfernen');
 name.type='text';name.maxLength=60;name.placeholder='Name im Raum, z. B. deine Schule';name.setAttribute('aria-label','Name im Raum');
 color.type='color';color.value='#e3c062';color.setAttribute('aria-label','Farbe');
 file.type='file';file.accept=LOGO_TYPES.join(',');file.setAttribute('aria-label','Logo');
 save.type='button';save.className='secondary';remove.type='button';remove.className='room-account-quiet';
 box.className='branding-settings';box.append(summary,name,color,file,save,remove);
 async function post(body){const value=await session.pass();if(!value)throw Error('Kein Konto-Nachweis. Bitte neu anmelden.');const response=await fetcher(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({room,ownerKey,pass:value.pass,...body}),signal:AbortSignal.timeout(10000)});const result=await response.json().catch(()=>({}));if(!response.ok)throw Error(result.error??'Nicht gespeichert.');return result;}
 const show=branding=>{name.value=branding?.name??'';if(branding?.color)color.value=branding.color;remove.hidden=!branding?.logo;};
 async function upload(picked){
  if(!LOGO_TYPES.includes(picked.type))throw Error('Nur PNG, JPEG oder WebP.');if(picked.size>LOGO_MAX_BYTES)throw Error('Logo höchstens 256 KB.');
  const {upload:id}=await post({action:'logo-upload'});const response=await fetcher(logoURL(id),{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:await picked.arrayBuffer(),signal:AbortSignal.timeout(20000)});
  const result=await response.json().catch(()=>({}));if(!response.ok)throw Error(result.error??'Logo nicht gespeichert.');return result;
 }
 const busy=async run=>{save.disabled=remove.disabled=true;try{await run();}catch(error){say(error.message);}finally{save.disabled=remove.disabled=false;}};
 save.onclick=()=>busy(async()=>{const picked=file.files?.[0];if(picked){show((await upload(picked)).branding);file.value='';}const result=await post({action:'save',name:name.value.trim()||null,color:color.value});show(result.branding);say(result.notice??'Gespeichert. Gäste sehen es beim nächsten Betreten.');});
 remove.onclick=()=>busy(async()=>{const result=await post({action:'save',name:name.value.trim()||null,color:color.value,logo:null});show(result.branding);say('Logo entfernt.');});
 box.addEventListener('toggle',()=>{if(box.open&&!box.dataset.loaded){box.dataset.loaded='1';void busy(async()=>show((await post({action:'get'})).branding));}});
 return box;
}
