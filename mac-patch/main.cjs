const{browserHistory}=require('./browser-history.cjs');
const{browserTabSession}=require('./browser-tab-session.cjs');
const{linkBrowsers}=require('./link-browsers.cjs');
const{registerSharedBrowser}=require('./shared-browser.cjs');
const{browserPasswordTools}=require('./browser-passwords.cjs');
const{browserCookieSessions}=require('./browser-cookie-session.cjs');
const {appUpdates}=require('./app-updates.cjs');
const {updateCheckMenu}=require('./update-check-menu.cjs');
const {audioReportMenu}=require('./audio-report-menu.cjs');
const {accountStore,registerAccountStore}=require('./account-store.cjs');
const {diagnosticReports}=require('./diagnostic-reports.cjs');
const {networkJitter}=require('./network-jitter.cjs');
const {sessionLog}=require('./session-log.cjs');
const {NETEQ_BACKLOG_TRIAL}=require('./audio-trials.cjs');
const {chromeCompanion}=require('./chrome-companion.cjs');
const {appAudio}=require('./app-audio.cjs');let chromeSoundStop=null;
const {runAudioHygiene}=require('./audio-hygiene.cjs');
const{nativeFinalReportEnvironment}=require('./native-final-reports.cjs');
const {updatePreparation}=require('./update-prepare.cjs');
const {probeNavigation,requestedProbe}=require('./probe-navigation.cjs');
const {windowPresentation}=require('./window-presentation.cjs');
const {startWindowFit}=require('./start-window.cjs');
const {windowState}=require('./window-state.cjs');
const {createCrashReload}=require('./crash-reload.cjs');const {windowActivity}=require('./window-activity.cjs');
const {screenMemory,screenIdentity}=require('./screen-memory.cjs');
const {screenSourceCatalog}=require('./screen-source-catalog.cjs');
const {registerScreenRecovery}=require('./register-screen-recovery.cjs');
const { app, BrowserWindow, BrowserView, session, dialog, desktopCapturer, screen, systemPreferences, ipcMain, globalShortcut, powerMonitor, Menu, shell, clipboard, MessageChannelMain, utilityProcess, protocol, safeStorage, net } = require('electron');
const { schoolSiteUrl } = require('./school-site.cjs');
const { BaseWindow, WebContentsView } = require('./legacy-views.cjs').legacyViews(require('electron'));
const path=require('node:path');
const {URL}=require('node:url');
const {recordingWriter,registerRecordingWriter}=require('./recording-writer.cjs');
const {recordingJournal}=require('./recording-journal.cjs');
const {recordingFinalizerWorker}=require('./recording-finalizer-worker.cjs');
const {recordingRecovery}=require('./recording-recovery.cjs');
const {recordingPreview}=require('./recording-preview.cjs');
protocol.registerSchemesAsPrivileged([{scheme:'connect-recording',privileges:{standard:true,secure:true,stream:true,supportFetchAPI:true,corsEnabled:true}}]);
const {recordingFolder,recordingDownloads}=require('./recording-folder.cjs');
const {downloadFolder}=require('./download-folder.cjs');
const {appMediaPermission}=require('./app-media-permission.cjs');
const {permissionAudit}=require('./permission-audit.cjs');
const {randomBytes}=require('node:crypto');
const {ControlAuthority}=require('./control-authority.cjs');
const {nativeAdapter}=require('./native-adapter.cjs');
const {nativeAudioProcess}=require('./native-audio-process.cjs');
const {registerNativeAudioStreams}=require('./native-audio-streams.cjs');
const {captureHandler}=require('./capture-handler.cjs');
const {permissionService,permissionSetup}=require('./permissions.cjs');
const {copyInvitation}=require('./invitation.cjs');
const {controlBinary,controlBounds,sharedDisplay}=require('./platform.cjs');
const { validatedServer, configuredServer,configuredInvitationServer, sameOrigin: matchesOrigin } = require('./config.cjs');
function directQaUtility(child){
 if(directOpusNativeTest){const fs=require('node:fs');for(const[kind,stream]of[['stderr',child.stderr],['stdout',child.stdout]]){let bytes=0;stream?.on('data',chunk=>{if(bytes>=65536)return;const body=Buffer.from(chunk).subarray(0,65536-bytes);bytes+=body.length;fs.appendFileSync(path.join(app.getPath('userData'),'direct-utility-'+kind+'.log'),body,{mode:0o600});});}child.on('exit',code=>fs.appendFileSync(path.join(app.getPath('userData'),'direct-utility-exits.jsonl'),JSON.stringify({at:Date.now(),code})+'\n',{mode:0o600}));}
 return child;
}
let server,invitationServer,normalNativeAudio=false,invalidEndpoint=false,localTest=false,testProfile='',reservePairTest=false,virtualGuardTest=false,qaVirtualBrowserRequested=false,lowLatencyNativeTest=false,directOpusNativeTest=false;
try{let embedded;if(app.isPackaged){try{embedded=JSON.parse(require('node:fs').readFileSync(path.join(process.resourcesPath,'service-endpoint.json'),'utf8'));}catch(error){if(error.code!=='ENOENT')throw error;}}server=configuredServer({packaged:app.isPackaged,embedded,override:process.env.CONNECT_URL});invitationServer=configuredInvitationServer({server,embedded});localTest=embedded?.profile==='local-test';normalNativeAudio=app.isPackaged&&process.platform==='darwin'&&!localTest&&embedded?.nativeAudioProtocol===1&&server?.protocol==='https:';if(localTest&&embedded.testProfile!==undefined){if(typeof embedded.testProfile!=='string'||! /^[a-z0-9-]{1,48}$/.test(embedded.testProfile))throw Error('Ungültiges Testprofil.');testProfile=embedded.testProfile;}if(localTest&&embedded.qaReserveComparison!==undefined){if(![false,true,14,9].includes(embedded.qaReserveComparison)||embedded.qaReserveComparison&&embedded.testProfile!=='native-rtp-silent')throw Error('Invalid private reserve comparison.');reservePairTest=embedded.qaReserveComparison;}if(localTest&&embedded.qaRecoveryGuard!==undefined){if(embedded.qaRecoveryGuard!==true||testProfile!=='native-rtp-virtual-archive')throw Error('Invalid private virtual guard.');virtualGuardTest=true;}if(embedded?.qaDirectHardwareAudio!==undefined){if(!localTest||embedded.qaDirectHardwareAudio!==true||testProfile!=='native-rtp-virtual-archive')throw Error('Invalid private direct hardware audio profile.');lowLatencyNativeTest=true;}if(embedded?.qaDirectOpus!==undefined){if(!lowLatencyNativeTest||embedded.qaDirectOpus!==true||server?.origin!=='http://127.0.0.1:64779')throw Error('Invalid private direct Opus profile.');directOpusNativeTest=true;}qaVirtualBrowserRequested=localTest&&embedded.qaVirtualBrowserOutput===true;}
catch{server=null;invalidEndpoint=true;}
if(localTest)app.setPath('userData',path.join(app.getPath('appData'),'8020 Connect Local Test'+(testProfile?' '+testProfile:'')+(directOpusNativeTest?' direct-opus-r1830':'')));
const nativeRtpTest=localTest&&['native-rtp','native-rtp-silent','native-rtp-virtual','native-rtp-virtual-archive','native-rtp-silent-async'].includes(testProfile);
const silentNativeTest=nativeRtpTest&&['native-rtp-silent','native-rtp-silent-async'].includes(testProfile);
const asyncNativeTest=nativeRtpTest&&testProfile==='native-rtp-silent-async';
const virtualNativeArchive=nativeRtpTest&&testProfile==='native-rtp-virtual-archive';
const virtualNativeTest=nativeRtpTest&&(testProfile==='native-rtp-virtual'||virtualNativeArchive);
const qaVirtualBrowserOutput=virtualNativeArchive&&qaVirtualBrowserRequested&&server?.hostname==='127.0.0.1';
if(silentNativeTest||virtualNativeTest&&!qaVirtualBrowserOutput)app.commandLine.appendSwitch('mute-audio');
let window,indicator,selectedShare=null,probeNavigator,pendingProbeArguments=process.argv;
let browserPlaces=null;
let control,permissions,recordingFiles,nativeAudio,updates,sharedBrowser,googleChrome,quittingWithRecording=false,quittingAfterBrowser=false;
const primaryInstance=app.requestSingleInstanceLock();
if(!primaryInstance)app.quit();
// After an output device freeze WebRTC would play the piled-up audio late for
// ten seconds. Drop that backlog at once: measured 1.9 s -> 0.24 s.
if(!nativeRtpTest)app.commandLine.appendSwitch('force-fieldtrials',NETEQ_BACKLOG_TRIAL);
// Google's newer sign-in (FedCM, used by e.g. Chordify) needs browser UI an embedded browser does not have:
// the click did nothing at all (Rafael 28.11.2026). Without FedCM, Google's sign-in uses its in-page
// window, which works here.
app.commandLine.appendSwitch('disable-features','FedCm');
app.on('second-instance',(_event,argv)=>{if(requestedProbe(argv)){pendingProbeArguments=argv;void probeNavigator?.request(argv).catch(error=>console.error('Audio-Prüfung:',error.message));}if(!window||window.isDestroyed())return;if(window.isMinimized())window.restore();window.show();window.focus();});
// Every web view (tabs, sign-in popups, the app itself) identifies exactly like
// Google Chrome, so Google and Cloudflare-protected sign-ins accept it.
try{app.userAgentFallback=require('./browser-address.cjs').chromiumUserAgent(app.userAgentFallback);}catch{}
if(primaryInstance)app.whenReady().then(async () => {
  const sameOrigin = value => !!server && matchesOrigin(value, server);
  const audit=localTest?permissionAudit(value=>require('node:fs').writeFileSync(path.join(app.getPath('userData'),'permission-audit.json'),JSON.stringify(value),{mode:0o600})):()=>{};
  const mediaPermission=appMediaPermission({platform:process.platform,systemPreferences});
  session.defaultSession.setPermissionCheckHandler((contents,permission,origin,details)=>{const trusted=contents===window?.webContents&&sameOrigin(origin),mainFrame=details.isMainFrame===true;const allowed=trusted&&mainFrame&&(permission==='media'&&mediaPermission.check(details.mediaType)||permission==='speaker-selection'||permission==='fullscreen'||(permission==='display-capture'&&(process.platform!=='darwin'||systemPreferences.getMediaAccessStatus('screen')==='granted')));audit('check',permission,{trusted,mainFrame,allowed});return allowed;});
  session.defaultSession.setPermissionRequestHandler(async (contents, permission, callback, details) => {
    audit('request',permission,{trusted:contents===window?.webContents&&sameOrigin(details.requestingUrl??contents.getURL()),mainFrame:details.isMainFrame===true});
    if(contents!==window?.webContents || details.isMainFrame!==true || !sameOrigin(details.requestingUrl ?? contents.getURL()))return callback(false);
    if(permission==='display-capture'){const allowed=process.platform!=='darwin'||systemPreferences.getMediaAccessStatus('screen')==='granted';if(!allowed)permissions?.show();return callback(allowed);}
    if(permission==='speaker-selection'||permission==='fullscreen')return callback(true);
    if(permission!=='media')return callback(false);
    try{const allowed=await mediaPermission.request(details.mediaTypes??[]);callback(allowed&&contents===window?.webContents&&sameOrigin(contents.getURL()));}catch{callback(false);}
  });
  const nativeName=controlBinary(process.platform);
  const nativePath=app.isPackaged?path.join(process.resourcesPath,'native',nativeName??'unsupported'):path.join(__dirname,'..','dist','native',nativeName??'unsupported');
  const trusted=event=>event.sender===window?.webContents && event.senderFrame===window.webContents.mainFrame && sameOrigin(event.senderFrame.url);
  const notify=value=>{
    if(window && !window.isDestroyed())window.webContents.send('connect:control-state',value);
    if(!value.active){const previous=indicator;indicator=null;if(previous&&!previous.isDestroyed())previous.destroy();return;}
    // A pause only updates the state; the window with its stop button stays as it is.
    if(!indicator)showIndicator(value.name);
  };
  // The notice stays while the consent lasts, paused or not: only its button (or Ctrl + Alt + Escape) ends the control,
  // closing the window does not (Rafael, 16.12.2026). Should it go anyway, it comes back.
  const showIndicator=rawName=>{
    indicator=new BrowserWindow({width:390,height:170,resizable:false,minimizable:true,alwaysOnTop:true,skipTaskbar:true,title:'Steuerung aktiv',webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true,preload:path.join(__dirname,'indicator.cjs')}});
    const name=String(rawName).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    // Without a visible notice nobody may steer this computer: a notice that cannot be shown ends the control.
    indicator.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent('<!doctype html><html lang="de"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><body style="background:#121921;color:#fff;font:16px system-ui;padding:12px"><strong>'+name+' steuert diesen Computer</strong><p>Läuft, bis du oder '+name+' sie beendet. Sofort beenden: Knopf unten oder Ctrl + Alt + Escape</p><button id="stop">Steuerung sofort beenden</button></body></html>')).catch(()=>control.revoke('Steuerungsanzeige konnte nicht geladen werden'));
    const statusWindow=indicator;
    statusWindow.on('close',event=>{if(control.grant)event.preventDefault();});
    statusWindow.on('closed',()=>{if(indicator!==statusWindow)return;indicator=null;if(control.grant)showIndicator(control.grant.name);});
  };
  const adapter=nativeAdapter(nativePath);
  // One consent question. Asked before any sharing when the teacher asks while nothing is shared: only after
  // „Kontrolle erlauben“ does the app share the main screen, and that following grant asks no second time (16.12.2026).
  let preconfirmed=null;
  const askConsent=async(peer,where,signal)=>{
    // The guest usually works in another app while sharing: bring the question to the front.
    if(window.isMinimized())window.restore();window.show();app.focus({steal:true});window.flashFrame?.(true);
    const result=await dialog.showMessageBox(window,{signal,type:'warning',title:'Bildschirmkontrolle erlauben?',message:`${peer.name} möchte diesen Computer bedienen.`,detail:`${where} Tastatureingaben bedienen die aktive Anwendung des Computers und sind nicht auf diesen Bildschirm isoliert. Nur für diesen Teilnehmer. Die Steuerung läuft, bis du oder ${peer.name} sie mit dem Knopf beendet; bei gesperrtem Bildschirm oder ohne geteilten Bildschirm pausiert sie nur. Sofort beenden mit Ctrl + Alt + Escape.`,buttons:['Ablehnen','Kontrolle erlauben'],defaultId:0,cancelId:0});window.flashFrame?.(false);return result.response===1;
  };
  control=new ControlAuthority({adapter,notify,unavailable:()=>{if(process.platform==='darwin')void adapter.requestPermission().catch(()=>{});},confirm:async(peer,share,signal)=>{
    const given=preconfirmed;preconfirmed=null;if(given&&given.peer===peer.id&&Date.now()<given.until)return true;
    return askConsent(peer,`Zeiger und Klicks sind auf „${share.name}“ begrenzt.`,signal);
  }});
  const resetShare=()=>{selectedShare=null;control.setShare(null);};
  const listScreenSources=()=>desktopCapturer.getSources({types:['screen','window'],thumbnailSize:{width:0,height:0}});
  const sourceCatalog=screenSourceCatalog({list:listScreenSources});
  const rememberedScreens=screenMemory({file:path.join(app.getPath('userData'),'screen-selections.json'),list:listScreenSources,allowed:()=>process.platform!=='darwin'||systemPreferences.getMediaAccessStatus('screen')==='granted'});
  const selectScreen=source=>{const display=sharedDisplay(source,screen.getAllDisplays());selectedShare={id:randomBytes(16).toString('hex'),name:source.name,bounds:controlBounds(display,screen,process.platform),displayId:display?.id,source:screenIdentity(source)};};
  // Desktop sources are selected explicitly in the renderer dropdown. Generic
  // display-media requests must never reopen a second picker or select a default.
  const handleCapture=captureHandler();
  session.defaultSession.setDisplayMediaRequestHandler((request,callback)=>{if(!sharedBrowser?.capture(request,callback))handleCapture(request,callback);},{useSystemPicker:false});
  const guarded=(channel,handler)=>ipcMain.handle(channel,(event,...args)=>{if(!trusted(event))throw new Error('Nicht berechtigtes Fenster');return handler(...args);});
  // Connect Pro: the host's 80/20 account; its access stays here, the page only gets short passes.
  registerAccountStore({guarded,store:accountStore({directory:app.getPath('userData'),safeStorage,fetch:(url,init)=>net.fetch(url,init),openExternal:url=>shell.openExternal(url)})});
  const linkBrowserService=linkBrowsers({binary:app.isPackaged?path.join(process.resourcesPath,'native','connect-link-browsers-macos'):path.join(__dirname,'..','dist','native','connect-link-browsers-macos'),shell});
  guarded('connect:link-browsers',()=>linkBrowserService.list());
  guarded('connect:link-open',(id,url)=>linkBrowserService.open(id,url));
  const updatePrepare=updatePreparation({ipcMain,trusted,window:()=>window});
  const diagnostics=audioReportMenu({ipcMain,Menu,trusted,window:()=>window});
  diagnosticReports({ipcMain,trusted,dir:path.join(app.getPath('userData'),'Pruefberichte')});
  sessionLog({ipcMain,trusted,dir:path.join(app.getPath('userData'),'Pruefberichte'),build:app.getVersion?.()??''});
  if(!localTest&&process.platform==='darwin'){
   const ownNativeDirs=app.isPackaged?[path.join(process.resourcesPath,'native')]:[path.join(__dirname,'..','dist','native'),path.join(__dirname,'..','dist','release-native')];
   void runAudioHygiene({cleanup:true,allowedDirs:ownNativeDirs,reportFile:path.join(app.getPath('userData'),'audio-hygiene.json')}).catch(()=>{});
  }
  if(process.platform==='darwin')networkJitter({ipcMain,trusted});
  guarded('connect:update-status',()=>updates?.snapshot()??{phase:'unavailable',currentVersion:app.getVersion(),version:null});
  guarded('connect:update-install',()=>{if(!updates)throw Error('Diese App-Fassung unterstützt noch keine Updates.');return updates.install();});
  const resetBackgroundPolicy=()=>{if(window&&!window.isDestroyed())try{window.webContents.backgroundThrottling=true;}catch{}};
  const chromeAudioListeners=new Set(),chromeSound=appAudio({binary:app.isPackaged?path.join(process.resourcesPath,'native','connect-app-audio-macos'):path.join(__dirname,'..','dist','release-native','connect-app-audio-macos'),logFile:path.join(app.getPath('userData'),'app-audio.jsonl'),onChange:value=>{for(const fn of chromeAudioListeners)try{fn(value);}catch{}}});chromeSoundStop=()=>chromeSound.stop();
  // Chrome's sound goes to the guests automatically while Chrome is docked (Rafael 29.11.2026: "das möchte ich nicht
  // extra aktivieren müssen, genau so wie beim normalen internen browser"); the bar button can switch it off.
  let chromeSoundWanted=true;
  googleChrome=chromeCompanion({profileDir:path.join(app.getPath('userData'),'Chrome-Google-Profil'),onDock:on=>{if(!chromeSound.available)return;if(on&&chromeSoundWanted){try{chromeSound.start([googleChrome.dockedPid()]);}catch(error){console.warn(error.message);}}else if(!on)chromeSound.stop();},log:entry=>{try{const file=path.join(app.getPath('userData'),'chrome-signin.jsonl');const fs=require('node:fs');try{if(fs.statSync(file).size>200000)fs.renameSync(file,file+'.old');}catch{}fs.appendFileSync(file,JSON.stringify(entry)+'\n',{mode:0o600});}catch{}},anchor:()=>{const w=BaseWindow?.getFocusedWindow?.();return w&&!w.isDestroyed()?w.getBounds():null;},workArea:bounds=>(bounds?screen.getDisplayMatching(bounds):screen.getPrimaryDisplay()).workArea});
  const browserDownloads=downloadFolder({app,dialog,parent:()=>BaseWindow.getFocusedWindow?.()??window});
  // Native window list (macOS): one process's windows, or with --order every visible window front to back.
  const windowsTool=args=>new Promise((resolve,reject)=>{const binary=app.isPackaged?path.join(process.resourcesPath,'native','connect-windows-macos'):path.join(__dirname,'..','dist','release-native','connect-windows-macos');require('node:child_process').execFile(binary,args,{timeout:4000},(error,out)=>{if(error)return reject(error);try{resolve(JSON.parse(out));}catch(e){reject(e);}});});
  sharedBrowser=registerSharedBrowser({authorize:googleChrome.available()?request=>googleChrome.authorize(request):null,// 29.11.2026: the Chrome window stays untouched while the tool loads (Cloudflare); see chrome-companion.cjs.
  captureSignIn:googleChrome.available()?request=>googleChrome.captureToolSignIn(request):null,downloads:browserDownloads,// macOS: Chrome docks over a "Chrome" pane that mirrors it (1.12.2026); elsewhere it docks beside the window.
  ...(googleChrome.available()&&process.platform==='darwin'?{chromeMirror:{docked:()=>googleChrome.docked(),place:rect=>googleChrome.placeAt(rect),restart:()=>{const w=BaseWindow?.getFocusedWindow?.();return googleChrome.restart(w&&!w.isDestroyed()?w.getBounds():null);},hide:()=>googleChrome.hideDocked(),raise:()=>googleChrome.raiseDocked(),
   window:()=>googleChrome.dockedWindow(pid=>windowsTool([String(pid)])),bounds:()=>googleChrome.dockedBounds(),chromePid:()=>googleChrome.dockedPid(),stack:()=>windowsTool(['--order']),
   source:async id=>{const list=await desktopCapturer.getSources({types:['window'],thumbnailSize:{width:0,height:0},fetchWindowIcons:false});return list.find(s=>s.id==='window:'+id+':0')??null;}}}:{chromeFollow:googleChrome.available()?(bounds,state)=>googleChrome.follow(bounds,state):null}),chromeAudio:chromeSound.available?{snapshot:()=>({...chromeSound.snapshot(),docked:googleChrome.docked()}),set:on=>{chromeSoundWanted=on;if(!on)return chromeSound.stop();if(googleChrome.docked())return chromeSound.start([googleChrome.dockedPid()]);return chromeSound.snapshot();},subscribe:fn=>{chromeAudioListeners.add(fn);return()=>chromeAudioListeners.delete(fn);}}:null,openExternal:async url=>{if(googleChrome.available()&&/^https:/.test(url)){const w=BaseWindow?.getFocusedWindow?.();await googleChrome.dock(url,w&&!w.isDestroyed()?w.getBounds():null);return;}await shell.openExternal(url);},history:browserHistory({directory:app.getPath('userData'),safeStorage}),tabSessions:browserTabSession({file:path.join(app.getPath('userData'),'browser-tabs-v1.enc'),safeStorage}),guarded,places:{get:()=>browserPlaces?.get('browser')??null,track:window=>browserPlaces?.track(window,'browser')},BaseWindow,WebContentsView,ipcMain,dialog,passwords:browserPasswordTools({app,safeStorage,dialog,Menu,ipcMain}),sessions:browserCookieSessions({directory:app.getPath('userData'),safeStorage,onFault:()=>console.warn('Browseranmeldungen konnten nicht vollständig gespeichert werden.')}),owner:()=>window,trustedFrame:frame=>!!frame&&frame===window?.webContents.mainFrame&&sameOrigin(frame.url),onClosed:id=>{rememberedScreens.forget([id]);if(selectedShare?.source?.id===id)resetShare();}});
  guarded('connect:screen-sources',async()=>{if(process.platform==='darwin'&&systemPreferences.getMediaAccessStatus('screen')!=='granted')throw Error('Bildschirmfreigabe fehlt.');return sourceCatalog.list();});
  guarded('connect:select-screen',async id=>{if(typeof id!=='string'||process.platform==='darwin'&&systemPreferences.getMediaAccessStatus('screen')!=='granted')throw Error('Bildschirmfreigabe fehlt.');const source=await sourceCatalog.select(id);rememberedScreens.remember(source,{replaceId:id});resetShare();selectScreen(source);return screenIdentity(source);});
  guarded('connect:saved-screens',()=>rememberedScreens.read());
  guarded('connect:screen-active',(id,enabled)=>{const result=rememberedScreens.active(id,enabled);if(!enabled)captureRecovery.stopForSource(id);return result;});
  guarded('connect:forget-screens',ids=>{const result=rememberedScreens.forget(ids);ids.forEach(id=>captureRecovery.stopForSource(id));return result;});
  guarded('connect:restore-screen',async id=>{const source=await rememberedScreens.restore(id);resetShare();selectScreen(source);return screenIdentity(source);});
  guarded('connect:media-activity',active=>{if(typeof active!=='boolean')throw Error('Ungültige Medienaktivität.');window.webContents.backgroundThrottling=!active;return{active};});
  const audioPath=app.isPackaged?path.join(process.resourcesPath,'native','connect-audio-macos'):path.join(__dirname,'..','dist','native','connect-audio-macos');
  const nativeOpusPath=(nativeRtpTest||normalNativeAudio)?path.join(process.resourcesPath,'native','connect-native-opus-browser-source'):null;
  const nativeOpusReady=!!nativeOpusPath&&require('node:fs').existsSync(nativeOpusPath);
  const nativeReceivePath=nativeOpusReady?path.join(process.resourcesPath,'native','connect-native-opus-receiver'):null;
  const nativeReceiveReady=!!nativeReceivePath&&require('node:fs').existsSync(nativeReceivePath);
  const nativeCapture64=normalNativeAudio&&nativeOpusReady&&require('./native-capture-capabilities.cjs').nativeCapture64Available(audioPath);
  if(process.platform==='darwin'&&require('node:fs').existsSync(audioPath)){
    nativeAudio=nativeAudioProcess({launch:()=>directQaUtility(utilityProcess.fork(path.join(__dirname,'native-audio-service.cjs'),[audioPath,...(nativeOpusReady?[nativeOpusPath,lowLatencyNativeTest?(directOpusNativeTest&&process.env.CONNECT_QA_ASYNC_DIRECT_OPUS==='1'?'rt64-direct-async':'rt64-direct'):asyncNativeTest?'rt64-direct-async':nativeCapture64?'native64-direct':'rt64','128',...(nativeReceiveReady?[nativeReceivePath,...(silentNativeTest?(reservePairTest?[reservePairTest===14?'silent-receive-pair-14':reservePairTest===9?'silent-receive-pair-guard':'silent-receive-pair',path.join(app.getPath('userData'),'native-reserve-pair')]:['silent-receive']):virtualNativeArchive?[lowLatencyNativeTest?'virtual-receive-lowlatency':virtualGuardTest?'virtual-receive-guard':'virtual-receive-archive',path.join(app.getPath('userData'),'native-virtual-archive')]:virtualNativeTest?['virtual-receive']:normalNativeAudio?['selected-output']:[])]:[])]:[])],{serviceName:'8020 Audioeingänge',stdio:directOpusNativeTest?'pipe':'ignore',env:{...nativeFinalReportEnvironment({enabled:nativeOpusReady,directory:path.join(app.getPath('userData'),'native-finals')}),...(directOpusNativeTest?{CONNECT_QA_DIRECT_OPUS:'peer'}:{})}})),maxSources:16,
      alive:owner=>{try{return !!window&&!window.isDestroyed()&&owner===window.webContents.mainFrame&&sameOrigin(owner.url);}catch{return false;}},
      permit:input=>nativeReceiveReady&&input?.transport==='native-receive'?true:mediaPermission.request(['audio']),
      send:(_owner,value)=>window.webContents.send('connect:native-audio-data',value)});
    registerNativeAudioStreams({ipcMain,trusted,streams:nativeAudio,createChannel:typeof MessageChannelMain==='function'?()=>new MessageChannelMain():undefined});
  }
  guarded('connect:capabilities',()=>({platform:process.platform,screen:process.platform!=='darwin'||systemPreferences.getMediaAccessStatus('screen')==='granted',control:!!nativeName,nativeAudio:!!nativeAudio,nativeAudioOpus:!!nativeAudio&&nativeOpusReady,nativeAudioReceive:!!nativeAudio&&nativeReceiveReady,nativeAudioWorker:!!nativeAudio&&typeof MessageChannelMain==='function',nativeAudioCapture64:!!nativeAudio&&nativeCapture64,nativeAudioProtocol:normalNativeAudio&&!!nativeAudio&&nativeOpusReady&&nativeReceiveReady&&typeof MessageChannelMain==='function'?1:0}));
  guarded('connect:permissions-open',()=>{permissions.show();return {ok:true};});
  guarded('connect:permission-status',()=>permissions.status());
  const recordings=recordingFolder({app,dialog,parent:()=>window,notify:value=>window?.webContents.send('connect:recording-folder',value)});
  recordingFiles=recordingWriter({folder:recordings,journal:recordingJournal({directory:path.join(app.getPath('userData'),'recording-journal')}),finalize:recordingFinalizerWorker()});registerRecordingWriter({ipcMain,trusted,writer:recordingFiles});
  const recovery=recordingRecovery({writer:recordingFiles,shell});
  const playback=recordingPreview({writer:recordingFiles,origin:server?.origin??'null'});
  const uploadPlayback=recordingPreview({writer:recordingFiles,origin:server?.origin??'null',route:'/upload'});
  session.defaultSession.protocol.handle?.('connect-recording',request=>(new URL(request.url).pathname==='/upload'?uploadPlayback:playback).respond(request));
  guarded('connect:recording-history-trash',async id=>{const entry=await recordingFiles.historyEntry(id);if(!entry.available)throw Error('Aufnahme nicht verfügbar.');await shell.trashItem(entry.path);playback.revoke();uploadPlayback.revoke();return{trashed:true,id};});
  guarded('connect:recording-history-preview',id=>playback.grant(id));
  guarded('connect:recording-history-preview-close',()=>playback.revoke());
  guarded('connect:recording-history-upload-source',id=>uploadPlayback.grant(id));
  guarded('connect:recording-history-list',room=>recovery.history(room));
  guarded('connect:recording-history-open',id=>recovery.openHistory(id));
  guarded('connect:recording-recovery-list',()=>recovery.list());
  guarded('connect:recording-recovery-open',id=>recovery.open(id));
  guarded('connect:recording-folder-status',()=>recordings.status());
  guarded('connect:recording-folder-choose',()=>recordings.choose());
  recordingDownloads({session:session.defaultSession,folder:recordings,trusted:(contents,frame)=>contents===window?.webContents&&frame===window.webContents.mainFrame&&sameOrigin(frame.url),notify:value=>window?.webContents.send('connect:recording-download',value)});
  guarded('connect:copy-invitation',room=>copyInvitation({server:invitationServer,room,clipboard}));
  guarded('connect:copy-owner-invitation',(room,ownerKey)=>copyInvitation({server:invitationServer,room,clipboard,ownerKey}));
  guarded('connect:share-ready',async id=>{if(id!==undefined&&id!==selectedShare?.source?.id){const source=await rememberedScreens.restore(id);resetShare();selectScreen(source);}if(!selectedShare)return {ok:false};if(selectedShare.bounds)control.setShare(selectedShare);return {ok:true,controllable:!!selectedShare.bounds && !!nativeName,source:selectedShare.source};});
  guarded('connect:stop-share',()=>{captureRecovery.stop();return resetShare();});
  guarded('connect:request-control',peer=>emergencyShortcut?control.request(peer):{ok:false,reason:'Die lokale Notstopp-Taste konnte nicht registriert werden.'});
  guarded('connect:control-lease',peer=>control.lease(peer));
  guarded('connect:control-revoke',()=>control.revoke());
  guarded('connect:ask-control',async peer=>{if(!peer||typeof peer.id!=='string'||!/^[a-f0-9-]{16,80}$/.test(peer.id)||typeof peer.name!=='string')throw Error('Ungültige Anfrage');preconfirmed=null;const yes=await askConsent({id:peer.id,name:peer.name.slice(0,80)},'Dafür teilt die App jetzt deinen ganzen Hauptbildschirm; Zeiger und Klicks sind auf diesen Bildschirm begrenzt.');if(yes)preconfirmed={peer:peer.id,until:Date.now()+30000};return yes;});
  // The steering host's menu shortcuts (Cmd+Q, Cmd+W …) would act on this app instead of the guest's computer.
  guarded('connect:control-shortcuts',steering=>{if(!window?.webContents?.isDestroyed())window.webContents.setIgnoreMenuShortcuts(steering===true);});
  ipcMain.on('connect:control-input',(event,peer,packet)=>{if(trusted(event))control.receive(peer,packet);});
  ipcMain.on('connect:indicator-stop',event=>{if(event.sender===indicator?.webContents)control.revoke();});
  const emergencyShortcut=globalShortcut.register('Control+Alt+Escape',()=>control.revoke('Lokal beendet'));
  // Locked or asleep: control pauses and goes on by itself afterwards (16.12.2026: only a stop button ends it).
  powerMonitor.on('lock-screen',()=>control.block('lock',true));powerMonitor.on('unlock-screen',()=>control.block('lock',false));
  powerMonitor.on('suspend',()=>control.block('suspend',true));powerMonitor.on('resume',()=>control.block('suspend',false));
  screen.on('display-removed',resetShare);screen.on('display-metrics-changed',(_event,display,changed)=>{
   // Only the work area (Dock, menu bar, an app going full screen) leaves the shared picture as it was: control goes on.
   // New size, scale or rotation of the shared display: new coordinates. A running control continues with them
   // (16.12.2026; before, it ended and the teacher had to ask again).
   if(!selectedShare?.bounds||display?.id!==selectedShare.displayId||!(changed??[]).some(k=>k==='bounds'||k==='scaleFactor'||k==='rotation'))return;
   let bounds=null;try{bounds=controlBounds(display,screen,process.platform);}catch{}
   if(!bounds){resetShare();return;}
   selectedShare={...selectedShare,id:randomBytes(16).toString('hex'),bounds};control.setShare(selectedShare);
  });
  const watchdog=setInterval(()=>control.tick(),250);watchdog.unref();

  const places=windowState({file:path.join(app.getPath('userData'),'window-state.json'),displays:()=>screen.getAllDisplays()});browserPlaces=places;let windowMode='start';app.on('before-quit',()=>places.flush());
  window = new BrowserWindow({ width: 1000, height: 1040, minWidth: 400, minHeight: 560, title: '80/20 Connect', ...(process.platform==='darwin'?{titleBarStyle:'hidden',trafficLightPosition:{x:12,y:9}}:{}), webPreferences: { preload:path.join(__dirname,'preload.cjs'), nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true, allowRunningInsecureContent: false, backgroundThrottling: true } });
  // Only the call window is remembered; the start window always opens compact and fits its content.
  const placed=places.track(window,()=>windowMode==='call'?'call':null);
  const captureRecovery=registerScreenRecovery({guarded,app,powerMonitor,systemPreferences,remembered:rememberedScreens,window});
  if(silentNativeTest||virtualNativeTest)window.webContents.setAudioMuted(true);

  // A crashed call page comes back by itself: it restores its session from sessionStorage and rejoins.
  const crashReload=createCrashReload();
  window.webContents.on('render-process-gone',(_event,details)=>{playback.revoke();uploadPlayback.revoke();if(!crashReload.should(details))return;setTimeout(()=>{try{if(window&&!window.isDestroyed())window.webContents.reload();}catch(error){console.error('Neuladen nach Absturz:',error.message);}},1000);});
  if(process.platform==='darwin')window.webContents.on('dom-ready',()=>{void window.webContents.insertCSS(require('./window-titlebar.cjs')).catch(error=>console.error('Fensterleiste:',error.message));});
  const presentation=windowPresentation({window,file:path.join(app.getPath('userData'),'window-presentation.json')});
  guarded('connect:window-presentation',()=>presentation.status());
  guarded('connect:window-presentation-change',(key,value)=>presentation.change(key,value));
  // The page pauses its camera preview by these facts (public/preview-idle.js); an older page never asks and ignores the messages.
  const activity=windowActivity({window,app,platform:process.platform,send:value=>{if(window&&!window.isDestroyed()&&!window.webContents.isDestroyed())window.webContents.send('connect:window-state',value);}});
  guarded('connect:window-state',()=>activity.state());
  if(localTest)window.webContents.on('page-title-updated',event=>{event.preventDefault();window.setTitle('PRÜFUNG · 80/20 Connect');});
  window.webContents.on('did-start-navigation',(_event,url,inPlace,mainFrame)=>{
    if(!mainFrame||inPlace)return;
    playback.revoke();uploadPlayback.revoke();
    diagnostics.reset();resetShare();resetBackgroundPolicy();nativeAudio?.stopAll();void recordingFiles.interruptAll();
    if(qaVirtualBrowserOutput){
      window.webContents.setAudioMuted(!sameOrigin(url)||new URL(url).searchParams.get('qa-virtual-browser-output')!=='1');
    }
  });
  window.webContents.on('render-process-gone',()=>{diagnostics.reset();resetShare();resetBackgroundPolicy();nativeAudio?.stopAll();void recordingFiles.interruptAll();});window.on('closed',()=>{diagnostics.reset();resetShare();nativeAudio?.stopAll();void recordingFiles.interruptAll();});
  // Only the school website (e.g. the trial-lesson link) leaves the app, in the system browser; everything else stays denied.
  window.webContents.setWindowOpenHandler(({url}) => { if(schoolSiteUrl(url))void shell.openExternal(url).catch(()=>{}); return { action: 'deny' }; });
  window.webContents.on('will-navigate', (event, url) => { if (!sameOrigin(url)) event.preventDefault(); });
  const fitStart=startWindowFit({window,display:bounds=>screen.getDisplayMatching(bounds),remembered:mode=>places.get(mode)?.bounds??null,own:fn=>placed.own(fn),onMode:mode=>{windowMode=mode;}});guarded('connect:fit-start-window',height=>fitStart(height));guarded('connect:fit-call-window',width=>fitStart.call(width));
  const updateMenu=updateCheckMenu({Menu,dialog,window:()=>window,updater:()=>updates});
  permissions=permissionSetup({app,BrowserWindow,ipcMain,Menu,appMenuItems:[{label:'Neuer Browser-Tab',accelerator:'CmdOrCtrl+T',click:()=>{void Promise.resolve().then(()=>sharedBrowser?.newTab?.()).catch(()=>{});}},diagnostics.item,updateMenu.item],parent:()=>window,service:permissionService({platform:process.platform,systemPreferences,desktopCapturer,adapter,shell})});
  const showUnavailable=()=>{
    const message=invalidEndpoint?'Die Servereinstellung dieser App ist ungültig. Bitte eine neu vorbereitete App-Version verwenden.':!server?'Diese Entwicklungsfassung ist noch mit keinem Raumserver verbunden.':'Der konfigurierte Musikraumdienst ist gerade nicht erreichbar. Bitte Internetverbindung prüfen und erneut versuchen.';
    const escape=value=>value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const html='<!doctype html><html lang="de"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; frame-ancestors \'none\'; form-action \'none\'"><title>80/20 Connect</title><body style="background:#121921;color:#fff9ed;font:20px system-ui;padding:10%"><h1>Musikraum noch nicht erreichbar</h1><p>'+message+'</p>'+(server?'<p><a style="color:#e3c062" href="'+escape(server.href)+'">Erneut versuchen</a></p>':'')+'</body></html>';
    return window.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(html));
  };
  if(directOpusNativeTest){
    // Keep genuine output enumeration while denying every browser capture.
    // The trusted native service separately allowlists the own Virtual10 input.
    await window.loadURL('about:blank');
    window.webContents.debugger.attach('1.3');
    await window.webContents.debugger.sendCommand('Page.addScriptToEvaluateOnNewDocument',{source:`navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Owned native input only','NotAllowedError')};try{const key='8020-device-preferences-v1',p=JSON.parse(localStorage.getItem(key)||'{}');p.camera='';p.cameras=[];p.cameraEnabled=false;localStorage.setItem(key,JSON.stringify(p));}catch{}`});
  }
  await recordings.firstRun().catch(error=>dialog.showMessageBox(window,{type:'error',title:'Aufnahmeordner',message:error.message,detail:'Der Ordner kann später in den Aufnahmeeinstellungen gewählt werden.'}));
  const startAddress=server?new URL(server.href):null;if(startAddress&&nativeRtpTest){startAddress.searchParams.set('test','1');startAddress.searchParams.set('native-rtp','1');if(nativeReceiveReady)startAddress.searchParams.set('native-receive','1');if(qaVirtualBrowserOutput)startAddress.searchParams.set('qa-virtual-browser-output','1');}
  if(server)window.loadURL(startAddress.href).then(()=>{void probeNavigator?.request(pendingProbeArguments).catch(error=>console.error('Audio-Prüfung:',error.message));},showUnavailable);else void showUnavailable();
  probeNavigator=probeNavigation({server,window:()=>window,prepare:()=>updatePrepare.prepare(),recordingBusy:()=>recordingFiles?.active===true});
  if(app.isPackaged&&!localTest&&require('node:fs').existsSync(path.join(process.resourcesPath,'app-update.yml'))){
    try{const {autoUpdater}=require('electron-updater');updates=appUpdates({engine:autoUpdater,currentVersion:app.getVersion(),prepare:()=>updatePrepare.prepare(),recordingBusy:()=>recordingFiles?.active===true,notify:value=>{if(window&&!window.isDestroyed())window.webContents.send('connect:update-state',value);}});updates.start();}
    catch{/* Release preflight rejects a package without its update dependency/feed. */}
  }
  permissions.firstRun();
});
app.on('before-quit',event=>{updates?.dispose();if(typeof chromeSoundStop==='function')chromeSoundStop();nativeAudio?.dispose();control?.revoke('App beendet');globalShortcut.unregisterAll();if(typeof googleChrome!=='undefined'){void Promise.resolve(googleChrome?.closeSignInWindows?.()).catch(()=>{});void Promise.resolve(googleChrome?.close?.()).catch(()=>{});}if(sharedBrowser&&!quittingAfterBrowser){event.preventDefault();quittingAfterBrowser=true;const recording=recordingFiles?.active&&!quittingWithRecording?(quittingWithRecording=true,recordingFiles.interruptAll()):Promise.resolve();void Promise.all([recording,sharedBrowser.closeAndFlush()]).catch(()=>{console.error('Browserdaten konnten nicht vollständig gespeichert werden.');}).finally(()=>app.quit());return;}if(recordingFiles?.active&&!quittingWithRecording){event.preventDefault();quittingWithRecording=true;void recordingFiles.interruptAll().finally(()=>app.quit());}});
app.on('window-all-closed', () => app.quit());
module.exports.validatedServer = validatedServer;
