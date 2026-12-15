import{setControlIcon}from'./control-icons.js';
export function recordingFolderName(folder){return folder?.split(/[\\/]/).filter(Boolean).at(-1)||folder||'Aufnahmeordner wählen';}
export function mountRecordingFolder({root,status,button,native,allowed=()=>true}){
 if(!native?.recordingFolderStatus||!native?.chooseRecordingFolder)return;
 root.hidden=false;let busy=false,generation=0;
 const controls=()=>{button.disabled=busy||!allowed();button.setAttribute('aria-busy',String(busy));setControlIcon(button,'search',busy?'Aufnahmeordner wird gewählt …':'Aufnahmeordner ändern');};
 const show=value=>{status.textContent=recordingFolderName(value.folder);status.title=value.folder||'';status.dataset.available=String(value.available===true);};
 async function refresh(){const current=++generation;try{const value=await native.recordingFolderStatus();if(current===generation&&!busy)show(value);}catch(error){if(current===generation&&!busy)status.textContent='Aufnahmeordner nicht bestätigt: '+error.message;}finally{controls();}}
 button.onclick=async()=>{if(busy||!allowed())return;busy=true;++generation;controls();try{show(await native.chooseRecordingFolder());}catch(error){status.textContent='Aufnahmeordner nicht geändert: '+error.message;}finally{busy=false;controls();}};
 controls();
 void refresh();return{refresh};
}
