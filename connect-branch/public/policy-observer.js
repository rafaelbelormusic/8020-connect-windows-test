// A policy pass writes the same subtree it watches. Never observe its own writes:
// otherwise a disabled recording button can starve input and audio UI tasks.
export function observeGuestPolicy({root,apply,enabled,Observer=MutationObserver}){
 const options={childList:true,subtree:true,attributes:true,attributeFilter:['disabled']};
 const observer=new Observer(records=>{
  const relevant=records.some(record=>record.type==='attributes'||[...record.addedNodes].some(node=>node.nodeType===1&&(node.matches('button,input,select,[data-guest-feature]')||node.querySelector('button,input,select,[data-guest-feature]'))));
  if(!enabled()||!relevant)return;
  observer.disconnect();
  try{apply();}finally{observer.observe(root,options);}
 });
 observer.observe(root,options);return observer;
}
