// node dl/ios.mjs  turns the findings of the iPhone test (out/visit.json) into results per target (out/result.json)
import fs from 'node:fs';
const PAGES = ['/connect', '/piano-app/downloads', '/metronome/downloads', '/plugins'];
/** Pure judgement: a page that offers an iPhone a file for another system is a product error. */
export function judge(found, ids) {
  const res = [], put = (id, errs, runner, extra) => { if (ids.includes(id)) res.push({ id, ok: !errs.length && !runner.length, error: errs.join('; ') || (runner.length ? 'RUNNER: ' + runner.join('; ') : undefined), ...extra }); };
  const visits = found.filter(f => !f.webApp), errs = [], runner = PAGES.filter(p => !visits.some(v => v.page === p)).map(p => p + ' nicht besucht');
  for (const v of visits) {
    if (v.empty) { runner.push(`${v.page}: Seite bleibt leer`); continue; } // an empty page proves nothing; the watchdog checks separately that the site is up
    if (v.foreign?.length) errs.push(`${v.page} bietet am iPhone fremde Dateien an: ${v.foreign.join(', ')}`);
    if (v.expected === false) errs.push(`${v.page}: Hinweis fehlt`);
    if (v.tapped === false) errs.push(`${v.page}: Knopf fehlt oder reagiert nicht`);
    if (/\b(404|500)\b|nicht gefunden|not be found|kann die Seite nicht öffnen/i.test(v.text ?? '')) errs.push(`${v.page}: Knopf führt ins Leere`);
  }
  put('iphone-seiten', errs, runner, { level: 'visit' });
  for (const [id, page] of [['iphone-metronome', '/metronome'], ['iphone-clavier', '/piano-app']]) {
    const w = found.find(f => f.webApp && f.page === page), e = [], r = [];
    if (!w) r.push('nicht gelaufen'); else if (w.error) (/^RUNNER: /.test(w.error) ? r : e).push(w.error.replace(/^RUNNER: /, ''));
    else { if (!w.standalone) e.push('startet vom Home-Bildschirm nicht als eigene App'); if (!w.played) e.push('Grundfunktion nicht bedienbar'); }
    put(id, e, r, { level: 'webapp', installed: !!w?.icon, started: !!w?.standalone });
  }
  return res;
}
if (process.argv[1]?.endsWith('ios.mjs')) {
  let f = []; try { f = JSON.parse(fs.readFileSync('out/visit.json', 'utf8')); } catch {}
  const r = judge(f, (process.env.ONLY || 'iphone-seiten,iphone-metronome,iphone-clavier').split(',')); fs.mkdirSync('out', { recursive: true });
  fs.writeFileSync('out/result.json', JSON.stringify(r, null, 1)); console.log(r); process.exitCode = r.every(x => x.ok) ? 0 : 1;
}
