// A web query or an older desktop bridge cannot opt into native device ownership.
export async function desktopNativeAudioCapability(bridge,{timeoutMs=1000}={}){
 if(!bridge||typeof bridge.capabilities!=='function')return false;
 let timer;
 try{
  const value=await Promise.race([Promise.resolve().then(()=>bridge.capabilities()),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),timeoutMs);})]);
  return value?.platform==='darwin'&&value.nativeAudioProtocol===1&&value.nativeAudioOpus===true&&value.nativeAudioReceive===true&&value.nativeAudioWorker===true;
 }catch{return false;}finally{clearTimeout(timer);}
}
