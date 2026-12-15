export function containedPicture(box,width,height){if(!(width>0&&height>0&&box.width>0&&box.height>0))return null;const scale=Math.min(box.width/width,box.height/height),w=width*scale,h=height*scale;return{left:box.left+(box.width-w)/2,top:box.top+(box.height-h)/2,right:box.left+(box.width+w)/2,bottom:box.top+(box.height+h)/2};}
export function leastVideoOverlap({left=0,top=0,width,height,pictures,overlayWidth,overlayHeight,gap=8}){
 const w=Math.min(overlayWidth,width-gap*2),h=Math.min(overlayHeight,height-gap*2);if(w<=0||h<=0)return null;
 const clampX=x=>Math.max(left+gap,Math.min(left+width-w-gap,x)),clampY=y=>Math.max(top+gap,Math.min(top+height-h-gap,y));
 const xs=[left+gap,left+width-w-gap,...pictures.flatMap(p=>[p.left-w-gap,p.right+gap])],ys=[top+gap,top+height-h-gap,...pictures.flatMap(p=>[p.top-h-gap,p.bottom+gap])];let best;
 for(const rawX of xs)for(const rawY of ys){const x=clampX(rawX),y=clampY(rawY),overlap=pictures.reduce((sum,p)=>sum+Math.max(0,Math.min(x+w,p.right)-Math.max(x,p.left))*Math.max(0,Math.min(y+h,p.bottom)-Math.max(y,p.top)),0),distance=(left+width-x-w)+(top+height-y-h);if(!best||overlap<best.overlap||overlap===best.overlap&&distance<best.distance)best={left:x,top:y,width:w,height:h,overlap,distance};}
 return best;
}
export const CHAT_COMPACT_HEIGHT=240;
export function placeChatAwayFromVideos(panel,view=globalThis.window,doc=globalThis.document){
 if(!panel.getBoundingClientRect||!doc.querySelectorAll)return;
 const viewport=view.visualViewport,body=doc.body&&view.getComputedStyle?.(doc.body),insetLeft=parseFloat(body?.paddingLeft)||0,insetRight=parseFloat(body?.paddingRight)||0;
 // iOS landscape (viewport-fit=cover): keep the chat out of the notch/Dynamic Island area.
 const width=(viewport?.width??view.innerWidth)-insetLeft-insetRight,height=viewport?.height??view.innerHeight,originLeft=(viewport?.offsetLeft??0)+insetLeft;
 // UX34: with a phone keyboard in landscape only ~60-70px stay visible. Below this
 // height the chat switches to a compact composer-only panel with a thin margin.
 const compact=height<CHAT_COMPACT_HEIGHT,margin=compact?4:16;panel.classList?.toggle('chat-compact',compact);
 const overlayWidth=Math.min(390,width-16),maxHeight=Math.min(420,height-margin);
 if(overlayWidth<=0||maxHeight<=0)return;
 Object.assign(panel.style,{position:'fixed',right:'auto',bottom:'auto',width:overlayWidth+'px',maxHeight:maxHeight+'px'});
 const measured=panel.getBoundingClientRect().height;
 // Compact (keyboard open in landscape): pin the composer flush above the keyboard
 // inside the visual viewport instead of searching video-free space.
 if(compact){const vl=originLeft,vt=viewport?.offsetTop??0,h=Math.min(measured>0?measured:maxHeight,maxHeight);Object.assign(panel.style,{left:(vl+width-overlayWidth-8)+'px',top:(vt+Math.max(2,height-h-2))+'px'});return;}
 const pictures=[...doc.querySelectorAll('#videos .video-card:not([hidden]) video')]
  .map(video=>containedPicture(video.getBoundingClientRect(),video.videoWidth,video.videoHeight)).filter(Boolean);
 const value=leastVideoOverlap({left:originLeft,top:viewport?.offsetTop??0,width,height,pictures,overlayWidth,overlayHeight:measured>0?Math.min(measured,maxHeight):maxHeight});
 if(value)Object.assign(panel.style,{left:value.left+'px',top:value.top+'px'});
}
export function placeVideoMenuInMargins(panel,card,view=globalThis.window,doc=globalThis.document){if(!view?.matchMedia?.('(max-width: 700px)').matches||!panel.getBoundingClientRect||doc.querySelectorAll('#videos .video-card:not([hidden]) video').length!==1)return;const video=card.querySelector('video'),box=card.getBoundingClientRect(),picture=video&&containedPicture(video.getBoundingClientRect(),video.videoWidth,video.videoHeight);if(!picture)return;const menu=panel.getBoundingClientRect(),value=leastVideoOverlap({left:box.left,top:box.top,width:box.width,height:box.height,pictures:[picture],overlayWidth:menu.width,overlayHeight:menu.height});if(value?.overlap===0){panel.style.setProperty('left',(value.left-box.left+value.width/2)+'px','important');panel.style.bottom=(box.bottom-value.top-value.height)+'px';}else{panel.style.removeProperty('left');panel.style.removeProperty('bottom');}}

export function mobileLandscapeMenuShift(picture, menu, bar, gap=8) {
 if (!picture || menu.width<=0 || menu.height<=0) return 0;
 const left=bar.left+gap;
 return left+menu.width+gap<=picture.left ? left-menu.left : 0;
}

export function placeMobileVideoMenu(panel,bar,doc) {
 if (!panel.style || !panel.getBoundingClientRect || !bar.getBoundingClientRect || !doc.querySelectorAll) return;
 panel.style.removeProperty('--video-menu-x');
 if (panel.dataset.orientation!=='landscape' || !panel.isConnected) return;
 const videos=doc.querySelectorAll('#videos .video-card:not([hidden]) video');
 if (videos.length!==1) return;
 const video=videos[0];
 const picture=containedPicture(video.getBoundingClientRect(),video.videoWidth,video.videoHeight);
 const shift=mobileLandscapeMenuShift(picture,panel.getBoundingClientRect(),bar.getBoundingClientRect());
 if (shift) panel.style.setProperty('--video-menu-x',shift+'px');
}
