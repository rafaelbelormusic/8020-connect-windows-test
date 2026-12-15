import {requestNativeFullscreen} from './native-fullscreen.js';
import {setControlIcon} from './control-icons.js';
function resumeInline(video,stream,onError){
 if(!video?.isConnected||!stream||video.srcObject!==stream||video.webkitDisplayingFullscreen===true||['fullscreen','picture-in-picture'].includes(video.webkitPresentationMode))return;
 if(!stream.getVideoTracks?.().some(track=>track.readyState==='live'))return;
 try{Promise.resolve(video.play()).catch(onError);}catch(error){onError(error);}
}
export class VideoFullscreen {
 constructor({controls,dock,hideSettings=()=>{},onPictureInPicture=()=>Promise.reject(Error('Bild-in-Bild nicht verfügbar.')),onError=()=>{},document:doc=globalThis.document,MutationObserverClass=globalThis.MutationObserver,schedule,cancel}){Object.assign(this,{controls,dock,hideSettings,onPictureInPicture,onError,doc,schedule,cancel});this.card=null;this.anchors=[];this.native=false;this.serial=0;
  doc.addEventListener('keydown',event=>{if(event.key==='Escape'&&this.card)void this.exit();});
  new MutationObserverClass(()=>{if(this.card&&!this.card.isConnected)void this.exit();}).observe(doc.body,{subtree:true,childList:true});
 }
 async enter(card){if(this.entering)return;if(this.card===card)return this.exit();this.entering=true;const old=this.handle;if(this.card)this.restore();this.entering=true;const serial=++this.serial,doc=this.doc;try{this.hideSettings();this.card=card;this.native=false;card.dataset.fullscreenMode='viewport';
  const bar=doc.createElement('div');bar.className='fullscreen-controls';this.bar=bar;
  for(const node of [...(typeof this.controls==='function'?this.controls(card):this.controls),this.dock]){const anchor=doc.createComment('fullscreen return');node.before(anchor);this.anchors.push({node,anchor});if(node===this.dock)card.append(node);else bar.append(node);}
  const close=doc.createElement('button');close.type='button';close.className='fullscreen-close secondary';close.dataset.lockFeature='presentation';setControlIcon(close,'close','Vollbild schließen');close.onclick=()=>void this.exit();this.closeButton=close;card.append(bar,close);card.classList.add('video-focused');doc.body.classList.add('video-focus');
  this.doubleClick=event=>{if(event.target.tagName==='VIDEO')void this.exit();};card.addEventListener('dblclick',this.doubleClick);
  this.touchStart=event=>{this.touch=event.target.tagName==='VIDEO'&&event.touches.length===1?{x:event.touches[0].clientX,y:event.touches[0].clientY}:null;};
  this.touchEnd=event=>{const start=this.touch,end=event.changedTouches?.[0];this.touch=null;if(!start||!end||end.clientY-start.y<90||Math.abs(end.clientX-start.x)>100)return;event.preventDefault();const video=card.querySelector('video');void this.onPictureInPicture(video).then(()=>{if(this.card===card)void this.exit();}).catch(this.onError);};
  card.addEventListener('touchstart',this.touchStart,{passive:true});card.addEventListener('touchend',this.touchEnd,{passive:false});
  // No await before this request: WebKit needs the original user gesture.
  const handle=this.handle=requestNativeFullscreen({card,video:card.querySelector('video'),document:doc,schedule:this.schedule,cancel:this.cancel,onState:mode=>{if(this.card===card&&this.serial===serial){this.native=true;card.dataset.fullscreenMode=mode;}},onEnd:()=>{if(this.card===card&&this.serial===serial)this.restore();}});
  if(this.card!==card||this.serial!==serial){handle.dispose();if(this.handle===handle)this.handle=null;return;}
  try{await handle.promise;}catch(error){if(this.card===card&&this.serial===serial){this.onError(error);if(old?.mode())await old.exit();}}
 }finally{if(this.serial===serial)this.entering=false;}
 }
 restore(){if(!this.card)return;const card=this.card,video=card.querySelector('video'),stream=video?.srcObject;this.serial++;this.card=null;this.entering=false;this.native=false;this.handle?.dispose();this.handle=null;delete card.dataset.fullscreenMode;this.hideSettings();card.classList.remove('video-focused');this.doc.body.classList.remove('video-focus');card.removeEventListener('dblclick',this.doubleClick);card.removeEventListener('touchstart',this.touchStart);card.removeEventListener('touchend',this.touchEnd);this.touch=null;for(const {node,anchor}of this.anchors)anchor.replaceWith(node);this.anchors=[];this.bar?.remove();this.bar=null;this.closeButton?.remove();this.closeButton=null;resumeInline(video,stream,this.onError);}
 async exit(){if(!this.card)return;const handle=this.handle,video=this.card.querySelector('video'),stream=video?.srcObject;this.restore();try{await handle?.exit();resumeInline(video,stream,this.onError);}catch(error){this.onError(error);}}
}
