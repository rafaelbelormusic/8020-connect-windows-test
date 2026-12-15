// Anchor controls to the contained picture, including letterbox/pillarbox margins.
export function videoToolInsets({card,video,width,height}){
 if(![card?.width,card?.height,video?.width,video?.height,width,height].every(v=>Number.isFinite(v)&&v>0))return null;
 const scale=Math.min(video.width/width,video.height/height),pictureWidth=width*scale,pictureHeight=height*scale;
 const left=video.left-card.left+(video.width-pictureWidth)/2,top=video.top-card.top+(video.height-pictureHeight)/2;
 return{left:Math.max(5,left+5),bottom:Math.max(5,card.height-top-pictureHeight+5),top:Math.max(5,top+5),right:Math.max(5,card.width-left-pictureWidth+5),menuTop:Math.max(37,top+37),menuHeight:Math.max(36,pictureHeight-42)};
}
export function mountVideoToolPosition({card,video,ResizeObserverClass=globalThis.ResizeObserver,schedule=globalThis.requestAnimationFrame,cancel=globalThis.cancelAnimationFrame}={}){
 if(!card?.getBoundingClientRect||!video?.getBoundingClientRect||!ResizeObserverClass||!schedule)return()=>{};
 let pending=null,disposed=false,previous='';
 const update=()=>{pending=null;if(disposed)return;const value=videoToolInsets({card:card.getBoundingClientRect(),video:video.getBoundingClientRect(),width:video.videoWidth,height:video.videoHeight});if(!value)return;const signature=JSON.stringify(value);if(signature===previous)return;previous=signature;for(const [key,amount]of Object.entries(value))card.style.setProperty('--video-tools-'+key,amount+'px');};
 const refresh=()=>{if(!disposed&&pending===null)pending=schedule(update);};
 const observer=new ResizeObserverClass(refresh);observer.observe(card);observer.observe(video);video.addEventListener('loadedmetadata',refresh);video.addEventListener('resize',refresh);refresh();
 return()=>{disposed=true;observer.disconnect();if(pending!==null)cancel?.(pending);video.removeEventListener('loadedmetadata',refresh);video.removeEventListener('resize',refresh);};
}
