// One current socket owns room authority. Never replay queued signaling from a
// retired socket; reconnect using the existing access token and fresh peers.
export class SignalingSession {
  constructor({url,token,hello={},onMessage=()=>{},onState=()=>{},onDisconnect=()=>{},onResumeExpired=()=>{},resume=false,onEnded=()=>{},onError=()=>{},socketFactory=url=>new WebSocket(url),schedule=(fn,delay)=>setTimeout(fn,delay),cancel=id=>clearTimeout(id),random=Math.random,handshakeMs=10000,pingEveryMs=5000,pongTimeoutMs=8000}) {
    Object.assign(this,{url,token,hello,onMessage,onState,onDisconnect,onResumeExpired,onEnded,onError,socketFactory,schedule,cancel,random,handshakeMs,pingEveryMs,pongTimeoutMs});
    this.socket=null;this.state='idle';this.authenticated=false;this.stopped=false;this.attempts=0;this.serial=0;
    this.retry=null;this.handshake=null;this.health=null;this.pendingPing=null;this.mediaSession=resume?globalThis.crypto.randomUUID():null;this.resumeWindowMs=0;this.resumeTimer=null;this.preservingMedia=false;
  }
  stateChanged(state){this.state=state;this.onState(state);}
  clearTimers(){for(const key of ['retry','handshake','health']){if(this[key]!==null)this.cancel(this[key]);this[key]=null;}this.pendingPing=null;}
  start(){if(this.socket||this.retry!==null)return;this.stopped=false;this.open();}
  open(){
    if(this.stopped)return;this.clearTimers();this.authenticated=false;this.stateChanged('connecting');
    let socket;
    try{socket=this.socketFactory(this.url);this.socket=socket;}
    catch{this.fail(null,{code:4005,reason:'Verbindungsaufbau fehlgeschlagen'});return;}
    const current=()=>!this.stopped&&this.socket===socket;
    this.handshake=this.schedule(()=>{if(current())this.fail(socket,{code:4005,reason:'Keine Anmeldebestätigung'});},this.handshakeMs);
    socket.onopen=()=>{
      if(!current())return;this.stateChanged('authenticating');
      try{socket.send(JSON.stringify({...this.hello,type:'auth',token:this.token(),...(this.mediaSession?{mediaSession:this.mediaSession}:{})}));}
      catch{this.fail(socket,{code:4005,reason:'Anmeldung nicht gesendet'});}
    };
    socket.onmessage=({data})=>{
      if(!current())return;
      try{
        if(typeof data!=='string'||data.length>131072)throw new Error('Ungültige Servernachricht.');
        const value=JSON.parse(data);
        if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Ungültige Servernachricht.');
        if(!this.authenticated&&!['welcome','waiting','error'].includes(value.type))return;
        if(value.type==='waiting'){
          if(typeof value.self?.id!=='string')throw new Error('Ungültiger Warteraumzugang.');this.cancel(this.handshake);this.handshake=null;this.authenticated=true;this.attempts=0;this.stateChanged('waiting');this.armPing(socket);
        }else if(value.type==='welcome'){
          if(typeof value.self?.id!=='string'||!Array.isArray(value.peers))throw new Error('Ungültige Raumbestätigung.');
          if(this.authenticated)return;
          this.cancel(this.handshake);this.handshake=null;this.authenticated=true;this.attempts=0;this.clearResume();this.resumeWindowMs=this.mediaSession&&Number.isInteger(value.resumeWindowMs)&&value.resumeWindowMs>0&&value.resumeWindowMs<=15000?value.resumeWindowMs:0;this.stateChanged('ready');this.armPing(socket);
        }else if(value.type==='pong'){
          if(this.authenticated&&value.at===this.pendingPing){this.cancel(this.health);this.health=null;this.pendingPing=null;this.armPing(socket);}return;
        }
        this.onMessage(value);
      }catch(error){this.onError(error);}
    };
    socket.onclose=event=>{if(current())this.fail(socket,event);};
    socket.onerror=()=>{if(current())this.fail(socket,{code:4005,reason:'Serververbindung unterbrochen'});};
  }
  armPing(socket){
    if(this.health!==null)this.cancel(this.health);
    this.health=this.schedule(()=>{
      this.health=null;if(this.socket!==socket||!this.authenticated||this.stopped)return;
      this.checkHealth();
    },this.pingEveryMs);
  }
  checkHealth(){
    const socket=this.socket;if(this.stopped||!this.authenticated||!socket)return;
    if(this.pendingPing!==null){
      if(!this.send({type:'ping',at:this.pendingPing})&&this.socket===socket)this.fail(socket,{code:4005,reason:'Serververbindung nicht verfügbar'});
      return;
    }
    if(this.health!==null)this.cancel(this.health);
    const nonce='connect-'+(++this.serial);this.pendingPing=nonce;
    this.health=this.schedule(()=>{this.health=null;if(this.socket===socket&&this.pendingPing===nonce)this.fail(socket,{code:4005,reason:'Server antwortet nicht'});},this.pongTimeoutMs);
    if(!this.send({type:'ping',at:nonce})&&this.socket===socket)this.fail(socket,{code:4005,reason:'Serververbindung nicht verfügbar'});
  }
  clearResume(){if(this.resumeTimer!==null)this.cancel(this.resumeTimer);this.resumeTimer=null;this.preservingMedia=false;}
  fail(socket,event){
    if(this.stopped||this.socket!==socket)return;
    const terminal=[4000,4001,4003,4004,4006].includes(event.code),preserveMedia=!terminal&&(this.preservingMedia||this.authenticated&&this.state==='ready'&&this.resumeWindowMs>0);
    if(preserveMedia&&!this.preservingMedia){this.preservingMedia=true;this.resumeTimer=this.schedule(()=>{this.resumeTimer=null;if(this.stopped||!this.preservingMedia)return;this.preservingMedia=false;this.resumeWindowMs=0;this.mediaSession=globalThis.crypto.randomUUID();try{this.onResumeExpired();}finally{if(this.socket)this.fail(this.socket,{code:4005,reason:'Medienverbindung muss neu bestätigt werden'});}},this.resumeWindowMs);}
    if(terminal)this.clearResume();
    this.socket=null;this.authenticated=false;this.clearTimers();
    try{socket?.close(4005,'Verbindung ersetzt');}catch{}
    if(terminal){
      this.stopped=true;this.stateChanged('ended');try{this.onDisconnect(event);}catch(error){this.onError(error);}finally{this.onEnded(event);}return;
    }
    this.stateChanged('reconnecting');this.onDisconnect({code:event.code,reason:event.reason,preserveMedia});
    const delay=Math.min(15000,500*2**Math.min(5,this.attempts++))+this.random()*250;
    this.retry=this.schedule(()=>{this.retry=null;this.open();},delay);
  }
  send(value){
    const socket=this.socket;if(this.stopped||!this.authenticated||socket?.readyState!==1)return false;
    try{socket.send(JSON.stringify(value));return true;}
    catch{this.fail(socket,{code:4005,reason:'Servernachricht nicht gesendet'});return false;}
  }
  restart(reason='Wiederverbindung angefordert',{preserveMedia=true}={}){if(!this.stopped&&this.socket){if(!preserveMedia){this.clearResume();this.resumeWindowMs=0;if(this.mediaSession)this.mediaSession=globalThis.crypto.randomUUID();}this.fail(this.socket,{code:4005,reason});}}
  online(){if(this.state==='reconnecting'&&!this.stopped){this.clearTimers();this.open();}}
  foreground(){if(this.stopped)return;if(this.state==='reconnecting')this.online();else if(this.state==='ready')this.checkHealth();}
  stop(){this.stopped=true;this.clearResume();this.resumeWindowMs=0;const socket=this.socket;this.socket=null;this.authenticated=false;this.clearTimers();try{socket?.close();}catch{}this.stateChanged('stopped');}
}
