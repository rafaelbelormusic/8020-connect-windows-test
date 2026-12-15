import * as fs from 'node:fs/promises';
import {constants} from 'node:fs';
import path from 'node:path';
import {randomBytes,createHash,timingSafeEqual} from 'node:crypto';

const uuid=id=>typeof id==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id);
const key=value=>typeof value==='string'&&/^[a-f0-9]{48}$/.test(value);
const equal=(a,b)=>key(a)&&key(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const number=value=>typeof value==='string'&&/^\d+$/.test(value)&&Number.isSafeInteger(Number(value))?Number(value):null;

export function recordingRange(value,size){
 if(!Number.isSafeInteger(size)||size<=0)throw Error('Invalid recording size');
 if(value===undefined)return{start:0,end:size-1,status:200};
 const match=/^bytes=(\d*)-(\d*)$/.exec(value??'');
 if(!match||!match[1]&&!match[2])return null;
 const suffix=!match[1]?number(match[2]):null;if(!match[1]&&(suffix===null||suffix<=0))return null;
 let start=match[1]?number(match[1]):Math.max(0,size-suffix);
 let end=match[1]&&match[2]?number(match[2]):size-1;
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=size||end<start||!match[1]&&Number(match[2])<=0)return null;
 return{start,end:Math.min(end,size-1),status:206};
}

// With Connect Pro switched on, shared recordings together stay at 10 GB: the server disk has 19 GB in all, shared with
// the system, downloads and chat files. Off and shadow keep the previous 20 GB; the free-space check guards the disk.
export const PRO_TOTAL_BYTES=10*1024**3;
// Recording data stays outside the web root. Download and author capabilities
// are separate; only the download capability appears in a copied share link.
export class RecordingFiles {
 constructor({recordings,directory,maxBytes=8*1024**3,chunkBytes=4*1024**2,roomBytes=10*1024**3,totalBytes=20*1024**3,freeReserveBytes=1024**3,externalReservedBytes=()=>0,unlink=fs.unlink,shareAllowed=()=>true}){
  if(!path.isAbsolute(directory))throw Error('Ungültiger Aufnahmeordner.');
  Object.assign(this,{recordings,directory,maxBytes,chunkBytes,roomBytes,totalBytes,freeReserveBytes,externalReservedBytes,unlink,shareAllowed});this.db=recordings.db;this.active=new Map();this.preparing=null;
  this.db.exec(`CREATE TABLE IF NOT EXISTS recording_files(id TEXT PRIMARY KEY,room TEXT NOT NULL,author_key TEXT NOT NULL,share_key TEXT UNIQUE,bytes INTEGER NOT NULL,stored INTEGER NOT NULL DEFAULT 0,state TEXT NOT NULL,mime TEXT NOT NULL,file_name TEXT NOT NULL);CREATE TABLE IF NOT EXISTS recording_file_chunks(id TEXT NOT NULL,offset INTEGER NOT NULL,bytes INTEGER NOT NULL,sha256 TEXT NOT NULL,PRIMARY KEY(id,offset));CREATE TABLE IF NOT EXISTS recording_file_deletions(id TEXT PRIMARY KEY);`);
 }
 error(status,message){return this.recordings.error(status,message);}
 target(id,part=false){if(!uuid(id))this.error(400,'Ungültige Aufnahme.');return path.join(this.directory,id+(part?'.part':'.bin'));}
 ready(){return this.preparing??=fs.mkdir(this.directory,{recursive:true,mode:0o700}).then(async()=>{const stat=await fs.lstat(this.directory);if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('Aufnahmeordner nicht verfügbar.');await fs.chmod(this.directory,0o700);await this.removeDeletedRaw();});}
 history(id){if(!uuid(id))this.error(400,'Ungültige Aufnahme.');const entry=this.db.prepare('SELECT * FROM recording_history WHERE id=?').get(id);if(!entry)this.error(404,'Aufnahme nicht gefunden.');return entry;}
 authorize(authorization,entry,{read=false}={}){
  if(authorization?.startsWith('Owner ')){this.recordings.rooms.verifiedOwner({room:entry.room,ownerKey:authorization.slice(6)});return{host:true};}
  if(authorization?.startsWith('Recording ')){const file=this.db.prepare('SELECT author_key FROM recording_files WHERE id=?').get(entry.id);if(!file||!equal(file.author_key,authorization.slice(10)))this.error(403,'Aufnahmezugang ungültig.');return{author:entry.author};}
  const member=this.recordings.member(authorization?.replace(/^Bearer /,''));
  if(member.room!==entry.room||!read&&member.role!=='host'&&member.id!==entry.author||read&&member.role!=='host'&&entry.lesson!==this.recordings.lesson(member.room))this.error(403,'Diese Aufnahme gehört zu einem anderen Zugang.');
  return{host:member.role==='host',author:member.id};
 }
 async access(authorization,id){
  await this.ready();const entry=this.history(id);this.authorize(authorization,entry);
  // A recording already shared stays available; only new sharing depends on the room's plan.
  if(!this.db.prepare("SELECT 1 FROM recording_files WHERE id=? AND state='ready' AND bytes=? AND mime=?").get(id,entry.bytes,entry.mime)&&!this.shareAllowed(entry.room))this.error(403,'Teilen über den Server ist Teil von Connect Pro. Deine lokale Aufnahme bleibt erhalten.');
  if(entry.hidden||entry.state==='recording'||entry.bytes<=0)this.error(409,'Aufnahme zuerst vollständig beenden.');
  if(entry.bytes>this.maxBytes)this.error(413,'Aufnahme ist zu groß für den Raumspeicher.');
  this.db.prepare("INSERT OR IGNORE INTO recording_files(id,room,author_key,bytes,state,mime,file_name) VALUES(?,?,?,?,'empty',?,?)").run(id,entry.room,randomBytes(24).toString('hex'),entry.bytes,entry.mime,entry.fileName);
  let file=this.db.prepare('SELECT * FROM recording_files WHERE id=?').get(id);
  if(file.bytes!==entry.bytes||file.mime!==entry.mime){
   if(this.active.has(id))this.error(409,'Aufnahmedaten ändern sich gerade. Bitte Übertragung erneut versuchen.');
   this.db.prepare('INSERT OR IGNORE INTO recording_file_deletions VALUES(?)').run(id);await this.removeDeletedRaw();
   this.db.prepare('UPDATE recording_files SET bytes=?,mime=?,file_name=? WHERE id=?').run(entry.bytes,entry.mime,entry.fileName,id);file=this.db.prepare('SELECT * FROM recording_files WHERE id=?').get(id);
  }
  return{id,uploadKey:file.author_key,uploaded:file.stored,bytes:file.bytes,chunkBytes:this.chunkBytes,...this.description(file)};
 }
 description(file){return file?.state==='ready'&&key(file.share_key)?{shared:true,download:'/api/recording-download/'+file.share_key+'/'+encodeURIComponent(file.file_name),fileBytes:file.bytes}:{shared:false};}
 list(result){return{...result,entries:result.entries.map(entry=>{const file=this.db.prepare("SELECT * FROM recording_files WHERE id=? AND state='ready' AND bytes=? AND mime=?").get(entry.id,entry.bytes,entry.mime);return{...entry,...this.description(file)};})};}
 pendingBytes(){return this.db.prepare("SELECT COALESCE(SUM(bytes-stored),0) AS n FROM recording_files WHERE state='uploading'").get().n;}
 async reserve(file){
  if(file.state!=='empty')return;
  const disk=await fs.statfs(this.directory);if(disk.bavail*disk.bsize<file.bytes+this.pendingBytes()+this.externalReservedBytes()+this.freeReserveBytes)this.error(507,'Zu wenig freier Aufnahmespeicher. Deine lokale Datei bleibt erhalten.');
  const reserved=this.db.prepare("SELECT COALESCE(SUM(bytes),0) AS n FROM recording_files WHERE state IN ('uploading','ready')").get().n;
  const room=this.db.prepare("SELECT COALESCE(SUM(bytes),0) AS n FROM recording_files WHERE room=? AND state IN ('uploading','ready')").get(file.room).n;
  if(reserved+file.bytes>this.totalBytes||room+file.bytes>this.roomBytes)this.error(507,'Der Raumspeicher ist voll. Deine lokale Datei bleibt erhalten.');
  this.db.prepare("UPDATE recording_files SET state='uploading' WHERE id=? AND state='empty'").run(file.id);file.state='uploading';
 }
 lock(id,request=null){if(this.active.has(id))this.error(409,'Eine Dateiübertragung für diese Aufnahme läuft bereits.');let finish;const operation={request,cancelled:false,done:new Promise(resolve=>finish=resolve),finish:()=>{this.active.delete(id);finish();}};this.active.set(id,operation);return operation;}
 current(id,operation){if(operation.cancelled||this.history(id).hidden)this.error(409,'Aufnahme wurde inzwischen gelöscht.');}
 async upload(request,authorization,id){
  await this.ready();const entry=this.history(id);this.authorize(authorization,entry);
  if(entry.hidden||entry.state==='recording')this.error(409,'Aufnahme ist nicht zum Übertragen bereit.');
  const file=this.db.prepare('SELECT * FROM recording_files WHERE id=?').get(id);
  if(!file)this.error(409,'Dateiübertragung zuerst vorbereiten.');
  const total=number(request.headers['x-file-size']),offset=number(request.headers['x-file-offset']),count=number(request.headers['x-file-chunk']);
  if(total!==file.bytes||total!==entry.bytes||offset===null||count===null||count<=0||count>this.chunkBytes||offset+count>total||total>this.maxBytes)this.error(400,'Ungültiger Aufnahmeabschnitt.');
  if(offset>file.stored)this.error(409,'Aufnahmeabschnitt fehlt. Bitte Übertragung fortsetzen.');
  const prior=offset<file.stored?this.db.prepare('SELECT * FROM recording_file_chunks WHERE id=? AND offset=?').get(id,offset):null;
  if(offset<file.stored&&(!prior||prior.bytes!==count))this.error(409,'Aufnahmeabschnitt stimmt nicht überein.');
  if(file.state==='ready'&&!prior)this.error(409,'Diese Aufnahme wurde bereits bereitgestellt.');
  const operation=this.lock(id,request);let handle,committed=false,received=0;const digest=createHash('sha256'),swallow=()=>{};request.on('error',swallow);
  try{
   await this.reserve(file);this.current(id,operation);const space=await fs.statfs(this.directory);if(space.bavail*space.bsize<count+this.freeReserveBytes)this.error(507,'Zu wenig freier Aufnahmespeicher. Deine lokale Datei bleibt erhalten.');
   if(!prior){handle=await fs.open(this.target(id,true),constants.O_RDWR|constants.O_CREAT|constants.O_NOFOLLOW,0o600);const info=await handle.stat();if(!info.isFile()||info.size<offset)this.error(409,'Unvollständiger Aufnahmespeicher.');await handle.truncate(offset);}
   for await(const chunk of request){this.current(id,operation);received+=chunk.byteLength;if(received>count)this.error(400,'Aufnahmeabschnitt ist zu groß.');digest.update(chunk);if(handle){let written=0;while(written<chunk.byteLength){const result=await handle.write(chunk,written,chunk.byteLength-written,offset+received-chunk.byteLength+written);if(!result.bytesWritten)throw Error('Aufnahmeabschnitt nicht gespeichert.');written+=result.bytesWritten;}}}
   if(received!==count||request.aborted)this.error(400,'Aufnahmeabschnitt unvollständig.');this.current(id,operation);const sha=digest.digest('hex');
   if(prior){if(prior.sha256!==sha)this.error(409,'Wiederholter Aufnahmeabschnitt enthält andere Daten.');return{id,uploaded:file.stored,bytes:total,repeated:true};}
   await handle.sync();this.current(id,operation);
   this.db.exec('BEGIN IMMEDIATE');try{this.db.prepare('INSERT INTO recording_file_chunks VALUES(?,?,?,?)').run(id,offset,count,sha);this.db.prepare('UPDATE recording_files SET stored=? WHERE id=?').run(offset+count,id);this.db.exec('COMMIT');}catch(error){this.db.exec('ROLLBACK');throw error;}
   committed=true;return{id,uploaded:offset+count,bytes:total};
  }finally{if(handle){if(!committed)await handle.truncate(offset).catch(()=>{});await handle.close().catch(()=>{});}request.removeListener('error',swallow);operation.finish();}
 }
 async complete(authorization,id){
  await this.ready();const entry=this.history(id);this.authorize(authorization,entry);const file=this.db.prepare('SELECT * FROM recording_files WHERE id=?').get(id);
  if(entry.hidden||!file||file.stored!==entry.bytes||file.bytes!==entry.bytes||entry.state==='recording')this.error(409,'Aufnahme noch nicht vollständig übertragen.');
  if(file.state==='ready')return{id,...this.description(file)};
  const operation=this.lock(id);let handle;
  try{
   this.current(id,operation);let part=true;
   try{handle=await fs.open(this.target(id,true),constants.O_RDONLY|constants.O_NOFOLLOW);}catch(error){if(error.code!=='ENOENT')throw error;part=false;handle=await fs.open(this.target(id),constants.O_RDONLY|constants.O_NOFOLLOW);}
   const stat=await handle.stat(),header=Buffer.alloc(16);await handle.read(header,0,16,0);await handle.close();handle=null;
   const valid=file.mime.startsWith('video/webm')?header.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3])):file.mime.startsWith('video/mp4')&&header.toString('ascii',4,8)==='ftyp';
   if(!stat.isFile()||stat.size!==file.bytes||!valid)this.error(400,'Datei enthält keine bestätigte WebM- oder MP4-Aufnahme.');
   this.current(id,operation);if(part)await fs.rename(this.target(id,true),this.target(id));this.current(id,operation);const latest=this.history(id);if(latest.bytes!==file.bytes||latest.mime!==file.mime)this.error(409,'Aufnahmedaten haben sich geändert. Bitte Übertragung erneut vorbereiten.');
   file.share_key=randomBytes(24).toString('hex');file.state='ready';this.db.prepare("UPDATE recording_files SET share_key=?,state='ready' WHERE id=?").run(file.share_key,id);return{id,...this.description(file)};
  }finally{await handle?.close().catch(()=>{});operation.finish();}
 }
 async open(share,range){
  await this.ready();if(!key(share))this.error(404,'Aufnahme nicht verfügbar.');
  const file=this.db.prepare("SELECT f.* FROM recording_files f JOIN recording_history h ON h.id=f.id WHERE f.share_key=? AND f.state='ready' AND h.hidden=0 AND f.bytes=h.bytes AND f.mime=h.mime").get(share);if(!file)this.error(404,'Aufnahme nicht verfügbar.');
  const selected=recordingRange(range,file.bytes);if(!selected)return{entry:file,status:416};
  let handle;try{handle=await fs.open(this.target(file.id),constants.O_RDONLY|constants.O_NOFOLLOW);}catch{this.error(404,'Aufnahme nicht verfügbar.');}
  try{const info=await handle.stat();if(!info.isFile()||info.size!==file.bytes)this.error(404,'Aufnahme nicht vollständig verfügbar.');if(this.history(file.id).hidden)this.error(404,'Aufnahme nicht verfügbar.');return{entry:file,handle,...selected};}catch(error){await handle.close();throw error;}
 }
 async manage(authorization,id,action){
  if(!['delete','restore'].includes(action))this.error(400,'Ungültige Aufnahmeaktion.');
  if(action==='restore'&&authorization?.startsWith('Recording '))this.error(403,'Zum Wiederherstellen bitte dem Raum beitreten.');
  const entry=this.history(id),rights=this.authorize(authorization,entry),result=this.recordings.deleteFor(entry.room,{action,id},rights);
  if(action==='delete')await this.removeDeleted(entry.room);return result;
 }
 async removeDeleted(room){
  await this.ready();return this.removeDeletedRaw(room);
 }
 async removeDeletedRaw(room){
  for(const row of this.db.prepare("SELECT f.id FROM recording_files f JOIN recording_history h ON h.id=f.id WHERE h.hidden=1 AND f.state!='empty'"+(room?' AND f.room=?':'')).all(...(room?[room]:[])))this.db.prepare('INSERT OR IGNORE INTO recording_file_deletions VALUES(?)').run(row.id);
  const rows=this.db.prepare('SELECT id FROM recording_file_deletions').all();
  for(const{id}of rows){const active=this.active.get(id);if(active){active.cancelled=true;active.request?.destroy();await active.done;}this.db.prepare("UPDATE recording_files SET state='deleting',share_key=NULL WHERE id=?").run(id);for(const part of[true,false])try{await this.unlink(this.target(id,part));}catch(error){if(error.code!=='ENOENT')throw Error('Löschen der Serveraufnahme noch nicht bestätigt.');}this.db.prepare('DELETE FROM recording_file_chunks WHERE id=?').run(id);this.db.prepare("UPDATE recording_files SET state='empty',stored=0 WHERE id=?").run(id);this.db.prepare('DELETE FROM recording_file_deletions WHERE id=?').run(id);}
 }
 async close(){const operations=[...this.active.values()];for(const operation of operations){operation.cancelled=true;operation.request?.destroy();}await Promise.all(operations.map(operation=>operation.done));if(this.preparing)await this.preparing.catch(()=>{});}
}
