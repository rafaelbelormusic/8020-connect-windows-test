// Where a dragged video would land: at a side of the whole window (a narrow band along
// its border, also just outside it), at a side of another video, or in its middle.
export function dropZone(point,stage,tile,{band=26,outside=70}={}){
 const inX=point.x>=stage.left&&point.x<=stage.right,inY=point.y>=stage.top&&point.y<=stage.bottom;
 const edges=[['top',point.y-stage.top,inX],['bottom',stage.bottom-point.y,inX],['left',point.x-stage.left,inY],['right',stage.right-point.x,inY]].filter(([,d,ok])=>ok&&d<=Math.min(band,(stage.bottom-stage.top)/6,(stage.right-stage.left)/6)&&d>=-outside).sort((a,b)=>a[1]-b[1]);
 if(edges.length)return{window:true,side:edges[0][0]};
 if(!tile)return null;
 const fx=(point.x-tile.left)/(tile.right-tile.left),fy=(point.y-tile.top)/(tile.bottom-tile.top);
 const near=[['left',fx],['right',1-fx],['top',fy],['bottom',1-fy]].sort((a,b)=>a[1]-b[1])[0];
 return{window:false,side:near[1]<=.3?near[0]:'middle'};
}
const zoneText={window:{top:'Ganze obere Seite',bottom:'Ganze untere Seite',left:'Ganze linke Seite',right:'Ganze rechte Seite'},video:{top:'Oben andocken',bottom:'Unten andocken',left:'Links andocken',right:'Rechts andocken',middle:'Platz tauschen'}};

export function mountVideoReorder({root,allowed,ordered,move,docking=()=>null}){
 const doc=root.ownerDocument,handles=new Map();
 let drag,release=null;
 const available=()=>allowed()&&!doc.fullscreenElement&&!doc.body.classList.contains('video-focus');
 function end(){
  if(!drag)return;
  const current=drag;drag=null;
  current.source.classList.remove('video-reorder-source');
  current.target?.classList.remove('video-reorder-target');docking()?.cancelPreview();
  root.classList.remove('video-reordering');doc.removeEventListener?.('keydown',escape,true);
  try{if(current.owner.hasPointerCapture?.(current.pointerId))current.owner.releasePointerCapture(current.pointerId);}catch{}
  if(current.moved){
   // A finished drag must not also count as a click that opens the video menu.
   const swallow=event=>{event.stopPropagation();event.preventDefault();};
   doc.defaultView?.addEventListener('click',swallow,{capture:true,once:true});
   doc.defaultView?.setTimeout(()=>doc.defaultView.removeEventListener('click',swallow,{capture:true}),0);
  }
 }
 // Escape leaves everything as it was.
 function escape(event){if(event.key!=='Escape'||!drag)return;event.preventDefault();event.stopPropagation();release?.();end();}
 function begin(owner,card,event){
  end();
  drag={owner,handle:owner,pointerId:event.pointerId,source:card,target:null,moved:true};
  try{owner.setPointerCapture(event.pointerId);}catch{}
  card.classList.add('video-reorder-source');root.classList.add('video-reordering');doc.addEventListener?.('keydown',escape,true);
 }
 function point(event){
  if(!drag||drag.pointerId!==event.pointerId)return;
  if(!available()||drag.source.hidden){end();return;}
  const card=doc.elementFromPoint(event.clientX,event.clientY)?.closest('.video-card');
  const tile=card&&card.parentElement===root&&!card.hidden&&!card.classList.contains('video-collapsed')&&card!==drag.source?card:null;
  const dock=docking(),zone=dock?dropZone({x:event.clientX,y:event.clientY},root.getBoundingClientRect(),tile?.getBoundingClientRect()??null):tile?{window:false,side:'middle'}:null;
  const target=zone&&!zone.window?tile:null;
  if(drag.target!==target){drag.target?.classList.remove('video-reorder-target');drag.target=target;}
  const same=drag.zone?.side===zone?.side&&drag.zone?.window===zone?.window&&drag.over===target;drag.zone=zone;drag.over=target;
  target?.classList.toggle('video-reorder-target',zone.side==='middle');
  if(dock&&!same){if(!zone)dock.cancelPreview();else if(!dock.preview(drag.source,target,zone.side,zoneText[zone.window?'window':'video'][zone.side]))drag.zone=null;}
 }
 function drop(current){
  if(!current?.zone||!available())return;const {source,target,zone}=current;
  const dock=docking();
  if(zone.side==='middle'&&!dock?.docked){if(target)move(source,target);return;}
  if(dock)dock.dock(source,zone.window?null:target,zone.side);
 }
 function attach(card){
  const handle=doc.createElement('button');
  handle.type='button';handle.className='video-reorder-keys';// Never shown: the picture itself is dragged. Keeps moving by keyboard possible.
  handle.dataset.guestFeature='layout';
  handle.setAttribute('aria-label','Video verschieben (Pfeiltasten)');
  handle.onclick=event=>event.stopPropagation();
  handle.onkeydown=event=>{
   const delta=({ArrowLeft:-1,ArrowUp:-1,ArrowRight:1,ArrowDown:1})[event.key];
   if(!available()||!delta)return;
   event.preventDefault();event.stopPropagation();
   if(event.shiftKey&&docking()){docking().dock(card,null,({ArrowLeft:'left',ArrowUp:'top',ArrowRight:'right',ArrowDown:'bottom'})[event.key]);return;}
   const list=ordered(),target=list[list.indexOf(card)+delta];
   if(target)move(card,target);
  };
  handles.set(card,handle);
  card.append(handle);
  attachCard(card);
  return handle;
 }
 // UX174: grab the video anywhere. Controls keep their own
 // clicks; a drag only starts after real movement (mouse) or a short hold (touch),
 // so taps and menu clicks behave exactly as before.
 const interactive='button,input,select,textarea,a,summary,label,[role="slider"],[role="menu"],.participant-video-controls,.video-source-menu,.video-heading,.video-actions,.video-presentation-actions';
 const cardListeners=new WeakSet();
 function attachCard(card){
  if(cardListeners.has(card))return;cardListeners.add(card);
  card.addEventListener('pointerdown',event=>{
   if(!available()||event.button!==0||!event.isPrimary||drag||card.hidden)return;
   if(event.target?.closest?.(interactive))return;
   const pending={x:event.clientX,y:event.clientY,at:event.timeStamp??Date.now(),id:event.pointerId,touch:event.pointerType==='touch'};
   const onMove=e=>{
    if(e.pointerId!==pending.id)return;
    // The button was let go somewhere we did not see.
    if(e.buttons===0&&!pending.touch){if(drag?.owner===card)end();stop();return;}
    if(drag){point(e);return;}
    const dist=Math.hypot(e.clientX-pending.x,e.clientY-pending.y),held=(e.timeStamp??Date.now())-pending.at;
    if(dist<8)return;
    if(pending.touch&&held<250){stop();return;}
    begin(card,card,e);point(e);
   };
   const up=e=>{
    if(e.pointerId!==pending.id)return;
    if(drag&&drag.pointerId===e.pointerId){point(e);const current=drag;end();drop(current);}
    stop();
   };
   release=()=>stop();
   const stop=()=>{card.removeEventListener('pointermove',onMove);card.removeEventListener('pointerup',up);card.removeEventListener('pointercancel',cancel);};
   const cancel=e=>{if(e.pointerId===pending.id){end();stop();}};
   card.addEventListener('pointermove',onMove);card.addEventListener('pointerup',up);card.addEventListener('pointercancel',cancel);
  });
 }
 return{
  refresh(cards){
   const visible=available()&&cards.length>1;
   root.classList.toggle('video-reorder-ready',visible);
   if(!visible||drag&&!cards.includes(drag.source))end();
   for(const [card,handle] of handles)if(card.parentElement!==root){handle.remove();handles.delete(card);}
   for(const card of cards){
    if(!card.classList.contains('video-card'))continue;
    const handle=handles.get(card)??(visible?attach(card):null);
    if(handle)handle.hidden=!visible;
   }
  },
 };
}
