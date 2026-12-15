import {defaultMicrophone} from './default-microphone.js';
export function permissionSourceSelection(kind,preferences,devices){
 const type=kind==='microphone'?'audioinput':kind==='camera'?'videoinput':null;if(!type)return null;
 const available=devices.filter(device=>device.kind===type&&device.deviceId),ids=new Set(available.map(device=>device.deviceId));
 if(kind==='microphone'){
  if(preferences.microphoneEnabled===false)return null;
  const retained=(preferences.inputs??[]).filter(id=>ids.has(id));const inputs=retained.length?retained:[defaultMicrophone(available)].filter(Boolean);
  return inputs.length?{inputs}:null;
 }
 if(preferences.cameraEnabled===false)return null;
 const retained=[...new Set([preferences.camera,...(preferences.cameras??[])].filter(id=>ids.has(id)))],cameras=retained.length?retained:[available[0]?.deviceId].filter(Boolean);
 return cameras.length?{camera:cameras[0],cameras,cameraEnabled:true}:null;
}
export function permissionSourcesReady(kind,selection,current){
 const wanted=kind==='microphone'?selection.inputs:kind==='camera'?selection.cameras:null;
 if(!wanted?.length)return false;
 return wanted.every(id=>current.some(source=>source.id===id&&!source.unavailable&&source.stream?.getTracks().some(track=>track.readyState==='live'&&!track.muted)));
}
