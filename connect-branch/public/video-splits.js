import * as Tree from './video-tree.js';
import {describe} from './layout-memory.js';
import {sourceKey} from './video-source-order.js';
// Only neighbouring shares change. Their total and every other share stay exact.
export function resizeVideoPair(values,index,delta,minimum=0){
 const minima=Array.isArray(minimum)?minimum:[minimum,minimum];
 if(!Array.isArray(values)||values.some(v=>!Number.isFinite(v)||v<=0)||!Number.isInteger(index)||index<0||index+1>=values.length||!Number.isFinite(delta)||minima.length!==2||minima.some(v=>!Number.isFinite(v)||v<0))throw Error('Ungültige Videoaufteilung.');
 const next=[...values],total=values[index]+values[index+1],fit=minima[0]+minima[1]<=total,floors=minima.map(v=>Math.min(Math.max(v,Number.EPSILON),fit?total:total/3));
 next[index]=Math.max(floors[0],Math.min(total-floors[1],values[index]+delta));next[index+1]=total-next[index];return next;
}

export function mountVideoSplits({root,allowed=()=>true,onManual=()=>{},memory=null,roomKey=()=>null,identify=()=>null,order=null,document:doc=root.ownerDocument,view=doc.defaultView}){
 const parent=root.parentElement,layer=doc.createElement('div');layer.className='video-split-handles';layer.style.position='absolute';layer.style.pointerEvents='none';layer.hidden=true;parent.append(layer);
 const shade=doc.createElement('div');shade.className='video-dock-preview';shade.hidden=true;parent.append(shade);
 const css=doc.createElement('link');css.rel='stylesheet';css.href=new URL('./video-splits.css',import.meta.url).href;doc.head.append(css);
 // tree: full arrangement (videos that left keep their place). docked: the user chose it;
 // otherwise it only holds resized shares of the automatic grid inside `bounds`.
 let tree=null,docked=false,bounds=null,template='',lastKeys='',scheduled=0,drag=null,disposed=false,manual=false;const handles=new Map(),styled=new Set();
 let roomNow,recalled='',variantNow='',waiting=0,held=new Map(),ordered=null;
 const cards=()=>[...root.children].filter(card=>card.classList.contains('video-card')&&!card.hidden&&!card.classList.contains('video-collapsed'));
 const key=card=>sourceKey(card),gridKey=list=>JSON.stringify([root.style.gridTemplateColumns,root.style.gridTemplateRows,list.map(card=>[card.style.gridColumn,card.style.gridRow])]);
 const focused=()=>doc.body.classList.contains('video-focus')||!!doc.fullscreenElement||!!root.querySelector('.video-focused')||!!root.querySelector('.video-card.pinned:not([hidden])');
 const FULL={x:0,y:0,width:1,height:1};
 function box(){const rect=root.getBoundingClientRect(),style=view.getComputedStyle(root),px=name=>parseFloat(style[name])||0,outerW=root.offsetWidth||rect.width,outerH=root.offsetHeight||rect.height,sx=rect.width/outerW||1,sy=rect.height/outerH||1;
  const left=px('borderLeftWidth')+px('paddingLeft'),top=px('borderTopWidth')+px('paddingTop');
  return{rect,sx,sy,left,top,width:Math.max(0,outerW-left-px('paddingRight')-px('borderRightWidth')),height:Math.max(0,outerH-top-px('paddingBottom')-px('borderBottomWidth')),gap:Math.max(6,px('columnGap'))};}
 function measured(list,g){return list.map(card=>{const r=card.getBoundingClientRect();return{id:key(card),x:(r.left-g.rect.left)/g.sx-g.left,y:(r.top-g.rect.top)/g.sy-g.top,width:r.width/g.sx,height:r.height/g.sy};});}
 function automatic(list,g){const items=measured(list,g);if(!items.length||items.some(i=>![i.x,i.y,i.width,i.height].every(Number.isFinite)||i.width<=0||i.height<=0))return null;
  const x=Math.min(...items.map(i=>i.x)),y=Math.min(...items.map(i=>i.y)),width=Math.max(...items.map(i=>i.x+i.width))-x,height=Math.max(...items.map(i=>i.y+i.height))-y;return{tree:Tree.capture(items),bounds:{x:x/g.width,y:y/g.height,width:width/g.width,height:height/g.height}};}
 const area=(g,b=bounds??FULL)=>({x:b.x*g.width,y:b.y*g.height,width:b.width*g.width,height:b.height*g.height});
 function stop(){const active=drag;drag=null;root.classList.remove('video-split-dragging');if(active)try{active.node.releasePointerCapture(active.pointerId);}catch{}}
 function unstyle(){root.classList.remove('video-splits-manual');for(const card of styled)for(const name of ['left','top','width','height'])card.style.removeProperty('--split-'+name);styled.clear();}
 function announce(){const value=!!tree&&docked;if(value!==manual){manual=value;onManual(value);}}
 function clear(){stop();tree=null;docked=false;bounds=null;template='';unstyle();announce();}
 function paint(shown,g,b,place){const a=area(g,b),layout=Tree.geometry(shown,a.width,a.height,g.gap),byKey=new Map(cards().map(card=>[key(card),card]));
  if(place){root.classList.add('video-splits-manual');const now=new Set(byKey.values());for(const card of [...styled])if(!now.has(card)){for(const name of ['left','top','width','height'])card.style.removeProperty('--split-'+name);styled.delete(card);}
   for(const r of layout.rectangles){const card=byKey.get(r.id);if(!card)continue;styled.add(card);for(const [name,pixels]of [['left',g.left+a.x+r.x],['top',g.top+a.y+r.y],['width',r.width],['height',r.height]]){const next=pixels+'px';if(card.style.getPropertyValue('--split-'+name)!==next)card.style.setProperty('--split-'+name,next);}}}
  const pr=parent.getBoundingClientRect(),ox=(g.rect.left-pr.left)/g.sx-parent.clientLeft+parent.scrollLeft+g.left+a.x,oy=(g.rect.top-pr.top)/g.sy-parent.clientTop+parent.scrollTop+g.top+a.y;
  for(const [name,v]of [['left',ox],['top',oy],['width',a.width],['height',a.height]])layer.style[name]=v+'px';
  const live=new Set();for(const spec of layout.handles){live.add(spec.key);let node=handles.get(spec.key);if(!node){node=doc.createElement('div');node.className='video-split-handle';node.tabIndex=0;node.dataset.guestFeature='layout';node.setAttribute('role','separator');node.setAttribute('aria-label',spec.axis==='x'?'Videobreite anpassen':'Videohöhe anpassen');node.setAttribute('aria-orientation',spec.axis==='x'?'vertical':'horizontal');node.setAttribute('aria-valuemin','0');node.setAttribute('aria-valuemax','100');node.onpointerdown=event=>start(event,node);node.onpointermove=move;node.onpointerup=node.onpointercancel=node.onlostpointercapture=()=>finish();node.onkeydown=event=>keyboard(event,node);handles.set(spec.key,node);layer.append(node);}
   node.split=spec;node.dataset.axis=spec.axis;node.style.left=spec.x+'px';node.style.top=spec.y+'px';node.setAttribute('aria-valuenow',String(Math.round(100*(spec.axis==='x'?spec.x/a.width:spec.y/a.height))));}
  for(const [k,node]of handles)if(!live.has(k)){node.remove();handles.delete(k);}
 }
 // Arrangement as it is right now, for showing handles, docking and resizing.
 function current(list,g){if(tree)return{tree:Tree.visible(tree,list.map(key)),bounds};const value=automatic(list,g);return value&&value.tree?value:null;}
 // Who is here, in words that still hold next lesson; null while a source is unknown.
 function present(list){const facts=list.map(card=>identify(card));return facts.length&&facts.every(Boolean)?describe(facts.map((f,i)=>({...f,key:key(list[i])}))):null;}
 const variant=()=>{if(!view.matchMedia?.('(pointer:coarse)').matches)return'';const type=view.screen?.orientation?.type;return(type?type.startsWith('portrait'):view.matchMedia('(orientation:portrait)').matches)?'tall':'wide';};
 const rename=(node,map)=>node.id!==undefined?{id:map.get(node.id)}:{axis:node.axis,shares:[...node.shares],children:node.children.map(child=>rename(child,map))};
 const where=(room,v,labels)=>JSON.stringify([room,v,[...labels.values()].sort()]);
 // Called on every change of who is here; only then a remembered arrangement is laid out.
 function recall(list){
  if(!memory||!allowed())return;const room=roomKey()??null;
  if(room!==roomNow){if(roomNow!==undefined){clear();}roomNow=room;recalled='';}
  if(!room||!list.length)return;const labels=present(list);
  if(!labels){if(waiting<40){waiting++;view.setTimeout(refresh,250);}return;}waiting=0;
  const v=variant(),now=where(room,v,labels);const before=held;held=new Map([...labels].map(([k,label])=>[label,k]));
  // Same people, new card: a placeholder became a camera, or a link was rebuilt.
  if(now===recalled){if(ordered&&[...held].some(([label,k])=>before.get(label)!==k))order?.set(ordered.map(label=>held.get(label)));for(const [label,k] of held){const old=before.get(label);if(!tree||old===undefined||old===k||labels.has(old)||!Tree.leaves(tree).includes(old))continue;if(Tree.leaves(tree).includes(k))tree=Tree.remove(tree,k);const map=new Map(Tree.leaves(tree).map(id=>[id,id===old?k:id]));tree=rename(tree,map);}return;}
  const turned=recalled!==''&&v!==variantNow;recalled=now;variantNow=v;ordered=null;
  const entry=memory.find(room,[...labels.values()],v);if(!entry){if(turned)clear();return;}
  const back=new Map([...labels].map(([k,label])=>[label,k]));stop();
  if(entry.type==='tree'){const shown=Tree.visible(entry.tree,[...back.keys()]);if(!shown)return;tree=rename(shown,back);docked=true;bounds=entry.bounds;template='';lastKeys=JSON.stringify(list.map(key).sort());return;}
  if(tree)clear();if(entry.type==='order'){ordered=entry.order;order?.set(entry.order.map(label=>back.get(label)));}
 }
 // Only after something the user did.
 function remember(kind){
  if(!memory||!allowed())return;const list=cards(),room=roomKey(),labels=present(list);if(!room||!labels)return;
  const v=variant(),keys=list.map(key),who=[...labels.values()];let value={type:'auto'};
  if(kind==='tree'){const shown=tree&&Tree.visible(tree,keys);if(!shown||Tree.leaves(shown).length!==keys.length)return;value={type:'tree',tree:rename(shown,labels),bounds};}
  if(kind==='order'){const sorted=order?.get().filter(k=>labels.has(k))??[];if(sorted.length!==keys.length)return;value={type:'order',order:sorted.map(k=>labels.get(k))};}
  ordered=value.order??null;
  if(memory.save(room,who,v,value)){roomNow=room;recalled=where(room,v,labels);variantNow=v;}
 }
 function settle(list,g){
  recall(list);
  const keys=list.map(key),names=JSON.stringify([...keys].sort());
  if(tree&&!docked&&names!==lastKeys)clear();
  lastKeys=names;if(!tree)return;
  if(docked){for(const id of keys)if(!Tree.leaves(tree).includes(id)){bounds=FULL;const shown=Tree.visible(tree,keys.filter(k=>Tree.leaves(tree).includes(k)));if(!shown){tree=Tree.insert(tree,id,g.width,g.height,g.gap);continue;}const biggest=Tree.geometry(shown,g.width,g.height,g.gap).rectangles.reduce((best,r)=>!best||r.width*r.height>best.width*best.height+1e-6?r:best,null);tree=Tree.dock(tree,id,biggest.id,biggest.width>=biggest.height?'right':'bottom');}
   const all=Tree.leaves(tree);if(all.length>keys.length+24){const extra=all.filter(id=>!keys.includes(id)).slice(0,all.length-keys.length-24);for(const id of extra)tree=Tree.remove(tree,id);}return;}
  const next=gridKey(list);if(next!==template){stop();unstyle();const fresh=automatic(list,g);if(fresh?.tree){tree=Tree.reweigh(fresh.tree,tree);bounds=fresh.bounds;}template=next;}
 }
 function refresh(){if(disposed||scheduled)return;scheduled=view.requestAnimationFrame(()=>{scheduled=0;if(disposed)return;const list=cards(),g=box(),suspend=focused()||!(g.width>0&&g.height>0);
  layer.hidden=suspend||list.length<2||!allowed();if(suspend){stop();root.classList.remove('video-splits-manual');return;}if(!list.length){lastKeys='';if(!docked)clear();return;}
  settle(list,g);if(!allowed())stop();const now=current(list,g);if(now?.tree)paint(now.tree,g,now.bounds,!!tree);announce();});}
 const merge=shown=>{// Write shares of the shown arrangement back without losing videos that are away.
  if(Tree.leaves(tree).length===Tree.leaves(shown).length){tree=shown;return;}
  const away=Tree.leaves(tree).filter(id=>!Tree.leaves(shown).includes(id)),old=tree;tree=shown;for(const id of away){const near=neighbour(old,id,new Set(Tree.leaves(shown)));if(near)tree=Tree.dock(tree,id,near.id,near.side,near.size);}
 };
 function neighbour(node,id,present){let found=null;const walk=n=>{if(n.id!==undefined||found)return;const i=n.children.findIndex(c=>Tree.leaves(c).includes(id));if(i<0)return;walk(n.children[i]);if(found)return;for(const step of [-1,1]){const other=n.children[i+step],target=other&&Tree.leaves(other).find(k=>present.has(k));if(target){found={id:target,side:n.axis==='x'?step<0?'right':'left':step<0?'bottom':'top',size:n.shares[i]/(n.shares[i]+n.shares[i+step])};return;}}};walk(node);return found;}
 function begin(spec){if(disposed||layer.hidden||!allowed()||focused())return null;const list=cards(),g=box(),now=current(list,g);if(!now?.tree)return null;if(!tree){tree=now.tree;bounds=now.bounds;template=gridKey(list);lastKeys=JSON.stringify(list.map(key).sort());}const shown=Tree.clone(now.tree),node=Tree.nodeAt(shown,spec.path);if(!node||node.axis!==spec.axis||node.shares.length<=spec.index+1)return null;return{spec,values:[...node.shares],size:spec.size,clientSize:spec.size*(spec.axis==='x'?g.sx:g.sy),shown};}
 function apply(active,delta){if(!allowed()||focused()){stop();refresh();return;}const g=box(),node=Tree.nodeAt(active.shown,active.spec.path),minima=node.children.slice(active.spec.index,active.spec.index+2).map(child=>Tree.least(child,active.spec.axis,72,g.gap)/Math.max(1,active.size));node.shares=resizeVideoPair(active.values,active.spec.index,delta,minima);merge(Tree.clone(active.shown));paint(active.shown,g,bounds,true);}
 function start(event,node){if(event.isPrimary===false||event.button>0)return;const active=begin(node.split);if(!active||active.clientSize<=0)return;event.preventDefault();event.stopPropagation();stop();drag={...active,node,pointerId:event.pointerId,start:event[active.spec.axis==='x'?'clientX':'clientY']};node.focus({preventScroll:true});try{node.setPointerCapture(event.pointerId);}catch{}root.classList.add('video-split-dragging');}
 // A size set by hand is an arrangement like any other.
 function kept(){docked=true;announce();remember('tree');}
 function finish(){const changed=drag?.changed;stop();if(changed)kept();}
 function move(event){if(!drag||event.pointerId!==drag.pointerId)return;event.preventDefault();event.stopPropagation();const now=drag;now.changed=true;apply(now,(event[now.spec.axis==='x'?'clientX':'clientY']-now.start)/now.clientSize);}
 function keyboard(event,node){const keys=node.split.axis==='x'?['ArrowLeft','ArrowRight']:['ArrowUp','ArrowDown'],direction=keys.indexOf(event.key);if(direction<0)return;const active=begin(node.split);if(!active)return;event.preventDefault();event.stopPropagation();apply(active,(direction?1:-1)*(event.shiftKey?.1:.02));kept();}
 // Docking. target null = that side of the whole window.
 function planned(source,target,side){const list=cards(),g=box();if(disposed||!allowed()||focused()||list.length<2||!list.includes(source)||target&&!list.includes(target))return null;const now=current(list,g);if(!now?.tree)return null;
  const video=source.querySelector?.('video'),aspect=video?.videoWidth>0?video.videoWidth/video.videoHeight:16/9,across=side==='top'||side==='bottom'?g.width/aspect/g.height:g.height*aspect/g.width,size=target?.5:Math.min(.6,Math.max(.25,across));
  return{g,list,tree:side==='middle'?target&&Tree.swap(now.tree,key(source),key(target)):Tree.dock(now.tree,key(source),target?key(target):null,side,size),away:tree};}
 function preview(source,target,side,label=''){if(label)shade.dataset.label=label;else delete shade.dataset.label;const plan=planned(source,target,side);if(!plan?.tree||side==='middle'&&!docked){shade.hidden=true;if(side==='middle'&&plan)return true;return!!plan?.tree;}const r=Tree.geometry(plan.tree,plan.g.width,plan.g.height,plan.g.gap).rectangles.find(v=>v.id===key(source));if(!r){shade.hidden=true;return false;}
  const pr=parent.getBoundingClientRect(),x=(plan.g.rect.left-pr.left)/plan.g.sx-parent.clientLeft+parent.scrollLeft+plan.g.left,y=(plan.g.rect.top-pr.top)/plan.g.sy-parent.clientTop+parent.scrollTop+plan.g.top;for(const [name,v]of [['left',x+r.x],['top',y+r.y],['width',r.width],['height',r.height]])shade.style[name]=v+'px';shade.hidden=false;return true;}
 function dock(source,target,side){shade.hidden=true;const plan=planned(source,target,side);if(!plan?.tree)return false;stop();if(tree)merge(plan.tree);else tree=plan.tree;if(!docked)template='';docked=true;bounds=FULL;lastKeys=JSON.stringify(plan.list.map(key).sort());paint(Tree.visible(tree,plan.list.map(key)),plan.g,bounds,true);announce();remember('tree');return true;}
 const changes=new view.MutationObserver(records=>{if(records.some(record=>record.target===root||record.target.parentElement===root))refresh();});// Ignore our own card style writes, including during a drag.
 changes.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','class','data-member','data-source']});const gridChanges=new view.MutationObserver(refresh);gridChanges.observe(root,{attributes:true,attributeFilter:['style']});
 const focusChanges=new view.MutationObserver(refresh);focusChanges.observe(doc.body,{attributes:true,attributeFilter:['class']});const resize=new view.ResizeObserver(refresh);resize.observe(root);view.addEventListener('resize',refresh);doc.addEventListener('fullscreenchange',refresh);root.addEventListener('loadedmetadata',refresh,true);refresh();
 return{refresh,preview,dock,cancelPreview(){shade.hidden=true;},get docked(){return docked;},moved(){if(!docked)remember('order');},reset(){clear();order?.reset();remember('auto');refresh();},dispose(){disposed=true;if(scheduled)view.cancelAnimationFrame(scheduled);stop();changes.disconnect();gridChanges.disconnect();focusChanges.disconnect();resize.disconnect();view.removeEventListener('resize',refresh);doc.removeEventListener('fullscreenchange',refresh);root.removeEventListener('loadedmetadata',refresh,true);clear();layer.remove();shade.remove();css.remove();}};
}
