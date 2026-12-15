const {contextBridge,ipcRenderer}=require('electron');
// Transfer the browser-native port once; audio blocks do not traverse the
// isolated-world callback bridge or the lesson UI's event queue afterwards.
ipcRenderer.on('connect:native-audio-port',(event,value)=>{
 const port=event.ports?.[0];if(!port)return;
 if(typeof value?.id!=='string'||! /^[a-f0-9]{48}$/.test(value.id)){port.close();return;}
 window.postMessage({type:'8020-native-audio-port',id:value.id},window.location.origin,[port]);
});
contextBridge.exposeInMainWorld('connectDesktop',Object.freeze({
 audioReportReady:()=>ipcRenderer.invoke('connect:audio-report-ready'),
 appendSessionLog:(run,text)=>ipcRenderer.invoke('connect:append-session-log',run,text),
 saveDiagnosticReport:(kind,run,text)=>ipcRenderer.invoke('connect:save-diagnostic-report',kind,run,text),
 // The handler exists on macOS only.
 ...(process.platform==='darwin'?{networkJitter:()=>ipcRenderer.invoke('connect:network-jitter')}:{}),
 onAudioReport:callback=>{const listener=()=>callback();ipcRenderer.on('connect:audio-report',listener);return()=>ipcRenderer.removeListener('connect:audio-report',listener);},
 updateStatus:()=>ipcRenderer.invoke('connect:update-status'),
 installUpdate:()=>ipcRenderer.invoke('connect:update-install'),
 updateReady:value=>ipcRenderer.invoke('connect:update-ready',value),
 onUpdateState:callback=>{const listener=(_event,value)=>callback(value);ipcRenderer.on('connect:update-state',listener);return()=>ipcRenderer.removeListener('connect:update-state',listener);},
 onUpdatePrepare:callback=>{const listener=(_event,value)=>{if(typeof value?.id==='string'&&/^[a-f0-9]{48}$/.test(value.id))callback({id:value.id});};ipcRenderer.on('connect:update-prepare',listener);return()=>ipcRenderer.removeListener('connect:update-prepare',listener);},

 // Facts about this window from the main process, {v:1,focused,visible,minimized,appActive}: the page cannot tell by itself that another app is in front.
 windowState:()=>ipcRenderer.invoke('connect:window-state'),
 onWindowState:callback=>{const listener=(_event,value)=>callback(value);ipcRenderer.on('connect:window-state',listener);return()=>ipcRenderer.removeListener('connect:window-state',listener);},
 fitCallWindow:width=>ipcRenderer.invoke('connect:fit-call-window',width),
 fitStartWindow:height=>ipcRenderer.invoke('connect:fit-start-window',height),
 linkBrowsers:()=>ipcRenderer.invoke('connect:link-browsers'),
 linkOpen:(id,url)=>ipcRenderer.invoke('connect:link-open',id,url),
 sharedBrowserLink:url=>ipcRenderer.invoke('connect:shared-browser-link',url),
 sharedBrowserImportPasswords:source=>ipcRenderer.invoke('connect:shared-browser-import-passwords',typeof source==='string'?source:null),
 sharedBrowserOpen:()=>ipcRenderer.invoke('connect:shared-browser-open'),
 sharedBrowserState:()=>ipcRenderer.invoke('connect:shared-browser-state'),
 sharedBrowserArmAudio:source=>ipcRenderer.invoke('connect:shared-browser-arm-audio',source),
 sharedBrowserClose:()=>ipcRenderer.invoke('connect:shared-browser-close'),
 sharedBrowserSharing:value=>ipcRenderer.invoke('connect:shared-browser-sharing',value===true),
 sharedBrowserSyncDelay:ms=>ipcRenderer.invoke('connect:shared-browser-sync-delay',Number(ms)||0),
 browserLobbyParticipants:rows=>ipcRenderer.invoke('connect:browser-lobby-participants',rows),
 browserLobbyFrame:value=>ipcRenderer.send('connect:browser-lobby-frame',value),
 browserLobbyFailed:route=>ipcRenderer.send('connect:browser-lobby-failed',route),
 onBrowserLobbySelection:fn=>{const listener=(_event,value)=>fn(value);ipcRenderer.on('connect:browser-lobby-selection',listener);return()=>ipcRenderer.removeListener('connect:browser-lobby-selection',listener);},
 onSharedBrowserState:fn=>{const listener=(_event,value)=>fn(value);ipcRenderer.on('connect:shared-browser-state',listener);return()=>ipcRenderer.removeListener('connect:shared-browser-state',listener);},
 screenSources:()=>ipcRenderer.invoke('connect:screen-sources'),
 selectScreen:id=>ipcRenderer.invoke('connect:select-screen',id),
 savedScreens:()=>ipcRenderer.invoke('connect:saved-screens'),
 restoreScreen:id=>ipcRenderer.invoke('connect:restore-screen',id),
 recoverScreen:(id,ticket)=>ipcRenderer.invoke('connect:screen-recovery',id,ticket),
 cancelScreenRecovery:ticket=>ipcRenderer.invoke('connect:cancel-screen-recovery',ticket),
 captureHealthEvent:value=>ipcRenderer.invoke('connect:capture-health',value),
 screenActive:(id,enabled)=>ipcRenderer.invoke('connect:screen-active',id,enabled),
 forgetScreens:ids=>ipcRenderer.invoke('connect:forget-screens',ids),
 mediaActivity:active=>ipcRenderer.invoke('connect:media-activity',active),
 nativeAudioList:()=>ipcRenderer.invoke('connect:native-audio-list'),
 nativeAudioOutputList:()=>ipcRenderer.invoke('connect:native-audio-output-list'),
 nativeAudioStart:input=>ipcRenderer.invoke('connect:native-audio-start',input),
 nativeAudioReceiveStart:input=>ipcRenderer.invoke('connect:native-audio-start',{...input,transport:'native-receive'}),
 nativeAudioReceiveStats:id=>ipcRenderer.invoke('connect:native-audio-receive-stats',id),
 nativeAudioReceiveControl:(id,value)=>ipcRenderer.invoke('connect:native-audio-receive-control',id,value),
 nativeAudioPort:id=>ipcRenderer.invoke('connect:native-audio-port',id),
 nativeAudioActivate:id=>ipcRenderer.invoke('connect:native-audio-activate',id),
 nativeAudioStop:id=>ipcRenderer.invoke('connect:native-audio-stop',id),
 nativeAudioMute:(id,muted)=>ipcRenderer.invoke('connect:native-audio-mute',id,muted),
 nativeAudioSignal:(id,value)=>ipcRenderer.invoke('connect:native-audio-signal',id,value),
 nativeAudioAddPeer:(id,peer)=>ipcRenderer.invoke('connect:native-audio-add-peer',id,peer),
 nativeAudioRemovePeer:(id,value)=>ipcRenderer.invoke('connect:native-audio-remove-peer',id,value),
 nativeAudioAck:(id,delivery)=>ipcRenderer.send('connect:native-audio-ack',id,delivery),
 onNativeAudio:callback=>{const listener=(_event,value)=>callback(value);ipcRenderer.on('connect:native-audio-data',listener);return()=>ipcRenderer.removeListener('connect:native-audio-data',listener);},
 recordingStreamStart:input=>ipcRenderer.invoke('connect:recording-stream-start',input),
 recordingStreamWrite:(id,sequence,bytes)=>ipcRenderer.invoke('connect:recording-stream-write',id,sequence,bytes),
 recordingStreamFinish:(id,metadata)=>ipcRenderer.invoke('connect:recording-stream-finish',id,metadata),
 recordingStreamAbort:id=>ipcRenderer.invoke('connect:recording-stream-abort',id),
 trashHistoryRecording:id=>ipcRenderer.invoke('connect:recording-history-trash',id),
 previewHistoryRecording:id=>ipcRenderer.invoke('connect:recording-history-preview',id),
 uploadHistoryRecordingSource:id=>ipcRenderer.invoke('connect:recording-history-upload-source',id),
 closeHistoryPreview:()=>ipcRenderer.invoke('connect:recording-history-preview-close'),
 recordingHistory:room=>ipcRenderer.invoke('connect:recording-history-list',room),
 openHistoryRecording:id=>ipcRenderer.invoke('connect:recording-history-open',id),
 recordingRecoveries:()=>ipcRenderer.invoke('connect:recording-recovery-list'),
 openRecoveredRecording:id=>ipcRenderer.invoke('connect:recording-recovery-open',id),
 recordingFolderStatus:()=>ipcRenderer.invoke('connect:recording-folder-status'),
 chooseRecordingFolder:()=>ipcRenderer.invoke('connect:recording-folder-choose'),
 onRecordingDownload:callback=>{const listener=(_event,value)=>callback(value);ipcRenderer.on('connect:recording-download',listener);return()=>ipcRenderer.removeListener('connect:recording-download',listener);},
 capabilities:()=>ipcRenderer.invoke('connect:capabilities'),
 permissions:()=>ipcRenderer.invoke('connect:permissions-open'),
 permissionStatus:()=>ipcRenderer.invoke('connect:permission-status'),
 copyInvitation:room=>ipcRenderer.invoke('connect:copy-invitation',room),
 copyOwnerInvitation:(room,key)=>ipcRenderer.invoke('connect:copy-owner-invitation',room,key),
 shareReady:id=>ipcRenderer.invoke('connect:share-ready',id),
 stopShare:()=>ipcRenderer.invoke('connect:stop-share'),
 requestControl:peer=>ipcRenderer.invoke('connect:request-control',{id:peer.id,name:peer.name}),
 lease:peer=>ipcRenderer.invoke('connect:control-lease',peer),
 input:(peer,packet)=>ipcRenderer.send('connect:control-input',peer,packet),
 revoke:()=>ipcRenderer.invoke('connect:control-revoke'),
 askControl:peer=>ipcRenderer.invoke('connect:ask-control',{id:peer.id,name:peer.name}),
 controlShortcuts:steering=>ipcRenderer.invoke('connect:control-shortcuts',steering===true),
 onControl:callback=>{const listener=(_event,value)=>callback(value);ipcRenderer.on('connect:control-state',listener);return()=>ipcRenderer.removeListener('connect:control-state',listener);},
 // Connect Pro: the host's 80/20 account. Only e-mail, plan and short passes reach the page, never the app's access.
 account:Object.freeze({status:()=>ipcRenderer.invoke('connect:account-status'),signIn:input=>ipcRenderer.invoke('connect:account-sign-in',{ops:input?.ops===true}),cancelSignIn:()=>ipcRenderer.invoke('connect:account-cancel'),signOut:()=>ipcRenderer.invoke('connect:account-sign-out'),getPass:()=>ipcRenderer.invoke('connect:account-pass'),requestPro:()=>ipcRenderer.invoke('connect:account-request-pro')})
}));

// Native window controls live in the isolated preload, never in guest-controlled call UI.
if(process.platform==='darwin')window.addEventListener('DOMContentLoaded',()=>{

 const bar=document.createElement('div');bar.id='connect-window-bar';const title=document.createElement('span');title.textContent='80/20 Connect';const actions=document.createElement('div');actions.id='connect-window-actions';bar.append(title,actions);document.body.prepend(bar);
 const shapes={eye:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4"/>',unlocked:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 7.5-2"/>'};let state,busy=false;
 const buttons=[];function refresh(){for(const {button,key,kind}of buttons){const value=state[key];button.setAttribute('aria-pressed',String(value));button.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+shapes[kind==='lock'&&!value?'unlocked':kind]+(kind==='eye'&&!value?'<path d="m3 3 18 18"/>':'')+'</svg>';button.disabled=busy;}}
 for(const [key,kind,label]of [['captureVisible','eye','Fenster in Bildschirmaufnahmen anzeigen'],['pinned','lock','Fenster immer im Vordergrund']]){const button=document.createElement('button');button.type='button';button.dataset.kind=kind;button.setAttribute('aria-label',label);button.title=label;button.disabled=true;buttons.push({button,key,kind});actions.append(button);button.onclick=async()=>{if(busy||!state)return;busy=true;refresh();try{state=await ipcRenderer.invoke('connect:window-presentation-change',key,!state[key]);bar.removeAttribute('aria-label');}catch(error){bar.setAttribute('role','alert');bar.setAttribute('aria-label',error.message);button.title=error.message;}finally{busy=false;refresh();}};}
 ipcRenderer.invoke('connect:window-presentation').then(value=>{state=value;refresh();}).catch(error=>{bar.setAttribute('role','alert');bar.setAttribute('aria-label',error.message);});
});
