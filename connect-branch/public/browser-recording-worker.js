import {browserRecordingStore} from './browser-recording-store.js';
import {finalizeBrowserWebm} from './browser-recording-finalizer.js';
const store=browserRecordingStore({root:()=>navigator.storage.getDirectory(),finalize:finalizeBrowserWebm});let queue=Promise.resolve();
self.onmessage=({data})=>{queue=queue.then(async()=>{try{if(!['start','write','finish','abort','list','load','trash','restore'].includes(data?.op))throw Error('Unbekannte Aufnahmeaktion.');const result=await store[data.op](data.input);self.postMessage({request:data.request,result});}catch(error){self.postMessage({request:data.request,error:error.message});}});};
