import {AutoLeveler} from './auto-leveler-engine.js';
class AutoLevelerProcessor extends AudioWorkletProcessor {
 constructor({processorOptions={}}={}){super();this.engine=new AutoLeveler(sampleRate);this.engine.setEnabled(processorOptions.enabled===true);this.stopped=false;this.empty=[];this.port.onmessage=({data})=>{if(data?.dispose){this.stopped=true;return;}if(typeof data?.enabled==='boolean')this.engine.setEnabled(data.enabled);if(data?.status===true||typeof data?.enabled==='boolean')this.port.postMessage({...this.engine.snapshot(),...(Number.isSafeInteger(data.request)?{request:data.request}:{})});};}
 process(inputs,outputs){if(this.stopped)return false;this.engine.process(inputs[0]??this.empty,outputs[0]??this.empty);return true;}
}
registerProcessor('auto-leveler',AutoLevelerProcessor);
