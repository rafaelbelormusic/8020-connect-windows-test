// Isolated QA experiment: preference/SDP evidence is not proof of redundant
// packets on the wire or of improved receiver continuity. No capture changes.
const key = codec => JSON.stringify([
  String(codec.mimeType ?? '').toLowerCase(), codec.clockRate,
  codec.channels ?? 1, codec.sdpFmtpLine ?? '',
]);
const stereo48 = (codec, mime) => String(codec.mimeType).toLowerCase() === mime && codec.clockRate === 48000 && codec.channels === 2;

export function configureAudioRedundancy(pc, enabled, capabilities = kind => ({
  sender: globalThis.RTCRtpSender?.getCapabilities?.(kind),
  receiver: globalThis.RTCRtpReceiver?.getCapabilities?.(kind),
})) {
  if (!enabled) return {state: 'default'};
  return preferAudio(pc, 'audio/red', capabilities);
}

// Only our adaptive experiment uses this explicit rollback. Disabled callers
// above retain the existing browser/third-party preference list unchanged.
export function preferOrdinaryAudio(pc, capabilities = kind => ({
  sender: globalThis.RTCRtpSender?.getCapabilities?.(kind),
  receiver: globalThis.RTCRtpReceiver?.getCapabilities?.(kind),
})) {
  return preferAudio(pc, 'audio/opus', capabilities);
}
function preferAudio(pc, preferred, capabilities) {
  let codecs, transceivers;
  try {
    const {sender, receiver} = capabilities('audio') ?? {};
    const send = new Set((sender?.codecs ?? []).map(key));
    codecs = (receiver?.codecs ?? []).filter(codec => send.has(key(codec)));
    if (!codecs.some(codec => stereo48(codec, 'audio/opus')) || preferred==='audio/red'&&!codecs.some(codec => stereo48(codec, 'audio/red'))) return {state: 'unavailable'};
    transceivers = pc.getTransceivers();
  } catch { return {state: 'unavailable'}; }
  const ordered = [...codecs.filter(codec => stereo48(codec, preferred)), ...codecs.filter(codec => !stereo48(codec, preferred))];
  let applied = 0, unsupported = 0, failed = 0;
  for (const transceiver of transceivers) {
    if (transceiver.stopped || !(transceiver.sender?.track?.kind === 'audio' || transceiver.receiver?.track?.kind === 'audio')) continue;
    if (typeof transceiver.setCodecPreferences !== 'function') { unsupported++; continue; }
    // setCodecPreferences is atomic: a rejection leaves existing preferences
    // intact. Do not clear someone else's preferences with an empty retry.
    try { transceiver.setCodecPreferences(ordered); applied++; } catch { failed++; }
  }
  return {state: applied&&(failed||unsupported) ? 'partial' : failed ? 'failed' : applied ? 'applied' : unsupported ? 'unsupported' : 'pending', applied, unsupported, failed};
}

// Export codec-only evidence, never SDP credentials, addresses or peer IDs.
export function audioRedundancyDescription(sdp) {
  if (typeof sdp !== 'string' || sdp.length > 262144) return [];
  return sdp.split(/(?=^m=)/m).filter(section => section.startsWith('m=audio ')).map(section => {
    const lines = section.split(/\r?\n/), header = lines[0].trim().split(/\s+/), payloads = header.slice(3);
    const codecs = new Map(), parameters = new Map();
    for (const line of lines) {
      const codec = /^a=rtpmap:(\d+) (opus|red)\/48000\/2$/i.exec(line);
      if (codec) codecs.set(codec[1], codec[2].toLowerCase());
      const fmtp = /^a=fmtp:(\d+) (\d+(?:\/\d+)+)$/.exec(line);
      if (fmtp) parameters.set(fmtp[1], fmtp[2].split('/'));
    }
    const preferred = codecs.get(payloads[0]) ?? 'other';
    const opusRedundancyOffered = payloads.some(payload => codecs.get(payload) === 'red' && parameters.get(payload)?.every(id => payloads.includes(id) && codecs.get(id) === 'opus'));
    return {active: header[1] !== '0', preferred, opusRedundancyOffered};
  });
}

// Old iOS WebKit can trap while configuring its audio bitrate observer.
export function legacyAppleAudio(nav=globalThis.navigator){
 const ua=String(nav?.userAgent??'');
 if(!(/iPhone|iPad|iPod/i.test(ua)||/Macintosh/i.test(ua)&&nav?.maxTouchPoints>1))return false;
 const version=Number(/(?:CPU (?:iPhone )?OS|iPhone OS) (\d+)[_.]/i.exec(ua)?.[1]??/Version\/(\d+)/.exec(ua)?.[1]);
 return version>0&&version<17;
}
export function legacyAppleAudioDescription(sdp){
 if(typeof sdp!=='string'||sdp.length>262144)return sdp;
 const eol=sdp.includes('\r\n')?'\r\n':'\n';
 return sdp.split(/(?=^m=)/m).map(section=>{
  if(!section.startsWith('m=audio '))return section;
  const [header,...lines]=section.split(/\r?\n/),parts=header.split(/ +/);
  const red=new Set(lines.flatMap(line=>/^a=rtpmap:(\d+)\s+red\//i.exec(line)?.[1]??[]));
  if(!lines.some(line=>/^a=rtpmap:\d+\s+opus\//i.test(line)))return section;
  const head=[...parts.slice(0,3),...parts.slice(3).filter(id=>!red.has(id))].join(' ');
  return [head,...lines.filter(line=>!red.has(/^a=(?:rtpmap|fmtp|rtcp-fb):(\d+)(?:\s|$)/i.exec(line)?.[1])
   &&!/^a=extmap:\d+(?:\/\w+)?\s+\S*transport-wide-cc/i.test(line)
   &&!/^a=rtcp-fb:(?:\d+|\*)\s+transport-cc(?:\s|$)/i.test(line)
   &&!/^a=(?:max)?ptime:/i.test(line))].join(eol);
 }).join('');
}
