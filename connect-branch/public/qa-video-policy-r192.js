const videoParameterWrites=new WeakMap(),priorityFrameCaps=new WeakMap();
export async function preserveVideoResolution(sender,{profile='original',active,audioPriority=false,milliseconds=2000,schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id)}={}) {
  if(sender.track?.kind!=='video') return {state:'not-video'};
  if(videoParameterWrites.has(sender))return {state:'pending'};
  const dimensions=sender.track.getSettings?.()??{},longEdge=Math.max(Number.isFinite(dimensions.width)?dimensions.width:0,Number.isFinite(dimensions.height)?dimensions.height:0);
  const scale=audioPriority?Math.max(1,longEdge/1280):1;
  const parameters=sender.getParameters();
  if(!parameters.encodings?.length) return {state:'pending'};
  const preference=profile==='fluid'||profile==='auto'?'maintain-framerate':'maintain-resolution';parameters.degradationPreference=preference;
  // Capture constraints can be rejected by virtual cameras. Bound the encoder
  // independently, preserving any stricter pre-existing cap and original state.
  let saved=priorityFrameCaps.get(sender);
  if(audioPriority&&!saved){saved=new Map();priorityFrameCaps.set(sender,saved);}
  const expectedCaps=parameters.encodings.map((encoding,index)=>{
    const key=encoding.rid??'#'+index;
    if(audioPriority){if(!saved.has(key))saved.set(key,encoding.maxFramerate);const original=saved.get(key);encoding.maxFramerate=Number.isFinite(original)?Math.min(15,original):15;}
    else if(saved?.has(key)){const original=saved.get(key);if(original===undefined)delete encoding.maxFramerate;else encoding.maxFramerate=original;}
    encoding.scaleResolutionDownBy=scale;if(typeof active==='boolean')encoding.active=active;
    return encoding.maxFramerate;
  });
  // setParameters cannot be cancelled. Bound our wait, but retain ownership of
  // its original operation until settlement so retries never overlap it.
  let timer;
  const operation=Promise.resolve().then(()=>sender.setParameters(parameters));
  videoParameterWrites.set(sender,operation);
  void operation.finally(()=>{if(videoParameterWrites.get(sender)===operation)videoParameterWrites.delete(sender);}).catch(()=>{});
  try{
    const completed=await Promise.race([operation.then(()=>true),new Promise(resolve=>{timer=schedule(()=>resolve(false),milliseconds);})]);
    if(!completed)return {state:'timed-out',confirmed:false};
    const applied=sender.getParameters();
    const confirmed=applied.degradationPreference===preference&&applied.encodings?.length===expectedCaps.length&&applied.encodings.every((e,index)=>e.scaleResolutionDownBy===scale&&(typeof active!=='boolean'||(e.active!==false)===active)&&e.maxFramerate===expectedCaps[index]);
    if(confirmed&&!audioPriority)priorityFrameCaps.delete(sender);
    return {state:'requested',confirmed};
  }finally{cancel(timer);}
}
export function readVideoDescription(value) {
  if(value?.type!=='video-source' || typeof value.mid!=='string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(value.mid) || !['camera','screen'].includes(value.kind) || typeof value.active!=='boolean') throw new Error('Ungültige Videoquellenbeschreibung.');
  if(value.active && (![value.width,value.height].every(n=>Number.isInteger(n)&&n>0&&n<=16384))) throw new Error('Ungültige Videoauflösung.');
  if(value.source!==undefined&&(typeof value.source!=='string'||!/^[a-zA-Z0-9_{}.:-]{1,128}$/.test(value.source)))throw Error('Ungültige Videoquellen-ID.');if(value.label!==undefined&&(typeof value.label!=='string'||value.label.length>128||/[\u0000-\u001f\u007f]/.test(value.label)))throw Error('Ungültiger Videoquellenname.');return {mid:value.mid,kind:value.kind,active:value.active,width:value.width,height:value.height,...(value.source!==undefined?{source:value.source}:{} ),...(value.label!==undefined?{label:value.label}:{})};
}
export function resolutionLabel(expected,width,height) {
  if(!width || !height) return 'Bildempfang wird vorbereitet';
  if(!expected?.active) return `Empfang ${width} × ${height} · Aufnahmeauflösung noch nicht gemeldet`;
  return `Aufnahme ${expected.width} × ${expected.height} · Empfang ${width} × ${height} · ${expected.width===width && expected.height===height?'Auflösung entspricht Aufnahme':'Auflösung weicht ab'}`;
}
// Keep the previous capture alive until every live peer accepted the replacement.
export async function replaceVideoSource(peers,previous,next,isCurrent=()=>true) {
  const track=next.getVideoTracks()[0], old=previous?.getVideoTracks()[0];
  if(!track) throw new Error('Die Quelle enthält kein Videobild.');
  const check=()=>{if(track.readyState==='ended')throw new Error('Das neue Videobild wurde beendet.');if(!isCurrent())throw new Error('Kamerawechsel abgebrochen.');};
  const changed=[];
  try {
    for(const peer of peers) {
      check();
      const pc=peer.pc;
      if(pc.signalingState==='closed') continue;
      const sender=old && pc.getSenders().find(s=>s.track===old);
      if(sender) { await sender.replaceTrack(track); changed.push({pc,sender,old}); }
      else { const added=pc.addTrack(track,next); changed.push({pc,sender:added,added:true}); }
    }
    check();
  } catch(error) {
    const results=await Promise.allSettled(changed.map(c=>c.added || !isCurrent()||c.old?.readyState==='ended'?Promise.resolve(c.pc.removeTrack(c.sender)):c.sender.replaceTrack(c.old)));
    if(results.some(r=>r.status==='rejected')) error.rollbackIncomplete=true;
    throw error;
  }
}

// A transceiver's MID may still be null when ontrack runs. Keep its live
// reference and resolve it again after negotiation instead of freezing a key.
export class RemoteVideoRegistry {
  constructor(onUpdate,onRemove) {this.onUpdate=onUpdate;this.onRemove=onRemove;this.sources=new Map();this.tracks=new Map();}
  register(id,transceiver) {
    if(!this.tracks.has(id)&&this.tracks.size>=16)throw new Error('Zu viele Videospuren.');
    this.tracks.set(id,transceiver);this.refresh(id);
  }
  describe(value) {
    const info=readVideoDescription(value);
    if(!this.sources.has(info.mid)&&this.sources.size>=16)throw new Error('Zu viele Videoquellen.');
    this.sources.set(info.mid,info);this.refreshAll();
  }
  refresh(id) {
    const transceiver=this.tracks.get(id);if(!transceiver)return;
    const expected=this.sources.get(transceiver.mid);
    if(expected?.active===false)this.onRemove(id);else this.onUpdate(id,expected);
  }
  refreshAll(){for(const id of this.tracks.keys())this.refresh(id);}
  remove(id){this.tracks.delete(id);this.onRemove(id);}
  clear(){for(const id of [...this.tracks.keys()])this.remove(id);this.sources.clear();}
}
