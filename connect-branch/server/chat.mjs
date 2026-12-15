export class RoomChat {
 constructor(rooms){this.rooms=rooms;this.db=rooms.db;this.rate=new Map();this.typingRate=new Map();this.db.exec('CREATE TABLE IF NOT EXISTS chat_messages(id INTEGER PRIMARY KEY AUTOINCREMENT,room TEXT NOT NULL,author TEXT NOT NULL,name TEXT NOT NULL,text TEXT NOT NULL,created INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS chat_room_messages ON chat_messages(room,id);CREATE TABLE IF NOT EXISTS chat_attachments(id TEXT PRIMARY KEY,room TEXT NOT NULL,author TEXT NOT NULL,message INTEGER NOT NULL UNIQUE,name TEXT NOT NULL,bytes INTEGER NOT NULL,created INTEGER NOT NULL);CREATE TABLE IF NOT EXISTS chat_file_deletions(id TEXT PRIMARY KEY,room TEXT NOT NULL);CREATE TABLE IF NOT EXISTS chat_generations(room TEXT PRIMARY KEY,version INTEGER NOT NULL)');}
 member(token){const member=this.rooms.authenticate(token);if(!member||member.admitted!==1)throw this.rooms.issuanceError(403,'Chat ist erst nach dem Einlass verfügbar.');return member;}
 history(token,{before}={}){const member=this.member(token);let cursor=Number.MAX_SAFE_INTEGER;if(before!==undefined&&before!==null){cursor=Number(before);if(!Number.isSafeInteger(cursor)||cursor<1)throw Error('Ungültige Nachricht.');}const rows=this.db.prepare('SELECT m.id,m.author,m.name,m.text,m.created,a.id AS file_id,a.name AS file_name,a.bytes AS file_bytes FROM chat_messages m LEFT JOIN chat_attachments a ON a.message=m.id AND a.room=m.room WHERE m.room=? AND m.id<? ORDER BY m.id DESC LIMIT 101').all(member.room,cursor);return {messages:rows.slice(0,100).reverse().map(({file_id,file_name,file_bytes,...row})=>({...row,...(file_id?{attachment:{id:file_id,name:file_name,bytes:file_bytes}}:{})})),more:rows.length>100};}
 change(token,input){const member=this.member(token);
  if(input.action==='send'){
   this.requireWritable(member);
   const text=typeof input.text==='string'?input.text.trim():'';if(!text||text.length>2000)throw Error('Nachricht muss 1 bis 2000 Zeichen enthalten.');
   this.takeRate(member.id);
   const result=this.db.prepare('INSERT INTO chat_messages(room,author,name,text,created) VALUES(?,?,?,?,?)').run(member.room,member.id,member.name,text,this.rooms.now());return {room:member.room,id:Number(result.lastInsertRowid),typing:{id:member.id,name:member.name,active:false}};
  }
  // Ephemeral typing note: never stored, own rate bucket so it cannot block real messages.
  if(input.action==='typing'){
   const active=input.active===true;if(active)this.requireWritable(member);
   this.takeRate(member.id,this.typingRate,40);return {room:member.room,typing:{id:member.id,name:member.name,active}};
  }
  if(member.role!=='host')throw this.rooms.issuanceError(403,'Nur der Gastgeber kann Nachrichten löschen.');
  if(input.action==='clear'){this.remove(member.room);return {room:member.room,cleared:true};}
  if(input.action==='delete'&&Number.isSafeInteger(input.id)&&input.id>0){this.remove(member.room,input.id);return {room:member.room,id:input.id};}
  throw Error('Ungültige Chataktion.');
 }
 takeRate(id,rate=this.rate,limit=20){const now=this.rooms.now();let state=rate.get(id);if(!state||now-state.at>10000||now<state.at)state={at:now,count:0};if(state.count>=limit)throw Error('Bitte kurz warten, bevor du weitere Nachrichten sendest.');state.count++;rate.set(id,state);if(rate.size>1024)for(const [id,value]of rate)if(now-value.at>10000)rate.delete(id);}
 generation(room){return this.db.prepare('SELECT version FROM chat_generations WHERE room=?').get(room)?.version??0;}
 requireWritable(member){if(!this.rooms.permits(member,'chat'))throw this.rooms.issuanceError(403,'Chat vom Gastgeber gesperrt.');if(!this.rooms.chatWritable(member))throw this.rooms.issuanceError(403,'Der Chat ist gerade nur zum Lesen.');return member;}
 canWrite(token){return this.requireWritable(this.member(token));}
 canSend(token){const member=this.member(token);if(!this.rooms.permits(member,'chat'))throw this.rooms.issuanceError(403,'Chat vom Gastgeber gesperrt.');return member;}
 attach(token,{id,name,bytes,generation}){const member=this.canWrite(token);this.takeRate(member.id);if(!/^[a-f0-9]{48}$/.test(id)||typeof name!=='string'||!name.length||name.length>180||/[\\/\x00-\x1f]/.test(name)||!Number.isSafeInteger(bytes)||bytes<0)throw Error('Ungültiger Dateianhang.');this.db.exec('BEGIN IMMEDIATE');try{if(generation!==this.generation(member.room))throw this.rooms.issuanceError(409,'Der Chat wurde während der Übertragung geleert.');const created=this.rooms.now(),result=this.db.prepare("INSERT INTO chat_messages(room,author,name,text,created) VALUES(?,?,?,'',?)").run(member.room,member.id,member.name,created),message=Number(result.lastInsertRowid);this.db.prepare('INSERT INTO chat_attachments VALUES(?,?,?,?,?,?,?)').run(id,member.room,member.id,message,name,bytes,created);this.db.exec('COMMIT');return{room:member.room,id:message,attachment:{id,name,bytes}};}catch(error){this.db.exec('ROLLBACK');throw error;}}
 file(token,id){const member=this.canSend(token);if(typeof id!=='string'||! /^[a-f0-9]{48}$/.test(id))throw this.rooms.issuanceError(404,'Datei nicht verfügbar.');const file=this.db.prepare('SELECT a.* FROM chat_attachments a JOIN chat_messages m ON m.id=a.message AND m.room=a.room WHERE a.id=? AND a.room=?').get(id,member.room);if(!file)throw this.rooms.issuanceError(404,'Datei nicht verfügbar.');return file;}
 remove(room,id){this.db.exec('BEGIN IMMEDIATE');try{const where='room=?'+(id===undefined?'':' AND message=?'),args=[room,...(id===undefined?[]:[id])];this.db.prepare('INSERT OR IGNORE INTO chat_file_deletions SELECT id,room FROM chat_attachments WHERE '+where).run(...args);this.db.prepare('DELETE FROM chat_attachments WHERE '+where).run(...args);this.db.prepare('DELETE FROM chat_messages WHERE room=?'+(id===undefined?'':' AND id=?')).run(...args);if(id===undefined)this.db.prepare('INSERT INTO chat_generations VALUES(?,1) ON CONFLICT(room) DO UPDATE SET version=version+1').run(room);this.db.exec('COMMIT');}catch(error){this.db.exec('ROLLBACK');throw error;}}

}
