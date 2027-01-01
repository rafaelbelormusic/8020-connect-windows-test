import { createHash } from 'node:crypto';
// Public app downloads of www.8020musicschool.com. Versions are read live, never pinned here.
export const SITE = 'https://www.8020musicschool.com';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const CONNECT = 'https://connect.8020musicschool.com/releases/stable/';
const get = async (url, o = {}) => {
  for (let i = 1; ; i++) try {
    const r = await fetch(url, { signal: AbortSignal.timeout(30000), ...o });
    if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
    return r;
  } catch (e) { if (i === 3) throw e; await new Promise(r => setTimeout(r, 4000)); }
};
// level: full = install and start, load = click and download completely, plugin = install and validate the Audio Unit
const FIXED = [
  { id: 'connect-mac', app: '8020 Connect', platform: 'mac', level: 'full', page: '/connect', sel: '#download-mac', manifest: 'mac' },
  { id: 'connect-windows', app: '8020 Connect', platform: 'windows', level: 'full', page: '/connect', sel: '#download-windows', manifest: 'windows' },
  { id: 'connect-mac-old', app: '8020 Connect (macOS 10.15–12)', platform: 'mac', level: 'full', page: '/connect', open: 'summary', sel: '#download-mac-legacy, a[href$=".dmg"]', manifest: 'mac-legacy' },
  { id: 'connect-windows-old', app: '8020 Connect (Windows 7/8)', platform: 'windows', level: 'load', page: '/connect', open: 'summary', sel: '#download-windows-legacy, a[href$="universal.exe"]', manifest: 'windows-legacy' },
  { id: 'clavier-mac', app: 'Clavier', platform: 'mac', level: 'full', page: '/piano-app/downloads', open: '#clavier-platforms:not([open]) > summary', sel: 'a[href="/piano-app/downloads/macos"]' },
  { id: 'clavier-windows', app: 'Clavier', platform: 'windows', level: 'full', page: '/piano-app/downloads', open: '#clavier-platforms:not([open]) > summary', sel: 'a[href="/piano-app/downloads/windows"]' },
  { id: 'clavier-android', app: 'Clavier', platform: 'android', level: 'full', page: '/piano-app/downloads', open: '#clavier-platforms:not([open]) > summary', sel: 'a[href="/piano-app/downloads/android"]' },
  { id: 'metronome-mac', app: '8020 Metronome', platform: 'mac', level: 'full', page: '/metronome/downloads', sel: 'a[href$=".zip"]' },
];
// One broken link must not stop the test of all other downloads.
const attr = (html, sel) => {
  const m = sel.match(/href(\$?)="([^"]+)"/);
  const all = [...html.matchAll(/href="([^"]+)"/g)].map(x => x[1]);
  return all.find(h => m[1] ? h.endsWith(m[2]) : h === m[2]);
};
export async function targets() {
  const manifest = await (await get(CONNECT + 'downloads.json')).json(), pages = {}, out = [];
  const html = async p => pages[p] ??= await (await get(SITE + p)).text();
  const plugins = [...new Set([...(await html('/plugins')).matchAll(/href="(\/downloads\/[^"]+\.zip)"/g)].map(x => x[1]))].filter(h => !/Metronome/.test(h));
  const list = [...FIXED, ...plugins.map(h => ({ id: 'plugin-' + h.match(/8020-(.+?)-\d/)[1].toLowerCase(), app: h.match(/8020-(.+?)-\d/)[1].replace(/-/g, ' '),
    platform: 'mac', level: 'plugin', page: '/plugins', sel: `a[href="${h}"]` }))];
  for (const t of list) {
    const e = t.manifest && manifest.downloads[t.manifest];
    const href = e ? CONNECT + e.file : attr(await html(t.page), t.sel);
    if (!href) { out.push({ ...t, missing: true, print: 'missing' }); continue; }
    let r; try { r = await get(new URL(href, SITE), { method: 'HEAD', headers: { 'accept-encoding': 'identity' } }); } catch (x) { out.push({ ...t, missing: String(x.message), print: 'missing' }); continue; }
    const file = r.headers.get('content-disposition')?.match(/filename="?([^";]+)/)?.[1] ?? decodeURIComponent(new URL(r.url).pathname.split('/').pop());
    const bytes = Number(r.headers.get('content-length'));
    out.push({ ...t, file, bytes, sha512: e?.sha512, version: e?.version ?? file.match(/\d+(?:\.\d+)+/)?.[0], print: [file, bytes, r.headers.get('etag') ?? ''].join('|') });
  }
  // iPhone: no public app exists. Visited are the pages and the two web apps; print = links an iPhone gets.
  const links = async ps => createHash('sha256').update((await Promise.all(ps.map(async p => [...new Set([...(await (await get(SITE + p, { headers: { 'user-agent': IPHONE } })).text()).matchAll(/<a [^>]*href="([^"]+)"/g)].map(x => x[1]))].sort().join()))).join('|')).digest('hex').slice(0, 16);
  for (const [id, app, page, ps] of [['iphone-seiten', 'Download-Seiten', '/connect', ['/connect', '/piano-app/downloads', '/metronome/downloads', '/plugins']], ['iphone-metronome', 'Metronom Web-App', '/metronome', ['/metronome']], ['iphone-clavier', 'Clavier Web-App', '/piano-app', ['/piano-app']]])
    out.push({ id, app, platform: 'ios', level: 'visit', visit: true, page, print: await links(ps) });
  return out;
}
if (process.argv[1]?.endsWith('targets.mjs')) console.log(JSON.stringify(await targets(), null, 1));
