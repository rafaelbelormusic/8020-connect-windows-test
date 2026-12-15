import {settingLabel} from './setting-option.js';
export function mountWaitingSoundSetting({button,root,status,sound,room,storage,document:doc=document}){
 const label=doc.createElement('label'),toggle=doc.createElement('input');label.id='arrival-sound-setting';label.className='setting-switch';toggle.id=button.id;toggle.type='checkbox';toggle.setAttribute('role','switch');toggle.setAttribute('aria-label','Warteraum-Hinweiston');label.append(toggle);settingLabel(label,'waitingSound','Warteraum-Hinweiston',doc);button.remove();root.prepend(label,status);
 const key=()=> '8020-waiting-sound:'+(room()??'');
 function sync(){try{toggle.checked=storage.getItem(key())!=='off';}catch{toggle.checked=true;}}
 async function arm(){sync();if(toggle.checked)await sound.arm();}
 toggle.onchange=async()=>{const enabled=toggle.checked;status.textContent='';try{storage.setItem(key(),enabled?'on':'off');if(enabled)await sound.arm();}catch(error){status.textContent='Hinweiston nicht verfügbar: '+error.message;}};
 sync();return{sync,arm,play(){sync();return toggle.checked?sound.play():Promise.resolve();}};
}
