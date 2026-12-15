import {nativeAudioInputs} from './native-audio-input.js';
// QA only: a controlled first renderer failure, followed by the actual signed bridge.
export function mountCatalogProbe({root,record,document:doc=document,inputs=nativeAudioInputs}={}){
 const button=doc.createElement('button');button.textContent='Audio-Katalogwiederholung prüfen';
 const output=doc.createElement('output');output.setAttribute('aria-label','Katalog-Prüfergebnis');root.append(button,output);
 const selections=()=>[...doc.querySelectorAll('select[aria-label="Audioeingang"]')].filter(e=>e.getClientRects().length).map(e=>e.value);
 button.onclick=()=>{
  const reload=doc.querySelector('button[aria-label="Audioeingänge neu laden"]');
  if(!reload||reload.disabled||!reload.getClientRects().length||!inputs.supported){output.textContent='Nur im nativen Startfenster mit bereiten Eingängen möglich.';return;}
  button.disabled=true;const bridge=inputs.bridge,observer=inputs.onCatalogEvent,before=selections();let reads=0,realReads=0,returned=0,done=false,timer;
  const restore=()=>{if(done)return;done=true;clearTimeout(timer);inputs.bridge=bridge;inputs.onCatalogEvent=observer;button.disabled=false;};
  const result=phase=>{record('catalog-retry-test',{phase,reads,realReads,returned,catalog:inputs.catalog.size,fault:!!inputs.catalogFault,selectionPreserved:JSON.stringify(before)===JSON.stringify(selections())});};
  inputs.bridge={...bridge,nativeAudioList:async()=>{reads++;if(reads===1)throw Error('QA controlled first catalog failure');realReads++;const list=await bridge.nativeAudioList();returned=list.filter(d=>d.captureSupported).length;return list;}};
  inputs.onCatalogEvent=event=>{
   observer?.(event);record('catalog-retry-event',event);
   if(event.phase==='confirmed'||event.phase==='failed'){
    // The actual devices() completion clears its gate and lets the UI finish.
    setTimeout(()=>{if(done)return;const ok=event.phase==='confirmed'&&reads===2&&realReads===1&&returned>0&&!inputs.catalogFault&&inputs.catalog.size>0&&JSON.stringify(before)===JSON.stringify(selections());result(ok?'confirmed':'failed');restore();output.textContent=ok?'Bestätigt: 1 Prüffehler, 1 echter Leseversuch, Geräte wieder bereit; Auswahl erhalten.':'Nicht bestätigt; Messbericht prüfen.';},1000);
   }
  };
  timer=setTimeout(()=>{if(done)return;result('timeout');restore();output.textContent='Nicht bestätigt: Prüfung abgelaufen.';},15000);
  record('catalog-retry-test',{phase:'intent',injectedFirstFailure:true});output.textContent='Ersten Lesefehler und echte Wiederholung prüfen …';reload.click();
 };
}
