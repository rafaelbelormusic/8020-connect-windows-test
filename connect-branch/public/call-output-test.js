import {DeviceCheck} from './device-check.js';
// Separate local-only test. Never attached to a peer or the recording graph.
export class CallOutputTest {
 constructor({audio,checker=new DeviceCheck(),schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id),refresh=()=>{}}){Object.assign(this,{audio,checker,schedule,cancel,refresh});this.playing=false;}
 label(){return this.playing?'Testton läuft':'Testton abspielen';}
 async run(){
  this.stop();const run=this.activeRun={};this.playing=true;this.refresh();
  try{const plan=this.audio.outputPlan(),ids=plan.ids.map(id=>id||'default');
   const results=await this.checker.tones(ids,{outputCatalog:this.audio.outputCatalog??[],outputChannels:plan.fallback?{}:this.audio.outputChannels??{}});
   if(this.activeRun!==run)return;
   const failed=results.find(result=>result.status==='rejected');if(failed)throw failed.reason;
   this.timer=this.schedule(()=>{if(this.activeRun===run){this.playing=false;this.refresh();}},1400);
  }catch(error){if(this.activeRun!==run)return;this.stop();throw error;}
 }
 stop(){this.activeRun=null;this.cancel(this.timer);this.timer=null;this.checker.stopTones();this.playing=false;}
}
