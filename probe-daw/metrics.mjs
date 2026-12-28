// Shared evaluation of the measurement data (teacher qa-host.json, student qa-guest.json). No clock sync needed:
// teacher numbers use the teacher page clock, student numbers the student page clock, loss is joined by (id, seq).
// stats row: [t,fw,fh,fps,framesDecoded,jbDelay,jbEmitted,decodeTime,freezeCount,freezeDur,framesDropped,packetsLost,
//             packetsReceived,nack,pli,tileW,tileH,rtt,candidateType,bytesReceived,processingDelay,decoder]
// ci/rx row: [t,id,seq,kind,action,code,xy,(ci only) noticePaused,leaseAge]   dom row: [t,type,code,trusted,notice,leaseAge]
export const q=(a,p)=>{const s=a.filter(x=>x!=null&&Number.isFinite(x)).sort((x,y)=>x-y);return s.length?s[Math.min(s.length-1,Math.floor(p*s.length))]:null;};
const r1=x=>x==null?null:Math.round(x*10)/10;
export function statsSummary(st,a=-Infinity,b=Infinity){const s=(st??[]).filter(x=>x[0]>=a&&x[0]<=b);if(s.length<2)return null;
 const f=s[0],l=s.at(-1),d=i=>(+l[i]||0)-(+f[i]||0),res={};for(const x of s){const k=x[1]+'x'+x[2];res[k]=(res[k]??0)+1;}
 return{proben:s.length,sek:Math.round((l[0]-f[0])/1000),fpsMedian:r1(q(s.map(x=>x[3]),.5)),fpsP10:r1(q(s.map(x=>x[3]),.1)),
  aufloesung:Object.entries(res).sort((x,y)=>y[1]-x[1]).map(([k,v])=>k+' '+Math.round(v/s.length*100)+'%').join(', '),
  jitterPufferMs:d(6)>0?Math.round(d(5)/d(6)*1000):null,dekodierMsProBild:d(4)>0?r1(d(7)/d(4)*1000):null,
  freezes:d(8),freezeSek:r1(d(9)),bilderVerworfen:d(10),paketeVerloren:d(11),paketeEmpfangen:d(12),nack:d(13),pli:d(14),
  kbps:Math.round(d(19)*8/Math.max(1,l[0]-f[0])),rttMs:r1(q(s.map(x=>x[17]==null?null:x[17]*1000),.5)),pfad:l[18],kachel:l[15]+'x'+l[16],decoder:l[21]};}
export function pauses(lease,notice,pause){
 const gaps=[];for(let i=1;i<(lease??[]).length;i++){const g=lease[i]-lease[i-1];if(g>=1500)gaps.push([lease[i-1],g]);}
 const long=gaps.filter(g=>g[1]>=6000),eps=[];let on=null;for(const [t,txt] of notice??[]){const p=/pausiert/.test(txt);if(p&&on==null)on=t;else if(!p&&on!=null){eps.push([on,t-on]);on=null;}}
 return{leaseGaps1_5s:gaps.length,leaseGaps6s:long.length,leaseGap6sSumSek:r1(long.reduce((a,g)=>a+g[1],0)/1000),leaseGapMaxSek:r1(Math.max(0,...gaps.map(g=>g[1]))/1000),
  pauseNachrichten:(pause??[]).length,hinweisPausiert:eps.length,hinweisSek:r1(eps.reduce((a,e)=>a+e[1],0)/1000),gaps:gaps.slice(0,60),hinweise:eps};}
export const phaseOf=(phases,t)=>{let p='start';for(const [pt,name] of phases??[])if(pt<=t)p=name;return p;};
// teacher side only: DOM input on the picture vs control-input actually sent
export function hostDrops(dom,ci,phases){const used=new Set(),out=[];let n=0;
 for(const [t,type,code] of dom??[]){const kind=type.startsWith('key')?'key':'pointer',act=type.endsWith('down')?'down':'up';n++;
  const i=(ci??[]).findIndex((c,j)=>!used.has(j)&&c[3]===kind&&c[4]===act&&(kind!=='key'||c[5]===code)&&c[0]>=t-50&&c[0]<=t+400);
  if(i>=0)used.add(i);else out.push({t,phase:phaseOf(phases,t),type,code});}
 return{eingaben:n,nichtGesendet:out.length,liste:out.slice(0,40)};}
export function transitLoss(ci,rx,phases){const got=new Set((rx??[]).map(r=>r[1]+':'+r[2])),by={},lost=[];
 for(const c of ci??[]){if(c[3]==='heartbeat')continue;const k=c[3]+'-'+c[4];by[k]??={gesendet:0,angekommen:0};by[k].gesendet++;if(got.has(c[1]+':'+c[2]))by[k].angekommen++;else if(c[4]!=='move')lost.push({t:c[0],phase:phaseOf(phases,c[0]),id:String(c[1]).slice(0,8),seq:c[2],art:c[3]+' '+c[4]+' '+(c[5]??''),pauseHinweis:!!c[7],leaseAlterMs:c[8]});}
 return{proArt:by,verloren:lost.length,liste:lost.slice(0,60)};}
// student side: page arrival -> what macOS delivered to the target window (only while it was open and in front)
export function osDelivery(g){const lines=(g.input??[]).map(l=>l.split(' ')),origin=g.origin,ep=t=>(origin+t)/1000;
 const downs=lines.filter(f=>f[1]==='down'&&f[2]==='Left').map(f=>+f[0]),keys=lines.filter(f=>f[1]==='keydown').map(f=>+f[0]);
 const lock=g.marks?.find(m=>m[1]==='lock')?.[0],unlock=g.marks?.find(m=>m[1]==='unlock')?.[0];
 const inTarget=e=>(g.targets??[]).some(([a,b])=>e>=a+1&&e<=(b??Infinity)-0.5)&&!(lock&&unlock&&e>=ep(lock)-1&&e<=ep(unlock)+3);
 const usedD=new Set(),usedK=new Set(),miss=[];let nP=0,nK=0;
 for(const r of g.rx??[]){const e=ep(r[0]);if(!inTarget(e))continue;
  if(r[3]==='pointer'&&r[4]==='down'){nP++;const i=downs.findIndex((t,j)=>!usedD.has(j)&&t>=e-0.05&&t<=e+1.5);if(i>=0)usedD.add(i);else miss.push({t:r[0],phase:phaseOf(g.phases,r[0]),seq:r[2],art:'Klick',xy:r[6]});}
  if(r[3]==='key'&&r[4]==='down'&&!/^(Shift|Meta|Control|Alt)/.test(r[5])){nK++;const i=keys.findIndex((t,j)=>!usedK.has(j)&&t>=e-0.05&&t<=e+1.5);if(i>=0)usedK.add(i);else miss.push({t:r[0],phase:phaseOf(g.phases,r[0]),seq:r[2],art:'Taste '+r[5]});}}
 return{klicksSeite:nP,klicksSystem:usedD.size,tastenSeite:nK,tastenSystem:usedK.size,fehlend:miss.slice(0,40),hinweis:'nur solange das Zielfenster offen war, ohne Sperrphase; Cmd-Kombinationen erscheinen teils nur als keyequiv'};}
export function rttSummary(probes,kind){const ok=(probes??[]).filter(p=>p.kind===kind&&Number.isFinite(p.rtt)),all=(probes??[]).filter(p=>p.kind===kind);
 return{n:all.length,ok:ok.length,medianMs:q(ok.map(p=>p.rtt),.5),p95Ms:q(ok.map(p=>p.rtt),.95),minMs:q(ok.map(p=>p.rtt),0),maxMs:q(ok.map(p=>p.rtt),1),
  empfangMedianMs:q(ok.map(p=>p.recv),.5),fehler:all.filter(p=>!Number.isFinite(p.rtt)).map(p=>p.err).slice(0,10)};}

// Outbound rates come from byte-counter differences within the same RTP stream.
export function screenSendSummary(rows){
 const screen=(rows??[]).filter(row=>row[12]?.kind==='screen');
 if(!screen.length)return null;
 const count=values=>Object.fromEntries([...new Set(values)].map(value=>[value,values.filter(item=>item===value).length]));
 const dimensions=(w,h)=>w>0&&h>0?w+'×'+h:'unbekannt';
 const previous=new Map(),rates=[];
 for(const row of screen){
  const stream=row[12].stream;
  const before=previous.get(stream);
  previous.set(stream,row);
  if(!before)continue;
  const elapsed=row[0]-before[0],bytes=row[7]-before[7];
  if(elapsed>0&&elapsed<=5000&&bytes>=0)rates.push(bytes*8/elapsed);
 }
 return {
  samples:screen.length,
  capture:count(screen.map(row=>dimensions(row[12].captureWidth,row[12].captureHeight))),
  encoded:count(screen.map(row=>dimensions(row[2],row[3]))),
  limitations:count(screen.map(row=>row[5]??'unbekannt')),
  scales:count(screen.map(row=>row[12].scale??'unbekannt')),
  maxKbps:count(screen.map(row=>row[12].maxBitrate==null?'unbekannt':Math.round(row[12].maxBitrate/1000))),
  degradation:count(screen.map(row=>row[12].degradation??'unbekannt')),
  targetKbpsMedian:r1(q(screen.map(row=>row[12].targetBitrate==null?null:row[12].targetBitrate/1000),.5)),
  sentKbpsMedian:r1(q(rates,.5))
 };
}
