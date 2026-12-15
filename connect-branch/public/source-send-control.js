import {setControlIcon} from './control-icons.js';
import {decorateVolumeFader} from './volume-fader.js';
// Host-only sender changes use the acknowledged participant-control path.
// The existing listening fader remains an independent local operation.
export function mountSourceSendControl({root,get,name,caption='OUT',hold=()=>{},error=()=>{},document:doc=root.ownerDocument}){
 const icon=doc.createElement('span'),gain=doc.createElement('input'),mute=doc.createElement('button');root.className='participant-send-row';icon.textContent=caption;icon.className='fader-direction';icon.title='Gesendetes Mikrofonsignal beim Gast';icon.setAttribute('aria-hidden','true');gain.type='range';gain.min=-60;gain.max=20;gain.step=1;gain.setAttribute('aria-label','OUT · Sendelautstärke beim Gast '+name);mute.type='button';mute.className='secondary icon-control';root.append(icon,gain,mute);const fader=decorateVolumeFader(gain,{document:doc});let busy=false,disposed=false;
 function refresh({settled=false}={}){const source=get();root.hidden=!source||disposed;const disabled=busy||disposed||!source||source.allowed===false;gain.disabled=mute.disabled=disabled;if(!source||disposed)return;
  if(!busy&&(settled||doc.activeElement!==gain)){const known=Number.isFinite(source.db);gain.value=String(known?source.db:0);fader.refresh();if(!known){fader.wrapper.children[1].textContent='?';gain.setAttribute('aria-valuetext','Noch nicht gemeldet');}gain.title=known?'OUT · Sendelautstärke beim Gast '+name:'Sendelautstärke noch nicht gemeldet';}
  setControlIcon(mute,'microphone',(source.muted?'Gastquelle einschalten: ':'Gastquelle stummschalten: ')+name,{off:source.muted});mute.setAttribute('aria-pressed',String(!source.muted));
 }
 async function run(action){const source=get();if(busy||disposed||!source||source.allowed===false)return;busy=true;hold(true);error('');root.setAttribute('aria-busy','true');refresh();try{await action(source);}catch(value){if(!disposed&&get())error(value.message);}finally{busy=false;root.setAttribute('aria-busy','false');hold(false);refresh({settled:true});}}
 gain.onchange=()=>{const value=Number(gain.value);return run(source=>source.gain(value));};mute.onclick=event=>{event?.stopPropagation?.();return run(source=>source.mute());};refresh();return{refresh,dispose(){disposed=true;hold(false);refresh({settled:true});}};
}
