import {activityActions} from './activity-schema.js';
const ids={'enter-room':'join','leave':'leave','quick-audio-mode':'audio-mode','quick-microphone':'microphone','quick-output':'speaker','quick-camera':'camera','quick-screen':'screen','quick-people':'invite','quick-room-settings':'settings','quick-chat':'chat','quick-audio-priority':'audioPriority','record-start':'record','record-settings-toggle':'record-settings','record-download':'record-save','record-save-as':'record-save','record-file':'record-play','copy-room-link':'copy','bookmark-room':'star','add-audio':'plus','start-camera':'camera','stop-camera':'camera','screen':'screen','lock':'lock','quick-guest-lock':'controlsLocked'};
const panels=[['#quick-audio-mode-menu','audio-mode'],['#quick-microphone-menu','microphone-choice'],['#quick-output-menu','output-choice'],['#quick-camera-menu','camera-choice'],['#quick-screen-menu','screen-choice'],['#quick-invite-menu','copy']];
const sections=[['#recording-panel,#browser-recordings,#room-recording-history','recording'],['#room-chat,.chat-settings','chat'],['#host-policy,.room-settings','room'],['#device-check','audio'],['#prejoin-camera','camera'],['.screen-devices','screen'],['.video-card,[data-member]','video'],['#session-tools','toolbar'],['#entry,#room-form','entry']];
const round=v=>Number.isFinite(v)?Math.round(v*100)/100:null;
export function activityControl(event,view=globalThis){
 const node=event.target?.closest?.('button,input,select,summary,a');if(!node)return null;
 const type=String(node.type??'').toLowerCase(),tag=String(node.tagName??'').toLowerCase();if(tag==='input'&&!['checkbox','radio','range','file','button','submit'].includes(type))return null;
 let action=ids[node.id]??node.getAttribute?.('data-icon');
 for(const [selector,value]of panels)if(node.closest(selector)){action=value;break;}
 const setting=node.closest('[data-setting-key]')?.dataset?.settingKey;if(activityActions.has(setting))action=setting;
 if(!activityActions.has(action))action=type==='range'?'volume':tag==='select'?'selection':'button';
 const section=sections.find(([selector])=>node.closest(selector))?.[1]??'other',root=node.closest('#session-tools,.video-card,#device-check,#room-form,.room-settings,#recording-panel')??node.parentElement;
 const subject=node.closest('[data-member]')?.dataset?.member,source=node.closest('[data-source]')?.dataset?.source;
 const value={...(subject?{targetMember:subject}:{}),...(source?{sourceReference:source}:{}),kind:'interaction',action,phase:event.type==='click'?'intent':'change',section,disabled:node.disabled===true};
 const index=[...(root?.querySelectorAll?.('button,input,select,summary,a')??[])].indexOf(node);if(index>=0)value.index=index;
 const pressed=node.getAttribute?.('aria-pressed');if(pressed==='true'||pressed==='false')value.active=pressed==='true';
 if(type==='checkbox'||type==='radio')value.active=node.checked===true;
 if(type==='range')value.value=Number(node.value);else if(tag==='select')value.index=node.selectedIndex;
 if(event.type==='click'){const box=node.getBoundingClientRect?.();if(box)value.pointer={type:event.pointerType??(event.detail===0?'keyboard':event.sourceCapabilities?.firesTouchEvents?'touch':'mouse'),x:round(event.clientX),y:round(event.clientY),left:round(box.left),top:round(box.top),width:round(box.width),height:round(box.height),viewportWidth:view.innerWidth,viewportHeight:view.innerHeight,scale:view.visualViewport?.scale??1};}
 return value;
}
export function observeActivityControls({root=document,view=window,record,now=()=>performance.now()}){
 const recent=new WeakMap();const listen=event=>{if(event.type==='input'){if(String(event.target?.type).toLowerCase()!=='range')return;const at=now();if(at-(recent.get(event.target)??-Infinity)<200)return;recent.set(event.target,at);}const value=activityControl(event,view);if(!value)return;try{record(value);}catch{}};
 for(const type of ['click','change','input'])root.addEventListener(type,listen,true);return()=>{for(const type of ['click','change','input'])root.removeEventListener(type,listen,true);};
}
