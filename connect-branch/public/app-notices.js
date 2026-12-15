export function audioNotice(text){return /dropout|aussetzer|paketverlust|jitter|audiopuffer|übersteuer|sample.?rate|sample.?clock|audio[- ]?(?:puffer|latenz|diagnose|messwert)|(?:opus|pcm)[- ]?(?:puffer|paket|latenz|diagnose)/i.test(String(text));}
// One reserved status strip. Existing writers keep their source nodes, but only
// this strip presents their text; no fixed toast can cover video controls.
export function mountAppNotices({node,role,document:doc=node.ownerDocument,Observer=doc?.defaultView?.MutationObserver}){
 let bar,label,observer,bodyObserver;
 const ids=['connection','recovery-status','recording-state','room-action-status','room-name-status','control-status','source-request-status','jam-network-status'];
 const sources=doc?[node,...ids.map(id=>doc.getElementById(id)).filter(Boolean)]:[node];
 const sync=()=>{
  const host=role()==='host',hide=node.dataset.noticeKind==='audio'&&!host;if(node.hidden!==hide)node.hidden=hide;
  if(!label)return;
  const inCall=doc.body.classList.contains('in-call');
  const values=sources.filter(source=>source.textContent?.trim()&&!source.hidden).filter(source=>{
   if(source===node)return true;
   if(source.id==='connection'||source.id==='recovery-status')return inCall&&host&&!source.classList.contains('waiting-state');
   return host||!audioNotice(source.textContent);
  }).map(source=>source.textContent.trim());
  const text=[...new Set(values)].join(' · ');
  if(label.textContent!==text)label.textContent=text;
  bar.dataset.active=String(!!text);
 };
 function observeSource(source){source.classList.add('app-status-source');observer?.observe(source,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:['hidden','class']});}
 function addSource(source){if(!source||sources.includes(source))return;sources.push(source);observeSource(source);sync();}
 if(doc){
  bar=doc.createElement('div');bar.id='app-status-bar';bar.dataset.active='false';
  label=doc.createElement('span');label.id='app-status-message';label.setAttribute('role','status');label.setAttribute('aria-live','polite');label.setAttribute('aria-atomic','true');bar.append(label);doc.body.append(bar);
  if(Observer){observer=new Observer(sync);bodyObserver=new Observer(sync);bodyObserver.observe(doc.body,{attributes:true,attributeFilter:['class']});}
  for(const source of sources)observeSource(source);
 }
 sync();
 return{show(text,kind){node.dataset.noticeKind=(kind==='audio'||audioNotice(text))?'audio':'general';node.textContent=text;sync();},sync,addSource,destroy(){observer?.disconnect();bodyObserver?.disconnect();for(const source of sources)source.classList?.remove('app-status-source');bar?.remove();}};
}
