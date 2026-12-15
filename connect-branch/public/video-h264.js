// Hardware H.264 for the camera picture. Measured 03.12.2026 in the Mac app with one guest:
// VP8 (libvpx, software, what the offer order gives) 182–292 % CPU for a 720p picture,
// H.264 (VideoToolbox) 63–68 % for 1440p–4K. In lessons the software encoder starved the
// camera frame rate and the audio clock (analysis 03.12.2026, problem 1).
// Each sender decides for itself (encodings[].codec): the codec order of the m-line is the
// offerer's, and the offerer is whoever has the smaller id, so the order would be a coin flip
// and would also decide what the other end has to encode. Rules:
//  - only where THIS device encodes H.264 in hardware (mediaCapabilities, type webrtc);
//  - only among the codecs negotiated with that peer, so the receiver can decode it;
//  - only cameras: a screen keeps the negotiated codec (its text lives from the screen
//    tools of the software encoders, and a mostly still picture costs little);
//  - only on an unrestricted link (link-adapt level 0): rate control of hardware encoders at
//    150–500 kbit/s is unproven, and audio comes first there;
//  - H.264 that the negotiation already puts first (a Safari at the other end) is today's
//    behaviour: no codec choice and no judgement here;
//  - a browser without the per-sender choice simply keeps what was negotiated.
// How large the picture may get is decided in video-ceiling.js. The hardware question is
// asked for the picture that would really be sent (capture size within that ceiling and the
// receiver's limit) and asked again when that size changes.
// The browser's own answer is not enough: the Mac app (Electron) answers powerEfficient:false
// for H.264 although the encoder then is VideoToolbox (measured 03.12.2026). On a Mac a
// supported, smooth H.264 is therefore tried, and the statistics decide: a hardware encoder
// is logged as verified, anything else goes back to the negotiated codec once and settles
// the question for this session.
// Measured on the same Mac app (03.12.2026, codec set by hand per sender): the PROFILE decides
// the encoder. Constrained baseline (42e01f) is encoded by OpenH264 in software at every size
// up to 4K; baseline (42001f), main (4d001f) and high (64001f) by VideoToolbox, also at 720p
// and 1080p (Connect at 1080p: 52 % CPU instead of 121 % with libvpx). On a Mac the choice is
// therefore high, main, baseline, in that order, among what the peer negotiated, and never
// constrained baseline; with nothing else negotiated the negotiated codec stays.
// While H.264 is chosen the sender gets the hardware ceiling of video-ceiling.js.
// For now the automatic choice is made on desktop Macs only (the measured win, VideoToolbox);
// everywhere else the negotiated codec stays unless the force switch is set.
// A processor limit on a hardware sender is no reason to go to software (three times the
// load on the very machine that is short of it): video-ceiling.js lowers the size instead.
const isH264=codec=>/^video\/h264$/i.test(codec?.mimeType??'');
// Profile and constraint bytes of profile-level-id; the level byte may be anything (64001f, 640028 …).
// Default order (force switch off the Mac): constrained baseline first, every decoder has it.
const PROFILES=['42e0','4200','4d00','640c','6400'];
// Mac: the profiles VideoToolbox encodes, best compression first; 42e0 is constrained baseline and left out.
export const MAC_PROFILES=['6400','4d00','4200'];
// What the negotiation itself would send: its first codec that carries pictures.
const negotiated=codecs=>(codecs??[]).find(codec=>/^video\//i.test(codec?.mimeType??'')&&!/\/(rtx|red|ulpfec|flexfec-03)$/i.test(codec.mimeType))??null;
const choiceOf=codec=>({mimeType:codec.mimeType,clockRate:codec.clockRate,...(codec.sdpFmtpLine?{sdpFmtpLine:codec.sdpFmtpLine}:{})});
const profileOf=codec=>/profile-level-id=([0-9a-f]{6})/i.exec(String(codec?.sdpFmtpLine??''))?.[1].toLowerCase()??null;
// force-mac: like force, with the Mac's profile order on any platform (browser matrix: every
// guest browser has to decode high, main and baseline).
// ?h264=force|force-mac|off on the page or the invitation link, or localStorage '8020-h264'.
// force: use H.264 wherever it was negotiated, hardware or not, and never fall back (cloud
// matrix on machines without a hardware encoder). off: never choose it.
export function readH264Flag(search='',storage=null){
 // Typed by hand: quotes, blanks and capitals do not matter.
 const read=raw=>{const value=String(raw??'').replace(/["'\s]/g,'').toLowerCase();return value==='force'||value==='force-mac'||value==='off'?value:null;};
 let stored=null;try{stored=read(storage?.getItem('8020-h264'));}catch{}
 let query=null;try{query=read(new URLSearchParams(search).get('h264'));}catch{}
 return query??stored;
}
// Where is this running? The automatic choice is made in the Connect desktop app on a Mac only
// ('mac-app', the measured machine class). A browser on a Mac ('mac-browser': guests, test
// runners) keeps the negotiated codec: a macOS VM reported VideoToolbox and sent 4 frames a
// second that the other end could not decode (cloud matrix, 03.12.2026). An iPad calls itself
// a Mac too, but has touch points.
export function h264Scope(nav=globalThis.navigator,{desktopApp=false}={}){
 const ua=String(nav?.userAgent??''),platform=String(nav?.userAgentData?.platform??nav?.platform??'');
 if(/iPhone|iPad|iPod|Android/i.test(ua)||nav?.userAgentData?.mobile===true||nav?.maxTouchPoints>1)return 'other-platform';
 return /^mac/i.test(platform)||!platform&&/Macintosh/i.test(ua)?(desktopApp?'mac-app':'mac-browser'):'other-platform';
}
// The H.264 entry to send with, from the codecs negotiated for this sender.
export function pickH264(codecs,order=PROFILES){
 let best=null,rank=Infinity;
 for(const codec of codecs??[]){
  if(!isH264(codec)||!/packetization-mode=1/i.test(String(codec.sdpFmtpLine??'')))continue;
  const at=order.indexOf(profileOf(codec)?.slice(0,4)??'');
  if(at>=0&&at<rank){best=codec;rank=at;}
 }
 return best;
}
// Does this device encode that picture in hardware? A browser that cannot say counts as no.
export async function probeH264(capabilities,codec,{width,height,framerate=30}){
 try{
  const bitrate=Math.round(Math.min(8_000_000,Math.max(300_000,width*height*framerate*.07)));
  const info=await capabilities.encodingInfo({type:'webrtc',video:{contentType:codec.mimeType+(codec.sdpFmtpLine?';'+codec.sdpFmtpLine:''),width,height,framerate,bitrate}});
  return {hardware:info?.supported===true&&info.powerEfficient===true&&info.smooth!==false,usable:info?.supported===true&&info.smooth!==false,supported:info?.supported===true,powerEfficient:info?.powerEfficient===true,smooth:info?.smooth!==false};
 }catch{return {hardware:false,usable:false,supported:false,powerEfficient:false,smooth:false,unknown:true};}
}
const hardwareNames=/videotoolbox|mediafoundation|mediacodec|vaapi|nvenc|qsv|amf|d3d11|v4l2|external|hardware/i;
// Rounds of three seconds a sign has to last before the sender goes back.
// fps: under half the camera rate although the ceiling guard already stepped down; pli: the receiver keeps asking for key frames (it cannot decode the stream).
const WATCH={graceMs:10000,software:3,stall:3,unused:3,fps:5,pli:4,fpsShare:.5,pliPerRound:3};
export class H264Send{
 // flag: the switch, or a function reading it (the stored switch is read again on every use, so it also works without a reload).
 // source: what the switch was read from, for the log only.
 constructor({flag=null,source=null,scope=h264Scope(),capabilities=()=>globalThis.navigator?.mediaCapabilities,now=()=>performance.now(),changed=()=>{},screen=()=>false}={}){
  Object.assign(this,{scope,source,capabilities,now,changed,screen});this.wanted=new WeakMap();this.live=typeof flag==='function';this.readFlag=this.live?flag:()=>flag;this.scopeNoted=false;this.flagNoted=undefined;this.probes=new Map();this.senders=new WeakMap();this.deviceOff=false;
 }
 get flag(){let flag=null;try{flag=this.readFlag()??null;}catch{}return flag;}
 get forced(){const flag=this.flag;return flag==='force'||flag==='force-mac';}
 // True from the moment H.264 was chosen for this sender until its one verdict (or the switch) says no: the ceiling
 // follows this, not the state of a single moment (a restricted link or a renegotiation in between changes nothing).
 hardwarePath(sender){const entry=this.senders.get(sender);return entry?.chosen===true&&entry.state!=='fallback'&&entry.state!=='unsupported'&&!this.deviceOff&&this.flag!=='off';}
 state(sender){return this.senders.get(sender)?.state??'default';}
 // The codec this sender should use now, or null for the negotiated one. Never waits: an
 // unanswered hardware question answers null and calls changed() once it is known.
 // width and height: the picture that would be sent, not the capture.
 want(sender,{kind,level=0,width,height,framerate}={},note=()=>{}){
  // A live switch is said in the log at the first use and whenever it changes, with the raw values it was read from,
  // so a measurement shows what the app really saw.
  const flag=this.flag,noted=this.flagNoted;if(this.live&&flag!==noted){this.flagNoted=flag;let raw={};try{raw=this.source?.()??{};}catch{}const text=value=>value==null?null:String(value).slice(0,24);note({action:'switch',flag:flag??'none',stored:text(raw.stored),query:text(raw.query)});}
  // Screens too, in the Mac app only and never forced (5.12.2026): on 3.12. a 2222×1872 screen share ran VP8 in software
  // at 250-4013 ms per frame and stalled the host's audio clock; measured on Rafael's Mac at that size: VideoToolbox H.264
  // 35 ms per frame (49 KB), VP8 software 118-318 ms median, up to 1.7 s (85 KB). Same hardware probe as the camera; note observe() judges only at 5 fps or more, so a mostly static screen is not watched.
  // Off by default until a real share in the installed app has been measured: switch 8020-h264-screen=on.
  let screenOn=false;try{screenOn=this.screen?.()===true;}catch{}
  const screen=kind==='screen'&&screenOn&&this.scope==='mac-app'&&!this.forced;
  if(flag==='off'||this.deviceOff||(kind!=='camera'&&!screen)||level>0||!(width>0&&height>0))return null;
  const entry=this.senders.get(sender);if(entry?.state==='unsupported'||entry?.state==='fallback')return null;
  let codecs;try{codecs=sender.getParameters().codecs;}catch{return null;}
  // Negotiated H.264 (a Safari at the other end lists it first) is today's behaviour and stays untouched.
  if(isH264(negotiated(codecs)))return null;
  const mac=this.scope==='mac-app'||this.scope==='mac-browser'||this.flag==='force-mac',codec=(mac?pickH264(codecs,MAC_PROFILES):null)??(mac&&!this.forced?null:pickH264(codecs));
  if(!codec){if(mac&&pickH264(codecs)&&!this.profileNoted){this.profileNoted=true;note({action:'probe',decision:'no',reason:'profile',scope:this.scope});}return null;}
  this.wanted.set(sender,Math.max(width,height));
  if(this.forced)return codec;
  if(this.scope!=='mac-app'){if(!this.scopeNoted){this.scopeNoted=true;note({action:'probe',hardware:null,scope:this.scope});}return null;}
  const size={width,height},key=(codec.sdpFmtpLine??'')+'|'+size.width+'x'+size.height;
  let probe=this.probes.get(key);
  if(!probe){
   const capabilities=this.capabilities();probe={hardware:null};this.probes.set(key,probe);
   if(typeof capabilities?.encodingInfo!=='function'){probe.hardware=false;note({action:'probe',decision:'no',hardware:false,reason:'no-answer',scope:this.scope,w:size.width,h:size.height});}
   else void probeH264(capabilities,codec,{...size,framerate:framerate>0?framerate:30}).then(result=>{
    probe.hardware=result.usable;note({action:'probe',decision:result.hardware?'hardware':result.usable?'try':'no',hardware:result.hardware,supported:result.supported,efficient:result.powerEfficient,smooth:result.smooth,profile:profileOf(codec),scope:this.scope,w:size.width,h:size.height});
    if(result.usable||probe.kept)this.changed();
   });
  }
  // A sender already on H.264 keeps it while another size is being asked: no detour over the negotiated codec.
  if(probe.hardware===null&&entry?.state==='h264'){probe.kept=true;return codec;}
  return probe.hardware===true?codec:null;
 }
 // Writes the choice on its own, apart from the size and bitrate rules: a browser that
 // refuses it must not take those down with it. Reading the parameters back is the proof
 // that the browser knows the per-sender codec. True while H.264 is confirmed on the sender.
 async apply(sender,codec,note=()=>{}){
  const entry=this.senders.get(sender)??{state:'default',rejected:0};
  let parameters;try{parameters=sender.getParameters();}catch{return entry.state==='h264';}
  const encodings=parameters?.encodings;if(!encodings?.length)return false;
  const set=encodings.every(e=>isH264(e.codec));
  if(codec){
   if(set){if(entry.state!=='h264'){entry.state='h264';entry.chosen=true;entry.since=this.now();entry.bad={};this.senders.set(sender,entry);}return true;}
   if(entry.retryAt>this.now())return false;
   // Only the fields of a codec choice (the negotiated entry also carries its payload type).
   for(const encoding of encodings)encoding.codec=choiceOf(codec);
   try{await sender.setParameters(parameters);}
   catch(error){
    // Another write may still have been under way; the second refusal settles it.
    entry.rejected++;entry.retryAt=this.now()+10000;if(entry.rejected>=2){entry.state='unsupported';note({action:'unsupported',reason:'rejected',error:String(error?.name??'').slice(0,40)});}
    this.senders.set(sender,entry);return false;
   }
   let applied=false;try{applied=sender.getParameters().encodings?.every(e=>isH264(e.codec))===true;}catch{}
   if(!applied){entry.state='unsupported';this.senders.set(sender,entry);note({action:'unsupported',reason:'ignored'});return false;}
   Object.assign(entry,{state:'h264',chosen:true,since:this.now(),bad:{},last:null});this.senders.set(sender,entry);
   note({action:'h264',profile:profileOf(codec),forced:this.forced?this.flag:undefined});return true;
  }
  if(!encodings.some(e=>isH264(e.codec))){if(entry.state==='h264'){entry.state='default';this.senders.set(sender,entry);}return false;}
  // Chrome keeps encoding H.264 when the choice is merely removed (codec-probe, 03.12.2026:
  // parameters read back empty, statistics still H.264). Going back means naming the codec
  // the negotiation would use.
  const back=negotiated(parameters.codecs);
  for(const encoding of encodings){if(back&&!isH264(back))encoding.codec=choiceOf(back);else delete encoding.codec;}
  try{await sender.setParameters(parameters);}catch{return entry.state==='h264';}
  if(entry.state==='h264')entry.state='default';this.senders.set(sender,entry);note({action:'negotiated',codec:String(back?.mimeType??'').replace(/^video\//i,'').slice(0,12)||null});return false;
 }
 // Three-second round: H.264 has to prove itself on this sender. Software or unknown encoder,
 // a frame rate under half the camera's although the picture was already made smaller, a receiver that keeps
 // asking for key frames, another codec in the statistics or an encoder that stops while the camera delivers send it back to the
 // negotiated codec once, for the rest of this connection. Paused, starved, restricted or
 // tiny pictures prove nothing (browsers encode very small pictures in software on purpose),
 // nor does software while the link or the encoder itself holds the picture below the size asked.
 // row: one entry of videoSendSnapshot(). Returns the reason, once 'verified' when the
 // statistics show a hardware encoder, or null.
 // stepped: the ceiling guard of this sender has already lowered the picture (video-ceiling.js).
 observe(sender,row,{level=0,stepped=false}={}){
  const entry=this.senders.get(sender);if(entry?.state!=='h264'||this.forced)return null;
  const bad=entry.bad??={},previous=entry.last,frames=Number.isFinite(row?.framesEncoded)?row.framesEncoded:null,asks=row&&(Number.isFinite(row.pli)||Number.isFinite(row.fir))?(row.pli??0)+(row.fir??0):null;entry.last=row?{frames,asks}:null;
  const running=row&&level===0&&row.encodings?.every(e=>e.active!==false)!==false&&row.sourceFramesPerSecond>=5;
  if(!running||this.now()-entry.since<WATCH.graceMs){entry.bad={};return null;}
  const count=(key,on)=>{bad[key]=on?(bad[key]??0)+1:0;return bad[key]>=WATCH[key];};
  const small=!(Math.min(row.encodedWidth??0,row.encodedHeight??0)>=360&&Math.max(row.encodedWidth??0,row.encodedHeight??0)>=640),used=/h264/i.test(row.codec??'');
  const hardware=row.powerEfficient===true||row.powerEfficient!==false&&hardwareNames.test(row.encoder??'');
  // Software only counts while the encoder runs at the full size asked of it and the link does not hold it back:
  // at in-between sizes (bandwidth, e.g. 1707×960 of 2560×1440) this Chromium encodes in software for the moment
  // and is back on VideoToolbox at the full size (Mac app, 03.12.2026).
  const asked=this.wanted.get(sender)??0,full=row.qualityLimitationReason!=='bandwidth'&&Math.max(row.encodedWidth??0,row.encodedHeight??0)>=.95*asked;
  const reason=count('unused',!used)?'not-used'
   :count('software',used&&!small&&!hardware&&full)?(row.powerEfficient===false||row.encoder?'software':'unknown-encoder')
   :count('pli',asks!==null&&previous?.asks!=null&&asks-previous.asks>=WATCH.pliPerRound)?'pli'
   :count('fps',stepped&&row.qualityLimitationReason!=='bandwidth'&&Number.isFinite(row.framesPerSecond)&&row.framesPerSecond<WATCH.fpsShare*row.sourceFramesPerSecond)?'fps'
   :count('stall',row.qualityLimitationReason!=='bandwidth'&&previous?.frames!=null&&frames===previous.frames)?'stall':null;
  if(!reason){if(used&&hardware&&!entry.verified){entry.verified=true;return 'verified';}return null;}
  entry.state='fallback';entry.reason=reason;
  // No hardware after all: the answer holds for the whole device, not only for this peer.
  if(reason==='software'||reason==='unknown-encoder'||reason==='fps')this.deviceOff=true;
  return reason;
 }
}
