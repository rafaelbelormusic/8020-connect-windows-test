import {setControlIcon} from './control-icons.js';
export function mountAppUpdates({root,native,document=root?.ownerDocument}){
 if(!root||!native?.updateStatus||!native?.installUpdate||!native?.onUpdateState)return;
 const button=document.createElement('button');button.type='button';button.className='app-update-control secondary';button.hidden=true;root.append(button);let busy=false;
 function render(value={}){
  const visible=['available','downloading','ready','preparing','installing'].includes(value.phase)||value.phase==='error'&&value.attempted===true;
  button.hidden=!visible;button.disabled=busy||['downloading','preparing','installing'].includes(value.phase);
  const caption=value.phase==='downloading'?value.percent+' %':value.phase==='preparing'?'Speichern …':value.phase==='installing'?'Neustart …':value.phase==='error'?'Erneut versuchen':'Update';
  const label=value.message||(value.version?'Version '+value.version+' installieren':'App aktualisieren');setControlIcon(button,value.phase==='error'?'refresh':'download',label);const svg=button.querySelector?.('svg');if(svg){const glyph=document.createElement('span');glyph.className='app-update-glyph';glyph.append(svg);button.append(glyph);}const text=document.createElement('span');text.textContent=caption;button.append(text);button.setAttribute('aria-busy',String(button.disabled));button.dataset.phase=value.phase??'idle';
 }
 button.onclick=async()=>{if(busy)return;busy=true;button.disabled=true;let value;try{value=await native.installUpdate();}catch{value={phase:'error',attempted:true,message:'Update fehlgeschlagen. Bitte erneut versuchen.'};}finally{busy=false;render(value?.phase==='error'?value:await native.updateStatus().catch(()=>value));}};
 const unsubscribe=native.onUpdateState(render);void native.updateStatus().then(render).catch(()=>{});return{button,render,dispose(){unsubscribe?.();button.remove();}};
}

export function androidUpdateBridge(capacitor,document){
 const plugin=capacitor?.getPlatform?.()==='android'?capacitor.Plugins?.ConnectAndroidUpdates:null;
 if(!plugin)return null;
 return{
  updateStatus:()=>plugin.status(),
  installUpdate:()=>plugin.install(),
  onUpdateState(render){
   let disposed=false;
   const listener=Promise.resolve(plugin.addListener('state',state=>{if(!disposed)render(state);}));
   const refresh=()=>{if(!document.hidden)void plugin.status().then(state=>{if(!disposed)render(state);}).catch(()=>{});};
   document.addEventListener('visibilitychange',refresh);
   void listener.catch(()=>{});
   return()=>{disposed=true;document.removeEventListener('visibilitychange',refresh);void listener.then(value=>value.remove()).catch(()=>{});};
  }
 };
}
