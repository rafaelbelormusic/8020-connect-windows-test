export class RoomHealth {
  constructor(now=()=>performance.now()){this.now=now;this.backlogs=new Map();}
  noteBacklog(id){this.backlogs.set(id,this.now());if(this.backlogs.size>16)this.backlogs.delete(this.backlogs.keys().next().value);}
  recentBacklog(id){const age=this.now()-this.backlogs.get(id);return Number.isFinite(age)&&age>=0&&age<=2000;}
  forget(id){this.backlogs.delete(id);}
  hasBacklog(ids){const active=new Set(ids),now=this.now();for(const [id,at]of this.backlogs)if(!active.has(id)||now<at||now-at>2000)this.backlogs.delete(id);return this.backlogs.size>0;}
}
export function roomStatus({state,closed=false,peers=[],backlog=false}){
  if(closed||state==='ended'||state==='stopped')return 'Raumzugang beendet. Bitte erneut beitreten.';
  if(state==='waiting')return 'Du bist im Warteraum';
  if(state==='config-loading')return 'Raumzugang gespeichert · Verbindungseinstellungen werden geladen.';
  if(state==='config-waiting')return 'Verbindungseinstellungen noch nicht verfügbar · neuer Versuch folgt automatisch. Raumzugang bleibt gespeichert.';
  if(state!=='ready'&&peers.some(peer=>peer.connected))return 'Serververbindung unterbrochen · Wiederverbindung läuft. Bestehenden Ton und Bild am Empfang prüfen.';
  if(state==='reconnecting')return 'Unterbrochen · Wiederverbindung läuft. Währenddessen wird kein Ton zugestellt.';
  if(state==='authenticating')return 'Raumzugang wird bestätigt. Noch keine Medienverbindung.';
  if(state!=='ready')return 'Raumverbindung wird hergestellt.';
  if(!peers.length)return '';
  if(!peers.every(peer=>peer.connected))return 'Raumzugang aktiv · Medienverbindung noch nicht mit allen Gegenstellen hergestellt';
  if(peers.some(peer=>peer.audioUnresponsive))return 'Audio-Datenkanal antwortet nicht rechtzeitig. Ton kann unterbrochen sein.';
  if(peers.some(peer=>peer.audioStarved))return 'Aufnahme läuft bei der Gegenstelle, aber frische Musik fehlt am Empfang. Verbindung prüfen.';
  if(peers.some(peer=>peer.audioInterrupted))return 'Musikpakete fehlen oder kommen verspätet an. Verbindungsqualität prüfen.';
  if(backlog)return 'Zuletzt gemeldet: Musikpakete wegen Sendestau ausgelassen. Verlauf unter Verbindungsqualität.';
  return '';
}

export function peerMediaHealth(peer,now=performance.now()){
 const flow=peer.background?peer.protocolStats:peer.receiver?.flow?.();
 const probe=peer.background?peer.probeMetrics:peer.probe?.metrics();
 const stale=peer.background&&peer.workerStatsAt!==undefined&&(!Number.isFinite(peer.workerStatsAt)||now<peer.workerStatsAt||now-peer.workerStatsAt>2500);
 // Measured on Windows over a relay: at 190-330 ms round trip lossless packets expire on
 // the way while the control channel on the same link works; a rebuild cannot help.
 return{replied:Number.isFinite(probe?.replyAgeMs)&&probe.replyAgeMs<2000,farRoute:Number.isFinite(peer.rtt)&&peer.rtt>=150,connected:peer.pc.connectionState==='connected'&&peer.pcm?.readyState==='open'&&peer.control?.readyState==='open',audioUnresponsive:!!probe?.unresponsive||!!stale,audioStarved:!!flow?.stalledSources?.length,audioInterrupted:!!flow?.interruptedSources?.length};
}
