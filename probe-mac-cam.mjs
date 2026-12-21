import fs from 'node:fs';
import path from 'node:path';
import {chromium} from 'playwright';
import {spawn, execFileSync} from 'node:child_process';

function makeY4m(file, W, H, F) {
  let seed = 12345;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const base = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = 110 + 38 * Math.sin(x / 9.3) * Math.cos(y / 13.7) + 26 * Math.sin((x + y) / 41) + 18 * Math.sin(x * y / 9000);
    base[y * W + x] = Math.max(16, Math.min(235, v | 0));
  }
  const noise = new Int8Array(1 << 20);
  for (let i = 0; i < noise.length; i++) noise[i] = (rnd() * 13 | 0) - 6;
  const fd = fs.openSync(file, 'w');
  fs.writeSync(fd, `YUV4MPEG2 W${W} H${H} F25:1 Ip A1:1 C420jpeg\n`);
  const cw = W / 2, ch = H / 2, u = new Uint8Array(cw * ch), v = new Uint8Array(cw * ch), Y = new Uint8Array(W * H);
  for (let f = 0; f < F; f++) {
    const off = (rnd() * (noise.length - W * H)) | 0;
    const ph = 2 * Math.PI * f / F;
    const bx = (W / 2 + W / 4 * Math.sin(ph)) | 0, by = (H / 2 + H / 6 * Math.cos(ph * 2)) | 0;
    for (let i = 0; i < W * H; i++) { const n = base[i] + noise[(off + i) & (noise.length - 1)]; Y[i] = n < 16 ? 16 : n > 235 ? 235 : n; }
    for (let y = Math.max(0, by - (H >> 3)); y < Math.min(H, by + (H >> 3)); y++)
      for (let x = Math.max(0, bx - (W >> 4)); x < Math.min(W, bx + (W >> 4)); x++)
        Y[y * W + x] = Math.min(235, 180 + ((x ^ y ^ f) & 31));
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      u[y * cw + x] = 128 + (30 * Math.sin(x / 20 + ph)) | 0;
      v[y * cw + x] = 128 + (30 * Math.cos(y / 17 - ph)) | 0;
    }
    fs.writeSync(fd, 'FRAME\n'); fs.writeSync(fd, Y); fs.writeSync(fd, u); fs.writeSync(fd, v);
  }
  fs.closeSync(fd);
  return fs.statSync(file).size;
}

const dir = path.resolve('cam-probe');
fs.mkdirSync(dir, {recursive: true});
const HOST_APP = process.env.HOST_APP;
const sleep = ms => new Promise(r => setTimeout(r, ms));

// 1) Test in real 8020 Connect Electron app
for (const [W, H, F] of [[1280, 720, 100], [960, 540, 50], [640, 360, 50], [640, 480, 50]]) {
  const file = path.join(dir, `cam-${W}x${H}.y4m`);
  const bytes = makeY4m(file, W, H, F);
  const port = 9340;
  const app = spawn(HOST_APP, [
    '--remote-debugging-port=' + port,
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    `--use-file-for-fake-video-capture=${file}`,
    '--autoplay-policy=no-user-gesture-required',
  ], {stdio: 'ignore'});
  for (let i = 0; i < 40; i++) { await sleep(500); try { await fetch(`http://127.0.0.1:${port}/json/version`); break; } catch {} }
  await sleep(6000);
  try {
    for (const k of ['Cancel', 'Abbrechen', 'Später', 'Nicht jetzt'])
      execFileSync('osascript', ['-e', `tell application "System Events" to tell process "8020 Connect" to repeat with w in windows\ntry\nclick button "${k}" of sheet 1 of w\nend try\ntry\nclick button "${k}" of w\nend try\nend repeat`], {timeout: 10000});
  } catch {}
  const b = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  let p = null;
  for (let i = 0; i < 40 && !p; i++) {
    for (const c of b.contexts()) for (const q of c.pages()) if (q.url().startsWith('https://')) p = q;
    if (!p) await sleep(500);
  }
  if (!p) {
    console.log(JSON.stringify({W, H, F, error: 'no page', urls: b.contexts().flatMap(c => c.pages().map(q => q.url()))}));
  } else {
    const res = await p.evaluate(async () => {
      const s = await navigator.mediaDevices.getUserMedia({video: true, audio: false});
      const tr = s.getVideoTracks()[0];
      const settings = tr.getSettings();
      const v = document.createElement('video');
      v.muted = true; v.playsInline = true; v.srcObject = s;
      await v.play();
      let frames = 0, t0 = 0, t1 = 0;
      await new Promise(resolve => {
        const start = performance.now();
        const cb = (now) => {
          if (!t0) t0 = now;
          t1 = now; frames++;
          if (now - start >= 6000) resolve();
          else v.requestVideoFrameCallback(cb);
        };
        v.requestVideoFrameCallback(cb);
      });
      s.getTracks().forEach(t => t.stop());
      return {settings, frames, dtMs: Math.round(t1 - t0), fps: +((frames - 1) / ((t1 - t0) / 1000)).toFixed(2)};
    });
    console.log(JSON.stringify({mode: 'electron-y4m', W, H, F, mb: +(bytes / 1048576).toFixed(1), ...res}));
  }
  await b.close().catch(() => {});
  app.kill();
  await sleep(2000);
}
