import {verifyPass} from './account-pass.mjs';

// Which plan a room has. The plan belongs to the room, not to whoever hosts it
// right now, so a substitute with the host password inherits Pro. A room is
// linked to an 80/20 account by its owner (owner key plus a valid pass) and the
// host's client renews the pass while the room is open. Without renewal Pro
// keeps working for seven days, then the room counts as free. Nothing here
// ever locks anyone out or removes people already in a call.
export const PLAN_GRACE_MS=7*24*3600_000;
const ACTIONS=['link','refresh','unlink','status'];

export class RoomPlans{
 constructor({rooms,publicKey=null}){
  this.rooms=rooms;this.db=rooms.db;this.publicKey=publicKey;
  this.db.exec('CREATE TABLE IF NOT EXISTS room_accounts(room TEXT PRIMARY KEY, account TEXT NOT NULL, plan TEXT NOT NULL, pro_until INTEGER NOT NULL DEFAULT 0, checked INTEGER NOT NULL)');
  // Shadow mode only: how often a limit would have applied, one number per day and kind, nothing about guests.
  this.db.exec('CREATE TABLE IF NOT EXISTS plan_limit_counts(day TEXT NOT NULL, kind TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY(day,kind))');
 }
 pass(token){const value=verifyPass(token,{publicKey:this.publicKey,now:this.rooms.now()});if(!value)throw this.rooms.issuanceError(403,'80/20-Konto-Nachweis ungültig oder abgelaufen. Bitte neu anmelden.');return value;}
 plan(room){
  const row=room&&this.db.prepare('SELECT plan,pro_until,checked FROM room_accounts WHERE room=?').get(room),now=this.rooms.now();
  return row&&row.plan==='pro'&&row.pro_until>now&&row.checked>now-PLAN_GRACE_MS?'pro':'free';
 }
 status(room){const row=this.db.prepare('SELECT pro_until FROM room_accounts WHERE room=?').get(room),plan=this.plan(room);return{room,linked:!!row,plan,...(plan==='pro'?{proUntil:row.pro_until}:{})};}
 change(input){
  if(!ACTIONS.includes(input?.action))throw this.rooms.issuanceError(400,'Ungültige Kontoaktion.');
  const room=this.rooms.verifiedOwner(input);
  if(input.action==='status')return this.status(room);
  if(input.action==='unlink'){this.db.prepare('DELETE FROM room_accounts WHERE room=?').run(room);return this.status(room);}
  const pass=this.pass(input.pass);
  if(input.action==='refresh'){const current=this.db.prepare('SELECT account FROM room_accounts WHERE room=?').get(room);if(!current)throw this.rooms.issuanceError(404,'Dieser Raum ist mit keinem 80/20-Konto verbunden.');if(current.account!==pass.account)throw this.rooms.issuanceError(409,'Dieser Raum ist mit einem anderen 80/20-Konto verbunden.');}
  this.db.prepare('INSERT INTO room_accounts(room,account,plan,pro_until,checked) VALUES (?,?,?,?,?) ON CONFLICT(room) DO UPDATE SET account=excluded.account,plan=excluded.plan,pro_until=excluded.pro_until,checked=excluded.checked').run(room,pass.account,pass.plan,pass.proUntil,this.rooms.now());
  return this.status(room);
 }
 count(kind){const day=new Date(this.rooms.now()).toISOString().slice(0,10);this.db.prepare('INSERT INTO plan_limit_counts(day,kind,count) VALUES (?,?,1) ON CONFLICT(day,kind) DO UPDATE SET count=count+1').run(day,kind);}
 counts(){return this.db.prepare('SELECT day,kind,count FROM plan_limit_counts ORDER BY day,kind').all();}
}
