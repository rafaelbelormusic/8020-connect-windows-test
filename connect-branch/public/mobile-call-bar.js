// A mobile layout change can retarget the compatibility click after touch-up.
function guardCallTap(root){
 let tap=null;
 const control=event=>event.target.closest?.('button,a,input,select,textarea,summary');
 root.addEventListener('pointerdown',event=>{
  const pressed=control(event);
  tap=event.pointerType==='touch'&&event.isPrimary&&pressed?{pressed,id:event.pointerId}:null;
 },true);
 root.addEventListener('pointerup',event=>{
  if(tap?.id===event.pointerId)tap.released=event.timeStamp;
 },true);
 root.addEventListener('pointercancel',event=>{
  if(tap?.id===event.pointerId)tap=null;
 },true);
 root.addEventListener('click',event=>{
  if(!event.isTrusted||event.detail===0||event.pointerType&&event.pointerType!=='touch')return;
  const prior=tap;
  tap=null;
  const target=control(event);
  if(!prior||prior.released===undefined||event.timeStamp-prior.released>500||!target||target===prior.pressed)return;
  if(event.pointerType==='touch'&&event.pointerId!==prior.id)return;
  event.preventDefault();
  event.stopImmediatePropagation();
 },true);
}

export function mountMobileCallBar({root,enabled,document:doc=document}){
 const bar=doc.createElement('div');bar.className='mobile-call-bar';bar.setAttribute('aria-label','Call bedienen');
 if(enabled){guardCallTap(root);root.append(bar);for(const node of [doc.getElementById('quick-output')?.closest('.call-control-group'),doc.getElementById('record-start')?.parentElement,doc.getElementById('quick-chat'),doc.getElementById('shared-browser-controls'),doc.getElementById('hidden-videos')])if(node)bar.append(node);}
 return bar;
}
