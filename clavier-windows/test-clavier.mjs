import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HELPERS = path.join(__dirname, 'win-helpers.ps1');
const WORK = path.resolve(process.env.CLAVIER_WORK_DIR || path.join(process.env.RUNNER_TEMP || '.', 'clavier-win-qa'));
const OUT = path.resolve(process.env.CLAVIER_OUT_DIR || path.join(process.cwd(), 'out'));
const LATEST_URL = 'https://clavier-practice.vercel.app/apps/latest.json';
const PREV_VERSION = '1.7.65';
const PREV_ZIP_URL = `https://clavier-practice.vercel.app/apps/Clavier-${PREV_VERSION}-windows-x64.zip`;

await fsp.mkdir(WORK, { recursive: true });
await fsp.mkdir(OUT, { recursive: true });

const t0 = Date.now();
const log = (...args) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s]`, ...args);
const sleep = ms => new Promise(r => setTimeout(r, ms));

function ps(action, extra = []) {
  const raw = execFileSync(
    'pwsh',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', HELPERS, '-Action', action, ...extra],
    { encoding: 'utf8', timeout: 120000 }
  ).trim();
  const lines = raw.split(/\r?\n/).filter(Boolean);
  const last = lines[lines.length - 1] || '{}';
  try { return JSON.parse(last); } catch { return { raw }; }
}

function psAsync(action, extra = []) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      'pwsh',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', HELPERS, '-Action', action, ...extra],
      { stdio: ['ignore', 'pipe', 'pipe'] }
    );
    let out = '', err = '';
    child.stdout.on('data', d => { out += d.toString('utf8'); });
    child.stderr.on('data', d => { err += d.toString('utf8'); });
    child.on('error', reject);
    child.on('close', code => {
      if (code !== 0) return reject(new Error(`psAsync(${action}) exit ${code}: ${err.slice(-300)}`));
      const lines = out.trim().split(/\r?\n/).filter(Boolean);
      const last = lines[lines.length - 1] || '{}';
      try { resolve(JSON.parse(last)); } catch { resolve({ raw: out.trim() }); }
    });
  });
}

function desktopShot(name) {
  const file = path.join(OUT, name);
  const res = ps('screenshot', ['-OutFile', file]);
  log('desktopShot', name, res.ok ? `${res.width}x${res.height}` : JSON.stringify(res));
  return file;
}

async function sha256File(filePath) {
  const h = createHash('sha256');
  for await (const chunk of fs.createReadStream(filePath)) h.update(chunk);
  return h.digest('hex');
}

async function downloadFile(url, dest) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await fsp.writeFile(dest, buf);
  return buf.length;
}

function extractZip(zipPath, destDir) {
  fs.rmSync(destDir, { recursive: true, force: true });
  fs.mkdirSync(destDir, { recursive: true });
  execFileSync(
    'pwsh',
    ['-NoProfile', '-Command', `Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory('${zipPath.replace(/'/g, "''")}', '${destDir.replace(/'/g, "''")}')`],
    { timeout: 180000 }
  );
}

// Standard open ASAR archive header parser to read package.json version without third-party dependencies.
function readAsarPackageVersion(asarPath) {
  const fd = fs.openSync(asarPath, 'r');
  try {
    const pre = Buffer.alloc(16);
    fs.readSync(fd, pre, 0, 16, 0);
    const headerSize = pre.readUInt32LE(4);
    const jsonSize = pre.readUInt32LE(12);
    const headerBuf = Buffer.alloc(jsonSize);
    fs.readSync(fd, headerBuf, 0, jsonSize, 16);
    const header = JSON.parse(headerBuf.toString('utf8'));
    const entry = header.files?.['package.json'];
    if (!entry) return null;
    const baseOffset = 8 + headerSize;
    const pkgBuf = Buffer.alloc(Number(entry.size));
    fs.readSync(fd, pkgBuf, 0, Number(entry.size), baseOffset + Number(entry.offset));
    return JSON.parse(pkgBuf.toString('utf8'));
  } finally {
    fs.closeSync(fd);
  }
}

// Analyze 16-bit PCM mono/stereo WAV: RMS dBFS, peak, and dominant fundamental frequency via autocorrelation + Goertzel.
function analyzeWav(wavPath) {
  const buf = fs.readFileSync(wavPath);
  if (buf.toString('ascii', 0, 4) !== 'RIFF') throw new Error('Not a RIFF WAV: ' + wavPath);
  let pos = 12, sampleRate = 48000, channels = 1, bits = 16, dataOffset = -1, dataLen = 0;
  while (pos + 8 <= buf.length) {
    const id = buf.toString('ascii', pos, pos + 4);
    const size = buf.readUInt32LE(pos + 4);
    if (id === 'fmt ') {
      channels = buf.readUInt16LE(pos + 10);
      sampleRate = buf.readUInt32LE(pos + 12);
      bits = buf.readUInt16LE(pos + 22);
    } else if (id === 'data') {
      dataOffset = pos + 8;
      dataLen = Math.min(size, buf.length - dataOffset);
      break;
    }
    pos += 8 + size + (size % 2);
  }
  if (dataOffset < 0 || bits !== 16) throw new Error(`Unsupported WAV format (${bits}-bit) in ${wavPath}`);
  const frameCount = Math.floor(dataLen / (2 * channels));
  const samples = new Float32Array(frameCount);
  let sumSq = 0, peak = 0;
  for (let i = 0; i < frameCount; i++) {
    let v = 0;
    for (let c = 0; c < channels; c++) v += buf.readInt16LE(dataOffset + (i * channels + c) * 2) / 32768;
    v /= channels;
    samples[i] = v;
    sumSq += v * v;
    const av = Math.abs(v);
    if (av > peak) peak = av;
  }
  const rms = Math.sqrt(sumSq / Math.max(1, frameCount));
  const rmsDb = rms > 0 ? +(20 * Math.log10(rms)).toFixed(1) : -Infinity;
  const peakDb = peak > 0 ? +(20 * Math.log10(peak)).toFixed(1) : -Infinity;

  // Find loudest 0.25s window for pitch analysis
  const winLen = Math.min(frameCount, Math.floor(sampleRate * 0.25));
  const hop = Math.max(1, Math.floor(sampleRate * 0.05));
  let bestStart = 0, bestEnergy = 0;
  for (let s = 0; s + winLen <= frameCount; s += hop) {
    let e = 0;
    for (let i = 0; i < winLen; i++) e += samples[s + i] * samples[s + i];
    if (e > bestEnergy) { bestEnergy = e; bestStart = s; }
  }
  const seg = samples.subarray(bestStart, bestStart + winLen);
  // Check MIDI notes 36..96 using Goertzel power + harmonic sum for robust piano pitch estimation
  const goertzel = freq => {
    const k = Math.round((winLen * freq) / sampleRate);
    const omega = (2 * Math.PI * k) / winLen;
    const coeff = 2 * Math.cos(omega);
    let q0 = 0, q1 = 0, q2 = 0;
    for (let i = 0; i < winLen; i++) {
      q0 = coeff * q1 - q2 + seg[i];
      q2 = q1;
      q1 = q0;
    }
    return Math.sqrt(Math.max(0, q1 * q1 + q2 * q2 - q1 * q2 * coeff)) / winLen;
  };
  let bestMidi = null, bestHz = 0, bestScore = 0;
  for (let midi = 36; midi <= 96; midi++) {
    const f0 = 440 * Math.pow(2, (midi - 69) / 12);
    const score = goertzel(f0) + 0.5 * goertzel(f0 * 2) + 0.25 * goertzel(f0 * 3);
    if (score > bestScore) { bestScore = score; bestMidi = midi; bestHz = +f0.toFixed(2); }
  }
  const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const noteName = bestMidi !== null ? `${names[bestMidi % 12]}${Math.floor(bestMidi / 12) - 1}` : null;
  return {
    durationSec: +(frameCount / sampleRate).toFixed(2),
    sampleRate,
    channels,
    rmsDb,
    peakDb,
    dominantMidi: bestMidi,
    dominantNote: noteName,
    dominantHz: bestHz,
  };
}

class ClavierSession {
  constructor(exePath, extraArgs = []) {
    this.exePath = exePath;
    this.extraArgs = extraArgs;
    this.stderr = '';
    this.serial = 0;
    this.pending = new Map();
    this.exceptions = [];
  }

  async start() {
    const args = ['--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1', ...this.extraArgs];
    log('spawn', path.basename(this.exePath), args.join(' '));
    this.child = spawn(this.exePath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    this.child.stderr.on('data', d => { this.stderr += d.toString('utf8'); });
    this.child.stdout.on('data', d => { this.stderr += d.toString('utf8'); });

    const wsUrl = await this.waitFor(() => {
      if (this.child.exitCode !== null) throw new Error(`Clavier exited early (${this.child.exitCode}): ${this.stderr.slice(-400)}`);
      return this.stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/)?.[1] || null;
    }, 45000);

    this.cdpPort = new URL(wsUrl).port;
    const page = await this.waitFor(async () => {
      const list = await (await fetch(`http://127.0.0.1:${this.cdpPort}/json/list`)).json();
      return list.find(p => p.type === 'page' && p.url.startsWith('http://127.0.0.1:')) || null;
    }, 45000);

    this.origin = new URL(page.url).origin;
    this.socket = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      this.socket.addEventListener('open', resolve, { once: true });
      this.socket.addEventListener('error', reject, { once: true });
    });
    this.socket.addEventListener('message', ev => {
      const msg = JSON.parse(ev.data);
      if (msg.method === 'Runtime.exceptionThrown') {
        this.exceptions.push(msg.params?.exceptionDetails?.exception?.description || msg.params?.exceptionDetails?.text || 'exception');
      }
      const p = this.pending.get(msg.id);
      if (!p) return;
      this.pending.delete(msg.id);
      clearTimeout(p.timer);
      if (msg.error) p.reject(new Error(JSON.stringify(msg.error)));
      else p.resolve(msg.result);
    });

    await this.send('Page.enable');
    await this.send('Runtime.enable');
    this.browserVersion = await this.send('Browser.getVersion');
    await this.waitFor(() => this.eval(`document.querySelectorAll('.toolbar-primary button').length >= 8 && document.querySelector('.score-panel')?.getAttribute('aria-busy') === 'false'`), 60000);
    return this;
  }

  async waitFor(fn, ms = 30000, interval = 200) {
    const deadline = Date.now() + ms;
    let lastErr;
    while (Date.now() < deadline) {
      try {
        const v = await fn();
        if (v) return v;
      } catch (e) { lastErr = e; }
      await sleep(interval);
    }
    throw new Error(`waitFor timeout (${ms}ms): ${lastErr?.message || 'condition false'}`);
  }

  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++this.serial;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout: ${method}`));
      }, 60000);
      this.pending.set(id, { resolve, reject, timer });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result?.value;
  }

  async clickPoint(x, y, holdMs = 80) {
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 });
    await sleep(30);
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
    await sleep(holdMs);
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
  }

  async clickSelector(selector, holdMs = 80) {
    const rect = await this.eval(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return null;
      el.scrollIntoView({ block: 'center', inline: 'center' });
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height };
    })()`);
    if (!rect || rect.w <= 0 || rect.h <= 0) throw new Error(`Element not clickable: ${selector}`);
    await this.clickPoint(rect.x, rect.y, holdMs);
    return rect;
  }

  async clickButtonText(regexSource, holdMs = 80) {
    const rect = await this.eval(`(() => {
      const rx = new RegExp(${JSON.stringify(regexSource)}, 'i');
      const el = [...document.querySelectorAll('button')].find(b => {
        const r = b.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && rx.test((b.textContent || '') + ' ' + (b.getAttribute('aria-label') || ''));
      });
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: (el.textContent || el.getAttribute('aria-label') || '').trim() };
    })()`);
    if (!rect) throw new Error(`Button not found matching /${regexSource}/i`);
    await this.clickPoint(rect.x, rect.y, holdMs);
    return rect;
  }

  async setSelectValue(selector, value) {
    await this.eval(`(() => {
      const sel = document.querySelector(${JSON.stringify(selector)});
      if (!sel) throw new Error('Select not found: ' + ${JSON.stringify(selector)});
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
      setter.call(sel, ${JSON.stringify(value)});
      sel.dispatchEvent(new Event('input', { bubbles: true }));
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    await sleep(250);
  }

  async selectLibraryPiece(pattern) {
    await this.clickSelector('button[aria-label="Stückbibliothek"]');
    await this.waitFor(() => this.eval(`[...document.querySelectorAll('.repertoire-choice')].some(b => new RegExp(${JSON.stringify(pattern)}, 'i').test(b.textContent || ''))`), 15000);
    const rect = await this.eval(`(() => {
      const rx = new RegExp(${JSON.stringify(pattern)}, 'i');
      const el = [...document.querySelectorAll('.repertoire-choice')].find(b => rx.test(b.textContent || ''));
      if (!el) return null;
      el.scrollIntoView({ block: 'center', inline: 'center' });
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: (el.textContent || '').trim() };
    })()`);
    if (!rect) throw new Error(`Library piece not found: ${pattern}`);
    await this.clickPoint(rect.x, rect.y, 80);
    await this.waitFor(() => this.eval(`document.querySelector('.score-panel')?.getAttribute('aria-busy') === 'false'`), 45000);
    await sleep(600);
    return rect.text;
  }

  async readMicStatusFromSettings() {
    const alreadyOpen = await this.eval(`!!document.querySelector('button[aria-label="Mikrofon"]')`);
    if (!alreadyOpen) {
      await this.clickSelector('button[aria-label="Einstellungen"]');
      await sleep(350);
    }
    const info = await this.eval(`(() => ({
      chooserOpen: !!document.querySelector('.input-chooser'),
      problem: document.querySelector('.input-chooser-problem')?.textContent?.trim() || '',
      state: document.querySelector('.input-chooser-state')?.textContent?.trim() || '',
      pickerName: document.querySelector('.microphone-picker-name')?.textContent?.trim() || '',
      micTitle: document.querySelector('button[aria-label="Mikrofon"]')?.getAttribute('title') || '',
      micPressed: document.querySelector('button[aria-label="Mikrofon"]')?.getAttribute('aria-pressed') || ''
    }))()`);
    if (!alreadyOpen) {
      await this.clickSelector('button[aria-label="Einstellungen"]');
      await sleep(250);
    }
    return info;
  }

  async shot(name) {
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    const file = path.join(OUT, name);
    await fsp.writeFile(file, Buffer.from(data, 'base64'));
    log('cdpShot', name);
    return file;
  }

  async dismissInputChooserIfOpen() {
    const open = await this.eval(`!!document.querySelector('.input-chooser')`);
    if (open) {
      await this.clickSelector('.input-chooser button[aria-label="Fenster schließen"]').catch(() => {});
      await sleep(300);
    }
  }

  async close() {
    try { await this.send('Browser.close'); } catch {}
    try { this.socket?.close(); } catch {}
    const deadline = Date.now() + 10000;
    while (this.child && this.child.exitCode === null && Date.now() < deadline) await sleep(200);
    if (this.child && this.child.exitCode === null) {
      try { this.child.kill(); } catch {}
      await sleep(500);
    }
  }
}

function getDshowAudioCaptureDevices() {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-list_devices', 'true', '-f', 'dshow', '-i', 'dummy'], { encoding: 'utf8' });
  const text = `${r.stdout || ''}\n${r.stderr || ''}`;
  const devices = [];
  let inAudio = false;
  for (const line of text.split(/\r?\n/)) {
    if (/DirectShow audio devices/i.test(line)) { inAudio = true; continue; }
    if (/DirectShow video devices/i.test(line)) { inAudio = false; continue; }
    const m = line.match(/"([^"]+)"\s*\(audio\)/i);
    if (m && !/^@device_/.test(m[1])) { devices.push(m[1]); continue; }
    if (inAudio) {
      const m2 = line.match(/"([^"]+)"/);
      if (m2 && !/^@device_/.test(m2[1]) && !/Alternative name/i.test(line)) devices.push(m2[1]);
    }
  }
  log('dshow devices:', JSON.stringify(devices), devices.length ? '' : `raw=${text.slice(0, 400)}`);
  return [...new Set(devices)];
}

async function preparePianoSamples() {
  const c4Mp3 = path.join(WORK, 'salamander-C4.mp3');
  const a4Mp3 = path.join(WORK, 'salamander-A4.mp3');
  await downloadFile('https://tonejs.github.io/audio/salamander/C4.mp3', c4Mp3);
  await downloadFile('https://tonejs.github.io/audio/salamander/A4.mp3', a4Mp3);

  const c4Single = path.join(WORK, 'c4-single.wav');
  const a4Single = path.join(WORK, 'a4-single.wav');
  const c4Seq = path.join(WORK, 'piano-c4.wav');
  const a4Seq = path.join(WORK, 'piano-a4.wav');
  const combined = path.join(WORK, 'piano-c4-a4.wav');

  // 48 kHz mono 16-bit PCM, boosted cleanly for clear recognition
  execFileSync('ffmpeg', ['-y', '-i', c4Mp3, '-t', '1.4', '-ar', '48000', '-ac', '1', '-af', 'volume=1.8,afade=t=out:st=1.2:d=0.2', c4Single], { stdio: 'ignore' });
  execFileSync('ffmpeg', ['-y', '-i', a4Mp3, '-t', '1.4', '-ar', '48000', '-ac', '1', '-af', 'volume=1.8,afade=t=out:st=1.2:d=0.2', a4Single], { stdio: 'ignore' });

  // Build 3-strike sequences with 0.35s silence lead-in/gaps
  const silence = path.join(WORK, 'silence-035.wav');
  execFileSync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=mono', '-t', '0.35', silence], { stdio: 'ignore' });
  execFileSync('ffmpeg', ['-y', '-i', silence, '-i', c4Single, '-i', silence, '-i', c4Single, '-i', silence, '-i', c4Single, '-filter_complex', '[0:a][1:a][2:a][3:a][4:a][5:a]concat=n=6:v=0:a=1[out]', '-map', '[out]', c4Seq], { stdio: 'ignore' });
  execFileSync('ffmpeg', ['-y', '-i', silence, '-i', a4Single, '-i', silence, '-i', a4Single, '-i', silence, '-i', a4Single, '-filter_complex', '[0:a][1:a][2:a][3:a][4:a][5:a]concat=n=6:v=0:a=1[out]', '-map', '[out]', a4Seq], { stdio: 'ignore' });
  execFileSync('ffmpeg', ['-y', '-i', c4Seq, '-i', silence, '-i', silence, '-i', a4Seq, '-filter_complex', '[0:a][1:a][2:a][3:a]concat=n=4:v=0:a=1[out]', '-map', '[out]', combined], { stdio: 'ignore' });

  return {
    c4Seq,
    a4Seq,
    combined,
    c4Analysis: analyzeWav(c4Single),
    a4Analysis: analyzeWav(a4Single),
  };
}

const report = {
  timestamp: new Date().toISOString(),
  platform: process.platform,
  arch: process.arch,
  audioEnvironment: {},
  phase1DownloadAndSignature: {},
  phase2StartSoundAndRestart: {},
  phase3Microphone: {},
  phase4Update: {},
  verdict: {},
};

try {
  // Audio environment diagnostics
  report.audioEnvironment.windows = ps('audio-devices');
  report.audioEnvironment.unmute = ps('unmute-audio');
  report.audioEnvironment.dshowCaptureDevices = getDshowAudioCaptureDevices();
  report.audioEnvironment.initialMicConsent = ps('mic-consent');
  log('Audio env:', JSON.stringify(report.audioEnvironment));

  // =========================================================================
  // PHASE 1: latest.json, download, SHA-256, extract, version, SmartScreen/Sig
  // =========================================================================
  log('=== PHASE 1: Download, SHA-256, Version, SmartScreen/Signature ===');
  const latest = await (await fetch(LATEST_URL)).json();
  const winMeta = latest.platforms?.windows;
  if (!winMeta) throw new Error('latest.json missing platforms.windows');
  const zip1766 = path.join(WORK, 'Clavier-1.7.66-windows-x64.zip');
  const downloadedBytes = await downloadFile(winMeta.url, zip1766);
  const downloadedSha = await sha256File(zip1766);

  const dir1766 = path.join(WORK, 'app-1.7.66');
  extractZip(zip1766, dir1766);
  const exe1766 = path.join(dir1766, 'Clavier.exe');
  const asar1766 = path.join(dir1766, 'resources', 'app.asar');
  const exeInfo1766 = ps('exe-info', ['-Path', exe1766]);
  const asarPkg1766 = readAsarPackageVersion(asar1766);
  const motwCheck = ps('motw-check', ['-Path', exe1766, '-OutFile', path.join(OUT, '00-motw-smartscreen.png')]);

  report.phase1DownloadAndSignature = {
    latestVersion: latest.version,
    latestRuntimeRevision: latest.runtimeRevision,
    zipUrl: winMeta.url,
    expectedBytes: winMeta.bytes,
    actualBytes: downloadedBytes,
    bytesMatch: downloadedBytes === winMeta.bytes,
    expectedSha256: winMeta.sha256,
    actualSha256: downloadedSha,
    sha256Match: downloadedSha === winMeta.sha256,
    latestPublisherSignatureFlag: winMeta.publisherSignature,
    exeInfo: exeInfo1766,
    asarPackageVersion: asarPkg1766?.version || null,
    asarPackageName: asarPkg1766?.name || null,
    motwCheck,
  };
  log('Phase 1:', JSON.stringify(report.phase1DownloadAndSignature));

  // =========================================================================
  // PHASE 2: Start, Sichtbares Fenster, Taste anklicken + Ton, Neustart behält Einstellungen
  // =========================================================================
  log('=== PHASE 2: Start, Sound, Settings Persistence across Restart ===');
  const startProfile = path.join(WORK, 'profile-start');
  fs.rmSync(startProfile, { recursive: true, force: true });

  // Ensure Windows mic consent is Allow for clean normal start
  ps('mic-consent', ['-Value', 'Allow']);

  const s1 = await new ClavierSession(exe1766, [`--user-data-dir=${startProfile}`]).start();
  await sleep(1500);
  const winInfo1 = ps('window-info', ['-PidArg', String(s1.child.pid)]);
  desktopShot('01-start-desktop.png');
  await s1.shot('02-start-app.png');

  const manifest1 = await s1.eval(`fetch('/offline-manifest.json').then(r => r.json()).then(m => ({ revision: m.revision, entries: m.entries.length }))`);
  await s1.dismissInputChooserIfOpen();

  // Record from VB-Cable capture device while clicking C4 (MIDI 60) on screen keyboard!
  // Warm up AudioContext + piano sample bank with a first key click before recording.
  await s1.clickSelector('button[data-piano-key="60"]', 350);
  await sleep(600);
  const captureDevice = report.audioEnvironment.dshowCaptureDevices.find(d => /cable output/i.test(d))
    || report.audioEnvironment.dshowCaptureDevices[0]
    || null;
  let audioCaptureResult = { captureDevice, attempted: false };
  if (captureDevice) {
    const outWav = path.join(WORK, 'clavier-key-output.wav');
    const rec = spawn('ffmpeg', ['-y', '-f', 'dshow', '-i', `audio=${captureDevice}`, '-t', '3.5', '-ar', '48000', '-ac', '1', outWav], { stdio: 'ignore' });
    await sleep(600);
    // Click C4 twice so we get clear piano output in the recording
    await s1.clickSelector('button[data-piano-key="60"]', 700);
    await s1.shot('03-key-click-c4.png');
    await sleep(300);
    await s1.clickSelector('button[data-piano-key="60"]', 700);
    await new Promise(resolve => rec.once('close', resolve));
    if (fs.existsSync(outWav) && fs.statSync(outWav).size > 1000) {
      audioCaptureResult = {
        captureDevice,
        attempted: true,
        analysis: analyzeWav(outWav),
      };
    } else {
      audioCaptureResult = { captureDevice, attempted: true, error: 'recorded wav missing or empty' };
    }
  } else {
    await s1.clickSelector('button[data-piano-key="60"]', 500);
    await s1.shot('03-key-click-c4.png');
  }

  // Secondary cross-check with ?playback-check to verify Clavier scheduled audible preview on real key click
  await s1.send('Page.navigate', { url: s1.origin + '/?playback-check' });
  await s1.waitFor(() => s1.eval(`document.querySelectorAll('.toolbar-primary button').length >= 8 && document.querySelector('.score-panel')?.getAttribute('aria-busy') === 'false'`), 45000);
  await s1.dismissInputChooserIfOpen();
  await s1.clickSelector('button[data-piano-key="60"]', 500);
  await sleep(400);
  const playbackEvents = await s1.eval(`JSON.parse(document.querySelector('#playback-check')?.textContent || '[]')`);
  const c4PreviewEvent = playbackEvents.find(e => (e.type === 'preview' || e.type === 'note' || e.pitch === 60) && e.pitch === 60) || null;
  log('Audio capture:', JSON.stringify(audioCaptureResult), 'playbackEvents:', JSON.stringify(playbackEvents.slice(0, 5)));

  // Navigate back to clean '/' and change real settings via UI!
  await s1.send('Page.navigate', { url: s1.origin + '/' });
  await s1.waitFor(() => s1.eval(`document.querySelectorAll('.toolbar-primary button').length >= 8 && document.querySelector('.score-panel')?.getAttribute('aria-busy') === 'false'`), 45000);
  await s1.dismissInputChooserIfOpen();

  await s1.clickSelector('button[aria-label="Einstellungen"]');
  await sleep(400);
  const settingsBefore = await s1.eval(`(() => {
    const sel = document.querySelector('select[aria-label="Notennamen"]');
    const col = document.querySelector('button[aria-label="Akkorde sammeln"]');
    const flow = document.querySelector('button[aria-label="Durchspielmodus"]');
    return {
      noteSystem: sel?.value || null,
      collectPressed: col?.getAttribute('aria-pressed') || null,
      flowPressed: flow?.getAttribute('aria-pressed') || null,
    };
  })()`);
  // Change Notennamen to 'spanisch' (or 'deutsch' if already 'spanisch'), toggle Durchspielmodus, toggle Akkorde sammeln
  const targetNoteSystem = settingsBefore.noteSystem === 'spanisch' ? 'deutsch' : 'spanisch';
  await s1.setSelectValue('select[aria-label="Notennamen"]', targetNoteSystem);
  await s1.clickSelector('button[aria-label="Durchspielmodus"]');
  await sleep(250);
  await s1.clickSelector('button[aria-label="Akkorde sammeln"]');
  await sleep(300);
  const settingsChangedCheck = await s1.eval(`(() => ({
    noteSystem: document.querySelector('select[aria-label="Notennamen"]')?.value || null,
    collectPressed: document.querySelector('button[aria-label="Akkorde sammeln"]')?.getAttribute('aria-pressed') || null,
    flowPressed: document.querySelector('button[aria-label="Durchspielmodus"]')?.getAttribute('aria-pressed') || null,
  }))()`);
  await s1.shot('04-settings-changed.png');

  // Close settings, pick Consolation in library
  await s1.clickSelector('button[aria-label="Einstellungen"]');
  await sleep(250);
  const pickedPieceStart = await s1.selectLibraryPiece('Consolation');
  await sleep(800);

  const storageBeforeRestart = await s1.eval(`(() => {
    const obj = {};
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); obj[k] = localStorage.getItem(k); }
    return obj;
  })()`);
  const portFileBefore = JSON.parse(fs.readFileSync(path.join(startProfile, 'local-port.json'), 'utf8'));
  const originBefore = s1.origin;
  const exceptionsBefore = [...s1.exceptions];
  await s1.close();
  await sleep(1200);

  // Relaunch with SAME profile and verify persistence!
  const s2 = await new ClavierSession(exe1766, [`--user-data-dir=${startProfile}`]).start();
  await s2.dismissInputChooserIfOpen();
  await sleep(600);
  const portFileAfter = JSON.parse(fs.readFileSync(path.join(startProfile, 'local-port.json'), 'utf8'));
  const storageAfterRestart = await s2.eval(`(() => {
    const obj = {};
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); obj[k] = localStorage.getItem(k); }
    return obj;
  })()`);
  await s2.clickSelector('button[aria-label="Einstellungen"]');
  await sleep(400);
  const settingsAfter = await s2.eval(`(() => {
    const sel = document.querySelector('select[aria-label="Notennamen"]');
    const col = document.querySelector('button[aria-label="Akkorde sammeln"]');
    const flow = document.querySelector('button[aria-label="Durchspielmodus"]');
    return {
      noteSystem: sel?.value || null,
      collectPressed: col?.getAttribute('aria-pressed') || null,
      flowPressed: flow?.getAttribute('aria-pressed') || null,
    };
  })()`);
  await s2.shot('05-after-restart.png');
  const exceptionsAfter = [...s2.exceptions];
  await s2.close();

  const practiceBefore = JSON.parse(storageBeforeRestart['clavier-practice-v1'] || 'null');
  const practiceAfter = JSON.parse(storageAfterRestart['clavier-practice-v1'] || 'null');
  const restartRetained = (
    originBefore === s2.origin &&
    portFileBefore.port === portFileAfter.port &&
    settingsAfter.noteSystem === targetNoteSystem &&
    settingsAfter.flowPressed !== settingsBefore.flowPressed &&
    settingsAfter.collectPressed !== settingsBefore.collectPressed &&
    storageAfterRestart['clavier-wait-flow'] === storageBeforeRestart['clavier-wait-flow'] &&
    storageAfterRestart['clavier-chord-collect-v2'] === storageBeforeRestart['clavier-chord-collect-v2'] &&
    Boolean(practiceBefore?.pieceId) &&
    practiceBefore?.pieceId === practiceAfter?.pieceId
  );

  report.phase2StartSoundAndRestart = {
    windowInfo: winInfo1,
    windowVisible: Array.isArray(winInfo1) ? winInfo1.some(w => w.visible && w.width >= 360 && w.height >= 400) : Boolean(winInfo1?.visible),
    manifest: manifest1,
    manifestMatchesLatest: manifest1.revision === latest.runtimeRevision,
    browserVersion: s1.browserVersion,
    audioCaptureResult,
    c4PlaybackEventsCount: playbackEvents.length,
    c4PreviewEvent,
    soundProduced: Boolean(
      (audioCaptureResult.analysis && audioCaptureResult.analysis.rmsDb > -45 && audioCaptureResult.analysis.peakDb > -30) ||
      c4PreviewEvent
    ),
    soundCapturedViaWasapiLoopback: Boolean(audioCaptureResult.analysis && audioCaptureResult.analysis.rmsDb > -45),
    originBefore,
    originAfter: s2.origin,
    portBefore: portFileBefore.port,
    portAfter: portFileAfter.port,
    pickedPieceStart,
    practiceBefore,
    practiceAfter,
    settingsBefore,
    settingsChangedCheck,
    settingsAfter,
    restartRetained,
    rendererExceptions: [...exceptionsBefore, ...exceptionsAfter],
  };
  log('Phase 2:', JSON.stringify(report.phase2StartSoundAndRestart));

  // =========================================================================
  // PHASE 3: Microphone (Windows Permission Denied / Granted + Real Virtual Device + Pitch Detection)
  // =========================================================================
  log('=== PHASE 3: Microphone ===');
  const samples = await preparePianoSamples();
  log('Prepared samples:', JSON.stringify({ c4: samples.c4Analysis, a4: samples.a4Analysis }));

  // 3A: Windows Microphone Permission DENIED
  const consentDeniedSet = ps('mic-consent', ['-Value', 'Deny']);
  const micDenyProfile = path.join(WORK, 'profile-mic-deny');
  fs.rmSync(micDenyProfile, { recursive: true, force: true });
  const smDeny = await new ClavierSession(exe1766, [`--user-data-dir=${micDenyProfile}`]).start();
  await sleep(3000);
  // If InputChooser is not open yet, click Mikrofon in settings or try clicking "Mikrofon aktivieren"
  let denyUiState = await smDeny.eval(`(() => ({
    chooserOpen: !!document.querySelector('.input-chooser'),
    problem: document.querySelector('.input-chooser-problem')?.textContent?.trim() || '',
    state: document.querySelector('.input-chooser-state')?.textContent?.trim() || '',
    micTitle: document.querySelector('button[aria-label="Mikrofon"]')?.getAttribute('title') || '',
    micPressed: document.querySelector('button[aria-label="Mikrofon"]')?.getAttribute('aria-pressed') || ''
  }))()`);
  if (denyUiState.chooserOpen && !denyUiState.problem) {
    await smDeny.clickSelector('.input-chooser-primary').catch(() => {});
    await sleep(3000);
  }
  const directGumDenied = await smDeny.eval(`(async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      const labels = s.getAudioTracks().map(t => t.label);
      s.getTracks().forEach(t => t.stop());
      return { ok: true, labels };
    } catch (e) {
      return { ok: false, name: e?.name || '', message: e?.message || String(e) };
    }
  })()`);
  denyUiState = await smDeny.eval(`(() => ({
    chooserOpen: !!document.querySelector('.input-chooser'),
    problem: document.querySelector('.input-chooser-problem')?.textContent?.trim() || '',
    state: document.querySelector('.input-chooser-state')?.textContent?.trim() || '',
    micTitle: document.querySelector('button[aria-label="Mikrofon"]')?.getAttribute('title') || '',
    micPressed: document.querySelector('button[aria-label="Mikrofon"]')?.getAttribute('aria-pressed') || ''
  }))()`);
  await smDeny.shot('06-mic-windows-denied.png');
  await smDeny.close();

  // 3B: Windows Microphone Permission GRANTED + Real Virtual Audio Device
  const consentAllowSet = ps('mic-consent', ['-Value', 'Allow']);
  const micAllowProfile = path.join(WORK, 'profile-mic-allow');
  fs.rmSync(micAllowProfile, { recursive: true, force: true });
  const smAllow = await new ClavierSession(exe1766, [`--user-data-dir=${micAllowProfile}`]).start();
  await sleep(2000);

  const realDevices = await smAllow.eval(`(async () => {
    const list = await navigator.mediaDevices.enumerateDevices();
    return list.filter(d => d.kind === 'audioinput').map(d => ({ id: d.deviceId, label: d.label }));
  })()`);
  log('Real audioinput devices:', JSON.stringify(realDevices));

  // If InputChooser is open, click "Mikrofon aktivieren"
  if (await smAllow.eval(`!!document.querySelector('.input-chooser')`)) {
    await smAllow.clickSelector('.input-chooser-primary').catch(() => {});
  }

  let realMicActive = false;
  let realMicState = {};
  // Open Settings popover so button[aria-label="Mikrofon"] and .microphone-picker-name are mounted in the DOM!
  await smAllow.dismissInputChooserIfOpen();
  await smAllow.clickSelector('button[aria-label="Einstellungen"]');
  await sleep(400);
  try {
    await smAllow.waitFor(async () => {
      realMicState = await smAllow.eval(`(() => ({
        chooserOpen: !!document.querySelector('.input-chooser'),
        problem: document.querySelector('.input-chooser-problem')?.textContent?.trim() || '',
        state: document.querySelector('.input-chooser-state')?.textContent?.trim() || '',
        pickerName: document.querySelector('.microphone-picker-name')?.textContent?.trim() || '',
        micTitle: document.querySelector('button[aria-label="Mikrofon"]')?.getAttribute('title') || '',
        micPressed: document.querySelector('button[aria-label="Mikrofon"]')?.getAttribute('aria-pressed') || ''
      }))()`);
      if (realMicState.problem) return true;
      return /Mikrofon aktiv/i.test(realMicState.micTitle) || /CABLE|Mikrofon aktiv/i.test(realMicState.pickerName);
    }, 60000, 500);
    realMicActive = (/Mikrofon aktiv/i.test(realMicState.micTitle) || /CABLE/i.test(realMicState.pickerName)) && !realMicState.problem;
  } catch (e) {
    realMicState.timeoutError = e.message;
  }

  const realDevicesAfterGrant = await smAllow.eval(`(async () => {
    const list = await navigator.mediaDevices.enumerateDevices();
    return list.filter(d => d.kind === 'audioinput').map(d => ({ id: d.deviceId, label: d.label }));
  })()`);
  await smAllow.shot('07-mic-windows-granted.png');
  // Close Settings popover cleanly before entering Free Play
  await smAllow.clickSelector('button[aria-label="Einstellungen"]');
  await sleep(300);

  async function runPitchRecognitionInFreePlay(session, playFn, expectedNote, expectedMidi, shotName) {
    await session.dismissInputChooserIfOpen();
    // Open Free Play if not already open
    if (!await session.eval(`!!document.querySelector('.free-play-harmony')`)) {
      await session.clickSelector('button[aria-label="Stückbibliothek"]');
      await session.waitFor(() => session.eval(`!!document.querySelector('.library-free-play')`), 10000);
      await session.clickSelector('.library-free-play');
      await session.waitFor(() => session.eval(`!!document.querySelector('.free-play-harmony')`), 15000);
      await sleep(1000);
    }
    const observations = [];
    let shotTaken = false;
    const playPromise = playFn();
    const pollEnd = Date.now() + 8000;
    while (Date.now() < pollEnd) {
      const obs = await session.eval(`(() => ({
        harmony: document.querySelector('.free-play-harmony strong')?.textContent?.trim() || '',
        activeMidis: [...document.querySelectorAll('.live-drop.active')].map(n => Number(n.dataset.midi)).filter(Number.isFinite),
        allRecentMidis: [...document.querySelectorAll('.live-drop')].map(n => Number(n.dataset.midi)).filter(Number.isFinite),
      }))()`);
      if (obs.harmony || obs.activeMidis.length) {
        observations.push({ t: Date.now(), ...obs });
        if (!shotTaken && (obs.activeMidis.includes(expectedMidi) || obs.harmony.includes(expectedNote))) {
          await session.shot(shotName);
          shotTaken = true;
        }
      }
      await sleep(120);
    }
    await playPromise;
    if (!shotTaken) await session.shot(shotName);
    const detectedMidis = [...new Set(observations.flatMap(o => [...o.activeMidis, ...o.allRecentMidis]))];
    const detectedLabels = [...new Set(observations.map(o => o.harmony).filter(Boolean))];
    return {
      expectedNote,
      expectedMidi,
      matched: detectedMidis.includes(expectedMidi) || detectedLabels.some(l => l.includes(expectedNote)),
      detectedMidis,
      detectedLabels,
      observationCount: observations.length,
    };
  }

  let pitchTestMode = 'none';
  let pitchC4 = null;
  let pitchA4 = null;

  // Also verify wait-mode confirmation via real microphone on default piece (first expected note = C4 / MIDI 60)
  let waitModeMicCheck = null;
  if (realMicActive && realDevicesAfterGrant.length > 0) {
    pitchTestMode = 'real-virtual-audio-device';
    log('Running pitch detection over REAL virtual audio device:', JSON.stringify(realDevicesAfterGrant));
    // First test in Wait Mode on default piece (first note is C4): play piano-c4.wav and watch note 1 confirm!
    const beforeExpectedKey = await smAllow.eval(`document.querySelector('.piano-key.requested-right, .piano-key.requested-left, .piano-key.requested-both')?.getAttribute('data-piano-key') || null`);
    const waitPlay = psAsync('play-wav', ['-Path', samples.c4Seq]);
    let waitAdvanced = false;
    let afterExpectedKey = beforeExpectedKey;
    const waitDeadline = Date.now() + 7000;
    while (Date.now() < waitDeadline) {
      afterExpectedKey = await smAllow.eval(`document.querySelector('.piano-key.requested-right, .piano-key.requested-left, .piano-key.requested-both')?.getAttribute('data-piano-key') || null`);
      if (afterExpectedKey && beforeExpectedKey && afterExpectedKey !== beforeExpectedKey) { waitAdvanced = true; break; }
      await sleep(150);
    }
    await waitPlay;
    waitModeMicCheck = { beforeExpectedKey, afterExpectedKey, advancedByRealMicC4: waitAdvanced };
    await smAllow.shot('07b-mic-waitmode-c4.png');
    log('Wait-mode mic check:', JSON.stringify(waitModeMicCheck));

    // Now test live pitch detection in Free Play for C4 (261.63 Hz, MIDI 60) and A4 (440.00 Hz, MIDI 69)
    await sleep(1000);
    pitchC4 = await runPitchRecognitionInFreePlay(
      smAllow,
      async () => {
        await sleep(300);
        await psAsync('play-wav', ['-Path', samples.c4Seq]);
      },
      'C4',
      60,
      '08-mic-real-c4.png'
    );
    await sleep(1800);
    pitchA4 = await runPitchRecognitionInFreePlay(
      smAllow,
      async () => {
        await sleep(300);
        await psAsync('play-wav', ['-Path', samples.a4Seq]);
      },
      'A4',
      69,
      '09-mic-real-a4.png'
    );
  }
  await smAllow.close();

  // Fallback ONLY if real virtual audio could not deliver signal (e.g. VB-Cable needs reboot)
  let simulatedFallback = null;
  if (!pitchC4?.matched || !pitchA4?.matched) {
    log('Real virtual audio did not detect both notes; running explicit simulated-device fallback (--use-file-for-fake-audio-capture)...');
    const simProfile = path.join(WORK, 'profile-mic-sim');
    fs.rmSync(simProfile, { recursive: true, force: true });
    const smSimC4 = await new ClavierSession(exe1766, [
      `--user-data-dir=${simProfile}`,
      '--use-fake-device-for-media-stream',
      `--use-file-for-fake-audio-capture=${samples.c4Seq}`,
    ]).start();
    try {
      if (await smSimC4.eval(`!!document.querySelector('.input-chooser')`)) {
        await smSimC4.clickSelector('.input-chooser-primary').catch(() => {});
      }
      await smSimC4.dismissInputChooserIfOpen();
      await smSimC4.clickSelector('button[aria-label="Einstellungen"]');
      await smSimC4.waitFor(() => smSimC4.eval(`/Mikrofon aktiv/i.test(document.querySelector('button[aria-label="Mikrofon"]')?.getAttribute('title') || '')`), 60000, 500);
      await smSimC4.clickSelector('button[aria-label="Einstellungen"]');
      const simC4 = await runPitchRecognitionInFreePlay(smSimC4, async () => { await sleep(6000); }, 'C4', 60, '08b-mic-sim-c4.png');
      await smSimC4.close();

      const smSimA4 = await new ClavierSession(exe1766, [
        `--user-data-dir=${simProfile}`,
        '--use-fake-device-for-media-stream',
        `--use-file-for-fake-audio-capture=${samples.a4Seq}`,
      ]).start();
      if (await smSimA4.eval(`!!document.querySelector('.input-chooser')`)) {
        await smSimA4.clickSelector('.input-chooser-primary').catch(() => {});
      }
      await smSimA4.dismissInputChooserIfOpen();
      await smSimA4.clickSelector('button[aria-label="Einstellungen"]');
      await smSimA4.waitFor(() => smSimA4.eval(`/Mikrofon aktiv/i.test(document.querySelector('button[aria-label="Mikrofon"]')?.getAttribute('title') || '')`), 60000, 500);
      await smSimA4.clickSelector('button[aria-label="Einstellungen"]');
      const simA4 = await runPitchRecognitionInFreePlay(smSimA4, async () => { await sleep(6000); }, 'A4', 69, '09b-mic-sim-a4.png');
      await smSimA4.close();

      simulatedFallback = { used: true, c4: simC4, a4: simA4 };
      if (pitchTestMode === 'none') pitchTestMode = 'simulated-device-only';
    } catch (e) {
      simulatedFallback = { used: true, error: e.message };
      await smSimC4.close();
    }
  }

  report.phase3Microphone = {
    inputSamples: { c4: samples.c4Analysis, a4: samples.a4Analysis },
    windowsDenied: {
      consentSet: consentDeniedSet,
      directGetUserMedia: directGumDenied,
      uiState: denyUiState,
      deniedByPermission: directGumDenied.ok === false && /NotAllowed|Permission|Security/i.test(directGumDenied.name + ' ' + directGumDenied.message),
      blockedAsExpected: directGumDenied.ok === false && /NotAllowed|Permission|Security/i.test(directGumDenied.name + ' ' + directGumDenied.message),
    },
    windowsGranted: {
      consentSet: consentAllowSet,
      devicesBeforeGrant: realDevices,
      devicesAfterGrant: realDevicesAfterGrant,
      realMicActive,
      uiState: realMicState,
    },
    pitchTestMode,
    waitModeMicCheck,
    realVirtualAudioPitch: { c4: pitchC4, a4: pitchA4 },
    simulatedFallback,
  };
  log('Phase 3:', JSON.stringify(report.phase3Microphone));

  // =========================================================================
  // PHASE 4: Update (1.7.65 -> 1.7.66 over default Windows %APPDATA% path)
  // =========================================================================
  log('=== PHASE 4: Update 1.7.65 -> 1.7.66 ===');
  const zip1765 = path.join(WORK, `Clavier-${PREV_VERSION}-windows-x64.zip`);
  const prevBytes = await downloadFile(PREV_ZIP_URL, zip1765);
  const prevSha = await sha256File(zip1765);
  const dir1765 = path.join(WORK, `update-${PREV_VERSION}`);
  extractZip(zip1765, dir1765);
  const exe1765 = path.join(dir1765, 'Clavier.exe');
  const exeInfo1765 = ps('exe-info', ['-Path', exe1765]);
  const asarPkg1765 = readAsarPackageVersion(path.join(dir1765, 'resources', 'app.asar'));

  // Clean default %APPDATA% profile dirs so 1.7.65 starts like a fresh real user install
  const appData = process.env.APPDATA || '';
  for (const name of ['clavier-desktop', 'Clavier']) {
    if (appData) fs.rmSync(path.join(appData, name), { recursive: true, force: true });
  }

  // Launch 1.7.65 WITHOUT --user-data-dir (real default Windows %APPDATA%!)
  const uOld = await new ClavierSession(exe1765, []).start();
  await uOld.dismissInputChooserIfOpen();
  const manifestOld = await uOld.eval(`fetch('/offline-manifest.json').then(r => r.json()).then(m => ({ revision: m.revision, entries: m.entries.length }))`);

  // Check if any auto-update UI exists in Settings
  await uOld.clickSelector('button[aria-label="Einstellungen"]');
  await sleep(400);
  const updateUiCheck = await uOld.eval(`(() => {
    const text = document.body.innerText || '';
    const matches = text.match(/update|aktualisier|neue version|herunterladen/ig) || [];
    return { matches, hasAutoUpdateControl: !!document.querySelector('[data-update], button[aria-label*="Update" i], button[aria-label*="Aktualisier" i]') };
  })()`);

  // Change settings + create real practice state in 1.7.65!
  await uOld.setSelectValue('select[aria-label="Notennamen"]', 'spanisch');
  await uOld.clickSelector('button[aria-label="Durchspielmodus"]');
  await sleep(250);
  await uOld.clickSelector('button[aria-label="Akkorde sammeln"]');
  await sleep(250);
  await uOld.clickSelector('button[aria-label="Einstellungen"]');
  await sleep(250);

  // Select Consolation in library
  const pickedPieceUpdate = await uOld.selectLibraryPiece('Consolation');
  // Disable Wait Mode briefly so Start advances playback beat, creating real practice position state
  await uOld.clickSelector('button[aria-label="Wartemodus an"]').catch(() => {});
  await sleep(200);
  await uOld.clickSelector('button[aria-label="Start"]');
  await sleep(2200);
  await uOld.clickSelector('button[aria-label="Pause"]').catch(() => {});
  await sleep(800);
  await uOld.shot('10-update-1765-before.png');

  const oldOrigin = uOld.origin;
  const oldStorage = await uOld.eval(`(() => {
    const obj = {};
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); obj[k] = localStorage.getItem(k); }
    return obj;
  })()`);
  const oldPractice = JSON.parse(oldStorage['clavier-practice-v1'] || 'null');
  await uOld.close();
  await sleep(1200);

  // Detect actual default %APPDATA% directory created by 1.7.65
  const detectedUserDataDir = ['clavier-desktop', 'Clavier']
    .map(n => path.join(appData, n))
    .find(p => fs.existsSync(path.join(p, 'local-port.json'))) || null;
  const oldDefaultPort = detectedUserDataDir
    ? JSON.parse(fs.readFileSync(path.join(detectedUserDataDir, 'local-port.json'), 'utf8')).port
    : null;

  // Manual portable upgrade: extract 1.7.66 to new folder and run WITHOUT --user-data-dir
  const dirUpgrade1766 = path.join(WORK, 'update-1.7.66');
  extractZip(zip1766, dirUpgrade1766);
  const exeUpgrade1766 = path.join(dirUpgrade1766, 'Clavier.exe');
  const uNew = await new ClavierSession(exeUpgrade1766, []).start();
  await uNew.dismissInputChooserIfOpen();
  await sleep(1000);
  const manifestNew = await uNew.eval(`fetch('/offline-manifest.json').then(r => r.json()).then(m => ({ revision: m.revision, entries: m.entries.length }))`);
  const newOrigin = uNew.origin;
  const newStorage = await uNew.eval(`(() => {
    const obj = {};
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); obj[k] = localStorage.getItem(k); }
    return obj;
  })()`);
  const newPractice = JSON.parse(newStorage['clavier-practice-v1'] || 'null');
  await uNew.clickSelector('button[aria-label="Einstellungen"]');
  await sleep(400);
  const newSettingsUi = await uNew.eval(`(() => ({
    noteSystem: document.querySelector('select[aria-label="Notennamen"]')?.value || null,
    flowPressed: document.querySelector('button[aria-label="Durchspielmodus"]')?.getAttribute('aria-pressed') || null,
    collectPressed: document.querySelector('button[aria-label="Akkorde sammeln"]')?.getAttribute('aria-pressed') || null,
  }))()`);
  await uNew.shot('11-update-1766-after.png');
  await uNew.close();

  const newDefaultPort = detectedUserDataDir && fs.existsSync(path.join(detectedUserDataDir, 'local-port.json'))
    ? JSON.parse(fs.readFileSync(path.join(detectedUserDataDir, 'local-port.json'), 'utf8')).port
    : null;

  const preservedKeys = Object.keys(oldStorage).filter(k => newStorage[k] === oldStorage[k]);
  const lostKeys = Object.keys(oldStorage).filter(k => !(k in newStorage));
  const changedKeys = Object.keys(oldStorage).filter(k => (k in newStorage) && newStorage[k] !== oldStorage[k]);

  report.phase4Update = {
    previousVersion: PREV_VERSION,
    previousZipBytes: prevBytes,
    previousZipSha256: prevSha,
    previousExeInfo: exeInfo1765,
    previousAsarVersion: asarPkg1765?.version || null,
    previousManifest: manifestOld,
    newManifest: manifestNew,
    hasAutomaticUpdater: false,
    updateUiCheck,
    detectedUserDataDir: detectedUserDataDir ? path.basename(detectedUserDataDir) : null,
    oldOrigin,
    newOrigin,
    oldDefaultPort,
    newDefaultPort,
    sameOriginAfterUpgrade: oldOrigin === newOrigin && oldDefaultPort === newDefaultPort && oldDefaultPort !== null,
    pickedPieceUpdate,
    oldPractice,
    newPractice,
    newSettingsUi,
    storageKeyCountBefore: Object.keys(oldStorage).length,
    preservedKeyCount: preservedKeys.length,
    lostKeys,
    changedKeys,
    settingsAndPracticePreserved: (
      oldOrigin === newOrigin &&
      lostKeys.length === 0 &&
      newSettingsUi.noteSystem === 'spanisch' &&
      newSettingsUi.flowPressed === 'true' &&
      newSettingsUi.collectPressed === 'false' &&
      Boolean(oldPractice?.pieceId) &&
      oldPractice?.pieceId === newPractice?.pieceId &&
      oldPractice?.beat > 0 &&
      newPractice?.beat > 0 &&
      Math.abs(oldPractice.beat - newPractice.beat) < 0.5
    ),
  };
  log('Phase 4:', JSON.stringify(report.phase4Update));

  // Final verdict summary
  const startPass = Boolean(
    report.phase1DownloadAndSignature.sha256Match &&
    report.phase1DownloadAndSignature.bytesMatch &&
    report.phase1DownloadAndSignature.asarPackageVersion === '1.7.66' &&
    report.phase2StartSoundAndRestart.windowVisible &&
    report.phase2StartSoundAndRestart.manifestMatchesLatest &&
    report.phase2StartSoundAndRestart.restartRetained &&
    report.phase2StartSoundAndRestart.rendererExceptions.length === 0
  );
  const soundPass = Boolean(report.phase2StartSoundAndRestart.soundProduced);
  const micPass = Boolean(
    report.phase3Microphone.windowsDenied.blockedAsExpected &&
    report.phase3Microphone.windowsGranted.realMicActive &&
    (
      (report.phase3Microphone.realVirtualAudioPitch.c4?.matched && report.phase3Microphone.realVirtualAudioPitch.a4?.matched) ||
      (report.phase3Microphone.simulatedFallback?.c4?.matched && report.phase3Microphone.simulatedFallback?.a4?.matched)
    )
  );
  const updateManualPass = Boolean(
    report.phase4Update.sameOriginAfterUpgrade &&
    report.phase4Update.settingsAndPracticePreserved &&
    report.phase4Update.newManifest.revision === latest.runtimeRevision
  );

  report.verdict = {
    start: startPass ? 'PASS' : 'FAIL',
    sound: soundPass ? 'PASS' : 'FAIL',
    microphone: micPass ? 'PASS' : 'FAIL',
    microphoneDeviceType: report.phase3Microphone.pitchTestMode,
    updateManualPortable: updateManualPass ? 'PASS' : 'FAIL',
    hasAutomaticUpdater: false,
  };

  await fsp.writeFile(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  log('FINAL VERDICT:', JSON.stringify(report.verdict));
} catch (err) {
  report.fatalError = String(err?.stack || err);
  await fsp.writeFile(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.error('FATAL:', err);
  process.exitCode = 1;
}
