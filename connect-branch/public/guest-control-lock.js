import {controlLockAllows} from './room-policy.js';
import {setControlIcon} from './control-icons.js';
// Freeze interaction only. No capture, stream, recording or permission is revoked.
export function mountGuestControlLock({root,toolbar,recording,session,policy,setup=()=>false,save,changed=()=>{},onError=()=>{},document:doc=document}){
 const button=doc.createElement('button');button.type='button';button.id='quick-guest-lock';button.className='secondary icon-control';recording.after(button);let busy=false;const original=new Map();
 const locked=()=>session()?.role==='guest'&&policy.state.controlsLocked===true;
 const featureIds={'quick-chat':'chat','leave':'leave','permissions':'permissions','record-start':'recording','record-settings-toggle':'recording','quick-audio-mode':'audioMode','quick-output':'receiveMute','quick-camera':'camera','quick-screen':'screenShare','quick-microphone':'microphone'};
 const exception=node=>{
  if(node?.closest?.('#stop-control'))return true;
  if(setup()){
   for(let current=node;current;current=current.parentNode)if(current.dataset?.lockDeviceSetup==='true')return true;
  }
  for(let current=node;current;current=current.parentNode){
   if(current.id==='stop-control')return true;
   if(current.dataset?.lockVideoMenu==='true')return controlLockAllows(policy.state,'presentation')||controlLockAllows(policy.state,'layout');
   const keys=(current.dataset?.guestFeature||current.dataset?.lockFeature||featureIds[current.id]||'').split(' ').filter(Boolean);
   if(keys.length)return keys.every(key=>controlLockAllows(policy.state,key));
  }
  return false;
 };
 const exceptionDock=doc.createElement('nav');exceptionDock.className='guest-lock-exceptions';exceptionDock.setAttribute('aria-label','Freigegebene Bedienung');exceptionDock.hidden=true;root.append(exceptionDock);const moved=new Map();
 const actionable=node=>['BUTTON','INPUT','SELECT','TEXTAREA'].includes(node.tagName)?[node]:[...(node.children??[])].flatMap(actionable);
 function restoreNode(node){const old=original.get(node);if(!old)return;node.inert=old.inert;if(old.controls!==undefined)node.controls=old.controls;original.delete(node);}
 function positionExceptions(){const active=locked();for(const node of new Set([...toolbar.children,...[...root.querySelectorAll('[data-lock-control]')].filter(node=>node.dataset?.lockControl==='true'),...moved.keys()])){const keep=active&&!node.hidden&&actionable(node).some(control=>!control.hidden&&exception(control));if(keep){if(!moved.has(node)){const anchor=doc.createComment('locked control returns');node.before(anchor);moved.set(node,anchor);node.dataset.lockExceptionDock='true';}if(node.parentNode!==exceptionDock)exceptionDock.append(node);}else if(moved.has(node)){const anchor=moved.get(node);anchor.after(node);anchor.remove();delete node.dataset.lockExceptionDock;moved.delete(node);}}exceptionDock.hidden=!active||!moved.size;}

 function freeze(){const active=locked();for(const node of root.querySelectorAll('button,input,select,textarea,summary,a,video')){if(exception(node)){restoreNode(node);continue;}if(active){if(!original.has(node))original.set(node,{inert:node.inert,controls:node.tagName==='VIDEO'?node.controls:undefined});if(!node.inert)node.inert=true;if(node.tagName==='VIDEO'&&node.controls)node.controls=false;}else if(original.has(node)){const old=original.get(node);node.inert=old.inert;if(old.controls!==undefined)node.controls=old.controls;original.delete(node);}}if(!active)for(const [node,old]of original){node.inert=old.inert;if(old.controls!==undefined)node.controls=old.controls;}if(!active)original.clear();}
 function refresh(){root.classList.toggle('guest-controls-locked',locked());button.hidden=session()?.role!=='host';button.disabled=busy;const active=policy.state.controlsLocked===true;setControlIcon(button,'lock',active?'Gastbedienung freigeben':'Gastbedienung sperren');button.setAttribute('aria-pressed',String(active));positionExceptions();freeze();}
 button.onclick=async()=>{if(busy||session()?.role!=='host')return;busy=true;button.setAttribute('aria-busy','true');refresh();try{await save({controlsLocked:policy.state.controlsLocked!==true});changed();}catch(error){onError(error);}finally{busy=false;button.setAttribute('aria-busy','false');refresh();}};
 const prevent=event=>{if(locked()&&root.contains(event.target)&&!exception(event.target)){event.preventDefault();event.stopImmediatePropagation();}};const types=['click','dblclick','pointerdown','pointerup','touchstart','touchend','keydown','keyup','beforeinput','input','change','submit','dragstart','drop','contextmenu'];for(const type of types)doc.addEventListener(type,prevent,{capture:true,passive:false});const observer=typeof MutationObserver==='function'?new MutationObserver(()=>freeze()):null;observer?.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['inert','controls']});refresh();return{refresh,locked,dispose(){observer?.disconnect();root.classList.remove('guest-controls-locked');for(const type of types)doc.removeEventListener(type,prevent,true);for(const [node,old]of original){node.inert=old.inert;if(old.controls!==undefined)node.controls=old.controls;}original.clear();for(const [node,anchor]of moved){anchor.after(node);anchor.remove();delete node.dataset.lockExceptionDock;}moved.clear();exceptionDock.remove();button.remove();}};
}
