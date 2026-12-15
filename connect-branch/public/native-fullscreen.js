// Start the platform call synchronously. The returned promise confirms actual
// browser state; presentation events remain observed until the owner disposes.
export function requestNativeFullscreen({card,video,document:doc,onState=()=>{},onEnd=()=>{},schedule=(fn,ms)=>globalThis.setTimeout(fn,ms),cancel=id=>globalThis.clearTimeout(id)}){
 const mode=()=>doc.fullscreenElement===card||doc.webkitFullscreenElement===card?'native-element':video&&video.webkitPresentationMode!=='picture-in-picture'&&(video.webkitDisplayingFullscreen===true||video.webkitPresentationMode==='fullscreen')?'native-video':null;
 let disposed=false,entered=null,timer,resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
 const endTimer=()=>{cancel(timer);timer=null;};
 const sync=()=>{if(disposed)return;const active=mode();if(active){if(entered!==active){entered=active;onState(active);}endTimer();resolve(active);}else if(entered){entered=null;onEnd();}};
 const events=[[doc,'fullscreenchange'],[doc,'webkitfullscreenchange'],...(video?[[video,'webkitbeginfullscreen'],[video,'webkitendfullscreen'],[video,'webkitpresentationmodechanged']]:[])];
 for(const [node,event]of events)node.addEventListener(event,sync);
 const exit=()=>{if(doc.fullscreenElement===card&&doc.exitFullscreen)return doc.exitFullscreen();if(doc.webkitFullscreenElement===card&&doc.webkitExitFullscreen)return doc.webkitExitFullscreen();if(mode()==='native-video'){if(video.webkitExitFullscreen)return video.webkitExitFullscreen();if(video.webkitSetPresentationMode)return video.webkitSetPresentationMode('inline');}};
 const dispose=()=>{disposed=true;endTimer();for(const[node,event]of events)node.removeEventListener(event,sync);resolve(null);};
 let invoke;
 if(typeof card.requestFullscreen==='function'&&doc.fullscreenEnabled!==false)invoke=()=>card.requestFullscreen({navigationUI:'hide'});
 else if(typeof card.webkitRequestFullscreen==='function'&&doc.webkitFullscreenEnabled!==false)invoke=()=>card.webkitRequestFullscreen();
 else if(video&&typeof video.webkitEnterFullscreen==='function'&&video.webkitSupportsFullscreen!==false)invoke=()=>video.webkitEnterFullscreen();
 else if(video&&typeof video.webkitSetPresentationMode==='function'&&video.webkitSupportsPresentationMode?.('fullscreen'))invoke=()=>video.webkitSetPresentationMode('fullscreen');
 if(!invoke){reject(Error('Natives Vollbild ist in diesem Browser nicht verfügbar.'));return{promise,exit,dispose,mode};}
 timer=schedule(()=>{if(!mode())reject(Error('Natives Vollbild wurde vom Browser nicht bestätigt.'));else sync();},2500);
 try{const requested=invoke();sync();Promise.resolve(requested).then(()=>{if(disposed){if(mode())void Promise.resolve(exit()).catch(()=>{});}else sync();},error=>{if(!disposed){endTimer();reject(Error(error?.name==='NotAllowedError'?'Natives Vollbild wurde blockiert. Bitte erneut antippen.':'Natives Vollbild konnte nicht gestartet werden.'));}});}catch{endTimer();reject(Error('Natives Vollbild konnte nicht gestartet werden.'));}
 return{promise,exit,dispose,mode};
}
