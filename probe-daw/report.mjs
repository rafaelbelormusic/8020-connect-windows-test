// node probe-daw/report.mjs <lehrer-dir> <schueler-dir> <out-dir>: joins teacher and student measurement data
// (input loss by control id + seq, pauses, video stats, round trip) into messwerte.json and a Markdown table.
import fs from 'node:fs';import path from 'node:path';import * as M from './metrics.mjs';
const [hd,gd,od]=process.argv.slice(2);fs.mkdirSync(od,{recursive:true});
const rd=f=>{try{return JSON.parse(fs.readFileSync(f,'utf8'));}catch{return null;}};
const h=rd(path.join(hd,'qa-host.json'))??{},g=rd(path.join(gd,'qa-guest.json'))??{},hr=rd(path.join(hd,'host-results.json'))??{},gr=rd(path.join(gd,'guest-results.json'))??{};
const rk=M.rttSummary(h.probes,'klick'),rt=M.rttSummary(h.probes,'taste'),loss=M.transitLoss(h.ci,g.rx,h.phases),drops=M.hostDrops(h.dom,h.ci,h.phases),os=M.osDelivery(g),p=M.pauses(h.lease,h.notice,h.pause);
const phases=(h.phases??[]).map(x=>x[1]),stat={gesamt:M.statsSummary(h.stats)};
for(let i=0;i<(h.phases??[]).length;i++){const [t,n]=h.phases[i];stat[n]=M.statsSummary(h.stats,t,h.phases[i+1]?.[0]??Infinity);}
if(h.anim)stat['M-bewegt']=M.statsSummary(h.stats,h.anim[0],h.anim[1]);
const mv=h.moves,gm=gr['M-mauszeiger-schueler']?.data;
const rxSet=new Set((g.rx??[]).map(r=>r[1]+':'+r[2])),mvSeq=mv?mv.seq.filter(k=>rxSet.has(k)).length:null,
 // since 0.3.2 moves travel on control-move-v1 and carry no id there: use the student's own count between the teacher's marks
 mvArr=(h.mvs??[]).length?gm?.page??mvSeq:mvSeq;
const send=M.screenSendSummary(g.out);
const out={screenSend:send,rundlaufKlick:rk,rundlaufTaste:rt,eingabeverlust:{lehrerNichtGesendet:drops,unterwegsVerloren:loss,systemStufe:os},pausen:p,video:stat,
 mauszeiger:mv?{erzeugt:200,imLehrerbild:mv.seite,gesendet:mv.gesendet,angekommenSeite:mvArr,imSchuelerSystem:gm?.os,abstandSeiteMs:gm?.gapPage,abstandSystemMs:gm?.gapOs}:null,
 produktZaehler:{lehrer:h.ctrlStats??null,schueler:g.ctrlStats??null},lanDialog:g.lan??null,moveKanal:{gesendet:(h.mvs??[]).length,empfangen:(g.mvr??[]).length},
 schritte:h.steps,wartezeiten:h.waits,phasen:phases,ergebnisse:{lehrer:hr,schueler:gr}};
fs.writeFileSync(path.join(od,'messwerte.json'),JSON.stringify(out,null,1));
const row=(a,b,c='')=>`| ${a} | ${b??'–'} | ${c} |`,L=['| Messwert | Wert | Details |','|---|---|---|'];
L.push(row('Rundlauf Klick → Farbwechsel im Lehrerbild',rk.ok?`Median ${rk.medianMs} ms, P95 ${rk.p95Ms} ms`:null,`n=${rk.ok}/${rk.n}, min ${rk.minMs}, max ${rk.maxMs}, Bild empfangen Median ${rk.empfangMedianMs} ms`));
L.push(row('Rundlauf Taste → Farbwechsel',rt.ok?`Median ${rt.medianMs} ms, P95 ${rt.p95Ms} ms`:null,`n=${rt.ok}/${rt.n}`));
const pk=loss.proArt,fmt=k=>pk[k]?`${pk[k].angekommen}/${pk[k].gesendet}`:'0/0';
L.push(row('Eingaben unterwegs (gesendet → in Schülerseite, per ID)',`${loss.verloren} verloren (ohne Bewegungen)`,`Klick ab ${fmt('pointer-down')}, auf ${fmt('pointer-up')}, Taste ab ${fmt('key-down')}, auf ${fmt('key-up')}, Bewegung ${fmt('pointer-move')}`));
L.push(row('Eingaben am Lehrerbild nicht gesendet',`${drops.nichtGesendet} von ${drops.eingaben}`,drops.liste.slice(0,6).map(x=>`${x.phase}:${x.type}`).join(', ')));
L.push(row('Seite → macOS beim Schüler (Zielfenster)',`Klicks ${os.klicksSystem}/${os.klicksSeite}, Tasten ${os.tastenSystem}/${os.tastenSeite}`,os.fehlend.slice(0,6).map(x=>`${x.phase} ${x.art} seq ${x.seq}`).join(', ')));
L.push(row('Pausen (Lease-Lücke ≥ 6 s)',`${p.leaseGaps6s}× (${p.leaseGap6sSumSek} s)`,`Lücken ≥1,5 s: ${p.leaseGaps1_5s}, längste ${p.leaseGapMaxSek} s, Hinweis „pausiert“ ${p.hinweisPausiert}× (${p.hinweisSek} s), control-pause ${p.pauseNachrichten}`));
for(const [k,s] of Object.entries(stat))if(s)L.push(row('Video '+k,`${s.fpsMedian} fps, ${s.aufloesung}`,`Jitterpuffer ${s.jitterPufferMs} ms, Dekodieren ${s.dekodierMsProBild} ms/Bild, Freezes ${s.freezes} (${s.freezeSek} s), verloren ${s.paketeVerloren}, ${s.kbps} kbit/s, RTT ${s.rttMs} ms, ${s.pfad}, Kachel ${s.kachel}`));
if(send){
 const fmt=counts=>Object.entries(counts).map(([value,n])=>value+' ('+n+')').join(', ');
 L.push(row('Bildschirm beim Schüler (Sender)',fmt(send.encoded),`Aufnahme ${fmt(send.capture)}; Begrenzung ${fmt(send.limitations)}; Skalierung ${fmt(send.scales)}; Limit ${fmt(send.maxKbps)} kbit/s; ${fmt(send.degradation)}; tatsächlich Median ${send.sentKbpsMedian??'–'} kbit/s, Ziel ${send.targetKbpsMedian??'–'} kbit/s`));
}
if(out.mauszeiger){const m=out.mauszeiger;L.push(row('Mauszeiger 200 Bewegungen in 2 s',`${m.imLehrerbild} im Lehrerbild → ${m.gesendet} gesendet → ${m.angekommenSeite} angekommen → ${m.imSchuelerSystem??'?'} im System`,`Abstand Seite Median/P95/max ${m.abstandSeiteMs?.join('/')} ms; System ${m.abstandSystemMs?.join('/')} ms`));}
const md=L.join('\n')+'\n';fs.writeFileSync(path.join(od,'messwerte.md'),md);console.log(md);
if(loss.liste.length)console.log('verlorene Eingaben:',JSON.stringify(loss.liste.slice(0,20)));if(os.fehlend.length)console.log('nicht im System angekommen:',JSON.stringify(os.fehlend.slice(0,20)));
