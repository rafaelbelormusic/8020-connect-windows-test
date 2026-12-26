import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { spawn, spawnSync } from 'node:child_process';
import { targets } from './targets.mjs'; import { browser, fetchByClick, each, sh, say, wait, shot, mouse, OUT } from './browser.mjs'; import { safari } from './safari.mjs';
const js = (...a) => sh('osascript', ['-l', 'JavaScript', 'dl/mac.js', ...a]), J = s => { try { return JSON.parse(s); } catch { say('js', s.slice(0, 200)); return []; } };
// Finder's double click; must never block, the system may show a question first.
const openFile = f => { spawn('open', [f], { stdio: 'ignore', detached: true }).unref(); };
const windows = () => J(js('windows')), ui = p => J(js('ui', p));
const only = process.env.ONLY?.split(',').filter(Boolean), list = (await targets()).filter(t => t.platform === 'mac' && (!only?.length || only.includes(t.id)));
const gate = sh('spctl', ['--status']); say('Gatekeeper', gate); say(sh('sw_vers'));
const DIALOGS = ['CoreServicesUIAgent', 'UserNotificationCenter', 'Installer', 'SecurityAgent', 'universalAccessAuthWarn'];
const pass = crypto.randomBytes(9).toString('hex'); let admin;
// The dialog needs a real administrator password; the runner's own is unknown.
const account = () => { if (admin) return admin; const works = u => !sh('dscl', ['.', '-authonly', u, pass]).startsWith('ERR');
  sh('sudo', ['dscl', '.', '-passwd', '/Users/runner', pass]); if (works('runner')) admin = 'runner';
  else { sh('sudo', ['sysadminctl', '-addUser', 'kunde', '-fullName', 'kunde', '-password', pass, '-admin']); if (works('kunde')) admin = 'kunde'; }
  say('Administrator', admin); if (!admin) throw new Error('RUNNER: kein Administrator mit bekanntem Passwort'); return admin; };
const press = async (p, re) => { const b = ui(p).find(e => /Button/.test(e.r) && e.en && re.test(e.s)); if (!b) return false; say('Klick', p, b.s, Math.round(b.x), Math.round(b.y)); mouse(b.x, b.y); await wait(1500); return b.s; };
// The progress window "Verifying …" is no question; its only button would cancel the start.
const texts = p => { const x = ui(p).filter(e => /StaticText/.test(e.r) && e.s).map(e => e.s).join(' · '); return /^(Verifying|Überprüf|.*wird überprüft)/i.test(x) ? '' : x; };
const seen = (r, t, where, text) => { if (text && !r.warnings.some(w => w.text === text)) { r.warnings.push({ where, text, shot: shot(t.id + '-meldung') }); } };
const quarantine = (f, r) => { const q = sh('xattr', ['-p', 'com.apple.quarantine', f]); r.mark = !q.startsWith('ERR'); if (!r.mark) throw new Error('RUNNER: Datei ohne Internet-Kennzeichnung, Warnungen nicht aussagekräftig'); };
const plist = (f, k) => sh('defaults', ['read', path.join(f, 'Contents/Info.plist'), k]);
const signature = (f, r, type) => { r.signature = sh('spctl', ['-a', '-vv', '-t', type, f]).replace(/\s+/g, ' ').replace(f, '').slice(0, 260); r.staple = sh('xcrun', ['stapler', 'validate', f]).includes('worked'); };
// macOS may run a downloaded app from a random read-only path, so only the bundle name is reliable.
const inApp = app => '/' + path.basename(app) + '/Contents/MacOS/';
const same = (a, b) => a.replace(/(\.0)+$/, '') === b.replace(/(\.0)+$/, '');
async function start(app, t, r) {
  const exe = plist(app, 'CFBundleExecutable'), name = path.basename(app, '.app');
  r.version = plist(app, 'CFBundleShortVersionString'); const before = Date.now();
  openFile(app);
  let win; for (let i = 0; i < 90; i++) {
    await wait(1500);
    for (const p of DIALOGS.slice(0, 2)) { const x = texts(p); if (x) { seen(r, t, 'Start', x); r.dialogButtons ??= ui(p).filter(e => /Button/.test(e.r) && e.s).map(e => e.s);
      if (!await press(p, /^(Öffnen|Open|Erlauben|Allow|OK)$/)) await press(p, /^(?!stop progress)./i); } }
    const procs = new Set(sh('pgrep', ['-f', inApp(app)]).split('\n').map(Number));
    win = windows().filter(w => procs.has(w.pid) && w.layer < 20 && w.w > 200 && w.h > 150).sort((a, b) => b.w * b.h - a.w * a.h)[0];
    if (win && i > 5) break;
  }
  if (!win) { r.shots.push(shot(t.id + '-kein-fenster')); throw new Error(`${name} zeigt kein Fenster (${exe}); Fenster: ` + windows().map(w => w.owner).join(',')); }
  await wait(6000); for (const p of DIALOGS.slice(0, 2)) { const x = texts(p); if (x) seen(r, t, 'Nach dem Start', x); }
  // 8020 Connect asks for the recording folder first; the app itself is only visible after the answer.
  const own = windows().find(w => w.pid === win.pid)?.owner; for (let i = 0; i < 6 && own; i++) { const q = shot(t.id + '-erste-frage'), b = await press(own, /^(Aufnahmeordner verwenden|Use recording folder)$/); if (!b) break; r.firstQuestion = b; r.shots.push(q); await wait(8000); }
  win = windows().filter(w => w.pid === win.pid && w.layer < 20 && w.w > 200 && w.h > 150).sort((a, b) => b.w * b.h - a.w * a.h)[0] ?? win;
  const s = shot(t.id + '-gestartet'); r.shots.push(s); r.window = { name: win.name, w: win.w, h: win.h, sec: Math.round((Date.now() - before) / 1000) };
  r.colors = Number(js('colors', path.resolve(OUT, s), ...[win.x, win.y, win.w, win.h].map(String)));
  if (!(r.colors >= 4)) throw new Error(`Fenster wirkt leer (${r.colors} Farben)`);
  if (sh('pgrep', ['-f', inApp(app)]).startsWith('ERR')) throw new Error(name + ' beendet sich wieder');
  r.started = true;
  if (t.version && !same(r.version, t.version)) throw new Error(`Version ${r.version} statt ${t.version}`);
}
const quit = async app => { sh('osascript', ['-e', `tell application "${path.basename(app, '.app')}" to quit`], { timeout: 15000 }); await wait(2500); sh('pkill', ['-f', inApp(app)]); await wait(1000); };
async function pkg(f, t, r) {
  signature(f, r, 'install');
  account(); for (const p of ['Installer', 'SecurityAgent']) sh('sudo', ['pkill', '-x', p]); await wait(2000);
  openFile(f); let done = false, asked = 0;
  for (let i = 0; i < 90 && !done; i++) {
    await wait(2000);
    const w = texts('CoreServicesUIAgent'); if (w) { seen(r, t, 'Installationsdatei öffnen', w); await press('CoreServicesUIAgent', /^(Öffnen|Open|OK)$/); }
    const ask = windows().find(w => /SecurityAgent|coreautha/i.test(w.owner));
    if (ask) { if (++asked > 3) { sh('sudo', ['pkill', '-x', 'SecurityAgent']); throw new Error('RUNNER: Passwort wird nicht angenommen'); }
      r.shots.push(shot(t.id + '-passwort')); if (admin !== 'runner') { mouse(ask.x + ask.w / 2, ask.y + ask.h * .59); await wait(400); js('user', admin); } js('type', pass); r.password = true; await wait(4000); continue; }
    const x = texts('Installer'); if (/erfolgreich|successful/i.test(x)) { done = true; r.shots.push(shot(t.id + '-installiert')); await press('Installer', /^(Schließen|Close)$/); await wait(1500); for (const p of ['Installer', 'UserNotificationCenter']) await press(p, /^(Behalten|Keep)$/); break; }
    if (/fehlgeschlagen|failed/i.test(x)) { r.shots.push(shot(t.id + '-installation-fehler')); throw new Error('Installation: ' + x.slice(0, 300)); }
    if (i % 4 === 0) r.shots.push(shot(t.id + '-installer'));
    await press('Installer', /^(Erlauben|Allow|Fortfahren|Continue|Akzeptieren|Agree|Installieren|Install)$/);
  }
  if (!done) throw new Error('Installationsprogramm kommt nicht zum Ende: ' + texts('Installer').slice(0, 300));
  r.installed = true;
}
const finder = (items, to) => sh('osascript', ['-e', `tell application "Finder" to move {${items.map(i => `POSIX file "${i}"`).join(', ')}} to (POSIX file "${to}" as alias) with replacing`]);
async function unzip(f) { const dir = path.dirname(f), old = new Set(fs.readdirSync(dir)); openFile(f);
  // The folder appears empty first and is filled later: done means not empty and unchanged for a while.
  let fresh = [], size = '', calm = 0; for (let i = 0; i < 160 && calm < 4; i++) { await wait(1500); fresh = fs.readdirSync(dir).filter(x => !old.has(x) && !x.startsWith('.'));
    const s = fresh.map(x => sh('du', ['-sk', path.join(dir, x)])).join(), full = fresh.length && fresh.every(x => { const p = path.join(dir, x); return !fs.statSync(p).isDirectory() || fs.readdirSync(p).some(y => !y.startsWith('.')); });
    calm = full && s === size ? calm + 1 : 0; size = s; }
  if (!fresh.length) throw new Error('ZIP lässt sich nicht entpacken');
  let out = fresh.map(x => path.join(dir, x)); if (out.length === 1 && !/\.(app|component|vst3)$/.test(out[0])) out = fs.readdirSync(out[0]).filter(x => !x.startsWith('.')).map(x => path.join(out[0], x)); return out; }
// Double click opens the disk image, then the app is dragged to the programs folder.
async function mount(f, t, r) {
  for (const v of fs.readdirSync('/Volumes').filter(v => /8020/.test(v))) sh('hdiutil', ['detach', '-force', '/Volumes/' + v]); // left over from a failed attempt
  const old = new Set(fs.readdirSync('/Volumes')); openFile(f); let vol; for (let i = 0; i < 60 && !vol; i++) { await wait(1500); const x = texts('CoreServicesUIAgent'); if (x) { seen(r, t, 'Datei öffnen', x); await press('CoreServicesUIAgent', /^(Öffnen|Open|OK)$/); } vol = fs.readdirSync('/Volumes').find(v => !old.has(v)); }
  if (!vol) throw new Error('DMG lässt sich nicht öffnen'); await wait(3000); r.shots.push(shot(t.id + '-dmg')); const dir = '/Volumes/' + vol, name = fs.readdirSync(dir).find(x => x.endsWith('.app')); if (!name) throw new Error('App fehlt im DMG');
  // The package of a newer version belongs to the system; a customer with an old Mac never had it, so it must not be in the way.
  await quit('/Applications/' + name); sh('sudo', ['rm', '-rf', '/Applications/' + name]); const m = sh('osascript', ['-e', `tell application "Finder" to duplicate (POSIX file "${dir}/${name}") to (POSIX file "/Applications" as alias) with replacing`], { timeout: 180000 }), to = '/Applications/' + name;
  if (!fs.existsSync(to + '/Contents/Info.plist')) throw new Error('Kopieren nach Programme: ' + m); sh('hdiutil', ['detach', dir]); signature(to, r, 'exec'); r.installed = true; return to;
}
async function plugin(items, t, r) {
  const home = process.env.HOME + '/Library/Audio/Plug-Ins/'; r.plugins = [];
  for (const [ext, sub] of [['component', 'Components'], ['vst3', 'VST3']]) {
    const f = items.find(x => x.endsWith(ext)); if (!f) throw new Error(ext + ' fehlt im Paket'); fs.mkdirSync(home + sub, { recursive: true });
    const m = finder([f], home + sub), to = path.join(home, sub, path.basename(f)); if (!fs.existsSync(to)) throw new Error('Kopieren: ' + m);
    const p = { ext, version: plist(to, 'CFBundleShortVersionString'), sign: sh('spctl', ['-a', '-vv', '-t', 'install', to]).replace(/\s+/g, ' ').replace(to, '').slice(0, 160) };
    if (ext === 'component') { sh('killall', ['-9', 'AudioComponentRegistrar']); await wait(2000); const c = JSON.parse(sh('plutil', ['-extract', 'AudioComponents.0', 'json', '-o', '-', to + '/Contents/Info.plist']));
      const v = sh('auval', ['-v', c.type, c.subtype, c.manufacturer], { timeout: 240000 }); p.auval = v.includes('AU VALIDATION SUCCEEDED'); if (!p.auval) p.log = v.slice(-600); }
    r.plugins.push(p); const x = texts('CoreServicesUIAgent'); if (x) { seen(r, t, 'Plugin laden', x); await press('CoreServicesUIAgent', /^(?!stop progress)./i); }
    if (p.auval === false) throw new Error('Audio Unit besteht Prüfung nicht: ' + p.log);
    if (t.version && !same(p.version, t.version)) throw new Error(`${ext} Version ${p.version} statt ${t.version}`);
  }
  r.version ??= r.plugins[0].version; r.installed = true;
}
// GATE=<room>: the package for Macs, once loaded with Safari and once with Chrome, installed, started and in a room of the server under test.
if (process.env.GATE) {
  const BASE = process.env.BASE, APP = '/Applications/8020 Connect.app', build = () => fetch(BASE + '/build-commit.txt').then(async r => { const s = (await r.text()).trim(); if (!r.ok || !/^[a-f0-9]{7,40}$/.test(s)) throw new Error('Build unbekannt'); return s; });
  // The app remembers the last room: that name is secret and must not be in the pictures of the next round.
  const forget = () => { for (const d of ['Application Support', 'Saved Application State', 'Caches']) { const p = path.join(process.env.HOME, 'Library', d); for (const x of fs.existsSync(p) ? fs.readdirSync(p) : []) if (/8020.?connect/i.test(x)) fs.rmSync(path.join(p, x), { recursive: true, force: true }); } };
  // A test server without packages of its own hands out nothing: then the public package joins that server.
  const own = await fetch(BASE + '/releases/stable/downloads.json').then(r => r.ok, () => false); if (own) throw new Error('Testserver hat eigene Pakete: targets.mjs muss dessen Verzeichnis lesen');
  const first = await build(), t = (await targets()).find(x => x.id === 'connect-mac'); if (!t.sha512) throw new Error('Prüfsumme fehlt in downloads.json');
  const res = await each(['safari', 'chrome'].map(b => ({ ...t, b, id: 'gate-' + b, page: 'https://www.8020musicschool.com/connect' })), async (t, r) => {
    r.joined = false; if (fs.existsSync(APP)) { await quit(APP); sh('sudo', ['rm', '-rf', APP]); if (fs.existsSync(APP)) throw new Error('RUNNER: alte App bleibt liegen'); }
    let f; if (t.b === 'safari') f = await safari(t, r); else { const b = await browser(); r.browser = b.v; try { f = await fetchByClick(b, t, r); } finally { await b.close(); } }
    quarantine(f, r); await pkg(f, t, r); await start(APP, t, r); await quit(APP);
    const j = spawnSync('bash', ['dl/join.sh', `${process.env.GATE}-${t.b}-${r.tries}`], { encoding: 'utf8' }); console.log(j.stdout, j.stderr.slice(-500)); r.joined = j.status === 0; await quit(APP); forget(); fs.rmSync(f, { force: true });
    if (!r.joined) throw new Error('Raumbeitritt nicht bestanden');
  });
  if (await build() !== first) throw new Error('Testserver wurde während des Laufs getauscht');
  fs.mkdirSync('gate', { recursive: true });
  fs.writeFileSync('gate/download-gate.json', JSON.stringify({ build: first, package: { file: t.file, version: t.version, page: '/connect' }, attempts: res.map(r => ({ browser: r.id.slice(5), clicked: r.clicked === true, downloaded: r.loaded === true && r.checksum === true, installed: r.installed === true, joined: r.joined === true, ...(r.checksum === true && { fileSha512: t.sha512 }) })) }, null, 1));
  process.exit(res.every(r => r.ok) ? 0 : 1);
}
const results = await each(list, async (t, r) => {
  r.gatekeeper = gate; const b = await browser(); r.browser = b.v; let f; try { f = await fetchByClick(b, t, r); } finally { await b.close(); }
  quarantine(f, r);
  if (t.level === 'load') { signature(f, r, 'open'); fs.rmSync(f); return; }
  if (f.endsWith('.pkg')) { await pkg(f, t, r); const app = '/Applications/8020 Connect.app'; await start(app, t, r); await quit(app); return; }
  if (f.endsWith('.dmg')) { signature(f, r, 'open'); const app = await mount(f, t, r); await start(app, t, r); await quit(app); return; }
  const items = await unzip(f); say('Inhalt', items); const app = items.find(x => x.endsWith('.app'));
  if (t.level === 'full') { if (!app) throw new Error('App fehlt im Paket'); quarantine(app, r); signature(app, r, 'exec');
    const m = finder([app], '/Applications'), to = '/Applications/' + path.basename(app); if (!fs.existsSync(to)) throw new Error('Kopieren nach Programme: ' + m); r.installed = true; await start(to, t, r); await quit(to); }
  if (t.level === 'plugin' || items.some(x => x.endsWith('.component'))) await plugin(items, t, r);
}, targets);
process.exit(results.every(r => r.ok) ? 0 : 1);
