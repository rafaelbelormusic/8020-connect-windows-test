import fs from 'node:fs'; import path from 'node:path';
import { targets } from './targets.mjs'; import { browser, fetchByClick, each, sh, say, wait, shot, mouse, OUT, downloads } from './browser.mjs';
const ps = (...a) => sh('pwsh', ['-NoProfile', '-File', 'dl/win.ps1', ...a]), cmd = c => sh('pwsh', ['-NoProfile', '-Command', c], { timeout: 400000 });
const J = s => { try { return JSON.parse(s); } catch { say('ps', s.slice(0, 200)); return []; } };
const only = process.env.ONLY?.split(',').filter(Boolean), list = (await targets()).filter(t => t.platform === 'windows' && (!only?.length || only.includes(t.id)));
const system = J(cmd(`$e=Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Explorer';$p=Get-ItemProperty 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\System' -ErrorAction SilentlyContinue;$u=Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System';@{os=(Get-CimInstance Win32_OperatingSystem).Caption;smartscreen=$e.SmartScreenEnabled;policy=$p.EnableSmartScreen;uac=$u.EnableLUA;prompt=$u.ConsentPromptBehaviorAdmin;edge=(Get-ItemProperty 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Edge' -ErrorAction SilentlyContinue|Out-String).Trim()}|ConvertTo-Json -Compress`));
say('System', JSON.stringify(system));
say(ps('-Clear'));
// Windows 11 runners still show the first-sign-in privacy pages; answer them like a person.
for (let i = 0; i < 8; i++) { const b = J(ps('-Button', 'Next|Accept|Weiter|Annehmen')); if (!b?.n) { if (!/Windows 11/.test(system.os) || i > 4) break; shot('begruessung'); say('Fenster', J(ps('-Windows')).map(w => `${w.proc}|${w.title}|${w.cls}|${w.w}x${w.h}`).join(' ; ')); mouse(867, 657); await wait(4000); continue; } say('Begrüßung', b.n); mouse(b.x, b.y); await wait(3500); }
shot('desktop');
const YES = [/^(Weitere Informationen|More info)$/, /^(Trotzdem ausführen|Run anyway)$/, /^(Ausführen|Run)$/, /^(Ja|Yes)$/, /^&?(Installieren|Install)$/, /^(Weiter >?|Next >?|&Next >)$/, /^(Fertigstellen|Finish)$/];
// Starts a file through Explorer like a double click and answers what a customer would have to answer.
async function run(file, t, r, exe, rounds) {
  const before = Date.now(); sh('explorer.exe', [file], { timeout: 15000 }); let win;
  for (let i = 0; i < rounds; i++) {
    await wait(1500); const ws = J(ps('-Find', '1'));
    win = ws.filter(w => w.proc && exe.test(w.proc) && w.w > 300 && w.h > 200).sort((a, b) => b.w * b.h - a.w * a.h)[0];
    let hit; for (const w of ws) for (const re of YES) { const e = (w.items ?? []).find(e => re.test(e.n) && e.on && /Button|Hyperlink|Text/.test(e.t)); if (e && !hit) hit = { w, e }; }
    if (hit) { const text = [hit.w.title, ...hit.w.items.filter(x => /Text|Edit/.test(x.t)).map(x => x.n)].join(' · ').slice(0, 700);
      const p = shot(t.id + '-meldung'); if (!r.warnings.some(x => x.text === text && x.click === hit.e.n)) r.warnings.push({ where: 'Öffnen', text, click: hit.e.n, shot: p });
      say('Klick', hit.w.title, hit.e.n); mouse(hit.e.x, hit.e.y); await wait(1000); continue; }
    if (i % 8 === 1) { r.shots.push(shot(t.id + '-ablauf')); say('Fenster', ws.map(w => `${w.proc}|${w.title}|${w.cls}`).join(' ; ')); }
    if (win) break;
  }
  if (!win) { r.shots.push(shot(t.id + '-kein-fenster')); throw new Error('App zeigt kein Fenster'); }
  await wait(9000); win = J(ps('-Windows')).filter(w => w.proc && exe.test(w.proc) && w.w > 300 && w.h > 200).sort((a, b) => b.w * b.h - a.w * a.h)[0];
  if (!win) throw new Error('Fenster verschwindet wieder');
  // Connect asks for a recording folder first: accept the suggestion like a customer.
  // Windows' own pop-ups on the runner may cover the question, so clear them and check that the click was accepted.
  if (exe.source.includes('Connect')) {
    const ask = () => J(ps('-Button', 'Aufnahmeordner verwenden|Ordner auswählen|Select Folder')); let folder, clicks = 0;
    for (let i = 0; i < 8 && !folder?.n; i++) { folder = ask(); if (!folder?.n) { say('noch keine Ordnerfrage'); await wait(2000); } }
    if (folder?.n) say(ps('-Windows').slice(0, 1500));
    while (folder?.n && clicks++ < 5) {
      say(ps('-Clear')); const ok = J(ps('-Button', 'OK')); if (ok?.n) { say('Windows-Hinweis schließen'); mouse(ok.x, ok.y); await wait(1500); }
      if (clicks === 1) r.shots.push(shot(t.id + '-ordnerfrage')); say('Klick', folder.n, clicks); mouse(folder.x, folder.y); await wait(6000); folder = ask();
    }
    if (folder?.n) { r.shots.push(shot(t.id + '-ordnerfrage-bleibt')); throw new Error('Ordnerfrage lässt sich nicht bestätigen'); }
    await wait(5000);
  }
  if (Number(ps('-Front', '1')) !== win.pid) { mouse(win.x + win.w / 2, win.y + 12); await wait(1200); } // title bar, like a person bringing it to front
  r.front = Number(ps('-Front', '1')) === win.pid;
  const s = shot(t.id + '-gestartet'); r.shots.push(s); r.window = { name: win.title, w: win.w, h: win.h, sec: Math.round((Date.now() - before) / 1000) }; r.path = win.path?.replace(/Users\\[^\\]+/, 'Users\\…');
  r.colors = Number(ps('-Colors', path.resolve(OUT, s) + '|' + [win.x, win.y, win.w, win.h].join(','))); if (!(r.colors >= 4)) throw new Error(`Fenster wirkt leer (${r.colors} Farben)`);
  r.version = cmd(`(Get-Item '${win.path}').VersionInfo.ProductVersion`).replace(/(\d+\.\d+\.\d+)\.0$/, '$1'); r.started = true;
  if (!r.front) throw new Error('RUNNER: App-Fenster liegt nicht vorn');
  if (t.version && r.version !== t.version) throw new Error(`Version ${r.version} statt ${t.version}`);
}
const results = await each(list, async (t, r) => {
  r.system = system; const b = await browser(); r.browser = b.v; let f; try { f = await fetchByClick(b, t, r); } finally { await b.close(); }
  const mark = cmd(`Get-Content -LiteralPath '${f}' -Stream Zone.Identifier | Out-String`); r.mark = /ZoneId=3/.test(mark); if (!r.mark) throw new Error('RUNNER: Datei ohne Internet-Kennzeichnung');
  const sign = x => cmd(`(Get-AuthenticodeSignature -LiteralPath '${x}').Status`);
  if (t.level === 'load') { r.signature = sign(f); fs.rmSync(f); return; }
  if (f.endsWith('.exe')) { r.signature = sign(f); await run(f, t, r, /^8020 Connect$/, 160); r.installed = !/Temp/i.test(r.path ?? 'Temp'); cmd("Stop-Process -Name '8020 Connect' -Force -ErrorAction SilentlyContinue"); return; }
  const dir = path.join(downloads, path.basename(f, '.zip')); // the shell's own "extract all"
  cmd(`New-Item -ItemType Directory -Force '${dir}'|Out-Null;$s=New-Object -ComObject Shell.Application;$s.NameSpace('${dir}').CopyHere($s.NameSpace('${f}').Items(),20)`);
  const exe = path.join(dir, 'Clavier.exe'); if (!fs.existsSync(exe)) throw new Error('Clavier.exe fehlt nach dem Entpacken'); r.signature = sign(exe); r.installed = 'portabel entpackt';
  r.markExe = /ZoneId=3/.test(cmd(`Get-Content -LiteralPath '${exe}' -Stream Zone.Identifier -ErrorAction SilentlyContinue | Out-String`));
  await run(exe, t, r, /^Clavier$/, 40); cmd('Stop-Process -Name Clavier -Force -ErrorAction SilentlyContinue');
}, targets);
process.exit(results.every(r => r.ok) ? 0 : 1);
