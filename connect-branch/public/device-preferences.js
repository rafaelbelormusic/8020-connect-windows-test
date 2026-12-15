import {validChannelSelection} from './channel-selection.js';
const key='8020-device-preferences-v1';
export function cleanPreferences(value={}){
 const ids=items=>Array.isArray(items)?[...new Set(items.filter(id=>typeof id==='string'&&id.length<=1024))].slice(0,8):undefined;
 const inputChannels=Object.fromEntries(Object.entries(value.inputChannels&&typeof value.inputChannels==='object'?value.inputChannels:{}).filter(([id,channel])=>id.length<=1024&&channel!==null&&validChannelSelection(channel)).slice(0,8));
 const storedOutputs=Array.isArray(value.outputs)?value.outputs:undefined;
 const outputs=ids(storedOutputs?.filter(id=>id!=='__request_output__'));
 const outputChannels=Object.fromEntries(Object.entries(value.outputChannels&&typeof value.outputChannels==='object'?value.outputChannels:{}).filter(([id,channel])=>id!=='__request_output__'&&id.length<=1024&&channel!==null&&validChannelSelection(channel)).slice(0,8));
 const sources=Array.isArray(value.sources)?value.sources.filter(s=>s&&typeof s.deviceId==='string'&&s.deviceId.length<=1024).slice(0,8).map(s=>({deviceId:s.deviceId,muted:s.muted===true,gainDb:Number.isFinite(s.gainDb)?Math.max(-60,Math.min(20,s.gainDb)):0,name:typeof s.name==='string'?s.name.slice(0,64):''})):[];
 return {...(Array.isArray(value.cameras)?{cameras:ids(value.cameras)}:{}),inputChannels,...(Object.keys(outputChannels).length?{outputChannels}:{}),inputs:ids(value.inputs),outputs:!outputs?.length&&storedOutputs?.includes('__request_output__')?['default']:outputs,camera:typeof value.camera==='string'?value.camera.slice(0,1024):undefined,cameraEnabled:value.cameraEnabled!==false,microphoneEnabled:value.microphoneEnabled!==false,mode:['speech','opus'].includes(value.mode)?value.mode:'lossless',videoProfile:'auto',...(value.cameraCap1440===false?{cameraCap1440:false}:{}),sources};
}
export function readPreferences(storage,{restoring=false}={}){const fallback=()=>cleanPreferences(restoring?{inputs:[],camera:'',cameraEnabled:false,microphoneEnabled:false}:{});try{const raw=storage.getItem(key);return raw===null?fallback():cleanPreferences(JSON.parse(raw)??{});}catch{return fallback();}}
export function writePreferences(storage,value){const clean=cleanPreferences(value);try{storage.setItem(key,JSON.stringify(clean));return true;}catch{return false;}}
