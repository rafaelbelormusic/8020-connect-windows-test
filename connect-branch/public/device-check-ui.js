import{readyPreviewInputIds}from'./entry-media-order.js';
import {mountRequiredDeviceChoices} from './join-requirements.js';
import {mobileAudioDevices,mobileAudioId} from './mobile-audio-devices.js';
import {defaultMicrophone} from './default-microphone.js';
import {outputAvailability,outputDeviceLabel} from './output-targets.js';
import {isMobileClient} from './client-platform.js';
import {prepareCamerasForEntry} from './camera-entry.js';
import {fillChannelOptions,parseChannelSelection,validChannelSelection} from './channel-selection.js';
import {nativeAudioInputs,nativeInputFor} from './native-audio-input.js';
import {requestCameraFormat} from './camera-format.js';
import {setControlIcon} from './control-icons.js';
import {DeviceCheck} from './device-check.js';
import {enumerateWithRetry,nativeDeviceFallback} from './device-enumeration.js';
import {CameraPreview} from './camera-preview.js';
import {mountPreviewIdle} from './preview-idle.js';
import {PeakMeter} from './peak-meter.js';
export function mountDeviceCheck(root,{onSelection=()=>{},initial={},current=()=>null,allowMultipleCameras=()=>false}={}){
 if(!root)return;
 const mobile=isMobileClient();
 const cameraMaximum=()=>mobile&&!allowMultipleCameras()?1:8;
 const element=(tag,text)=>{const node=document.createElement(tag);if(text)node.textContent=text;return node;};
 const button=(text,title)=>{const node=element('button',text);node.type='button';node.className='secondary';node.title=title;node.setAttribute('aria-label',title);return node;};
 const initialChannels=initial.inputChannels??{},initialOutputChannels=initial.outputChannels??{},initialCameras=initial.cameras??[];let extraInitialized=false;const extraCameraRows=[];
 const inputs=element('div'),outputs=element('div');inputs.className=outputs.className='device-list';
 const status=element('p');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const refresh={disabled:false},tone=button('♫','Testton auf allen gewählten Ausgaben'),addInput=button('+','Audioeingang hinzufügen'),addOutput=button('+','Audioausgang hinzufügen');
 const reloadButtons=new Map(),reloadGroups=new Map();for(const [kind,label]of [['input','Audioeingänge neu laden'],['output','Audioausgänge neu laden'],['camera','Kameras neu laden']]){const control=button('',label);setControlIcon(control,'refresh',label);control.dataset.refreshSection=kind;control.disabled=true;reloadButtons.set(kind,control);}
 setControlIcon(addInput,'plus','Audioeingang hinzufügen');setControlIcon(addOutput,'plus','Audioausgang hinzufügen');setControlIcon(tone,'testTone','Testton auf allen gewählten Ausgaben');addInput.hidden=addOutput.hidden=mobile;
 let cameraEnabled=initial.cameraEnabled!==false;const camera=element('select');camera.setAttribute('aria-label','Videoquelle');const grid=element('div');grid.className='prejoin-device-grid';let cameraGroup,addCameraButton;for(const [title,nodes]of [['Audioeingang',[inputs,addInput]],['Audioausgang',[outputs,addOutput]],['Videoquelle',[camera]]]){const group=element('div'),heading=element('h3',title);if(nodes.length===2){const actions=element('span');actions.className='prejoin-source-actions';if(title==='Audioausgang')actions.append(tone);actions.append(reloadButtons.get(title==='Audioeingang'?'input':'output'),nodes[1]);heading.append(actions);group.append(heading,nodes[0]);reloadGroups.set(title==='Audioeingang'?'input':'output',group);}else{group.append(heading,...nodes);cameraGroup=group;group.id='camera-devices';const addCamera=button('+','Videoquelle hinzufügen');setControlIcon(addCamera,'plus','Videoquelle hinzufügen');addCameraButton=addCamera;heading.append(addCamera);addCamera.onclick=()=>{addCameraRow();publish();};}grid.append(group);}root.append(grid,status);document.getElementById('prejoin-camera')?.append(cameraGroup);
 const previewVideo=element('video');previewVideo.className='prejoin-camera-preview';previewVideo.setAttribute('aria-label','Kameravorschau');previewVideo.muted=true;previewVideo.autoplay=true;previewVideo.playsInline=true;previewVideo.hidden=true;const previewState=element('span');previewState.className='device-note';previewState.setAttribute('role','status');camera.after(previewVideo,previewState);
 // 6.12.2026: capture held to 1440p (camera-format.js) unless switched off here; stored per device with the other device preferences.
 const capSetting=element('label'),capBox=element('input');capSetting.className='camera-cap-setting';capBox.type='checkbox';capBox.checked=initial.cameraCap1440!==false;capSetting.title='Aus: volle Kameraauflösung (z. B. 4K), mehr Last auf diesem Gerät.';capSetting.append(capBox,element('span','Kamera auf 1440p begrenzen (spart Leistung)'));previewState.after(capSetting);
 const preview=new CameraPreview({video:previewVideo,format:track=>requestCameraFormat(track,{profile:'auto',cap:capBox.checked}),onState:(state,text)=>{previewState.textContent=text;previewVideo.dataset.state=state;}});
 const cameraToggle=button('','Kamera einschalten');cameraToggle.classList.add('prejoin-camera-toggle');const cameraActions=element('span');cameraActions.className='prejoin-source-actions';addCameraButton.before(cameraActions);cameraActions.append(reloadButtons.get('camera'),cameraToggle,addCameraButton);const renderCameraToggle=()=>{setControlIcon(cameraToggle,'camera',cameraEnabled?'Kamera ausschalten':'Kamera einschalten',{off:!cameraEnabled});cameraToggle.setAttribute('aria-pressed',String(cameraEnabled));};renderCameraToggle();reloadGroups.set('camera',cameraGroup);
 // Hidden or long unfocused window: the cameras are released until somebody looks again (preview-idle.js). Never while joining.
 let previewIdle=null;const previewPaused=()=>previewIdle?.paused===true&&!joining,showPreview=(owner,id,retry)=>previewPaused()?owner.pause(id,{current:previewPaused}):owner.select(id,{retry});
 const syncPreview=(retry=false)=>{syncCameraLimit();const pending=[];if(cameraEnabled&&active()&&document.getElementById('session')?.hidden!==false)pending.push(showPreview(preview,camera.value,retry));else preview.stop();for(const row of extraCameraRows){if(cameraEnabled&&active()&&document.getElementById('session')?.hidden!==false)pending.push(showPreview(row.preview,row.select.value,retry));else row.preview.stop();}return Promise.all(pending);};
 function syncCameraLimit(){const maximum=cameraMaximum();addCameraButton.hidden=maximum===1;let changed=false;while(extraCameraRows.length>maximum-1){const row=extraCameraRows.pop();row.preview.stop();row.node.remove();changed=true;}addCameraButton.disabled=extraCameraRows.length>=maximum-1;if(changed)publish(true);}
 function updateExtraCameraOptions(row,selected=row.select.value){const previous=selected;row.select.replaceChildren(new Option('—',''));for(const device of cameraDevices){const option=new Option(device.label||'Kamera',device.deviceId);option.disabled=device.deviceId===camera.value||extraCameraRows.some(other=>other!==row&&other.select.value===device.deviceId);row.select.append(option);}if(previous&&!cameraDevices.some(device=>device.deviceId===previous))row.select.append(new Option('Kamera · nicht verfügbar',previous));row.select.value=previous;}
 function addCameraRow(id=''){if(extraCameraRows.length>=cameraMaximum()-1)return;const node=element('div'),select=element('select'),video=element('video'),state=element('span'),remove=button('×','Videoquelle entfernen');setControlIcon(remove,'trash','Videoquelle entfernen');node.className='extra-camera-row';select.setAttribute('aria-label','Zusätzliche Videoquelle');video.className='prejoin-camera-preview';video.muted=true;video.playsInline=true;video.hidden=true;video.setAttribute('aria-label','Zusätzliche Kameravorschau');state.className='device-note';state.setAttribute('role','status');const cameraPreview=new CameraPreview({video,format:track=>requestCameraFormat(track,{profile:'auto',cap:capBox.checked}),onState:(_,text)=>state.textContent=text}),row={select,preview:cameraPreview,node};extraCameraRows.push(row);addCameraButton.disabled=extraCameraRows.length>=7;updateExtraCameraOptions(row,id);select.onchange=()=>{cameraEnabled=!!camera.value||extraCameraRows.some(row=>!!row.select.value);for(const other of extraCameraRows)updateExtraCameraOptions(other);renderCameraToggle();publish(true);syncPreview(true);};remove.onclick=()=>{cameraPreview.stop();extraCameraRows.splice(extraCameraRows.indexOf(row),1);addCameraButton.disabled=false;node.remove();publish(true);};node.append(select,remove,video,state);cameraGroup.append(node);syncPreview();}
 const outputIssues=new Map();let outputStatusText='';
 // Browser-authorized picker identities may be omitted by a later limited enumeration.
 const approvedOutputs=new Map();
 const rows=new Set();let initialized=false,devices=[],cameraDevices=[],listing=0,runSerial=0,sampleTimer=null,enabled=true,disposed=false,joining=false,joinInert=null;
 const active=()=>root.open!==false&&enabled&&!root.inert&&!disposed;
 const publish=(cameraChanged=false)=>onSelection({inputs:chosen('input'),outputs:chosen('output'),camera:camera.value||extraCameraRows.find(row=>row.select.value)?.select.value||'',cameras:[...new Set([camera.value,...extraCameraRows.map(row=>row.select.value)].filter(Boolean))],videoProfile:'auto',cameraCap1440:capBox.checked,inputChannels:Object.fromEntries([...rows].filter(row=>row.type==='input'&&row.select.value&&row.channel.value!=='').map(row=>[row.select.value,parseChannelSelection(row.channel.value)])),outputChannels:Object.fromEntries([...rows].filter(row=>row.type==='output'&&row.select.value&&row.select.value!=='__request_output__'&&row.channel.value!=='').map(row=>[row.select.value,parseChannelSelection(row.channel.value)])),...(cameraChanged?{cameraEnabled}:current()?.camera!==undefined?{camera:current().camera,cameras:current().cameras??[current().camera].filter(Boolean),cameraEnabled:current().cameraEnabled}: {})});
 cameraToggle.onclick=()=>{cameraEnabled=!cameraEnabled;renderCameraToggle();publish(true);syncPreview(true);};
 // Switching re-opens the previews with the new format; in a call app.js re-requests the cameras (cameraCap1440 counts as a camera change).
 capBox.onchange=()=>{publish();preview.stop();for(const row of extraCameraRows)row.preview.stop();syncPreview(true);};
 const chosen=type=>[...new Set([...rows].filter(row=>row.type===type).map(row=>row.select.value).filter(id=>id&&id!=='__request_output__'))];
 function channelOptions(row,count){if(!Number.isInteger(count)||count<1)return;fillChannelOptions(row.channel,count);}
 const checker=new DeviceCheck({onLevel:(id,value)=>{for(const row of rows)if(row.type==='input'&&row.select.value===id){row.meter.value=value.stopped?row.envelope.reset():row.envelope.update(value.peak,performance.now());row.meter.title=Number.isFinite(value.db)?Math.round(value.db)+' dBFS':'−∞ dBFS';row.meter.dataset.db=String(value.db);if(value.channelCount)channelOptions(row,value.channelCount);}},onState:(type,id,text)=>{for(const row of rows)if(row.type===type&&row.select.value===id){row.element.dataset.state=text;row.select.title=text;const opened=checker.inputs.get(id);if(type==='input'&&(opened?.analyser||opened?.nativeMeter)){channelOptions(row,opened.channelCount);if(row.channel.value!=='')try{Promise.resolve(checker.selectChannel(id,parseChannelSelection(row.channel.value))).catch(error=>{status.textContent=error.message;});}catch(error){status.textContent=error.message;}}if(text.startsWith('Nicht verfügbar:')||text.startsWith('Verzögert:'))status.textContent=text;}}});
 async function outputChannels(row){const serial=row.channelSerial=(row.channelSerial??0)+1,id=row.select.value;if(!id)return true;const availability=outputAvailability(chosen('output'),devices);if(availability.missing.includes(id)){row.channel.hidden=true;row.select.title=availability.fallback?'Systemausgabe · Ersatz':'Gerät nicht verfügbar';const option=[...row.select.options].find(option=>option.value===id);if(option)option.textContent=availability.fallback?'Systemausgabe · Ersatz':'Ausgewähltes Gerät';return true;}try{const count=await checker.outputChannelCount(id);if(serial!==row.channelSerial||!rows.has(row)||row.select.value!==id||disposed)return false;if(!Number.isInteger(count)||count<1)throw Error('Ausgangskanäle nicht bestätigt.');channelOptions(row,count);return true;}catch(error){if(serial===row.channelSerial)status.textContent=error.message;return false;}}
 function clearOutputIssue(row){if(!row.errorId)return;outputIssues.delete(row.errorId);delete row.errorId;if(status.textContent===outputStatusText){outputStatusText=[...outputIssues.values()].at(-1)??'';status.textContent=outputStatusText;}}
 function stop(){runSerial++;preview.stop();for(const row of extraCameraRows)row.preview.stop();checker.stop();clearInterval(sampleTimer);sampleTimer=null;}
 async function run(){
  const serial=++runSerial;if(document.getElementById('session')?.hidden===false){stop();return;}publish();if(!active()){stop();return;}status.textContent='';const ids=chosen('input');if(!ids.length){checker.stopMicrophones();return;}
  if(checker.inputs.size===ids.length&&ids.every(id=>checker.inputs.has(id))){if(sampleTimer===null)sampleTimer=setInterval(()=>checker.sample(),50);return;}
  if(sampleTimer===null)sampleTimer=setInterval(()=>checker.sample(),50);
  const results=await checker.microphones(ids,{continuous:true,inputChannels:Object.fromEntries([...rows].filter(row=>row.type==='input'&&row.channel.value!=='').map(row=>[row.select.value,parseChannelSelection(row.channel.value)]))});if(serial!==runSerial)return;if(!active()){stop();return;}
  if(results.some(result=>result.status==='rejected'))status.textContent='Ein Mikrofon konnte nicht geöffnet werden. Wähle das Gerät erneut oder erteile die Mikrofonfreigabe.';
  if(sampleTimer===null)sampleTimer=setInterval(()=>checker.sample(),50);
 }
 function options(row,requested){const kind=row.type==='input'?'audioinput':'audiooutput',raw=requested??row.select.value,previous=mobile?mobileAudioId(raw,devices,kind):row.type==='input'?(devices.find(device=>device.kind==='audioinput'&&device.nativeDeviceId===raw)?.deviceId??raw):raw;row.select.replaceChildren(new Option('—',''));for(const device of mobile?mobileAudioDevices(devices,kind):devices.filter(d=>d.kind===kind)){if(!device.deviceId)continue;const option=new Option(row.type==='output'?outputDeviceLabel(device,devices):device.label||'Systemgerät',device.deviceId);option.disabled=[...rows].some(other=>other!==row&&other.type===row.type&&other.select.value===device.deviceId);row.select.append(option);}if(row.type==='output'&&navigator.mediaDevices.selectAudioOutput)row.select.append(new Option('Weitere Ausgabegeräte …','__request_output__'));if(!mobile&&previous&&![...row.select.options].some(o=>o.value===previous)){const missing=new Option('Ausgewähltes Gerät',previous);missing.disabled=true;row.select.append(missing);}row.select.value=[...row.select.options].some(o=>o.value===previous)&& (previous||row.userChosen)?previous:((row.type==='input'?defaultMicrophone(devices.filter(device=>[...row.select.options].some(option=>option.value===device.deviceId&&!option.disabled))):'')||[...row.select.options].find(option=>option.value&&option.value!=='__request_output__'&&!option.disabled)?.value||'');}
 function updateOptions(type){for(const row of rows)if(!type||row.type===type)options(row);}
 const reloadBusy=new Set(),reloadEpoch=new Map();
 function reloadControls(){for(const[kind,control]of reloadButtons){control.disabled=disposed||reloadBusy.has(kind)||(!initialized&&refresh.disabled);control.setAttribute('aria-busy',String(reloadBusy.has(kind)));}}
 async function reloadSection(kind){
  const control=reloadButtons.get(kind);
  if(!control||reloadBusy.has(kind)||!active()||document.getElementById('session')?.hidden===false)return;
  if(!initialized){await refreshAll();return;}
  // Retire an older all-device read, without canceling another section's reload.
  if(refresh.disabled){listing++;refresh.disabled=false;}
  const catalogAtStart=listing,epoch=(reloadEpoch.get(kind)??0)+1,group=reloadGroups.get(kind),previousInert=group.inert;
  reloadEpoch.set(kind,epoch);reloadBusy.add(kind);control.dataset.state='pending';group.inert=true;reloadControls();
  const current=()=>!disposed&&active()&&document.getElementById('session')?.hidden!==false&&reloadEpoch.get(kind)===epoch&&catalogAtStart===listing;
  try{
   let found=await enumerateWithRetry(navigator.mediaDevices,{fallback:kind==='input'&&nativeAudioInputs.supported?error=>nativeDeviceFallback(nativeAudioInputs,[...devices.filter(d=>d.kind!=='audioinput'),...cameraDevices],error):undefined});
   if(kind==='input')found=await nativeAudioInputs.devices(found);
   if(!current())return;
   if(kind==='camera'){
    const selected=camera.value;cameraDevices=found.filter(device=>device.kind==='videoinput'&&device.deviceId);
    camera.replaceChildren(new Option('—',''));for(const device of cameraDevices)camera.append(new Option(device.label||'Kamera',device.deviceId));
    if(selected&&!cameraDevices.some(device=>device.deviceId===selected)){const missing=new Option('Ausgewählte Kamera',selected);missing.disabled=true;camera.append(missing);}camera.value=selected;
    for(const row of extraCameraRows)updateExtraCameraOptions(row);
    preview.stop();for(const row of extraCameraRows)row.preview.stop();
    await syncPreview(true);if(!current())return;
    if(!previewPaused()&&cameraEnabled&&((camera.value&&!preview.ready)||extraCameraRows.some(row=>row.select.value&&!row.preview.ready)))throw Error('Eine gewählte Kamera liefert noch kein Bild.');
   }else{
    const deviceKind=kind==='input'?'audioinput':'audiooutput',updated=found.filter(device=>device.kind===deviceKind);
    if(kind==='output'&&!updated.some(device=>device.deviceId))updated.push({kind:'audiooutput',deviceId:'default',label:'Systemausgabe'});
    devices=[...devices.filter(device=>device.kind!==deviceKind),...updated];updateOptions(kind);
    if(kind==='input'){
     checker.stopMicrophones();await run();if(!current())return;
     if(chosen('input').some(id=>!checker.inputs.has(id)))throw Error(status.textContent||'Ein gewählter Audioeingang ist nicht verfügbar.');
    }else{
     checker.stopTones();const outputRows=[...rows].filter(row=>row.type==='output');for(const row of outputRows){row.meter.value=0;clearOutputIssue(row);}
     const results=await Promise.all(outputRows.map(row=>outputChannels(row)));if(!current())return;
     if(results.some(result=>!result))throw Error(status.textContent||'Ein gewählter Audioausgang ist nicht verfügbar.');
    }
   }
   if(current()){if(status.dataset.reloadSection===kind){status.textContent='';delete status.dataset.reloadSection;}control.dataset.state='ready';setTimeout(()=>{if(reloadEpoch.get(kind)===epoch&&control.dataset.state==='ready')delete control.dataset.state;},1800);}
  }catch(error){if(current()){control.dataset.state='error';status.dataset.reloadSection=kind;status.textContent=error.message;}}
  finally{if(control.dataset.state==='pending')delete control.dataset.state;reloadBusy.delete(kind);group.inert=previousInert;reloadControls();}
 }
 function bindReloadButtons(){for(const[kind,control]of reloadButtons)control.onclick=()=>reloadSection(kind);}
 async function refreshAll(){try{await list();}finally{reloadControls();}}
 function add(type,id=''){
  if(mobile){const existing=[...rows].find(row=>row.type===type);if(existing)return existing;id=mobileAudioId(id,devices,type==='input'?'audioinput':'audiooutput');}
  const node=element('div');node.className='device-row compact-device-row';const select=element('select');select.setAttribute('aria-label',type==='input'?'Audioeingang':'Audioausgang');const channel=element('select');channel.setAttribute('aria-label',type==='input'?'Mikrofonkanal':'Ausgangskanal');channel.hidden=true;channel.append(new Option('Alle Kanäle',''));const meter=element('meter');meter.min=0;meter.max=1;meter.value=0;meter.setAttribute('aria-label',type==='input'?'Mikrofonpegel':'Testtonpegel');const remove=button('×',type==='input'?'Mikrofon entfernen':'Ausgabe entfernen');
  setControlIcon(remove,'trash',type==='input'?'Mikrofon entfernen':'Ausgabe entfernen');remove.hidden=mobile&&type==='output';const row={type,element:node,select,channel,meter,envelope:new PeakMeter()};rows.add(row);options(row,id);if([...select.options].some(option=>option.value===id))select.value=id;const savedChannels=type==='input'?initialChannels:initialOutputChannels,initialChannel=Object.hasOwn(savedChannels,select.value)?savedChannels[select.value]:savedChannels[id];if(initialChannel!==undefined&&validChannelSelection(initialChannel)){channel.append(new Option('Ausgewählte Kanäle',String(initialChannel)));channel.value=String(initialChannel);channel.hidden=false;}const icon=element('span');setControlIcon(icon,type==='input'?'microphone':'speaker',type==='input'?'Audioeingang':'Audioausgang');icon.classList.remove('icon-control');icon.classList.add('device-kind-icon');icon.setAttribute('aria-hidden','true');node.append(icon,select,channel,meter,remove);(type==='input'?inputs:outputs).append(node);
  select.onpointerdown=()=>{if(type==='input'&&select.options.length<=1)void requestDevices('audio');};
  select.onchange=async()=>{
   const choice=row.selection=Symbol();
   enabled=true;row.userChosen=true;clearOutputIssue(row);select.title='';select.removeAttribute('aria-invalid');delete row.element.dataset.state;
   if(type==='output'&&navigator.mediaDevices.selectAudioOutput&&select.value==='__request_output__'){
    const currentChoice=()=>row.selection===choice&&rows.has(row)&&active()&&select.value==='__request_output__';
    try{
     const output=await navigator.mediaDevices.selectAudioOutput();
     if(!currentChoice())return;
     if(typeof output?.deviceId!=='string'||!output.deviceId)throw Error('Audioausgang wurde nicht bestätigt.');
     const confirmed={kind:'audiooutput',deviceId:output.deviceId,label:typeof output.label==='string'?output.label:''};approvedOutputs.set(output.deviceId,confirmed);
     if(!devices.some(d=>d.kind==='audiooutput'&&d.deviceId===output.deviceId))devices.push(confirmed);
     options(row);select.value=output.deviceId;
    }catch(error){
     if(!currentChoice())return;
     select.value='';status.textContent='Audioausgang nicht gewählt: '+error.message;
    }
   }
   channel.value='';channel.hidden=true;updateOptions();publish();
   if(type==='input')void run();else void outputChannels(row);
  };
  channel.onchange=async()=>{channel.disabled=true;try{const opened=checker.inputs.get(select.value);if(type==='input'&&(opened?.analyser||opened?.nativeMeter))await checker.selectChannel(select.value,channel.value===''?null:parseChannelSelection(channel.value));publish();status.textContent='';}catch(error){const actual=checker.inputs.get(select.value)?.channel;channel.value=actual===null||actual===undefined?'':String(actual);status.textContent=error.message;}finally{channel.disabled=false;}};
  if(type==='output')void outputChannels(row);
  remove.onclick=()=>{clearOutputIssue(row);if(mobile){row.userChosen=true;select.value='';channel.value='';channel.hidden=true;void run();return;}rows.delete(row);node.remove();updateOptions();void run();};return row;
 }
 async function list({recoverPermissions=false,lateDevices}={}){const serial=++listing;let audioListError=null;refresh.disabled=true;reloadControls();try{const browserDevices=lateDevices??await enumerateWithRetry(navigator.mediaDevices,{fallback:nativeAudioInputs.supported?error=>nativeDeviceFallback(nativeAudioInputs,[...devices.filter(d=>d.kind!=='audioinput'),...cameraDevices],error):undefined,onLate:value=>{if(serial===listing&&!disposed&&!joining)void list({recoverPermissions,lateDevices:value});}});const found=await nativeAudioInputs.devices(browserDevices,{onError:error=>{audioListError=error;}});if(serial!==listing||disposed||joining)return;devices=found.filter(d=>d.kind==='audioinput'||d.kind==='audiooutput');for(const [id,confirmed]of approvedOutputs)if(!devices.some(d=>d.kind==='audiooutput'&&d.deviceId===id))devices.push(confirmed);cameraDevices=found.filter(d=>d.kind==='videoinput'&&d.deviceId);let selectedCamera=current()?.camera??(camera.options.length?camera.value:(initial.camera??null));const replaceMobileCamera=mobile&&(!!selectedCamera||recoverPermissions)&&!cameraDevices.some(device=>device.deviceId===selectedCamera)&&cameraDevices.length>0;if(recoverPermissions&&mobile){for(const row of rows)if(row.type==='input'&&!devices.some(device=>device.kind==='audioinput'&&device.deviceId===row.select.value))row.userChosen=false;if(replaceMobileCamera){cameraEnabled=true;renderCameraToggle();}}if(replaceMobileCamera)selectedCamera=cameraDevices[0].deviceId;if(initial.camera!==undefined)camera.dataset.chosen='true';camera.replaceChildren(new Option('—',''));for(const device of found.filter(d=>d.kind==='videoinput'&&d.deviceId))camera.append(new Option(device.label||'Kamera',device.deviceId));if(selectedCamera&&!cameraDevices.some(device=>device.deviceId===selectedCamera)){const missing=new Option('Ausgewählte Kamera',selectedCamera);missing.disabled=true;camera.append(missing);}camera.value=selectedCamera!==null&&(selectedCamera||camera.dataset.chosen)&&[...camera.options].some(o=>o.value===selectedCamera)?selectedCamera:(camera.options[1]?.value||'');if(!devices.some(d=>d.kind==='audiooutput'&&d.deviceId))devices.push({kind:'audiooutput',deviceId:'default',label:'Systemausgabe'});if(!initialized&&initial.inputs!==undefined){for(const id of initial.inputs)add('input',id);if(!initial.inputs.length){const empty=add('input',defaultMicrophone(devices));empty.userChosen=false;}for(const id of mobile?(initial.outputs?.length?initial.outputs.slice(0,1):['default']):initial.outputs??['default'])add('output',id);initial={};}else if(!initialized){add('input',defaultMicrophone(devices));add('output',devices.find(d=>d.kind==='audiooutput'&&d.deviceId==='default')?.deviceId||devices.find(d=>d.kind==='audiooutput')?.deviceId||'');}else updateOptions();initialized=true;
 const knownMobileCameras=mobile&&cameraDevices.some(device=>device.label);
 const availableExtra=id=>id!==camera.value&&(!knownMobileCameras||cameraDevices.some(device=>device.deviceId===id));
 let extrasChanged=false;
 if(!extraInitialized){
  extraInitialized=true;
  for(const id of initialCameras){
   if(!id||id===camera.value)continue;
   if(availableExtra(id))addCameraRow(id);
   else extrasChanged=true;
  }
 }
 for(const row of [...extraCameraRows]){
  if(knownMobileCameras&&row.select.value&&!availableExtra(row.select.value)){
   row.preview.stop();
   extraCameraRows.splice(extraCameraRows.indexOf(row),1);
   row.node.remove();
   addCameraButton.disabled=false;
   extrasChanged=true;
  }else updateExtraCameraOptions(row);
 }
 if(replaceMobileCamera||selectedCamera!==camera.value||extrasChanged)publish(true);
syncPreview();void run().catch(error=>{if(serial===listing&&!disposed)status.textContent=error.message;});if(serial===listing&&!disposed&&audioListError)status.textContent='Audioeingänge konnten nicht gelesen werden: '+audioListError.message;}catch(error){if(serial===listing&&!disposed)status.textContent='Geräte konnten nicht gelesen werden: '+error.message;}finally{if(serial===listing){refresh.disabled=false;reloadControls();}}}
 tone.onclick=async()=>{tone.disabled=true;status.textContent='Testton wird vorbereitet …';try{const availability=outputAvailability(chosen('output'),devices),result=await checker.tones(availability.ids,{outputCatalog:devices,outputChannels:availability.fallback?{}:Object.fromEntries([...rows].filter(row=>row.type==='output'&&row.channel.value!=='').map(row=>[row.select.value,parseChannelSelection(row.channel.value)]))});for(const row of rows)if(row.type==='output')row.meter.value=((checker.hasOutput?.(row.select.value)??checker.outputs.has(row.select.value))||availability.fallback&&availability.missing.includes(row.select.value)&&(checker.hasOutput?.('default')??checker.outputs.has('default')))?.06:0;status.textContent=result.some(r=>r.status==='rejected')?'Eine Ausgabe ist in diesem Browser nicht verfügbar.':'Testton läuft. Prüfe die Hörbarkeit an deinen Geräten.';setTimeout(()=>{for(const row of rows)if(row.type==='output')row.meter.value=0;},1400);}catch(error){status.textContent=error.message;}finally{tone.disabled=false;}};
 async function requestDevices(kind){let stream;try{stream=await navigator.mediaDevices.getUserMedia({audio:kind==='audio',video:kind==='video'});await list();}catch(error){status.textContent=error.message;}finally{stream?.getTracks().forEach(track=>track.stop());}}
 camera.onpointerdown=()=>{if(camera.options.length<=1)void requestDevices('video');};camera.onchange=()=>{camera.dataset.chosen='1';cameraEnabled=!!camera.value||extraCameraRows.some(row=>!!row.select.value);for(const row of extraCameraRows){if(row.select.value===camera.value){row.preview.stop();row.select.value='';}updateExtraCameraOptions(row);}renderCameraToggle();publish(true);syncPreview(true);};addInput.onclick=()=>add('input');addOutput.onclick=()=>add('output');bindReloadButtons();
 function permissionCaptureActive(event){
  const detail=event.detail;if(!detail||detail.active||!active()||document.getElementById('session')?.hidden===false)return;
  const kind=detail.kind==='microphone'?'audio':detail.kind==='camera'?'video':null;if(!kind||kind==='video'&&!cameraEnabled)return;
  const streams=kind==='audio'?[...checker.inputs.values()].map(input=>input.stream):[preview.stream,...extraCameraRows.map(row=>row.preview.stream)];
  if(streams.some(stream=>stream?.getTracks().some(track=>track.kind===kind&&track.readyState==='live'&&track.enabled&&!track.muted)))detail.active=true;
 }
 window.addEventListener('connect-permission-check',permissionCaptureActive);
 function resumeInputs(){
  if(!active())return;
  for(const [id,value]of checker.inputs){const context=value.context;if(context?.state!=='suspended'||value.resumePending)continue;value.resumePending=true;
   const failed=error=>{if(active()&&checker.inputs.get(id)===value&&value.context===context)status.textContent=error.message;};
   try{void Promise.resolve(context.resume()).catch(failed).finally(()=>{value.resumePending=false;});}catch(error){value.resumePending=false;failed(error);}
  }
 }
 for(const event of ['pointerdown','keydown'])window.addEventListener(event,resumeInputs,{capture:true});
 let pendingMicrophoneListing=null;
 window.addEventListener('connect-permission-state',event=>{
  if(!active())return;
  const task=list({recoverPermissions:mobile});
  if(event.detail?.kind!=='microphone')return;
  pendingMicrophoneListing=task;
  void task.finally(()=>{if(pendingMicrophoneListing===task)pendingMicrophoneListing=null;});
 });
 // Native permission sheets can temporarily occlude the main window. Do not
 // cancel and reopen the very media request that produced that sheet.
 const visibility=()=>{if(!document.hidden&&active()){void run();syncPreview();}};root.addEventListener('toggle',()=>{if(joining)return;if(active())void list();else stop();});window.addEventListener('pagehide',stop);document.addEventListener('visibilitychange',visibility);navigator.mediaDevices?.addEventListener('devicechange',()=>{if(joining)return;if(active())void list();else stop();});
 if(typeof mountPreviewIdle==='function')previewIdle=mountPreviewIdle({native:!!window.connectDesktop,onChange:()=>{if(!joining&&!disposed&&active())void syncPreview();}});
 if(root.open!==false)void refreshAll();
 async function ensureRequiredSelections(policy,{signal}={}){
  const abort=()=>{if(signal?.aborted)throw Object.assign(Error('Beitritt abgebrochen.'),{name:'AbortError'});};abort();
  const needs=selected=>policy?.requireMicrophone&&!selected.microphone||policy?.requireOutput&&!selected.output||policy?.requireCamera&&!selected.camera;
  const selected=()=>({microphone:chosen('input').some(id=>devices.some(d=>d.kind==='audioinput'&&d.deviceId===id)),output:chosen('output').some(id=>id==='default'||devices.some(d=>d.kind==='audiooutput'&&d.deviceId===id)),camera:cameraEnabled&&[camera.value,...extraCameraRows.map(r=>r.select.value)].some(id=>cameraDevices.some(d=>d.deviceId===id))});
  if(!needs(selected()))return;await list({recoverPermissions:true});abort();
  for(const[type,key]of[['input','requireMicrophone'],['output','requireOutput']])if(policy?.[key]&&!selected()[type==='input'?'microphone':'output']){const row=[...rows].find(r=>r.type===type)??add(type);row.userChosen=false;row.select.value='';options(row);}
  let cameraChanged=false;if(policy?.requireCamera&&!selected().camera){cameraEnabled=true;camera.value=cameraDevices.find(d=>d.deviceId===camera.value)?.deviceId??cameraDevices[0]?.deviceId??'';renderCameraToggle();cameraChanged=true;}
  publish(cameraChanged);await run();abort();if(cameraChanged)await syncPreview(true);abort();
 }
 function mountRequiredChoices(container,policy){return mountRequiredDeviceChoices({document,groups:reloadGroups,container,policy});}
 function releaseJoinControls(){joining=false;if(!joinInert)return;root.inert=joinInert.root;cameraGroup.inert=joinInert.camera;joinInert=null;}
 async function prepareAutomaticMicrophone({signal}={}){
  const row=[...rows].find(row=>row.type==='input');
  if(signal?.aborted||chosen('input').length||!active()||!navigator.mediaDevices||current()?.microphoneEnabled===false||
    initialized&&!row||row?.userChosen)return;
  // A fast tap can overtake the device listing launched by a confirmed grant.
  // Let it publish before joining freezes the prejoin device selectors.
  let finish,timer;
  const deadline=new Promise(resolve=>{
   finish=resolve;timer=setTimeout(finish,1000);
   signal?.addEventListener('abort',finish,{once:true});
  });
  try{await Promise.race([pendingMicrophoneListing??list(),deadline]);}
  finally{clearTimeout(timer);signal?.removeEventListener('abort',finish);}
 }

 syncCameraLimit();
 return {syncCameraLimit,ensureRequiredSelections,mountRequiredChoices,prepareAutomaticMicrophone,preparedInputIds(){return readyPreviewInputIds({selected:chosen('input'),inputs:checker.inputs,nativeInfo:nativeInputFor});},selectedDevices(){return{output:[...rows].some(row=>row.type==='output'&&row.select.value&&row.select.value!=='__request_output__'&&(row.select.value==='default'||devices.some(device=>device.kind==='audiooutput'&&device.deviceId===row.select.value))),microphone:chosen('input').some(id=>devices.some(device=>device.kind==='audioinput'&&device.deviceId===id)),camera:cameraEnabled&&[camera.value,...extraCameraRows.map(row=>row.select.value)].some(id=>!!id&&cameraDevices.some(device=>device.deviceId===id))};},async prepareForJoin({signal}={}){if(!cameraEnabled)return;const selected=[{id:camera.value,preview},...extraCameraRows.map(row=>({id:row.select.value,preview:row.preview}))].filter(entry=>entry.id);/* A join out of a paused window: its cameras come back first (preview-idle.js). */for(const entry of selected)if(entry.preview.pausedDevice===entry.id)void entry.preview.select(entry.id);return await prepareCamerasForEntry(selected.map(entry=>entry.preview),{signal});},pauseForJoin(){if(!joining){joinInert={root:root.inert,camera:cameraGroup.inert};root.inert=cameraGroup.inert=true;}joining=true;if(initialized)publish(true);enabled=false;listing++;refresh.disabled=false;reloadControls();runSerial++;checker.stopTones();clearInterval(sampleTimer);sampleTimer=null;},resume(){releaseJoinControls();enabled=true;void refreshAll();},takeInputs(){return checker.takeInputs(chosen('input'));},takeCameras(){const streams=[];if(cameraEnabled){const primary=preview.take();if(primary)streams.push({id:camera.value,stream:primary});for(const row of extraCameraRows){const stream=row.preview.take();if(stream)streams.push({id:row.select.value,stream});}}return streams;},outputState(id,state,error){for(const row of rows)if(row.type==='output'&&row.select.value===id){if(state==='error')row.errorId=id;else if(row.errorId===id)delete row.errorId;row.element.dataset.state=state;row.select.title=error?.message??(state==='fallback'?'Systemausgabe · Ersatz':state==='unavailable'?'Gerät nicht verfügbar':state==='ready'?'Ausgabe verbunden':state==='pending'?'Ausgabe wird verbunden …':'');if(state==='fallback'){row.channel.hidden=true;const option=[...row.select.options].find(option=>option.value===id);if(option)option.textContent='Systemausgabe · Ersatz';}row.select.setAttribute('aria-invalid',String(state==='error'||state==='unavailable'));}if(state==='error')outputIssues.set(id,error?.message??'Audioausgabe nicht verbunden.');else outputIssues.delete(id);if(state==='error'||status.textContent===outputStatusText){outputStatusText=[...outputIssues.values()].at(-1)??'';status.textContent=outputStatusText;}},channel(id,value,count){for(const row of rows)if(row.type==='input'&&row.select.value===id){channelOptions(row,count);row.channel.value=value===null?'':String(value);}},level(id,value){checker.onLevel(id,value);},stop(){releaseJoinControls();enabled=false;stop();},dispose(){window.removeEventListener('connect-permission-check',permissionCaptureActive);releaseJoinControls();disposed=true;stop();}};
}
