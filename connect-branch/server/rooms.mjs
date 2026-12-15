import {validateSessionAudioMode} from '../public/session-audio-mode.js';
import {HostPasswords} from './host-passwords.mjs';
import {RoomPlans} from './room-plans.mjs';
import {Branding} from './branding.mjs';
import {joinRequirementMessage,joinRequirementOptions} from '../public/join-requirements.js';
import {validateGuestStage} from '../public/guest-stage.js';
import {defaultPermissions,validatePermissions,effectivePermissions,validateLockExceptions,controlLockAllows} from '../public/room-policy.js';
import {normalizeRoomName} from '../public/room-name.js';
import { randomBytes, randomUUID, createHmac, timingSafeEqual, scrypt as scryptCallback } from 'node:crypto';
import { promisify } from 'node:util';
import { DatabaseSync } from 'node:sqlite';
const scrypt = promisify(scryptCallback);
// Seats of one room, host included. Shown to a guest who finds the room full (join and admit).
// Seats per room including the host. ROOM_MAX_SEATS (whole number 2–16) changes it for one service, e.g. only on the
// test address to measure more guests; missing or empty keeps 8 exactly as before, anything else keeps 8 and warns.
export function roomSeats(value){if(value===undefined||value==='')return 8;const n=Number(value);if(!/^\d+$/.test(String(value).trim())||!Number.isInteger(n)||n<2||n>16){console.warn('ROOM_MAX_SEATS ungültig (ganze Zahl 2–16), es bleibt 8:',value);return 8;}return n;}
export const ROOM_SEATS=roomSeats(process.env.ROOM_MAX_SEATS),ROOM_FULL=`Der Raum ist voll (höchstens ${ROOM_SEATS-1} Gäste).`;
// Connect Pro switched on: seats of a room without Pro, host included.
export const FREE_SEATS=6;
const equal = (a, b) => a.length === b.length && timingSafeEqual(a, b);

export class Rooms {
  constructor(path = ':memory:', now = Date.now) {
    this.db = new DatabaseSync(path); this.now = now;this.present=null;this.issuedSeats=new Map();
    this.db.exec('CREATE TABLE IF NOT EXISTS config(key TEXT PRIMARY KEY, value TEXT NOT NULL); CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY, salt TEXT NOT NULL, verifier TEXT NOT NULL, expires INTEGER NOT NULL, locked INTEGER NOT NULL DEFAULT 0); CREATE TABLE IF NOT EXISTS members(id TEXT PRIMARY KEY, room TEXT NOT NULL, name TEXT NOT NULL, role TEXT NOT NULL, expires INTEGER NOT NULL, revoked INTEGER NOT NULL DEFAULT 0)');
    // Existing rooms retain password protection. Only an explicitly blank new
    // room opts into invitation-link access without a password.
    if(!this.db.prepare('PRAGMA table_info(rooms)').all().some(column=>column.name==='password_required'))this.db.exec('ALTER TABLE rooms ADD COLUMN password_required INTEGER NOT NULL DEFAULT 1');
    if(!this.db.prepare('PRAGMA table_info(rooms)').all().some(column=>column.name==='permanent'))this.db.exec('ALTER TABLE rooms ADD COLUMN permanent INTEGER NOT NULL DEFAULT 0');
    if(!this.db.prepare('PRAGMA table_info(members)').all().some(column=>column.name==='admitted'))this.db.exec('ALTER TABLE members ADD COLUMN admitted INTEGER NOT NULL DEFAULT 1');
    if(!this.db.prepare('PRAGMA table_info(members)').all().some(column=>column.name==='ended_by_host'))this.db.exec('ALTER TABLE members ADD COLUMN ended_by_host INTEGER NOT NULL DEFAULT 0');
    this.db.prepare('INSERT OR IGNORE INTO config VALUES (?,?)').run('secret', randomBytes(32).toString('hex'));
    this.secret = this.db.prepare('SELECT value FROM config WHERE key=?').get('secret').value;
    this.db.exec('CREATE TABLE IF NOT EXISTS issuance(id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, member TEXT NOT NULL, expires INTEGER NOT NULL)');
    this.db.exec('CREATE TABLE IF NOT EXISTS room_policy(room TEXT PRIMARY KEY, version INTEGER NOT NULL, value TEXT NOT NULL)');
    this.db.exec('CREATE TABLE IF NOT EXISTS room_reservations(id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, room TEXT NOT NULL, expires INTEGER NOT NULL)');
    this.db.exec('CREATE TABLE IF NOT EXISTS room_names(name TEXT PRIMARY KEY COLLATE NOCASE, room TEXT NOT NULL UNIQUE); CREATE TABLE IF NOT EXISTS room_name_aliases(name TEXT PRIMARY KEY COLLATE NOCASE, room TEXT NOT NULL)');
    this.attempts = new Map(); this.pendingIssuance = new Map();this.hostPasswords=new HostPasswords({rooms:this});
    // Connect Pro: 'off' keeps the seats of every room exactly as before; 'shadow' only counts; 'on' applies the plans.
    this.proMode='off';this.roomPlans=new RoomPlans({rooms:this});this.branding=new Branding({rooms:this});
  }
  // Seats including the host. Off, shadow and Pro: ROOM_SEATS (8, the tested mesh size); Free with Pro switched on: host + 5 guests.
  seatLimit(room){return this.proMode==='on'&&this.roomPlans.plan(room)!=='pro'?Math.min(FREE_SEATS,ROOM_SEATS):ROOM_SEATS;}
  seatFullMessage(seats){return seats<ROOM_SEATS?`Der Raum ist voll (höchstens ${seats-1} Gäste). Mehr Plätze mit Connect Pro.`:ROOM_FULL;}
  // Shadow mode: remember that the free limit would have applied, without enforcing it.
  shadowSeat(room,occupied){if(this.proMode==='shadow'&&occupied>=FREE_SEATS&&occupied<ROOM_SEATS&&this.roomPlans.plan(room)!=='pro')this.roomPlans.count('seat-limit');}
  close() { this.db.close(); }
  limit(key) {
    const time = this.now();
    for (const [k, v] of this.attempts) if (v.reset <= time) this.attempts.delete(k);
    const v = this.attempts.get(key) ?? { count: 0, reset: time + 60_000 };
    if (++v.count > 12) throw new Error('Zu viele Versuche. Bitte eine Minute warten.');
    this.attempts.set(key, v);
  }
  issuanceError(status,message){return Object.assign(new Error(message),{status});}
  tokenFor(id){return id+'.'+createHmac('sha256',this.secret).update(id).digest('base64url');}
  receiptResult(receipt){
    const row=this.db.prepare('SELECT * FROM issuance WHERE id=?').get(receipt.id);if(!row)return null;
    if(!equal(Buffer.from(row.fingerprint),Buffer.from(receipt.fingerprint)))throw this.issuanceError(409,'Diese Anfrage-ID gehört zu anderen Eingaben.');
    const member=this.authenticate(this.tokenFor(row.member));
    if(row.expires<=this.now()||!member)throw this.issuanceError(410,'Dieser Zugangsversuch ist abgelaufen oder wurde beendet. Bitte neu beginnen.');
    return{room:member.room,...this.roomNameResult(member.room),...(member.role==='host'&&(!this.hostPasswords.restricted(member.id)||receipt.action==='owner')?{ownerKey:this.ownerKey(member.room)}:{}),id:member.id,token:this.tokenFor(member.id),role:member.role,expires:member.expires,...(this.hostPasswords.restricted(member.id)?{hostAccess:'password'}:{}),...(member.admitted===0?{waiting:true}:{})};
  }
  async issue(action,input,key){
    if(!['create','join','owner','enter','host-password'].includes(action))throw this.issuanceError(400,'Ungültige Raumaktion.');
    input={...input,password:input.password===undefined?'':input.password};
    if(input.requestId===undefined)return action==='host-password'?this.hostPasswords.login(input,key):action==='enter'?this.enter(input,key):action==='create'?this.create(input.password,input.name,key,null,input.roomName):action==='owner'?this.openOwned(input,key):this.join(input.room,input.password,input.name,key,null,input.waiting===true,input.selectedDevices);
    if(typeof input.requestId!=='string'||! /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.requestId))throw this.issuanceError(400,'Ungültige Anfrage-ID.');
    this.validate(input.password,input.name);
    const receipt={action,id:input.requestId.toLowerCase(),fingerprint:createHmac('sha256',this.secret).update(JSON.stringify([action,input.room??null,input.name,input.password,...(input.roomName?[normalizeRoomName(input.roomName)]:[]),...(action==='owner'?[input.ownerKey]:[]),...(action==='host-password'?[input.hostPassword]:[])])).digest('hex')};
    const replay=this.receiptResult(receipt);if(replay)return replay;
    const pending=this.pendingIssuance.get(receipt.id);
    if(pending){if(pending.fingerprint!==receipt.fingerprint)throw this.issuanceError(409,'Diese Anfrage-ID gehört zu anderen Eingaben.');return pending.promise;}
    const promise=action==='host-password'?this.hostPasswords.login(input,key,receipt):action==='enter'?this.enter(input,key,receipt):action==='create'?this.create(input.password,input.name,key,receipt,input.roomName):action==='owner'?this.openOwned(input,key,receipt):this.join(input.room,input.password,input.name,key,receipt,input.waiting===true,input.selectedDevices);
    this.pendingIssuance.set(receipt.id,{fingerprint:receipt.fingerprint,promise});
    try{return await promise;}finally{this.pendingIssuance.delete(receipt.id);}
  }
  commitAccess(receipt,issue){
    this.db.exec('BEGIN IMMEDIATE');
    try{
      const result=(receipt&&this.receiptResult(receipt))||issue();this.hostPasswords?.reserve(result);
      if(receipt)this.db.prepare('INSERT OR IGNORE INTO issuance VALUES (?,?,?,?)').run(receipt.id,receipt.fingerprint,result.id,this.now()+15*60000);
      this.db.exec('COMMIT');return result;
    }catch(error){this.db.exec('ROLLBACK');throw error;}
  }
  targetInfo(value){const target=this.target(value),row=target&&this.db.prepare('SELECT password_required,expires,permanent FROM rooms WHERE id=?').get(target.room);const requirements=target?Object.fromEntries(Object.keys(joinRequirementOptions).map(key=>[key,this.policy(target.room)[key]===true])):{};const hostAccess=this.hostPasswords.info(target?.room),branding=row?this.branding.forRoom(target.room):null;return {...(hostAccess.configured?{hostAccess}:{}),...(branding?{branding}:{}),...(row&&Object.values(requirements).some(Boolean)?{joinRequirements:requirements}:{}),exists:!!row&&(row.permanent===1||row.expires>this.now()),passwordRequired:!!row&&row.password_required===1,...(row?.permanent===1?{permanent:true}:{})};}
  target(value){const direct=this.db.prepare('SELECT id FROM rooms WHERE id=?').get(value);return direct?{room:direct.id}:this.resolveRoomName(value);}
  async enter(input,key,receipt=null){
    const target=String(input.room??'').trim().toLowerCase();
    if(!target)return this.create(input.password,input.name,key,receipt);
    const fixed=/^[a-f0-9]{24}$/.test(target);if(!fixed)normalizeRoomName(target);
    if(this.target(target))return this.join(target,input.password,input.name,key,receipt,input.waiting===true,input.selectedDevices);
    try{return await this.create(input.password,input.name,key,receipt,fixed?undefined:target,fixed?target:undefined);}
    catch(error){if(error.status===409&&this.target(target))return this.join(target,input.password,input.name,key,receipt,input.waiting===true,input.selectedDevices);throw error;}
  }
  resolveRoomName(name){return this.db.prepare('SELECT room FROM room_names WHERE name=? UNION ALL SELECT room FROM room_name_aliases WHERE name=? LIMIT 1').get(name,name);}
  rename(token,input){return this.commitAccess(null,()=>{
    const host=this.host(token),slug=normalizeRoomName(input.name),current=this.roomNameResult(host.room).slug??null;
    if(slug===current)return {room:host.room,slug};
    if(input.previous!==current)throw this.issuanceError(409,'Der Raumname wurde inzwischen geändert. Bitte die aktuelle Anzeige prüfen.');
    const reserved=this.resolveRoomName(slug);if(reserved&&reserved.room!==host.room)throw this.issuanceError(409,'Dieser Raumname ist bereits vergeben. Bitte einen anderen Namen wählen.');
    if(current)this.db.prepare('INSERT OR IGNORE INTO room_name_aliases(name,room) VALUES (?,?)').run(current,host.room);
    this.db.prepare('DELETE FROM room_name_aliases WHERE name=? AND room=?').run(slug,host.room);
    this.db.prepare('INSERT INTO room_names(name,room) VALUES (?,?) ON CONFLICT(room) DO UPDATE SET name=excluded.name').run(slug,host.room);
    return {room:host.room,slug};
  });}
  makePermanent(token){const host=this.host(token);this.db.prepare('UPDATE rooms SET permanent=1 WHERE id=?').run(host.room);return {room:host.room,...this.roomNameResult(host.room)};}
  roomNameResult(id){const permanent=this.db.prepare('SELECT permanent FROM rooms WHERE id=?').get(id)?.permanent===1;const row=this.db.prepare('SELECT name FROM room_names WHERE room=?').get(id);return {...(row?{slug:row.name}:{}),...(permanent?{permanent:true}:{})};}
  async create(password, name, key, receipt=null, roomName, roomId) {
    if(password===undefined)password='';
    this.limit(key); this.validate(password, name);
    const slug=normalizeRoomName(roomName,{optional:true});
    if(roomId!==undefined&&!/^[a-f0-9]{24}$/.test(roomId))throw this.issuanceError(400,'Ungültige Raum-ID.');
    const id = roomId??randomBytes(12).toString('hex'), salt = randomBytes(16).toString('hex');
    const passwordRequired=password.length>0;
    const verifier = passwordRequired?(await scrypt(password, salt, 32)).toString('hex'):'';
    return this.commitAccess(receipt,()=>{
      if(this.db.prepare('SELECT id FROM rooms WHERE id=?').get(id))throw this.issuanceError(409,'Diese Raum-ID ist bereits vergeben.');
      if(slug&&this.resolveRoomName(slug))throw this.issuanceError(409,'Dieser Raumname ist bereits vergeben. Bitte einen anderen Namen wählen.');
      this.db.prepare('INSERT INTO rooms(id,salt,verifier,expires,password_required) VALUES (?,?,?,?,?)').run(id, salt, verifier, this.now() + 24 * 3600_000,passwordRequired?1:0);
      if(slug)this.db.prepare('INSERT INTO room_names(name,room) VALUES (?,?)').run(slug,id);
      return { room: id, ownerKey:this.ownerKey(id), ...(slug?{slug}:{}), ...this.member(id, name, 'host') };
    });
  }
  ownerKey(id){return createHmac('sha256',this.secret).update('permanent-room-owner:'+id).digest('base64url');}
  verifiedOwner(input){const target=typeof input.room==='string'&&this.target(input.room.trim().toLowerCase());if(!target||typeof input.ownerKey!=='string'||input.ownerKey.length!==43||!equal(Buffer.from(input.ownerKey),Buffer.from(this.ownerKey(target.room))))throw this.issuanceError(403,'Gastgeberzugang ungültig.');return target.room;}
  bookmarkResult(room,owned=false){return {room,...this.roomNameResult(room),favorite:true,role:owned?'host':'guest',...(owned?{ownerKey:this.ownerKey(room)}:{})};}
  async bookmark(input,key){
    this.limit('bookmark:'+key);const target=String(input.room??'').trim().toLowerCase(),fixed=/^[a-f0-9]{24}$/.test(target);if(!fixed)normalizeRoomName(target);
    if(typeof input.requestId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.requestId))throw this.issuanceError(400,'Ungültige Anfrage-ID.');
    const password=input.password??'';this.validate(password,'Favorit');const id=input.requestId.toLowerCase(),fingerprint=createHmac('sha256',this.secret).update(JSON.stringify([target,password])).digest('hex');
    const replay=()=>{const receipt=this.db.prepare('SELECT * FROM room_reservations WHERE id=?').get(id);if(!receipt)return null;if(!equal(Buffer.from(receipt.fingerprint),Buffer.from(fingerprint)))throw this.issuanceError(409,'Diese Anfrage-ID gehört zu anderen Eingaben.');if(receipt.expires<=this.now())throw this.issuanceError(410,'Speicherversuch abgelaufen. Bitte neu beginnen.');return this.bookmarkResult(receipt.room,true);};
    const previous=replay();if(previous)return previous;
    const known=this.target(target);if(known){if(input.ownerKey!==undefined){this.verifiedOwner({...input,room:target});this.db.prepare('UPDATE rooms SET permanent=1 WHERE id=?').run(known.room);return this.bookmarkResult(known.room,true);}return this.bookmarkResult(known.room);}
    const room=fixed?target:randomBytes(12).toString('hex'),salt=randomBytes(16).toString('hex'),verifier=password?(await scrypt(password,salt,32)).toString('hex'):'';
    return this.commitAccess(null,()=>{const retried=replay();if(retried)return retried;const raced=this.target(target);if(raced)return this.bookmarkResult(raced.room);this.db.prepare('INSERT INTO rooms(id,salt,verifier,expires,password_required,permanent) VALUES (?,?,?,?,?,1)').run(room,salt,verifier,this.now()+24*3600_000,password?1:0);if(!fixed)this.db.prepare('INSERT INTO room_names(name,room) VALUES (?,?)').run(target,room);this.db.prepare('INSERT INTO room_reservations VALUES (?,?,?,?)').run(id,fingerprint,room,this.now()+24*3600_000);return this.bookmarkResult(room,true);});
  }
  waits(room,fallback=true){return this.policy(room).waitingRoom??fallback;}
  ownedSettings(input,defaultWaiting=true){const room=this.verifiedOwner(input);if(input.action!==undefined&&!['get','save'].includes(input.action))throw this.issuanceError(400,'Ungültige Einstellungsaktion.');const result=input.action==='save'?this.changeRoomPolicy(room,input):{room,policy:this.policy(room)};return {...result,...this.roomNameResult(room),locked:this.db.prepare('SELECT locked FROM rooms WHERE id=?').get(room).locked===1,policy:{...result.policy,waitingRoom:result.policy.waitingRoom??defaultWaiting}};}
  async openOwned(input,key,receipt=null){
    this.limit(key);this.validate('',input.name);const target=String(input.room??'').trim().toLowerCase(),named=this.target(target);
    if(typeof input.ownerKey!=='string'||input.ownerKey.length!==43||!named||!equal(Buffer.from(input.ownerKey),Buffer.from(this.ownerKey(named.room))))throw this.issuanceError(403,'Gastgeberzugang ungültig. Bitte den privaten Gastgeberlink verwenden.');
    return this.commitAccess(receipt,()=>{
      this.db.prepare("UPDATE members SET revoked=1 WHERE id IN (SELECT member FROM host_access_sessions WHERE room=? AND kind='password')").run(named.room);
      const room=this.db.prepare('SELECT * FROM rooms WHERE id=?').get(named.room);
      this.requireJoinDevices(named.room,input.selectedDevices);
      const host=this.db.prepare("SELECT * FROM members WHERE room=? AND role='host' AND revoked=0 AND expires>? ORDER BY expires DESC LIMIT 1").get(named.room,this.now());
      if((room.permanent===1||room.expires>this.now())&&host)return {room:named.room,...this.roomNameResult(named.room),ownerKey:input.ownerKey,id:host.id,token:this.tokenFor(host.id),role:'host',expires:host.expires};
      this.db.prepare(room.permanent===1?"UPDATE members SET revoked=1 WHERE room=? AND role='host'":'UPDATE members SET revoked=1 WHERE room=?').run(named.room);
      this.db.prepare('UPDATE rooms SET expires=?,locked=0 WHERE id=?').run(this.now()+24*3600_000,named.room);
      this.retireGuestStage(named.room);
      return {room:named.room,...this.roomNameResult(named.room),ownerKey:input.ownerKey,...this.member(named.room,input.name,'host')};
    });
  }
  validate(password, name) {
    if (typeof password !== 'string') throw new Error('Ungültiges Raumpasswort.');
    if (typeof name !== 'string' || name.trim().length < 1 || name.length > 60) throw new Error('Bitte einen Namen mit höchstens 60 Zeichen eingeben.');
  }
  async join(id, password, name, key, receipt=null, waiting=false, selectedDevices) {
    if(password===undefined)password='';
    this.limit(key); this.validate(password, name);
    if(typeof id!=='string'||id.length>128)throw new Error('Raum oder Passwort ungültig.');
    id=id.trim().toLowerCase();
    if(!this.db.prepare('SELECT id FROM rooms WHERE id=?').get(id)){const slug=normalizeRoomName(id);id=this.resolveRoomName(slug)?.room??'';}
    const room = this.db.prepare('SELECT * FROM rooms WHERE id=?').get(id);
    const actual = room?.password_required===0?null:await scrypt(password, room?.salt ?? 'dummy-salt', 32);
    if (!room || (room.password_required!==0&&!equal(actual, Buffer.from(room.verifier, 'hex'))) || room.permanent!==1&&room.expires <= this.now()) throw new Error('Raum oder Passwort ungültig.');
    return this.commitAccess(receipt,()=>{
    const current=this.db.prepare('SELECT * FROM rooms WHERE id=?').get(id);
    if(!current||current.permanent!==1&&current.expires<=this.now())throw new Error('Raum oder Passwort ungültig.');
    if (current.locked) throw new Error('Der Raum ist gesperrt.');
    this.requireJoinDevices(id,selectedDevices);
    waiting=this.waits(id,waiting);
    const count = waiting?this.db.prepare('SELECT COUNT(*) AS count FROM members WHERE room=? AND revoked=0 AND expires>? AND admitted=0').get(id, this.now()).count:this.occupiedSeats(id);
    if(waiting&&count>=32)throw new Error('Der Warteraum ist voll. Bitte später erneut versuchen.');
    if(!waiting)this.shadowSeat(id,count);
    const seats=this.seatLimit(id);
    if (!waiting&&count >= seats) throw new Error(this.seatFullMessage(seats));
    return { room: id, ...this.roomNameResult(id),...(waiting?{waiting:true}:{}), ...this.member(id, name, 'guest',waiting?0:1) };
    });
  }
  // Seats in use. With a presence predicate (set by the signaling server) a
  // closed tab or crashed guest no longer holds a seat for twelve hours; a seat
  // issued directly keeps counting for 30 s so its page can connect. Without a
  // predicate every valid admitted access counts, as before.
  occupiedSeats(room){
    const now=this.now(),rows=this.db.prepare('SELECT id FROM members WHERE room=? AND revoked=0 AND expires>? AND admitted=1').all(room,now);
    if(typeof this.present!=='function')return rows.length;
    for(const[id,until]of this.issuedSeats)if(until<=now)this.issuedSeats.delete(id);
    return rows.filter(row=>this.issuedSeats.has(row.id)||this.present(row.id)).length;
  }
  member(room, name, role, admitted=1) {
    const id = randomUUID(), expires = this.now() + 12 * 3600_000;
    if(admitted===1)this.issuedSeats.set(id,this.now()+30_000);
    this.db.prepare('INSERT INTO members(id,room,name,role,expires,admitted) VALUES (?,?,?,?,?,?)').run(id, room, name.trim(), role, expires,admitted);
    const signature = createHmac('sha256', this.secret).update(id).digest('base64url');
    return { id, token: id + '.' + signature, role, expires };
  }
  credential(token) {
    if (typeof token !== 'string' || token.length > 200) return null;
    const [id, sig, extra] = token.split('.'); if (!id || !sig || extra) return null;
    const expected = createHmac('sha256', this.secret).update(id).digest('base64url');
    if (!equal(Buffer.from(sig), Buffer.from(expected))) return null;
    return this.db.prepare('SELECT * FROM members WHERE id=? AND expires>?').get(id, this.now())??null;
  }
  authenticate(token) {
    const member=this.credential(token);if(!member||member.revoked||!this.hostPasswords.allowed(member.id))return null;
    const room = this.db.prepare('SELECT expires,permanent FROM rooms WHERE id=?').get(member.room);
    return room&&(room.permanent===1||room.expires>this.now()) ? member : null;
  }
  endedByHost(token){const member=this.credential(token);return member?.role==='guest'&&member.revoked===1&&member.ended_by_host===1;}
  requireJoinDevices(room,selected){const message=joinRequirementMessage(this.policy(room),selected);if(message)throw this.issuanceError(400,message);}
  policy(room){const row=this.db.prepare('SELECT * FROM room_policy WHERE room=?').get(room);return row?{...JSON.parse(row.value),version:row.version}:{version:0,permissions:{...defaultPermissions},participants:{}};}
  changePolicy(token,input){
    const host=this.host(token);return this.changeRoomPolicy(host.room,input);
  }
  changeAudioMode(token,input){
    const member=this.authenticate(token);if(!member||member.admitted!==1)throw this.issuanceError(403,'Audiomodus ist nicht freigegeben.');
    return this.commitAccess(null,()=>{const state=this.policy(member.room);if(input.version!==state.version)throw this.issuanceError(409,'Raumeinstellungen wurden inzwischen geändert. Bitte neu laden.');
      if(member.role!=='host'&&(input.target!==member.id||!controlLockAllows(state,'audioMode')||!this.permits(member,'audioMode')))throw this.issuanceError(403,'Audiomodus ist nicht freigegeben.');
      const target=this.db.prepare('SELECT id FROM members WHERE id=? AND room=? AND admitted=1 AND revoked=0 AND expires>?').get(input.target,member.room,this.now());if(!target)throw this.issuanceError(403,'Teilnehmer ist nicht freigegeben.');
      let mode;try{mode=validateSessionAudioMode(input.mode);}catch{throw this.issuanceError(400,'Ungültiger Audiomodus.');}state.audioOverrides={...state.audioOverrides,[target.id]:mode};const {version,...value}=state;
      this.db.prepare('INSERT INTO room_policy(room,version,value) VALUES (?,?,?) ON CONFLICT(room) DO UPDATE SET version=excluded.version,value=excluded.value').run(member.room,version+1,JSON.stringify(value));return{room:member.room,policy:{...value,version:version+1}};
    });
  }
  changeRoomPolicy(room,input){
    const host={room};return this.commitAccess(null,()=>{const state=this.policy(host.room);if(input.version!==state.version)throw this.issuanceError(409,'Raumeinstellungen wurden inzwischen geändert. Bitte neu laden.');
      if(input.roomLocked!==undefined){if(typeof input.roomLocked!=='boolean')throw this.issuanceError(400,'Ungültige Raumsperre.');this.db.prepare('UPDATE rooms SET locked=? WHERE id=?').run(input.roomLocked?1:0,room);}
      if(input.stage!==undefined){const stage=validateGuestStage(input.stage);for(const source of stage.sources)if(!this.db.prepare('SELECT id FROM members WHERE id=? AND room=? AND revoked=0 AND admitted=1 AND expires>?').get(source.member,room,this.now()))throw this.issuanceError(403,'Videoquelle gehört nicht zu einem aktiven Teilnehmer dieses Raums.');state.stage=stage;}
      if(input.audioMode!==undefined){try{state.audioMode=validateSessionAudioMode(input.audioMode);state.audioOverrides={};}catch{throw this.issuanceError(400,'Ungültiger Raum-Audiomodus.');}}
      if(input.lockExceptions!==undefined){try{state.lockExceptions=validateLockExceptions(input.lockExceptions);}catch{throw this.issuanceError(400,'Ungültige Sperrausnahmen.');}}
      if(input.controlsLocked!==undefined){if(typeof input.controlsLocked!=='boolean')throw this.issuanceError(400,'Ungültige Bediensperre.');state.controlsLocked=input.controlsLocked;}
      if(input.chatReadOnly!==undefined){if(typeof input.chatReadOnly!=='boolean')throw this.issuanceError(400,'Ungültige Chatsperre.');state.chatReadOnly=input.chatReadOnly;}
      if(input.mobileMultiCamera!==undefined){if(typeof input.mobileMultiCamera!=='boolean')throw this.issuanceError(400,'Ungültige mobile Kamerafreigabe.');state.mobileMultiCamera=input.mobileMultiCamera;}
      const priorityBefore=state.audioPriority===true;
      // Blitz turns the auto-leveler off and restores the earlier choice afterwards; a manual choice during Blitz wins.
      if(input.autoLeveler!==undefined){if(typeof input.autoLeveler!=='boolean')throw this.issuanceError(400,'Ungültiger Auto-Leveler-Status.');state.autoLeveler=input.autoLeveler;if(priorityBefore)delete state.autoLevelerBeforePriority;}
      if(input.audioPriority!==undefined){if(typeof input.audioPriority!=='boolean')throw this.issuanceError(400,'Ungültiger Audio-Vorrangmodus.');
        if(input.audioPriority&&!priorityBefore){state.autoLevelerBeforePriority=state.autoLeveler!==false;state.autoLeveler=false;}
        else if(!input.audioPriority&&priorityBefore){if(typeof state.autoLevelerBeforePriority==='boolean')state.autoLeveler=state.autoLevelerBeforePriority;delete state.autoLevelerBeforePriority;}
        state.audioPriority=input.audioPriority;}
      if(input.multipleCrowns!==undefined){if(typeof input.multipleCrowns!=='boolean')throw this.issuanceError(400,'Ungültige Kroneneinstellung.');state.multipleCrowns=input.multipleCrowns;}
      for(const key of Object.keys(joinRequirementOptions))if(input[key]!==undefined){if(typeof input[key]!=='boolean')throw this.issuanceError(400,'Ungültige Beitrittsvoraussetzung.');state[key]=input[key];}
      if(input.waitingRoom!==undefined){if(typeof input.waitingRoom!=='boolean')throw this.issuanceError(400,'Ungültige Warteraumeinstellung.');state.waitingRoom=input.waitingRoom;}
      if(input.participant!==undefined){const member=this.db.prepare("SELECT id FROM members WHERE id=? AND room=? AND role='guest' AND revoked=0 AND expires>?").get(input.participant,host.room,this.now());if(!member)throw this.issuanceError(403,'Teilnehmer gehört nicht zu diesem Raum.');if(typeof input.locked!=='boolean')throw this.issuanceError(400,'Ungültige Teilnehmersperre.');state.participants[member.id]={locked:input.locked,permissions:validatePermissions(input.permissions??{})};}
      else state.permissions={...state.permissions,...validatePermissions(input.permissions??{})};
      const currentGuest=this.db.prepare("SELECT id FROM members WHERE id=? AND room=? AND role='guest' AND revoked=0 AND expires>?");for(const id of Object.keys(state.participants))if(!currentGuest.get(id,host.room,this.now()))delete state.participants[id];
      const {version,...value}=state;this.db.prepare('INSERT INTO room_policy(room,version,value) VALUES (?,?,?) ON CONFLICT(room) DO UPDATE SET version=excluded.version,value=excluded.value').run(host.room,version+1,JSON.stringify(value));return {room:host.room,policy:{...value,version:version+1}};});
  }
  retireGuestStage(room){
    const state=this.policy(room);if(!state.stage?.locked&&!state.stage?.sources?.length)return;
    const {version,...value}=state;value.stage={locked:false,sources:[]};
    this.db.prepare('UPDATE room_policy SET version=?,value=? WHERE room=?').run(version+1,JSON.stringify(value),room);
  }
  // Host chat lock (Rafael 06.12.2026): guests keep reading the chat but cannot write.
  chatWritable(member){return member?.role==='host'||this.policy(member.room).chatReadOnly!==true;}
  permits(member,feature){return effectivePermissions(this.policy(member.room),member)[feature]===true;}
  host(token){const host=this.authenticate(token);if(!host||host.role!=='host'||host.admitted!==1||!this.hostPasswords.ready(host.id))throw this.issuanceError(403,'Nur der aktuelle Gastgeber darf diese Aktion ausführen.');return host;}
  admit(token,{id,all=false}={}){
    const host=this.host(token);if(!all&&typeof id!=='string')throw this.issuanceError(400,'Bitte einen wartenden Teilnehmer wählen.');
    return this.commitAccess(null,()=>{
      const admitted=[],seats=this.seatLimit(host.room);let available=seats-this.occupiedSeats(host.room);
      const waiting=this.db.prepare('SELECT id FROM members WHERE room=? AND revoked=0 AND expires>? AND admitted=0 ORDER BY rowid').all(host.room,this.now()).filter(member=>all||member.id===id);
      for(const member of waiting){if(available<=0)break;this.shadowSeat(host.room,seats-available);this.db.prepare('UPDATE members SET admitted=1 WHERE id=? AND room=? AND admitted=0').run(member.id,host.room);admitted.push(member.id);available--;}
      if(waiting.length&&!admitted.length)throw this.issuanceError(409,this.seatFullMessage(seats));
      return {room:host.room,admitted};
    });
  }
  roomExpires(id){const room=this.db.prepare('SELECT expires,permanent FROM rooms WHERE id=?').get(id);return room?.permanent===1?this.now()+24*3600_000:room?.expires;}
  leave(token) {
    const member=this.credential(token);if(!member)throw this.issuanceError(401,'Zugang ungültig oder abgelaufen.');
    if(member.role!=='guest'&&!this.hostPasswords.restricted(member.id))throw this.issuanceError(403,'Nur ein Gastzugang kann so freigegeben werden.');
    this.db.prepare('UPDATE members SET revoked=1 WHERE id=? AND room=?').run(member.id,member.room);return member;
  }
  end(token) {
    const host=this.credential(token);if(!host)throw this.issuanceError(401,'Zugang ungültig oder abgelaufen.');
    if(this.hostPasswords.restricted(host.id)&&!this.hostPasswords.allowed(host.id)&&!host.revoked)throw this.issuanceError(401,'Gastgeberzugang abgelaufen.');
    if(host.role!=='host'||host.revoked&&!this.db.prepare('SELECT id FROM rooms WHERE id=? AND expires<=?').get(host.room,this.now()))throw this.issuanceError(403,'Nur der Gastgeber darf den Raum beenden.');
    return this.commitAccess(null,()=>{
      this.db.prepare('UPDATE rooms SET expires=MIN(expires,?) WHERE id=?').run(this.now(),host.room);this.db.prepare('UPDATE members SET revoked=1,ended_by_host=1 WHERE room=? AND revoked=0').run(host.room);this.retireGuestStage(host.room);return host;
    });
  }
  lock(host, locked) {
    if (host.role !== 'host') throw new Error('Nur der Gastgeber darf den Raum sperren.');
    this.db.prepare('UPDATE rooms SET locked=? WHERE id=?').run(locked ? 1 : 0, host.room);
  }
  revoke(host, id) {
    if (host.role !== 'host' || host.id === id) throw new Error('Aktion nicht erlaubt.');
    return this.db.prepare('UPDATE members SET revoked=1 WHERE id=? AND room=? AND role!=?').run(id, host.room, 'host').changes > 0;
  }
}
