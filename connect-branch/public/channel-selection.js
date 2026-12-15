export function validChannelSelection(value,count=64){return value===null||Number.isInteger(value)&&value>=0&&value<count||typeof value==='string'&&/^stereo:(0|[1-9]\d*)$/.test(value)&&Number(value.slice(7))%2===0&&Number(value.slice(7))+1<count;}
export function channelIndices(value,count){if(!validChannelSelection(value,count))throw Error('Dieser Kanal ist im aktuellen Audioweg nicht verfügbar.');return value===null?Array.from({length:Math.min(count,8)},(_,i)=>i):typeof value==='string'?[Number(value.slice(7)),Number(value.slice(7))+1]:[value];}
export function parseChannelSelection(value){if(value===''||value===null)return null;const selected=/^\d+$/.test(String(value))?Number(value):value;if(!validChannelSelection(selected))throw Error('Ungültige Kanalauswahl.');return selected;}
const channelOptionState=new WeakMap();
export function fillChannelOptions(select,count,{limit=64,document:doc=globalThis.document,Option:OptionClass=globalThis.Option}={}){
 const previous=select.value,capacity=Math.min(count,limit),missing=previous!==''&&!validChannelSelection(parseChannelSelection(previous),capacity)?previous:null;
 const signature=JSON.stringify([count,limit,missing]),hidden=count<=1&&previous==='';
 // Native capture meters refresh frequently. Replacing a live select's options
 // during menu tracking can reopen nested macOS menus and block accessibility.
 // Retain nodes and selection while the actual device/channel list is unchanged.
 if(channelOptionState.get(select)!==signature){
  select.replaceChildren(new OptionClass(count>8?'Kanäle 1–8':'Alle Kanäle',''));
  const mono=doc.createElement('optgroup'),stereo=doc.createElement('optgroup');mono.label='Mono';stereo.label='Stereo';
  for(let i=0;i<capacity;i++)mono.append(new OptionClass(String(i+1),String(i)));
  for(let i=0;i+1<capacity;i+=2)stereo.append(new OptionClass((i+1)+'–'+(i+2),'stereo:'+i));
  select.append(mono);if(stereo.children.length)select.append(stereo);
  if(missing!==null){const option=new OptionClass('Nicht verfügbar',previous);option.disabled=true;select.append(option);}
  select.value=previous;channelOptionState.set(select,signature);
 }
 if(select.hidden!==hidden)select.hidden=hidden;
}
