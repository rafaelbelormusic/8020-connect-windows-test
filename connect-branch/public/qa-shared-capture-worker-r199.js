import{ChannelWorkerCore}from'./channel-worker-core.js';
import{SharedCaptureRing}from'./qa-shared-capture-ring-r199.js';
const engine=new ChannelWorkerCore((message,transfer=[])=>self.postMessage(message,transfer));
self.onmessage=({data})=>{
 engine.command(data);
 if(data.type==='source-attach'){
  const source=engine.sources.get(data.source);let ring;
  source.port.onmessage=({data})=>{
   if(data.type==='shared-ring'){if(ring)throw Error('Shared ring already bound');ring=new SharedCaptureRing(data.config);return;}
   if(data.type==='shared-pcm'){
    if(!ring)throw Error('Shared ring not bound');const packet=ring.peek();if(!packet)throw Error('Missing published shared frame');
    // Exactly one slot per ordered notification: draining future slots here
    // would cross still-queued mute/unmute controls and change their ordering.
    try{engine.capture(source,packet);}finally{ring.consume();}return;
   }
   engine.capture(source,data);
  };
 }
};
setInterval(()=>engine.command({type:'stats'}),200);
