import {defaultOutputDevice} from './output-targets.js';
const alias=id=>['default','communications',''].includes(id);
// Only merge browser aliases with a uniquely identified physical device.
// Equal bare labels alone do not identify two devices as the same hardware.
export function mobileAudioId(id,devices,kind){
 if(!alias(id))return id;
 const list=devices.filter(d=>d.kind===kind),fallback=list.find(d=>d.deviceId===id||id===''&&d.deviceId==='default'),concrete=list.filter(d=>d.deviceId&&!alias(d.deviceId));
 if(kind==='audiooutput'&&id!=='communications')return defaultOutputDevice(devices)?.deviceId??id;
 if(!fallback)return id;
 const grouped=fallback.groupId?concrete.filter(d=>d.groupId===fallback.groupId):[];
 if(grouped.length)return grouped.length===1?grouped[0].deviceId:id;
 const prefix=/^(?:default|standard|communications|kommunikation)(?:\s*[-:–—]\s*|\s+)/i,label=String(fallback.label??'').trim();
 if(!prefix.test(label))return id;
 const name=label.replace(prefix,'').trim().toLocaleLowerCase(),named=concrete.filter(d=>String(d.label??'').trim().toLocaleLowerCase()===name&&!(fallback.groupId&&d.groupId&&fallback.groupId!==d.groupId));
 return named.length===1?named[0].deviceId:id;
}
export function mobileAudioDevices(devices,kind){
 const unique=new Map();for(const device of devices.filter(d=>d.kind===kind&&d.deviceId)){const id=mobileAudioId(device.deviceId,devices,kind),actual=devices.find(d=>d.kind===kind&&d.deviceId===id)??device;if(!unique.has(id))unique.set(id,actual);}
 const rows=[...unique.values()].sort((a,b)=>String(a.label??'').localeCompare(String(b.label??''),'de',{numeric:true,sensitivity:'base'})||a.deviceId.localeCompare(b.deviceId));
 if(kind==='audiooutput'&&!unique.has(mobileAudioId('default',devices,kind)))rows.unshift({kind,deviceId:'default',label:'Systemausgabe'});
 return rows;
}
export function singleAudioChoice(previous,id,checked){return checked?previous.filter(value=>value!==id).slice(0,1):[id];}
