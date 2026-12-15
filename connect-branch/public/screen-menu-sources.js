// Desktop-only catalogue for the ordinary call source dropdown. Browsers keep
// their required system chooser. A short cache avoids repeatedly listing every
// native window from the call's periodic refresh.
export function screenMenuSources(memory,{now=()=>performance.now()}={}){
 let rows=[],at=-Infinity,pending=null;
 return async()=>{if(pending)return pending;if(now()-at<2000)return rows;
  pending=Promise.resolve().then(()=>memory.list()).then(value=>{rows=value;at=now();return rows;}).finally(()=>{pending=null;});return pending;
 };
}
export function availableScreenMenuRows(choices,remembered){
 const selected=new Set(remembered.map(source=>source.id));
 return [...choices.filter(source=>source.id.startsWith('screen:')),...choices.filter(source=>source.id.startsWith('window:'))].filter(source=>!selected.has(source.id)).map(source=>({id:'available:'+source.id,label:source.name,checked:false,group:source.id.startsWith('screen:')?'screens':'windows'}));
}
