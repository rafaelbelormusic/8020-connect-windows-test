// Browser sync: when the host shares the browser, the guest hears it late and
// plays along; the guest's playing reaches the host one more trip later. Delay
// the host's own browser sound and picture by that round trip so both line up.
// The jitter buffer counters are cumulative since the call started (including
// the high start-up fill); use the change since the previous sample instead.
// path (optional) describes this side's own audio path for the peer, per audio mode (see audioPathMs):
//  sendMs: capture graph + packet framing (+ echo stage) of what we send; default 25 (Opus assumption)
//  receiveMs: our receive buffer when it is not Opus (HD playout reserve); default: jitter buffer + playout from the stats
export function syncDelayFromStats(reports,{baseLatency=.01,outputLatency=.01,previous=null,parts=null,remote=null,path=null,receiveTrack=null,now=()=>Date.now()}={}){
 let rtt=null,jitterBuffer=null,preferredJitterBuffer=null,playout=null,sentFrame=null,selectedPairId=null;
 const pairs=[],targetMid=receiveTrack?.mid??path?.receiveMid??null,targetTrackId=receiveTrack?.trackId??path?.receiveTrackId??null;
 for(const r of reports){
  if(r.type==='transport'&&r.selectedCandidatePairId)selectedPairId=r.selectedCandidatePairId;
  if(r.type==='candidate-pair')pairs.push(r);
  if(r.type==='inbound-rtp'&&r.kind==='audio'&&r.jitterBufferEmittedCount>0&&Number.isFinite(r.jitterBufferDelay)){
   const before=previous?.get(r.id),emitted=r.jitterBufferEmittedCount-(before?.emitted??0),delay=r.jitterBufferDelay-(before?.delay??0);
   previous?.set(r.id,{emitted:r.jitterBufferEmittedCount,delay:r.jitterBufferDelay});
   // With a counter map, the first sample only sets the baseline: its average
   // still contains the high start-up fill.
   if((!previous||before)&&emitted>0&&delay>=0){
    const value=delay/emitted*1000;
    jitterBuffer=Math.max(jitterBuffer??0,value);
    if((targetMid!=null&&r.mid!=null&&String(r.mid)===String(targetMid))||(targetTrackId&&r.trackIdentifier===targetTrackId))preferredJitterBuffer=value;
   }
  }
  // The Opus frame we really send: time per outbound audio packet since the previous sample (the
  // packet time asked for in the description is not always in force yet; measured 57-72 packets/s with ptime 10).
  if(r.type==='outbound-rtp'&&r.kind==='audio'&&Number.isFinite(r.packetsSent)&&Number.isFinite(r.timestamp)){
   const key='out:'+r.id,before=previous?.get(key),packets=r.packetsSent-(before?.packets??0),ms=r.timestamp-(before?.at??0);
   previous?.set(key,{packets:r.packetsSent,at:r.timestamp});
   if(before&&packets>=10&&ms>0&&ms/packets>=2.5&&ms/packets<=120)sentFrame=ms/packets;
  }
  // Audio playout pipeline after the jitter buffer (measured ~19 ms in Chromium).
  if(r.type==='media-playout'&&r.kind==='audio'&&Number.isFinite(r.totalPlayoutDelay)&&r.totalSamplesCount>0){
   const key='playout:'+r.id,before=previous?.get(key),samples=r.totalSamplesCount-(before?.samples??0),delay=r.totalPlayoutDelay-(before?.delay??0);
   previous?.set(key,{samples:r.totalSamplesCount,delay:r.totalPlayoutDelay});
   if((!previous||before)&&samples>0&&delay>=0)playout=Math.max(playout??0,delay/samples*1000);
  }
 }
 // Use the transport's active selectedCandidatePairId so stale nominated backup pairs never distort RTT.
 const activePair=(selectedPairId&&pairs.find(p=>p.id===selectedPairId&&Number.isFinite(p.currentRoundTripTime)))
  ||pairs.find(p=>p.state==='succeeded'&&p.selected&&Number.isFinite(p.currentRoundTripTime))
  ||pairs.find(p=>p.state==='succeeded'&&p.nominated&&Number.isFinite(p.currentRoundTripTime));
 if(activePair)rtt=activePair.currentRoundTripTime*1000;
 if(preferredJitterBuffer!==null)jitterBuffer=preferredJitterBuffer;
 const output=(baseLatency+outputLatency)*1000,hdReceive=finiteMs(path?.receiveMs),local=hdReceive??(jitterBuffer??20)+(playout??19),ownSend=path&&path.mode!=='lossless'?opusSendMs(sentFrame??path.opusFrameMs)+(path.echoMs??0):finiteMs(path?.sendMs)??25;
 // An HD receive side reports its playout reserve in place of the jitter buffer, so peers on
 // older versions still add the right amount.
 if(parts){parts.opusFrameMs=sentFrame===null?null:Math.round(sentFrame*10)/10;parts.jitterBufferMs=hdReceive!==null?Math.round(hdReceive):jitterBuffer===null?null:Math.round(jitterBuffer);parts.outputMs=Math.round(output);parts.playoutMs=hdReceive!==null?0:playout===null?null:Math.round(playout);parts.sendMs=Math.round(ownSend*10)/10;parts.mode=path?.mode??null;}
 if(rtt===null)return null;
 // Network both ways + our receive side (buffer, playout) + the guest's receive
 // side including its output (reported, else assumed equal to ours). Our own
 // output is left out: the delayed browser passes through it as well.
 // + capture and packet framing on both sides: 25 ms each for Opus (20 ms frames), less for
 // HD packets, more with the speech filter's echo stage; each side reports its own share.
 // The guest's microphone latency (reported when its browser knows it) replaces the 5 ms assumed
 // inside the 25 ms capture share (28.11.2026: a student arrived slightly late with guest sync).
 const farInput=Number.isFinite(remote?.inputMs)&&now()-remote.at<=10000?Math.max(0,remote.inputMs-5):0;
 const fresh=remote&&now()-remote.at<=10000,farSend=fresh?finiteMs(remote.sendMs)??25:25;
 const far=remoteReceiveMs(remote),total=Math.round(rtt+local+(far??local+output)+ownSend+farSend+farInput);
 if(parts){parts.remoteSendMs=Math.round(farSend*10)/10;parts.remoteInputUsedMs=Math.round(farInput);parts.rttMs=Math.round(rtt);parts.remoteMs=far===null?null:Math.round(far);parts.remoteOutputMs=far===null?null:remote.outputMs;parts.remoteInputMs=Number.isFinite(remote?.inputMs)?remote.inputMs:null;}
 return total;
}
// What one side reports about its own receive path, for the other side's sync.
export function readSyncReceive(value,now=Date.now()){
 const ok=v=>Number.isFinite(v)&&v>=0&&v<=1000;
 if(!value||value.type!=='sync-receive-v1'||!ok(value.outputMs))return null;
 return{jitterBufferMs:ok(value.jitterBufferMs)?value.jitterBufferMs:null,playoutMs:ok(value.playoutMs)?value.playoutMs:null,outputMs:value.outputMs,inputMs:ok(value.inputMs)?value.inputMs:null,sendMs:ok(value.sendMs)?value.sendMs:null,at:now};
}
export function remoteReceiveMs(remote,now=Date.now()){
 if(!remote||now-remote.at>10000)return null;
 return(remote.jitterBufferMs??20)+(remote.playoutMs??19)+remote.outputMs;
}
const counters=new WeakMap();
const finiteMs=v=>Number.isFinite(v)&&v>=0&&v<=1000?v:null;
// This side's share of the audio path per mode, from the app's own state (latency harness 3.12.2026):
//  Opus: capture graph 1 ms + on average half the Opus frame in use + 2.5 ms CELT look-ahead; the frame is
//   taken from the outbound packet rate where known, else from a=ptime. Receive from the WebRTC stats
//   (jitter buffer + playout). Measured beyond network, jitter buffer and playout per round trip:
//   4.8-14.3 ms with 10 ms frames (runs 47208902132, 47210871070), 20.8-44.8 ms with 20 ms frames (runs
//   47208915040, 47210883616); model 17 / 27 ms. Without a known frame the former 25 ms assumption stays.
//  Speech filter: Opus plus the own echo stage in the capture graph: its reported latency frames, or the
//   classic canceller's 910 frames at 48 kHz (19 ms) where it reports none (44.1 kHz: measured 19.7 ms).
//  HD: a packet waits on average half its length to fill and half its length in the receive queue on top
//   of the playout reserve in use; capture and output graph about 1 ms each.
const CLASSIC_ECHO_MS=910/48000*1000;
export function opusSendMs(frameMs){return Number.isFinite(frameMs)&&frameMs>=2.5&&frameMs<=120?1+frameMs/2+2.5:25;}
export function audioPathMs({send='opus',receive='opus',packetMs=null,receivePacketMs=packetMs,reserveMs=null,opusFrameMs=null,echo=false,echoFrames=0,echoRate=0}={}){
 const echoMs=!echo||send!=='speech'?0:echoFrames>0&&echoRate>0?echoFrames/echoRate*1000:CLASSIC_ECHO_MS,hd=send==='lossless'&&finiteMs(packetMs)!==null;
 const frame=Number.isFinite(opusFrameMs)&&opusFrameMs>=2.5&&opusFrameMs<=120?opusFrameMs:null;
 const receiveMs=receive==='lossless'&&finiteMs(receivePacketMs)!==null&&finiteMs(reserveMs)!==null?reserveMs+receivePacketMs/2:null;
 return{mode:hd?'lossless':send==='speech'?'speech':'opus',sendMs:hd?packetMs/2+2:opusSendMs(frame)+echoMs,receiveMs,echoMs,opusFrameMs:frame};
}
export async function measureSyncDelay(peers,context,report=null,{send=null,inputMs=()=>null,path=()=>null,receiveTrack=()=>null,stats=null}={}){
 let worst=null;
 for(const peer of peers){
  if(!peer?.pc||peer.pc.connectionState!=='connected')continue;
  let reports;try{const raw=typeof stats==='function'?await stats(peer):await peer.pc.getStats();reports=[...raw.values()];}catch{continue;}
  if(!counters.has(peer))counters.set(peer,new Map());
  let own=null;try{own=path(peer);}catch{}
  let target=null;try{target=receiveTrack(peer);}catch{}
  const parts={},value=syncDelayFromStats(reports,{baseLatency:context?.baseLatency??.01,outputLatency:context?.outputLatency??.01,previous:counters.get(peer),parts,remote:peer.syncRemote,path:own,receiveTrack:target});
  try{const input=inputMs();send?.(peer,{type:'sync-receive-v1',jitterBufferMs:parts.jitterBufferMs,playoutMs:parts.playoutMs,outputMs:parts.outputMs,sendMs:parts.sendMs,...(Number.isFinite(input)?{inputMs:Math.round(input)}:{})});}catch{}
  if(value!==null){if(value>(worst??-1)&&report)Object.assign(report,parts,{totalMs:value});worst=Math.max(worst??0,value);}
 }
 return worst===null?null:Math.max(0,Math.min(800,worst));
}
// Only follow real changes; tiny steps would make the delayed sound waver.
export function nextSyncDelay(current,measured,{threshold=12}={}){
 if(measured===null)return current;
 return Math.abs(measured-current)>=threshold?measured:current;
}
