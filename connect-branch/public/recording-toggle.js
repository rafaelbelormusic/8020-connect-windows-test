export function renderRecordingToggle(button,{active=false,busy=false,stopping=false,allowed=false}={}){
 const recording=active&&!stopping;
 button.disabled=busy||stopping||!allowed;
 button.classList.toggle('recording-active',recording);
 button.setAttribute('aria-pressed',String(recording));
 const label=stopping?'Aufnahme wird beendet':busy?'Aufnahme wird vorbereitet':recording?'Aufnahme beenden':'Aufnahme starten';
 button.textContent='';
 button.setAttribute('aria-busy',String(busy||stopping));
 button.setAttribute('aria-label',label);
 button.title=label;
}
