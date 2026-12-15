import{setControlIcon}from'./control-icons.js';
// A single normal window source. Repeated clicks focus/resume it, not duplicates.
export function mountSharedBrowser({toolbar,native,allowed,share,unshare,audio=null,localAudio=null,onError=()=>{}}){
 if(!toolbar||!['sharedBrowserOpen','sharedBrowserState','sharedBrowserClose','onSharedBrowserState'].every(k=>typeof native?.[k]==='function'))return{refresh(){},end:async()=>{}};
 const doc=toolbar.ownerDocument,group=doc.createElement('div'),button=doc.createElement('button');group.className='call-control-group';group.id='shared-browser-controls';group.dataset.guestFeature='screenShare';button.type='button';button.className='secondary icon-control';button.id='quick-shared-browser';setControlIcon(button,'browser','Browser öffnen und teilen');group.append(button);
 const anchor=doc.querySelector('#quick-screen')?.closest('.call-control-group')??doc.querySelector('#quick-screen');if(anchor?.parentNode===toolbar)anchor.after(group);else toolbar.append(group);
 let busy=false,serial=0,owned=null;
 let reportedSharing=null;
 let browserState={open:false},audioRoute='none',audioRevision=0,audioQueue=Promise.resolve(),roomRestart=false;
 const sharing=()=>allowed()&&!!owned?.getVideoTracks().some(t=>t.readyState==='live'&&t.enabled);
 function syncAudio(){
  if(!audio&&!localAudio)return Promise.resolve();
  const revision=++audioRevision;
  audioQueue=audioQueue.catch(()=>{}).then(async()=>{
   if(revision!==audioRevision)return;
   const state=browserState;
   const room=state.open&&sharing();
   const local=state.open&&!room&&Number.isInteger(state.pitchSemitones)&&state.pitchSemitones!==0;
   if(audioRoute==='local'&&!local){audioRoute='none';await localAudio.stop();}
   if(audioRoute==='room'&&!room){audioRoute='none';await audio.setEnabled(false);}
   if(revision!==audioRevision)return;
   if(room&&audio){
    const start=audioRoute!=='room'||roomRestart||audio.active===false;
    audioRoute='room';roomRestart=false;
    if(start){audio.setEnabled(true);await audio.start(state);}
    else await audio.update(state);
   }else if(local&&localAudio){
    const previous=audioRoute,localStart=previous!=='local'||localAudio.active===false;
    audioRoute='local';
    await (localStart?localAudio.start(state):localAudio.update(state));
   }
  });
  audioQueue.catch(onError);
  return audioQueue;
 }
 function refresh(){
  const screen=doc.querySelector('#quick-screen')?.closest('.call-control-group')??doc.querySelector('#quick-screen');
  if(screen?.parentNode===toolbar&&group.previousElementSibling!==screen)screen.after(group);
  {const now=sharing();if(now!==reportedSharing){reportedSharing=now;void native.sharedBrowserSharing?.(now)?.catch?.(()=>{});}}
  group.hidden=!allowed();button.disabled=busy;button.setAttribute('aria-busy',String(busy));button.setAttribute('aria-pressed',String(sharing()));
  if(audioRoute==='room'&&!sharing())void audio.setEnabled(false).catch(onError);
  void syncAudio();
 }
 async function release(){
  const stream=owned;owned=null;browserState={open:false};roomRestart=false;audioRevision++;
  audioRoute='none';
  try{
   await Promise.all([audio?.stop(),localAudio?.stop()]);
  }finally{if(stream)await unshare(stream);refresh();}
 }
 async function open(url){
  if(busy||!allowed())return;
  busy=true;const version=serial;delete button.dataset.error;refresh();
  try{
   const state=await (url?native.sharedBrowserLink(url):native.sharedBrowserOpen());
   if(!state?.open||typeof state.sourceId!=='string')throw Error('Browserfenster nicht verfügbar.');
   if(version!==serial||!allowed())return;
   const stream=await share(state.sourceId);
   if(version!==serial||!allowed()){await unshare(stream);return;}
   owned=stream;
   stream.getVideoTracks()[0]?.addEventListener('ended',()=>{if(owned===stream){owned=null;void audio?.stop().catch(onError);refresh();}},{once:true});
   if(audio||localAudio){
    const current=await native.sharedBrowserState();
    if(version!==serial)return;
    browserState=current?.open?current:state;
   }
   roomRestart=true;refresh();await audioQueue;
  }catch(error){if(version===serial){button.dataset.error='true';onError(error);}}
  finally{if(version===serial){busy=false;refresh();}}
 }
 button.onclick=()=>open();
 const unsubscribe=native.onSharedBrowserState(state=>{if(!state.open){serial++;busy=false;void release().catch(onError);}else{browserState=state;void syncAudio();}});
 refresh();return{refresh,openURL:open,async end(){serial++;busy=false;try{await release();}finally{await native.sharedBrowserClose();}},destroy(){serial++;unsubscribe();group.remove();}};
}
