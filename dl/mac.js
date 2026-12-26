// osascript -l JavaScript mac.js <command>
ObjC.import('CoreGraphics'); ObjC.import('AppKit');
function run(a) {
  const se = Application('System Events');
  if (a[0] === 'mouse') { const p = { x: +a[1], y: +a[2] }, ev = t => { $.CGEventPost($.kCGHIDEventTap, $.CGEventCreateMouseEvent($(), t, p, 0)); delay(0.08); };
    ev(5); if (a[3] === '1') { ev(1); ev(2); } return 'ok'; }
  if (a[0] === 'windows') { const l = ObjC.deepUnwrap(ObjC.castRefToObject($.CGWindowListCopyWindowInfo(17, 0)));
    return JSON.stringify(l.filter(w => w.kCGWindowBounds.Width > 60 && w.kCGWindowBounds.Height > 40).map(w => ({ owner: w.kCGWindowOwnerName, pid: w.kCGWindowOwnerPID, name: w.kCGWindowName, layer: w.kCGWindowLayer, x: w.kCGWindowBounds.X, y: w.kCGWindowBounds.Y, w: w.kCGWindowBounds.Width, h: w.kCGWindowBounds.Height }))); }
  if (a[0] === 'ui') { // all texts and buttons of the windows of one process
    const out = []; let p; try { p = se.processes.byName(a[1]); p.name(); } catch (e) { return '[]'; }
    const walk = (e, d) => { let k = []; try { k = e.uiElements(); } catch (x) {} for (const c of k) { let r; try { r = c.role(); } catch (x) { continue; }
      if (/Button|StaticText|TextField|CheckBox/.test(r)) { let s = '', q, z, en = true; try { s = c.name() || c.value() || c.description() || ''; q = c.position(); z = c.size(); en = c.enabled(); } catch (x) {} if (q) out.push({ r: r, s: String(s).slice(0, 300), x: q[0] + z[0] / 2, y: q[1] + z[1] / 2, en: en }); }
      if (d < 7 && !/Button|StaticText|Menu/.test(r)) walk(c, d + 1); } };
    try { for (const w of p.windows()) walk(w, 0); } catch (e) {} return JSON.stringify(out); }
  if (a[0] === 'link') { // position of a web link or button in the front window, by its visible text
    const re = new RegExp(a[2], 'i'); let hit = null, n = 0; const p = se.processes.byName(a[1]);
    const walk = (e, d) => { if (hit || d > 30 || ++n > 1500) return; let k = []; try { k = e.uiElements(); } catch (x) {}
      for (const c of k) { if (hit) return; let r = ''; try { r = c.role(); } catch (x) { continue; } if (/AXToolbar|MenuBar/.test(r)) continue;
        if (r === 'AXLink' || r === 'AXButton' || r === 'AXDisclosureTriangle') { let s = ''; try { s = [c.name(), c.description(), c.title()].filter(Boolean).join(' '); } catch (x) {} if (!s) try { s = c.uiElements().map(x => x.value() || x.name() || '').join(' '); } catch (x) {}
          if (re.test(s)) { const q = c.position(), z = c.size(); if (z[0] > 5) { hit = { s: s.slice(0, 120), x: q[0] + z[0] / 2, y: q[1] + z[1] / 2 }; return; } } }
        walk(c, d + 1); } };
    try { walk(p.windows[0], 0); } catch (e) {} return JSON.stringify(hit); }
  if (a[0] === 'user') { se.keystroke('a', { using: 'command down' }); delay(0.2); se.keystroke(a[1]); delay(0.3); se.keyCode(48); delay(0.3); return 'ok'; }
  if (a[0] === 'type') { se.keystroke(a[1]); delay(0.3); se.keyCode(36); return 'ok'; }
  if (a[0] === 'colors') { const r = $.NSBitmapImageRep.imageRepWithContentsOfFile(a[1]), W = r.pixelsWide, H = r.pixelsHigh, [x, y, w, h] = a.slice(2).map(Number), s = {};
    const k = W / $.NSScreen.mainScreen.frame.size.width;
    for (let i = 0; i < 24; i++) for (let j = 0; j < 24; j++) { const c = r.colorAtXY(Math.min(W - 1, Math.round((x + w * (i + .5) / 24) * k)), Math.min(H - 1, Math.round((y + h * (j + .5) / 24) * k))); s[[c.redComponent, c.greenComponent, c.blueComponent].map(v => Math.round(v * 16)).join()] = 1; }
    return String(Object.keys(s).length); }
}
