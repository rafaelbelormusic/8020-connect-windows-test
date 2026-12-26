// Every way into the Connect download on a Mac, in the real Safari and Chrome: one click with the system mouse, the complete file, its checksum.
import fs from 'node:fs';
import { targets } from './targets.mjs'; import { browser, fetchByClick, each, sh, say } from './browser.mjs'; import { safari } from './safari.mjs';
const PAGES = ['https://www.8020musicschool.com/connect', 'https://connect.8020musicschool.com/download'], all = await targets();
const list = PAGES.flatMap(page => ['connect-mac', 'connect-mac-old'].flatMap(id => ['chrome', 'safari'].map(b => ({ ...all.find(t => t.id === id), id: `${b}-${new URL(page).host.split('.')[0]}-${id}`, b, page, legacy: id.endsWith('old') }))));
say(sh('sw_vers')); say('Safari', sh('defaults', ['read', '/Applications/Safari.app/Contents/Info', 'CFBundleShortVersionString']));
const results = await each(list, async (t, r) => { let f; if (t.b === 'safari') f = await safari(t, r); else { const b = await browser(); r.browser = b.v; try { f = await fetchByClick(b, t, r); } finally { await b.close(); } } fs.rmSync(f, { force: true, recursive: true }); });
process.exit(results.every(r => r.ok) ? 0 : 1);
