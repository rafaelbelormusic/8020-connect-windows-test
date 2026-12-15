// The camera preview before a room runs for as long as the app is open, often all day.
// Measured 03.12.2026 with a 4K virtual camera: about 9 % CPU in Connect plus 8 % in the
// camera driver, permanently. Nobody sees it while the window is hidden or minimised, and
// hardly anybody after a minute in another window: then the camera is released and comes
// back with the window. Only where reopening is silent (desktop app, or a standing camera
// permission of the browser): a browser that asks every time must not ask again by itself.
export const PREVIEW_IDLE_MS=60000;
export class PreviewIdle{
 constructor({delayMs=PREVIEW_IDLE_MS,timer=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id),onChange=()=>{}}={}){
  Object.assign(this,{delayMs,timer,cancel,onChange});this.hidden=false;this.focused=true;this.allowed=false;this.expired=false;this.waiting=null;this.paused=false;
 }
 // Any of hidden, focused, allowed; what is left out stays as it was.
 update(change={}){
  for(const key of ['hidden','focused','allowed'])if(typeof change[key]==='boolean')this[key]=change[key];
  const counting=this.allowed&&!this.hidden&&!this.focused;
  if(!counting||this.focused){this.expired=false;if(this.waiting!==null){this.cancel(this.waiting);this.waiting=null;}}
  else if(this.waiting===null&&!this.expired)this.waiting=this.timer(()=>{this.waiting=null;this.expired=true;this.update();},this.delayMs);
  const paused=this.allowed&&(this.hidden||!this.focused&&this.expired);
  if(paused!==this.paused){this.paused=paused;this.onChange(paused);}
  return this.paused;
 }
 stop(){if(this.waiting!==null)this.cancel(this.waiting);this.waiting=null;this.expired=false;this.paused=false;}
}
// Reopening is silent in the desktop app and wherever the browser reports a standing camera
// permission (Firefox does not answer the question and so never pauses).
export function watchSilentCamera(report,{native=false,permissions=globalThis.navigator?.permissions}={}){
 if(native){report(true);return;}
 try{
  void Promise.resolve(permissions?.query?.({name:'camera'})).then(status=>{
   if(!status){report(false);return;}
   report(status.state==='granted');status.onchange=()=>report(status.state==='granted');
  },()=>report(false));
 }catch{report(false);}
}
// In the desktop app the page cannot tell that another app is in front: document.hasFocus()
// stays true and the page stays visible behind other windows (measured 03.12.2026). An app
// that offers it reports the facts of its window, {v,focused,visible,minimized,appActive}
// (desktop/window-activity.cjs). The app and this page are released separately: anything
// else than a complete answer leaves the decision with the document, as in a browser.
export const desktopWindowState=value=>value&&typeof value==='object'&&Number.isInteger(value.v)&&value.v>=1&&['focused','visible','minimized'].every(key=>typeof value[key]==='boolean')&&(value.appActive===null||typeof value.appActive==='boolean')?{focused:value.focused,visible:value.visible,minimized:value.minimized,appActive:value.appActive}:null;
// Present: on a Mac while Connect is the app in front, also in one of its other windows (the
// browser window beside the preview is still Connect); where the app cannot tell, while this
// window has the focus. Hidden: minimised or not shown, or what the page itself reports.
// A window that has the focus is always present and never hidden, whatever else is reported:
// one missed or late message must not keep the preview of a window in use paused.
export const desktopPresence=(state,pageHidden=false)=>({hidden:pageHidden||!state.focused&&(state.minimized||!state.visible),focused:state.focused||state.appActive===true});
// Watches one window: hidden at once, unfocused after the delay, back on focus or return.
export function mountPreviewIdle({view=globalThis.window,page=globalThis.document,native=false,permissions,desktop=view?.connectDesktop,log=(...words)=>globalThis.console?.info?.(...words),onChange=()=>{},...options}={}){
 let reported=null;
 // One line per change, to check on a real machine: [preview-idle] paused|resumed desktop|document {...}
 const idle=new PreviewIdle({...options,onChange:paused=>{try{log('[preview-idle]',paused?'paused':'resumed',reported?'desktop':'document',JSON.stringify(reported??{hidden:idle.hidden,focused:idle.focused}));}catch{}onChange(paused);}});
 const read=()=>idle.update(reported?desktopPresence(reported,page.visibilityState==='hidden'):{hidden:page.visibilityState==='hidden',focused:page.hasFocus?.()!==false});
 page.addEventListener('visibilitychange',read);view.addEventListener('focus',read);view.addEventListener('blur',read);
 if(typeof desktop?.onWindowState==='function'&&typeof desktop.windowState==='function'){
  let pushed=false;const take=value=>{const state=desktopWindowState(value);if(!state)return;reported=state;read();};
  try{desktop.onWindowState(value=>{pushed=true;take(value);});void Promise.resolve(desktop.windowState()).then(value=>{if(!pushed)take(value);},()=>{});}catch{}
 }
 watchSilentCamera(allowed=>{idle.update({allowed});read();},{native,permissions});
 return idle;
}
