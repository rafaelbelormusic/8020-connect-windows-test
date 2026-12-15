// A browser can leave enumerateDevices pending indefinitely; never treat a
// timeout as an empty device list because that would overwrite user choices.
export async function enumerateWithRetry(media,{timeoutMs=4000,onLate,fallback}={}){
 let lastError;
 for(let attempt=0;attempt<2;attempt++){
  let timer,lateEligible=false,timedOut=false;
  const request=Promise.resolve().then(()=>media.enumerateDevices()).then(value=>{if(lateEligible&&typeof onLate==='function')queueMicrotask(()=>onLate(value));return value;});
  try{
   return await Promise.race([
    request,
    new Promise((_,reject)=>{timer=setTimeout(()=>{timedOut=true;reject(Object.assign(Error('Geräteabfrage antwortet nicht.'),{code:'DEVICE_ENUMERATION_TIMEOUT'}));},timeoutMs);})
   ]);
  }catch(error){lastError=error;lateEligible=attempt===1&&timedOut;}
  finally{clearTimeout(timer);}
 }
 if(lastError?.code==='DEVICE_ENUMERATION_TIMEOUT'&&typeof fallback==='function')return fallback(lastError);
 throw lastError;
}

// A browser camera/device scan can stall while the independently permissioned
// desktop CoreAudio catalog still works. Only a fresh native read may add inputs;
// retained camera/output choices are preserved, never invented from native IDs.
export async function nativeDeviceFallback(inputs,retained,error){
 if(!inputs?.supported)throw error;
 const devices=await inputs.devices(retained.filter(device=>device.kind!=='audioinput'));
 if(!devices.some(device=>device.kind==='audioinput'&&inputs.handles(device.deviceId)))throw error;
 return devices;
}
