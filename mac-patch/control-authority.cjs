const { randomBytes } = require('node:crypto');
const peerId = value => typeof value === 'string' && /^[a-f0-9-]{16,80}$/.test(value);
const token = () => randomBytes(16).toString('hex');
const keys = new Set(['KeyA','KeyB','KeyC','KeyD','KeyE','KeyF','KeyG','KeyH','KeyI','KeyJ','KeyK','KeyL','KeyM','KeyN','KeyO','KeyP','KeyQ','KeyR','KeyS','KeyT','KeyU','KeyV','KeyW','KeyX','KeyY','KeyZ','Digit0','Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','Digit8','Digit9','Space','Enter','Tab','Backspace','Delete','Escape','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','PageUp','PageDown','ShiftLeft','ShiftRight','ControlLeft','ControlRight','AltLeft','AltRight','MetaLeft','MetaRight','Minus','Equal','BracketLeft','BracketRight','Backslash','Semicolon','Quote','Comma','Period','Slash','Backquote','IntlBackslash','F1','F2','F3','F4','F5','F6','F7','F8','F9','F10','F11','F12','Numpad0','Numpad1','Numpad2','Numpad3','Numpad4','Numpad5','Numpad6','Numpad7','Numpad8','Numpad9','NumpadDecimal','NumpadMultiply','NumpadAdd','NumpadSubtract','NumpadDivide','NumpadEnter','NumpadEqual']);
function inputEvent(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Ungültige Eingabe');
  if (value.kind === 'heartbeat') return {kind:'heartbeat'};
  if (value.kind === 'pointer') {
    if (![value.x,value.y].every(v=>typeof v==='number' && Number.isFinite(v) && v>=0 && v<=1) || !['move','down','up'].includes(value.action) || ![0,1,2].includes(value.button)) throw new Error('Ungültige Zeigereingabe');
    return {kind:'pointer',x:value.x,y:value.y,action:value.action,button:value.button};
  }
  if(value.kind==='wheel' && [value.dx,value.dy].every(v=>Number.isFinite(v)&&Math.abs(v)<=100)) return {kind:'wheel',dx:value.dx,dy:value.dy};
  if(value.kind==='key' && keys.has(value.code) && typeof value.down==='boolean') return {kind:'key',code:value.code,down:value.down};
  throw new Error('Nicht unterstützte Eingabe');
}
class ControlAuthority {
  constructor({adapter,confirm,unavailable=()=>{},notify=()=>{},now=()=>performance.now(),random=token}) { Object.assign(this,{adapter,confirm,unavailable,notify,now,random});this.epoch=0;this.share=null;this.grant=null;this.pending=false; }
  setShare(share) {
    this.revoke('Bildschirmfreigabe geändert');
    if(share && (typeof share.id!=='string' || !share.bounds || !['x','y','width','height'].every(k=>Number.isFinite(share.bounds[k])) || share.bounds.width<=0 || share.bounds.height<=0)) throw new Error('Ungültiger Bildschirmbereich');
    this.share=share;
  }
  async request(peer) {
    if(!peerId(peer?.id) || typeof peer.name!=='string' || peer.name.length>60) throw new Error('Ungültiger Teilnehmer');
    if(this.pending || this.grant) return {ok:false,reason:'Eine Steuerungsfreigabe läuft bereits.'};
    if(!this.share) return {ok:false,reason:'Bitte zuerst einen ganzen Bildschirm teilen.'};
    this.pending=true;const epoch=this.epoch,share=this.share;
    try {
      // Ask the person first: a missing system permission must not hide the question.
      const abort=this.abort=new AbortController();
      const allowed=await this.confirm(peer,share,abort.signal);
      // The window is gone: a later stop must not try to close it again.
      if(this.abort===abort)this.abort=null;
      if(!allowed) return {ok:false,reason:'Der Gast hat die Bildschirmkontrolle abgelehnt.'};
      if(epoch!==this.epoch || share!==this.share) return {ok:false,reason:'Freigabe inzwischen beendet.'};
      const available=await this.adapter.available();
      if(epoch!==this.epoch || share!==this.share) return {ok:false,reason:'Freigabe inzwischen beendet.'};
      if(!available.ok){this.unavailable(available);return {ok:false,reason:'Beim Gast fehlt noch die Systemfreigabe: '+available.reason+' Danach bitte erneut anfragen.'};}
      const handle=await this.adapter.start(share.bounds,code=>this.revoke('Systemsteuerung unterbrochen'+(Number.isInteger(code)?' (Code '+code+')':'')));
      if(epoch!==this.epoch || share!==this.share) {handle.stop();return {ok:false,reason:'Freigabe inzwischen beendet.'};}
      const now=this.now();this.grant={held:new Map(),previous:null,previousUntil:0,id:this.random(),peer:peer.id,share:share.id,handle,sequence:0,started:now,lastSeen:now,lease:null,leaseUntil:0,windowAt:now,events:0};
      this.notify({active:true,peer:peer.id,name:peer.name});
      return {ok:true,id:this.grant.id};
    } finally {this.pending=false;}
  }
  lease(peer) {
    this.tick(); const grant=this.grant;if(!grant || grant.peer!==peer)return null;
    // Input already travelling keeps the replaced lease briefly, or a mouse
    // release sent during the swap would be lost and the button stay held.
    grant.previous=grant.lease;grant.previousUntil=grant.leaseUntil;grant.lease=this.random();grant.leaseUntil=this.now()+1500;
    return {id:grant.id,lease:grant.lease};
  }
  receive(peer,packet) {
    this.tick();const g=this.grant;
    if(!g || g.peer!==peer || packet?.id!==g.id || typeof packet.lease!=='string') return false;
    if(!(packet.lease===g.lease && this.now()<g.leaseUntil) && !(packet.lease===g.previous && this.now()<g.previousUntil)) return false;
    if(!Number.isSafeInteger(packet.seq) || packet.seq<=g.sequence || packet.seq>g.sequence+1000) return false;
    let event;try {event=inputEvent(packet.event);}catch{return false;}
    if(this.now()-g.windowAt>=1000){g.windowAt=this.now();g.events=0;}
    if(++g.events>180){this.revoke('Zu viele Steuerungseingaben');return false;}
    g.sequence=packet.seq;g.lastSeen=this.now();this.track(g,event);
    try {if(!g.handle.send(event)){this.revoke('Steuerungspuffer voll');return false;}}catch{this.revoke('Systemsteuerung unterbrochen');return false;}
    return true;
  }
  // A busy page on either side pauses for a second or two. Held keys and buttons
  // are let go after one second without a sign of life; consent itself only ends
  // after six. New input still needs a fresh lease at any time.
  tick() {
    const g=this.grant;if(!g)return;
    const silent=this.now()-g.lastSeen;
    // No time limit (Rafael, 16.12.2026: a cap interrupts the lesson). It ends when the teacher's heartbeats stop,
    // by the student's stop button or emergency hotkey, a locked screen, or the end of the share.
    if(silent>=6000){this.revoke('Steuerungsfreigabe abgelaufen');return;}
    if(silent<1000)return;
    try {
      for(const release of g.held.values())if(!g.handle.send(release)){this.revoke('Steuerungspuffer voll');return;}
      g.held.clear();
      // Keeps the native helper alive; it stops by itself after two silent seconds.
      if(!g.handle.send({kind:'heartbeat'}))this.revoke('Steuerungspuffer voll');
    } catch {this.revoke('Systemsteuerung unterbrochen');}
  }
  track(g,event) {
    if(event.kind==='key'){if(event.down)g.held.set('key:'+event.code,{kind:'key',code:event.code,down:false});else g.held.delete('key:'+event.code);}
    else if(event.kind==='pointer'){
      const key='button:'+event.button;
      if(event.action==='down')g.held.set(key,{kind:'pointer',x:event.x,y:event.y,action:'up',button:event.button});
      else if(event.action==='up')g.held.delete(key);
      else for(const value of g.held.values())if(value.kind==='pointer'){value.x=event.x;value.y=event.y;}
    }
  }
  revoke(reason='Steuerung beendet') {this.epoch++;this.abort?.abort();this.abort=null;const g=this.grant;this.grant=null;if(g){g.handle.stop();this.notify({active:false,peer:g.peer,reason});}}
}
module.exports={ControlAuthority,inputEvent};
