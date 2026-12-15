import {normalizeRoomName} from '../public/room-name.js';
import {randomBytes,createHmac,createCipheriv,createDecipheriv,timingSafeEqual,scrypt as callback} from 'node:crypto';
import {promisify} from 'node:util';
const scrypt=promisify(callback),same=(a,b)=>a.length===b.length&&timingSafeEqual(a,b);
const requestId=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

// Password hosts receive a session capability, never permanent room ownership.
// Live occupancy is supplied by the actual signaling server; pending host
// claims are also persisted so concurrent logins cannot both acquire the room.
export class HostPasswords {
 constructor({rooms,occupied=()=>false}){
  this.rooms=rooms;this.db=rooms.db;this.occupied=occupied;
  this.db.exec('CREATE TABLE IF NOT EXISTS host_passwords(room TEXT PRIMARY KEY,salt TEXT NOT NULL,verifier TEXT NOT NULL,version INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS host_password_changes(id TEXT PRIMARY KEY,room TEXT NOT NULL,fingerprint TEXT NOT NULL,expires INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS host_access_sessions(member TEXT PRIMARY KEY,room TEXT NOT NULL,kind TEXT NOT NULL,claim_until INTEGER NOT NULL,connected INTEGER NOT NULL DEFAULT 0)');
  if(!this.db.prepare('PRAGMA table_info(host_passwords)').all().some(column=>column.name==='display_secret'))this.db.exec("ALTER TABLE host_passwords ADD COLUMN display_secret TEXT NOT NULL DEFAULT ''");
  // Give an interrupted signaling service the same bounded resume opportunity.
  this.db.prepare('UPDATE host_access_sessions SET connected=2,claim_until=? WHERE connected IN (1,2)').run(rooms.now()+15000);
 }
 restricted(id){return this.db.prepare('SELECT kind FROM host_access_sessions WHERE member=?').get(id)?.kind==='password';}
 allowed(id){const row=this.db.prepare('SELECT * FROM host_access_sessions WHERE member=?').get(id);return !row||row.kind!=='password'||[1,2].includes(row.connected)||row.claim_until>this.rooms.now();}
 ready(id){const row=this.db.prepare('SELECT kind,connected FROM host_access_sessions WHERE member=?').get(id);return !row||row.kind!=='password'||[1,2].includes(row.connected);}
 reserve(result){if(result?.role!=='host'||!result.token)return;this.db.prepare("INSERT INTO host_access_sessions(member,room,kind,claim_until,connected) VALUES (?,?,'owner',?,0) ON CONFLICT(member) DO UPDATE SET claim_until=excluded.claim_until").run(result.id,result.room,this.rooms.now()+30000);}
 connected(member){if(member.role!=='host')return;if(!this.allowed(member.id))throw this.rooms.issuanceError(401,'Gastgeberzugang abgelaufen. Bitte neu öffnen.');this.db.prepare("INSERT INTO host_access_sessions(member,room,kind,claim_until,connected) VALUES (?,?,'owner',0,1) ON CONFLICT(member) DO UPDATE SET connected=1,claim_until=0").run(member.id,member.room);}
 disconnected(id,{replacement=false,recoverable=false}={}){if(replacement)return;const restricted=this.restricted(id);this.db.prepare('UPDATE host_access_sessions SET connected=?,claim_until=0 WHERE member=?').run(restricted?2:0,id);}
 empty(room){return !this.occupied(room)&&!this.db.prepare('SELECT s.member FROM host_access_sessions s JOIN members m ON m.id=s.member WHERE s.room=? AND s.connected!=1 AND s.claim_until>? AND m.revoked=0 AND m.expires>? LIMIT 1').get(room,this.rooms.now(),this.rooms.now());}
 info(room){const credential=room&&this.db.prepare('SELECT verifier,version FROM host_passwords WHERE room=?').get(room),row=room&&this.db.prepare('SELECT permanent,expires FROM rooms WHERE id=?').get(room);const configured=!!credential?.verifier;return{configured,available:configured&&!!row&&(row.permanent===1||row.expires>this.rooms.now())&&this.empty(room)};}
 displayKey(){return createHmac('sha256',this.rooms.secret).update('host-password-owner-display-v1').digest();}
 seal(room,version,password){if(!password)return '';const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',this.displayKey(),nonce);cipher.setAAD(Buffer.from(JSON.stringify([room,version])));const encrypted=Buffer.concat([cipher.update(password,'utf8'),cipher.final()]);return Buffer.concat([nonce,cipher.getAuthTag(),encrypted]).toString('base64');}
 reveal(room,row){if(!row?.verifier)return '';if(!row.display_secret)return null;try{const bytes=Buffer.from(row.display_secret,'base64'),cipher=createDecipheriv('aes-256-gcm',this.displayKey(),bytes.subarray(0,12));cipher.setAAD(Buffer.from(JSON.stringify([room,row.version])));cipher.setAuthTag(bytes.subarray(12,28));return Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]).toString('utf8');}catch{throw this.rooms.issuanceError(503,'Gespeichertes Gastgeberpasswort derzeit nicht lesbar.');}}
 settings(input){const room=this.rooms.verifiedOwner(input),row=this.db.prepare('SELECT version,verifier,display_secret FROM host_passwords WHERE room=?').get(room);return{room,hostAccess:{configured:!!row?.verifier,version:row?.version??0,password:this.reveal(room,row)}};}
 async configure(input,key){
  const room=this.rooms.verifiedOwner(input);
  if(!requestId(input.requestId)||!Number.isSafeInteger(input.version)||input.version<0||typeof input.password!=='string')throw this.rooms.issuanceError(400,'Ungültige Gastgeberpasswort-Anfrage.');
  const id=input.requestId.toLowerCase(),fingerprint=createHmac('sha256',this.rooms.secret).update(JSON.stringify([room,input.version,input.password])).digest('hex');
  const replay=()=>{const previous=this.db.prepare('SELECT * FROM host_password_changes WHERE id=?').get(id);if(!previous)return null;if(previous.room!==room||!same(Buffer.from(previous.fingerprint),Buffer.from(fingerprint)))throw this.rooms.issuanceError(409,'Diese Anfrage gehört zu anderen Eingaben.');return this.settings(input);};
  const previous=replay();if(previous)return previous;
  const salt=input.password?randomBytes(16).toString('hex'):'',verifier=input.password?(await scrypt(input.password,salt,32)).toString('hex'):'';
  return this.rooms.commitAccess(null,()=>{const repeated=replay();if(repeated)return repeated;this.rooms.verifiedOwner(input);const old=this.db.prepare('SELECT version FROM host_passwords WHERE room=?').get(room);if((old?.version??0)!==input.version)throw this.rooms.issuanceError(409,'Gastgeberpasswort wurde inzwischen geändert. Bitte Einstellungen erneut öffnen.');this.db.prepare('INSERT INTO host_passwords(room,salt,verifier,version,display_secret) VALUES (?,?,?,?,?) ON CONFLICT(room) DO UPDATE SET salt=excluded.salt,verifier=excluded.verifier,version=excluded.version,display_secret=excluded.display_secret').run(room,salt,verifier,input.version+1,this.seal(room,input.version+1,input.password));this.db.prepare('DELETE FROM host_password_changes WHERE expires<=?').run(this.rooms.now());this.db.prepare('INSERT INTO host_password_changes VALUES (?,?,?,?)').run(id,room,fingerprint,this.rooms.now()+24*3600_000);return this.settings(input);});
 }
 async login(input,key,receipt=null){
  this.rooms.limit('host-password-login:'+key);this.rooms.validate('',input.name);
  let name;try{name=normalizeRoomName(input.room);}catch{throw this.rooms.issuanceError(400,'Bitte den bestehenden Raumnamen eingeben.');}const target=this.rooms.target(name),room=target?.room;
  if(!room||typeof input.hostPassword!=='string')throw this.rooms.issuanceError(403,'Gastgeberzugang oder Passwort ungültig.');
  this.rooms.limit('host-password-room:'+room);const credential=this.db.prepare('SELECT * FROM host_passwords WHERE room=?').get(room);
  if(!credential?.verifier)throw this.rooms.issuanceError(403,'Gastgeberzugang oder Passwort ungültig.');
  if(!this.info(room).available)throw this.rooms.issuanceError(409,'Der Raum ist bereits belegt.');
  const actual=await scrypt(input.hostPassword,credential.salt,32);
  if(!same(actual,Buffer.from(credential.verifier,'hex')))throw this.rooms.issuanceError(403,'Gastgeberzugang oder Passwort ungültig.');
  return this.rooms.commitAccess(receipt,()=>{
   const current=this.db.prepare('SELECT * FROM host_passwords WHERE room=?').get(room);if(!current||current.version!==credential.version||current.verifier!==credential.verifier)throw this.rooms.issuanceError(409,'Gastgeberpasswort wurde inzwischen geändert. Bitte erneut versuchen.');
   if(!this.info(room).available)throw this.rooms.issuanceError(409,'Der Raum ist bereits belegt.');this.rooms.requireJoinDevices(room,input.selectedDevices);
   this.db.prepare("UPDATE members SET revoked=1 WHERE id IN (SELECT member FROM host_access_sessions WHERE room=? AND kind='password')").run(room);
   this.db.prepare('UPDATE rooms SET locked=CASE WHEN expires<=? THEN 0 ELSE locked END,expires=? WHERE id=?').run(this.rooms.now(),this.rooms.now()+24*3600_000,room);
   const member=this.rooms.member(room,input.name,'host');this.db.prepare("INSERT INTO host_access_sessions VALUES (?,?,'password',?,0)").run(member.id,room,this.rooms.now()+30000);
   return{room,...this.rooms.roomNameResult(room),...member,hostAccess:'password'};
  });
 }
}
