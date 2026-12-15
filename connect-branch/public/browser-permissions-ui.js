import {BrowserPermissions} from './browser-permissions.js';
export function mountBrowserPermissions(root){
 if(!root||window.connectDesktop)return;
 const labels={microphone:'Mikrofon',camera:'Kamera'},row=document.createElement('div');row.className='browser-permission-status';row.setAttribute('aria-label','Berechtigungen');const statuses=new Map();for(const kind of ['microphone','camera']){const status=document.createElement('span');status.setAttribute('role','status');status.textContent=labels[kind]+' …';statuses.set(kind,status);row.append(status);}root.prepend(row);
 const checker=new BrowserPermissions({allowed:kind=>{const detail={kind,allowed:true};window.dispatchEvent(new CustomEvent('connect-permission-request',{detail}));return detail.allowed;},active:kind=>{const detail={kind,active:false};window.dispatchEvent(new CustomEvent('connect-permission-check',{detail}));return detail.active;},onState(kind,value){const status=statuses.get(kind);if(!status)return;status.dataset.state=value.state;status.textContent=(value.state==='granted'?'✓ ':['denied','error'].includes(value.state)?'! ':'… ')+labels[kind];status.title=value.detail;status.setAttribute('aria-label',labels[kind]+': '+(value.detail||value.state));window.dispatchEvent(new CustomEvent('connect-permission-diagnostic',{detail:{kind,state:value.state}}));if(value.state==='granted')window.dispatchEvent(new CustomEvent('connect-permission-state',{detail:{kind,state:value.state}}));}});
 window.addEventListener('connect-request-capture-permission',event=>{
  const kind=event.detail?.kind;
  if(kind==='microphone'||kind==='camera')void checker.request(kind);
 });
 let wasHidden=!!document.hidden;const resume=(forceReturn=false)=>{if(document.hidden){wasHidden=true;return;}const returning=forceReturn||wasHidden;wasHidden=false;void checker.resume({refreshOnly:!returning});};window.addEventListener('focus',()=>resume());document.addEventListener('visibilitychange',()=>resume());window.addEventListener('pageshow',event=>{if(event.persisted)resume(true);});window.addEventListener('pagehide',event=>{if(!event.persisted)checker.dispose();});let pointerClick=false,touchClick=false,keyTarget=null;const gesture=event=>{if(!document.hidden&&event?.isTrusted!==false)void checker.gesture();};window.addEventListener('pointerdown',event=>{
  pointerClick=!['touch','pen'].includes(event.pointerType);touchClick=false;keyTarget=null;
  if(pointerClick)gesture(event);
 },{capture:true});window.addEventListener('pointerup',event=>{
  if(!['touch','pen'].includes(event.pointerType)||pointerClick||touchClick)return;
  pointerClick=true;gesture(event);
 },{capture:true});window.addEventListener('pointercancel',()=>{pointerClick=false;touchClick=false;},{capture:true});window.addEventListener('touchend',event=>{if(!pointerClick){touchClick=true;gesture(event);}},{capture:true});window.addEventListener('click',event=>{const duplicate=event.detail===0?!!keyTarget&&event.target===keyTarget:pointerClick||touchClick;pointerClick=false;touchClick=false;keyTarget=null;if(!duplicate)gesture(event);},{capture:true});window.addEventListener('keydown',event=>{if(!event.repeat){keyTarget=['Enter',' '].includes(event.key)?event.target:null;gesture(event);}},{capture:true});void checker.start();return checker;
}
