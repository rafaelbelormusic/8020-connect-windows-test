export function captureEnded(){return Object.assign(new Error('Raumzugang ist noch nicht bestätigt oder wurde beendet.'),{code:'MEDIA_SCOPE_ENDED'});}
export function closeMediaTasks(tasks,{milliseconds=3000,schedule=(fn,delay)=>setTimeout(fn,delay),cancel=id=>clearTimeout(id)}={}){
  return Promise.all(tasks.map(task=>new Promise(resolve=>{
    let settled=false;const finish=result=>{if(settled)return;settled=true;cancel(timer);resolve(result);};
    const timer=schedule(()=>finish({status:'rejected',reason:new Error('Freigabe hat nicht rechtzeitig geantwortet.')}),milliseconds);
    Promise.resolve(task).then(value=>finish({status:'fulfilled',value}),reason=>finish({status:'rejected',reason}));
  })));
}
// Own local input streams and synchronous generator/graph cleanup only. A room
// reconnect keeps this scope; terminal access loss invalidates every ticket.
export class MediaScope {
  constructor(){this.active=false;this.epoch=0;this.access=null;this.owners=new Set();}
  authorize(access){if(this.active&&this.access===access)return;this.end();this.access=access;this.active=true;}
  ticket(){if(!this.active)throw captureEnded();return this.epoch;}
  current(ticket){return this.active&&ticket===this.epoch;}
  assert(ticket){if(!this.current(ticket))throw captureEnded();}
  own(stream,cleanup=()=>{},ticket=this.epoch){
    const raw=stream.getTracks(),tracks=new Set(raw),cleanups=[cleanup],errors=[];let disposed=false;
    const owner={stream,ticket,tracks,observe:stream=>{for(const track of tracks)if(track.readyState==='ended')tracks.delete(track);for(const track of stream.getTracks())tracks.add(track);},addCleanup:fn=>cleanups.push(fn),dispose:()=>{
      if(disposed)return errors;disposed=true;this.owners.delete(owner);
      for(const track of raw)try{track.stop();}catch(error){errors.push(error);}
      for(const fn of [...cleanups].reverse())try{fn();}catch(error){errors.push(error);}
      return errors;
    }};
    if(!this.current(ticket)){owner.dispose();throw captureEnded();}
    this.owners.add(owner);return owner;
  }
  end(){
    this.active=false;this.epoch++;const owners=[...this.owners],tracks=new Set(owners.flatMap(owner=>[...owner.tracks]));
    const errors=owners.flatMap(owner=>owner.dispose());
    return {streams:owners.length,tracks:tracks.size,liveTracks:[...tracks].filter(track=>track.readyState!=='ended').length,errors};
  }
}
