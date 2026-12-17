// Evaluates out/ut-*.json of unterricht.mjs: node unterricht-report.mjs <dir> [strict]  -> Markdown on stdout, ergebnis.json
// Every check carries Soll and Ist; strict=1 makes the job fail when one is not met.
import fs from 'node:fs';import path from 'node:path';
const dir=process.argv[2]||'all',STRICT=process.argv[3]==='1';
const files=[];const walk=d=>{for(const f of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,f.name);if(f.isDirectory())walk(p);else if(/^ut-\w+\.json$/.test(f.name))files.push(p);}};walk(dir);
const R={};for(const f of files){const j=JSON.parse(fs.readFileSync(f,'utf8'));R[j.role]=j;}
const H=R.host,GUESTS=['linux','windows','mac'].filter(g=>R[g]);
if(!H){console.log('## Unterrichts-Gesamttest\n\nKein Ergebnis vom Gastgeber.');process.exit(1);}
const S=H.sched,START=H.start,FREQ=H.freq,T=s=>START+s*1000;
const med=a=>{const s=a.filter(x=>x!=null&&Number.isFinite(x)).sort((x,y)=>x-y);return s.length?s[s.length>>1]:null;};
const sd=a=>{if(a.length<2)return null;const m=a.reduce((x,y)=>x+y,0)/a.length;return Math.sqrt(a.reduce((x,y)=>x+(y-m)**2,0)/(a.length-1));};
const q=(a,p)=>{const s=[...a].sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.floor(p*s.length))];};const r1=x=>x==null?null:Math.round(x*10)/10,r2=x=>x==null?null:Math.round(x*100)/100;
const rows=(ch,a,b)=>(ch?.rows||[]).filter(r=>r[0]>=T(a)&&r[0]<T(b));
// who is on a received channel: its frequency in the tone phase, nearest nominal within 25 Hz
const who=ch=>{const f=med(rows(ch,S.ton[0],S.still?S.still[0]:S.ton[1]).filter(r=>r[2]).map(r=>r[2]));if(!f)return null;let best=null;for(const [k,v] of Object.entries(FREQ))if(Math.abs(f-v)<25&&(!best||Math.abs(f-v)<Math.abs(f-FREQ[best])))best=k;return best;};
const chanOf=(J,peer)=>{const r=chanOf0(J,peer);if(r||J!==H)return r;const known=new Set(GUESTS.map(g=>chanOf0(H,g)?.key).filter(Boolean)),rest=Object.entries(H.chs||{}).filter(([k,c])=>c.info?.remote&&!known.has(k)&&rows(c,S.ton[0],S.ton[1]).length),miss=GUESTS.filter(g=>!chanOf0(H,g));return rest.length===1&&miss.length===1&&miss[0]===peer?{key:rest[0][0],ch:rest[0][1],geraten:true}:null;};
const chanOf0=(J,peer)=>{let best=null;for(const [k,c] of Object.entries(J.chs||{}))if(c.info?.remote&&who(c)===peer){const n=rows(c,S.ton[0],S.ton[1]).length;if(!best||n>best[2])best=[k,c,n];}return best?{key:best[0],ch:best[1]}:null;};
const checks=[],add=(gruppe,was,soll,ist,ok,info=false)=>checks.push({gruppe,was,soll,ist,ok:ok===null?null:!!ok,info});
const out={build:H.build,base:H.base,start:new Date(START).toISOString(),sched:S,teilnehmer:{},ergebnisse:{}};
for(const [k,J] of Object.entries(R))out.teilnehmer[k]={browser:J.browser,ua:J.ua,quelle:J.quelle,haken:J.hook,ende:J.ende,fehler:J.fehler?.slice(0,5)};
// ---------- 1 waiting room
for(const g of GUESTS){const W=R[g].warteraum||{},st=(R[g].states||[]).filter(s=>s[0]>=S.ton[0]&&s[0]<=S.end),drops=st.filter(s=>!s[1]||s[2]).length;
 add('Warteraum',`${g}: „Verlassen“ im Warteraum führt zu`,'Raumlink /room/<raum>',!W.anklopfen1?.wartet?'ungültig: stand vor dem Verlassen nicht im Warteraum':W.verlassen?W.verlassen.ziel+' ('+W.verlassen.pfad+')'+(W.verlassen.eigenerRaum?' (Rolle '+W.verlassen.eigenerRaum+')':''):'nicht gelaufen',W.anklopfen1?.wartet&&W.verlassen?.ziel==='raumlink');
 add('Warteraum',`${g}: Wartezeit bis Einlass`,'≥ 60 s',W.gewartetS!=null?W.gewartetS+' s':'—',W.gewartetS>=60);
 add('Warteraum',`${g}: eingelassen und drin geblieben`,'eingelassen, 0 Aussetzer',`${W.eingelassen?'eingelassen':'NICHT eingelassen'}, ${drops} von ${st.length} Proben draußen, Ende ${R[g].ende_zustand?.inCall?'im Raum':'nicht im Raum'}`,W.eingelassen&&drops===0&&st.length>0&&R[g].ende_zustand?.inCall);}
// ---------- 2 sound: level both ways, pitch, round trip, audio clock
const pitch=(ch,nom,a=S.ton[0],b=S.still?S.still[0]:S.ton[1])=>{const all=rows(ch,a,b),c=all.filter(r=>r[2]&&!r[3]&&!r[5]).map(r=>1200*Math.log2(r[2]/nom)),inn=c.filter(x=>Math.abs(x)<=10).length;return {n:c.length,innen10ct:c.length?Math.round(100*inn/c.length):null,fenster:all.length,luecken:all.filter(r=>r[5]).length,spruenge:all.reduce((a,r)=>a+(r[6]||0),0),median:r2(med(c)),sd:r2(sd(c)),maxAbs:r2(c.length?Math.max(...c.map(Math.abs)):null)};};
for(const g of GUESTS){const G=R[g],hc=chanOf(G,'host'),gc=chanOf(H,g);
 const tEnd=S.still?S.still[0]:S.ton[1],lvG=med(rows(hc?.ch,S.ton[0],tEnd).map(r=>r[1])),lvH=med(rows(gc?.ch,S.ton[0],tEnd).map(r=>r[1]));
 add('Ton',`${g} hört Gastgeber (Pegel)`,'> −40 dBFS',lvG!=null?r1(lvG)+' dBFS':'kein Kanal',lvG!=null&&lvG>-40);
 add('Ton',`Gastgeber hört ${g} (Pegel)`,'> −40 dBFS',lvH!=null?r1(lvH)+' dBFS'+(gc?.geraten?' (Kanal per Ausschluss, Ton nicht erkennbar)':''):'kein Kanal',lvH!=null&&lvH>-40);
 const ownOf=J=>Object.values(J.chs||{}).find(c=>c.info?.own),p1=pitch(hc?.ch,FREQ.host),p2=pitch(gc?.ch,FREQ[g]),b1=pitch(ownOf(H),FREQ.host),b2=pitch(ownOf(G),FREQ[g]);
 // guest alone (host silent, last 40 s of the tone phase): what an echo filter that holds the guest back while the host sounds costs
 if(S.still){const p3=pitch(gc?.ch,FREQ[g],S.still[0]+3,S.still[1]),lv3=med(rows(gc?.ch,S.still[0]+3,S.still[1]).map(r=>r[1]));out.ergebnisse['gastAllein_'+g]={pegel:r1(lv3),tonhoehe:p3};
  add('Tonhöhe',`${g}→Gastgeber, Gastgeber still (${S.still[1]-S.still[0]-3} s)`,'> −40 dBFS, |Median| ≤ 10 ct, ≥ 90 % in ±10 ct',p3.n?`${r1(lv3)} dBFS, ${p3.median} ct, ${p3.innen10ct} % in ±10 ct, SD ${p3.sd} ct`:(lv3!=null?r1(lv3)+' dBFS, ':'')+'keine Fenster',lv3!=null&&lv3>-40&&p3.n>=20&&Math.abs(p3.median)<=10&&p3.innen10ct>=90);}
 out.ergebnisse['tonhoehe_'+g]={hostZuGast:p1,gastZuHost:p2,bodenSenderHost:b1,bodenSenderGast:b2};
 for(const [lbl,p,nom,b] of [[`Gastgeber→${g}`,p1,FREQ.host,b1],[`${g}→Gastgeber`,p2,FREQ[g],b2]])
  add('Tonhöhe',`${lbl} ${nom} Hz über ${(S.still?S.still[0]:S.ton[1])-S.ton[0]} s, beide spielen`,'|Median| ≤ 10 ct, ≥ 90 % der 1-s-Fenster in ±10 ct, ≥ 120 Fenster',p.n?`${p.median} ct, ${p.innen10ct} % in ±10 ct, SD ${p.sd} ct (Sender selbst ${b.sd??'—'} ct), max ${p.maxAbs} ct, ${p.n} von ${p.fenster} Fenstern gültig (${p.luecken} mit Messlücke), ${p.spruenge??0} Sprünge/Knackser`:'keine Fenster',p.n>=120&&Math.abs(p.median)<=10&&p.innen10ct>=90);
 // round trip: host click (own channel) -> guest answers on hearing it -> answer on the guest's channel at the host
 const own=Object.values(H.chs).find(c=>c.info?.own),sent=(own?.clicks||[]).filter(c=>c[1]>=T(S.lat[0])&&c[1]<T(S.lat[1]+2)).map(c=>c[0]),got=(gc?.ch.clicks||[]).filter(c=>c[1]>=T(S.lat[0])&&c[1]<T(S.lat[1]+3)).map(c=>c[0]);
 // the guest's own reaction (host click heard -> answer in its own outgoing mix, same clock) is taken off
 const gOwn=Object.values(G.chs).find(c=>c.info?.own),heard=(hc?.ch.clicks||[]).filter(c=>c[1]>=T(S.lat[0])&&c[1]<T(S.lat[1]+2)).map(c=>c[0]),ans=(gOwn?.clicks||[]).filter(c=>c[1]>=T(S.lat[0])&&c[1]<T(S.lat[1]+3)).map(c=>c[0]);
 const react=[];for(const a of ans){const h=heard.filter(x=>x<a&&a-x<.5).pop();if(h!=null)react.push((a-h)*1000);}const rx=med(react)??0;
 const raw=[];for(const r of got){const s=sent.filter(x=>x<r-.01&&r-x<1.5).pop();if(s!=null)raw.push((r-s)*1000);}const rt=raw.map(x=>x-rx);
 out.ergebnisse['rundlauf_'+g]={klicksGesendet:sent.length,antworten:got.length,rohMs:raw.map(x=>Math.round(x)),gastReaktionMs:react.map(x=>Math.round(x)),ms:rt.map(x=>Math.round(x))};
 add('Latenz',`Rundlauf Gastgeber→${g}→Gastgeber (Klick)`,'≥ 10 Antworten (Wert informativ)',rt.length?`Median ${Math.round(med(rt))} ms (IQR ${Math.round(q(rt,.25))}–${Math.round(q(rt,.75))}), ${rt.length} von ${sent.length}, Gast-Reaktion ${Math.round(rx)} ms abgezogen`:`0 von ${sent.length} Klicks beantwortet`,rt.length>=10);}
for(const [k,J] of Object.entries(R)){const a=J.clock?.find(c=>c.label==='ton'),b=J.clock?.find(c=>c.label==='ende');if(!a||!b||a.ctx==null||b.ctx==null){add('Audiotakt',`${k}: AudioContext gegen performance.now`,'±0,3 %','nicht gemessen',null);continue;}
 const dt=(b.perf-a.perf)/1000,d=((b.ctx-a.ctx)/dt-1)*100,app=(b.app||[]).map((x,i)=>a.app?.[i]!=null?r2(((x-a.app[i])/dt-1)*100):null);out.ergebnisse['takt_'+k]={prozent:+d.toFixed(3),appKontexte:app,sekunden:Math.round(dt),sr:a.sr};
 add('Audiotakt',`${k}: AudioContext gegen performance.now (${Math.round(dt)} s, ${a.sr} Hz)`,'±0,3 %',`${d.toFixed(3)} %`+(app.length?` (App-Kontexte ${app.join(', ')} %)`:''),Math.abs(d)<=.3&&app.every(x=>x==null||Math.abs(x)<=.3));}
// ---------- 3 echo: the guest plays what it receives into its own microphone (simulated speaker, -6 dB, 15 ms)
const ownH=Object.values(H.chs).find(c=>c.info?.own);
// 16.12.2026: the switch to speech builds new connections, so the channel found in the tone phase can be dead in the speech echo
// slots (-150 dBFS) and the check passed without measuring anything (run 49685092955). The guest's channel in a mode is the
// loudest received channel at the host while this guest plays its near tone in speech (same rule as the near-tone check; opus keeps the
// tone-phase channel, no mode switch lies between them);
// without a near-tone block (older schedule) the tone-phase channel stays and the speech result is marked as not verified.
const echoChan=(mode,g)=>{if(mode==='opus')return {c:chanOf(H,g),geprueft:true};const sl=S.nah?.[mode]?.[g];if(!sl)return {c:chanOf(H,g),geprueft:false};const a=sl[0]+S.nah.settle,b=sl[1]-1;let best=null;
 for(const [k,c] of Object.entries(H.chs||{}))if(c.info?.remote){const lv=med(rows(c,a,b).map(r=>r[1]));if(lv!=null&&(!best||lv>best.lv))best={k,c,lv};}
 return best&&best.lv>-60?{c:{key:best.k,ch:best.c},geprueft:true}:{c:null,geprueft:false};};
for(const [mode,slots,lbl] of [['opus',S.echoOpus,'Ungefiltert (opus)'],['speech',S.echoSpeech,'Gefiltert (speech)']])for(const g of GUESTS){const [a,b]=slots[g],G=R[g],tc=chanOf(H,g),ec=echoChan(mode,g),gc=ec.c,loop=Object.values(G.chs).find(c=>c.info?.loop);
 const back=med(rows(gc?.ch,a+10,b-1).map(r=>r[1])),mic=med(rows(loop,a+10,b-1).map(r=>r[1])),send=med(rows(ownH,a+10,b-1).map(r=>r[1])),gm=(G.states||[]).filter(s=>s[0]>=a&&s[0]<b).map(s=>s[3]);
 out.ergebnisse[`echo_${mode}_${g}`]={zurueckBeimHost:r1(back),schleifeAmGastMikro:r1(mic),gastgeberSendet:r1(send),daempfung:back!=null&&mic!=null?r1(mic-back):null,gastModus:[...new Set(gm)],kanal:gc?.key??null,kanalNeuNachWechsel:!!(gc&&tc&&gc.key!==tc.key),kanalGeprueft:ec.geprueft};
 const valid=mic!=null&&mic>-30&&ec.geprueft&&back!=null;
 add('Echo',`${g} ${lbl}: eigene Stimme kommt beim Gastgeber zurück`,'< −35 dBFS und ≥ 20 dB unter der Schleife am Gast-Mikro (Erwartung nach Fix)',back==null?'kein Kanal':`${r1(back)} dBFS (am Gast-Mikro ${r1(mic)} dBFS, Dämpfung ${back!=null&&mic!=null?r1(mic-back):'—'} dB, Gastgeber sendet ${r1(send)} dBFS, Gastmodus ${[...new Set(gm)].join('/')}${(G.lautsprecherWechsel||[]).some(w=>w[0]===mode)?', Lautsprecher = Empfangsspuren, weil die App-Ausgabe stumm war':''})`+(gc&&tc&&gc.key!==tc.key?', Kanal nach Moduswechsel neu':'')+(valid?'':!ec.geprueft?' – ungültig: Kanal des Gastes in diesem Modus nicht belegt (kein Nahton-Slot mit Pegel)':' – Schleife zu leise, ungültig'),valid&&back<-35&&mic-back>=20);}
// ---------- 5 near tone (PFLICHT): a guest plays close to the host's tone (494 Hz next to 440 Hz) while the host plays.
// An echo filter with coarse bands takes the guest's own tone for the host's echo and cuts it (seen 15.12. with 550/494 Hz).
// One guest per slot, the others silent. The guest's channel at the host is the loudest received channel in its slot: a change of
// room mode builds new connections, so the channel from the tone phase can be dead by then. Windows count against the full slot
// (a window without a pitch counts as missed); only windows with a measurement gap of the page are left out.
if(S.nah){const N=S.nah,tEnd=S.still?S.still[0]:S.ton[1],ownOf=J=>Object.values(J.chs||{}).find(c=>c.info?.own),lvOf=(ch,a,b)=>med(rows(ch,a,b).map(r=>r[1])),fOf=(ch,a,b)=>med(rows(ch,a,b).filter(r=>r[2]&&!r[3]).map(r=>r[2]));
 for(const mode of ['opus','speech'])for(const g of GUESTS){const sl=N[mode]?.[g];if(!sl)continue;const a=sl[0]+N.settle,b=sl[1]-1,G=R[g];
  let best=null;for(const [k,c] of Object.entries(H.chs||{}))if(c.info?.remote){const lv=lvOf(c,a,b);if(lv!=null&&(!best||lv>best.lv))best={k,c,lv};}
  // 16.12.2026: right after silence the hook's click detector compares against a near-zero peak history, so small jumps of a
  // loaded host runner count as clicks and that second gets no pitch (run 49706618403: 79 % with a clean 494 Hz at -22 dBFS).
  // A click second whose peak equals the slot's steady peak (±1 dB) is a measurement gap, not a missed tone; a cut or injected
  // tone changes level and peak, and seconds with a pitch count as before.
  const all=best?rows(best.c,a,b):[],pkMed=med(all.filter(r=>!r[3]&&!r[5]).map(r=>r[4])),clickGap=r=>r[3]&&!r[2]&&pkMed!=null&&Math.abs(r[4]-pkMed)<=1;
  const w=all.filter(r=>!r[5]&&!clickGap(r)),cents=w.map(r=>r[2]&&!r[3]?1200*Math.log2(r[2]/N.hz):null),inn=cents.filter(x=>x!=null&&Math.abs(x)<=10).length,pct=w.length?Math.round(100*inn/w.length):null,mc=r2(med(cents.filter(x=>x!=null)));
  // level reference: the wide tone phase at the host (both playing; guest alone if that is louder), corrected by the guest's own send level (Chrome switches from ton.wav to the oscillator)
  const gc=chanOf(H,g),lvWide=lvOf(gc?.ch,S.ton[0],tEnd),lvAlone=S.still?lvOf(gc?.ch,S.still[0]+3,S.still[1]):null,ref=[lvWide,lvAlone].filter(x=>x!=null),refLv=ref.length?Math.max(...ref):null;
  const og=ownOf(G),ownWide=lvOf(og,S.ton[0],tEnd),ownNear=lvOf(og,a,b),fOwn=fOf(og,a,b),corr=ownWide!=null&&ownNear!=null?ownNear-ownWide:0,drop=refLv!=null&&best?refLv+corr-best.lv:null;
  // validity: host sends its 440 Hz tone, the guest sends the near tone, the guest is in the expected room mode
  const fHost=fOf(ownOf(H),a,b),lvHost=lvOf(ownOf(H),a,b),gm=[...new Set((G.states||[]).filter(s=>s[0]>=sl[0]&&s[0]<sl[1]).map(s=>s[3]))],why=[];
  if(!(fHost&&Math.abs(fHost-FREQ.host)<5&&lvHost>-30))why.push(`Gastgeber sendet nicht ${FREQ.host} Hz (${fHost?r1(fHost)+' Hz':'—'}, ${lvHost!=null?r1(lvHost)+' dBFS':'—'})`);
  if(!(fOwn&&Math.abs(1200*Math.log2(fOwn/N.hz))<=10&&ownNear>-30))why.push(`Gast sendet nicht ${N.hz} Hz (${fOwn?r1(fOwn)+' Hz':'—'}, ${ownNear!=null?r1(ownNear)+' dBFS':'—'})`);
  if(!(gm.length===1&&gm[0]===mode))why.push(`Gastmodus ${gm.join('/')||'unbekannt'} statt ${mode}`);
  const neu=best&&gc&&best.k!==gc.key;
  out.ergebnisse[`nahton_${mode}_${g}`]={hz:N.hz,kanal:best?.k??null,kanalNeuNachWechsel:!!neu,pegel:r1(best?.lv),referenz:{weit:r1(lvWide),allein:r1(lvAlone),eigenWeit:r1(ownWide),eigenNah:r1(ownNear)},einbusseDb:r1(drop),fenster:w.length,innen10ct:pct,medianCt:mc,gastgeberHz:r1(fHost),gastHz:r1(fOwn),gastModus:gm,ungueltig:why};
  const ok=!why.length&&best&&best.lv>-60&&w.length>=15&&pct>=90&&drop!=null&&drop<=6;
  add('Nahton',`PFLICHT ${g}→Gastgeber ${N.hz} Hz neben Gastgeber ${FREQ.host} Hz (${mode}, ${N.slot - N.settle - 1} s)`,'≥ 90 % der 1-s-Fenster in ±10 ct, Pegeleinbuße ≤ 6 dB gegenüber der weiten Tonphase, ≥ 15 Fenster',
   !best?'kein Kanal':`${pct??'—'} % in ±10 ct (Median ${mc??'—'} ct, ${w.length} Fenster), ${r1(best.lv)} dBFS, Einbuße ${drop!=null?r1(drop)+' dB':'—'} (weite Tonphase ${r1(refLv)} dBFS${Math.abs(corr)>=.5?', Sendepegel '+(corr>0?'+':'')+r1(corr)+' dB berücksichtigt':''})${neu?', Kanal nach Moduswechsel neu':''}`+(why.length?' – ungültig: '+why.join('; '):''),ok);}}
// ---------- 4 video both ways
// framesDecoded starts again at 0 when a room-mode change builds a new receiver (17.12.2026: run 49936231320 counted ~750 frames per
// 30 s = 25 fps and restarted at ~150 s and ~295 s; first-to-last gave 6.8 fps). So the frames are added up per sampling interval and an
// interval across a restart (counter going back, or another mid) is left out; fps = frames / time over the valid intervals.
const fpsOf=pts=>{let fr=0,ms=0,neu=0;const iv=[];for(let i=1;i<pts.length;i++){const p=pts[i-1],c=pts[i],d=c[2]-p[2],dt=c[3]-p[3];if(!(dt>0))continue;
 if(d<0||(p[7]!=null&&c[7]!=null&&String(p[7])!==String(c[7]))){neu++;continue;}fr+=d;ms+=dt;iv.push(d/(dt/1000));}
 return {fps:ms?r1(fr/(ms/1000)):null,fpsMedian:r1(med(iv)),bilder:fr,intervalle:iv.length,neustarts:neu};};
const vid=(J,pc,a,b)=>{const s=(J.video||[]).filter(([t])=>t>=T(a)&&t<T(b)).map(([t,v])=>v.find(x=>x.pc===pc)).filter(Boolean);if(s.length<2)return null;const pick=x=>x.vi.slice().sort((p,q)=>q[2]-p[2])[0];const pts=s.map(pick).filter(Boolean),l=pts.at(-1);if(pts.length<2)return null;const r=fpsOf(pts);if(r.fps==null)return null;return {res:l[0]+'x'+l[1],...r};};
for(const g of GUESTS){const G=R[g],hc=chanOf(G,'host'),gc=chanOf(H,g);
 for(const [lbl,J,c] of [[`Gastgeber→${g}`,G,hc],[`${g}→Gastgeber`,H,gc]]){const v=c?vid(J,c.ch.info.pc,S.ton[0],S.ton[1]):null;out.ergebnisse['video_'+lbl]=v;
  add('Video',`${lbl} Bild`,'≥ 320 px breit, ≥ 10 fps',v?`${v.res}, ${v.fps} fps`:'kein Bild/keine Zuordnung',v&&+v.res.split('x')[0]>=320&&v.fps>=10);}}
// Runner clock: a runner whose AudioContext runs more than 0.3 % off performance.now (macos-15-intel was seen at -5...-24 %) cannot judge
// picture or pitch; failed Video/Tonhöhe/Nahton checks of that runner (receiver or sender; the host only when it is a browser) are shown
// as "ungültig (Runner-Takt)", not as red. They stay ok:false so a release script repeats the run instead of passing it.
const skewed=Object.fromEntries(Object.entries(out.ergebnisse).filter(([k])=>k.startsWith('takt_')).map(([k,v])=>[k.slice(5),Math.abs(v?.prozent??0)>.3?v.prozent:null]).filter(([,v])=>v!=null));
// no picture / no channel is not a clock artefact: it stays red (and a Pflicht check for the release scripts)
for(const c of checks){if(c.ok!==false||!['Video','Tonhöhe','Nahton'].includes(c.gruppe)||/^kein/.test(String(c.ist)))continue;
 const who=GUESTS.filter(g=>new RegExp('(^|PFLICHT |→)'+g+'(→| |$)').test(c.was)).concat(H.browser==='mac-app'?[]:['host']),hit=who.filter(k=>k in skewed);
 if(hit.length){c.ungueltig=true;c.ist=`ungültig (Runner-Takt ${hit.map(k=>k+' '+skewed[k]+' %').join(', ')}): `+c.ist;}}
out.checks=checks;const bad=checks.filter(c=>c.ok===false);out.bestanden=bad.length===0;fs.writeFileSync('ergebnis.json',JSON.stringify(out,null,1));
const md=[`## Unterrichts-Gesamttest ${bad.length?'· '+bad.length+' von '+checks.length+' Prüfungen nicht erfüllt':'· alle '+checks.length+' Prüfungen erfüllt'}`,'',`Ziel ${H.base} · Stand \`${H.build}\` · Start ${out.start}`,'',
 '| Teilnehmer | Browser | Ton | Kamera | Mikrofonhaken |','|---|---|---|---|---|',...Object.entries(R).map(([k,J])=>`| ${k} | ${(J.ua||J.browser||'').replace(/^Mozilla\/5\.0 /,'').slice(0,90)} | ${J.quelle?.ton||''} | ${J.quelle?.kamera||''}${J.hook?.cam!=null?' – gemeldet: „'+J.hook.cam.slice(0,40)+'“'+(J.hook.camSettings?' '+J.hook.camSettings.join('/'):''):''} | Gerät „${(J.hook?.mic||'?').slice(0,40)}“, gUM ${J.hook?.gum??'?'}, Lautsprecher ${J.hook?.spk??'?'}${J.cpu?', CPU '+JSON.stringify(J.cpu).slice(0,60):''} |`),'',
 '| | Prüfung | Soll | Ist |','|---|---|---|---|',...checks.map(c=>`| ${c.ok===null?'–':c.ok?'✅':c.ungueltig?'⚠️':'❌'} | **${c.gruppe}** ${c.was} | ${c.soll} | ${c.ist} |`),'',
 'Echt: Browser (Chrome Linux/Windows, Firefox Linux, Safari macOS), Kamera-Testgeräte der Browser, WebRTC über den echten Raumdienst, App-Echofilter, Moduswechsel per Raumregel, Warteraum-Bedienung per Klick.',
 'Simuliert/umgebaut: Das Mikrofon der App ist ein Mischer in der Seite (Chrome: Testgerät mit Ton-Datei → Mischer; Firefox/Safari: Oszillator), Einstellungen des echten Geräts gespiegelt. Pegel, Tonhöhe und Rundlauf werden an den empfangenen WebRTC-Spuren gemessen, nicht an der App-Ausgabe. Raum auf Opus, schneller Weg aus: HD (lossless) ist nicht geprüft.',
 'Simuliert: Lautsprecher→Mikrofon als digitale Schleife (15 ms, +6 dB, ohne Raum und ohne Browser-Echounterdrückung); Firefox/Safari-Ton aus einem Oszillator der Seite; Audiotakt = Uhr der Cloud-Maschine (macOS-Runner ohne echtes Audiogerät), kein echtes Interface.'];
console.log(md.join('\n'));process.exit(STRICT&&bad.length?1:0);
