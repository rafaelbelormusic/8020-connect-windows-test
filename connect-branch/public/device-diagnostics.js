// Hardware labels are explicitly requested for diagnosis; never attach opaque IDs.
export const diagnosticLabel=value=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,'').slice(0,256):null;
export function diagnosticDevices(devices=[],selected={}){return devices.filter(d=>['audioinput','audiooutput','videoinput'].includes(d.kind)).slice(0,64).map(d=>({kind:d.kind,label:diagnosticLabel(d.label),selected:(selected[d.kind]??[]).includes(d.deviceId)}));}
export function cleanDiagnosticDevices(value){return(Array.isArray(value)?value:[]).slice(0,64).filter(d=>['audioinput','audiooutput','videoinput'].includes(d?.kind)).map(d=>({kind:d.kind,label:diagnosticLabel(d.label),selected:d.selected===true}));}
export function reportedDeviceDetails(nav={}){const ua=String(nav.userAgent??'').slice(0,4096),android=ua.match(/Android [^;\)]+;\s*(?:[a-z]{2}(?:[-_][A-Za-z]+)?;\s*)?([^;\)]+?)(?: Build\/[^\)]*)?\)/),ios=ua.match(/\b(iPhone|iPad|iPod)\b/),browser=ua.match(/(?:Edg(?:A|iOS)?|Chrome|CriOS|Firefox|FxiOS|Version)\/([\d.]+)/),os=ua.match(/(?:Android |(?:CPU(?: iPhone)? OS|iPhone OS) |Windows NT |Mac OS X )([\d_.]+)/);return{reportedModel:diagnosticLabel(android?.[1]??ios?.[1]??null),browserVersion:browser?.[1]??null,reportedOsVersion:os?.[1]?.replaceAll('_','.')??null};}

// Read only diagnostic model/platform/full-browser-version hints; never IDs or media.
const hintVersion=value=>typeof value==='string'&&value.length<=40&&/^\d+(?:\.\d+){0,3}$/.test(value)?value:null;
const hintBrands=['Google Chrome','Chromium','Microsoft Edge'];
export function cleanDeviceClientHints(value){
 if(!value||typeof value!=='object')return null;const result={},model=diagnosticLabel(value.model)?.trim();
 if(model)result.model=model;
 if(['Android','iOS','macOS','Windows','Linux','Chrome OS','Fuchsia'].includes(value.platform))result.platform=value.platform;
 const platformVersion=hintVersion(value.platformVersion);if(platformVersion)result.platformVersion=platformVersion;
 if(hintBrands.includes(value.browserBrand)&&hintVersion(value.browserVersion)){result.browserBrand=value.browserBrand;result.browserVersion=value.browserVersion;}
 return Object.keys(result).length?result:null;
}
export async function readDeviceClientHints(data,environment,{milliseconds=1500,schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id)}={}){
 if(typeof data?.getHighEntropyValues!=='function')return null;let timer;
 try{
  const value=await Promise.race([Promise.resolve().then(()=>data.getHighEntropyValues(['model','platformVersion','fullVersionList'])),new Promise(resolve=>{timer=schedule(()=>resolve(null),milliseconds);})]);
  if(!value||typeof value!=='object')return null;
  const brands=Array.isArray(value.fullVersionList)?value.fullVersionList.slice(0,16):[],wanted=environment.browser==='edge'?'Microsoft Edge':environment.browser==='chrome'?'Google Chrome':null;
  const exact=brands.find(item=>item?.brand===wanted&&hintVersion(item.version)),chromium=environment.browser==='chrome'&&brands.find(item=>item?.brand==='Chromium'&&hintVersion(item.version)&&Number(item.version.split('.')[0])===environment.browserMajor),browser=exact||chromium;
  return cleanDeviceClientHints({...value,browserBrand:browser?.brand,browserVersion:browser?.version});
 }catch{return null;}finally{if(timer!==undefined)cancel(timer);}
}
