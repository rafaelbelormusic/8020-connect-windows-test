// This controls the teaching layout. It is not an access or encryption boundary.
export function validateGuestStage(value){
 if(!value||typeof value.locked!=='boolean'||!Array.isArray(value.sources)||value.sources.length>16)throw Error('Ungültige Gästeansicht.');
 const seen=new Set();const sources=value.sources.map(source=>{if(!source||typeof source.member!=='string'||!/^[a-f0-9-]{36}$/i.test(source.member)||typeof source.source!=='string'||!/^[a-zA-Z0-9_{}.:-]{1,128}$/.test(source.source))throw Error('Ungültige Videoquelle.');const key=source.member+':'+source.source;if(seen.has(key))throw Error('Videoquelle doppelt.');seen.add(key);return {member:source.member,source:source.source};});
 if(value.locked&&!sources.length)throw Error('Bitte mindestens eine Videoquelle auswählen.');return {locked:value.locked,sources};
}
export function stageShows(stage,member,source){return !stage?.locked||stage.sources.some(entry=>entry.member===member&&entry.source===source);}
