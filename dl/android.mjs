import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { targets, SITE } from './targets.mjs'; import { testUrl } from './no-tracking.mjs'; import { each, sh, say, wait, OUT } from './browser.mjs';
const adb = (...a) => sh('adb', ['shell', ...a]); let n = 0;
const pic = name => { const f = `${String(++n).padStart(3, '0')}-${name}.png`; try { fs.writeFileSync(path.join(OUT, f), execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 26 })); } catch {} say('Bild', f); return f; };
const un = s => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#10;/g, ' ');
const nodes = () => { adb('uiautomator', 'dump', '/sdcard/u.xml'); return [...adb('cat', '/sdcard/u.xml').matchAll(/<node [^>]*>/g)].map(([x]) => { const g = k => un(x.match(new RegExp(`${k}="([^"]*)"`))?.[1] ?? ''), b = g('bounds').match(/\d+/g)?.map(Number) ?? [0, 0, 0, 0];
  return { s: g('text') || g('content-desc'), id: g('resource-id'), pkg: g('package'), cls: g('class'), on: g('enabled') === 'true', checked: g('checked') === 'true', x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, h: b[3] - b[1] }; }); };
const tap = async (e, what) => { say('Tippen', what ?? e.s, e.x, e.y); adb('input', 'tap', String(Math.round(e.x)), String(Math.round(e.y))); await wait(1800); };
const list = (await targets()).filter(t => t.platform === 'android');
const PKGOF = () => adb('pm', 'list', 'packages', '-3').split('\n').map(x => x.replace('package:', '').trim()).filter(Boolean);
const results = await each(list, async (t, r) => {
  r.system = 'Android ' + adb('getprop', 'ro.build.version.release'); const before = new Set(PKGOF());
  for (const p of before) if (/clavier|8020/i.test(p)) { sh('adb', ['uninstall', p]); before.delete(p); }
  adb('rm', '-f', '/sdcard/Download/Clavier*'); adb('am', 'start', '-a', 'android.intent.action.VIEW', '-d', testUrl(SITE + t.page), 'com.android.chrome'); await wait(9000);
  const WARN = /schädlich|harmful|Sicherheit|unbekannt|unknown|not allowed|Play Protect|nicht berechtigt|scan/i; let last = '', pkg, idle = 0;
  for (let i = 0; i < 110; i++) {
    const ns = nodes(), find = re => ns.find(e => e.on && e.h > 8 && re.test(e.s)), text = ns.map(e => e.s).filter(Boolean).join(' · '), top = ns[0]?.pkg ?? '';
    if (!/^com\.android\.chrome$/.test(top) || !r.clicked || WARN.test(text)) if (text !== last && WARN.test(text) && r.clicked && !r.warnings.some(w => w.text === text.slice(0, 500))) r.warnings.push({ where: top, text: text.slice(0, 500), shot: pic(t.id + '-meldung') });
    if (i % 6 === 0 || text.slice(0, 200) !== last.slice(0, 200)) say(top, text.slice(0, 260)); last = text;
    pkg = PKGOF().find(p => !before.has(p)); if (pkg) { r.installed = true; if (!r.shots.some(s => /installiert/.test(s))) { await wait(1500); r.shots.push(pic(t.id + '-installiert')); } const o = nodes().find(e => /^(Open|Öffnen)$/i.test(e.s) && !/chrome/.test(e.pkg)); if (o) await tap(o); break; }
    const first = find(/^(Use without an account|Ohne Konto verwenden|Accept & continue|No thanks|Nein danke|Got it|Skip|Not now|Close app)$/i); if (first && !r.clicked) { await tap(first); continue; }
    if (!r.clicked) { const no = find(/^(Ablehnen|Nur (notwendige|essenzielle).*|Essential only)$/i), b = ns.filter(e => /^(APK laden|(Für )?Android[^.]{0,30}(laden|APK|herunterladen)|APK herunterladen)$/i.test(e.s.trim()) && e.h > 8 && e.pkg === 'com.android.chrome' && !/^http|8020musicschool/.test(e.s));
      if (no) { await tap(no); continue; } const H = Math.max(...ns.map(e => e.y + e.h / 2)); const v = b.find(e => e.y > H * .15 && e.y < H * .9);
      const all = !r.opened && find(/^(Downloads anzeigen|Alle Downloads)$/i); if (!v && all) { r.opened = true; await tap(all); await wait(1200); continue; }
      if (v) { r.shots.push(pic(t.id + '-seite')); r.button = v.s; await tap(v); r.clicked = true; continue; }
      adb('input', 'swipe', '500', '1500', '500', '900', '400'); await wait(800); continue; }
    const act = [/^(Scan app|App scannen)$/i, /^(Download anyway|Trotzdem herunterladen)$/i, /^(Install without scanning|Ohne Scan installieren)$/i, /^(More details|Weitere Details|Mehr Details)$/i, /^(Install anyway|Trotzdem installieren)$/i, /^(Install|Installieren|Update)$/i, /^(Continue|Weiter)$/i, /^(Download|Herunterladen)$/i];
    if (/com\.android\.settings/.test(top)) { const row = ns.find(e => /^(Allow from this source|Aus dieser Quelle|.*Quelle zulassen)/i.test(e.s)), sw = ns.find(e => /Switch|Toggle/.test(e.cls)) ?? row; if (!sw) { await wait(1500); continue; }
      const on = () => nodes().some(e => e.checked); if (!on()) { await tap(sw, 'Schalter Quelle erlauben'); if (!on() && row) await tap(row, 'Zeile Quelle erlauben'); say('Quelle erlaubt', on(), JSON.stringify(ns.filter(e => /Switch|widget\.(Switch|Toggle)/.test(e.cls)))); r.shots.push(pic(t.id + '-quelle-erlaubt')); }
      adb('input', 'keyevent', '4'); idle = 0; await wait(2500); continue; }
    const allow = /not allowed to install|nicht.*(installieren|berechtigt)|unknown apps/i.test(text) && find(/^(Settings|Einstellungen)$/i); if (allow) { await tap(allow); continue; }
    // Chrome's own Install belongs to the web app, the APK is installed by the system installer.
    const a = act.map(re => ns.find(e => e.on && e.h > 8 && re.test(e.s) && !(e.pkg === 'com.android.chrome' && /^(Install|Installieren|Update)$/i.test(e.s)))).find(Boolean); if (a) { idle = 0; await tap(a); continue; }
    const open = ns.find(e => /^(Open|Öffnen)$/i.test(e.s) && /chrome|systemui/.test(e.pkg)); if (open) { r.loaded = true; r.shots.push(pic(t.id + '-geladen')); idle = 0; await tap(open); continue; }
    if (r.loaded && ++idle === 8 && top === 'com.android.chrome') { const b = find(/^APK laden$/); if (b) { say('Erneut geladen, Installationsfrage blieb aus'); await tap(b); continue; } }
    if (i === 60 && !r.loaded) { say('Downloads', adb('ls', '-la', '/sdcard/Download')); r.shots.push(pic(t.id + '-wartet')); }
    await wait(2500);
  }
  if (!r.clicked) { r.shots.push(pic(t.id + '-kein-knopf')); throw new Error('Knopf nicht erreicht'); }
  if (!pkg) { r.shots.push(pic(t.id + '-nicht-installiert')); throw new Error('App nicht installiert: ' + last.slice(0, 300)); }
  r.loaded = true; r.package = pkg; r.version = adb('dumpsys', 'package', pkg).match(/versionName=(\S+)/)?.[1];
  await wait(8000);
  for (let i = 0; i < 4; i++) { const ns = nodes(); if (!/permissioncontroller/.test(ns[0]?.pkg ?? '')) break; r.permissions = [...r.permissions ?? [], ns.map(e => e.s).filter(Boolean)[0]]; r.shots.push(pic(t.id + '-freigabe'));
    const b = ns.find(e => /^(While using the app|Bei Nutzung der App|Allow|Zulassen)$/i.test(e.s)); if (!b) break; await tap(b); await wait(2500); }
  let focus = ''; for (let i = 0; i < 12 && !focus.includes(pkg + '/'); i++) { await wait(2500); focus = adb('dumpsys', 'window').match(/mCurrentFocus=.*/g)?.join(' ') ?? ''; say('Vordergrund', focus); } r.window = focus; r.shots.push(pic(t.id + '-gestartet')); say('Inhalt', nodes().map(e => e.s).filter(Boolean).join(' · ').slice(0, 400));
  if (!focus.includes(pkg + '/')) throw new Error('App nicht im Vordergrund: ' + focus);
  if (!adb('pidof', pkg).match(/\d/)) throw new Error('App läuft nicht'); r.started = true;
  if (r.version !== t.version) throw new Error(`Version ${r.version} statt ${t.version}`);
}, targets);
process.exit(results.every(r => r.ok) ? 0 : 1);
