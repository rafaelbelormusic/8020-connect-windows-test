const {EventEmitter}=require('node:events');
const path=require('node:path');
const {lstat}=require('node:fs/promises');
const {coupleStep,planEdges}=require('./chrome-couple.cjs');
const {pathToFileURL}=require('node:url');
const {setDelayScript}=require('./delayed-video.cjs');
const splitLayout=require('./browser-split.cjs');
const {attachYouTubeAdBlock,allowAdsFor,isYouTubePage}=require('./youtube-adblock.cjs');
const dividerOwners=new Map();let dividerIpc=false;const dropOwners=new Map();const mirrorOwners=new Map();
const {googleOAuthRequest,practiceUrl,browserAddress,shortcutUrl,isGoogleSignIn,chromiumUserAgent,isGoogleRejection,isSiteRefusal,isSecurityCheck,siteName,isSignInPopup,popupWindowOptions,googleContinueTarget}=require('./browser-address.cjs');
const {navigateTab}=require('./browser-navigation.cjs');
const registries=new WeakMap(),restrictedSessions=new WeakSet();
const audioFiles=['mp3','wav','flac','ogg','opus','aac','m4a'],videoFiles=['mp4','m4v','webm','mov','ogv'];
const playableFiles=[...audioFiles,...videoFiles];
const materialPage=pathToFileURL(path.join(__dirname,'browser-material.html')).href;
const lessonFiles=[...playableFiles,'pdf','png','jpg','jpeg','gif','webp','avif','bmp','ico','txt'];
async function localMaterial(file,expectedIdentity){
 if(typeof file!=='string'||!path.isAbsolute(file)||file.length>4096||file.includes('\0'))return null;
 const extension=path.extname(file).slice(1).toLowerCase();
 if(!lessonFiles.includes(extension))return null;
 const stat=await lstat(file,{bigint:true}).catch(()=>null);
 if(!stat?.isFile()||stat.isSymbolicLink())return null;
 const identity=stat.ino>0n?String(stat.dev)+':'+stat.ino+':'+stat.birthtimeNs:null;
 if(expectedIdentity!==undefined&&identity!==expectedIdentity)return null;
 const kind=audioFiles.includes(extension)?'audio':videoFiles.includes(extension)?'video':extension==='pdf'?'pdf':extension==='txt'?'text':'image';
 const query=new URLSearchParams({file:pathToFileURL(file).href,kind});
 return{page:materialPage+'?'+query,name:path.basename(file),audio:playableFiles.includes(extension),
  saved:identity===null?null:{path:file,identity}};
}
// Embedded players run in their own documents, often on another origin.
// The page receives only a numeric playback rate and keeps its sandbox.
function embeddedMediaTempo(rate){
 const key=Symbol.for('8020-connect.embedded-media-tempo');
 let setting=window[key];
 if(!setting){
  setting={rate};
  const apply=media=>{
   if(!['AUDIO','VIDEO'].includes(media?.tagName))return;
   if('preservesPitch' in media)media.preservesPitch=true;
   if(media.playbackRate!==setting.rate)media.playbackRate=setting.rate;
  };
  setting.apply=apply;
  window[key]=setting;
  for(const type of ['loadedmetadata','play'])window.addEventListener(type,event=>apply(event.target),true);
 }
 setting.rate=rate;
 for(const media of document.querySelectorAll('audio,video'))setting.apply(media);
}

function tabbedBrowserWindow({authorize=null,captureSignIn=null,places,BaseWindow,WebContentsView,ipcMain,dialog,openExternal,passwords,tabSessions,history,lobby,beforeNavigate,downloads=null,popupMenu=(items,window)=>{const{Menu}=require('electron');Menu.buildFromTemplate(items).popup({window});},copyText=text=>require('electron').clipboard.writeText(text),cursorPoint=()=>require('electron').screen.getCursorScreenPoint(),chromeFollow=null,chromeAudio=null,chromeMirror=null,workAreaOf=bounds=>require('electron').screen.getDisplayMatching(bounds).workArea},options){
 if(!BaseWindow||!WebContentsView)throw Error('Der gemeinsame Browser braucht ein neueres Betriebssystem. Anruf und Bildschirmfreigabe funktionieren.');
 // Electron45 constructs embedded WebContents with show:false unless supplied here.
 // On macOS14.5 that leaves RAF/compositing stopped even when the View is visible.
 const toolbar=pathToFileURL(path.join(__dirname,'browser-tabs.html')).href,remotePreferences={...options.webPreferences,show:true,nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,allowRunningInsecureContent:false,nodeIntegrationInSubFrames:false,autoplayPolicy:'document-user-activation-required',preload:path.join(__dirname,'browser-login-preload.cjs')},shellPreferences={...remotePreferences,partition:remotePreferences.partition+'-toolbar',preload:path.join(__dirname,'browser-tabs-preload.cjs')};
 const place=places?.get?.()??null,shell=new BaseWindow({...options,...(place?.bounds??{}),show:false}),toolbarView=new WebContentsView({webPreferences:shellPreferences}),toolbarContents=toolbarView.webContents,facade=new EventEmitter(),wc=new EventEmitter(),tabs=new Map();let syncDelay=0,navigationReady=Promise.resolve(),active=null,sequence=0,popup,closed=false,closing=false,audioMuted=false,restoreEnabled=tabSessions?.snapshot().enabled??true,restoring=false,panel='',tempo=100,tempoSet=false,pitchSemitones=0,syncMode=options.syncMode==='guest'?'guest':'host';
 if(place?.maximized)shell.maximize?.();if(place?.fullScreen)shell.setFullScreen?.(true);places?.track?.(shell);
 shell.contentView.addChildView(toolbarView);shell.webContents=toolbarContents;facade.webContents=wc;
 let registry=registries.get(ipcMain);if(!registry){registry=new Map();registries.set(ipcMain,registry);ipcMain.handle('connect:browser-tabs',(event,input)=>{const controller=registry.get(event.sender);if(!controller||event.senderFrame!==event.sender.mainFrame||event.senderFrame.url!==toolbar)throw Error('Nicht berechtigtes Browserfenster.');return controller(input);});
  // A YouTube tab that showed the ad-blocker warning gets ads again (fail-open, 14.12.2026).
  ipcMain.on('connect:youtube-ads-allowed',event=>{try{if(isYouTubePage(event.sender.getURL()))allowAdsFor(event.sender);}catch{}});
  ipcMain.handle('connect:browser-dropped-files',(event,paths)=>{
   const controller=registry.get(event.sender);
   if(!controller||event.senderFrame!==event.sender.mainFrame)throw Error('Dateiablage nicht verfügbar.');
   return controller({kind:'dropped-files',paths});
  });
 }
 const current=()=>tabs.get(active),live=()=>!closed&&!shell.isDestroyed();
 // Split view (28.11.2026): every tab belongs to a pane; panes are laid out by browser-split.cjs.
 let layout=null,activePane=null,paneSeq=0;const paneActive=new Map(),dividers=new Map();
 const newPane=()=>'p'+(++paneSeq);
 const rootPane=()=>{if(!layout){const id=newPane();layout={pane:id};activePane=id;}return activePane??splitLayout.panes(layout)[0];};
 const paneTabs=pane=>[...tabs.values()].filter(t=>t.pane===pane);
 const downloadState=()=>{if(!downloads)return null;try{const value=downloads.status();return{name:path.basename(value.folder)||value.folder,folder:value.folder,custom:value.custom};}catch{return null;}};
 let syncOffsetMs=0;
 const state=()=>({chromeDock:!!chromeFollow||!!chromeMirror,chromeRunning:chromeMirror?chromeMirror.docked?.()===true:null,mirrorMode:chromeMirror?mirrorMode:null,chromeAudio:chromeAudio?chromeAudio.snapshot():null,downloadFolder:downloadState(),syncOffsetMs,active,googleSignInBlocked:current()?.googleSignInBlocked===true,refusedBy:current()?.refusedBy??'Google',refusalKind:current()?.refusalKind==='check'?'check':'refused',tempo,pitchSemitones,syncMode,lobby:lobby?.state(),activePane,panes:layout?splitLayout.panes(layout):[],tabs:[...tabs.values()].map(t=>({id:t.id,pane:t.pane,title:t.chromeMirror?'Chrome':t.title,chromeMirror:t.chromeMirror===true,url:t.localFile?'':t.view.webContents.getURL(),loading:t.loading,error:t.error})),restoreEnabled,restoreAvailable:!!tabSessions,canBack:current()?.view.webContents.navigationHistory.canGoBack()??false,canForward:current()?.view.webContents.navigationHistory.canGoForward()??false});
 function remember(){if(restoring||!tabSessions)return;const mirror=[...tabs.values()].find(t=>t.chromeMirror),items=[...tabs.values()].filter(t=>!t.chromeMirror),savedLayout=mirror&&layout&&layout.pane===undefined?splitLayout.remove(layout,mirror.pane):layout;void tabSessions.save({enabled:restoreEnabled,tabs:items.map(t=>{if(t.localFile)return t.localFile.saved??'about:blank';const url=t.sessionUrl??t.view.webContents.getURL();return /^https?:/.test(url)?url:'about:blank';}),active:items.findIndex(t=>t.id===active),...(savedLayout&&savedLayout.pane===undefined&&items.every(t=>splitLayout.panes(savedLayout).includes(t.pane))?{split:{layout:splitLayout.clone(savedLayout),tabPanes:items.map(t=>t.pane),shown:Object.fromEntries([...paneActive].map(([pane,id])=>[pane,items.findIndex(t=>t.id===id)]))}}:{})});}
 // Tabs row (46) + address row (46) + own shortcuts row (36).
 const TOOLBAR=128;
 // The toolbar view's height follows the open panel and the Google hint; update() re-checks it, so a hint that
 // disappears on navigation (28.11.2026: Chordify's top was hidden behind an empty band) never leaves the band behind.
 const toolbarHeight=()=>panel==='history'?468:panel==='suggestions'?344:panel==='lobby'?430:panel==='settings'||panel==='shortcut'?308:current()?.googleSignInBlocked?190:TOOLBAR;let placedToolbar=0;
 function update(){if(live()&&!closing){if(placedToolbar&&placedToolbar!==toolbarHeight())bounds();remember();shell.webContents.send('connect:browser-tabs-state',state());}}

 // Chrome mirror (Rafael 1.12.2026: "bau gerne den chrome spiegel"): the docked Chrome window lies exactly over the
 // "Chrome" pane; the pane shows a live picture of it, so the shared browser window carries Chrome for the guests
 // and the picture can be delayed in guest sync. A click on the picture brings the real Chrome to the front.
 let mirrorView=null,mirrorShown=false,mirrorGrant=null,mirrorPane=null,placedRect='',placeTimer=null,chromeHidden=false;
 const mirrorTab=()=>[...tabs.values()].find(t=>t.chromeMirror);
 function ensureMirrorView(){
  if(mirrorView)return mirrorView;
  const view=mirrorView=new WebContentsView({webPreferences:{...shellPreferences,partition:shellPreferences.partition+'-mirror',preload:path.join(__dirname,'browser-chrome-mirror-preload.cjs')}}),contents=view.webContents;
  // Only this page, only the window the main process picked, only right after it asked.
  contents.session.setDisplayMediaRequestHandler((request,callback)=>{const grant=mirrorGrant;mirrorGrant=null;if(!grant||grant.expires<Date.now()||request.frame!==contents.mainFrame)return callback(null);try{callback({video:grant.source});}catch{callback(null);}});
  mirrorOwners.set(contents,input=>mirrorAction(input));contents.on('did-finish-load',()=>{if(!contents.isDestroyed()){contents.send('connect:chrome-mirror-delay',0);contents.send('connect:chrome-mirror-shared',mirrorShared);contents.send('connect:chrome-mirror-mode',mirrorMode);}});
  void contents.loadFile(path.join(__dirname,'browser-chrome-mirror.html'));view.setVisible(false);shell.contentView.addChildView(view);shell.contentView.addChildView(toolbarView);return view;
 }
 async function mirrorAction(input){
  if(!chromeMirror)throw Error('Chrome-Spiegel nicht verfügbar.');
  if(input?.kind==='raise'){await chromeMirror.raise();return{ok:true};}
  if(input?.kind!=='arm')throw Error('Unbekannte Spiegel-Aktion.');
  const found=await chromeMirror.window();if(!found)return{ok:false,reason:'Chrome-Fenster nicht eindeutig gefunden – bitte Chrome neu andocken.'};
  const source=await chromeMirror.source(found.id);if(!source)return{ok:false,reason:'Chrome-Fenster ist nicht als Bildquelle verfügbar.'};
  mirrorGrant={source,expires:Date.now()+5000};return{ok:true};
 }
 async function ensureChromePane(){
  let t=mirrorTab();if(t)return t;
  if(splitLayout.panes(layout??{pane:rootPane()}).length>=6)throw Error('Höchstens 6 Bereiche.');const fresh=newPane();layout=splitLayout.split(layout??{pane:rootPane()},activePane??rootPane(),fresh,'x');
  await openTab(null,null,{pane:fresh,background:true});t=[...tabs.values()].find(x=>x.pane===fresh);if(t){t.chromeMirror=true;t.title='Chrome';bounds();update();}return t??null;
 }
 // The browser window was opened again (e.g. a session start) while Chrome is still docked: bring its pane back.
 let mirrorShared=false,mirrorMode='eco';
 let appliedTabDelay=0;
 const effectiveTabDelay=()=>mirrorShared?0:syncDelay;
 function applyTabSyncDelay(){const next=effectiveTabDelay(),was=appliedTabDelay;if(next===was)return;appliedTabDelay=next;for(const t of tabs.values())if(!t.localFile&&!t.view.webContents.isDestroyed()&&(next>0||was>0))void t.view.webContents.executeJavaScript(setDelayScript(next),true).catch(()=>{});}
 facade.setShared=value=>{mirrorShared=value===true;if(mirrorView&&!mirrorView.webContents.isDestroyed())mirrorView.webContents.send('connect:chrome-mirror-shared',mirrorShared);applyTabSyncDelay();};
 facade.ensureChromePane=async()=>{if(!chromeMirror||!live())return;const t=await ensureChromePane();if(t){placedRect='';select(t.id);mirrorView?.webContents.send('connect:chrome-mirror-rearm');}};
 function screenRect(r){const c=shell.getContentBounds();return{x:c.x+r.x,y:c.y+r.y,width:r.width,height:r.height};}
 function placeChromeSoon(){clearTimeout(placeTimer);placeTimer=setTimeout(()=>{if(Date.now()-followedAt<450){placeChromeSoon();return;}placeTimer=null;if(!live()||!mirrorShown||!mirrorPane||!chromeMirror)return;const rect=screenRect(mirrorPane),key=JSON.stringify(rect);if(key===placedRect&&!chromeHidden)return;placedRect=key;chromeHidden=false;placedAt=Date.now();couple.lastSeen='';void Promise.resolve(chromeMirror.place(rect)).then(()=>{placedAt=Date.now();}).catch(()=>{});},40);}
 // Chrome and the browser window act as one window (Rafael 1.12.2026: "verschiebe oder die größe ändere … wie ein
 // einzelnes Fenster"). Dragging Chrome takes the browser window along; a Chrome resized, maximized or out of place
 // snaps back into its pane; minimizing Chrome minimizes the window. Our own placements are left to settle first.
 let placedAt=0,followedAt=0,coupleTimer=null,arranging=false,lastHandles=[],selfChangeAt=0,connectChangedAt=0;const couple={lastSeen:'',refused:'',followedAt:null};
 const near=(a,b)=>Math.abs(a-b)<=2;
 async function coupleTick(){
  if(!live()||!mirrorShown||chromeHidden||!mirrorPane||!chromeMirror?.bounds||Date.now()-placedAt<700||Date.now()-connectChangedAt<700||shell.isMinimized?.())return;
  const b=await chromeMirror.bounds().catch(()=>null);if(!b||!live()||!mirrorShown||chromeHidden||Date.now()-placedAt<700||Date.now()-connectChangedAt<700)return;
  const step=coupleStep(couple,b,screenRect(mirrorPane),Date.now());
  if(step.action==='minimize')shell.minimize?.();
  else if(step.action==='follow'){const [x,y]=shell.getPosition();followedAt=Date.now();selfChangeAt=Date.now();shell.setPosition(x+step.dx,y+step.dy);}
  else if(step.action==='edges'){followedAt=Date.now();applyEdges();}
  else if(step.action==='snap'){placedRect='';placeChromeSoon();}
 }
 // Chrome resized by hand: an edge next to a divider moves the divider (as if dragged), an edge on the window's
 // border moves that border of the browser window (2.12.2026).
 function applyEdges(){
  if(!mirrorPane||!live()||!chromeMirror?.bounds)return;
  void chromeMirror.bounds().then(c=>{if(!c||!live()||c.windowState!=='normal')return;
   const b=shell.getBounds(),cb=shell.getContentBounds(),top=current()?.googleSignInBlocked?190:TOOLBAR,multi=layout&&layout.pane===undefined,pane=mirrorTab()?.pane;
   const plan=planEdges({splitLayout,layout,pane,win:b,inset:{x:cb.x-b.x,y:cb.y-b.y,w:b.width-cb.width,h:b.height-cb.height},top,gap:multi?6:0,target:{x:c.left,y:c.top,width:c.width,height:c.height}});
   selfChangeAt=Date.now();if(plan.layout!==layout){layout=plan.layout;}
   if(plan.win.x!==b.x||plan.win.y!==b.y||plan.win.width!==b.width||plan.win.height!==b.height)shell.setBounds(plan.win);
   bounds();update();
  }).catch(()=>{});
 }
 // Switching to Connect brings the browser window in front of Chrome: slide it right back under Chrome (keyboard stays
 // where Rafael clicked). Coming from another program, whose windows still lie over Chrome, Chrome is first brought
 // forward and Connect right back (tried live 1.12.2026: Chrome on top, Connect under it, keyboard in Connect).
 let liftedAt=0;
 async function underChrome(lifted=false){
  if((arranging&&!lifted)||!live()||!mirrorShown||chromeHidden||!chromeMirror?.stack||!mirrorPane)return;arranging=true;
  try{
   const [stack,pid]=await Promise.all([chromeMirror.stack(),Promise.resolve(chromeMirror.chromePid?.())]);if(!live()||!Array.isArray(stack))return;
   const me=Number(String(shell.getMediaSourceId?.()??'').split(':')[1]),want=screenRect(mirrorPane);
   const iMe=stack.findIndex(w=>w.id===me),iCh=stack.findIndex(w=>w.pid===pid&&near(w.x,want.x)&&near(w.y,want.y));
   if(iMe<0||iCh<0||iCh<iMe)return;
   const own=shell.getBounds(),overlaps=w=>w.x<own.x+own.width&&own.x<w.x+w.w&&w.y<own.y+own.height&&own.y<w.y+w.h;
   if(stack.slice(iMe+1,iCh).some(w=>w.pid!==process.pid&&w.pid!==pid&&overlaps(w))){
    if(lifted||Date.now()-liftedAt<2000||!chromeMirror.raise)return;liftedAt=Date.now();
    const {app,BaseWindow:Windows}=require('electron'),back=Windows.getFocusedWindow?.()??shell;
    await chromeMirror.raise();await new Promise(r=>setTimeout(r,120));if(!live())return;
    app.focus({steal:true});if(!back.isDestroyed?.())back.focus();await new Promise(r=>setTimeout(r,150));return underChrome(true);}
   const below=stack.slice(iCh+1).find(w=>w.id!==me);if(below)shell.moveAbove(`window:${below.id}:0`);
  }catch{}finally{arranging=false;}
 }
 function hideChrome(){if(chromeHidden||!chromeMirror)return;chromeHidden=true;placedRect='';void Promise.resolve(chromeMirror.hide()).catch(()=>{});}
 function placeMirror(rects,area){
  const t=chromeMirror?mirrorTab():null;
  if(!t){if(mirrorShown){mirrorShown=false;mirrorView?.setVisible(false);}return;}
  const visible=paneActive.get(t.pane)===t.id&&shell.isMinimized?.()!==true;
  if(!visible){if(mirrorShown){mirrorShown=false;mirrorView?.setVisible(false);}hideChrome();return;}
  const r=rects.get(t.pane)??area,view=ensureMirrorView();mirrorPane=r;view.setBounds({x:r.x,y:r.y,width:Math.max(1,r.width),height:Math.max(1,r.height)});
  if(!mirrorShown){mirrorShown=true;view.setVisible(true);shell.contentView.addChildView(view);shell.contentView.addChildView(toolbarView);}
  placeChromeSoon();
 }
 function bounds(){if(!live())return;const[width,height]=shell.getContentSize();placedToolbar=toolbarHeight();toolbarView.setBounds({x:0,y:0,width,height:Math.min(height,placedToolbar)});const top=current()?.googleSignInBlocked?190:TOOLBAR,area={x:0,y:top,width:Math.max(1,width),height:Math.max(1,height-top)},multi=layout&&layout.pane===undefined,geo=layout?splitLayout.geometry(layout,area,multi?6:0):{panes:[],handles:[]},rects=new Map(geo.panes.map(p=>[p.id,p.rect]));for(const t of tabs.values()){const r=rects.get(t.pane)??area;t.view.setBounds({x:r.x,y:r.y,width:Math.max(1,r.width),height:Math.max(1,r.height)});t.view.setVisible(!t.chromeMirror&&(paneActive.get(t.pane)===t.id||(!t.pane&&t.id===active)));}lastHandles=geo.handles;placeMirror(rects,area);placeDividers(geo.handles);}
 function placeDividers(handles){const live=new Set();for(const handle of handles){live.add(handle.key);let entry=dividers.get(handle.key);if(!entry){const view=new WebContentsView({webPreferences:{...shellPreferences,partition:shellPreferences.partition,preload:path.join(__dirname,'browser-divider-preload.cjs')}});entry={view,handle,start:null};dividers.set(handle.key,entry);dividerOwners.set(view.webContents,{move:(phase,delta)=>dragDivider(entry,phase,delta)});shell.contentView.addChildView(view);shell.contentView.addChildView(toolbarView);void view.webContents.loadFile(path.join(__dirname,'browser-divider.html'),{query:{axis:handle.axis}});}entry.handle=handle;entry.view.setBounds(handle.rect);}for(const [key,entry]of dividers)if(!live.has(key)){dividerOwners.delete(entry.view.webContents);shell.contentView.removeChildView(entry.view);void destroyContents(entry.view.webContents);dividers.delete(key);}}
 // Dragging a border: the change since the drag started, as a share of that split's size.
 function dragDivider(entry,phase,delta){if(!layout||!live())return;connectChangedAt=Date.now();if(phase==='start'){entry.start=splitLayout.clone(layout);return;}if(!entry.start)return;try{layout=splitLayout.resize(entry.start,entry.handle.path,entry.handle.index,Number(delta)/Math.max(1,entry.handle.size));}catch{return;}bounds();if(phase==='end'){entry.start=null;update();}}
 // Moving a tab into another pane or into a new pane beside one (28.11.2026: "tabs per drag and drop ... in die
 // geteilte ansicht schieben" and right click "In geteilter Ansicht (n) öffnen"). A pane left empty closes.
 const paneNumber=pane=>splitLayout.panes(layout??{pane:rootPane()}).indexOf(pane)+1;
 function moveTab(id,{pane=null,axis=null,before=false}={}){
  const t=tabs.get(id);if(!t)throw Error('Tab nicht verfügbar.');const from=t.pane??rootPane(),all=splitLayout.panes(layout??{pane:from}),target=pane??from;
  if(!all.includes(target))throw Error('Bereich nicht gefunden.');const alone=paneTabs(from).length===1;let to=target;
  if(axis!==null){if(!['x','y'].includes(axis))throw Error('Ungültige Teilung.');if(alone&&target===from)return state();if(all.length>=6&&!alone)throw Error('Höchstens 6 Bereiche.');to=newPane();layout=splitLayout.split(layout??{pane:from},target,to,axis,before===true);}
  else if(to===from)return select(id);
  t.pane=to;paneActive.set(to,id);
  if(alone){layout=splitLayout.remove(layout,from)??{pane:to};paneActive.delete(from);}else if(paneActive.get(from)===id)paneActive.set(from,paneTabs(from)[0].id);
  return select(id);
 }
 function pageArea(){const[width,height]=shell.getContentSize(),top=current()?.googleSignInBlocked?190:TOOLBAR;return{x:0,y:top,width:Math.max(1,width),height:Math.max(1,height-top)};}
 // Where the cursor would drop the dragged tab: a pane (center) or a new pane at one of its edges.
 function dropTarget(id){
  const t=tabs.get(id);if(!t||!live())return null;let point,c;try{point=cursorPoint();c=shell.getContentBounds();}catch{return null;};const x=point.x-c.x,y=point.y-c.y,l=layout??{pane:rootPane()};
  const geo=splitLayout.geometry(l,pageArea(),l.pane===undefined?6:0),hit=geo.panes.find(p=>x>=p.rect.x&&x<=p.rect.x+p.rect.width&&y>=p.rect.y&&y<=p.rect.y+p.rect.height);if(!hit)return null;
  const zone=splitLayout.dropZone(hit.rect,{x,y});if(!zone)return null;const alone=paneTabs(t.pane).length===1;
  if(hit.id===t.pane&&(zone.zone==='center'||alone))return null;if(zone.zone!=='center'&&!alone&&splitLayout.panes(l).length>=6)return null;
  return{pane:hit.id,...zone,label:zone.zone==='center'?'In geteilte Ansicht '+paneNumber(hit.id)+' verschieben':'Neue geteilte Ansicht '+(zone.axis==='x'?(zone.before?'links':'rechts'):(zone.before?'oben':'unten'))};
 }
 let dropHint=null,dragWatch=null,dragGuard=null,dragging=null,hintLabel='',hintRect='',hintShown=false;
 function showDropHint(target){
  if(!target){if(hintShown){hintShown=false;dropHint?.setVisible(false);}return;}
  if(!dropHint){dropHint=new WebContentsView({webPreferences:{...shellPreferences,preload:path.join(__dirname,'browser-drop-hint-preload.cjs')}});dropHint.setBackgroundColor?.('#00000000');dropOwners.set(dropHint.webContents,()=>dropOnHint());void dropHint.webContents.loadFile(path.join(__dirname,'browser-drop-hint.html'));hintLabel='';hintRect='';}
  const rect=JSON.stringify(target.hint);if(rect!==hintRect){hintRect=rect;dropHint.setBounds(target.hint);}
  if(!hintShown){hintShown=true;shell.contentView.addChildView(dropHint);shell.contentView.addChildView(toolbarView);dropHint.setVisible(true);}
  if(hintLabel!==target.label){hintLabel=target.label;const show=()=>void dropHint?.webContents.executeJavaScript('window.setLabel&&setLabel('+JSON.stringify(target.label)+')',true).catch(()=>{});if(dropHint.webContents.isLoading())dropHint.webContents.once('did-finish-load',show);else show();}
 }
 function endTabDrag(){clearInterval(dragWatch);clearTimeout(dragGuard);dragWatch=null;dragGuard=null;dragging=null;showDropHint(null);}
 const moveTo=(id,target)=>moveTab(id,target.zone==='center'?{pane:target.pane}:{pane:target.pane,axis:target.axis,before:target.before});
 // The lit-up overlay accepts the drop itself, so the tab lands where it was let go (no snap-back delay).
 function dropOnHint(){const id=dragging;if(!id)return;const target=dropTarget(id);endTabDrag();if(!target)return;try{moveTo(id,target);update();}catch(error){if(live())toolbarContents.send('connect:browser-tabs-notice',error.message);}}
 function tabDrag(input){
  const id=String(input.id);if(input.phase==='start'){if(!tabs.has(id))throw Error('Tab nicht verfügbar.');endTabDrag();dragging=id;dragWatch=setInterval(()=>{if(!dragging||!live()||!tabs.has(dragging))return endTabDrag();showDropHint(dropTarget(dragging));},60);dragGuard=setTimeout(endTabDrag,30000);return state();}
  if(input.phase!=='end')throw Error('Ungültiges Ziehen.');const target=dragging===id&&input.handled!==true?dropTarget(id):null;endTabDrag();
  if(!target)return state();return moveTo(id,target);
 }
 // Right click on a tab: "In geteilter Ansicht 2 öffnen" for every other pane, plus a new one beside or below.
 function tabMenuItems(id){
  const t=tabs.get(id);if(!t)return[];const all=splitLayout.panes(layout??{pane:rootPane()}),alone=paneTabs(t.pane).length===1,items=[];
  const run=fn=>()=>{try{fn();update();}catch(error){if(live())toolbarContents.send('connect:browser-tabs-notice',error.message);}};
  all.forEach((pane,i)=>{if(pane!==t.pane)items.push({label:'In geteilter Ansicht '+(i+1)+' öffnen',click:run(()=>moveTab(id,{pane}))});});
  if(!alone&&all.length<6){if(items.length)items.push({type:'separator'});const n=all.length+1;
   items.push({label:'In geteilter Ansicht '+n+' öffnen – daneben',click:run(()=>moveTab(id,{pane:t.pane,axis:'x'}))},{label:'In geteilter Ansicht '+n+' öffnen – darunter',click:run(()=>moveTab(id,{pane:t.pane,axis:'y'}))});}
  if(items.length)items.push({type:'separator'});items.push({label:'Tab schließen',click:()=>void closeTab(id).catch(()=>{})});
  return items;
 }
 function select(id){panel='';if(!tabs.has(id))throw Error('Tab nicht verfügbar.');if(active!==id)lobby?.navigated();active=id;{const t=tabs.get(id);if(!t.pane)t.pane=rootPane();activePane=t.pane;paneActive.set(t.pane,id);}bounds();current().view.webContents.focus();update();wc.emit('tab-selected',id);{const t=current();if(t&&!t.localFile&&!t.googleSignInBlocked&&!t.view.webContents.isDestroyed())detectGoogleRefusal(t,t.view.webContents);}return state();}
 // Google sign-in is allowed in the internal browser. Remember its address so the
 // Chrome fallback can reopen it if Google still refuses this browser.
 function blockGoogleSignIn(t,url){
  if(isGoogleSignIn(url))t.googleSignInUrl=url;
  return false;
 }
 const chromiumSessions=new WeakSet();
 function presentAsChromium(ses){if(!ses||chromiumSessions.has(ses))return;chromiumSessions.add(ses);try{ses.setUserAgent(chromiumUserAgent(ses.getUserAgent()));}catch{}}
 // Other sites (e.g. Canva behind Cloudflare) may refuse this browser after a
 // sign-in redirect. Offer the same Chrome fallback, starting at the site itself.
 function detectSiteRefusal(t,contents,url,status){
  if(isGoogleSignIn(url)||(status!==403&&status!==429))return;
  void contents.executeJavaScript('document.body?document.body.innerText.slice(0,4000):""',true).then(text=>{if(contents.isDestroyed()||contents.getURL()!==url||!isSiteRefusal(status,url,text))return;t.refusedBy=siteName(url);t.refusalKind=isSecurityCheck(text)?'check':'refused';t.googleSignInUrl=new URL(url).origin+'/';t.googleSignInBlocked=true;bounds();update();}).catch(()=>{});
 }
 // Google refused a tool's "Sign in with Google" here: run Google's part in the real Chrome and bring only the
 // tool's return (one-time code) back into this browser, so the tool is signed in here (28.11.2026).
 const noteOAuth=(holder,url)=>{const request=googleOAuthRequest(String(url??''));if(request)holder.oauthRequest=request;};
 const waitingPage='data:text/html;charset=utf-8,'+encodeURIComponent('<!doctype html><meta charset=utf-8><title>Anmeldung in Chrome</title><body style="font:15px -apple-system,Segoe UI,sans-serif;background:#111827;color:#f3f4f6;display:grid;place-items:center;height:100vh;margin:0;text-align:center"><div><b>Google-Anmeldung läuft im Chrome-Fenster.</b><br><br>Danach bist du hier automatisch angemeldet.</div>');
 function returnFromChrome(request,target,fallback){
  const say=text=>{if(live()&&!closing)toolbarContents.send('connect:browser-tabs-notice',text);};
  say(`Google erlaubt die Anmeldung nur in Chrome – bitte im Chrome-Fenster bestätigen, danach ist ${siteName(request.redirect)} hier angemeldet.`);
  void Promise.resolve(authorize(request)).then(back=>{const where=target();if(!where||where.isDestroyed())return;void where.loadURL(back).catch(()=>{});say(`${siteName(request.redirect)}: Anmeldung aus Chrome übernommen.`);},error=>{say('Anmeldung über Chrome nicht abgeschlossen ('+error.message+') – bitte erneut „Mit Google anmelden“ wählen.');fallback?.();});
 }
 // Google's ID-token sign-in (e.g. Chordify): the tool signs in in Chrome, its token request is sent from here.
 function replaySignIn(contents,request){
  const type=request.headers?.['content-type']??'application/x-www-form-urlencoded';
  if(request.resourceType==='Document'){try{request.report?.({status:'seite-geladen'});}catch{}return contents.loadURL(request.url,{postData:[{type:'rawData',bytes:Buffer.from(String(request.postData??''),'utf8')}],extraHeaders:'Content-Type: '+type});}
  const script=`fetch(${JSON.stringify(request.url)},{method:${JSON.stringify(request.method||'POST')},headers:${JSON.stringify(request.headers||{})},body:${JSON.stringify(request.postData??'')},credentials:'include'}).then(r=>r.status).catch(()=>0)`;
  return contents.executeJavaScript(script,true).then(status=>{try{request.report?.({status,page:new URL(contents.getURL()).host});}catch{}if(!(status>=200&&status<400))throw Error('Antwort '+status);if(!contents.isDestroyed())contents.reload();});
 }
 function signInViaChrome(t,page){
  const say=text=>{if(live()&&!closing)toolbarContents.send('connect:browser-tabs-notice',text);};
  say(`Google erlaubt die Anmeldung nur in Chrome – bitte im Chrome-Fenster bei ${siteName(page)} „Mit Google anmelden“ wählen, danach bist du hier angemeldet.`);
  void Promise.resolve(captureSignIn({url:page})).then(request=>{const contents=t.view.webContents;if(contents.isDestroyed())return;return Promise.resolve(replaySignIn(contents,request)).then(()=>{t.googleSignInBlocked=false;bounds();update();say(`${siteName(page)}: Anmeldung aus Chrome übernommen.`);});}).catch(error=>say('Anmeldung über Chrome nicht abgeschlossen ('+error.message+') – bitte erneut „Mit Google anmelden“ wählen.'));
 }
 function detectGoogleRefusal(t,contents){
  let url='';try{url=contents.getURL();}catch{return;}
  if(!isGoogleSignIn(url))return;
  // Refused: continue in the real Chrome window automatically (once per refusal), banner stays as the way back.
  // 28.11.2026: once per refusal address (navigation events may clear the banner flag again), open where
  // Google would have continued (e.g. YouTube) in the real Chrome window, then move this tab off the refusal
  // page to that site's start page so a restored tab does not reopen Chrome on every start.
  const handOver=()=>{t.refusedBy='Google';t.googleSignInBlocked=true;bounds();update();if(t.refusalHandledUrl===url)return;t.refusalHandledUrl=url;if(authorize&&t.oauthRequest){const request=t.oauthRequest;t.oauthRequest=null;void contents.loadURL(waitingPage).catch(()=>{});returnFromChrome(request,()=>contents,()=>{try{if(contents.navigationHistory.canGoBack())contents.navigationHistory.goBack();}catch{}});return;}const target=googleContinueTarget(url)||(t.googleSignInUrl&&!isGoogleRejection(t.googleSignInUrl)?t.googleSignInUrl:null);const say=text=>{if(live()&&!closing)toolbarContents.send('connect:browser-tabs-notice',text);};if(!openExternal||!target||!/^https:/.test(target)){say('Google erlaubt die Anmeldung nur in Chrome – bitte „In Chrome öffnen“ wählen.');return;}// The continue address alone may not render signed out (YouTube's sign-in handler), Google's account chooser with it as return does.
  const chooser='https://accounts.google.com/AccountChooser?continue='+encodeURIComponent(target);void Promise.resolve(openExternal(chooser)).then(()=>{say(`Google erlaubt die Anmeldung nur in Chrome – die Anmeldung für ${siteName(target)} ist jetzt im Chrome-Fenster geöffnet.`);let home=null;try{home=new URL(target).origin+'/';}catch{}if(home&&!contents.isDestroyed()&&contents.getURL()===url)void contents.loadURL(home).catch(()=>{});},error=>say('Chrome-Fenster nicht geöffnet: '+error.message));};
  if(isGoogleRejection(url)){handOver();return;}
  void contents.executeJavaScript('document.body?document.body.innerText.slice(0,4000):""',true).then(text=>{if(!contents.isDestroyed()&&contents.getURL()===url&&isGoogleRejection(url,text))handOver();}).catch(()=>{});
 }
 const refusalWatch=setInterval(()=>{try{const t=current();if(!t||t.localFile||t.view.webContents.isDestroyed())return;const url=t.view.webContents.getURL();if(isGoogleRejection(url)&&t.refusalHandledUrl!==url)detectGoogleRefusal(t,t.view.webContents);}catch{}},2000);
 function navigate(t,address){
  if(blockGoogleSignIn(t,address)){t.loading=false;update();return Promise.resolve();}
  return navigateTab(t,address);
 }
 function wire(t){const contents=t.view.webContents;
  // Clicking into a page makes its pane the one the toolbar (address, back, tabs) works on.
  contents.on('focus',()=>{// Only the tab a pane shows may take over (hidden tabs get focus events while views are rearranged).
  if(!tabs.has(t.id)||!t.pane||paneActive.get(t.pane)!==t.id||activePane===t.pane&&active===t.id)return;activePane=t.pane;paneActive.set(t.pane,t.id);active=t.id;update();});
  const enableZoom=()=>{void contents.setVisualZoomLevelLimits?.(1,3)?.catch(()=>{});};
  enableZoom();
  function recordVisit(){
   if(t.localFile||!history||restoring||t.error)return;
   let url;try{url=practiceUrl(contents.getURL());}catch{return;}
   void history.record(url,contents.getTitle()).catch(()=>{});
  }
  for(const name of ['will-navigate','will-redirect'])contents.on(name,(event,url)=>{if(t.localFile){if(url!==t.localFile.page)event.preventDefault();return;}try{practiceUrl(url);}catch{event.preventDefault();return;}if(blockGoogleSignIn(t,url)){event.preventDefault();return;}wc.emit(name,event,url);});
  contents.on('will-prevent-unload',(...args)=>wc.emit('will-prevent-unload',...args));
  contents.on('did-start-navigation',(...args)=>{if(args[3]&&!args[2]){t.documentCommitted=false;if(t.id===active)lobby?.navigated();t.loading=true;t.error=false;t.googleSignInBlocked=false;t.refusalKind=null;try{t.sessionUrl=practiceUrl(args[1]);}catch{t.sessionUrl='about:blank';}t.revision++;wc.emit('source-navigation',t.id);if(t.id===active)wc.emit('did-start-navigation',...args);}update();});
  contents.on('did-finish-load',()=>{t.finishedRevision=t.revision;enableZoom();recordVisit();if(tempoSet)applyTempo(contents);detectGoogleRefusal(t,contents);const tabDelay=effectiveTabDelay();if(tabDelay>0&&!t.localFile)void contents.executeJavaScript(setDelayScript(tabDelay),true).catch(()=>{});if(t.pendingRefusal){const r=t.pendingRefusal;t.pendingRefusal=null;detectSiteRefusal(t,contents,r.url,r.status);}});
  contents.on('did-frame-finish-load',(_event,main,processId,routingId)=>{
   if(main||!tempoSet||contents.isDestroyed())return;
   const frame=contents.mainFrame?.framesInSubtree.find(item=>item.processId===processId&&item.routingId===routingId);
   applyEmbeddedTempo(frame);
  });
  // Right click on a link: open it behind the current page, or copy its address.
  contents.on('context-menu',(_event,params)=>{
   if(!live()||closing||t.localFile)return;
   let link=null;try{link=practiceUrl(params?.linkURL);}catch{}
   const selection=typeof params?.selectionText==='string'?params.selectionText.trim().slice(0,100000):'';
   // Electron 45 writes asynchronously; a failed copy must be reported, not left unhandled.
   const copy=async text=>{try{await copyText(text);}catch(error){if(live()&&!closing)toolbarContents.send('connect:browser-tabs-notice',error.message);}};
   const items=[...(link?[{label:'Link in neuem Tab öffnen',click:()=>{void openTab(link,null,{background:true}).catch(error=>{if(live()&&!closing)toolbarContents.send('connect:browser-tabs-notice',error.message);});}},{label:'Link kopieren',click:()=>copy(link)}]:[]),...(selection?[...(link?[{type:'separator'}]:[]),{label:'Kopieren',click:()=>copy(selection)}]:[]),...(params?.isEditable?[{label:'Einfügen',click:()=>contents.paste()}]:[])];
   if(items.length)popupMenu(items,shell);
  });
  contents.on('did-stop-loading',()=>{t.loading=false;update();wc.emit('sources-changed');});
  contents.on('did-fail-load',(_e,code,_d,_u,main)=>{if(main&&code!==-3&&!(code===-2&&t.googleSignInBlocked)){t.error=true;wc.emit('source-gone',t.id);update();}});
  contents.on('did-start-navigation',(event,url)=>noteOAuth(t,url??event?.url));contents.on('did-redirect-navigation',(event,url)=>noteOAuth(t,url??event?.url));contents.on('did-navigate',(_event,url,status)=>{t.documentCommitted=true;update();t.pendingRefusal={url,status};});contents.on('did-navigate-in-page',(_event,_url,main)=>{if(main){recordVisit();// Google moves from the account chooser to its refusal without a page load (28.11.2026).
 detectGoogleRefusal(t,contents);}update();});
  contents.on('page-title-updated',(_event,title)=>{if(!t.localFile)t.title=String(title).slice(0,200);update();});
  contents.on('render-process-gone',(...args)=>{if(t.id===active)lobby?.navigated();t.loading=false;t.error=true;wc.emit('source-gone',t.id);if(t.id===active)wc.emit('render-process-gone',...args);update();});
  contents.setWindowOpenHandler(details=>{// Generated files (e.g. a MusicXML export) opened as blob:/data: windows are downloads (28.11.2026).
  if(!t.localFile&&/^(blob|data):/i.test(details.url||'')){try{contents.downloadURL(details.url);}catch{}return{action:'deny'};}
  if(t.localFile||blockGoogleSignIn(t,details.url))return{action:'deny'};if(popup)return popup(details);if(isSignInPopup(details)){const o=popupWindowOptions(details.features);return{action:'allow',overrideBrowserWindowOptions:{...o,parent:shell,webPreferences:{...o.webPreferences,partition:remotePreferences.partition,preload:remotePreferences.preload}}};}try{void openTab(practiceUrl(details.url)).catch(()=>{});}catch{}return{action:'deny'};});
  // Real sign-in popups: same session (cookies), Chrome identity, no further
  // popups of their own (those open as tabs), only web addresses.
  contents.on('did-create-window',child=>{const cw=child.webContents;presentAsChromium(cw.session);try{cw.setUserAgent(chromiumUserAgent(cw.getUserAgent()));}catch{}cw.setWindowOpenHandler(d=>{try{void openTab(practiceUrl(d.url)).catch(()=>{});}catch{}return{action:'deny'};});cw.on('will-navigate',(event,url)=>{if(!/^https?:/.test(url))event.preventDefault();});cw.on('did-finish-load',()=>{if(isGoogleSignIn(cw.getURL()))t.googleSignInUrl=cw.getURL();});const popupState={};cw.on('did-start-navigation',(event,url)=>noteOAuth(popupState,url??event?.url));cw.on('did-redirect-navigation',(event,url)=>noteOAuth(popupState,url??event?.url));
   // 27.11.2026: "Sign in with Google" of a tool (e.g. Songscription) runs in this popup. When Google refuses
   // the embedded browser here, nothing used to happen but Google's raw page. Hand the tool over to the real
   // Chrome window instead (no disguise): close the dead popup and open the tool's own page there.
   let handedOver=false;const refused=()=>{if(handedOver||cw.isDestroyed())return;const url=cw.getURL();const decide=text=>{if(handedOver||cw.isDestroyed()||cw.getURL()!==url||!isGoogleRejection(url,text))return;handedOver=true;if(authorize&&popupState.oauthRequest){const request=popupState.oauthRequest;void cw.loadURL(waitingPage).catch(()=>{});returnFromChrome(request,()=>cw.isDestroyed()?t.view.webContents:cw,()=>{try{child.close();}catch{}});return;}handedOver=true;const page=t.view.webContents.getURL();t.refusedBy='Google';t.googleSignInBlocked=true;if(/^https?:/.test(page))t.googleSignInUrl=page;try{child.close();}catch{}bounds();update();if(captureSignIn&&/^https:/.test(page)){signInViaChrome(t,page);return;}if(openExternal&&/^https?:/.test(page))void Promise.resolve(openExternal(practiceUrl(page))).then(()=>{if(live()&&!closing)toolbarContents.send('connect:browser-tabs-notice',`Google erlaubt die Anmeldung nur in Chrome – ${siteName(page)} ist jetzt im Chrome-Fenster geöffnet.`);},error=>{if(live()&&!closing)toolbarContents.send('connect:browser-tabs-notice','Chrome-Fenster nicht geöffnet: '+error.message);});};if(isGoogleRejection(url))decide('');else if(/^https:\/\/accounts\.google\.com\//.test(url))void cw.executeJavaScript('document.body?document.body.innerText.slice(0,4000):""',true).then(decide).catch(()=>{});};
   cw.on('did-finish-load',refused);cw.on('did-navigate',refused);cw.on('did-navigate-in-page',refused);});
  contents.on('before-input-event',(event,input)=>{if(input.type!=='keyDown')return;const key=input.key.toLowerCase();if(!(input.control||input.meta))return;if(['+','=','-','0'].includes(key)&&typeof contents.getZoomFactor==='function'){event.preventDefault();contents.setZoomFactor(key==='0'?1:Math.max(.5,Math.min(3,contents.getZoomFactor()*(key==='-'?1/1.2:1.2))));}else if(key==='t'){event.preventDefault();void action({kind:'add'}).catch(()=>{});}else if(key==='w'){event.preventDefault();void closeTab(t.id);}else if(key==='l'){event.preventDefault();shell.webContents.focus();shell.webContents.send('connect:browser-tabs-focus');}else if(key==='tab'){event.preventDefault();const ids=[...tabs.keys()],index=ids.indexOf(active);select(ids[(index+(input.shift?-1:1)+ids.length)%ids.length]);}});
 }
 function createTab(url,localFile=null,{background=false,pane=null}={}){
  if(!live()||closing)throw Error('Browserfenster geschlossen.');if(tabs.size>=32)throw Error('Bitte zuerst einen Tab schließen.');const address=localFile?localFile.page:url===null?null:practiceUrl(url);
  const preferences=localFile?{...remotePreferences,partition:remotePreferences.partition+'-local',plugins:true}:remotePreferences;
  const view=new WebContentsView({webPreferences:preferences});presentAsChromium(view.webContents.session);
  if(localFile)restrictSession(view.webContents.session);
  const t={id:String(++sequence),view,title:localFile?.name??'Neuer Tab',loading:!!address,error:false,revision:0,sessionUrl:localFile?'about:blank':address??'about:blank',localFile,pane:pane??rootPane()};if(!paneActive.has(t.pane))paneActive.set(t.pane,t.id);view.webContents.setAudioMuted(audioMuted);tabs.set(t.id,t);shell.contentView.addChildView(view);shell.contentView.addChildView(toolbarView);wire(t);registeredRemote(view.webContents);if(background){bounds();update();}else select(t.id);wc.emit('sources-changed');
  const load=async()=>{try{await navigationReady;if(localFile)await view.webContents.loadURL(address);else await navigate(t,address??'about:blank');}catch(error){if(!live()||!tabs.has(t.id))return state();t.loading=false;t.error=true;update();throw error;}return state();};
  return{t,load};
 }
 function openTab(url,localFile=null,options={}){return createTab(url,localFile,options).load();}
 function destroyContents(contents){if(contents.isDestroyed())return Promise.resolve();return new Promise(resolve=>{contents.once('destroyed',resolve);contents.close();});}
 async function closeTab(id){const t=tabs.get(id);if(!t)return state();if(t.chromeMirror)hideChrome();if(dragging===id)endTabDrag();if(tabs.size===1){shell.close();return{active:null,tabs:[]};}const ids=[...tabs.keys()],index=ids.indexOf(id);tabs.delete(id);registry.delete(t.view.webContents);shell.contentView.removeChildView(t.view);{const left=paneTabs(t.pane);if(!left.length&&layout&&layout.pane===undefined){layout=splitLayout.remove(layout,t.pane);paneActive.delete(t.pane);if(activePane===t.pane)activePane=splitLayout.panes(layout)[0];}else if(paneActive.get(t.pane)===id&&left.length){const near=ids.slice(index+1).concat(ids.slice(0,index).reverse()).find(other=>tabs.get(other)?.pane===t.pane);paneActive.set(t.pane,near??left[0].id);}}if(active===id){const next=paneActive.get(activePane)??ids[index+1]??ids[index-1];select(tabs.has(next)?next:[...tabs.keys()][0]);}else bounds();wc.emit('sources-changed');await destroyContents(t.view.webContents);update();return state();}
 function registeredRemote(contents){
  registry.set(contents,input=>{
   if(input.kind!=='dropped-files'||!live()||closing)throw Error('Ungültige Dateiablage.');
   return openLocalFiles(input.paths);
  });
  contents.once('destroyed',()=>registry.delete(contents));
 }
 async function openLocalFiles(paths){
  if(!Array.isArray(paths)||!paths.length||paths.length>16)throw Error('Bis zu 16 Dateien auswählen.');
  let unsupported=0;
  for(const file of paths){
   if(!live()||closing)break;
   const material=await localMaterial(file);
   if(!material){unsupported++;continue;}
   if(!live()||closing)break;
   await openTab(null,material);
  }
  if(unsupported&&live())toolbarContents.send('connect:browser-tabs-notice',unsupported+' Datei(en) nicht unterstützt.');
  return state();
 }
 function applyEmbeddedTempo(frame){
  if(!frame||frame.isDestroyed()||!/^https?:/.test(frame.url))return;
  void frame.executeJavaScript('('+embeddedMediaTempo.toString()+')('+(tempo/100)+')').catch(()=>{});
 }
 function applyTempo(contents){
  if(contents.isDestroyed())return;
  contents.send('connect:browser-tempo',tempo);
  const main=contents.mainFrame;
  for(const frame of main?.framesInSubtree??[])if(frame!==main)applyEmbeddedTempo(frame);
 }
 async function action(input){if(!input||typeof input!=='object'||typeof input.kind!=='string')throw Error('Ungültige Browseraktion.');if(input.kind==='state')return state();
 if(input.kind==='sync-offset'){const ms=Math.round(Number(input.ms));if(!Number.isFinite(ms)||ms< -200||ms>400)throw Error('Ungültige Feinabstimmung.');syncOffsetMs=ms;update();wc.emit('program-controls-changed');return state();}
 if(input.kind==='sync-mode'){if(!['host','guest'].includes(input.mode))throw Error('Unbekannter Sync-Modus.');syncMode=input.mode;update();wc.emit('program-controls-changed');return state();}
 if(input.kind==='pitch'){
  if(!Number.isInteger(input.semitones)||Math.abs(input.semitones)>12)throw Error('Ungültige Tonhöhe.');
  pitchSemitones=input.semitones;update();wc.emit('program-controls-changed');return state();
 }
 if(input.kind==='tempo'){
  if(!Number.isInteger(input.percent)||input.percent<50||input.percent>200)throw Error('Ungültiges Tempo.');
  tempo=input.percent;tempoSet=true;
  for(const tab of tabs.values())applyTempo(tab.view.webContents);
  update();return state();
 }
 if(input.kind==='dropped-files')return openLocalFiles(input.paths);
 if(input.kind==='download-folder'){if(!downloads)throw Error('Downloads sind hier nicht verfügbar.');await downloads.choose();update();return state();}
 if(input.kind==='download-folder-reset'){if(!downloads)throw Error('Downloads sind hier nicht verfügbar.');downloads.reset();update();return state();}
 if(input.kind==='open-files'){
  if(!dialog)throw Error('Dateiauswahl nicht verfügbar.');
  const result=await dialog.showOpenDialog(shell,{title:'Unterrichtsmaterial öffnen',properties:['openFile','multiSelections'],filters:[{name:'Audio, Video, PDF, Bilder und Text',extensions:lessonFiles}]});
  return !result.canceled&&result.filePaths.length?openLocalFiles(result.filePaths):state();
 }
 if(input.kind==='shortcut-url')return shortcutUrl(input.url);
 // A shortcut marked "In Chrome öffnen" (2.12.2026) goes straight to the docked Chrome.
 if(input.kind==='shortcut-chrome'){
  const url=practiceUrl(input.url);if(!openExternal||!/^https:/.test(url??''))throw Error('Kurzbefehl kann nicht in Chrome öffnen.');
  if(chromeMirror){const t=await ensureChromePane();await openExternal(url);if(t&&tabs.has(t.id)){placedRect='';select(t.id);mirrorView?.webContents.send('connect:chrome-mirror-rearm');}return state();}
  await openExternal(url);return state();
 }
 // Chrome start / restart buttons (2.12.2026).
 if(input.kind==='reveal-download'){const file=String(input.path??''),folder=downloads?.status?.().folder;if(!folder||!file.startsWith(require('node:path').join(folder,'/'))||!require('node:fs').existsSync(file))throw Error('Datei nicht gefunden.');require('electron').shell.showItemInFolder(file);return state();}
 if(input.kind==='chrome-start'||input.kind==='chrome-restart'){
  if(!chromeMirror||!openExternal)throw Error('Chrome ist hier nicht verfügbar.');
  const t=await ensureChromePane();
  if(input.kind==='chrome-restart'){if(!chromeMirror.restart)throw Error('Neustart nicht verfügbar.');placedRect='';await chromeMirror.restart();}
  else{const page=current(),url=page&&!page.chromeMirror&&/^https:/.test(page.view.webContents.getURL())?page.view.webContents.getURL():'https://www.google.com/';await openExternal(url);}
  if(t&&tabs.has(t.id)){placedRect='';select(t.id);mirrorView?.webContents.send('connect:chrome-mirror-rearm');}update();return state();
 }
 if(input.kind==='open-external'){
  // A blocked Google sign-in opens that sign-in page itself (it carries the return address).
  const t=current(),url=(t?.googleSignInBlocked&&t.googleSignInUrl)||t?.view.webContents.getURL();
  if(!openExternal||t?.localFile||!/^https?:/.test(url??''))throw Error('Keine Webseite geöffnet.');
  if(chromeMirror){
   const t=await ensureChromePane();
   await openExternal(practiceUrl(url));if(t&&tabs.has(t.id)){placedRect='';select(t.id);mirrorView?.webContents.send('connect:chrome-mirror-rearm');}
   return state();
  }
  if(chromeFollow)makeRoomForChrome();
  await openExternal(practiceUrl(url));
  return state();
 }
 if(input.kind==='suggest')return history?.suggest(input.query)??[];
 if(input.kind==='history')return history?.visits()??[];
 if(input.kind==='lobby-answer'){if(!lobby)throw Error('Lobby-Mikrofon nicht verfügbar.');lobby.answer(String(input.id),input.ids===null?null:input.ids);return state();}
 if(input.kind==='lobby-select'){if(!lobby)throw Error('Lobby-Mikrofon nicht verfügbar.');lobby.select(input.ids);return state();}
 if(input.kind==='dismiss-google'){const t=current();if(t){t.googleSignInBlocked=false;bounds();update();}return state();}if(input.kind==='panel'){if(!['','suggestions','history','settings','shortcut','lobby'].includes(input.panel))throw Error('Unbekannte Ansicht.');panel=input.panel;bounds();return state();}if(input.kind==='restore-session'){if(!tabSessions||typeof input.enabled!=='boolean')throw Error('Ungültiger Speicherzustand.');restoreEnabled=input.enabled;remember();await tabSessions.flush();const failure=tabSessions.snapshot().error;if(failure)throw Error(failure);update();return state();}await navigationReady;if(input.kind==='passwords'){if(!passwords)throw Error('Passwortspeicher nicht verfügbar.');const t=current(),revision=t.revision,url=t.view.webContents.getURL();await passwords.open({window:shell,contents:t.view.webContents,unchanged:()=>live()&&!closing&&current()===t&&t.revision===revision&&!t.view.webContents.isDestroyed()&&t.view.webContents.getURL()===url,notify:text=>{if(live())toolbarContents.send('connect:browser-tabs-notice',text);},position:{}});return state();}if(input.kind==='shortcut')return openTab(practiceUrl(input.url));if(input.kind==='add'){const result=await openTab(null);shell.webContents.focus();shell.webContents.send('connect:browser-tabs-focus',true);return result;}if(input.kind==='split'){if(!['x','y'].includes(input.axis))throw Error('Ungültige Teilung.');if(splitLayout.panes(layout??{pane:rootPane()}).length>=6)throw Error('Höchstens 6 Bereiche.');const fresh=newPane();layout=splitLayout.split(layout??{pane:rootPane()},activePane??rootPane(),fresh,input.axis);return openTab(null,null,{pane:fresh});}
 if(input.kind==='mirror-mode'){if(!['eco','live'].includes(input.mode))throw Error('Unbekannter Spiegelmodus.');mirrorMode=input.mode;if(mirrorView&&!mirrorView.webContents.isDestroyed())mirrorView.webContents.send('connect:chrome-mirror-mode',mirrorMode);return state();}if(input.kind==='chrome-audio'){if(!chromeAudio)throw Error('Chrome-Ton ist hier nicht verfügbar.');chromeAudio.set(input.on===true);return state();}if(input.kind==='move-tab')return moveTab(String(input.id),{pane:typeof input.pane==='string'?input.pane:null,axis:input.axis??null,before:input.before===true});if(input.kind==='tab-drag')return tabDrag(input);if(input.kind==='tab-menu'){const items=tabMenuItems(String(input.id));if(items.length)popupMenu(items,shell);return state();}if(input.kind==='select')return select(input.id);if(input.kind==='close')return closeTab(input.id);if(input.kind==='navigate'){const address=browserAddress(input.url);panel='';bounds();if(current()?.chromeMirror&&openExternal&&/^https?:/.test(address)){await openExternal(address);return state();}if(blockGoogleSignIn(current(),address))return state();if(current().localFile)return openTab(address);await navigate(current(),address);return state();}if(input.kind==='back'){if(current().view.webContents.navigationHistory.canGoBack())current().view.webContents.navigationHistory.goBack();return state();}if(input.kind==='forward'){if(current().view.webContents.navigationHistory.canGoForward())current().view.webContents.navigationHistory.goForward();return state();}if(input.kind==='reload'){current().view.webContents.reload();return state();}throw Error('Unbekannte Browseraktion.');}
 const initial=new WebContentsView({webPreferences:remotePreferences});presentAsChromium(initial.webContents.session);const first={id:String(++sequence),view:initial,title:'Neuer Tab',loading:false,error:false,revision:0};first.pane=rootPane();paneActive.set(first.pane,first.id);tabs.set(first.id,first);active=first.id;shell.contentView.addChildView(initial);shell.contentView.addChildView(toolbarView);wire(first);registeredRemote(initial.webContents);
 const remoteSession=initial.webContents.session;navigationReady=Promise.resolve().then(()=>beforeNavigate?.(remoteSession));Object.defineProperties(wc,{mainFrame:{get:()=>current()?.view.webContents.mainFrame},session:{get:()=>remoteSession}});facade.setSyncDelay=value=>{const ms=Math.max(0,Math.min(800,Math.round(Number(value)||0)));if(ms===syncDelay)return syncDelay;syncDelay=ms;if(mirrorView&&!mirrorView.webContents.isDestroyed())mirrorView.webContents.send('connect:chrome-mirror-delay',0);applyTabSyncDelay();return syncDelay;};wc.setAudioMuted=value=>{if(typeof value!=='boolean')throw Error('Ungültiger Tonzustand.');audioMuted=value;for(const t of tabs.values())if(!t.view.webContents.isDestroyed())t.view.webContents.setAudioMuted(value);};wc.setWindowOpenHandler=fn=>{popup=fn;};wc.getURL=()=>current()?.view.webContents.getURL()??'';wc.capturePage=(...args)=>current().view.webContents.capturePage(...args);
 facade.lobbyFrame=()=>{const t=current();return live()&&!closing&&t?.documentCommitted&&!t.localFile&&!t.error?t.view.webContents.mainFrame:null;};facade.lobbyChanged=update;
 facade.lobbyFailed=()=>{if(live()&&!closing)toolbarContents.send('connect:browser-tabs-notice','Lobby-Mikrofon konnte nicht gestartet werden.');};
 facade.isDestroyed=()=>!live();facade.show=()=>shell.show();facade.focus=()=>{shell.focus();current()?.view.webContents.focus();};facade.loadURL=async url=>{await ready;await navigationReady;await navigate(current(),practiceUrl(url));return state();};facade.restoreTabs=async fallback=>{
  const saved=tabSessions?.snapshot(),urls=saved?.enabled&&saved.tabs.length?saved.tabs:null;
  restoring=true;
  try{
   if(!urls){await facade.loadURL(fallback);return state();}
   await ready;await navigationReady;
   const material=await Promise.all(urls.map(item=>typeof item==='string'?null:localMaterial(item.path,item.identity)));
   if(!live()||closing)return state();
   const first=current(),split=saved.split?.tabPanes?.length===urls.length?saved.split:null;
   // Split view comes back as it was left (28.11.2026).
   if(split){layout=splitLayout.clone(split.layout);paneSeq=Math.max(paneSeq,...splitLayout.panes(layout).map(id=>Number(id.slice(1))));paneActive.clear();first.pane=split.tabPanes[0];paneActive.set(first.pane,first.id);activePane=first.pane;}
   const paneOf=index=>split?split.tabPanes[index]:null;
   const entries=[];
   if(material[0]){
    const created=createTab(null,material[0],{pane:paneOf(0),background:true});
    await closeTab(first.id);
    entries.push({id:created.t.id,load:()=>created.load().catch(()=>{})});
   }else{
    first.sessionUrl=typeof urls[0]==='string'?urls[0]:'about:blank';
    if(first.sessionUrl!=='about:blank')first.loading=true;
    entries.push({id:first.id,load:()=>navigate(first,first.sessionUrl).catch(()=>{if(live()&&tabs.has(first.id)){first.loading=false;first.error=true;update();}})});
   }
   for(let index=1;index<urls.length;index++){
    if(!live()||closing||tabs.size>=32)break;
    const item=urls[index],address=typeof item==='string'&&item!=='about:blank'?item:null;
    const created=createTab(address,material[index],{pane:paneOf(index),background:true});
    entries.push({id:created.t.id,load:()=>created.load().catch(()=>{})});
   }
   if(!live()||closing)return state();
   const items=entries.map(e=>e.id);
   if(split&&items.length===urls.length&&items.every(id=>tabs.has(id))){
    for(const [pane,index]of Object.entries(split.shown))if(items[index])paneActive.set(pane,items[index]);
   }
   const activeIdx=Number.isInteger(saved.active)&&saved.active>=0&&saved.active<items.length?saved.active:0;
   const targetActive=items[activeIdx]??items[0];
   if(targetActive)select(targetActive);
   const immediate=new Set([activeIdx,...Object.values(split?.shown??{}).filter(i=>Number.isInteger(i)&&i>=0&&i<entries.length)]);
   const immediateLoads=[...immediate].map(i=>entries[i].load());
   const queue=entries.filter((_,i)=>!immediate.has(i));
   let cursor=0;
   const workers=Array.from({length:Math.min(3,queue.length)},async()=>{
    while(cursor<queue.length&&live()&&!closing){
     const entry=queue[cursor++];
     if(tabs.has(entry.id))await entry.load();
    }
   });
   await Promise.allSettled([...immediateLoads,...workers]);
   if(!live()||closing)return state();
   if(split&&items.length===urls.length&&items.every(id=>tabs.has(id))){
    for(const [pane,index]of Object.entries(split.shown))if(items[index]&&tabs.has(items[index]))paneActive.set(pane,items[index]);
    for(const pane of splitLayout.panes(layout))if(!paneTabs(pane).length){layout=splitLayout.remove(layout,pane);paneActive.delete(pane);}
   }else if(split){layout={pane:rootPane()};for(const t of tabs.values())t.pane=layout.pane;paneActive.clear();}
   if(!tabs.has(active)&&tabs.has(targetActive))select(targetActive);else bounds();
   if(urls.some((item,index)=>typeof item!=='string'&&!material[index]))toolbarContents.send('connect:browser-tabs-notice','Unterrichtsmaterial nicht verfügbar.');
   return state();
  }finally{restoring=false;update();}
 };facade.close=()=>shell.close();facade.openTab=openTab;facade.addTab=()=>action({kind:'add'});facade.selectTab=select;facade.closeTab=closeTab;facade.tabState=state;facade.captureTargets=()=>[...tabs.values()].filter(t=>!t.error&&!t.loading&&!t.view.webContents.isDestroyed()&&(!t.localFile&&/^https?:/.test(t.view.webContents.getURL())||t.localFile?.audio&&t.view.webContents.getURL()===t.localFile.page)).map(t=>({id:t.id,revision:t.revision,frame:t.view.webContents.mainFrame}));facade.nativeWindow=shell;facade.tabContents=id=>tabs.get(id)?.view.webContents;
 // Remote pages receive only the isolated, non-exposed credential receiver;
 // never the toolbar/Connect bridge or its IPC registry.
 let detachDownloads=null,downloadSeq=0;
 const httpsOrigin=value=>{try{return new URL(String(value??'')).protocol==='https:';}catch{return false;}};
 // Web MIDI (16.12.2026): Chromium 156 (Electron 45) has kBlockMidiByDefault on, so every
 // navigator.requestMIDIAccess() asks for the sysex permission ('midiSysex'), even without {sysex:true};
 // only permissions.query({name:'midi'}) still checks 'midi'. Allowing just 'midi' let the query say
 // "granted" while requestMIDIAccess() failed with NotAllowedError (MIDI keyboard dead in Clavier).
 // 'midiSysex' therefore gets the same rule as 'midi': web session, HTTPS, main frame only.
 const allowedWebPermissions=new Set(['fullscreen','midi','midiSysex']);
 function attachWindowDownloads(session,{web=false}={}){
  if(web&&downloads)detachDownloads?.();
  if(web&&downloads)detachDownloads=downloads.attach(session,{onStart:(item,contents)=>{const t=[...tabs.values()].find(x=>x.view.webContents===contents);if(!t)return;t.downloadingAt=Date.now();
   // 2.12.2026: a visible download pill in the toolbar ("animation … dass ich weiss, dass das geklappt hat").
   {const id=++downloadSeq,name=String(item.getFilename?.()??'Datei').slice(0,80);let last=0;const tell=v=>{if(live()&&!closing)toolbarContents.send('connect:browser-download',{id,name,...v});};tell({phase:'start',received:0,total:item.getTotalBytes?.()||0});item.on?.('updated',(_e,state)=>{if(state==='interrupted'){tell({phase:'failed',state:'interrupted'});try{item.cancel();}catch{}return;}const now=Date.now();if(now-last<250)return;last=now;tell({phase:'progress',received:item.getReceivedBytes?.()||0,total:item.getTotalBytes?.()||0});});item.once?.('done',(_e,state)=>tell({phase:state==='completed'?'done':'failed',path:(()=>{try{return item.getSavePath();}catch{return '';}})(),state}));}let committed='';try{committed=contents.getURL();}catch{}let next='about:blank';try{if(/^https?:/.test(committed))next=practiceUrl(committed);}catch{}if(t.sessionUrl!==next){t.sessionUrl=next;remember();update();}},onDone:value=>{if(!live()||closing)return;const where=path.basename(value.folder||'')||'Downloads';toolbarContents.send('connect:browser-tabs-notice',value.state==='completed'?`Heruntergeladen: ${value.name} → Ordner „${where}“`:`Download nicht abgeschlossen: ${value.name}${value.error?' ('+value.error+')':''}`);}});
 }
 function restrictSession(session,{web=false}={}){
  attachWindowDownloads(session,{web});
  if(restrictedSessions.has(session))return;
  restrictedSessions.add(session);
  const allow=(permission,origin,details)=>web&&allowedWebPermissions.has(permission)&&httpsOrigin(origin)&&(permission==='fullscreen'||details?.isMainFrame!==false);
  session.setPermissionCheckHandler((_c,permission,origin,details)=>allow(permission,origin,details));
  session.setPermissionRequestHandler((contents,permission,callback,details)=>callback(allow(permission,details?.requestingUrl??contents?.getURL?.(),details)));
  session.setDisplayMediaRequestHandler((_request,callback)=>callback(null));
  // Web pages may download (into the download folder, no dialog); toolbar and local pages may not.
  // A tab whose address only produced a download keeps its previous page (or stays empty), so it does not
  // download again at every start (28.11.2026).
  // YouTube without ads: only requests started by YouTube pages are cancelled (28.11.2026).
  if(web)attachYouTubeAdBlock(session);
  else session.on('will-download',event=>event.preventDefault());
 }
 restrictSession(shell.webContents.session);restrictSession(initial.webContents.session,{web:true});
 shell.webContents.on('before-input-event',(event,input)=>{if(input.type!=='keyDown'||!(input.control||input.meta))return;const key=input.key.toLowerCase();if(key==='t'){event.preventDefault();void action({kind:'add'}).catch(()=>{});}else if(key==='w'){event.preventDefault();void closeTab(active);}else if(key==='r'){event.preventDefault();current()?.view.webContents.reload();}else if(key==='l'){event.preventDefault();shell.webContents.send('connect:browser-tabs-focus');}});
 shell.webContents.setWindowOpenHandler(()=>({action:'deny'}));shell.webContents.on('will-navigate',(event,url)=>{if(url!==toolbar)event.preventDefault();});
 // Docked Chrome (29.11.2026): make room on the right when the window fills the screen, and let Chrome follow.
 function makeRoomForChrome(){try{if(shell.isFullScreen?.())shell.setFullScreen(false);
  // macOS: unmaximize() toggles "zoom" and its animation overrides the new size; setBounds alone works there.
  if(process.platform!=='darwin'&&shell.isMaximized?.())shell.unmaximize();const b=shell.getBounds(),area=workAreaOf(b);if(area.x+area.width-(b.x+b.width)>=480)return;const width=Math.max(700,Math.round(area.width*.58));
  const next={x:area.x,y:Math.max(area.y,b.y),width:Math.min(width,area.width-360),height:Math.min(b.height,area.height)};shell.setBounds(next,false);
  // A second try after the window settled (a zoomed window may snap back once).
  setTimeout(()=>{try{if(live()&&shell.getBounds().width>next.width+20)shell.setBounds(next,false);}catch{}},400);}catch{}}
 // Chrome's sound for the guests: the button shows on/off and whether sound arrives.
 const unsubscribeAudio=chromeAudio?.subscribe?.(()=>update())??null;shell.on('closed',()=>unsubscribeAudio?.());
 if(chromeFollow){let followTimer=null;const followNow=()=>{followTimer=null;if(live())try{chromeFollow(shell.getBounds(),{minimized:shell.isMinimized?.()===true});}catch{}};const later=()=>{clearTimeout(followTimer);followTimer=setTimeout(followNow,60);};for(const event of['move','resize','minimize','restore'])shell.on(event,later);}
 const stampConnect=()=>{if(Date.now()-selfChangeAt>150)connectChangedAt=Date.now();};shell.on('move',stampConnect);shell.on('resize',stampConnect);shell.on('move',()=>{if(!mirrorShown)return;if(Date.now()-followedAt<400)return;placeChromeSoon();});if(chromeMirror?.bounds){coupleTimer=setInterval(()=>{void coupleTick();},400);const arrange=()=>{setTimeout(()=>{void underChrome();},60);if(mirrorShown&&!chromeHidden&&mirrorView&&!mirrorView.webContents.isDestroyed())mirrorView.webContents.send('connect:chrome-mirror-refresh');};shell.on('focus',arrange);try{const {app}=require('electron');app.on('did-become-active',arrange);shell.on('closed',()=>app.off('did-become-active',arrange));}catch{}}for(const event of['minimize','restore'])shell.on(event,bounds);
 shell.on('resize',bounds);shell.on('close',()=>{remember();closing=true;});shell.on('closed',()=>{closed=true;clearInterval(coupleTimer);endTabDrag();clearTimeout(placeTimer);if(mirrorView){mirrorOwners.delete(mirrorView.webContents);void destroyContents(mirrorView.webContents);}if(dropHint){dropOwners.delete(dropHint.webContents);void destroyContents(dropHint.webContents);}for(const entry of dividers.values()){dividerOwners.delete(entry.view.webContents);void destroyContents(entry.view.webContents);}dividers.clear();clearInterval(refusalWatch);detachDownloads?.();detachDownloads=null;registry.delete(toolbarContents);void Promise.all([destroyContents(toolbarContents),...[...tabs.values()].map(t=>destroyContents(t.view.webContents))]).then(()=>{tabs.clear();active=null;facade.emit('closed');});});
 if(!dividerIpc){dividerIpc=true;ipcMain.handle('connect:chrome-mirror',(event,input)=>{const owner=mirrorOwners.get(event.sender);if(!owner||event.senderFrame!==event.sender.mainFrame)throw Error('Nicht berechtigt.');return owner(input);});ipcMain.on('connect:browser-tab-drop',event=>{dropOwners.get(event.sender)?.();});ipcMain.on('connect:browser-divider',(event,value)=>{const owner=dividerOwners.get(event.sender);if(!owner||!value||!['start','move','end'].includes(value.phase))return;owner.move(value.phase,Number(value.delta)||0);});}
 registry.set(toolbarContents,action);toolbarContents.on?.('render-process-gone',()=>{if(live()&&!closing)try{toolbarContents.reload?.();}catch{}});shell.webContents.on('did-finish-load',update);const ready=toolbarContents.loadFile(path.join(__dirname,'browser-tabs.html'));bounds();return facade;
}
module.exports={tabbedBrowserWindow};
