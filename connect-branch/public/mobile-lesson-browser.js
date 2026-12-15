import {setControlIcon} from './control-icons.js';

export function mobileLessonBrowserBridge(window){
 const capacitor=window.Capacitor;
 if(capacitor?.isPluginAvailable?.('ConnectLessonBrowser'))return capacitor.Plugins.ConnectLessonBrowser;
 const handler=window.webkit?.messageHandlers?.connectLessonBrowser;
 if(capacitor?.getPlatform?.()!=='ios'||typeof handler?.postMessage!=='function')return null;
 let listener;
 const closeEvent=()=>listener?.({open:false});
 const send=async(action,options)=>{const state=await handler.postMessage({action,...options});listener?.(state);};
 return{
  open:options=>send('open',options),close:()=>send('close'),
  addListener(_event,next){
   listener=next;window.addEventListener('connect-lesson-browser-closed',closeEvent);
   return{remove(){listener=undefined;window.removeEventListener('connect-lesson-browser-closed',closeEvent);}};
  }
 };
}

export function mountMobileLessonBrowser({toolbar,bridge,allowed,onError=()=>{}}){
 const doc=toolbar.ownerDocument,group=doc.createElement('div'),button=doc.createElement('button');
 group.className='call-control-group';group.id='shared-browser-controls';group.dataset.lockFeature='browser';
 button.type='button';button.className='secondary icon-control';button.id='quick-shared-browser';
 setControlIcon(button,'browser','Browser öffnen');
 group.append(button);
 let opened=false,pending=false,serial=0;
 const screen=doc.querySelector('#quick-screen')?.closest('.call-control-group');
 if(screen?.parentNode===toolbar)screen.after(group);else toolbar.append(group);
 function refresh(){
  group.hidden=!allowed();
  button.disabled=pending;
  button.setAttribute('aria-pressed',String(opened));
  if(group.hidden&&(opened||pending))void end().catch(onError);
 }
 async function openURL(url){
  if(pending||!allowed())return;
  const ticket=++serial;
  pending=true;refresh();
  try{
   await bridge.open(url?{url}:{});
   if(!allowed())await bridge.close();
  }catch(error){if(ticket===serial)onError(error);}
  finally{if(ticket===serial){pending=false;refresh();}}
 }
 async function end(){
  ++serial;opened=false;pending=false;
  refresh();
  await bridge.close();
 }
 button.onclick=()=>opened?void end().catch(onError):void openURL();
 const listener=Promise.resolve(bridge.addListener('state',value=>{
  opened=value.open===true;
  refresh();
 }));
 void listener.catch(onError);
 refresh();
 return{refresh,openURL,end,destroy(){void end().catch(onError);void listener.then(value=>value.remove()).catch(onError);group.remove();}};
}
