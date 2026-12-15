// Own only the senders for processed source outputs. Read live desired state
// after every asynchronous replacement so a late update cannot restore a source.
// Keep the negotiated MediaStream identity across graph/device replacements.
// replaceTrack changes audio, but does not make receivers join a new stream ID.
// Jam/Blitz: when the processing graph would not change the signal (Opus music,
// no leveler, 0 dB, no echo filter, no channel selection), send the captured
// microphone track itself. Measured in qa/jam-lab: the WebAudio round trip costs
// tens of milliseconds; the raw track adds none. Mute still applies because it
// disables this very track.
// Channels 1+2 of a multi-channel interface can come straight from the device:
// a separate 2-channel capture of the same input carries exactly that pair.
export const firstPairSelection=channel=>channel==='stereo:0';
export const pairTrack=source=>{const t=source?.directPairStream?.getAudioTracks?.()[0];return t&&t.readyState!=='ended'?t:null;};
// Everything except the channel pair that decides whether the graph is a no-op.
// directSendReasons lists every failing condition (empty = the raw track goes out); the route log uses it.
export function directSendBaseReasons(source,{blitz,mode,autoLevel}){
 const why=[];if(!blitz)why.push('blitz-aus');if(mode!=='opus'&&mode!=='speech')why.push('modus-'+mode);if(autoLevel)why.push('pegelautomatik');
 if(source?.synthetic)why.push('synthetisch');if(source?.program)why.push('programm');if(source?.unavailable)why.push('nicht-verfuegbar');if(source?.muted)why.push('stumm');
 if(Number(source?.gainDb??0)!==0)why.push('pegel-nicht-0db');
 const graph=source?.graph;if(!graph)why.push('kein-graph');else if(graph.echoFilter?.enabled||graph.echoFilter?.requested)why.push('echofilter');
 return why;
}
export const directSendBase=(source,options)=>directSendBaseReasons(source,options).length===0;
// A native input (Mac app) already delivers exactly the selected channels: format.channels is 2 for a
// stereo pair and 1 for a mono channel (native-audio-input.js). Its own track is then the selection.
// Before 6.12.2026 such an input with a channel selection (the native capture always sets one) never
// went out directly: the direct pair capture is skipped for native inputs, so pairTrack stayed empty.
// Scope (measured 10.12. in the Mac app): browser guests normally play the native Opus stream (native-opus-sender.js,
// 49-66 ms one way); this track is what they hear only when that way is missing or failed (median 196 -> 168 ms).
export function nativeSelectionTrack(source,native){
 const channel=source?.graph?.channel,want=typeof channel==='string'?2:Number.isInteger(channel)?1:null;
 if(!native||want===null||native.format?.channels!==want)return null;
 const track=source.stream?.getAudioTracks?.()[0];return track&&track.readyState!=='ended'?track:null;
}
export function directSendReasons(source,options={}){
 const why=directSendBaseReasons(source,options);if(why.length)return why;
 const channel=source.graph.channel;
 if(channel!==null&&channel!==undefined){
  if(nativeSelectionTrack(source,options.native))return why;
  if(!firstPairSelection(channel))return['kanalwahl-'+channel];
  return pairTrack(source)?why:[options.native?'nativ-ohne-paar':'paar-fehlt'];
 }
 const track=source.stream?.getAudioTracks?.()[0];if(!track||track.readyState==='ended')return['keine-spur'];
 const channels=track.getSettings?.().channelCount??2;return channels<=2?why:['kanaele-'+channels];
}
export const directSendEligible=(source,options)=>directSendReasons(source,options).length===0;
export function updateSpeechStream(source,createStream=()=>new MediaStream(),direct=false){
 const pair=direct&&firstPairSelection(source.graph?.channel)?pairTrack(source):null,tracks=pair?[pair]:direct?source.stream.getAudioTracks():source.graph.voice.stream.getAudioTracks();source.directSend=!!direct;if(!tracks.length)throw new Error('Sprachausgabe enthält keine Audiospur.');
 const stream=source.speechStream??createStream();
 for(const track of stream.getAudioTracks())if(!tracks.includes(track))stream.removeTrack(track);
 for(const track of tracks)if(!stream.getAudioTracks().includes(track))stream.addTrack(track);
 source.speechStream=stream;source.owned.observe(stream);return stream;
}
export class SpeechSources {
  constructor(pc,desired){this.pc=pc;this.desired=desired;this.senders=new Map();this.revision=0;this.closed=false;this.chain=Promise.resolve();}
  sync(){
    this.revision++;
    this.chain=this.chain.catch(()=>{}).then(()=>this.reconcile());
    return this.chain;
  }
  remove(id){const entry=this.senders.get(id);if(!entry)return;this.senders.delete(id);if(this.pc.signalingState!=='closed')this.pc.removeTrack(entry.sender);}
  async reconcile(){
    while(!this.closed&&this.pc.signalingState!=='closed'){
      const revision=this.revision,desired=new Map(this.desired().map(({id,stream})=>{
        const track=stream.getAudioTracks()[0];if(!track)throw new Error('Sprachausgabe enthält keine Audiospur.');
        return[id,{stream,track}];
      }));
      for(const id of [...this.senders.keys()])if(!desired.has(id))this.remove(id);
      for(const [id,{stream,track}]of desired){
        if(this.closed||revision!==this.revision)break;
        const previous=this.senders.get(id);
        if(!previous)this.senders.set(id,{sender:this.pc.addTrack(track,stream),track});
        else if(previous.track!==track){
          try{await previous.sender.replaceTrack(track);previous.track=track;}
          catch(error){this.remove(id);if(this.closed||this.pc.signalingState==='closed')return;throw error;}
          if(this.closed){if(this.pc.signalingState!=='closed')this.pc.removeTrack(previous.sender);return;}
        }
      }
      if(revision===this.revision)return;
    }
  }
  close(){this.closed=true;this.revision++;for(const id of [...this.senders.keys()])this.remove(id);}
}
