import{nativeDeviceIdentityLabel}from'./native-audio-input.js';
import{validChannelSelection}from'./channel-selection.js';
// A prejoin choice may be known before the call mixer has its device catalog.
// Resolve that exact choice freshly, without substituting a default device.
export async function resolveNativeOutputPlan(audio,nativeCatalog,enumerate){
 const selected=audio.outputDevice,explicit=selected&&selected!=='default'&&!audio.extraOutputDevices.length;
 let catalog=audio.outputCatalog??[];
 if(explicit&&!catalog.some(device=>device.deviceId===selected)){
  try{catalog=await enumerate();}catch{return null;}
 }
 const ids=explicit&&selected===audio.outputDevice&&!audio.extraOutputDevices.length?[selected]:audio.outputPlan().ids;
 return nativeOutputForPlan({ids,catalog,channels:audio.outputChannels??{}},nativeCatalog);
}
// Browser sink IDs are not CoreAudio UIDs. Match only an unambiguous current
// device, then let the desktop broker freshly resolve its opaque native ID.
export function nativeOutputForPlan({ids=[],catalog=[],channels={}}={},nativeCatalog=[]){
 if(ids.length!==1||typeof ids[0]!=='string')return null;
 const id=ids[0]||'default',selection=channels[id]??null;let matches;
 if(id==='default')matches=nativeCatalog.filter(d=>d.isDefault===true);
 else{
  const browser=catalog.filter(d=>d.kind==='audiooutput'&&d.deviceId===id);if(browser.length!==1)return null;
  const name=browser[0].label;if(!name)return null;
  matches=nativeCatalog.filter(d=>d.name===name);if(!matches.length)matches=nativeCatalog.filter(d=>nativeDeviceIdentityLabel(d.name)===nativeDeviceIdentityLabel(name));
 }
 if(matches.length!==1)return null;const device=matches[0];
 if(!/^coreaudio-output:[a-f0-9]{64}$/.test(device.id??'')||device.sampleRate!==48000||!Number.isInteger(device.channels)||device.channels<1||device.channels>256||!validChannelSelection(selection,device.channels))return null;
 return{id:device.id,name:device.name,channels:device.channels,selection};
}
