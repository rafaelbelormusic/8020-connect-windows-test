// Local QA export: only measurements already rendered in the diagnostics panel.
// No URL, room owner key, SDP, candidate address, device label or PCM payload.
import {videoSendMeasurements} from './video-stats.js';
import {nativeAudioMetrics} from './native-audio-metrics.js';
import {nativeTransportMeasurements} from './native-transport-diagnostics.js';
export function audioDiagnosticReport(document,at=new Date().toISOString()){
 const read=(node,key)=>{const raw=node?.dataset?.[key];if(!raw)return null;try{return JSON.parse(raw);}catch{return null;}};
 const rows=[...document.querySelectorAll('#peer-metrics > p')];
 return {version:1,at,scope:'Local packet metadata. Match source/revision/sequence/frame across endpoints; timestamps are local, not acoustic latency.',capture:read(document.getElementById('metrics'),'captureSnapshot'),nativeCapture:nativeAudioMetrics(read(document.getElementById('metrics'),'nativeCapture')),nativeTransport:nativeTransportMeasurements(read(document.getElementById('metrics'),'nativeTransport')),peers:rows.map((row,index)=>({slot:index,videoSend:videoSendMeasurements(read(row.querySelector('[data-video-send]'),'videoSend')),send:read(row.querySelector('[data-pcm-send]'),'pcmSend'),receive:read(row.querySelector('[data-pcm-receive]'),'pcmReceive'),playout:read(row,'playoutSnapshot')}))};
}
