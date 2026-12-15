// Failed join attempts, shown to the room's host (Rafael 27.11.2026): "wenn jemand versucht in den
// raum zu kommen, aber an irgendetwas scheitert, auch benachrichtigt werden, mit dem grund ... wenn
// diese person es dann doch schafft, soll diese meldung wieder verschwinden".
// Reports come from people who are not admitted, so they carry only a fixed reason code, a short
// name and a random per-tab attempt id. Nothing is stored on disk; entries expire.
export const joinFailureReasons=Object.freeze({
 'devices-required':'Kamera oder Mikrofon fehlt (vom Raum verlangt)',
 'permission-denied':'Kamera- oder Mikrofonfreigabe verweigert',
 'device-missing':'Kein Mikrofon oder keine Kamera gefunden',
 'camera-timeout':'Kamera antwortet nicht',
 'device-busy':'Kamera oder Mikrofon wird von einer anderen App benutzt',
 'password':'Falsches Passwort',
 'room-missing':'Raum nicht gefunden',
 'room-closed':'Raum ist geschlossen oder beendet',
 'too-many':'Zu viele Versuche in kurzer Zeit',
 'network':'Keine Verbindung zum Dienst',
 'server':'Dienst nicht erreichbar',
 'cancelled':'Beitritt selbst abgebrochen',
 'stuck':'Verbindung zum Raum hängt (Netzwerk oder Browser)',
 'browser':'Browser wird nicht unterstützt',
 'page-error':'Seite konnte nicht geladen werden',
 'other':'Unbekannter Fehler'
});
const ATTEMPT=/^[a-z0-9]{12,40}$/;
export class JoinFailures{
 constructor({now=()=>Date.now(),ttlMs=10*60_000,perRoom=8,perKeyPerMinute=6}={}){Object.assign(this,{now,ttlMs,perRoom,perKeyPerMinute});this.rooms=new Map();this.keys=new Map();}
 prune(){const time=this.now();for(const [room,entries]of this.rooms){for(const [id,entry]of entries)if(time-entry.at>this.ttlMs)entries.delete(id);if(!entries.size)this.rooms.delete(room);}for(const [key,value]of this.keys)if(value.reset<=time)this.keys.delete(key);}
 // Returns true when the room's list changed.
 record({room,attempt,reason,name,detail},key){
  this.prune();if(!room||!ATTEMPT.test(String(attempt??'')))return false;
  const code=Object.hasOwn(joinFailureReasons,reason)?reason:'other';
  const limit=this.keys.get(key)??{count:0,reset:this.now()+60_000};if(++limit.count>this.perKeyPerMinute)return false;this.keys.set(key,limit);
  const entries=this.rooms.get(room)??new Map();entries.delete(attempt);
  entries.set(attempt,{attempt,reason:code,name:String(name??'').replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,40),detail:String(detail??'').replace(/[^a-z0-9 ._-]/gi,'').slice(0,24),at:this.now()});
  while(entries.size>this.perRoom)entries.delete(entries.keys().next().value);
  this.rooms.set(room,entries);return true;
 }
 // The same tab got in after all: its notice disappears.
 clear(room,attempt){const entries=this.rooms.get(room);if(!entries||!entries.delete(String(attempt??'')))return false;if(!entries.size)this.rooms.delete(room);return true;}
 dismiss(room,attempt){return this.clear(room,attempt);}
 list(room){this.prune();return [...(this.rooms.get(room)?.values()??[])].map(entry=>({...entry,text:joinFailureReasons[entry.reason]}));}
}
