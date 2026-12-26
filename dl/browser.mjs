// A normal browser window (no download interception, so the system sets its usual "from the internet" mark).
// The debugging port is used only to read positions; every click is a mouse click of the operating system.
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { CHROME_BLOCK, testUrl } from './no-tracking.mjs';
export const wait = ms => new Promise(r => setTimeout(r, ms));
export const say = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
export const sh = (c, a = [], o = {}) => { try { return execFileSync(c, a, { encoding: 'utf8', timeout: 90000, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 26, ...o }).trim(); } catch (e) { return ('ERR ' + (e.stdout ?? '') + (e.stderr ?? e.message)).trim().slice(0, 900); } };
const here = import.meta.dirname, P = process.platform;
export const OUT = 'out'; fs.mkdirSync(OUT, { recursive: true });
let n = 0;
export const shot = name => {
  const f = path.resolve(OUT, `${String(++n).padStart(3, '0')}-${name}.png`);
  if (P === 'darwin') sh('screencapture', ['-x', f]);
  else if (P === 'win32') sh('pwsh', ['-NoProfile', '-File', path.join(here, 'win.ps1'), '-Shot', f]);
  else sh('import', ['-window', 'root', f]);
  say('Bild', path.basename(f)); return path.basename(f);
};
export const mouse = (x, y, click = true) => {
  x = Math.round(x); y = Math.round(y);
  if (P === 'darwin') return sh('osascript', ['-l', 'JavaScript', path.join(here, 'mac.js'), 'mouse', String(x), String(y), click ? '1' : '0']);
  if (P === 'win32') return sh('pwsh', ['-NoProfile', '-File', path.join(here, 'win.ps1'), '-X', String(x), '-Y', String(y), ...(click ? ['-Click'] : [])]);
  sh('xdotool', ['mousemove', String(x), String(y)]); if (click) sh('xdotool', ['click', '1']);
};
const BIN = P === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : P === 'win32' ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe' : 'google-chrome';
export async function browser() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-')), args = ['--remote-debugging-port=9222', '--user-data-dir=' + dir, '--no-first-run', '--no-default-browser-check', CHROME_BLOCK, '--lang=de', '--window-position=0,0', '--window-size=1100,740', 'about:blank'];
  spawn(BIN, args, { stdio: 'ignore', detached: true }).unref();
  let v; for (let i = 0; i < 60 && !v; i++) { await wait(1000); v = await fetch('http://127.0.0.1:9222/json/version').then(r => r.json(), () => null); }
  if (!v) { shot('browser-startet-nicht'); throw new Error('RUNNER: Browser startet nicht'); }
  const ws = new WebSocket(v.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const pend = new Map(), dl = new Map();
  ws.onmessage = m => { const d = JSON.parse(m.data);
    if (d.id) { pend.get(d.id)?.(d); pend.delete(d.id); }
    else if (d.method === 'Browser.downloadWillBegin') dl.set(d.params.guid, { guid: d.params.guid, name: d.params.suggestedFilename, state: 'begin' });
    else if (d.method === 'Browser.downloadProgress') Object.assign(dl.get(d.params.guid) ?? {}, { total: d.params.totalBytes, got: d.params.receivedBytes, state: d.params.state }); };
  const call = (method, params = {}, sessionId) => new Promise(r => { const e = setTimeout(() => r({ error: 'timeout' }), 60000); pend.set(++id, d => { clearTimeout(e); r(d.result ?? { error: d.error }); }); ws.send(JSON.stringify({ id, method, params, sessionId })); });
  await call('Browser.setDownloadBehavior', { behavior: 'default', eventsEnabled: true });
  const tab = (await call('Target.getTargets')).targetInfos.find(t => t.type === 'page');
  const { sessionId } = await call('Target.attachToTarget', { targetId: tab.targetId, flatten: true });
  const ev = async e => (await call('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }, sessionId)).result?.value;
  const at = async sel => {
    await ev(`document.querySelector(${JSON.stringify(sel)})?.scrollIntoView({block:'center',behavior:'instant'})`); await wait(700);
    return ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const b=e.getBoundingClientRect();if(!b.width)return null;const x=b.x+b.width/2,y=b.y+b.height/2,h=document.elementFromPoint(x,y);
     window.__m=null;if(!window.__l){window.__l=1;addEventListener('mousemove',m=>window.__m=[m.clientX,m.clientY,m.isTrusted],true)}
     return {x,y,free:!!h&&(e.contains(h)||h.contains(e)),text:e.innerText.trim().replace(/\\s+/g,' ').slice(0,80),href:e.href||'',over:h?.outerHTML.slice(0,120),sx:screenX+(outerWidth-innerWidth)/2,sy:screenY+outerHeight-innerHeight,d:devicePixelRatio}})()`);
  };
  // Moves the real pointer, corrects by what the page itself measured, then clicks.
  const click = async sel => {
    const p = await at(sel); if (!p) return { ok: false, why: 'Knopf fehlt oder unsichtbar' };
    if (!p.free) return { ok: false, why: 'Knopf verdeckt von ' + p.over, ...p };
    const k = P === 'win32' ? p.d : 1; let X = (p.sx + p.x) * k, Y = (p.sy + p.y) * k, m;
    for (let i = 0; i < 4; i++) { mouse(X - 3, Y - 3, false); mouse(X, Y, false); await wait(250); m = await ev('window.__m');
      if (!m) { say('Zeiger nicht auf der Seite', X, Y); await wait(1500); continue; }
      const dx = p.x - m[0], dy = p.y - m[1]; if (Math.abs(dx) < 3 && Math.abs(dy) < 3) break; X += dx * k; Y += dy * k; }
    if (!m) return { ok: false, why: 'RUNNER: Zeiger erreicht die Seite nicht', ...p };
    mouse(X, Y); return { ok: true, trusted: m[2], ...p };
  };
  const goto = async url => { await call('Page.enable', {}, sessionId); await call('Page.navigate', { url: testUrl(url) }, sessionId); await wait(1500);
    for (let i = 0; i < 30 && await ev('document.readyState') !== 'complete'; i++) await wait(500); await wait(2500);
    await call('Page.bringToFront', {}, sessionId);
    const b = await ev(`(()=>{const e=[...document.querySelectorAll('button')].find(b=>/^(ablehnen|nur notwendige|nur essenzielle|essential only)/i.test(b.innerText.trim())&&b.offsetWidth);if(e)e.id||='dl-reject';return e?.id})()`);
    if (b) { say('Einwilligung abgelehnt'); await click('#' + b); await wait(800); } };
  return { v: v.Browser, call, ev, click, goto, dl, close: async () => {
    // A running download would make the browser ask before it quits.
    for (const d of dl.values()) if (d.state === 'inProgress' || d.state === 'begin') await call('Browser.cancelDownload', { guid: d.guid });
    await Promise.race([call('Browser.close'), wait(8000)]); await wait(1500); if (P !== 'win32') sh('pkill', ['-f', '--', '--user-data-dir=' + dir]); } };
}
/** The complete file must be the one named in downloads.json. */
export const checksum = async (f, t, r) => { if (!t.sha512) return; const h = createHash('sha512'); for await (const c of fs.createReadStream(f)) h.update(c);
  r.checksum = h.digest('hex') === t.sha512; if (!r.checksum) throw new Error('Prüfsumme passt nicht zu downloads.json'); };
export const downloads = path.join(os.homedir(), 'Downloads');
/** Clicks one target on its page and waits for the finished file. cancelAfterStart checks name and size only. */
export async function fetchByClick(b, t, r, { cancelAfterStart = false } = {}) {
  await b.goto(new URL(t.page, 'https://www.8020musicschool.com').href);
  if (t.open) { r.opened = (await b.click(t.open)).ok; await wait(700); }
  r.pageVersion = await b.ev(`document.body.innerText.match(/^Version (\\d[\\d.]*)/m)?.[1]`) ?? null;
  if (r.pageVersion && t.level === 'full' && !t.id.endsWith('-old') && r.pageVersion !== t.version) throw new Error(`Seite nennt Version ${r.pageVersion}, Datei ist ${t.version}`);
  const seen = new Set(b.dl.keys());
  if (!cancelAfterStart) { await b.ev(`document.querySelector(${JSON.stringify(t.sel)})?.scrollIntoView({block:'center',behavior:'instant'})`); await wait(500); r.shots.push(shot(t.id + '-seite')); }
  const c = await b.click(t.sel); r.clicked = c.ok; r.button = c.text; r.trusted = c.trusted; if (!c.ok) throw new Error(c.why);
  let d; for (let i = 0; i < 60 && !d; i++) { await wait(500); d = [...b.dl.values()].find(x => !seen.has(x.guid)); }
  if (!d) { r.shots.push(shot(t.id + '-kein-download')); throw new Error('Klick startet keinen Download'); }
  for (let i = 0; i < 40 && !d.total && d.state !== 'completed'; i++) await wait(250);
  r.file = d.name; r.bytes = d.total;
  // Vercel may rename nothing, but the page's own download attribute can: compare size always, name only without it.
  if (d.total && t.bytes && d.total !== t.bytes) throw new Error(`Datei hat ${d.total} statt ${t.bytes} Bytes`);
  if (cancelAfterStart) { if (d.state !== 'completed') await b.call('Browser.cancelDownload', { guid: d.guid }); return; }
  let last = -1, still = 0;
  while (d.state === 'inProgress' || d.state === 'begin') { await wait(1000); if (d.got === last) { if (++still === 60) break; } else { still = 0; last = d.got; } }
  r.shots.push(shot(t.id + '-geladen'));
  if (d.state !== 'completed') throw new Error(`Download nicht fertig: ${d.state}, ${d.got}/${d.total}`);
  const f = path.join(downloads, d.name); for (let i = 0; i < 20 && !fs.existsSync(f); i++) await wait(500);
  if (!fs.existsSync(f)) throw new Error('Datei liegt nicht unter Downloads: ' + fs.readdirSync(downloads).join(', ').slice(0, 300));
  await checksum(f, t, r); r.loaded = true; return f;
}
export const save = results => fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify(results, null, 1));
/** Runs fn per target, one retry, so a runner hiccup does not count as a product error. */
export async function each(list, fn, fresh) {
  const results = [];
  for (let t of list) {
    let r;
    for (let go = 1; go <= 2; go++) {
      r = { id: t.id, app: t.app, platform: t.platform, level: t.level, print: t.print, expected: t.version, tries: go, clicked: false, loaded: false, installed: false, started: false, warnings: [], shots: [] };
      say('=====', t.id, 'Versuch', go);
      try { if (t.missing) throw new Error(t.missing === true ? 'Download-Knopf fehlt auf ' + t.page : t.missing); await fn(t, r); r.ok = true; break; }
      catch (e) { r.ok = false; r.error = String(e.message).slice(0, 600); say('FEHLER', t.id, r.error);
        // A release during the run changes file and version: compare the retry with what is offered now.
        if (fresh && go === 1) t = (await fresh().catch(() => [])).find(x => x.id === t.id) ?? t; }
    }
    results.push(r); save(results); say(JSON.stringify(r));
  }
  return results;
}
