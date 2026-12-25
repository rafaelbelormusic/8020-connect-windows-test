// Pure decisions of the nightly run, so they can be tested without a browser.
const DAY = 864e5;
export const isRunner = e => /^RUNNER:/.test(e ?? '');
// Several machines may report one target: a product error counts first, a disturbed machine last.
const rank = r => r.ok ? 1 : isRunner(r.error) ? 2 : 0;
/** Which targets need a real installation tonight: new file, last attempt not good, or last good one a week old. The iPhone looks every night: a style change alone can bring foreign files back. */
export const due = (targets, prev, now) => targets.filter(t => {
  const p = prev?.installs?.[t.id]; return t.visit || !p?.ok || p.okPrint !== t.print || now - Date.parse(p.okAt) > 6.5 * DAY;
}).map(t => t.id);
/** Merges tonight's results into the public state. problems = product errors, notes = disturbances of the test machines. */
export function merge({ prev, targets, clicks, installs, wanted, jobs = {}, now, run, siteError }) {
  const at = new Date(now).toISOString(), out = { at, run, problems: [], notes: [], clicks: [], installs: {} };
  const name = t => `${t.app} ${{ mac: 'Mac', windows: 'Windows', android: 'Android', ios: 'iPhone' }[t.platform]}`;
  if (!targets?.length) { out.installs = prev?.installs ?? {}; if (siteError) out.problems.push('Download-Seiten nicht lesbar: ' + siteError); else out.notes.push('Klicktest heute nicht gelaufen'); }
  for (const t of targets ?? []) {
    if (!t.visit) {
    const c = clicks.find(x => x.id === t.id); out.clicks.push({ id: t.id, ok: !!c?.ok, file: c?.file, bytes: c?.bytes, version: t.version, error: c?.error });
    if (!c) out.notes.push(`${name(t)}: heute nicht geklickt`);
    else if (!c.ok) (isRunner(c.error) ? out.notes : out.problems).push(`${name(t)}: Klick auf ${t.page}: ${c.error}`);
    }
    const p = prev?.installs?.[t.id] ?? {}, r = installs.filter(x => x.id === t.id).sort((a, b) => rank(a) - rank(b))[0]; let e = { ...p, app: t.app, platform: t.platform };
    if (r && (r.ok || !isRunner(r.error))) {
      e = { app: t.app, platform: t.platform, ok: r.ok, at, run, version: r.version ?? t.version, level: r.level, clicked: r.clicked, loaded: r.loaded, installed: r.installed, started: r.started, error: r.error,
        warnings: r.warnings?.map(w => w.text), okAt: r.ok ? at : p.okAt, okPrint: r.ok ? t.print : p.okPrint };
      if (!r.ok) delete e.unverifiedSince;
    } else if (wanted.includes(t.id)) {
      e.unverifiedSince = p.unverifiedSince ?? at; out.notes.push(`${name(t)}: Installation heute nicht prüfbar (${r?.error ?? 'Job ' + (jobs[t.platform] ?? 'ohne Ergebnis')})`);
      if (now - Date.parse(e.unverifiedSince) > 3 * DAY) out.problems.push(`${name(t)}: Installation seit ${e.unverifiedSince.slice(0, 10)} nicht mehr prüfbar`);
    }
    if (e.ok === false) out.problems.push(`${name(t)}: ${e.error}`);
    out.installs[t.id] = e;
  }
  const clicked = out.clicks.length && out.clicks.every(c => c.ok || (c.error && !isRunner(c.error)));
  out.clickedAt = clicked ? at : prev?.clickedAt ?? at;
  if (now - Date.parse(out.clickedAt) > 3 * DAY) out.problems.push(`Klicktest seit ${out.clickedAt.slice(0, 10)} nicht vollständig gelaufen`);
  return out;
}
