export const nativeSenderGain=(source,entry)=>entry.native?(source.muted?0:Math.pow(10,(source.gainDb??0)/20)):1;
// A prepared native stream may be authorized without becoming the audible or
// recorded route. Only the catalog's primary stream owns those two outputs.
export function nativeCatalogSource(sources,stream){
 const source=sources.find(s=>s.mode==='speech'&&!s.unavailable&&(s.stream===stream||s.nativeStream===stream));
 return source?{...source,stream}:null;
}
export function activeSpeechInputs(peers,mix){
 const result=[];
 for(const peer of peers)for(const source of mix.sources(peer.id)){
  if(source.mode!=='speech'||source.unavailable||!source.stream)continue;
  const entry=[...(peer.speechViews?.values()??[])].find(e=>e.stream===source.stream),stream=entry?.view.element.srcObject;
  if(stream)result.push({key:'speech:'+peer.id+':'+source.id,stream,...(entry.native?{gain:nativeSenderGain(source,entry)}:{})});
 }
 return result;
}
export class NativeSourceRoutes{
 constructor({currentSource=()=>true,currentPeer=()=>true}={}){this.currentSource=currentSource;this.currentPeer=currentPeer;this.peers=new Map();}
 update(peer,source,value){
  if(!this.currentSource(source)||!this.currentPeer(peer))return false;
  const entries=this.peers.get(peer),previous=entries?.get(source.id);
  if(value.phase==='fallback'){
   if(previous?.source!==source||previous.epoch!==value.epoch)return false;entries.delete(source.id);if(!entries.size)this.peers.delete(peer);return true;
  }
  if(!['prepared','active'].includes(value.phase)||typeof value.nativeStream!=='string'||!/^[a-f0-9]{48}$/.test(value.nativeStream)||typeof value.epoch!=='string'||!/^[a-f0-9]{32}$/.test(value.epoch))throw Error('Ungültige native Quellenzuordnung.');
  const next=entries??new Map();next.set(source.id,{source,...value});this.peers.set(peer,next);return true;
 }
 decorate(peer,source,base){
  const route=this.peers.get(peer)?.get(source.id);
  if(!route||route.source!==source||!this.currentSource(source)||!this.currentPeer(peer)||peer.nativeOpusSupported!==true||base.mode!=='speech'||base.unavailable)return base;
  return{...base,nativeStream:route.nativeStream,...(route.phase==='active'?{stream:route.nativeStream,...(base.stream?{fallbackStream:base.stream}:{})}:{})};
 }
 remove(peer){this.peers.delete(peer);}
 forgetSource(source){for(const [peer,entries]of this.peers){if(entries.get(source.id)?.source===source)entries.delete(source.id);if(!entries.size)this.peers.delete(peer);}}
}

// A direct hardware branch cannot share the browser sum limiter. Until the
// native service owns the complete room sum, multiple sources use that mixer.
export function nativeOutputOwnsRoomSum(peers,mix){let count=0;for(const peer of peers)for(const source of mix.sources(peer.id))if(!source.unavailable&&++count>1)return false;return count===1;}
