function pipError(error){const message=String(error?.message??'');if(/^(Bild-in-Bild|Videobild)/.test(message))return error;if(/not available|not supported/i.test(message)||error?.name==='NotSupportedError')return Error('Bild-in-Bild ist in diesem Browser nicht verfügbar.');if(error?.name==='NotAllowedError')return Error('Bild-in-Bild wurde vom Browser blockiert. Bitte erneut antippen.');return Error('Bild-in-Bild konnte nicht gestartet werden.');}
export class PictureInPicture {
 constructor({document:doc=globalThis.document,onState=()=>{},schedule=(fn,ms)=>globalThis.setTimeout(fn,ms),cancel=id=>globalThis.clearTimeout(id)}={}){Object.assign(this,{doc,onState,schedule,cancel});this.current=null;}
 active(video){return !!video&&(this.doc.pictureInPictureElement===video||video.webkitPresentationMode==='picture-in-picture');}
 prepare(video){
  video.setAttribute('autopictureinpicture','');video.disablePictureInPicture=false;
  const sync=()=>{const active=this.active(video);if(active)this.current=video;else if(this.current===video)this.current=null;this.onState(video,active);};
  for(const event of ['enterpictureinpicture','leavepictureinpicture','webkitpresentationmodechanged'])video.addEventListener(event,sync);
  return()=>{for(const event of ['enterpictureinpicture','leavepictureinpicture','webkitpresentationmodechanged'])video.removeEventListener(event,sync);if(this.active(video))void this.exit(video).catch(()=>{});};
 }
 enter(video){
  if(!video||video.readyState<2||!video.videoWidth)return Promise.reject(Error('Videobild ist noch nicht bereit.'));
  if(this.active(video))return Promise.resolve();
  let invoke;
  if(typeof video.webkitSetPresentationMode==='function'&&(!video.webkitSupportsPresentationMode||video.webkitSupportsPresentationMode('picture-in-picture')))invoke=()=>video.webkitSetPresentationMode('picture-in-picture');
  else if(typeof video.requestPictureInPicture==='function'&&this.doc.pictureInPictureEnabled!==false)invoke=()=>video.requestPictureInPicture();
  if(!invoke)return Promise.reject(Error('Bild-in-Bild wird in diesem Browser für dieses Video nicht angeboten.'));
  let timer,finish;const events=['enterpictureinpicture','webkitpresentationmodechanged'];
  const confirmed=new Promise(resolve=>{finish=()=>{if(this.active(video))resolve(true);};for(const event of events)video.addEventListener(event,finish);timer=this.schedule(()=>resolve(this.active(video)),2500);});
  const cleanup=()=>{this.cancel(timer);for(const event of events)video.removeEventListener(event,finish);};
  // Invoke in the gesture, before awaiting fullscreen exit on mobile.
  let request;try{request=invoke();}catch(error){cleanup();return Promise.reject(pipError(error));}
  const requested=Promise.resolve(request).then(()=>{finish();return confirmed;});
  return Promise.race([requested,confirmed]).then(ok=>{if(!ok)throw Error('Bild-in-Bild wurde vom Browser nicht bestätigt.');this.current=video;this.onState(video,true);}).catch(error=>{throw pipError(error);}).finally(cleanup);
 }
 async exit(video=this.current){if(!video||!this.active(video))return;if(this.doc.pictureInPictureElement===video&&this.doc.exitPictureInPicture)await this.doc.exitPictureInPicture();else if(video.webkitSetPresentationMode)video.webkitSetPresentationMode('inline');if(!this.active(video)){this.current=null;this.onState(video,false);}}
 toggle(video){return this.active(video)?this.exit(video):this.enter(video);}
}

// Android pins the Activity. The call's existing stream feeds a muted,
// presentation-only element while the normal audio graph keeps running.
export class AndroidPictureInPicture {
 constructor({bridge,doc=document,hostVideo,allowed}){
  Object.assign(this,{bridge,doc,hostVideo,allowed});
  this.selected=null;
  this.active=false;
  this.settings='';
  if(bridge)void bridge.addListener('pictureInPictureState',({active})=>{
   this.active=active;
   if(!active)this.selected=null;
   this.render();
  });
 }
 ready(video){
  return !!video?.isConnected&&video.readyState>=2&&video.videoWidth>0&&
   video.srcObject?.getVideoTracks().some(track=>track.readyState==='live'&&!track.muted);
 }
 refresh(){
  if(!this.bridge)return;
  const video=this.allowed()?this.hostVideo():null;
  const auto=this.ready(video);
  const width=auto?video.videoWidth:16,height=auto?video.videoHeight:9;
  const settings=JSON.stringify({auto,width,height});
  if(settings!==this.settings){
   this.settings=settings;
   void this.bridge.updatePictureInPicture({auto,width,height}).catch(()=>{if(this.settings===settings)this.settings='';});
  }
  this.render();
 }
 async enter(video){
  if(!this.ready(video)||!this.allowed())throw Error('Videobild ist noch nicht bereit.');
  this.selected=video;
  const {available}=await this.bridge.enterPictureInPicture({auto:this.ready(this.hostVideo()),width:video.videoWidth,height:video.videoHeight});
  if(!available){this.selected=null;throw Error('Bild-in-Bild ist auf diesem Gerät gerade nicht verfügbar.');}
 }
 render(){
  if(!this.active){
   if(this.player){this.player.srcObject=null;this.player.remove();this.player=null;}
   this.doc.body.classList.remove('android-native-pip');
   return;
  }
  if(!this.player){
   this.player=this.doc.createElement('video');this.player.className='android-native-pip-video';
   this.player.muted=true;this.player.autoplay=true;this.player.playsInline=true;
   this.doc.body.append(this.player);
  }
  // A brief stall or mute can invalidate readiness without ending the source.
  // Keep the same live stream attached so its renderer can resume in place.
  const playable=video=>this.ready(video)||!!video?.isConnected&&!!video.srcObject&&
   video.srcObject===this.player.srcObject&&video.srcObject.getVideoTracks().some(track=>track.readyState==='live');
  const selected=playable(this.selected)?this.selected:this.hostVideo();
  const stream=this.allowed()&&playable(selected)?selected.srcObject:null;
  if(this.player.srcObject!==stream){
   this.player.srcObject=stream;
   if(stream)void this.player.play().catch(()=>{});
  }
  this.doc.body.classList.add('android-native-pip');
 }
}
