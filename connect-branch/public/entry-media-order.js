export function readyPreviewInputIds({selected,inputs,nativeInfo=()=>null}){
 const wanted=new Set(selected);return [...inputs].filter(([id,value])=>wanted.has(id)&&!value.changing&&!nativeInfo(value.stream)?.fault&&value.stream?.getAudioTracks?.().length>0&&value.stream.getAudioTracks().every(track=>track.readyState==='live')).map(([id])=>id);
}
// A live prejoin input is already authorized locally. Reuse only that entry's
// confirmed native catalog; a fresh page or changed selection stays catalog-first.
export function preparedNativeEntry({proof,access,inputs,catalog}){
 return !!access&&proof?.access===access&&Array.isArray(inputs)&&inputs.length>0&&inputs.every(id=>proof.ids?.has(id)&&catalog.handles(id));
}
export async function restoreEntryMedia({prepared=false,refresh,restoreAudio,restoreCameras,onRefreshError=()=>{}}){
 if(!prepared)await refresh();
 const invoke=fn=>{try{return fn();}catch(error){return Promise.reject(error);}};
 const results=await Promise.allSettled([invoke(restoreAudio),invoke(restoreCameras)]);
 if(prepared)try{await refresh();}catch(error){onRefreshError(error);}
 for(const result of results)if(result.status==='rejected')throw result.reason;
}
