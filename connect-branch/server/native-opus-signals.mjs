// Only authenticated/admitted room sockets reach this registry. Socket identity
// fences reconnects; source/epoch pairing rejects unsolicited or stale answers.
export class NativeOpusSignals {
  constructor({maxTargets=128}={}){this.sources=new Map();this.maxTargets=maxTargets;}
  accept(from,to,value){
    if(!from||!to||from===to||value?.kind!=='native-opus-v1'||
      !/^[a-f0-9]{48}$/.test(value.source??'')||!/^[a-f0-9]{32}$/.test(value.epoch??''))return null;
    const {source,epoch,action}=value;
    if(action==='offer'){
      if(value.description?.type!=='offer'||!this.sdp(value.description.sdp)||value.format?.sampleRate!==48000||![1,2].includes(value.format.channels)||![120,240].includes(value.format.frameSamples))return null;
      const direct=value.format.transport==='direct-opus-v1';if(value.format.transport!==undefined&&(!direct||![1,2].includes(value.format.channels)||value.format.frameSamples!==120))return null;
      let entries=this.sources.get(from);if(!entries){entries=new Map();this.sources.set(from,entries);}
      let targets=entries.get(source);const existing=targets?.get(to);
      if(existing?.epoch===epoch)return null;
      if(!existing&&[...entries.values()].reduce((n,x)=>n+x.size,0)>=this.maxTargets)return null;
      if(!targets){targets=new Map();entries.set(source,targets);}
      targets.set(to,{epoch,answered:false,direct});
      return {kind:'native-opus-v1',action,source,epoch,description:{type:'offer',sdp:value.description.sdp},format:{sampleRate:48000,channels:value.format.channels,frameSamples:value.format.frameSamples,...(direct?{transport:'direct-opus-v1'}:{})}};
    }
    if(action==='answer'){
      const target=this.sources.get(to)?.get(source)?.get(from);
      if(!target||target.epoch!==epoch||target.answered||value.description?.type!=='answer'||!this.sdp(value.description.sdp))return null;
      target.answered=true;return{kind:'native-opus-v1',action,source,epoch,description:{type:'answer',sdp:value.description.sdp}};
    }
    if(action==='ready'){
      const target=this.sources.get(to)?.get(source)?.get(from);
      if(!target||target.epoch!==epoch||!target.answered||target.ready)return null;
      target.ready=true;return{kind:'native-opus-v1',action,source,epoch};
    }
    if(action==='stop'||action==='failed'){
      const [owner,receiver]=action==='stop'?[from,to]:[to,from];
      const entries=this.sources.get(owner),targets=entries?.get(source),target=targets?.get(receiver);
      if(!target||target.epoch!==epoch)return null;
      targets.delete(receiver);if(!targets.size)entries.delete(source);if(!entries.size)this.sources.delete(owner);
      return{kind:'native-opus-v1',action,source,epoch,...(action==='failed'&&target.ready===true&&!target.direct&&value.retry==='native-receiver-once'?{retry:'native-receiver-once'}:{})};
    }
    return null;
  }
  drop(socket){
    this.sources.delete(socket);
    for(const [owner,entries]of this.sources){
      for(const [source,targets]of entries){targets.delete(socket);if(!targets.size)entries.delete(source);}
      if(!entries.size)this.sources.delete(owner);
    }
  }
  sdp(value){return typeof value==='string'&&value.length>0&&value.length<=65536;}
}
