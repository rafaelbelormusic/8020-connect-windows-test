import {placeMobileVideoMenu,placeVideoMenuInMargins} from './free-video-space.js';
import {balanceVideoMenu} from './balanced-video-menu.js';
import {balanceMobileControls} from './mobile-control-layout.js';
import {combinedVolumeSources} from './video-receive-mix.js';
import {mountVideoReceiveMix} from './video-receive-mix.js';
import {showOverlay} from './overlay-fade.js';
import {OverlayVisibility,holdOverlayOnHover} from './video-control-overlay.js';
import {setControlIcon} from './control-icons.js';

// Reparent the real controls: no duplicated IDs, event handlers or media owners.
export function mountGuestVideoControls({toolbar,dock,extras=[],views,current,allowed,owns=()=>true,mix=()=>[],ownMix=()=>[],mobileBar=null,canHide=allowed,removeAction,stage,closeMenus=()=>{},hideSettings=()=>{},beforeFocus=()=>{},beforeRestore=()=>{},onError=()=>{},document:doc=document,schedule,cancel}){
 const panel=doc.createElement('div');panel.className='guest-own-controls';panel.setAttribute('aria-label','Deine Bedienelemente');panel.hidden=true;
 const mobile=!!mobileBar?.isConnected,globalNodes=mobile?[...mobileBar.children].filter(node=>node.id!=='hidden-videos'):[];const nodes=[toolbar,...extras.filter(Boolean),...globalNodes];if(mobile)panel.classList.add('mobile-unified-controls');for(const node of nodes)if(node.id==='leave')setControlIcon(node,'leave','Raum verlassen');const anchors=[...nodes,dock].map(node=>{const anchor=doc.createComment('guest controls return');node.before(anchor);return{node,anchor};});
 let active=null,focused=null,focusButton=null,stageKey='',dismissed='',disposed=false,orientation=null,emptyPortrait=false;
 const presentation=doc.createElement('div');presentation.className='guest-presentation-controls';
 const hideVideo=doc.createElement('button');hideVideo.type='button';hideVideo.className='secondary';setControlIcon(hideVideo,'hide','Video verbergen');hideVideo.onclick=()=>{if(available()&&live(active)&&canHide())active.hideSource?.();};for(const [icon,label,method]of [['fullscreen','Vollbild','presentFullscreen'],['pip','Bild-in-Bild','presentPictureInPicture']]){const button=doc.createElement('button');button.type='button';button.className='secondary';button.dataset.lockFeature='presentation';setControlIcon(button,icon,label);button.onclick=()=>{if(!available()||!live(active))return;try{Promise.resolve(active[method]?.()).catch(onError);}catch(error){onError(error);}};presentation.append(button);}
 const hqButton=doc.createElement('button');hqButton.type='button';hqButton.className='secondary video-hq';hqButton.dataset.lockFeature='presentation';hqButton.hidden=true;const refreshHqButton=()=>{const action=active&&live(active)?active.hqAction?.():null;hqButton.hidden=!action;if(!action)return;const label=action.active?'HQ-Bild aus':'HQ-Bild an (höchste Qualität für mich)';if(hqButton.getAttribute('aria-label')!==label)setControlIcon(hqButton,'hq',label);hqButton.setAttribute('aria-pressed',String(action.active));};hqButton.onclick=()=>{if(!available()||!live(active))return;try{Promise.resolve(active.hqAction?.()?.run()).catch(onError).finally(refreshHqButton);}catch(error){onError(error);}refreshHqButton();};presentation.append(hqButton);
 presentation.append(hideVideo);const removeVideo=doc.createElement('button');removeVideo.type='button';removeVideo.className='secondary';setControlIcon(removeVideo,'trash','Videoquelle entfernen');removeVideo.hidden=true;if(removeAction)presentation.append(removeVideo);let removing=false;removeVideo.onclick=async()=>{const action=active&&removeAction?.(active);if(!action||removing)return;removing=true;removeVideo.disabled=true;removeVideo.setAttribute('aria-busy','true');try{await action.run();}catch(error){onError(error);}finally{removing=false;removeVideo.disabled=false;removeVideo.setAttribute('aria-busy','false');}};
 const mixRoot=doc.createElement('div');mixRoot.className='video-receive-mix';const receiver=mountVideoReceiveMix({root:mixRoot,sources:()=>active&&!owns(active)?(mobile?combinedVolumeSources(mix(active),{id:active.card.dataset.member,name:active.name??'Gastgeber',icon:'speaker'}):mix(active)):[],document:doc});
 const ownMixRoot=doc.createElement('div');ownMixRoot.className='mobile-own-volume';ownMixRoot.dataset.guestFeature='sourceMix';ownMixRoot.dataset.lockControl='true';const ownReceiver=mountVideoReceiveMix({root:ownMixRoot,reserveSpace:mobile,sources:()=>mobile?combinedVolumeSources(ownMix(),{id:'own-microphone',name:'Mein Mikrofon',icon:'microphone'}):[],document:doc});
 const visibility=new OverlayVisibility({schedule,cancel,changed:visible=>{showOverlay(panel,visible);active?.card.classList.toggle('controls-visible',visible);if(!visible)active?.close?.();}});
 const releaseHover=holdOverlayOnHover(visibility,[panel,dock]);
 const contains=(node,event)=>(event.composedPath?.()??[]).includes(node)||node?.contains(event.target);
 const available=()=>current()?.role==='guest'&&(!mobile||current()?.waiting!==true)&&allowed();
 const live=view=>!view?.card.hidden&&views().some(entry=>entry.card===view?.card&&entry.element===view?.element);
 function restore(){if(active||mobile&&panel.parentNode){beforeRestore();for(const {node,anchor}of anchors)if(anchor.parentNode)anchor.after(node);}active?.card.classList.remove('controls-visible');toolbar.hidden=false;panel.remove();active=null;}
 function clearFocus(){focused?.card.classList.remove('host-stage-focused');focusButton?.remove();focusButton=null;focused=null;doc.body.classList.remove('host-stage-focus');}
 function hide(){closeMenus();hideSettings();visibility.set(false);}
 function attachMobile(){for(const {node,anchor}of anchors)if(node.dataset?.lockExceptionDock!=='true'&&!panel.contains(node)&&node!==dock)node.before(anchor);if(panel.parentNode!==mobileBar)mobileBar.append(panel);for(const node of [...nodes,presentation,ownMixRoot,mixRoot]){if(node.dataset?.lockExceptionDock==='true')continue;const target=globalNodes.includes(node)&&node.id!=='hidden-videos'?toolbar:panel;if(node.parentNode!==target)target.append(node);}const microphone=toolbar.querySelector('#quick-microphone')?.closest('.call-control-group'),output=globalNodes.find(node=>node.querySelector('#quick-output'));if(microphone&&output&&output.dataset?.lockExceptionDock!=='true'&&microphone.nextElementSibling!==output)microphone.after(output);if(dock.parentNode!==mobileBar)mobileBar.append(dock);toolbar.hidden=false;}
 function mount(view){if(mobile){if(active?.card!==view.card){closeMenus();hideSettings();}active?.card.classList.remove('controls-visible');active=view;attachMobile();presentation.hidden=false;receiver.refresh();ownReceiver.refresh();return;}if(active?.card!==view.card){panel.style?.removeProperty('width');panel.style?.removeProperty('left');panel.style?.removeProperty('bottom');hide();restore();for(const {node,anchor}of anchors)node.before(anchor);active=view;view.card.append(panel,dock);if(owns(view))panel.append(...nodes,presentation,mixRoot);else panel.append(presentation,mixRoot);receiver.refresh();}toolbar.hidden=!owns(view)&&views().filter(live).some(owns);}
 function position(){removeVideo.hidden=!active||!removeAction?.(active);refreshHqButton();if(mobile){if(visibility.visible){balanceMobileControls(panel,toolbar,presentation,[...extras,...globalNodes,ownMixRoot,mixRoot].filter(node=>node?.dataset?.lockExceptionDock!=='true'),doc.defaultView);placeMobileVideoMenu(panel,mobileBar,doc);}return;}const view=active;if(!view||!visibility.visible||!panel.getBoundingClientRect||!doc.defaultView)return;panel.style.removeProperty('width');panel.style.removeProperty('left');panel.style.removeProperty('bottom');if(owns(view))balanceVideoMenu(panel,toolbar,presentation,extras,doc.defaultView);doc.defaultView.requestAnimationFrame?.(()=>{if(active?.card!==view.card||!visibility.visible)return;placeVideoMenuInMargins(panel,view.card,doc.defaultView,doc);const bar=doc.querySelector?.('.mobile-call-bar');if(bar&&!bar.hidden){const a=panel.getBoundingClientRect(),b=bar.getBoundingClientRect();if(a.right>b.left&&a.left<b.right&&a.bottom>b.top&&a.top<b.bottom){const bottom=parseFloat(doc.defaultView.getComputedStyle(panel).bottom)||0;panel.style.bottom=(bottom+a.bottom-b.top+8)+'px';}}});}
 const resized=()=>{if(mobile&&current()?.role==='guest')refresh();else position();};doc.defaultView?.addEventListener?.('resize',resized);doc.defaultView?.visualViewport?.addEventListener?.('resize',resized);
 function toggle(view){if(!available()||!live(view))return false;if(active?.card===view.card&&visibility.visible){hide();return true;}view.close?.();mount(view);visibility.set(true);position();return true;}
 function refresh(){
  if(disposed)return;const list=views().filter(view=>!view.card.hidden),guest=current()?.role==='guest';
  const value=stage(),key=guest&&value?.locked&&value.sources.length===1?value.sources[0].member+':'+value.sources[0].source:'';
  if(key!==stageKey){stageKey=key;dismissed='';}
  const target=key&&dismissed!==key?list.find(view=>!view.card.hidden&&view.card.dataset.member+':'+view.card.dataset.source===key):null;
  if(focused?.card!==target?.card){clearFocus();if(target){beforeFocus(target);focused=target;target.card.classList.add('host-stage-focused');doc.body.classList.add('host-stage-focus');}}

  if(mobile&&guest){
   if(active&&!live(active)){beforeRestore();active.card.classList.remove('controls-visible');active=null;}attachMobile();presentation.hidden=!active;hideVideo.hidden=!canHide();removeVideo.hidden=!active||!removeAction?.(active);refreshHqButton();receiver.refresh();ownReceiver.refresh();
   const next=doc.defaultView.innerHeight>=doc.defaultView.innerWidth;
   // Without any visible video there is nothing to tap: keep the guest controls
   // (microphone, chat, leave) visible in portrait AND landscape.
   emptyPortrait=!list.length;
   const canUse=available();
   visibility.hold('empty-gallery',canUse&&emptyPortrait);
   if(!canUse){visibility.set(false);toolbar.hidden=true;return;}
   if(orientation!==next||emptyPortrait&&!visibility.visible){orientation=next;visibility.set(next||emptyPortrait);}
   const held=!!toolbar.querySelector('.call-source-menu:not([hidden])')||!dock.hidden||!!panel.querySelector('.volume-number:not([hidden])');visibility.hold('submenu',visibility.visible&&held);position();return;
  }
  if(!guest||!list.length){if(active||focused||toolbar.hidden||mobile&&panel.parentNode){hide();restore();clearFocus();}if(guest&&!available())toolbar.hidden=true;return;}
  if(active&&!live(active)){hide();restore();}
  if(!available()){if(active||!toolbar.hidden){hide();restore();toolbar.hidden=true;}return;}
  hideVideo.hidden=!canHide();removeVideo.hidden=!active||!removeAction?.(active);refreshHqButton();receiver.refresh();if(!active||!owns(active))toolbar.hidden=list.some(owns);
  const held=active?.actions?.hidden===false||!!toolbar.querySelector('.call-source-menu:not([hidden])')||!dock.hidden||!!panel.querySelector('.volume-number:not([hidden])');
  visibility.hold('submenu',visibility.visible&&held);
 }
 const activity=()=>visibility.interact();for(const name of ['pointerdown','input','keydown'])panel.addEventListener(name,activity);
 const outside=event=>{if(mobile&&available()&&!contains(panel,event)&&!contains(dock,event)&&event.target.closest?.('#gallery-stage,#session-workspace,#videos')&&!event.target.closest?.('button,input,select,textarea,a')){if(!emptyPortrait){visibility.toggle();position();}return;}if(active&&visibility.visible&&!contains(active.card,event)&&!contains(panel,event)&&!contains(dock,event))hide();};doc.addEventListener('click',outside);
 return{toggle,refresh,retire(card){if(mobile&&active?.card===card){beforeRestore();active.card.classList.remove('controls-visible');active=null;presentation.hidden=true;receiver.refresh();if(doc.defaultView.innerHeight>=doc.defaultView.innerWidth)visibility.set(true);position();return;}if(active?.card===card||focused?.card===card)this.close();},close(){hide();restore();clearFocus();stageKey='';dismissed='';orientation=null;emptyPortrait=false;visibility.hold('empty-gallery',false);},dispose(){doc.defaultView?.removeEventListener?.('resize',resized);doc.defaultView?.visualViewport?.removeEventListener?.('resize',resized);releaseHover();this.close();disposed=true;visibility.close();doc.removeEventListener('click',outside);for(const {anchor}of anchors)anchor.remove();}};
}
