// Capture track IDs change after a page/app restart. Retire stale own-source
// references only after all restored captures settle, without overriding a
// newer host choice or another participant's still-valid stage selection.
export async function reconcileRestoredStage({policy,access,version,tracks,save,current,changed=()=>{}}){
 if(access?.role!=='host'||current()?.token!==access.token||policy.state.version!==version)return false;
 const stage=policy.state.stage;if(!stage?.locked)return false;
 const ids=new Set(tracks.map(track=>track.id));
 const sources=stage.sources.filter(source=>source.member!==access.id||ids.has(source.source));
 if(sources.length===stage.sources.length)return false;
 const result=await save({stage:{locked:sources.length>0,sources}});
 if(current()?.token!==access.token)return false;
 policy.update(result.policy);changed();return true;
}
