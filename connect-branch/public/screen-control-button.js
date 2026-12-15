import {setControlIcon} from './control-icons.js';
// Host-only button in the top right corner of a guest's shared screen.
// The reasons name what is missing: a web page can never operate a computer.
export function screenControlState({role,peer,kind,source,requested,controlling}){
 // On the guest's camera tile too, as long as no screen of the guest can be steered yet (16.12.2026).
 if(role!=='host'||!peer||peer.mobile||peer.member?.role!=='guest'||kind!=='screen'&&(kind!=='camera'||peer.controllable||!peer.nativeControl))return{hidden:true};
 if(controlling===peer.id)return peer.controlSource&&source!==peer.controlSource?{hidden:true}:{action:'stop',label:'Bildschirmkontrolle beenden',pressed:true};
 if(requested===peer.id)return peer.controlSource&&source!==peer.controlSource?{hidden:true}:{action:'stop',label:'Anfrage läuft – klicken zum Abbrechen',pressed:false,waiting:true};
 if(!peer.nativeControl)return{action:'explain',label:'Bildschirmkontrolle anfragen',reason:peer.member.name+' ist im Browser dabei. Kontrolle geht nur, wenn der Gast die 8020-Connect-App benutzt.'};
 // Not controllable yet (nothing or only a window shared): the guest's app shares the whole screen on request.
 if(peer.controllable&&peer.controlSource&&source!==peer.controlSource)return{action:'explain',label:'Bildschirmkontrolle anfragen',reason:'Für die Steuerung ist ein anderer Bildschirm von '+peer.member.name+' freigegeben.'};
 if(requested||controlling)return{action:'explain',label:'Bildschirmkontrolle anfragen',reason:'Bitte zuerst die andere Bildschirmkontrolle beenden.'};
 return{action:'request',label:'Bildschirmkontrolle anfragen',pressed:false};
}
export function refreshScreenControlButton(card,state,run){
 let button=card.querySelector(':scope > .screen-control-button');
 if(state.hidden){button?.remove();card.classList.remove('has-screen-control');return null;}
 if(!button){
  button=card.ownerDocument.createElement('button');button.type='button';button.className='secondary screen-control-button';
  // The tile itself toggles its menu and starts a drag; neither belongs here.
  for(const type of ['pointerdown','dblclick'])button.addEventListener(type,event=>event.stopPropagation());
  card.append(button);card.classList.add('has-screen-control');
 }
 button.onclick=event=>{event.stopPropagation();run(state);};
 const signature=JSON.stringify([state.label,state.pressed]);
 if(button.dataset.state!==signature){setControlIcon(button,'control',state.label);button.dataset.state=signature;button.setAttribute('aria-pressed',String(state.pressed===true));}
 button.classList.toggle('is-waiting',state.waiting===true);
 return button;
}
