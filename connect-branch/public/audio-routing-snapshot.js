import {browserProcessingRepair} from './audio-capture-policy.js';
import {diagnosticLabel} from './device-diagnostics.js';
import {deviceClass} from './device-class.js';
// Diagnostic hardware labels are requested. Never copy opaque IDs, room data or media.
const integer=(value,max=64)=>Number.isInteger(value)&&value>=0&&value<=max?value:null;
const flag=value=>typeof value==='boolean'?value:null;
const echoSetting=value=>['all','remote-only'].includes(value)?value:flag(value);
const bounded=(value,min,max)=>Number.isFinite(value)&&value>=min&&value<=max?value:null;
function browserRepairMeasurements(value){if(!value||!['pending','applied','unconfirmed','failed','timeout','ended','reopened'].includes(value.outcome))return undefined;return{attempts:integer(value.attempts,1000000),outcome:value.outcome};}
function outputClockMeasurements(value){
 if(!value||typeof value!=='object')return undefined;
 const baseMs=bounded(value.baseMs,0,5000),outputMs=bounded(value.outputMs,0,5000);
 return baseMs===null&&outputMs===null?undefined:{baseMs,outputMs};
}
export function autoLevelMeasurements(value){if(!value||typeof value!=='object')return undefined;return{requested:flag(value.requested),enabled:flag(value.enabled),routed:flag(value.routed),active:flag(value.active),gainDb:bounded(value.gainDb,-24.001,12.001),lufs:bounded(value.lufs,-200,100),targetLufs:bounded(value.targetLufs,-36,-14),lookaheadFrames:integer(value.lookaheadFrames,384000),...(value.error==='AUTO_LEVELER_UNAVAILABLE'?{error:value.error}:{})};}
export function ownEchoMeasurements(value){
 if(!value||typeof value!=='object')return undefined;
 const prePeak=bounded(value.prePeak,0,100),preSat=integer(value.preSat,Number.MAX_SAFE_INTEGER),postPeak=bounded(value.postPeak,0,100),postOver=integer(value.postOver,Number.MAX_SAFE_INTEGER);
 return{requested:flag(value.requested),enabled:flag(value.enabled),channels:integer(value.channels),sampleRate:bounded(value.sampleRate,8000,384000),latencyFrames:integer(value.latencyFrames,384000),latencyNominal:flag(value.latencyNominal),configuration:integer(value.configuration,255),frames:integer(value.frames,Number.MAX_SAFE_INTEGER),...(prePeak!==null?{prePeak}:{}),...(preSat!==null?{preSat}:{}),...(postPeak!==null?{postPeak}:{}),...(postOver!==null?{postOver}:{}),...(value.error&&['OWN_ECHO_FAILED','OWN_ECHO_UNAVAILABLE','OWN_ECHO_PROCESSING','OWN_ECHO_QUANTUM'].includes(value.error)?{error:value.error}:{}),filters:(Array.isArray(value.filters)?value.filters:[]).slice(0,8).map(filter=>({delayMs:bounded(filter.delayMs,0,2000),erleDb:bounded(filter.erleDb,-200,200),erlDb:bounded(filter.erlDb,-200,200),referenceDropped:integer(filter.referenceDropped,Number.MAX_SAFE_INTEGER),referenceShort:integer(filter.referenceShort,Number.MAX_SAFE_INTEGER),nonFiniteSamples:integer(filter.nonFiniteSamples,Number.MAX_SAFE_INTEGER),errors:integer(filter.errors,Number.MAX_SAFE_INTEGER)}))};
}
export function audioRouteMeasurements(value={}){
 const outputClock=outputClockMeasurements(value.outputClock);
 return{...(outputClock?{outputClock}:{}),mode:['lossless','speech','filtered','opus'].includes(value.mode)?value.mode:null,requested:integer(value.requested,8),targets:integer(value.targets,8),ready:integer(value.ready,8),aliases:integer(value.aliases,16),missing:integer(value.missing,8),errors:integer(value.errors,8),fallback:flag(value.fallback),muted:flag(value.muted),...(value.outputs?{outputs:value.outputs.slice(0,8).map(output=>({label:diagnosticLabel(output.label),ready:flag(output.ready)}))}:{}),inputs:(Array.isArray(value.inputs)?value.inputs:[]).slice(0,8).map(input=>({...((input.label!==undefined)?{label:diagnosticLabel(input.label)}:{}),...(['bluetooth','virtual','usb','internal','system'].includes(input.kind)?{kind:input.kind}:{}),channels:integer(input.channels),...(browserRepairMeasurements(input.browserProcessingRepair)?{browserProcessingRepair:browserRepairMeasurements(input.browserProcessingRepair)}:{}),echoCancellation:echoSetting(input.echoCancellation),...(input.voiceIsolation!==undefined?{voiceIsolation:flag(input.voiceIsolation)}:{}),noiseSuppression:flag(input.noiseSuppression),autoGainControl:flag(input.autoGainControl),...(input.autoLeveler?{autoLeveler:autoLevelMeasurements(input.autoLeveler)}:{}),...(input.ownEcho?{ownEcho:ownEchoMeasurements(input.ownEcho)}:{})}))};
}
export function audioRoutingSnapshot(audio,sources=[],mode){
 let plan;try{plan=audio.outputPlan();}catch{plan={ids:[],aliases:new Map(),missing:[]};}
 const inputs=sources.slice(0,8).map(source=>{let settings={};try{settings=source.stream?.getAudioTracks?.()[0]?.getSettings?.()??{};}catch{}return{label:diagnosticLabel(source.stream?.getAudioTracks?.()[0]?.label??source.name),kind:deviceClass(source.stream?.getAudioTracks?.()[0]?.label),...(browserProcessingRepair(source.stream?.getAudioTracks?.()[0])?{browserProcessingRepair:browserProcessingRepair(source.stream?.getAudioTracks?.()[0])}:{}),channels:settings.channelCount,echoCancellation:settings.echoCancellation,...(settings.voiceIsolation!==undefined?{voiceIsolation:settings.voiceIsolation}:{}),noiseSuppression:settings.noiseSuppression,autoGainControl:settings.autoGainControl,...(source.graph?.autoLeveler?{autoLeveler:source.graph.autoLeveler}:{}),...(source.graph?.echoFilter?{ownEcho:source.graph.echoFilter}:{})};});
 const outputs=(plan.ids??[]).map(id=>({label:audio.outputCatalog?.find(d=>d.deviceId===(id||'default'))?.label??null,ready:audio.hasOutput?.(id||'default')===true}));
 return audioRouteMeasurements({mode,outputs,outputClock:{baseMs:audio.context?.baseLatency*1000,outputMs:audio.context?.outputLatency*1000},requested:1+(audio.extraOutputDevices?.length??0),targets:plan.ids?.length,ready:plan.ids?.filter(id=>audio.hasOutput?.(id||'default')).length,aliases:plan.aliases?.size,missing:plan.missing?.length,errors:audio.outputErrors?.size,fallback:plan.fallback,muted:audio.outputMuted===true,inputs});
}
