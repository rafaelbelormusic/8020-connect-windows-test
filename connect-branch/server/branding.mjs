import {randomBytes} from 'node:crypto';
import {PLAN_GRACE_MS} from './room-plans.mjs';

// Connect Pro: a teacher's own name, colour and logo in their rooms. Kept per 80/20 account (pseudonym), in SQLite
// next to the rooms so the existing backup covers it. Shown to guests only while Connect Pro is on and the room is
// Pro; otherwise nothing is delivered and the data simply waits. Branding of accounts whose rooms have not renewed a
// pass for 180 days is removed, because Connect never learns about a deleted account.
export const LOGO_MAX_BYTES=256*1024,NAME_MAX=60,BRANDING_KEEP_MS=180*24*3600_000;
const UPLOAD_MS=60_000,ACCOUNT=/^[A-Za-z0-9_-]{43}$/;
// Only these, recognised by their first bytes; never SVG (it can carry scripts).
const formats=[
 ['image/png',bytes=>bytes.length>8&&bytes.subarray(0,8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]))],
 ['image/jpeg',bytes=>bytes.length>3&&bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff],
 ['image/webp',bytes=>bytes.length>12&&bytes.subarray(0,4).toString('latin1')==='RIFF'&&bytes.subarray(8,12).toString('latin1')==='WEBP'],
];
export const logoType=bytes=>formats.find(([,test])=>test(bytes))?.[0]??null;

// WCAG contrast against the room's dark background (#121921): below 3:1 the 80/20 gold stays.
const channel=value=>{const c=value/255;return c<=0.03928?c/12.92:((c+0.055)/1.055)**2.4;};
const luminance=hex=>{const n=parseInt(hex.slice(1),16);return 0.2126*channel(n>>16&255)+0.7152*channel(n>>8&255)+0.0722*channel(n&255);};
export const readableColor=hex=>{const a=luminance(hex),b=luminance('#121921');return (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05)>=3;};

export class Branding{
 constructor({rooms}){
  this.rooms=rooms;this.db=rooms.db;this.uploads=new Map();
  this.db.exec('CREATE TABLE IF NOT EXISTS host_branding(account TEXT PRIMARY KEY, name TEXT, color TEXT, logo BLOB, mime TEXT, version INTEGER NOT NULL, updated INTEGER NOT NULL)');
  this.prune();
 }
 error(status,message){return this.rooms.issuanceError(status,message);}
 // Owner key for the room and a fresh Pro pass for the account it is linked to.
 proOwner(input){
  if(this.rooms.proMode==='off')throw this.error(404,'Nicht gefunden.');
  const room=this.rooms.verifiedOwner(input),pass=this.rooms.roomPlans.pass(input.pass);
  if(pass.plan!=='pro')throw this.error(403,'Eigenes Logo und eigener Name sind Teil von Connect Pro.');
  const linked=this.db.prepare('SELECT account FROM room_accounts WHERE room=?').get(room);
  if(linked?.account!==pass.account)throw this.error(409,'Bitte den Raum zuerst mit deinem 80/20-Konto verbinden.');
  return {room,account:pass.account};
 }
 row(account){return this.db.prepare('SELECT name,color,mime,version FROM host_branding WHERE account=?').get(account);}
 view(account,row=this.row(account)){return row?{name:row.name??null,color:row.color??null,logo:row.mime?'/api/branding/'+account+'/'+row.version:null,version:row.version}:null;}
 // JSON part: name and colour, removing the logo, or asking for a one-time upload of a new one.
 change(input){
  const {account}=this.proOwner(input),row=this.row(account);
  if(input.action==='get')return{branding:this.view(account,row)};
  if(input.action==='logo-upload'){for(const [id,value]of this.uploads)if(value.expires<this.rooms.now())this.uploads.delete(id);const id=randomBytes(18).toString('base64url');this.uploads.set(id,{account,expires:this.rooms.now()+UPLOAD_MS});return{upload:id};}
  if(input.action!=='save')throw this.error(400,'Ungültige Aktion.');
  const name=input.name===null||input.name===undefined?null:String(input.name).trim().replace(/\s+/g,' ');
  if(name!==null&&(name.length>NAME_MAX||/[\u0000-\u001f\u007f<>]/.test(name)))throw this.error(400,'Name höchstens '+NAME_MAX+' Zeichen, ohne spitze Klammern.');
  const color=input.color===null||input.color===undefined||input.color===''?null:String(input.color).toLowerCase();
  if(color!==null&&!/^#[0-9a-f]{6}$/.test(color))throw this.error(400,'Farbe bitte als #rrggbb.');
  const kept=color&&readableColor(color)?color:null,removeLogo=input.logo===null;
  this.db.prepare(`INSERT INTO host_branding(account,name,color,logo,mime,version,updated) VALUES (?,?,?,NULL,NULL,1,?)
   ON CONFLICT(account) DO UPDATE SET name=excluded.name,color=excluded.color,version=host_branding.version+1,updated=excluded.updated${removeLogo?',logo=NULL,mime=NULL':''}`).run(account,name||null,kept,this.rooms.now());
  return{branding:this.view(account),...(color&&!kept?{notice:'Diese Farbe ist auf dem dunklen Hintergrund schlecht lesbar; es bleibt das 80/20-Gold.'}:{})};
 }
 logo(upload,bytes){
  const ticket=this.uploads.get(upload);this.uploads.delete(upload);
  if(!ticket||ticket.expires<this.rooms.now())throw this.error(403,'Upload abgelaufen. Bitte noch einmal.');
  if(bytes.length>LOGO_MAX_BYTES)throw this.error(413,'Logo höchstens 256 KB.');
  const mime=logoType(bytes);if(!mime)throw this.error(415,'Nur PNG, JPEG oder WebP.');
  this.db.prepare(`INSERT INTO host_branding(account,name,color,logo,mime,version,updated) VALUES (?,NULL,NULL,?,?,1,?)
   ON CONFLICT(account) DO UPDATE SET logo=excluded.logo,mime=excluded.mime,version=host_branding.version+1,updated=excluded.updated`).run(ticket.account,bytes,mime,this.rooms.now());
  return{branding:this.view(ticket.account)};
 }
 // What guests of this room see; nothing while Pro is off, in shadow mode or for a free room.
 forRoom(room){
  if(this.rooms.proMode!=='on'||!room||this.rooms.roomPlans.plan(room)!=='pro')return null;
  const linked=this.db.prepare('SELECT account FROM room_accounts WHERE room=?').get(room);
  const view=linked&&this.view(linked.account);return view&&(view.name||view.color||view.logo)?{name:view.name,color:view.color,logo:view.logo}:null;
 }
 // The picture itself, only for the current version and only while some Pro room of the account could show it.
 image(account,version){
  if(this.rooms.proMode!=='on'||!ACCOUNT.test(account)||!/^\d{1,9}$/.test(version))return null;
  const row=this.db.prepare('SELECT logo,mime,version FROM host_branding WHERE account=?').get(account);
  if(!row?.mime||row.version!==Number(version))return null;
  const now=this.rooms.now();
  const pro=this.db.prepare("SELECT 1 FROM room_accounts WHERE account=? AND plan='pro' AND pro_until>? AND checked>?").get(account,now,now-PLAN_GRACE_MS);
  return pro?{bytes:Buffer.from(row.logo),mime:row.mime}:null;
 }
 prune(){this.db.prepare('DELETE FROM host_branding WHERE account NOT IN (SELECT account FROM room_accounts WHERE checked>?) AND updated<?').run(this.rooms.now()-BRANDING_KEEP_MS,this.rooms.now()-BRANDING_KEEP_MS);}
}
