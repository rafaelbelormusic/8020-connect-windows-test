// Use a unique browser group first. An explicitly marked default label can
// identify its unique physical device when WebKit omits group IDs. Bare equal
// labels, conflicting groups and duplicate hardware names remain independent.
export function defaultOutputDevice(catalog=[]){
 const outputs=catalog.filter(device=>device?.kind==='audiooutput'),fallback=outputs.find(device=>device.deviceId==='default'),concrete=outputs.filter(device=>device.deviceId&&!['default','communications'].includes(device.deviceId));
 if(!fallback)return null;
 const matches=fallback.groupId?concrete.filter(device=>device.groupId===fallback.groupId):[];
 if(matches.length)return matches.length===1?matches[0]:null;
 const label=String(fallback.label??'').trim(),prefix=/^(?:default|standard)(?:\s*[-:–—]\s*|\s+|(?=lautsprecher|speaker))/i;
 if(!prefix.test(label))return null;
 const name=label.replace(prefix,'').trim().toLocaleLowerCase(),named=concrete.filter(device=>String(device.label??'').trim().toLocaleLowerCase()===name&&!(fallback.groupId&&device.groupId&&fallback.groupId!==device.groupId));
 return named.length===1?named[0]:null;
}
export function outputDeviceLabel(device,catalog=[]){return(device.deviceId==='default'?defaultOutputDevice(catalog)?.label:null)||device.label||'Systemausgabe';}
export function outputTargets(ids,channels={},catalog=[]){
 const defaultId=defaultOutputDevice(catalog)?.deviceId??null,retained=[],aliases=new Map(),seen=new Map();
 for(const id of ids){
  const hardware=(id===''||id==='default')&&defaultId?defaultId:id;
  const key=JSON.stringify([hardware,channels[id||'default']??null]);
  if(seen.has(key)){
   const previous=seen.get(key);
   // The selected concrete sink is authoritative even if its default alias
   // appeared first. Keeping the alias could discard the working hardware
   // route (the reported speaker/default-speaker scenario).
   if((previous===''||previous==='default')&&id===defaultId){
    retained[retained.indexOf(previous)]=id;seen.set(key,id);
    for(const [alias,target]of aliases)if(target===previous)aliases.set(alias,id);
    aliases.set(id,id);
   }else aliases.set(id,previous);
  }
  else{seen.set(key,id);aliases.set(id,id);retained.push(id);}
 }
 return{ids:retained,aliases};
}
// Keep the user's preferred IDs. Only a confirmed, nonempty output catalog
// may identify missing hardware; choose another selected output before default.
export function outputAvailability(ids,catalog=[]){
 const outputs=catalog.filter(device=>device?.kind==='audiooutput'&&device.deviceId),known=new Set(outputs.map(device=>device.deviceId));
 if(!outputs.length)return{ids:[...ids],missing:[],fallback:false};
 const available=ids.filter(id=>id===''||id==='default'||known.has(id)),missing=ids.filter(id=>id!==''&&id!=='default'&&!known.has(id));
 return{ids:available.length?available:missing.length?['default']:[...ids],missing,fallback:!available.length&&missing.length>0};
}
