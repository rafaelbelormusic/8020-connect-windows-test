import {setControlIcon} from './control-icons.js';
import {parseRoomTarget} from './room-target.js';
export function mountRoomEntry({input,button,status,origin,invitationOrigin=origin,url,fixed=false,onTarget=()=>{},fetcher=(...args)=>fetch(...args),schedule=setTimeout,cancel=clearTimeout}){
 if(!input||!button)return;let generation=0,timer,controller,pendingLabel=null,state='new',text='';
 if(fixed){input.readOnly=true;button.value='join';}
 const draw=()=>{const pending=pendingLabel!==null,label=pending?pendingLabel:'Session starten';setControlIcon(button,'play',label);button.classList.add('room-entry-action');const caption=button.ownerDocument.createElement('span');caption.textContent=label;button.append(caption);button.setAttribute('aria-busy',String(pending));button.disabled=pending||state==='invalid'||fixed&&['new','checking'].includes(state);};
 const render=(next,message='')=>{state=next;text=message;button.dataset.targetState=state;status.textContent=fixed&&state==='new'?'Dieser Raum ist nicht verfügbar.':text;draw();};
 async function check(){const serial=++generation;cancel(timer);controller?.abort();const value=input.value.trim();if(!value){render('new');return;}let target;try{target=parseRoomTarget(value,{origins:[origin,invitationOrigin]});}catch(error){render('invalid',error.message);return;}
  render('checking');controller=new AbortController();try{const response=await fetcher(url(target),{signal:controller.signal,cache:'no-store'});if(!response.ok)throw Error('Raumprüfung derzeit nicht erreichbar. Beim Öffnen wird erneut geprüft.');const result=await response.json();if(typeof result.exists!=='boolean')throw Error('Raumantwort nicht bestätigt.');if(serial===generation){render(result.exists?'exists':'new');onTarget(result);return result;}}catch(error){if(serial===generation&&error.name!=='AbortError')render('unknown','Raumprüfung nicht erreichbar.');}}
 input.addEventListener('input',()=>{generation++;cancel(timer);controller?.abort();render('checking');timer=schedule(()=>void check(),250);});void check();return {check,pending(label){pendingLabel=label??null;draw();}};
}
