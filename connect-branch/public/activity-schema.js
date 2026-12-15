import {cleanDiagnosticDevices,diagnosticLabel,reportedDeviceDetails,cleanDeviceClientHints} from './device-diagnostics.js';
import {audioRouteMeasurements} from './audio-routing-snapshot.js';
export const activityActions=new Set(['video-first-frame','camera-playback-repair','camera-repair','button','selection','volume','microphone','camera','speaker','screen','audioPriority','audio-mode','microphone-choice','output-choice','camera-choice','screen-choice','invite','people','record','record-settings','record-save','record-play','record-delete','settings','chat','leave','join','copy','star','attach','download','trash','check','refresh','plus','testTone','search','close','lock','control','crown','hide','eye','more','pip','fullscreen','media','speech','waiting','admitted','welcome','ended','visibility','permission','operation','connection','bug','environment','policy','sourceMix','receiveMix','receiveMute','devices','sources','screenShare','screenControl','recording','layout','waitingRoom','waitingSound','chatSound','requireMicrophone','requireCamera','requireOutput','hd','guestLock','audioMode','controlsLocked']);
const kinds=new Set(['interaction','media','session','environment','permission','error','bug']);
const phases=new Set(['intent','change','observed','failed','confirmed']);
const sections=new Set(['entry','audio','camera','screen','toolbar','video','recording','room','chat','other']);
const errors=new Set(['Error','NotAllowedError','NotFoundError','NotReadableError','OverconstrainedError','AbortError','InvalidStateError','OperationError','NetworkError','SecurityError','TimeoutError','AUDIO_INPUT_NO_FRAMES','AUDIO_MODE_CANCELLED','MEDIA_SCOPE_ENDED','SOURCE_SWITCH_CANCELLED','SOURCE_SWITCH_BUSY']);
const integer=(v,max=100000000)=>Number.isSafeInteger(v)&&v>=0&&v<=max?v:null;
const finite=(v,min=0,max=1e12)=>Number.isFinite(v)&&v>=min&&v<=max?v:null;
const choice=(v,values)=>values.includes(v)?v:null;
export function technicalEnvironment(nav={},runtime={}){
 const ua=String(nav.userAgent??'').slice(0,4096);let browser='unknown',version=null,os='unknown',osVersion=null;
 for(const [name,rx]of [['edge',/Edg(?:A|iOS)?\/(\d+)/],['chrome',/(?:Chrome|CriOS)\/(\d+)/],['firefox',/(?:Firefox|FxiOS)\/(\d+)/],['safari',/Version\/(\d+).*Safari/]]){const m=ua.match(rx);if(m){browser=name;version=+m[1];break;}}
 for(const [name,rx]of [['ios',/(?:CPU(?: iPhone)? OS|iPhone OS) (\d+)/],['android',/Android (\d+)/],['windows',/Windows NT (\d+)/],['macos',/Mac OS X (\d+)/],['linux',/Linux/]]){const m=ua.match(rx);if(m){os=name;osVersion=m[1]?+m[1]:null;break;}}
 const ipad=/iPad/.test(ua)||/Macintosh/.test(ua)&&nav.maxTouchPoints>1;if(ipad){if(os==='macos')osVersion=null;os='ios';}
 const mobile=/iPhone|iPod|Android.*Mobile/.test(ua)||nav.userAgentData?.mobile===true;
 const engine=/Firefox\/\d+/.test(ua)?'gecko':/Chrome\/\d+|Edg\//.test(ua)?'blink':/AppleWebKit\/|Safari/.test(ua)?'webkit':'unknown',electron=ua.match(/Electron\/(\d+)/);
 let supported={};try{supported=nav.mediaDevices?.getSupportedConstraints?.()??{};}catch{}
 return {...reportedDeviceDetails(nav),browser,browserMajor:integer(version,1000),os,reportedOsMajor:integer(osVersion,1000),engineFromUserAgent:engine,electronMajor:electron?integer(+electron[1],1000):null,device:ipad||/Android/.test(ua)&&!mobile?'tablet':mobile?'phone':'desktop',desktopApp:runtime.desktopApp===true,capabilities:{microphone:typeof nav.mediaDevices?.getUserMedia==='function',camera:typeof nav.mediaDevices?.getUserMedia==='function',display:typeof nav.mediaDevices?.getDisplayMedia==='function',outputSelection:runtime.outputSelection===true,echoCancellation:supported.echoCancellation===true,noiseSuppression:supported.noiseSuppression===true,autoGainControl:supported.autoGainControl===true}};
}
export function cleanEnvironment(v){if(!v||typeof v!=='object')return null;const clientHints=cleanDeviceClientHints(v.clientHints);return {...(clientHints?{clientHints}:{}),...(v.reportedModel!==undefined?{reportedModel:diagnosticLabel(v.reportedModel),browserVersion:/^[0-9.]{1,40}$/.test(v.browserVersion??'')?v.browserVersion:null,reportedOsVersion:/^[0-9.]{1,40}$/.test(v.reportedOsVersion??'')?v.reportedOsVersion:null}:{}),browser:choice(v.browser,['chrome','edge','firefox','safari','unknown']),browserMajor:integer(v.browserMajor,1000),os:choice(v.os,['ios','android','windows','macos','linux','unknown']),reportedOsMajor:integer(v.reportedOsMajor,1000),electronMajor:integer(v.electronMajor,1000),engineFromUserAgent:choice(v.engineFromUserAgent,['webkit','gecko','blink','unknown']),device:choice(v.device,['phone','tablet','desktop']),desktopApp:v.desktopApp===true,capabilities:Object.fromEntries(['microphone','camera','display','outputSelection','echoCancellation','noiseSuppression','autoGainControl'].map(k=>[k,v.capabilities?.[k]===true]))};}
export function redactBugText(value,identities=[]){let text=String(value??'').slice(0,2000).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'');for(const name of identities.filter(n=>typeof n==='string'&&n.trim().length>=3).sort((a,b)=>b.length-a.length))text=text.replace(new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi'),'[entfernt]');return text.replace(/(?:https?:\/\/|blob:|file:\/\/)[^\s<>]+/gi,'[Link entfernt]').replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi,'[E-Mail entfernt]').replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g,'[Adresse entfernt]').replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,'[Kennung entfernt]').replace(/(?:\+\d|00\d)[\d ()-]{7,}\d/g,'[Telefon entfernt]').replace(/(?:Bearer\s+|(?:password|passwort|token|ownerKey)\s*[:=]\s*)\S+/gi,'[Zugang entfernt]').trim();}
// An allowlist at both ends prevents DOM labels, IDs, names, URLs and arbitrary errors entering a report.
export function cleanActivity(v,{bug=false}={}){
 if(!v||!kinds.has(v.kind)||!activityActions.has(v.action)||!phases.has(v.phase))return null;
 const out={sequence:integer(v.sequence),atMs:finite(v.atMs),kind:v.kind,action:v.action,phase:v.phase};
 if(out.sequence===null||out.atMs===null)return null;
 if(sections.has(v.section))out.section=v.section;
 for(const key of ['index','source','reference','inputs','outputs','cameras','screens','sources','players','policyVersion','waiting','peers'])if(v[key]!==undefined)out[key]=integer(v[key],['policyVersion','reference'].includes(key)?1e8:2048);
 for(const key of ['active','disabled','recording','muted','hidden','blocked'])if(typeof v[key]==='boolean')out[key]=v[key];
 if(v.value!==undefined)out.value=finite(v.value,-120,256);
 if(v.mode!==undefined)out.mode=choice(v.mode,['speech','opus','lossless']);
 if(v.requestedMode!==undefined)out.requestedMode=choice(v.requestedMode,['speech','opus','lossless']);
 if(v.connection!==undefined)out.connection=choice(v.connection,['idle','connecting','authenticating','ready','waiting','reconnecting','ended','stopped']);
 if(v.audio!==undefined)out.audio=choice(v.audio,['running','suspended','interrupted','closed']);
 if(v.permission!==undefined)out.permission=choice(v.permission,['prompt','requesting','granted','denied','error','checked','not-determined','restricted','unknown','unsupported']);
 if(v.result!==undefined)out.result=choice(v.result,['ready','pending','requested','saved','cancelled','error','blocked','recording','limit','playing','paused','ended']);
 if(v.error!==undefined)out.error=errors.has(v.error)?v.error:'Error';
 if(v.routing)out.routing=audioRouteMeasurements(v.routing);
 if(v.deviceInventory)out.deviceInventory=cleanDiagnosticDevices(v.deviceInventory);
 if(v.environment)out.environment=cleanEnvironment(v.environment);
 if(v.pointer){const p=v.pointer;out.pointer={type:choice(p.type,['mouse','touch','pen','keyboard','unknown']),x:finite(p.x,-32768,32768),y:finite(p.y,-32768,32768),left:finite(p.left,-32768,32768),top:finite(p.top,-32768,32768),width:finite(p.width,0,32768),height:finite(p.height,0,32768),viewportWidth:finite(p.viewportWidth,0,32768),viewportHeight:finite(p.viewportHeight,0,32768),scale:finite(p.scale,.1,10)};}
 if(v.kind==='bug'){if(!bug||typeof v.text!=='string')return null;out.text=redactBugText(v.text);if(!out.text)return null;}
 return out;
}
