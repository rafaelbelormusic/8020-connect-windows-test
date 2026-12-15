import{setControlIcon}from'./control-icons.js';
export function chatLinkParts(text){
 const parts=[];let cursor=0;const pattern=/(?:https?:\/\/|www\.)[^\s<>"\u0000-\u001f]+/giu;
 for(const match of text.matchAll(pattern)){let raw=match[0].replace(/[.,!?:;]+$/u,'');while(/[)\]}]$/u.test(raw)){const close=raw.at(-1),open={')':'(',']':'[','}':'{'}[close];if(raw.split(close).length<=raw.split(open).length)break;raw=raw.slice(0,-1);}
  let url;try{url=new URL(/^www\./i.test(raw)?'https://'+raw:raw);if(!['http:','https:'].includes(url.protocol)||url.username||url.password||raw.length>8192)continue;}catch{continue;}
  if(match.index>cursor)parts.push({text:text.slice(cursor,match.index)});parts.push({text:raw,url:url.href});cursor=match.index+raw.length;
 }if(cursor<text.length)parts.push({text:text.slice(cursor)});return parts;
}
export function mountChatLinks({root,native,openInternal,allowed,document:doc=root.ownerDocument,onError=()=>{}}){
 const style=doc.createElement('link');style.rel='stylesheet';style.href=new URL('./chat-links.css',import.meta.url).href;doc.head.append(style);
 const menu=doc.createElement('div');menu.className='chat-link-choice';menu.dataset.guestFeature='chat';menu.hidden=true;menu.setAttribute('role','dialog');menu.setAttribute('aria-label','Link öffnen');doc.body.append(menu);let generation=0,anchor=null;
 function close(){generation++;menu.hidden=true;menu.replaceChildren();anchor=null;}
 function decorate(){for(const p of root.querySelectorAll('.chat-history article > p')){if(p.children.length)continue;const parts=chatLinkParts(p.textContent);if(!parts.some(x=>x.url))continue;p.replaceChildren(...parts.map(part=>{if(!part.url)return doc.createTextNode(part.text);const a=doc.createElement('a');a.href=part.url;a.textContent=part.text;a.rel='noopener noreferrer';a.dataset.chatLink='';return a;}));}}
 function position(){if(menu.hidden)return;const box=anchor?.getBoundingClientRect();if(!box||!box.width||!box.height){close();return;}const view=doc.defaultView,w=view.visualViewport?.width??view.innerWidth,h=view.visualViewport?.height??view.innerHeight;menu.style.left=Math.max(8,Math.min(box.left,w-menu.offsetWidth-8))+'px';menu.style.top=Math.max(8,Math.min(box.bottom+5,h-menu.offsetHeight-8))+'px';}
 async function choose(a){close();if(!allowed())return;anchor=a;const ticket=generation;menu.hidden=false;menu.setAttribute('aria-busy','true');
  const add=(name,icon,run)=>{const b=doc.createElement('button');b.type='button';b.className='secondary';setControlIcon(b,icon,name);const label=doc.createElement('span');label.textContent=name;b.append(label);b.onclick=async()=>{if(!allowed()){close();return;}close();try{await run();}catch(e){onError(e);}};menu.append(b);};
  if(typeof native?.sharedBrowserLink==='function')add('Intern','browser',()=>openInternal(a.href));
  else if(!native)add('In neuem Tab','browser',()=>{const win=doc.defaultView.open(a.href,'_blank','noopener,noreferrer');if(win)win.opener=null;});
  position();try{if(typeof native?.linkBrowsers==='function'){const list=await native.linkBrowsers();if(ticket!==generation||!allowed()){if(ticket===generation)close();return;}for(const browser of list)add(browser.name,'browser',()=>native.linkOpen(browser.id,a.href));}else if(native&&!menu.children.length)throw Error('Bitte die App aktualisieren, um Chatlinks zu öffnen.');}catch(e){if(ticket===generation)onError(e);}finally{if(ticket===generation){menu.removeAttribute('aria-busy');position();}}
 }
 const click=event=>{const a=event.target.closest?.('a[data-chat-link]');if(!a||!root.contains(a))return;event.preventDefault();event.stopPropagation();void choose(a);},outside=event=>{if(!menu.hidden&&!menu.contains(event.target)&&!event.target.closest?.('a[data-chat-link]'))close();},key=event=>{if(event.key==='Escape')close();};
 root.addEventListener('click',click);doc.addEventListener('pointerdown',outside,true);doc.addEventListener('keydown',key);doc.defaultView.addEventListener('resize',position);doc.addEventListener('scroll',position,true);
 const observer=new MutationObserver(()=>{decorate();if(anchor&&!anchor.isConnected)close();});observer.observe(root,{childList:true,subtree:true});decorate();
 return{close,destroy(){observer.disconnect();close();root.removeEventListener('click',click);doc.removeEventListener('pointerdown',outside,true);doc.removeEventListener('keydown',key);doc.defaultView.removeEventListener('resize',position);doc.removeEventListener('scroll',position,true);menu.remove();style.remove();}};
}
