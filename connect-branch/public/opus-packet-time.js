// Explicit Opus packet preference; default leaves every SDP byte unchanged.
export function opusPacketTime(sdp, requested = 'default') {
 if (!['default', '10', '20'].includes(requested)) throw Error('Explicit Opus packet time required');
 if (typeof sdp !== 'string' || sdp.length > 262144) throw Error('Bounded local SDP required');
 if (requested === 'default') return sdp;
 const eol = sdp.includes('\r\n') ? '\r\n' : '\n', sections = []; let lines = [];
 for (const line of sdp.split(/\r?\n/)) { if (line.startsWith('m=')) { sections.push(lines); lines = []; } lines.push(line); } sections.push(lines);
 return sections.map(section => {
  if (!/^m=audio\s+(?!0(?:\s|$))/.test(section[0] ?? '') || !section.some(line => /^a=rtpmap:\d+ opus\/48000\/2\s*$/i.test(line))) return section;
  const value = section.filter(line => !/^a=(?:maxptime|ptime):/.test(line));
  value.splice(value.length - (value.at(-1) === '' ? 1 : 0), 0, 'a=ptime:'+requested, 'a=maxptime:'+requested);
  return value;
 }).flat().join(eol);
}
