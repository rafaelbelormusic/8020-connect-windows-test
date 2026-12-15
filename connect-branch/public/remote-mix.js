const validId=id=>Number.isInteger(id)&&id>=0&&id<=0xffffffff;
export function sourceCatalog(serial,sources){
 if(!Number.isSafeInteger(serial)||serial<1||!Array.isArray(sources)||sources.length>8)throw new Error('Ungültige Quellenliste.');
 const ids=new Set(),streams=new Set(),owners=new Map();const list=sources.map(value=>{
  if(!value||!validId(value.id)||ids.has(value.id)||typeof value.name!=='string'||value.name.length>64||/[\u0000-\u001f\u007f]/.test(value.name)||typeof value.muted!=='boolean'||value.unavailable!==undefined&&typeof value.unavailable!=='boolean'||value.program!==undefined&&typeof value.program!=='boolean'||value.inputOverload!==undefined&&typeof value.inputOverload!=='boolean'||!['lossless','speech'].includes(value.mode)||typeof value.stream!=='string'||value.stream.length>128||value.stream&&streams.has(value.stream))throw new Error('Ungültige Audioquelle.');
  if(value.gainDb!==undefined&&(!Number.isFinite(value.gainDb)||value.gainDb< -60||value.gainDb>20))throw new Error('Ungültige Sendelautstärke.');
  if(value.nativeStream!==undefined&&(typeof value.nativeStream!=='string'||!/^[a-f0-9]{48}$/.test(value.nativeStream)))throw new Error('Ungültige native Audioquelle.');
  if(value.fallbackStream!==undefined&&(typeof value.fallbackStream!=='string'||!value.fallbackStream.length||value.fallbackStream.length>128))throw new Error('Ungültige alternative Audioquelle.');
  for(const stream of[value.stream,value.nativeStream,value.fallbackStream].filter(Boolean)){if(owners.has(stream)&&owners.get(stream)!==value.id)throw new Error('Mehrdeutige Audioquelle.');owners.set(stream,value.id);}
  ids.add(value.id);if(value.stream)streams.add(value.stream);return{id:value.id,name:value.name.trim()||'Audioquelle',muted:value.muted,mode:value.mode,stream:value.stream,...(value.program===true?{program:true}:{}),...(value.inputOverload===true?{inputOverload:true}:{}),...(value.fallbackStream!==undefined?{fallbackStream:value.fallbackStream}:{}),...(value.nativeStream!==undefined?{nativeStream:value.nativeStream}:{}),...(value.gainDb!==undefined?{gainDb:value.gainDb}:{}),...(value.unavailable?{unavailable:true}:{})};
 });return{type:'audio-sources',serial,sources:list};
}
export class RemoteMix {
 constructor(){this.catalogs=new Map();this.preferences=new Map();this.offsets=new Map();}
 // "My Volume" (Rafael 28.11.2026): the host sets how loud ONE guest hears the host; that guest applies it here.
 setPeerOffset(peer,db){if(!Number.isFinite(db)||db< -60||db>20)throw new Error('Ungültige Lautstärke.');if(db===0)this.offsets.delete(peer);else this.offsets.set(peer,db);}
 peerOffset(peer){return this.offsets.get(peer)??0;}
 update(peer,value){if(value.type!=='audio-sources')throw new Error('Ungültige Quellenliste.');const catalog=sourceCatalog(value.serial,value.sources),previous=this.catalogs.get(peer);if(previous&&previous.serial>=catalog.serial)return false;this.catalogs.set(peer,catalog);return true;}
 sources(peer){return this.catalogs.get(peer)?.sources??[];}
 settings(peer,source){return this.preferences.get(peer+':'+source)??{db:0,muted:false};}
 set(peer,source,{db,muted}){if(!validId(source)||!Number.isFinite(db)||db< -60||db>20||typeof muted!=='boolean')throw new Error('Ungültige Empfangslautstärke.');const key=peer+':'+source;this.preferences.delete(key);this.preferences.set(key,{db,muted});while(this.preferences.size>128)this.preferences.delete(this.preferences.keys().next().value);}
 gain(peer,source){const value=this.settings(peer,source);return value.muted?0:Math.pow(10,(value.db+this.peerOffset(peer))/20);}
 forget(peer){this.catalogs.delete(peer);this.offsets.delete(peer);}
 clear(){this.catalogs.clear();this.preferences.clear();this.offsets.clear();}
}
