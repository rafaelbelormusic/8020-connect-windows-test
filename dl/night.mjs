// node dl/night.mjs plan    clicks every download on the live pages, decides what to install
// node dl/night.mjs report  merges all results into state/latest.json
import fs from 'node:fs'; import path from 'node:path';
import { targets } from './targets.mjs'; import { due, merge } from './state.mjs';
const STATE = 'state/latest.json', read = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const env = process.env, prev = read(STATE);
if (process.argv[2] === 'plan') {
  const { browser, fetchByClick, each, OUT } = await import('./browser.mjs'), only = env.ONLY?.split(',').filter(Boolean);
  const list = await targets().catch(e => { fs.writeFileSync(path.join(OUT, 'site-error.json'), JSON.stringify(String(e.message))); throw e; }); fs.writeFileSync(path.join(OUT, 'targets.json'), JSON.stringify(list));
  const ids = only?.length ? only : env.ALL === 'true' ? list.map(t => t.id) : due(list.filter(t => !t.missing), prev, Date.now());
  fs.writeFileSync(path.join(OUT, 'wanted.json'), JSON.stringify(ids));
  for (const p of ['mac', 'windows', 'android', 'ios']) fs.appendFileSync(env.GITHUB_OUTPUT ?? '/dev/null', `${p}=${list.filter(t => t.platform === p && ids.includes(t.id)).map(t => t.id).join(',')}\n`);
  await each(list.filter(t => !t.visit), async (t, r) => { const b = await browser(); try { await fetchByClick(b, t, r, { cancelAfterStart: true }); } finally { await b.close(); } }, targets); process.exit(0);
} else {
  const all = fs.existsSync('in') ? fs.readdirSync('in') : [], installs = all.filter(d => d !== 'plan').flatMap(d => read(`in/${d}/result.json`) ?? []);
  const s = merge({ prev, targets: read('in/plan/targets.json'), clicks: read('in/plan/result.json') ?? [], wanted: read('in/plan/wanted.json') ?? [], installs, siteError: read('in/plan/site-error.json'), jobs: JSON.parse(env.JOBS || '{}'), now: Date.now(), run: env.RUN_URL });
  fs.mkdirSync('state', { recursive: true }); fs.writeFileSync(STATE, JSON.stringify(s, null, 1));
  const lines = [`Probleme: ${s.problems.length || 'keine'}`, ...s.problems.map(x => '- ' + x), '', `Hinweise: ${s.notes.length || 'keine'}`, ...s.notes.map(x => '- ' + x), '', ...Object.entries(s.installs).map(([k, v]) => `- ${k}: ${v.ok ? 'ok' : v.ok === false ? 'FEHLER' : 'offen'} ${v.version ?? ''} (${v.okAt?.slice(0, 10) ?? 'nie'})`)];
  console.log(lines.join('\n')); if (env.GITHUB_STEP_SUMMARY) fs.appendFileSync(env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
  process.exitCode = s.problems.length ? 1 : 0;
}
