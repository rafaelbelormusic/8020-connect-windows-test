export function invitationAction({button,status,field,link,copy,privateOwner=false,schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id)}){
 let busy=false;
 return async()=>{
  if(busy)return;let timer;busy=true;button.disabled=true;button.textContent='Wird kopiert …';status.textContent='Einladungslink wird kopiert …';field.hidden=true;field.value='';
  try{const value=link();field.value=value;const operation=copy(value);await Promise.race([operation,new Promise((_,reject)=>{timer=schedule(()=>reject(Error('Kopieren nicht bestätigt.')),5000);})]);button.textContent='Link kopiert ✓';status.textContent=privateOwner?'Privater Gastgeberlink kopiert. Sicher aufbewahren und nicht an Schüler schicken.':'Einladungslink kopiert. Du kannst ihn jetzt einfügen.';if(['localhost','127.0.0.1'].includes(new URL(value).hostname))status.textContent+=' Achtung: Dieser lokale Testlink funktioniert auf anderen Geräten noch nicht.';}
  catch(error){button.textContent='Erneut kopieren';status.textContent='Automatisches Kopieren fehlgeschlagen. Markierten Link mit Cmd+C oder Strg+C kopieren.';field.hidden=false;field.focus();field.select();}
  finally{cancel(timer);busy=false;button.disabled=false;}
 };
}

export async function copyBrowserText(value,{document:doc=document,clipboard=navigator.clipboard,writeTimeoutMs=750}={}){
 // Prefer the supported HTTPS API: embedded browsers can report a successful
 // execCommand without updating the clipboard. The caller bounds pending writes.
 if(typeof clipboard?.writeText==='function'){
  let timer;try{await Promise.race([clipboard.writeText(value),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Zwischenablage antwortet nicht.')),writeTimeoutMs);})]);return;}catch{}finally{clearTimeout(timer);}
 }
 if(typeof doc.execCommand==='function'){
  const previous=doc.activeElement,field=doc.createElement('textarea');field.value=value;field.readOnly=true;field.setAttribute('aria-hidden','true');field.style.cssText='position:fixed;left:-9999px;top:0';doc.body.append(field);
  let copied=false;try{field.focus();field.select();copied=doc.execCommand('copy')===true;}finally{field.remove();previous?.focus?.({preventScroll:true});}
  if(copied)return;
 }
 throw Error('Kopieren in die Zwischenablage nicht bestätigt.');
}
