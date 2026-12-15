const videoParameterWrites=new WeakMap();
export async function preserveVideoResolution(sender,{profile='original',active,maxBitrate,maxFramerate,scale:wanted=1,milliseconds=2000,schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id)}={}) {
  if(sender.track?.kind!=='video') return {state:'not-video'};
  if(videoParameterWrites.has(sender))return {state:'pending'};
  const scale=Number.isFinite(wanted)&&wanted>=1?wanted:1;
  const parameters=sender.getParameters();
  if(!parameters.encodings?.length) return {state:'pending'};
  const preference=profile==='fluid'||profile==='auto'?'maintain-framerate':'maintain-resolution';parameters.degradationPreference=preference;
  // Preserve source quality and pre-existing application frame caps. Normal
  // WebRTC adaptation remains independent of the audio preference.
  const expectedCaps=parameters.encodings.map(encoding=>{
    encoding.scaleResolutionDownBy=scale;if(typeof active==='boolean')encoding.active=active;
    // HQ per receiver: explicit bitrate ceiling; null removes our ceiling again.
    if(maxBitrate===null)delete encoding.maxBitrate;else if(maxBitrate!==undefined)encoding.maxBitrate=maxBitrate;
    // Frame cap of the many-guests tier (group-tier.js): undefined keeps the existing cap, null removes it.
    if(maxFramerate===null)delete encoding.maxFramerate;else if(maxFramerate!==undefined)encoding.maxFramerate=maxFramerate;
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
    const confirmed=applied.degradationPreference===preference&&applied.encodings?.length===expectedCaps.length&&applied.encodings.every((e,index)=>e.scaleResolutionDownBy===scale&&(typeof active!=='boolean'||(e.active!==false)===active)&&e.maxFramerate===expectedCaps[index]&&(maxBitrate===undefined||(e.maxBitrate??null)===maxBitrate));
    return {state:'requested',confirmed};
  }finally{cancel(timer);}
}
export function readVideoDescription(value) {
  if(value?.type!=='video-source' || typeof value.mid!=='string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(value.mid) || !['camera','screen'].includes(value.kind) || typeof value.active!=='boolean') throw new Error('Ungültige Videoquellenbeschreibung.');
  if(value.browserPitch!==undefined&&(typeof value.browserPitch!=='boolean'||value.kind!=='screen'))throw new Error('Ungültiger Browser-Tonstatus.');
  if(value.active && (![value.width,value.height].every(n=>Number.isInteger(n)&&n>0&&n<=16384))) throw new Error('Ungültige Videoauflösung.');
  if(value.source!==undefined&&(typeof value.source!=='string'||!/^[a-zA-Z0-9_{}.:-]{1,128}$/.test(value.source)))throw Error('Ungültige Videoquellen-ID.');if(value.label!==undefined&&(typeof value.label!=='string'||value.label.length>128||/[\u0000-\u001f\u007f]/.test(value.label)))throw Error('Ungültiger Videoquellenname.');return {mid:value.mid,kind:value.kind,active:value.active,width:value.width,height:value.height,...(value.browserPitch===true?{browserPitch:true}:{}),...(value.source!==undefined?{source:value.source}:{} ),...(value.label!==undefined?{label:value.label}:{})};
}
export function videoSourceName(label,kind,id){
  const fallback=kind==='screen'?'Bildschirm':'Kamera';
  const name=label?.replace(/[\u0000-\u001f\u007f]/g,'').trim();
  if(!name||name===id||/^(?:screen|window):\d+(?::\d+)*$/i.test(name))return fallback;
  if(/^(?:s\d+\/)?[A-Za-z0-9+/_-]{40,}={0,2}$/.test(name)||/^\{?[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\}?$/i.test(name))return fallback;
  return name.slice(0,128);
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

// Only the received browser screen uses this target while the pitch processor
// is active. Preserve the receiver's existing target and unsupported behavior.
const browserPitchVideoMs=90;
const previousVideoTargets=new WeakMap();
function updateBrowserPitchVideoTarget(receiver,active){
 if(!receiver||!('jitterBufferTarget' in receiver))return;
 try{
  if(active){
   if(previousVideoTargets.has(receiver)||receiver.jitterBufferTarget>=browserPitchVideoMs)return;
   const previous=receiver.jitterBufferTarget;
   receiver.jitterBufferTarget=browserPitchVideoMs;
   if(receiver.jitterBufferTarget===browserPitchVideoMs)previousVideoTargets.set(receiver,previous);
  }else if(previousVideoTargets.has(receiver)){
   if(receiver.jitterBufferTarget===browserPitchVideoMs)receiver.jitterBufferTarget=previousVideoTargets.get(receiver);
   previousVideoTargets.delete(receiver);
  }
 }catch{}
}

// A transceiver's MID may still be null when ontrack runs. Keep its live
// reference and resolve it again after negotiation instead of freezing a key.
export class RemoteVideoRegistry {
  constructor(onUpdate,onRemove) {this.onUpdate=onUpdate;this.onRemove=onRemove;this.sources=new Map();this.tracks=new Map();this.mounted=new Set();this.decoded=new Map();}
  register(id,transceiver) {
    if(!this.tracks.has(id)&&this.tracks.size>=16)throw new Error('Zu viele Videospuren.');
    this.tracks.set(id,transceiver);this.refresh(id);
  }
  describe(value) {
    const info=readVideoDescription(value);
    if(!this.sources.has(info.mid)&&this.sources.size>=16){
      // Preserve inactive descriptions while their receivers can still unmute.
      // Retired camera slots must not consume the active-source limit forever.
      const attached=new Set([...this.tracks.values()].map(track=>track.mid));
      const retired=[...this.sources].find(([mid,source])=>!source.active&&!attached.has(mid));
      if(!retired)throw new Error('Zu viele Videoquellen.');
      this.sources.delete(retired[0]);
    }
    if(!info.active||this.sources.get(info.mid)?.source!==info.source)for(const [id,track] of this.tracks)if(track.mid===info.mid)this.decoded.delete(id);
    this.sources.set(info.mid,info);this.refreshAll();
  }
  observeDecoded(stats) {
    for(const [id,transceiver] of this.tracks){
      const expected=this.sources.get(transceiver.mid),track=transceiver.receiver?.track;
      if(this.mounted.has(id)||expected?.active===false||track?.readyState!=='live'){
        this.decoded.delete(id);continue;
      }
      // Browser mute state alone does not prove that a source has video.
      // Growing decoder counters also cover late metadata and stuck mute flags.
      const row=[...stats.values()].find(row=>row.type==='inbound-rtp'&&(row.kind??row.mediaType)==='video'
        &&(row.trackIdentifier===id||row.trackIdentifier===undefined&&row.mid===transceiver.mid)
        &&Number.isFinite(row.framesDecoded));
      if(!row)continue;
      const previous=this.decoded.get(id);
      if(previous&&previous.source===expected?.source&&previous.report===row.id&&previous.frames<row.framesDecoded){
        this.decoded.delete(id);this.refresh(id,true);
      }else this.decoded.set(id,{source:expected?.source,report:row.id,frames:row.framesDecoded});
    }
  }
  refresh(id,decoded=false) {
    const transceiver=this.tracks.get(id);if(!transceiver)return;
    const expected=this.sources.get(transceiver.mid);
    const track=transceiver.receiver?.track;
    if(track?.readyState==='ended'){this.remove(id);return;}
    updateBrowserPitchVideoTarget(transceiver.receiver,expected?.active===true&&expected.browserPitch===true);
    if(expected?.active===false){this.mounted.delete(id);this.onRemove(id);return;}
    // A negotiated receiver is initially muted until its first media arrives.
    // Keep established tiles during brief network mutes, but do not create a
    // second empty tile for an unused/new receiver.
    if(!this.mounted.has(id)&&!decoded&&(!expected?.active||track?.muted))return;
    this.onUpdate(id,expected);this.mounted.add(id);
  }
  refreshAll(){for(const id of this.tracks.keys())this.refresh(id);}
  remove(id){updateBrowserPitchVideoTarget(this.tracks.get(id)?.receiver,false);this.tracks.delete(id);this.mounted.delete(id);this.decoded.delete(id);this.onRemove(id);}
  clear(){for(const id of [...this.tracks.keys()])this.remove(id);this.sources.clear();}
}
