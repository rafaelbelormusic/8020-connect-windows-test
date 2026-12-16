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
// Consent ends only by an active stop (the student's or the teacher's button, the student's emergency hotkey) or when
// the teacher leaves the call (Rafael, 16.12.2026: „die computersteuerung soll niemals enden … nur, wenn einer der
// beiden sie aktiv beendet“). Everything else only pauses: no input is injected while a reason is set, held keys and
// buttons are let go, and control continues by itself, without a new question, as soon as the reason clears.
const pauseText={lock:'Bildschirm gesperrt',suspend:'Computer im Ruhezustand',share:'kein ganzer Bildschirm geteilt',helper:'Systemsteuerung startet neu'};
class ControlAuthority {
  constructor({adapter,confirm,unavailable=()=>{},notify=()=>{},now=()=>performance.now(),random=token}) { Object.assign(this,{adapter,confirm,unavailable,notify,now,random});this.epoch=0;this.share=null;this.grant=null;this.pending=false;this.blocked=new Set(); }
  setShare(share) {
    if(share && (typeof share.id!=='string' || !share.bounds || !['x','y','width','height'].every(k=>Number.isFinite(share.bounds[k])) || share.bounds.width<=0 || share.bounds.height<=0)) throw new Error('Ungültiger Bildschirmbereich');
    if(share===this.share)return;
    // A question still open belongs to the old screen; given consent stays and follows the new one.
    if(this.pending){this.epoch++;this.abort?.abort();this.abort=null;}
    this.share=share;const g=this.grant;if(!g)return;
    // Bounds are the helper's arguments: a new or missing screen means a new helper (or none for now).
    this.stopHelper(g);g.share=share?.id??null;this.start(g);this.report(g);
  }
  // Locked screen or sleep (Rafael, 16.12.2026: they pause, they do not end).
  block(reason,on) {if(on)this.blocked.add(reason);else this.blocked.delete(reason);const g=this.grant;if(!g)return;if(on)this.stopHelper(g);else this.start(g);this.report(g);}
  pauseReason(g=this.grant) {
    if(!g)return null;
    for(const reason of ['lock','suspend'])if(this.blocked.has(reason))return pauseText[reason];
    return !this.share?pauseText.share:!g.handle?pauseText.helper:null;
  }
  report(g) {const reason=this.pauseReason(g);if(reason===g.reported)return;g.reported=reason;if(this.grant===g)this.notify({active:true,peer:g.peer,name:g.name,paused:reason,reason:reason?'Steuerung pausiert: '+reason+'. Sie geht von selbst weiter.':'Steuerung läuft wieder.'});}
  async request(peer) {
    if(!peerId(peer?.id) || typeof peer.name!=='string' || peer.name.length>60) throw new Error('Ungültiger Teilnehmer');
    // The same teacher after a reload or a rebuilt connection: the consent given still holds, no second question.
    if(this.grant?.peer===peer.id) return {ok:true,id:this.grant.id};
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
      const now=this.now(),g={held:new Map(),previous:null,previousUntil:0,id:this.random(),peer:peer.id,name:peer.name,share:share.id,handle:null,starting:null,retryAt:0,failures:0,sequence:0,started:now,lastSeen:now,lease:null,leaseUntil:0,windowAt:now,events:0,flooded:false,reported:undefined};
      let handle=null;handle=await this.adapter.start(share.bounds,code=>this.helperGone(g,handle,code));
      if(epoch!==this.epoch || share!==this.share || this.blocked.size) {handle.stop();return {ok:false,reason:'Freigabe inzwischen beendet.'};}
      g.handle=handle;g.helperSince=now;this.grant=g;g.reported=null;
      this.notify({active:true,peer:peer.id,name:peer.name,paused:null});
      return {ok:true,id:g.id};
    } finally {this.pending=false;}
  }
  // A helper that ends by itself (crash, lost permission, Windows secure desktop) pauses and is started again.
  helperGone(g,handle,code) {
    if(this.grant!==g||g.handle!==handle)return;g.handle=null;g.held.clear();
    // A helper that keeps dying (permission withdrawn) is retried ever more slowly, at most every ten seconds.
    g.failures=this.now()-g.helperSince<10000?g.failures+1:1;g.retryAt=this.now()+Math.min(10000,1000*2**Math.min(4,g.failures-1));this.report(g);
  }
  stopHelper(g) {const handle=g.handle;g.handle=null;g.held.clear();g.starting=null;handle?.stop();}
  start(g) {
    if(this.grant!==g || g.handle || g.starting || !this.share || this.blocked.size || this.now()<g.retryAt)return;
    const share=this.share,attempt=g.starting=Symbol();let handle=null;
    Promise.resolve().then(()=>this.adapter.start(share.bounds,code=>this.helperGone(g,handle,code))).then(started=>{
      handle=started;
      if(g.starting!==attempt || this.grant!==g || this.share!==share || this.blocked.size){started.stop();return;}
      g.starting=null;g.handle=started;g.helperSince=this.now();g.held.clear();this.report(g);
    },()=>{if(g.starting!==attempt)return;g.starting=null;g.failures++;g.retryAt=this.now()+Math.min(10000,1000*2**Math.min(4,g.failures));this.report(g);});
  }
  lease(peer) {
    this.tick(); const grant=this.grant;if(!grant || grant.peer!==peer)return null;
    // Paused: consent stays, but there is nothing to steer yet. The teacher shows why and waits.
    const paused=this.pauseReason(grant);if(paused)return {id:grant.id,paused};
    // Input already travelling keeps the replaced lease briefly, or a mouse
    // release sent during the swap would be lost and the button stay held.
    grant.previous=grant.lease;grant.previousUntil=grant.leaseUntil;grant.lease=this.random();grant.leaseUntil=this.now()+1500;
    return {id:grant.id,lease:grant.lease};
  }
  receive(peer,packet) {
    this.tick();const g=this.grant;
    if(!g || g.peer!==peer || packet?.id!==g.id || typeof packet.lease!=='string' || !g.handle || this.pauseReason(g)) return false;
    if(!(packet.lease===g.lease && this.now()<g.leaseUntil) && !(packet.lease===g.previous && this.now()<g.previousUntil)) return false;
    if(!Number.isSafeInteger(packet.seq) || packet.seq<=g.sequence || packet.seq>g.sequence+1000) return false;
    let event;try {event=inputEvent(packet.event);}catch{return false;}
    if(this.now()-g.windowAt>=1000){g.windowAt=this.now();g.events=0;g.flooded=false;}
    // Flood: the rest of this second is dropped; a dropped release must not leave anything held, so let go of all.
    if(++g.events>180){g.sequence=packet.seq;if(!g.flooded){g.flooded=true;this.release(g);}return false;}
    g.sequence=packet.seq;g.lastSeen=this.now();this.track(g,event);
    try {if(g.handle.send(event))return true;} catch {}
    // Full buffer or broken pipe: a fresh helper lets go of everything; old actions are not queued.
    this.restartHelper(g);return false;
  }
  release(g) {
    try {for(const release of g.held.values())if(!g.handle.send(release)){this.restartHelper(g);return false;}}catch{this.restartHelper(g);return false;}
    g.held.clear();return true;
  }
  restartHelper(g) {this.stopHelper(g);g.retryAt=this.now()+250;this.report(g);}
  // A silent teacher (busy page, lost link, an hour away) never ends the consent. Held keys and buttons are let go
  // after one second without a sign of life; new input needs a fresh lease, which comes back with the heartbeats.
  tick() {
    const g=this.grant;if(!g)return;
    if(!g.handle){this.start(g);return;}
    if(this.now()-g.lastSeen<1000)return;
    if(!this.release(g))return;
    // Keeps the native helper alive; it stops by itself after two silent seconds.
    try {if(!g.handle.send({kind:'heartbeat'}))this.restartHelper(g);} catch {this.restartHelper(g);}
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
  // The only real end: a stop button, the emergency hotkey, leaving the call or quitting the app.
  revoke(reason='Steuerung beendet') {this.epoch++;this.abort?.abort();this.abort=null;const g=this.grant;this.grant=null;if(g){g.starting=null;g.handle?.stop();g.handle=null;this.notify({active:false,peer:g.peer,reason});}}
}
module.exports={ControlAuthority,inputEvent};
