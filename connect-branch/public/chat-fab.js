// Rafael 05.12.2026: in rooms with chat the real #quick-chat button stays pinned
// bottom-right in every layout, and lifts above other bottom-right controls
// instead of covering them. Native/viewport fullscreen still reparents it into
// .fullscreen-controls (only the fullscreen subtree renders); it returns here after.
// Rafael 06.12.2026: for the host a lock button sits directly right of it (one group, same height);
// the lift logic measures the whole group.
// Bars and panels plus every visible control (video tile buttons, faders, volume strips).
export const CHAT_FAB_OBSTACLES='.mobile-call-bar>:not(#settings-dock),.guest-own-controls,.guest-lock-exceptions,.video-presentation-actions,.fullscreen-controls,.tap-to-start,.tile-meters,button,input,select,textarea,[role=slider]';
const GAP=8;
const overlaps=(a,b)=>a.left<b.right+GAP&&a.right+GAP>b.left&&a.top<b.bottom+GAP&&a.bottom+GAP>b.top;
const shown=node=>!node.hidden&&!node.closest?.('[hidden]')&&node.getClientRects().length>0;

// Pure: how far the button must rise so it touches none of the obstacle boxes.
export function chatFabLift(fab,obstacles,limit=Infinity){
 let lift=0;
 for(let pass=0;pass<8;pass++){
  const box={left:fab.left,right:fab.right,top:fab.top-lift,bottom:fab.bottom-lift},hit=obstacles.filter(item=>overlaps(box,item));
  if(!hit.length)return lift;
  lift=Math.max(lift,...hit.map(item=>fab.bottom-item.top+GAP));
  if(lift>limit)return 0;// cannot clear them on screen: keep the base corner instead of jumping over the header
 }
 return lift;
}

import{setControlIcon}from'./control-icons.js';
export const chatLockLabel=locked=>locked?'Chat für Gäste freigeben':'Chat für Gäste sperren';
// Union of the visible boxes: the group is placed as one obstacle-free unit.
export function groupBox(rects){const boxes=rects.filter(rect=>rect&&rect.width);if(!boxes.length)return null;return{left:Math.min(...boxes.map(r=>r.left)),right:Math.max(...boxes.map(r=>r.right)),top:Math.min(...boxes.map(r=>r.top)),bottom:Math.max(...boxes.map(r=>r.bottom)),width:1};}
export function mountChatFab({button,visible,dock=null,lock=null,document:doc=document,view=doc.defaultView}){
 const host=doc.createElement('div');host.id='chat-fab';host.className='chat-fab';host.hidden=true;doc.body.append(host);
 // Leaves the guest lock-exception dock alone: that dock is transformed, which breaks fixed positioning.
 delete button.dataset.lockControl;button.classList.add('chat-fab-button');host.append(button);
 // lock={visible(),locked(),toggle()}: host-only read-only switch for guests, enforced by the server.
 const lockButton=lock?doc.createElement('button'):null;let lockShown=null,lockState=null,lockBusy=false;
 if(lockButton){lockButton.type='button';lockButton.id='chat-lock';lockButton.className='secondary chat-lock-button';lockButton.hidden=true;host.append(lockButton);
  lockButton.onclick=async()=>{if(lockBusy)return;lockBusy=true;lockButton.disabled=true;lockButton.setAttribute('aria-busy','true');try{await lock.toggle(!lock.locked());}finally{lockBusy=false;lockButton.disabled=false;lockButton.removeAttribute('aria-busy');syncLock();}};}
 // Follows the chat button, also into the fullscreen bar (VideoFullscreen moves both and puts them back).
 function syncLock(){if(!lockButton)return;const show=!button.hidden&&!!lock.visible(),locked=!!lock.locked(),grouped=show&&lockButton.parentNode===host;if(show!==lockShown){lockShown=show;lockButton.hidden=!show;}host.classList.toggle('chat-fab-grouped',grouped);if(locked!==lockState){lockState=locked;setControlIcon(lockButton,locked?'lock':'unlock',chatLockLabel(locked));lockButton.setAttribute('aria-pressed',String(locked));lockButton.classList.toggle('chat-lock-active',locked);}}
 let frame=0;
 let applied=0,covered=false;
 const apply=(lift,hide)=>{if(lift!==applied){applied=lift;host.style.setProperty('--chat-fab-lift',lift+'px');}if(hide!==covered){covered=hide;host.classList.toggle('chat-fab-covered',hide);}};
 function place(){
  if(host.hidden||button.parentNode!==host)return;
  // Base corner = current box moved back down by the applied lift: one layout read, writes only on change.
  const now=groupBox([button.getBoundingClientRect(),lockButton&&!lockButton.hidden&&lockButton.parentNode===host?lockButton.getBoundingClientRect():null]);if(!now)return;
  const fab={left:now.left,right:now.right,top:now.top+applied,bottom:now.bottom+applied};
  const obstacles=[...doc.querySelectorAll(CHAT_FAB_OBSTACLES)].filter(node=>!host.contains(node)&&!dock?.contains(node)&&shown(node)).map(node=>node.getBoundingClientRect());
  const limit=Math.max(0,fab.top-GAP-(view?.visualViewport?.offsetTop??0));let lift=chatFabLift(fab,obstacles,limit),hide=false;
  // An open chat panel over the corner: rise above it if there is room, else step back behind it.
  if(dock&&!dock.hidden&&shown(dock)){const panel=dock.getBoundingClientRect(),moved={left:fab.left,right:fab.right,top:fab.top-lift,bottom:fab.bottom-lift};if(overlaps(moved,panel)){const above=fab.bottom-panel.top+GAP;if(above<=limit)lift=above;else hide=true;}}
  apply(Math.round(lift),hide);
 }
 function refresh(){
  frame=0;const show=!!visible();button.hidden=!show;host.hidden=!show||button.parentNode!==host;syncLock();place();
 }
 // Trailing throttle: the call UI mutates ~25×/s (meters, overlays); placement needs only a few runs per second.
 const schedule=()=>{if(frame)return;frame=setTimeout(refresh,150);};
 if(typeof MutationObserver==='function')new MutationObserver(records=>{if(records.some(record=>record.target!==host&&!host.contains(record.target)))schedule();}).observe(doc.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','class','aria-expanded']});
 view?.addEventListener?.('resize',schedule);if(typeof ResizeObserver==='function')new ResizeObserver(schedule).observe(doc.body);view?.visualViewport?.addEventListener?.('resize',schedule);doc.addEventListener?.('fullscreenchange',schedule);doc.addEventListener?.('webkitfullscreenchange',schedule);
 refresh();
 return{host,lockButton,refresh,schedule};
}
