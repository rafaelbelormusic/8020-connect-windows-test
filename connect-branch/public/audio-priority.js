import {settingLabel} from './setting-option.js';
import {setControlIcon} from './control-icons.js';
// Compatibility hook for existing callers. Blitz must not reconfigure video
// capture. Audio scheduling/latency is a separate, still unverified path.
export class AudioPriority {
 sync(){return Promise.resolve([]);}
}
export function mountAudioPrioritySetting({root,toolbar,policy,member,save,onChanged=()=>{},onError=()=>{},document:doc=document}){
 const row=doc.createElement('label'),check=doc.createElement('input'),status=doc.createElement('p');row.className='setting-switch';check.type='checkbox';check.setAttribute('role','switch');check.setAttribute('aria-label','Audio priorisieren');settingLabel(row,'audioPriority','Audio priorisieren',doc);row.append(check);status.setAttribute('role','status');root.prepend(row,status);let busy=false;
 const button=toolbar?doc.createElement('button'):null;
 if(button){button.id='quick-audio-priority';button.type='button';button.className='secondary';setControlIcon(button,'audioPriority','Audio priorisieren');toolbar.append(button);}
 function refresh(){row.hidden=member()?.role!=='host';if(!busy)check.checked=policy.state.audioPriority===true;check.disabled=busy||row.hidden;if(button){button.hidden=row.hidden;button.disabled=check.disabled;button.setAttribute('aria-pressed',String(policy.state.audioPriority===true));button.setAttribute('aria-busy',String(busy));}}
 async function change(enabled){if(busy||member()?.role!=='host'){refresh();return;}busy=true;refresh();check.setAttribute('aria-busy','true');status.textContent='';
  try{const result=await save({version:policy.state.version,audioPriority:enabled});policy.update(result.policy);onChanged();}
  catch(error){status.textContent='Nicht gespeichert: '+error.message;onError(error);}
  finally{busy=false;check.setAttribute('aria-busy','false');refresh();}
 }
 check.onchange=()=>change(check.checked);if(button)button.onclick=()=>change(policy.state.audioPriority!==true);
 refresh();return{refresh,check,button};
}
