// Usage: node unterricht-report.mjs <dir> [strict] [planned guests, e.g. linux,windows,mac]
// Missing or invalid reports always fail. strict=1 also fails on unmet measurements.
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2] || 'all';
const STRICT = process.argv[3] === '1';
const standardGuests = ['linux', 'windows', 'mac'];
const knownGuests = [...standardGuests, 'android'];
const plan = process.argv[4] ?? standardGuests.join(',');
const requested = plan.split(',').map(role => role.trim());
const planned = ['host', ...knownGuests.filter(role => requested.includes(role))];
const GUESTS = planned.slice(1);
const fullRun = standardGuests.every(role => planned.includes(role));
const title = fullRun ? 'Unterrichts-Gesamttest' : 'Unterrichts-Teillauf';
const coverage = {
  geplanteRollen: planned,
  vollstaendig: fullRun,
  strikt: STRICT,
};
const errors = [];
const files = new Map(planned.map(role => [role, []]));

function collectReports(directory) {
  let entries;
  try {
    entries = fs.readdirSync(directory, { withFileTypes: true });
  } catch (error) {
    errors.push(`Berichtsordner nicht lesbar: ${path.relative(dir, directory) || '.'} (${error.code})`);
    return;
  }
  for (const entry of entries) {
    const file = path.join(directory, entry.name);
    const match = /^ut-(\w+)\.json$/.exec(entry.name);
    if (match) {
      const role = match[1];
      if (files.has(role)) files.get(role).push({ file, regular: entry.isFile() });
      else errors.push(`${role}: Messbericht für diese Rolle war nicht geplant.`);
    } else if (entry.isDirectory()) {
      collectReports(file);
    }
  }
}

function readReport(role, { file, regular }) {
  let raw;
  try {
    if (!regular) throw new Error('not a regular file');
    raw = new TextDecoder('utf-8', { fatal: true }).decode(fs.readFileSync(file));
  } catch {
    errors.push(`${role}: Messbericht ist nicht lesbar (${path.relative(dir, file)}).`);
    return;
  }
  if (!raw.trim()) {
    errors.push(`${role}: Messbericht ist leer.`);
    return;
  }

  let record;
  try {
    record = JSON.parse(raw);
  } catch {
    errors.push(`${role}: Messbericht enthält ungültiges JSON.`);
    return;
  }
  const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  if (!object(record) || record.role !== role || !object(record.chs)
      || (role === 'host' && (!object(record.sched) || !object(record.freq)
        || !Number.isFinite(record.start) || !Array.isArray(record.sched.ton)
        || !Array.isArray(record.sched.lat)
        || GUESTS.some(guest => !Array.isArray(record.sched.echoOpus?.[guest])
          || !Array.isArray(record.sched.echoSpeech?.[guest]))))) {
    errors.push(`${role}: Messbericht hat kein gültiges Format oder meldet die falsche Rolle.`);
    return;
  }
  return record;
}

const R = {};
if (requested.some(role => !knownGuests.includes(role)) || new Set(requested).size !== requested.length) {
  errors.push('Ungültiger Gästeplan: Erlaubt sind linux, windows, mac und android, jede Rolle höchstens einmal.');
} else {
  collectReports(dir);
  for (const [role, reports] of files) {
    if (reports.length === 0) errors.push(`${role}: Messbericht fehlt.`);
    else if (reports.length > 1) errors.push(`${role}: Messbericht liegt doppelt vor (${reports.length} Dateien).`);
    else {
      const report = readReport(role, reports[0]);
      if (report) R[role] = report;
    }
  }
}

if (errors.length) {
  const out = { ...coverage, bestanden: false, pruefungenBestanden: false, berichtsfehler: errors };
  fs.writeFileSync('ergebnis.json', JSON.stringify(out, null, 1));
  console.log(`## ${title} · Messberichte unvollständig oder ungültig\n\n${errors.map(error => '- ' + error).join('\n')}`);
  process.exit(1);
}
const H = R.host;
const S=H.sched,START=H.start,FREQ=H.freq,T=s=>START+s*1000;
const med=a=>{const s=a.filter(x=>x!=null&&Number.isFinite(x)).sort((x,y)=>x-y);return s.length?s[s.length>>1]:null;};
const sd=a=>{if(a.length<2)return null;const m=a.reduce((x,y)=>x+y,0)/a.length;return Math.sqrt(a.reduce((x,y)=>x+(y-m)**2,0)/(a.length-1));};
const q=(a,p)=>{const s=[...a].sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.floor(p*s.length))];};const r1=x=>x==null?null:Math.round(x*10)/10,r2=x=>x==null?null:Math.round(x*100)/100;
const rows=(ch,a,b)=>(ch?.rows||[]).filter(r=>r[0]>=T(a)&&r[0]<T(b));
// who is on a received channel: its frequency in the tone phase, nearest nominal within 25 Hz
const who=ch=>{const f=med(rows(ch,S.ton[0],S.still?S.still[0]:S.ton[1]).filter(r=>r[2]).map(r=>r[2]));if(!f)return null;let best=null;for(const [k,v] of Object.entries(FREQ))if(Math.abs(f-v)<25&&(!best||Math.abs(f-v)<Math.abs(f-FREQ[best])))best=k;return best;};
const livePcSamples=(J,pc,a,b)=>pc==null?0:(J.video||[]).filter(([t,v])=>t>=T(a)&&t<T(b)&&v.some(x=>x.pc===pc)).length;
const scoreChan=(J,c,a,b)=>{const rs=rows(c,a,b);return [livePcSamples(J,c.info?.pc,a,b),rs.filter(r=>r[1]!=null&&r[1]>-60).length,rs.filter(r=>r[2]!=null).length,c.info?.pc??-1];};
const better=(x,y)=>{for(let i=0;i<x.length;i++)if(x[i]!==y[i])return x[i]>y[i];return false;};
const chanOf=(J,peer,a=S.ton[0],b=S.ton[1])=>{const r=chanOf0(J,peer,a,b);if(r||J!==H)return r;const known=new Set(Object.entries(H.chs||{}).filter(([,c])=>c.info?.remote&&who(c)).map(([k])=>k)),rest=Object.entries(H.chs||{}).filter(([k,c])=>c.info?.remote&&!known.has(k)&&rows(c,a,b).length),miss=GUESTS.filter(g=>!chanOf0(H,g,a,b));if(miss.length!==1||miss[0]!==peer||!rest.length)return null;let best=null;for(const [k,c] of rest){const sc=scoreChan(H,c,a,b);if(!best||better(sc,best[2]))best=[k,c,sc];}return rest.length===1||best&&best[2][0]>0?{key:best[0],ch:best[1],geraten:true}:null;};
const chanOf0=(J,peer,a=S.ton[0],b=S.ton[1])=>{let best=null;for(const [k,c] of Object.entries(J.chs||{}))if(c.info?.remote&&who(c)===peer){const sc=scoreChan(J,c,a,b);if(!best||better(sc,best[2]))best=[k,c,sc];}return best?{key:best[0],ch:best[1]}:null;};
// Mac app as host on a 3-core cloud Mac (VM): about a quarter of its 1-s analysis windows have gaps (16.12.2026, runs 1-3, with and
// without a screen share), so 100 valid windows of about 146 are asked there instead of 120
const MINWIN=H.browser==='mac-app'?100:120;
const checks=[],add=(gruppe,was,soll,ist,ok,info=false)=>checks.push({gruppe,was,soll,ist,ok:ok===null?null:!!ok,info});
const out={...coverage,build:H.build,base:H.base,start:new Date(START).toISOString(),sched:S,teilnehmer:{},ergebnisse:{}};
for(const [k,J] of Object.entries(R))out.teilnehmer[k]={browser:J.browser,ua:J.ua,cpuModel:J.cpuModel??null,quelle:J.quelle,haken:J.hook,ende:J.ende,fehler:J.fehler?.slice(0,5)};
// ---------- 1 waiting room
for(const g of GUESTS){const W=R[g].warteraum||{},st=(R[g].states||[]).filter(s=>s[0]>=S.ton[0]&&s[0]<=S.end),drops=st.filter(s=>!s[1]||s[2]).length;
 add('Warteraum',`${g}: „Verlassen“ im Warteraum führt zu`,'Raumlink /room/<raum>',!W.anklopfen1?.wartet?'ungültig: stand vor dem Verlassen nicht im Warteraum':W.verlassen?W.verlassen.ziel+' ('+W.verlassen.pfad+')'+(W.verlassen.eigenerRaum?' (Rolle '+W.verlassen.eigenerRaum+')':''):'nicht gelaufen',W.anklopfen1?.wartet&&W.verlassen?.ziel==='raumlink');
 add('Warteraum',`${g}: Wartezeit bis Einlass`,'≥ 60 s',W.gewartetS!=null?W.gewartetS+' s':'—',W.gewartetS>=60);
 add('Warteraum',`${g}: eingelassen und drin geblieben`,'eingelassen, 0 Aussetzer',`${W.eingelassen?'eingelassen':'NICHT eingelassen'}, ${drops} von ${st.length} Proben draußen, Ende ${R[g].ende_zustand?.inCall?'im Raum':'nicht im Raum'}`,W.eingelassen&&drops===0&&st.length>0&&R[g].ende_zustand?.inCall);}
// ---------- 2 sound: level both ways, pitch, round trip, audio clock
const pitch=(ch,nom,a=S.ton[0],b=S.still?S.still[0]:S.ton[1])=>{const all=rows(ch,a,b),c=all.filter(r=>r[2]&&!r[3]&&!r[5]).map(r=>1200*Math.log2(r[2]/nom)),inn=c.filter(x=>Math.abs(x)<=10).length;return {n:c.length,innen10ct:c.length?Math.round(100*inn/c.length):null,fenster:all.length,luecken:all.filter(r=>r[5]).length,spruenge:all.reduce((a,r)=>a+(r[6]||0),0),median:r2(med(c)),sd:r2(sd(c)),maxAbs:r2(c.length?Math.max(...c.map(Math.abs)):null)};};
for(const g of GUESTS){const G=R[g],tEnd=S.still?S.still[0]:S.ton[1],hc=chanOf(G,'host',S.ton[0],tEnd),gc=chanOf(H,g,S.ton[0],tEnd);
 const lvG=med(rows(hc?.ch,S.ton[0],tEnd).map(r=>r[1])),lvH=med(rows(gc?.ch,S.ton[0],tEnd).map(r=>r[1]));
 add('Ton',`${g} hört Gastgeber (Pegel)`,'> −40 dBFS',lvG!=null?r1(lvG)+' dBFS':'kein Kanal',lvG!=null&&lvG>-40);
 add('Ton',`Gastgeber hört ${g} (Pegel)`,'> −40 dBFS',lvH!=null?r1(lvH)+' dBFS'+(gc?.geraten?' (Kanal per Ausschluss, Ton nicht erkennbar)':''):'kein Kanal',lvH!=null&&lvH>-40);
 const ownOf=J=>Object.values(J.chs||{}).find(c=>c.info?.own),p1=pitch(hc?.ch,FREQ.host),p2=pitch(gc?.ch,FREQ[g]),b1=pitch(ownOf(H),FREQ.host),b2=pitch(ownOf(G),FREQ[g]);
 // guest alone (host silent, last 40 s of the tone phase): what an echo filter that holds the guest back while the host sounds costs
 if(S.still){const gcStill=chanOf(H,g,S.still[0]+3,S.still[1]),p3=pitch(gcStill?.ch,FREQ[g],S.still[0]+3,S.still[1]),lv3=med(rows(gcStill?.ch,S.still[0]+3,S.still[1]).map(r=>r[1]));out.ergebnisse['gastAllein_'+g]={pegel:r1(lv3),tonhoehe:p3};
  add('Tonhöhe',`${g}→Gastgeber, Gastgeber still (${S.still[1]-S.still[0]-3} s)`,'> −40 dBFS, |Median| ≤ 10 ct, ≥ 90 % in ±10 ct',p3.n?`${r1(lv3)} dBFS, ${p3.median} ct, ${p3.innen10ct} % in ±10 ct, SD ${p3.sd} ct`:(lv3!=null?r1(lv3)+' dBFS, ':'')+'keine Fenster',lv3!=null&&lv3>-40&&p3.n>=20&&Math.abs(p3.median)<=10&&p3.innen10ct>=90);}
 out.ergebnisse['tonhoehe_'+g]={hostZuGast:p1,gastZuHost:p2,bodenSenderHost:b1,bodenSenderGast:b2};
 for(const [lbl,p,nom,b] of [[`Gastgeber→${g}`,p1,FREQ.host,b1],[`${g}→Gastgeber`,p2,FREQ[g],b2]])
  add('Tonhöhe',`${lbl} ${nom} Hz über ${(S.still?S.still[0]:S.ton[1])-S.ton[0]} s, beide spielen`,'|Median| ≤ 10 ct, ≥ 90 % der 1-s-Fenster in ±10 ct, ≥ '+MINWIN+' Fenster',p.n?`${p.median} ct, ${p.innen10ct} % in ±10 ct, SD ${p.sd} ct (Sender selbst ${b.sd??'—'} ct), max ${p.maxAbs} ct, ${p.n} von ${p.fenster} Fenstern gültig (${p.luecken} mit Messlücke), ${p.spruenge??0} Sprünge/Knackser`:'keine Fenster',p.n>=MINWIN&&Math.abs(p.median)<=10&&p.innen10ct>=90);
 // round trip: host click (own channel) -> guest answers on hearing it -> answer on the guest's channel at the host
 const hcLat=chanOf(G,'host',S.lat[0],S.lat[1]+3),gcLat=chanOf(H,g,S.lat[0],S.lat[1]+3);
 const own=Object.values(H.chs).find(c=>c.info?.own),sent=(own?.clicks||[]).filter(c=>c[1]>=T(S.lat[0])&&c[1]<T(S.lat[1]+2)).map(c=>c[0]),got=(gcLat?.ch.clicks||[]).filter(c=>c[1]>=T(S.lat[0])&&c[1]<T(S.lat[1]+3)).map(c=>c[0]);
 // the guest's own reaction (host click heard -> answer in its own outgoing mix, same clock) is taken off
 const gOwn=Object.values(G.chs).find(c=>c.info?.own),heard=(hcLat?.ch.clicks||[]).filter(c=>c[1]>=T(S.lat[0])&&c[1]<T(S.lat[1]+2)).map(c=>c[0]),ans=(gOwn?.clicks||[]).filter(c=>c[1]>=T(S.lat[0])&&c[1]<T(S.lat[1]+3)).map(c=>c[0]);
 const react=[];for(const a of ans){const h=heard.filter(x=>x<a&&a-x<.5).pop();if(h!=null)react.push((a-h)*1000);}const rx=med(react)??0;
 const raw=[];for(const r of got){const s=sent.filter(x=>x<r-.01&&r-x<1.5).pop();if(s!=null)raw.push((r-s)*1000);}const rt=raw.map(x=>x-rx);
 out.ergebnisse['rundlauf_'+g]={klicksGesendet:sent.length,antworten:got.length,rohMs:raw.map(x=>Math.round(x)),gastReaktionMs:react.map(x=>Math.round(x)),ms:rt.map(x=>Math.round(x))};
 add('Latenz',`Rundlauf Gastgeber→${g}→Gastgeber (Klick)`,'≥ 10 Antworten (Wert informativ)',rt.length?`Median ${Math.round(med(rt))} ms (IQR ${Math.round(q(rt,.25))}–${Math.round(q(rt,.75))}), ${rt.length} von ${sent.length}, Gast-Reaktion ${Math.round(rx)} ms abgezogen`:`0 von ${sent.length} Klicks beantwortet`,rt.length>=10);}
for(const [k,J] of Object.entries(R)){const a=J.clock?.find(c=>c.label==='ton'),b=J.clock?.find(c=>c.label==='ende');if(!a||!b||a.ctx==null||b.ctx==null){add('Audiotakt',`${k}: AudioContext gegen performance.now`,'±0,3 %','nicht gemessen',null);continue;}
 const dt=(b.perf-a.perf)/1000,d=((b.ctx-a.ctx)/dt-1)*100,app=(b.app||[]).map((x,i)=>a.app?.[i]!=null?r2(((x-a.app[i])/dt-1)*100):null);out.ergebnisse['takt_'+k]={prozent:+d.toFixed(3),appKontexte:app,sekunden:Math.round(dt),sr:a.sr};
 add('Audiotakt',`${k}: AudioContext gegen performance.now (${Math.round(dt)} s, ${a.sr} Hz)`,'±0,3 %',`${d.toFixed(3)} %`+(app.length?` (App-Kontexte ${app.join(', ')} %)`:''),Math.abs(d)<=.3&&app.every(x=>x==null||Math.abs(x)<=.3));}
// ---------- 3 echo: the guest plays what it receives into its own microphone (simulated speaker, -6 dB, 15 ms)
const ownH=Object.values(H.chs).find(c=>c.info?.own);
for(const [mode,slots,lbl] of [['opus',S.echoOpus,'Ungefiltert (opus)'],['speech',S.echoSpeech,'Gefiltert (speech)']])for(const g of GUESTS){const [a,b]=slots[g],G=R[g],gc=chanOf(H,g,a+10,b-1),loop=Object.values(G.chs).find(c=>c.info?.loop);
 const back=med(rows(gc?.ch,a+10,b-1).map(r=>r[1])),mic=med(rows(loop,a+10,b-1).map(r=>r[1])),send=med(rows(ownH,a+10,b-1).map(r=>r[1])),gm=(G.states||[]).filter(s=>s[0]>=a&&s[0]<b).map(s=>s[3]);
 out.ergebnisse[`echo_${mode}_${g}`]={zurueckBeimHost:r1(back),schleifeAmGastMikro:r1(mic),gastgeberSendet:r1(send),daempfung:back!=null&&mic!=null?r1(mic-back):null,gastModus:[...new Set(gm)]};
 const valid=mic!=null&&mic>-30;
 add('Echo',`${g} ${lbl}: eigene Stimme kommt beim Gastgeber zurück`,'< −35 dBFS und ≥ 20 dB unter der Schleife am Gast-Mikro (Erwartung nach Fix)',back==null?'kein Kanal':`${r1(back)} dBFS (am Gast-Mikro ${r1(mic)} dBFS, Dämpfung ${back!=null&&mic!=null?r1(mic-back):'—'} dB, Gastgeber sendet ${r1(send)} dBFS, Gastmodus ${[...new Set(gm)].join('/')}${(G.lautsprecherWechsel||[]).some(w=>w[0]===mode)?', Lautsprecher = Empfangsspuren, weil die App-Ausgabe stumm war':''})`+(valid?'':' – Schleife zu leise, ungültig'),valid&&back<-35&&mic-back>=20);}
// ---------- 4 video both ways
// framesDecoded starts again at 0 when a room-mode change builds a new receiver (17.12.2026: run 49936231320 counted ~750 frames per
// 30 s = 25 fps and restarted at ~150 s and ~295 s; first-to-last gave 6.8 fps). So the frames are added up per sampling interval and an
// interval across a restart (counter going back, or another mid) is left out; fps = frames / time over the valid intervals.
const fpsOf=pts=>{let fr=0,ms=0,neu=0;const iv=[];for(let i=1;i<pts.length;i++){const p=pts[i-1],c=pts[i],d=c[2]-p[2],dt=c[3]-p[3];if(!(dt>0))continue;
 if(d<0||(p[7]!=null&&c[7]!=null&&String(p[7])!==String(c[7]))){neu++;continue;}fr+=d;ms+=dt;iv.push(d/(dt/1000));}
 return {fps:ms?r1(fr/(ms/1000)):null,fpsMedian:r1(med(iv)),bilder:fr,intervalle:iv.length,neustarts:neu};};
const vid=(J,pc,a,b)=>{const s=(J.video||[]).filter(([t])=>t>=T(a)&&t<T(b)).map(([t,v])=>v.find(x=>x.pc===pc)).filter(Boolean);if(s.length<2)return null;const pick=x=>x.vi.slice().sort((p,q)=>q[2]-p[2])[0];const pts=s.map(pick).filter(Boolean),l=pts.at(-1);if(pts.length<2)return null;const r=fpsOf(pts);if(r.fps==null)return null;return {res:l[0]+'x'+l[1],...r};};
for(const g of GUESTS){const G=R[g],hc=chanOf(G,'host',S.ton[0],S.ton[1]),gc=chanOf(H,g,S.ton[0],S.ton[1]);
 const knownGuestPcs=new Set(Object.values(G.chs||{}).filter(c=>c.info?.remote&&c.info?.pc!=null&&who(c)&&who(c)!=='host').map(c=>c.info.pc));
 const guestPcs=[...new Set((G.video||[]).filter(([t])=>t>=T(S.ton[0])&&t<T(S.ton[1])).flatMap(([,v])=>v.map(x=>x.pc)))].filter(pc=>!knownGuestPcs.has(pc));
 const hostPc=hc?hc.ch.info.pc:(guestPcs.length?guestPcs.sort((a,b)=>livePcSamples(G,b,S.ton[0],S.ton[1])-livePcSamples(G,a,S.ton[0],S.ton[1])||b-a)[0]:null);
 for(const [lbl,J,pc] of [[`Gastgeber→${g}`,G,hostPc],[`${g}→Gastgeber`,H,gc?.ch?.info?.pc??null]]){const v=pc!=null?vid(J,pc,S.ton[0],S.ton[1]):null;out.ergebnisse['video_'+lbl]=v;
  add('Video',`${lbl} Bild`,'≥ 320 px breit, ≥ 10 fps',v?`${v.res}, ${v.fps} fps`:'kein Bild/keine Zuordnung',Boolean(v&&+v.res.split('x')[0]>=320&&v.fps>=10));}}
// ---------- 5 screen share of the host (FREIGABE=1, Mac app since 16.12.2026): what each guest decodes, what the app encoded
if(H.freigabe){const F=H.freigabe,a=(F.ab??S.ton[0])+5,b=S.end;out.ergebnisse.freigabe={laeuft:F.laeuft,versuche:F.versuche,amEnde:F.amEnde};
 add('Freigabe','Gastgeber teilt den ganzen Bildschirm','läuft ab der Tonphase bis zum Ende',`${F.laeuft?'läuft':'läuft nicht'} (ab ${F.ab}s; am Ende ${F.amEnde?'noch an':'aus'}; ${(F.versuche||[]).join(' / ').slice(0,80)})`,F.laeuft&&F.amEnde);
 // the screen: every mid the host sends video on after the share began that it did not before (mids are per connection:
 // 16.12.2026 '3' to one guest, '1' to another), at the size of the host's screen sender; at a guest a received track with
 // one of those mids, at least half that width and the same aspect ratio (a guest camera on a guest-to-guest link can share a mid)
 const before=new Set((F.midsVorher||[]).map(String)),hostRows=(H.video||[]).filter(([t])=>t>=T(a)&&t<T(b)).flatMap(([,v])=>v.flatMap(x=>x.vo)).filter(r=>r[7]!=null&&!before.has(String(r[7])));
 const SM=new Set(hostRows.map(r=>String(r[7]))),sw=Math.max(0,...hostRows.map(r=>r[0])),sr=hostRows.find(r=>r[0]===sw);const aspect=sr?sr[0]/sr[1]:null;
 out.ergebnisse.freigabe.sender={mids:[...SM],groesse:sr?sr[0]+'x'+sr[1]:null,codecs:[...new Set(hostRows.map(r=>r[4]))],encoder:[...new Set(hostRows.map(r=>r[5]))]};
 // no minimum size: a sender that shrank the screen must show up as such (16.12.2026, Intel cloud Mac: H.264 in software sent 1920x1080 as 480x270)
 const isScreen=r=>SM.has(String(r[7]))&&aspect&&r[0]>=64&&Math.abs(r[0]/r[1]-aspect)<.03*aspect;
 const screenIn=J=>{const s=(J.video||[]).filter(([t])=>t>=T(a)&&t<T(b));const big=x=>x.flatMap(v=>v.vi).filter(isScreen).sort((p,q)=>q[0]*q[1]-p[0]*p[1])[0];const hits=s.map(x=>big(x[1])).filter(Boolean),f=hits[0]??null,l=hits.at(-1)??null;if(!f||!l)return null;
  const fr=fpsOf(hits);return {res:l[0]+'x'+l[1],decoded:fr.bilder,fps:fr.fps??0,neustarts:fr.neustarts,codec:l[4]??'?',decoder:l[5]??'?',pli:l[6]??null};};
 for(const g of GUESTS){const v=screenIn(R[g]);out.ergebnisse['freigabe_'+g]=v;
  add('Freigabe',`Gastgeber→${g} Bildschirm`,'Bildschirm-Spur (neue mid der Freigabe), wird laufend dekodiert',v?`${v.res}, ${v.decoded} Bilder (${v.fps}/s), ${v.codec}, Decoder ${v.decoder}, PLI ${v.pli}`:'kein Bildschirmbild',!!v&&v.decoded>0);
  if(v)add('Freigabe',`${g}: Größe der Freigabe`,`≥ halbe Bildschirmbreite (${sw} px)`,`${v.res} (${Math.round(100*+v.res.split('x')[0]/sw)} %), ${v.codec}`,+v.res.split('x')[0]>=sw/2);
  if(v)add('Freigabe',`${g}: Codec der Freigabe`,'H.264 (Mac-App, Hardware), sonst ausgehandelter Codec',v.codec,null,true);}
 // the app's own log (artifact app-log/*-Verlauf.jsonl): 1-s rows tx[] what=screen and video-codec events
 const logs=[];const walk2=d=>{try{for(const f of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,f.name);if(f.isDirectory())walk2(p);else if(/-Verlauf\.jsonl$/.test(f.name))logs.push(p);}}catch{}};walk2(dir);
 const tx=[],codecEv=[];for(const f of logs)for(const line of fs.readFileSync(f,'utf8').split('\n')){if(!line.includes('"screen"')&&!line.includes('video-codec'))continue;let d;try{d=JSON.parse(line);}catch{continue;}
  if(d.e==='video-codec')codecEv.push({slot:d.slot,mid:d.mid,action:d.action,reason:d.reason??d.decision??d.codec??null});for(const x of d.tx||[])if(x?.what==='screen')tx.push(x);}
 if(logs.length){const by={};for(const x of tx){const k=(x.codec||'?')+'/'+(x.enc||'?');(by[k]??=[]).push(x.encMs);}const fb=codecEv.filter(e=>e.action==='fallback');
  out.ergebnisse.freigabe_app={zeilen:tx.length,je:Object.fromEntries(Object.entries(by).map(([k,v])=>[k,{n:v.length,encMsMed:r1(med(v)),encMsP95:v.filter(Number.isFinite).length?r1(q(v.filter(Number.isFinite),.95)):null}])),ereignisse:codecEv.slice(0,40)};
  const uns=codecEv.filter(e=>e.action==='unsupported');
  // a cloud Mac (VM) has no VideoToolbox: H.264 runs in software there, so hardware is shown, not required
  add('Freigabe','App: Kodierer der Freigabe','H.264 wo ausgehandelt, kein Rückfall (Hardware nur auf echtem Mac)',Object.entries(out.ergebnisse.freigabe_app.je).map(([k,v])=>`${k} ${v.n} Zeilen, ${v.encMsMed} ms Median, p95 ${v.encMsP95}`).join('; ')+(fb.length?` · Rückfall ${fb.map(e=>e.mid+':'+e.reason).join(',')}`:' · kein Rückfall')+(uns.length?` · H.264 abgelehnt (Slot:mid) ${uns.map(e=>e.slot+':'+e.mid+' '+e.reason).join(', ')}`:''),tx.some(x=>x.codec==='h264')&&!fb.some(e=>tx.some(x=>x.mid===e.mid)));}
 else add('Freigabe','App: Kodierer der Freigabe','Protokoll der App vorhanden','kein App-Protokoll gefunden',null,true);}
// Runner clock: a runner whose AudioContext runs more than 0.3 % off performance.now (macos-15-intel was seen at -5...-24 %) cannot judge
// picture or pitch; failed Video/Tonhöhe/Nahton checks of that runner (receiver or sender; the host only when it is a browser) are shown
// as "ungültig (Runner-Takt)", not as red. They stay ok:false so a release script repeats the run instead of passing it.
const skewed=Object.fromEntries(Object.entries(out.ergebnisse).filter(([k])=>k.startsWith('takt_')).map(([k,v])=>[k.slice(5),Math.abs(v?.prozent??0)>.3?v.prozent:null]).filter(([,v])=>v!=null));
// no picture / no channel is not a clock artefact: it stays red (and a Pflicht check for the release scripts)
for(const c of checks){if(c.ok!==false||!['Video','Tonhöhe','Nahton'].includes(c.gruppe)||/^kein/.test(String(c.ist)))continue;
 const who=GUESTS.filter(g=>new RegExp('(^|PFLICHT |→)'+g+'(→| |$)').test(c.was)).concat(H.browser==='mac-app'?[]:['host']),hit=who.filter(k=>k in skewed);
 if(hit.length){c.ungueltig=true;c.ist=`ungültig (Runner-Takt ${hit.map(k=>k+' '+skewed[k]+' %').join(', ')}): `+c.ist;}}
// Every mandatory check (including Mac-App host tone, pitch, round trip, echo and clock) is graded strictly.
out.checks=checks;const bad=checks.filter(c=>c.ok===false),unrated=checks.filter(c=>!c.info&&c.ok===null),failN=bad.length+unrated.length;out.unbewertet=unrated.length;out.pruefungenBestanden=failN===0;out.bestanden=fullRun&&STRICT&&out.pruefungenBestanden;fs.writeFileSync('ergebnis.json',JSON.stringify(out,null,1));
const md=[`## ${title}${STRICT ? '' : ' (Diagnose)'} ${failN?'· '+bad.length+' nicht erfüllt'+(unrated.length?', '+unrated.length+' Pflichtprüfungen unbewertet':'')+' (von '+checks.length+')':'· alle '+checks.length+' Prüfungen erfüllt'}`,'',`Geplante Rollen: ${planned.join(', ')}`,'',`Ziel ${H.base} · Stand \`${H.build}\` · Start ${out.start}`,'',
 '| Teilnehmer | Browser | Ton | Kamera | Mikrofonhaken |','|---|---|---|---|---|',...Object.entries(R).map(([k,J])=>`| ${k} | ${(J.ua||J.browser||'').replace(/^Mozilla\/5\.0 /,'').slice(0,90)}${J.cpuModel?' · '+J.cpuModel.slice(0,48):''} | ${J.quelle?.ton||''} | ${J.quelle?.kamera||''}${J.hook?.cam!=null?' – gemeldet: „'+J.hook.cam.slice(0,40)+'“'+(J.hook.camSettings?' '+J.hook.camSettings.join('/'):''):''} | Gerät „${(J.hook?.mic||'?').slice(0,40)}“, gUM ${J.hook?.gum??'?'}, Lautsprecher ${J.hook?.spk??'?'}${J.cpu?', CPU '+JSON.stringify(J.cpu).slice(0,60):''} |`),'',
 '| | Prüfung | Soll | Ist |','|---|---|---|---|',...checks.map(c=>`| ${c.ok===null?'–':c.ok?'✅':c.ungueltig?'⚠️':'❌'} | **${c.gruppe}** ${c.was} | ${c.soll} | ${c.ist} |`),'',
 (H.browser==='mac-app'?'Gastgeber: echte 8020-Connect-Mac-App auf einem Cloud-Mac (VM), über CDP bedient; Freigabe „Ganzer Bildschirm“ über das eigene Quellenmenü der App. ':'')+(R.android?'Android: Chrome im Android-Emulator (Cloud, x86_64, Software-/Emulator-Decoder). ':'')+'Echt: Browser (Chrome Linux/Windows, Firefox Linux, Safari macOS), Kamera-Testgeräte der Browser, WebRTC über den echten Raumdienst, App-Echofilter, Moduswechsel per Raumregel, Warteraum-Bedienung per Klick.',
 'Simuliert/umgebaut: Das Mikrofon der App ist ein Mischer in der Seite (Chrome: Testgerät mit Ton-Datei → Mischer; Firefox/Safari: Oszillator), Einstellungen des echten Geräts gespiegelt. Pegel, Tonhöhe und Rundlauf werden an den empfangenen WebRTC-Spuren gemessen, nicht an der App-Ausgabe. Raum auf Opus, schneller Weg aus: HD (lossless) ist nicht geprüft.',
 'Simuliert: Lautsprecher→Mikrofon als digitale Schleife (15 ms, +6 dB, ohne Raum und ohne Browser-Echounterdrückung); Firefox/Safari-Ton aus einem Oszillator der Seite; Audiotakt = Uhr der Cloud-Maschine (macOS-Runner ohne echtes Audiogerät), kein echtes Interface.'];
console.log(md.join('\n'));process.exit(STRICT&&failN?1:0);
