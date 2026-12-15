import {configureAudioRedundancy,legacyAppleAudioDescription} from './audio-redundancy.js';
import {opusStereoSdp} from './opus-stereo.js';
import {opusPacketTime} from './opus-packet-time.js';
// RFC 9143 section 12: an extension ID has one meaning throughout a BUNDLE
// group. Preserve negotiated IDs; only repair conflicting IDs in a generated
// local offer. No codecs, crypto, ICE credentials or media identities change.
const ext=line=>{const m=/^a=extmap:(\d+)(\/[^\s]+)?\s+(\S+)(.*)$/.exec(line);if(!m)return null;const encrypted=m[3]==='urn:ietf:params:rtp-hdrext:encrypt';return{id:Number(m[1]),direction:m[2]??'',uri:m[3],rest:m[4],key:m[3]+(encrypted?' '+m[4].trim().split(/\s+/)[0]:'')};};
function parse(sdp){const lines=sdp.split(/\r?\n/),session=[],media=[];let current=session;for(const line of lines){if(line.startsWith('m=')){current=[];media.push(current);}current.push(line);}return{lines,session,media:media.map(lines=>({lines,mid:lines.find(line=>line.startsWith('a=mid:'))?.slice(6),rtp:/^m=(?:audio|video)\s/.test(lines[0])})),groups:session.filter(line=>line.startsWith('a=group:BUNDLE ')).map(line=>line.slice(15).trim().split(/\s+/))};}
export function alignBundledExtmaps(sdp,previous=''){
 if(typeof sdp!=='string'||sdp.length>262144)throw Error('Ungültige lokale Medienbeschreibung.');
 const next=parse(sdp),prior=parse(previous);
 for(const mids of next.groups){const members=new Set(mids),sections=next.media.filter(section=>section.rtp&&members.has(section.mid)),ids=new Map(),uris=new Map();if(!sections.length)continue;
  const remember=(value,strict=false)=>{if(!value)return;const known=uris.get(value.key);if(known!==undefined){if(strict&&known!==value.id)throw Error('Bereits ausgehandelte Erweiterungskennungen widersprechen sich.');return;}let id=value.id;if(ids.has(id)&&ids.get(id)!==value.key){if(strict)throw Error('Bereits ausgehandelte Erweiterungskennungen widersprechen sich.');id=1;const limit=next.session.includes('a=extmap-allow-mixed')?255:14;while(id<=limit&&(id===15||ids.has(id)))id++;if(id>limit)throw Error('Keine freie Erweiterungskennung in der Medienverbindung.');}ids.set(id,value.key);uris.set(value.key,id);};
  for(const section of prior.media.filter(section=>section.rtp&&members.has(section.mid)))for(const line of [...prior.session,...section.lines])remember(ext(line),true);
  for(const section of sections)for(const line of [...next.session,...section.lines])remember(ext(line));
  const globalExtensions=next.session.some(line=>ext(line));if(globalExtensions&&(next.groups.length>1||next.media.some(section=>section.rtp&&!members.has(section.mid))))throw Error('Sitzungsweite Erweiterungen außerhalb einer einzelnen BUNDLE-Gruppe werden nicht umgeschrieben.');
  const rewrite=line=>{const value=ext(line);return value&&uris.get(value.key)!==value.id?'a=extmap:'+uris.get(value.key)+value.direction+' '+value.uri+value.rest:line;};
  for(const section of sections)section.lines=section.lines.map(rewrite);if(globalExtensions)next.session=next.session.map(rewrite);
 }
 const eol=sdp.includes('\r\n')?'\r\n':'\n';return [...next.session,...next.media.flatMap(section=>section.lines)].join(eol);
}
export const extmapCollision=error=>/A BUNDLE group contains a codec collision for header extension id=/i.test(String(error?.message??''));
// ICE gathering may update candidate lines AND the default m=/c= network
// destination. Those transport-only updates are not a completed negotiation.
// Compare their identity only; never rewrite the SDP sent to the browser/peer.
// Keep ICE credentials, active/rejected ports, codecs and media IDs protected.
const withoutCandidates=sdp=>typeof sdp==='string'?sdp.split(/\r?\n/).filter(line=>!/^a=(?:candidate:|end-of-candidates(?:\s|$))/.test(line)).join('\n'):sdp;
const descriptionIdentity=sdp=>{
 if(typeof sdp!=='string')return sdp;
 const {session,media}=parse(withoutCandidates(sdp));
 const hasIce=lines=>lines.some(line=>/^a=ice-ufrag:\S+$/.test(line))&&lines.some(line=>/^a=ice-pwd:\S+$/.test(line));
 const normalize=(lines,ice)=>lines.map(line=>!ice?line:line.replace(/^(m=\S+ )([1-9]\d*)(\/\d+)?( .*)$/,'$1<active>$3$4').replace(/^c=IN IP[46] [^\s/]+$/,'c=IN <ice-address>'));
 return [...normalize(session,hasIce(session)),...media.flatMap(section=>normalize(section.lines,hasIce([...session,...section.lines])))].join('\n');
};
const sameDescription=(a,b)=>descriptionIdentity(a)===descriptionIdentity(b);
export async function setCompatibleLocalDescription(pc,{current=()=>true,onRepair=()=>{},opusStereo=false,opusPacketMs='default',audioRedundancy=false,legacyAudio=false}={}){
 // Opus-Knattern: each lost packet was an audible concealment click. RED (RFC2198)
 // carries the previous frame in every packet, so single losses are fully restored.
 // Peers without RED keep plain Opus (preference order only).
 if(audioRedundancy&&!legacyAudio)configureAudioRedundancy(pc,true);
 // Firefox may accept its own subsequent offer after reassigning IDs that
 // Chromium already receives under another meaning. Preserve the negotiated
 // local mapping before publishing that offer, rather than rewriting a remote
 // description whose sender would still use the original wire identifiers.
 const transform=sdp=>{
  if(legacyAudio)return legacyAppleAudioDescription(sdp);
  return opusPacketTime(opusStereo?opusStereoSdp(sdp):sdp,opusPacketMs);
 };
 const previous=pc.currentLocalDescription?.sdp;
 if((legacyAudio||opusStereo||opusPacketMs!=='default')&&(pc.signalingState==='have-remote-offer'||pc.signalingState==='stable'&&!previous)){
  const state=pc.signalingState,remote=pc.remoteDescription?.sdp;if(!current())return false;
  const description=state==='have-remote-offer'?await pc.createAnswer():await pc.createOffer();
  if(!current()||pc.signalingState!==state||!sameDescription(pc.remoteDescription?.sdp,remote))return false;
  const sdp=transform(description.type==='offer'?alignBundledExtmaps(description.sdp,previous??''):description.sdp);
  await pc.setLocalDescription({type:description.type,sdp});return current();
 }
 if(pc.signalingState==='stable'&&previous){
  if(!current())return false;const offer=await pc.createOffer();if(!current()||pc.signalingState!=='stable'||!sameDescription(pc.currentLocalDescription?.sdp,previous))return false;
  const sdp=alignBundledExtmaps(offer.sdp,previous);await pc.setLocalDescription({type:offer.type,sdp:transform(sdp)});if(!current())return false;if(sdp!==offer.sdp)onRepair();return true;
 }
 try{await pc.setLocalDescription();return current();}
 catch(error){
  if(!extmapCollision(error)||!current()||pc.signalingState!=='stable')throw error;
  const previous=pc.currentLocalDescription?.sdp??pc.localDescription?.sdp??'',offer=await pc.createOffer();if(!current()||pc.signalingState!=='stable'||!sameDescription(pc.currentLocalDescription?.sdp??pc.localDescription?.sdp??'',previous))return false;
  const sdp=alignBundledExtmaps(offer.sdp,previous);if(sdp===offer.sdp)throw error;
  await pc.setLocalDescription({type:offer.type,sdp:transform(sdp)});if(!current())return false;onRepair();return true;
 }
}
