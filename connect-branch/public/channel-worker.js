import {ChannelWorkerCore} from './channel-worker-core.js';
const engine=new ChannelWorkerCore((message,transfer=[])=>self.postMessage(message,transfer));
self.onmessage=({data})=>engine.command(data);
setInterval(()=>engine.command({type:'stats'}),200);
