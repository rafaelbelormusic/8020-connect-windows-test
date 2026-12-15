import {setControlIcon} from './control-icons.js';
// Browser as a source of its own in the start window: open the external browser window
// before the lesson to prepare or try pages. Opened here, it is shared on entering the room.
export function mountPrejoinBrowser({root,native,share=async()=>{},inCall=()=>false,onError=()=>{},document:doc=root?.ownerDocument}){
 if(!root||!['sharedBrowserOpen','sharedBrowserState','onSharedBrowserState'].every(k=>typeof native?.[k]==='function'))return null;
 const section=doc.createElement('section'),heading=doc.createElement('h2'),button=doc.createElement('button'),status=doc.createElement('p');
 section.id='prejoin-browser';section.className='panel';section.setAttribute('aria-label','Browserquelle');heading.textContent='Browserquelle';
 button.type='button';button.id='prejoin-browser-open';button.className='secondary';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 section.append(heading,button,status);root.append(section);
 let open=false,wanted=false,busy=false,joined=inCall();
 function render(){setControlIcon(button,'browser',open?'Browser zeigen':'Browser öffnen');const label=doc.createElement('span');label.textContent=open?'Browser zeigen':'Browser öffnen';button.append(label);button.disabled=busy;button.setAttribute('aria-pressed',String(open));
  status.textContent=open?(wanted?'Browser ist offen. Er wird beim Betreten des Raums geteilt.':'Browser ist offen.'):'';}
 button.onclick=async()=>{if(busy)return;busy=true;render();try{const state=await native.sharedBrowserOpen();open=!!state?.open;wanted=open;}catch(error){status.textContent='Browser nicht geöffnet: '+error.message;onError(error);}finally{busy=false;render();}};
 native.onSharedBrowserState(state=>{open=!!state?.open;if(!open)wanted=false;render();});
 void Promise.resolve(native.sharedBrowserState()).then(state=>{open=!!state?.open;render();}).catch(()=>{});
 // Entering the room: share what was prepared, once.
 function check(){const now=inCall();if(now&&!joined&&wanted&&open){wanted=false;void Promise.resolve().then(share).catch(onError);}joined=now;render();}
 render();return{check,get open(){return open;},get wanted(){return wanted;}};
}
