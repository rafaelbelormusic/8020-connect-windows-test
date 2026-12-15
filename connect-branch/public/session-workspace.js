import {mountVideoReorder} from './video-reorder.js';
import {VideoSourceOrder,sourceKey} from './video-source-order.js';
import {placeChatAwayFromVideos} from './free-video-space.js';
import{showFloatingMenu,hideFloatingMenu}from'./floating-menu.js';
import {galleryGrid,galleryLayout} from './gallery-grid.js';
import {setControlIcon} from './control-icons.js';
import {placeMenu} from './menu-placement.js';
export function mountSessionWorkspace({onRecordClose=()=>{},canReorder=()=>false,onVideoLayout=()=>{},docking=()=>null}={}){
 const get=id=>document.getElementById(id),session=get('session'),videos=get('videos'),columns=session.querySelector('.columns'),media=columns.children[0],people=columns.children[1];
 const make=(tag,id)=>{const node=document.createElement(tag);if(id)node.id=id;return node;};
 const toolbar=make('nav','session-tools');toolbar.setAttribute('aria-label','Session bedienen');
 const workspace=make('div','session-workspace'),stage=make('section','gallery-stage'),dock=make('aside','settings-dock');dock.hidden=true;dock.setAttribute('aria-label','Sessioneinstellungen');
 const dockHead=make('div');dockHead.className='dock-head';const heading=make('h2','settings-title'),close=make('button');close.textContent='×';close.setAttribute('aria-label','Einstellungen schließen');close.title='Einstellungen schließen';close.className='secondary icon-control';dockHead.append(heading,close);dock.append(dockHead);
 const room=make('section','room-settings');room.className='panel';const record=get('recording-panel'),recordToggle=get('record-start');
 const panes=new Map([['media',{label:'Ton & Kamera',root:media}],['record',{label:'Aufnahme',root:make('div','record-settings')}],['room',{label:'Raum',root:room}],['chat',{label:'Chat',root:make('section','chat-settings')}]]);
 const protectedNodes=new Set([session.querySelector('.session-head'),videos,get('hidden-videos'),get('connection'),get('waiting-message'),get('guest-lock-message'),get('recording-state'),columns]);
 for(const child of [...session.children])if(!protectedNodes.has(child)){if(child.querySelector?.('#show-waiting-room'))people.prepend(child);else room.append(child);}
 moveLegacyRoomSettings({room,session});
 const roomLockControl=mountRoomLock({button:room.querySelector('#lock'),head:dockHead,close,eligible:()=>!get('host-policy').hidden});
 const bug=make('button','report-bug');bug.type='button';setControlIcon(bug,'bug','Fehler melden');dockHead.insertBefore(bug,room.querySelector('#lock')??close);bug.hidden=true;
 const deviceCheck=get('device-check'),deviceAnchor=document.createComment('device check before joining');deviceCheck.before(deviceAnchor);media.append(deviceCheck);document.body.append(get('waiting-dialog'));people.hidden=true;people.setAttribute('aria-hidden','true');session.append(people);room.append(get('host-policy'));const placeRecordings=recordingPanelPlacement({pane:panes.get('record').root,after:get('after-call'),nodes:[record,get('room-recording-history'),get('browser-recordings')]});placeRecordings(false);
 stage.append(get('hidden-videos'),videos);const empty=make('p','gallery-empty');empty.textContent='Keine Videos';stage.append(empty);
 const videoPane={label:'Videooptionen',root:make('section','video-settings')};videoPane.root.className='panel';videoPane.root.hidden=true;dock.append(videoPane.root);
 let selected=null,lastButton=null;
 function stopRecordPreviews(){if(selected==='record')onRecordClose();for(const element of panes.get('record').root.querySelectorAll('video,audio')){element.pause();try{element.currentTime=0;}catch{}}}

 function open(key){if(selected==='record'&&key!=='record')stopRecordPreviews();const pane=key==='video'?videoPane:panes.get(key);if(!pane)return;videoPane.root.hidden=key!=='video';selected=key;close.dataset.guestFeature=key==='chat'?'chat':key==='record'?'recording':'connection';roomLockControl.sync(key);bug.hidden=key!=='room'||get('host-policy').hidden;showFloatingMenu(dock);workspace.classList.add('settings-open');heading.textContent=pane.label;dock.classList.toggle('record-dropdown',key==='record');dock.classList.toggle('chat-dropdown',key==='chat');if(pane.button&&!document.body.classList.contains('video-focus')){placeMenu(dock,pane.button,{view:window,width:390});}else dock.removeAttribute('style');for(const [id,entry]of panes){entry.root.hidden=id!==key;entry.button.setAttribute('aria-expanded',String(id===key));}if(pane.button)lastButton=pane.button;if(key==='chat')placeChatAwayFromVideos(dock);close.focus();}
 function hide(){stopRecordPreviews();roomLockControl.sync(null);bug.hidden=true;hideFloatingMenu(dock);dock.removeAttribute('style');workspace.classList.remove('settings-open');selected=null;for(const pane of panes.values())pane.button.setAttribute('aria-expanded','false');lastButton?.focus();}
 document.addEventListener('click',event=>{const path=event.composedPath?.()??[];if(!dock.hidden&&!path.some(node=>node?.dataset?.workspacePane===selected)&&!path.includes(dock)&&!path.includes(lastButton)&&!dock.contains(event.target)&&!lastButton?.contains(event.target))hide();},true);close.onclick=hide;dock.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();hide();}});
 for(const [key,pane]of panes){const button=make('button');button.textContent=pane.buttonLabel??pane.label;button.className='secondary';button.setAttribute('aria-expanded','false');pane.root.id||=key+'-settings';button.setAttribute('aria-controls',pane.root.id);button.dataset.workspacePane=key;button.onclick=()=>selected===key?hide():open(key);pane.button=button;pane.root.hidden=true;if(key==='record'){const group=make('div');group.className='record-controls';group.dataset.lockControl='true';group.setAttribute('role','group');group.setAttribute('aria-label','Aufnahme');const toggle=recordToggle;button.id='record-settings-toggle';button.className='secondary record-settings-toggle';button.textContent='⌄';button.setAttribute('aria-label','Aufnahmeeinstellungen');button.title='Aufnahmeeinstellungen';group.append(toggle,button);toolbar.append(group);}else toolbar.append(button);dock.append(pane.root);}
 const microphone=make('button','quick-microphone'),camera=make('button','quick-camera');
 microphone.className=camera.className='secondary';microphone.dataset.guestFeature='microphone';camera.dataset.guestFeature='camera';
 setControlIcon(microphone,'microphone','Mikrofon ausschalten');setControlIcon(camera,'camera','Kamera einschalten');toolbar.prepend(microphone,camera);
 for(const [key,kind]of [['media','media'],['room','settings'],['chat','chat']])setControlIcon(panes.get(key).button,kind,key==='room'?'Raumeinstellungen':panes.get(key).buttonLabel??panes.get(key).label);
 panes.get('room').button.id='quick-room-settings';panes.get('media').button.hidden=true;const invite=make('button','quick-people');invite.className='secondary';setControlIcon(invite,'people','Teilnehmer einladen');toolbar.append(invite);
 panes.get('chat').button.id='quick-chat';panes.get('chat').button.dataset.guestFeature='chat';panes.get('chat').button.dataset.lockControl='true';
 columns.remove();workspace.append(stage,dock);session.querySelector('.session-head').after(toolbar);session.append(workspace);
 const reposition=()=>{if(!dock.hidden&&selected==='chat')placeChatAwayFromVideos(dock);};if(typeof ResizeObserver==='function')new ResizeObserver(reposition).observe(dock);window.addEventListener('resize',reposition);window.visualViewport?.addEventListener('resize',reposition);window.visualViewport?.addEventListener('scroll',reposition);
 const sourceOrder=new VideoSourceOrder();
 const sorted=()=>sourceOrder.sort([...videos.children].filter(card=>!card.hidden));
 const reorder=mountVideoReorder({root:videos,allowed:()=>!session.hidden&&canReorder(),ordered:sorted,move:(source,target)=>{if(sourceOrder.move(sorted(),source,target)){fit();docking()?.moved?.();}},docking});
 let scheduled=false,lastGridKey='';function fit(){if(scheduled)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;const all=sorted(),cards=all.filter(card=>!card.classList.contains('video-collapsed')),small=all.filter(card=>card.classList.contains('video-collapsed'));reorder.refresh(cards);const box=videos.getBoundingClientRect();const gridKey=JSON.stringify([box.width,box.height,cards.map(card=>[card.id,card.classList.contains('pinned'),(card.querySelector('video')?.videoWidth||0)>0]),small.map(card=>card.id)]);if(gridKey===lastGridKey)return;lastGridKey=gridKey;empty.hidden=all.length>0;
  // UX176: hidden videos become small bars in a strip below the grid; the grid gets the rest.
  const strip=small.length?48:0;videos.style.paddingBottom=strip?strip+'px':'';const barWidth=small.length?Math.max(120,Math.min(240,(box.width-8*(small.length+1))/small.length)):0;small.forEach((card,index)=>{card.style.gridColumn='';card.style.gridRow='';card.style.left=(8+index*(barWidth+8))+'px';card.style.width=barWidth+'px';});for(const card of cards){card.style.left='';card.style.width='';}
  const items=cards.map(card=>({pinned:card.classList.contains('pinned'),aspect:(card.querySelector('video')?.videoWidth||16)/(card.querySelector('video')?.videoHeight||9)}));
  // UX175: aspect-aware grouping that maximises the picture size of all videos together.
  const gap=parseFloat(globalThis.getComputedStyle?.(videos).columnGap)||5;
  const shaped=items.some(item=>item.pinned)?null:galleryLayout(box.width,Math.max(0,box.height-strip),items,gap);
  if(shaped){const gapsX=(shaped.columns.length-1)*gap,gapsY=(shaped.rows.length-1)*gap,cw=Math.max(0,Math.min(box.width-gapsX,shaped.width)),ch=Math.max(0,Math.min(box.height-strip-gapsY,shaped.height));videos.style.gridTemplateColumns=shaped.columns.map(v=>`${(v*cw).toFixed(1)}px`).join(' ');videos.style.gridTemplateRows=shaped.rows.map(v=>`${(v*ch).toFixed(1)}px`).join(' ');videos.style.justifyContent='center';videos.style.alignContent='center';cards.forEach((card,index)=>{const cell=shaped.cells[index];card.style.gridColumn=`${cell.column[0]+1} / ${cell.column[1]+1}`;card.style.gridRow=`${cell.row[0]+1} / ${cell.row[1]+1}`;});}
  else{videos.style.justifyContent='';videos.style.alignContent='';const grid=galleryGrid(box.width,Math.max(0,box.height-strip),items);videos.style.gridTemplateColumns=`repeat(${grid.columns},minmax(0,1fr))`;videos.style.gridTemplateRows=`repeat(${grid.rows},minmax(0,1fr))`;cards.forEach((card,index)=>{const cell=grid.cells[index];card.style.gridColumn=`${cell.column+1} / span ${cell.span}`;card.style.gridRow=String(cell.row+1);});}onVideoLayout();});}
 const resize=new ResizeObserver(()=>{fit();reposition();});resize.observe(videos);new MutationObserver(fit).observe(videos,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','class','open','data-source','data-member','data-role','data-join-order']});videos.addEventListener('loadedmetadata',fit,true);
 const header=document.querySelector('header'),sessionHead=session.querySelector('.session-head'),headAnchor=document.createComment('session heading'),toolsAnchor=document.createComment('session controls'),permission=get('permissions'),permissionAnchor=document.createComment('permissions');sessionHead.before(headAnchor);toolbar.before(toolsAnchor);permission?.before(permissionAnchor);setControlIcon(get('leave'),'leave','Raum verlassen');get('leave').classList.add('leave-room');
 const sync=()=>{const inCall=!session.hidden;if(!inCall)sourceOrder.reset();if(!inCall&&selected==='record')hide();if(inCall){if(sessionHead.parentElement!==header){header.append(sessionHead);sessionHead.insertBefore(toolbar,get('leave'));if(permission)sessionHead.insertBefore(permission,get('leave'));}}else if(sessionHead.parentElement===header){headAnchor.after(sessionHead);toolsAnchor.after(toolbar);if(permission)permissionAnchor.after(permission);}document.body.classList.toggle('in-call',inCall);const prejoin=get('prejoin-layout'),cameraGroup=get('camera-devices');if(prejoin)prejoin.hidden=inCall||!get('after-call').hidden;if(cameraGroup){const target=inCall?deviceCheck.querySelector('.prejoin-device-grid'):get('prejoin-camera');if(target&&cameraGroup.parentElement!==target)target.append(cameraGroup);}if(inCall){if(deviceCheck.parentElement!==media)media.append(deviceCheck);}else deviceAnchor.after(deviceCheck);placeRecordings(!inCall&&!get('after-call').hidden);if(!inCall&&!get('after-call').hidden)record.hidden=false;fit();};
 new MutationObserver(sync).observe(session,{attributes:true,attributeFilter:['hidden']});new MutationObserver(sync).observe(get('after-call'),{attributes:true,attributeFilter:['hidden']});sync();
 return {open,hide,refreshVideoOrder:fit,videoOrder:{get:()=>sorted().map(sourceKey),set:keys=>{sourceOrder.restore(keys);lastGridKey='';fit();},reset:()=>{sourceOrder.reset();lastGridKey='';fit();}},videoOptions(name,actions){videoPane.root.replaceChildren(actions);open('video');heading.textContent='Video · '+name;}};
}

export function moveLegacyRoomSettings({room,session,document:doc=document}){
 const legacy=doc.createElement('div');legacy.id='legacy-room-actions';legacy.hidden=true;legacy.inert=true;legacy.setAttribute('aria-hidden','true');session.append(legacy);
 const find=id=>room.querySelector('#'+id)??doc.getElementById(id);
 for(const id of ['invite','invite-status','invite-link','invite-id-status','invite-id-fallback','end-room','end-room-confirm','repair-connection','recovery-status','owner-link-panel']){const node=find(id);if(node)legacy.append(node);}
 const links=find('named-room-url')?.closest('details');if(links)legacy.append(links);
 const lock=find('lock');if(lock)setControlIcon(lock,'lock','Raum sperren');return legacy;
}

export function recordingPanelPlacement({pane,after,nodes}){
 const owned=nodes.filter(Boolean);
 return afterCall=>{const target=afterCall?after:pane;if(owned.some(node=>node.parentElement!==target))target.append(...owned);};
}

export function mountRoomLock({button,head,close,eligible=()=>true}){
 if(!button)return{sync(){}};
 button.classList.add('icon-control');head.insertBefore(button,close);button.hidden=true;
 return{sync:key=>{button.hidden=key!=='room'||!eligible();}};
}
