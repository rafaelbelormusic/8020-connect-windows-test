export const WEBM_RECORDING_TYPES=['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'];
export const MP4_RECORDING_TYPES=['video/mp4;codecs=avc1.424028,mp4a.40.2','video/mp4'];
export function recordingContainer(mime='video/webm'){
 const type=(mime||'video/webm').split(';')[0].trim().toLowerCase();
 if(type==='video/mp4')return {type,extension:'mp4',label:'MP4'};
 if(type==='video/webm')return {type,extension:'webm',label:'WebM'};
 throw Error('Unbekanntes Aufnahmeformat. Die Datei wurde nicht falsch umbenannt.');
}
export function chooseRecordingFormat(Recorder,{preferH264=false}={}){
 const types=preferH264?[...MP4_RECORDING_TYPES,...WEBM_RECORDING_TYPES]:[...WEBM_RECORDING_TYPES,...MP4_RECORDING_TYPES];
 const mime=types.find(type=>{try{return Recorder?.isTypeSupported?.(type)===true;}catch{return false;}});
 if(!mime)throw Error('Dieser Browser unterstützt keines der angebotenen Aufnahmeformate (WebM oder MP4).');
 return {mime,...recordingContainer(mime)};
}
export function recordingPickerType(mime){const format=recordingContainer(mime);return {description:format.label+'-Aufnahme',accept:{[format.type]:['.'+format.extension]}};}
