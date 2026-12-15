// Connect Pro: the teacher's own name, colour and logo in the room's header, on the invitation and in the waiting
// room. The server only sends it for Pro rooms while Connect Pro is on. The logo is fetched once and shown as a data
// address, because the page's rules allow pictures only from itself or as data. "mit 80/20 Connect" stays visible.
const cache=new Map();
async function logoData(url,fetcher){
 if(cache.has(url))return cache.get(url);
 const job=(async()=>{const response=await fetcher(url,{cache:'force-cache',signal:AbortSignal.timeout(8000)});if(!response.ok)return null;const type=response.headers.get('content-type')??'';if(!/^image\/(?:png|jpeg|webp)$/.test(type))return null;const bytes=new Uint8Array(await response.arrayBuffer());let text='';for(let i=0;i<bytes.length;i+=0x8000)text+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return 'data:'+type+';base64,'+btoa(text);})().catch(()=>null);
 cache.set(url,job);return job;
}

export function mountRoomBranding({header,serviceURL=path=>path,fetcher=globalThis.fetch?.bind(globalThis),root=header?.ownerDocument?.documentElement}){
 if(!header)return{apply(){}};
 const doc=header.ownerDocument,box=doc.createElement('div'),logo=doc.createElement('img'),name=doc.createElement('span'),by=doc.createElement('span');
 box.className='room-branding';box.hidden=true;logo.alt='';logo.hidden=true;name.className='room-branding-name';by.className='room-branding-by';by.textContent='mit 80/20 Connect';box.append(logo,name,by);const brand=header.querySelector?.('.brand');if(brand?.after)brand.after(box);else header.append(box);
 let serial=0;
 return{async apply(branding){
  const mine=++serial;
  if(!branding){box.hidden=true;logo.hidden=true;logo.removeAttribute?.('src');name.textContent='';root?.style?.removeProperty?.('--accent');header.classList?.remove?.('branded');return;}
  name.textContent=typeof branding.name==='string'?branding.name:'';
  if(typeof branding.color==='string'&&/^#[0-9a-f]{6}$/i.test(branding.color))root?.style?.setProperty?.('--accent',branding.color);else root?.style?.removeProperty?.('--accent');
  box.hidden=!name.textContent&&!branding.logo;header.classList?.toggle?.('branded',!box.hidden);
  const data=typeof branding.logo==='string'&&branding.logo.startsWith('/api/branding/')?await logoData(serviceURL(branding.logo),fetcher):null;
  if(mine!==serial)return;
  if(data){logo.src=data;logo.hidden=false;box.hidden=false;header.classList?.toggle?.('branded',true);}else{logo.hidden=true;}
 }};
}
