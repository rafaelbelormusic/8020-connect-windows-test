const animations=new WeakMap();
export function showOverlay(panel,visible){
 // UI refreshes may repeat a hidden state faster than the fade completes.
 // Keep the current fade so an inert but still visible panel cannot linger.
 if(!visible&&animations.has(panel)){panel.inert=true;return;}
 animations.get(panel)?.cancel();animations.delete(panel);panel.inert=!visible;
 if(visible){panel.hidden=false;return;}
 if(panel.hidden||typeof panel.animate!=='function'||globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches){panel.hidden=true;return;}
 const animation=panel.animate([{opacity:1},{opacity:0}],{duration:220,easing:'ease-out',fill:'forwards'});animations.set(panel,animation);
 void animation.finished.then(()=>{if(animations.get(panel)!==animation)return;panel.hidden=true;animations.delete(panel);animation.cancel();},()=>{});
}
