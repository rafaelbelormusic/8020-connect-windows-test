// Every way into the Connect download on a Mac, in the real Safari and Chrome: one click with the system mouse, the complete file, its checksum.
import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process';
import { targets } from './targets.mjs'; import { browser, fetchByClick, each, sh, say, wait, shot, mouse, downloads, checksum } from './browser.mjs';
const js = (...a) => sh('osascript', ['-l', 'JavaScript', 'dl/mac.js', ...a]), J = s => { try { return JSON.parse(s); } catch { say('js', s.slice(0, 300)); return null; } };
const PAGES = ['https://www.8020musicschool.com/connect', 'https://connect.8020musicschool.com/download'], all = await targets();
const list = PAGES.flatMap(page => ['connect-mac', 'connect-mac-old'].flatMap(id => ['chrome', 'safari'].map(b => ({ ...all.find(t => t.id === id), id: `${b}-${new URL(page).host.split('.')[0]}-${id}`, b, page, legacy: id.endsWith('old') }))));
say(sh('sw_vers')); say('Safari', sh('defaults', ['read', '/Applications/Safari.app/Contents/Info', 'CFBundleShortVersionString']));
const bytes = f => { try { const s = fs.statSync(f); return s.isDirectory() ? Math.max(0, ...fs.readdirSync(f).map(x => bytes(path.join(f, x)))) : s.size; } catch { return 0; } };
async function safari(t, r) {
  sh('pkill', ['-x', 'Safari']); await wait(1500); const old = new Set(fs.readdirSync(downloads));
  spawn('open', ['-a', 'Safari', t.page], { stdio: 'ignore', detached: true }).unref(); await wait(12000); sh('osascript', ['-e', 'tell application "Safari" to activate']); await wait(1500);
  const find = re => J(js('link', 'Safari', re)); let l;
  for (let i = 0; i < 4 && !l; i++) { const n = find('^(Ablehnen|Nur notwendige|Nur essenzielle|Essential only)'); if (n) { mouse(n.x, n.y); await wait(1500); }
    if (t.legacy) { const o = find('.*(macOS 10|10\\.15).*'); if (!o) { sh('osascript', ['-e', 'tell application "System Events" to key code 119']); await wait(1200);
      const e = J(js('ui', 'Safari'))?.find(x => /ältere|older/i.test(x.s)); if (e) { mouse(e.x, e.y); await wait(1200); } } l = find('(macOS 10|10\\.15)'); }
    else l = find('Mac'); if (!l) await wait(3000); }
  r.shots.push(shot(t.id + '-seite')); if (!l) throw new Error('RUNNER: Safari-Knopf nicht gefunden');
  r.button = l.s; mouse(l.x, l.y); await wait(2500); r.clicked = true;
  const allow = find('^(Erlauben|Allow)$') ?? J(js('ui', 'Safari'))?.find(x => /Button/.test(x.r) && /^(Erlauben|Allow)$/.test(x.s)); if (allow) { r.warnings.push({ where: 'Safari', text: 'Safari fragt: Downloads von dieser Website erlauben?', shot: shot(t.id + '-frage') }); mouse(allow.x, allow.y); }
  let f, last = -1, still = 0; for (let i = 0; i < 400; i++) { await wait(1500); const fresh = fs.readdirSync(downloads).filter(x => !old.has(x) && !x.startsWith('.')); const done = fresh.find(x => !x.endsWith('.download'));
    if (done && !fresh.some(x => x.endsWith('.download'))) { f = path.join(downloads, done); break; } const n = fresh.reduce((s, x) => s + bytes(path.join(downloads, x)), 0); if (n === last) { if (++still === 40) break; } else { still = 0; last = n; } }
  r.shots.push(shot(t.id + '-geladen')); if (!f) throw new Error('Safari lädt nichts oder nicht fertig: ' + last + ' Bytes');
  r.file = path.basename(f); r.bytes = bytes(f); if (r.bytes !== t.bytes) throw new Error(`Datei hat ${r.bytes} statt ${t.bytes} Bytes`); await checksum(f, t, r); r.loaded = true; r.mark = !sh('xattr', ['-p', 'com.apple.quarantine', f]).startsWith('ERR'); return f;
}
const results = await each(list, async (t, r) => { let f; if (t.b === 'safari') f = await safari(t, r); else { const b = await browser(); r.browser = b.v; try { f = await fetchByClick(b, t, r); } finally { await b.close(); } } fs.rmSync(f, { force: true, recursive: true }); });
process.exit(results.every(r => r.ok) ? 0 : 1);
