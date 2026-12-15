// Time the HD playout of a peer had no received audio, per log interval (5.12.2026). Opus already logs concealed samples;
// with this the daily evaluation can give HD the same "missing audio" share. Counted per mounted HD source of the peer:
// two sources rendering fully for 1 s are 1 s of HD and 0 ms empty. Counters that go backwards (new channel or player),
// a changed number of sources or a gap of more than maxGapMs start again without a value.
export class HdEmptyMeter{
 constructor({maxGapMs=15000}={}){this.maxGapMs=maxGapMs;this.last=new Map();}
 reset(){this.last.clear();}
 // key: who and where (e.g. 'row:'+peer id); audioMs: cumulative rendered audio of that peer's HD playout; sources: unmuted
 // HD sources mounted now; now: ms. Returns {ms, emptyMs} for the time since the previous sample, or null.
 sample(key,audioMs,sources,now){
  const ok=Number.isFinite(audioMs)&&audioMs>=0&&Number.isInteger(sources)&&sources>0&&Number.isFinite(now);
  const last=this.last.get(key);if(!ok){this.last.delete(key);return null;}
  this.last.set(key,{audioMs,sources,now});if(this.last.size>32)this.last.delete(this.last.keys().next().value);
  if(!last||last.sources!==sources||audioMs<last.audioMs||now<=last.now||now-last.now>this.maxGapMs)return null;
  const ms=now-last.now,played=(audioMs-last.audioMs)/sources;
  return{ms:Math.round(ms),emptyMs:Math.round(Math.max(0,Math.min(ms,ms-played)))};
 }
}
