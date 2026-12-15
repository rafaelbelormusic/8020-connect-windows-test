import {setControlIcon} from './control-icons.js';
export function mountBugReport({button,save,document:doc=document}){
 setControlIcon(button,'bug','Fehler melden');button.type='button';let dialog=null;
 function open(){if(dialog?.isConnected){dialog.querySelector('textarea').focus();return;}
  dialog=doc.createElement('dialog');dialog.className='panel bug-report';dialog.setAttribute('aria-label','Fehler melden');
  const text=doc.createElement('textarea'),actions=doc.createElement('div'),commit=doc.createElement('button'),close=doc.createElement('button'),status=doc.createElement('p');text.setAttribute('aria-label','Fehlerbeschreibung');text.placeholder='Was ist passiert? Keine Namen oder Zugangsdaten.';text.maxLength=2000;commit.type=close.type='button';setControlIcon(commit,'check','Im Prüfbericht speichern');setControlIcon(close,'close','Abbrechen');status.setAttribute('role','status');actions.className='bug-report-actions';actions.append(commit,close);dialog.append(text,actions,status);doc.body.append(dialog);let busy=false,savedText=null;text.addEventListener('input',()=>{if(!busy){commit.disabled=text.value===savedText;status.textContent='';commit.classList.remove('confirmed');}});
  const dismiss=()=>{if(busy)return;dialog.close();dialog.remove();dialog=null;button.focus();};close.onclick=dismiss;dialog.addEventListener('cancel',event=>{event.preventDefault();dismiss();});dialog.addEventListener('click',event=>{if(event.target!==dialog)return;const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dismiss();});
  commit.onclick=async()=>{if(busy)return;busy=true;commit.disabled=true;text.disabled=true;status.textContent='Wird gespeichert …';try{const result=await save(text.value);text.value=result.text;savedText=result.text;status.textContent='Im Prüfbericht gespeichert ✓';setControlIcon(commit,'check','Gespeichert');commit.classList.add('confirmed');}catch(error){status.textContent=error.message;}finally{busy=false;text.disabled=false;commit.disabled=text.value===savedText;}};
  dialog.showModal();text.focus();
 }
 button.onclick=open;return{open};
}
