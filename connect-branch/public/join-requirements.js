export const joinRequirementOptions=Object.freeze({requireMicrophone:'Mikrofon für Beitritt erforderlich',requireCamera:'Kamera für Beitritt erforderlich',requireOutput:'Lautsprecher für Beitritt erforderlich'});
export function joinRequirementMessage(policy={},selected={}){
 const missing=[['requireCamera','camera','Kamera'],['requireMicrophone','microphone','Mikrofon'],['requireOutput','output','Lautsprecher']].filter(([key,device])=>policy[key]===true&&selected?.[device]!==true).map(([, ,name])=>name);
 return missing.length?'Vor Beitritt bitte '+(missing.length===1?missing[0]:missing.slice(0,-1).join(', ')+' & '+missing.at(-1))+' auswählen.':'';
}
const requirementMessages=new Set(Array.from({length:8},(_,mask)=>joinRequirementMessage({requireCamera:!!(mask&1),requireMicrophone:!!(mask&2),requireOutput:!!(mask&4)})).filter(Boolean));
export const isJoinRequirementMessage=message=>message==='Der Raum ist gesperrt.'||requirementMessages.has(message);

export function mountRequiredDeviceChoices({document,groups,container,policy}){
 const moved=[];for(const[kind,key]of[['input','requireMicrophone'],['output','requireOutput'],['camera','requireCamera']])if(policy?.[key]){const group=groups.get(kind);if(!group?.parentNode)continue;const marker=document.createComment('required-device-choice');group.before(marker);container.append(group);moved.push([group,marker]);}
 return()=>{for(const[group,marker]of moved)if(marker.parentNode){marker.before(group);marker.remove();}moved.length=0;};
}
export function showJoinRequirementPrompt(document,message,{deviceCheck,onContinue}={}){
 if(!isJoinRequirementMessage(message))return;
 const previous=document.getElementById('join-requirement-prompt');previous?.releaseDeviceChoices?.();previous?.close();previous?.remove();
 const dialog=document.createElement('dialog'),text=document.createElement('p'),close=document.createElement('button');dialog.id='join-requirement-prompt';dialog.className='panel join-requirement-prompt';dialog.setAttribute('aria-label',message);text.textContent=message;close.type='button';dialog.append(text);
 let restore;dialog.releaseDeviceChoices=()=>{restore?.();restore=null;};
 const policy={requireMicrophone:message.includes('Mikrofon'),requireCamera:message.includes('Kamera'),requireOutput:message.includes('Lautsprecher')},choose=Object.values(policy).some(Boolean)&&typeof deviceCheck?.mountRequiredChoices==='function';
 if(choose){const fields=document.createElement('div');fields.className='required-device-choices';dialog.append(fields);restore=deviceCheck.mountRequiredChoices(fields,policy);const join=document.createElement('button');join.type='button';join.textContent='Beitreten';join.onclick=()=>{dialog.releaseDeviceChoices();dialog.close();onContinue?.();};dialog.append(join);close.textContent='Abbrechen';}else close.textContent='OK';
 close.onclick=()=>dialog.close();dialog.append(close);dialog.addEventListener('close',()=>{dialog.releaseDeviceChoices();dialog.remove();});dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});document.body.append(dialog);dialog.showModal();(dialog.querySelector('select')??close).focus();return dialog;
}
