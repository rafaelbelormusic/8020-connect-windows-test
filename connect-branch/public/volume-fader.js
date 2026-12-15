const mounted=new WeakMap();
export function decorateVolumeFader(input,{document:doc=input.ownerDocument,schedule=setTimeout,cancel=clearTimeout,now=()=>performance.now()}={}){
 if(mounted.has(input))return mounted.get(input);
 const wrapper=doc.createElement('span'),value=doc.createElement('output');wrapper.className='volume-fader';value.className='volume-value';value.setAttribute('aria-hidden','true');input.before(wrapper);wrapper.append(input,value);
 const refresh=()=>{const number=Number(input.value),text=(number>0?'+':'')+number+' dB';if(value.textContent!==text)value.textContent=text;if(input.getAttribute('aria-valuetext')!==text)input.setAttribute('aria-valuetext',text);};
 input.addEventListener('input',refresh);input.addEventListener('change',refresh);
 const blocked=()=>input.disabled||input.closest?.('[inert]');
 const apply=number=>{if(blocked())return;const previous=input.value;input.value=String(number);const EventClass=doc.defaultView?.Event??globalThis.Event;if(!input.dispatchEvent(new EventClass('input',{bubbles:true,cancelable:true})))input.value=previous;else input.dispatchEvent(new EventClass('change',{bubbles:true,cancelable:true}));refresh();};
 input.addEventListener('dblclick',event=>{if(blocked())return;event.preventDefault();apply(0);});
 const editor=doc.createElement('input');editor.type='number';editor.className='volume-number';editor.hidden=true;editor.min=input.min||'-60';editor.max=input.max||'20';editor.step=input.step||'1';editor.setAttribute('aria-label','Lautstärke in dB');wrapper.append(editor);
 const commit=()=>{if(editor.hidden)return;const number=Number(editor.value);if(editor.value.trim()!==''&&Number.isFinite(number))apply(Math.max(Number(editor.min),Math.min(Number(editor.max),number)));editor.hidden=true;};
 editor.addEventListener('change',commit);editor.addEventListener('blur',commit);editor.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();commit();}else if(event.key==='Escape'){event.preventDefault();editor.hidden=true;}});
 let press=null,timer,lastTap=0,suppressChange=false;
 const clear=()=>{cancel(timer);timer=null;};
 input.addEventListener('input',event=>{
  if(!event.isTrusted)return;
  if(!press||press.moved){suppressChange=false;return;}
  // The native slider seeks on touch-down, before the gesture is known.
  press.pending=Number(input.value);
  input.value=press.initial;
  event.stopImmediatePropagation();
  refresh();
 },true);
 input.addEventListener('change',event=>{
  if(event.isTrusted&&(suppressChange||press&&!press.moved))event.stopImmediatePropagation();
 },true);
 input.addEventListener('pointerdown',event=>{
  suppressChange=false;
  if(event.pointerType!=='touch'&&event.pointerType!=='pen'||blocked())return;
  clear();
  press={x:event.clientX??0,y:event.clientY??0,initial:input.value,pending:null,moved:false,long:false};
  timer=schedule(()=>{
   if(!press||press.moved||blocked())return;
   press.long=true;lastTap=0;editor.value=input.value;editor.hidden=false;editor.focus?.();editor.select?.();
  },550);
 });
 input.addEventListener('pointermove',event=>{
  if(!press||press.long||press.moved||Math.hypot((event.clientX??0)-press.x,(event.clientY??0)-press.y)<=8)return;
  press.moved=true;clear();
  if(press.pending!==null)apply(press.pending);
 });
 input.addEventListener('pointerup',event=>{
  clear();
  if(!press)return;
  const tap=press;press=null;
  suppressChange=!tap.moved;
  if(tap.moved||tap.long||blocked()){lastTap=0;return;}
  const at=now();
  if(lastTap&&at-lastTap<320){event.preventDefault();lastTap=0;apply(0);}
  else{lastTap=at;if(tap.pending!==null)apply(tap.pending);}
 });
 input.addEventListener('pointercancel',()=>{clear();press=null;lastTap=0;suppressChange=false;});

 const result={wrapper,refresh,editor};mounted.set(input,result);refresh();return result;
}
