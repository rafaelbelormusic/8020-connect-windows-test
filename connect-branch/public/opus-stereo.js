// RFC7587 section6.1: stereo reception defaults to mono unless requested.
// Only change Opus channel preferences in active local audio sections.
export function opusStereoSdp(sdp){
 if(typeof sdp!=='string'||sdp.length>262144)throw Error('Ungültige lokale Audiobeschreibung.');
 const eol=sdp.includes('\r\n')?'\r\n':'\n',sections=[];let lines=[];
 for(const line of sdp.split(/\r?\n/)){if(line.startsWith('m=')){sections.push(lines);lines=[];}lines.push(line);}sections.push(lines);
 return sections.map(section=>{
  if(!/^m=audio\s+(?!0(?:\s|$))/.test(section[0]??''))return section;
  const payloads=section.flatMap(line=>{const match=/^a=rtpmap:(\d+)\s+opus\/48000\/2\s*$/i.exec(line);return match?[match[1]]:[];});
  for(const payload of payloads){const prefix='a=fmtp:'+payload+' ',index=section.findIndex(line=>line.startsWith(prefix)),parameters=(index<0?'':section[index].slice(prefix.length)).split(';').map(value=>value.trim()).filter(Boolean).filter(value=>!/^(?:stereo|sprop-stereo)\s*=/i.test(value));parameters.push('stereo=1','sprop-stereo=1');const line=prefix+parameters.join(';');if(index<0){const last=section.length-(section.at(-1)===''?1:0);section.splice(last,0,line);}else section[index]=line;}
  return section;
 }).flat().join(eol);
}
