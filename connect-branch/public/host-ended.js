export const hostEndedMessage='Der Host hat den Call beendet.';
export function hostEndedDestination(home,base){const url=new URL(home,base);url.searchParams.set('host-ended','1');return url.href;}
export function showHostEndedPrompt(document,afterClose=()=>{}){
 document.getElementById('host-ended-prompt')?.remove();
 const dialog=document.createElement('dialog'),text=document.createElement('p'),button=document.createElement('button');
 dialog.id='host-ended-prompt';dialog.className='panel join-requirement-prompt';dialog.setAttribute('aria-label',hostEndedMessage);text.textContent=hostEndedMessage;button.type='button';button.textContent='OK';button.onclick=()=>dialog.close();dialog.append(text,button);dialog.addEventListener('close',()=>{dialog.remove();afterClose();});document.body.append(dialog);dialog.showModal();button.focus();return dialog;
}
export function consumeHostEndedNotice({location,history,document,afterClose=()=>{}}){
 const url=new URL(location.href);if(url.searchParams.get('host-ended')!=='1')return false;
 url.searchParams.delete('host-ended');history.replaceState(null,'',url.pathname+url.search+url.hash);showHostEndedPrompt(document,afterClose);return true;
}
export async function finishHostEnded({event,role,end,settle,safeToNavigate,home,base,navigate,prompt,prepareReturn=async()=>true}){
 const hostEnded=event?.code===4004&&role==='guest';let report;
 try{report=await end();}catch(error){if(!hostEnded)throw error;prompt();return {report:null,returned:false,cleanupError:error};}
 if(!hostEnded)return {report,returned:false};
 try{await settle();}catch(error){prompt();return {report,returned:false,cleanupError:error};}
 // A memory-only recording must remain available if durable storage failed.
 if(report.liveTracks||report.errors||!safeToNavigate()){prompt();return {report,returned:false};}
 let prepared=false;try{prepared=await prepareReturn();}catch{}if(!prepared){prompt();return {report,returned:false};}
 navigate(hostEndedDestination(home,base));return {report,returned:true};
}
