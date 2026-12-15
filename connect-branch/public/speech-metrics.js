const counters=['packetsReceived','packetsDiscarded','totalSamplesReceived','concealedSamples','concealmentEvents','jitterBufferEmittedCount'];
const measurements=['jitterBufferDelay','jitterBufferTargetDelay','jitterBufferMinimumDelay','totalAudioEnergy','totalSamplesDuration'];
const count=value=>Number.isSafeInteger(value)&&value>=0?value:undefined;
const positive=value=>Number.isFinite(value)&&value>=0?value:undefined;
const sum=(rows,key)=>rows.length&&rows.every(row=>row[key]!==undefined)?rows.reduce((n,row)=>n+row[key],0):undefined;
export class SpeechMetrics {
 constructor(){this.history=new Map();this.rows=[];}
 update(stats,tracks,now){
  const reports=[...stats.values()].filter(report=>report.type==='inbound-rtp'&&(report.kind??report.mediaType)==='audio'),history=new Map();this.rows=[];
  for(const track of tracks){
   const matched=reports.filter(report=>typeof report.trackIdentifier==='string'&&report.trackIdentifier.length>0?report.trackIdentifier===track.trackId:track.mid!==null&&track.mid!==undefined&&report.mid===track.mid),rows=[];
   for(const report of matched){
    if(typeof report.id!=='string')continue;const codec=stats.get(report.codecId),key=track.trackId+':'+report.id,previous=this.history.get(key),raw=Object.fromEntries(counters.map(name=>[name,count(report[name])]));
    raw.packetsLost=Number.isSafeInteger(report.packetsLost)?report.packetsLost:undefined;for(const name of measurements)raw[name]=positive(report[name]);raw.jitter=positive(report.jitter);
    const reset=!!previous&&[...counters,...measurements].some(name=>raw[name]!==undefined&&previous.raw[name]!==undefined&&raw[name]<previous.raw[name]);
    const currentTimestamp=Number.isFinite(report.timestamp)?report.timestamp:undefined,ordered=previous&&currentTimestamp!==undefined&&previous.timestamp!==undefined&&currentTimestamp>previous.timestamp&&now>previous.at;
    let interval;
    if(ordered&&!reset){const delta={};for(const name of [...counters,...measurements])delta[name]=raw[name]!==undefined&&previous.raw[name]!==undefined?raw[name]-previous.raw[name]:undefined;interval={...delta,ms:now-previous.at};}
    // An older asynchronous report has no authority to replace current history.
    if(previous&&currentTimestamp!==undefined&&previous.timestamp!==undefined&&currentTimestamp<=previous.timestamp){history.set(key,previous);rows.push({...previous.view,interval:undefined});continue;}
    const view={...raw,codec:codec?.mimeType,interval,reset};history.set(key,{trackId:track.trackId,at:now,timestamp:currentTimestamp,raw,view});rows.push(view);
   }
   const totals=Object.fromEntries([...counters,'packetsLost'].map(name=>[name,sum(rows,name)])),intervals=rows.every(row=>row.interval)?rows.map(row=>row.interval):[];
   const emitted=sum(intervals,'jitterBufferEmittedCount'),delay=sum(intervals,'jitterBufferDelay'),samples=sum(intervals,'totalSamplesReceived'),concealed=sum(intervals,'concealedSamples');
   const target=sum(intervals,'jitterBufferTargetDelay'),minimum=sum(intervals,'jitterBufferMinimumDelay');
   // Browser-reported energy can remain zero with a muted playback element
   // even while an independent Web Audio sink receives nonzero PCM.
   const energy=sum(intervals,'totalAudioEnergy'),browserReportedDurationSeconds=sum(intervals,'totalSamplesDuration');
   const browserReportedRms=browserReportedDurationSeconds>0&&energy!==undefined&&energy<=browserReportedDurationSeconds?Math.sqrt(energy/browserReportedDurationSeconds):undefined;
   // Target minus network minimum can include sync or an explicit buffer hint.
   // It is not proof of A/V sync delay, device delay or end-to-end latency.
   const targetBufferMs=emitted>0&&target!==undefined?1000*target/emitted:undefined,minimumBufferMs=emitted>0&&minimum!==undefined?1000*minimum/emitted:undefined;
   this.rows.push({trackId:track.trackId,matched:rows.length>0,intervalPacketsReceived:intervals.length?sum(intervals,'packetsReceived'):undefined,intervalSamplesReceived:intervals.length?sum(intervals,'totalSamplesReceived'):undefined,...totals,codecs:[...new Set(rows.map(row=>row.codec).filter(Boolean))],reset:rows.some(row=>row.reset),intervalMs:intervals.length?Math.max(...intervals.map(row=>row.ms)):undefined,concealedPercent:samples>0&&concealed!==undefined&&concealed<=samples?100*concealed/samples:undefined,bufferMs:emitted>0&&delay!==undefined?1000*delay/emitted:undefined,browserReportedRms,browserReportedDurationSeconds,targetBufferMs,minimumBufferMs,targetAboveMinimumMs:targetBufferMs!==undefined&&minimumBufferMs!==undefined&&targetBufferMs>=minimumBufferMs?targetBufferMs-minimumBufferMs:undefined,jitterMs:rows.length&&rows.every(row=>row.jitter!==undefined)?1000*Math.max(...rows.map(row=>row.jitter)):undefined});
  }
  this.history=history;return this.rows;
 }
 summary(){const rows=this.rows;return{speechCodecs:[...new Set(rows.flatMap(row=>row.codecs))],speechPackets:rows.length&&rows.every(row=>row.packetsReceived!==undefined)?rows.reduce((n,row)=>n+row.packetsReceived,0):undefined};}
 forget(trackId){this.rows=this.rows.filter(row=>row.trackId!==trackId);for(const [id,entry]of this.history)if(entry.trackId===trackId)this.history.delete(id);}
 snapshot(){return this.rows;}
 clear(){this.history.clear();this.rows=[];}
}
const shown=value=>value===undefined?'nicht verfügbar':String(value);
export function speechQualityLabel(row){
 if(!row?.matched)return 'Sprachdiagnose: Browserstatistik noch nicht zugeordnet.';
 const interval=row.reset?'Messzähler neu begonnen':row.intervalMs===undefined?'Messintervall wird aufgebaut':`Messabschnitt ${(row.intervalMs/1000).toFixed(1)} s: Ersatzsamples ${row.concealedPercent===undefined?'nicht verfügbar':row.concealedPercent.toFixed(2)+' %'}, Puffer Ø ${row.bufferMs===undefined?'nicht verfügbar':Math.round(row.bufferMs)+' ms'}`;
 return `RTP (${row.codecs.join(', ')||'Codec nicht verfügbar'}): ${shown(row.packetsReceived)} Pakete · Verlustmeldung ${shown(row.packetsLost)} · verworfen ${shown(row.packetsDiscarded)}. ${interval}. Jitter ${row.jitterMs===undefined?'nicht verfügbar':Math.round(row.jitterMs)+' ms'}. Verlauf: ${shown(row.concealedSamples)} Samples ersetzt, ${shown(row.concealmentEvents)} Ersatzereignisse.`;
}
