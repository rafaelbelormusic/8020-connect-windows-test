import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium, devices, webkit } from 'playwright';
import { judgeLessonWindow, judgeMediaFault, judgeSafariRecovery, judgeResolutionSwitch, lessonLimits } from './lesson-quality.mjs';

const room = process.env.QA_ROOM;
const base = new URL(process.env.BASE || 'https://connect.8020musicschool.com:8443');
const build = (process.env.BUILD || '').toLowerCase();
const profile = process.env.INCIDENT_PROFILE || 'sequence';
const videoRejoins = ['video-rejoins', 'video-rejoins-control', 'video-rejoins-cpu', 'video-rejoins-network'];
const videoDiagnostics = ['stress', 'video-control', 'video-black', ...videoRejoins].includes(profile);
if (!/^qa-[a-zA-Z0-9._-]+$/.test(room ?? '') || !/^[a-f0-9]{7,40}$/.test(build)) {
  throw Error('A synthetic QA room and an expected build are required.');
}
const live = (await (await fetch(new URL('/build-commit.txt', base), { cache: 'no-store' })).text()).trim();
if (!/^[\da-f]{7,40}$/i.test(live) || !live.startsWith(build)) throw Error('Unexpected Connect build.');

const hook = await readFile(new URL('./unterricht-hook.js', import.meta.url), 'utf8');
const probe = await readFile(new URL('./lesson-probe.js', import.meta.url), 'utf8');
function syntheticWebkitDevices() {
  const media = navigator.mediaDevices;
  const sample = (kind, deviceId, label) => ({ kind, deviceId, label, groupId: 'qa-device' });
  media.enumerateDevices = async () => [
    sample('audioinput', 'qa-mic', 'Synthetic microphone'),
    sample('videoinput', 'qa-camera', 'Synthetic camera'),
    sample('audiooutput', 'default', 'Synthetic speaker'),
  ];
  media.getUserMedia = async constraints => {
    const tracks = [];
    if (constraints.audio) {
      const context = new AudioContext();
      const output = context.createMediaStreamDestination();
      const oscillator = context.createOscillator();
      oscillator.frequency.value = 660;
      oscillator.connect(output);
      oscillator.start();
      void context.resume().catch(() => {});
      const track = output.stream.getAudioTracks()[0];
      track.getSettings = () => ({ deviceId: 'qa-mic', sampleRate: context.sampleRate, channelCount: 1 });
      const stop = track.stop.bind(track);
      track.stop = () => { stop(); void context.close().catch(() => {}); };
      tracks.push(track);
    }
    if (constraints.video) {
      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 480;
      const paint = canvas.getContext('2d');
      let tick = 0;
      const draw = () => {
        paint.fillStyle = '#12417a';
        paint.fillRect(0, 0, 640, 480);
        paint.fillStyle = '#e8b044';
        paint.fillRect((tick++ * 24) % 550, 20, 90, 400);
      };
      draw();
      const timer = setInterval(draw, 50);
      const track = canvas.captureStream(20).getVideoTracks()[0];
      track.getSettings = () => ({ deviceId: 'qa-camera', width: 640, height: 480, frameRate: 20 });
      const stop = track.stop.bind(track);
      track.stop = () => { clearInterval(timer); stop(); };
      tracks.push(track);
    }
    return new MediaStream(tracks);
  };
  localStorage.setItem('8020-device-preferences-v1', JSON.stringify({
    inputs: ['qa-mic'], camera: 'qa-camera', microphoneEnabled: true, cameraEnabled: true,
  }));
}
const source = options => `window.__utCfg=${JSON.stringify({ incident: true, ...options })};\n` +
  (options.syntheticWebkit ? `(${syntheticWebkitDevices})();\n` : '') + hook + '\n' + probe;

const chromeArgs = frequency => [
  '--use-fake-device-for-media-stream',
  '--use-fake-ui-for-media-stream',
  '--allow-loopback-in-peer-connection',
  '--disable-features=WebRtcHideLocalIpsWithMdns',
  '--autoplay-policy=no-user-gesture-required',
  `--use-file-for-fake-audio-capture=${resolve('media', String(frequency), 'ton.wav')}`,
  `--use-file-for-fake-video-capture=${resolve('media', 'cam.y4m')}`,
];
const report = { build: live, profile, cases: [], infrastructure: null };
const owned = [];
const track = f => { owned.push(f); return f; };

async function waitFor(condition, label, timeout = 30_000) {
  const end = performance.now() + timeout;
  do {
    const found = await condition();
    if (found) return found;
    await sleep(250);
  } while (performance.now() < end);
  throw Error(label);
}

const pwPage = page => ({
  goto: url => page.goto(url.href, { waitUntil: 'domcontentloaded' }),
  eval: (fn, arg) => page.evaluate(fn, arg),
  async click(selector) {
    try {
      await page.locator(selector).click({ timeout: 5000 });
    } catch (error) {
      const obstruction = await page.evaluate(sel => {
        const element = document.querySelector(sel);
        const box = element?.getBoundingClientRect();
        if (!box?.width || !box?.height) return 'target missing or hidden';
        const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        return top ? 'hit ' + top.tagName + '#' + top.id : 'target outside viewport';
      }, selector).catch(() => 'page unavailable');
      throw Error(`Click failed: ${selector} (${obstruction}, ${error.name})`);
    }
  },
  keyboardEnter: selector => page.locator(selector).press('Enter'),
  fill: (selector, value) => page.locator(selector).fill(value),
  page,
});

async function web(kind, options) {
  if (kind === 'safari') {
    const { Builder, Key } = await import('selenium-webdriver');
    const driver = await new Builder().forBrowser('safari').build();
    const quit = track(() => driver.quit());
    return {
      async goto(url) {
        await driver.get(url.href);
        await driver.executeScript(source(options));
      },
      eval: (fn, arg) => driver.executeScript(`return (${fn.toString()})(arguments[0]);`, arg),
      click: async selector => (await driver.findElement({ css: selector })).click(),
      keyboardEnter: async selector => (await driver.findElement({ css: selector })).sendKeys(Key.ENTER),
      fill: async (selector, value) => {
        const input = await driver.findElement({ css: selector });
        await input.clear();
        await input.sendKeys(value);
      },
      close: quit,
      needsProbeGesture: true,
    };
  }
  const mobile = ['iphone-webkit', 'ipad-webkit'].includes(kind);
  const browser = mobile ? await webkit.launch() : await chromium.launch({ channel: 'chrome', args: chromeArgs(options.freq) });
  track(() => browser.close());
  const model = kind === 'iphone-webkit' ? devices['iPhone 13'] : devices['iPad Mini'];
  const ctx = await browser.newContext(mobile ? { ...model } : {
    permissions: ['camera', 'microphone'], viewport: { width: 1280, height: 900 },
    ...(options.safariFixture ? { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.4 Safari/605.1.15' } : {}),
  });
  await ctx.addInitScript(source({ ...options, syntheticWebkit: mobile, workletProbe: videoDiagnostics, videoDiagnostics }));
  if (videoDiagnostics) report.browserVersion = browser.version();
  return { ...pwPage(await ctx.newPage()), close: () => browser.close(), needsProbeGesture: mobile };
}

async function hostPage() {
  if (!process.env.HOST_APP) {
    if (process.env.REQUIRE_MAC_APP === '1') throw Error('Mac app required.');
    return web('chrome', { role: 'host', freq: 440, source: 'device' });
  }
  const port = 19333;
  const app = spawn(process.env.HOST_APP, [`--remote-debugging-port=${port}`, ...chromeArgs(440)], { stdio: 'ignore' });
  let spawnFailed = false;
  app.on('error', () => { spawnFailed = true; });
  track(() => { if (!spawnFailed && app.exitCode === null) app.kill(); });
  await waitFor(async () => !spawnFailed &&
    (await fetch(`http://127.0.0.1:${port}/json/version`).catch(() => null))?.ok, 'Mac app debugging unavailable', 60_000);
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  track(() => browser.close());
  const page = await waitFor(() => browser.contexts().flatMap(c => c.pages()).find(p => p.url().startsWith(base.origin)),
    'Mac app did not open the target service', 60_000);
  await page.context().addInitScript(source({ role: 'host', freq: 440, source: 'device', cam: 'canvas' }));
  return pwPage(page);
}

const inCall = d => d.eval(() => document.body.classList.contains('in-call') &&
  JSON.parse(sessionStorage.getItem('8020-session') || '{}').waiting !== true);
const startProbeClock = d => d.needsProbeGesture
  ? d.click('#ut-kick') : d.eval(() => window.__ut.startProbeClock());
const waiting = d => d.eval(() => JSON.parse(sessionStorage.getItem('8020-session') || '{}').waiting === true);

async function join(d, guest = false) {
  await d.goto(new URL(guest ? `/room/${encodeURIComponent(room)}` : '/', base));
  await waitFor(() => d.eval(() => typeof document.querySelector('#room-form')?.onsubmit === 'function'
    && !document.querySelector('#enter-room')?.disabled), 'Join form not ready');
  if (guest && profile !== 'faults') await startProbeClock(d);
  await d.fill('#name', guest ? 'QA Test Gast' : 'QA Test Host');
  if (!guest) await d.fill('#room', room);
  const setup = guest ? await d.eval(() => ({
    fault: Boolean(window.__ut.cfg.initialFault), resize: Boolean(window.__ut.cfg.dynamicCamera),
  })) : {};
  if (setup.fault || setup.resize) {
    const toggle = '#prejoin-camera .prejoin-camera-toggle';
    const on = await d.eval(sel => document.querySelector(sel)?.getAttribute('aria-pressed') === 'true', toggle);
    if (on) await d.click(toggle);
    await d.click(toggle);
    if (setup.fault) {
      await waitFor(() => d.eval(() => Boolean(window.__ut.faultSeen)), 'Preview did not acquire the injected camera', 8000);
    }
  }
  try {
    await d.click('#enter-room');
  } catch (error) {
    if (!d.keyboardEnter) throw error;
    if (!await inCall(d) && !await waiting(d)) {
      // A focused submission is a real way to use the room form on an obstructed test display.
      await d.keyboardEnter('#enter-room');
      report.keyboardJoinFallbacks = (report.keyboardJoinFallbacks ?? 0) + 1;
    }
  }
  if (!guest) {
    await waitFor(() => inCall(d), 'Host not in room');
    if (profile !== 'faults') await startProbeClock(d);
  }
}

async function configure(host) {
  const result = await host.eval(async () => {
    const { token } = JSON.parse(sessionStorage.getItem('8020-session'));
    for (let version = 0; version < 30; version++) {
      const result = await fetch('/api/policy', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ version, waitingRoom: true, audioMode: 'opus' }),
      });
      if (result.ok) return true;
    }
    return false;
  });
  if (!result) throw Error('Could not set test room policy.');
}

async function admit(host, guest) {
  await waitFor(() => waiting(guest), 'Guest did not reach waiting room');
  await waitFor(() => host.eval(() => document.querySelectorAll('#waiting-dialog .participant').length === 1),
    'Waiting guest not visible at the host');
  const clicked = await host.click('#waiting-dialog .participant button').then(() => true, () => false);
  if (!clicked) {
    // The full lesson suite checks the waiting room separately. Keep this experiment
    // focused on media if a non-modal popup is blocked by the test window layout.
    const admitted = await host.eval(async () => {
      const { token } = JSON.parse(sessionStorage.getItem('8020-session'));
      const response = await fetch('/api/admit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ all: true }),
      });
      return response.ok;
    });
    if (!admitted) throw Error('Could not admit the synthetic test guest');
    report.admissionApiFallbacks = (report.admissionApiFallbacks ?? 0) + 1;
  }
  await waitFor(() => inCall(guest), 'Guest not in room');
  const deviceSetup = await guest.eval(() => document.querySelector('.guest-device-setup [data-lock-device-setup]:first-of-type')?.getClientRects().length > 0);
  if (deviceSetup) await guest.click('.guest-device-setup [data-lock-device-setup]:first-of-type');
  if (profile === 'faults') return;
  await startProbeClock(guest);
  const tap = await guest.eval(() => document.querySelector('.tap-to-start-button')?.getClientRects().length > 0);
  if (tap) await guest.click('.tap-to-start-button');
}

async function leave(guest) {
  await guest.click('#leave');
  const selector = await guest.eval(() => {
    const button = [...document.querySelectorAll('dialog[open] button')].find(b => /Verlassen/.test(b.innerText));
    if (!button) return null;
    button.setAttribute('data-qa-leave', '');
    return 'button[data-qa-leave]';
  }).catch(() => null);
  if (selector) await guest.click(selector);
  await waitFor(() => inCall(guest).then(v => !v).catch(() => false), 'Guest did not leave');
}

async function closeGuestTab(guest, host) {
  // Closing the old tab is a real way to move to another device. Prove the old
  // connection went away before measuring the next guest in the same room.
  await guest.close();
  await waitFor(() => host.eval(() => window.__ut.pcs.every(pc =>
    ['closed', 'disconnected', 'failed'].includes(pc.connectionState))), 'Previous guest still connected');
}

async function screenshotHost(host, label) {
  const clip = await host.eval(() => window.__ut.probe.diagnosticCameraClip());
  const privateDir = process.env.QA_PRIVATE_SCREENSHOT_DIR;
  if (privateDir) {
    await mkdir(privateDir, { recursive: true, mode: 0o700 });
    await writeFile(resolve(privateDir, `host-${label}.png`),
      await host.page.screenshot({ timeout: 15000 }), { mode: 0o600 });
  }
  if (!clip) return;
  // Public CI gets only the center of the synthetic camera tile, away from labels and controls.
  const width = Math.floor((clip.right - clip.left) / 2);
  const height = Math.floor((clip.bottom - clip.top) / 2);
  if (width < 32 || height < 24) return;
  const x = Math.floor((clip.left + clip.right - width) / 2);
  const y = Math.floor((clip.top + clip.bottom - height) / 2);
  await mkdir('out', { recursive: true });
  await host.page.screenshot({ path: `out/video-${label}.png`, clip: { x, y, width, height }, timeout: 5000 });
}

async function observe(host, guest, id, durationMs, { rate, weak = false, resize = false, recover = false } = {}) {
  const rows = [[], []];
  await Promise.all([host, guest].map(d => d.eval(() => window.__ut.probe.begin())));
  // Capture past the deadline so the 1 s PCM window and following 1.5 s poll are both represented.
  const captureMs = weak ? durationMs + 3000 : durationMs;
  const epoch = performance.now();
  let tick = 0;
  let switchAt;
  let resizeApplied = false;
  const injections = [];
  do {
    const samples = await Promise.all([host, guest].map(d => d.eval(() => window.__ut.probe.sample())));
    samples.forEach((value, i) => rows[i].push(value));
    tick++;
    if (recover && injections.length < 2 && samples[1].ms - rows[1][0].ms >= (injections.length + 1) * 20_000) {
      const observed = await guest.eval(() => window.__ut.endTestInputs());
      injections.push({ ...observed, hostMs: samples[0].ms, guestMs: samples[1].ms });
    }
    if (resize && !switchAt && performance.now() - epoch >= 30_000) {
      switchAt = samples[0].ms;
      resizeApplied = Boolean(await guest.eval(() => window.__ut.resizeCamera?.()));
    }
    const observed = samples.every((sample, i) => sample.ms - rows[i][0].ms >= captureMs);
    if (observed) break;
    if (performance.now() - epoch > captureMs + 15_000) throw Error('Observation deadline exceeded');
    await sleep(Math.max(0, epoch + 1500 * tick - performance.now()));
  } while (true);
  const failures = recover ? [judgeSafariRecovery(rows, injections)] : rows.map((samples, i) => judgeLessonWindow({
    rows: samples, durationMs, sampleRate: i ? rate : undefined, expectedHz: i ? 440 : 660, weak,
  }));
  if (weak) {
    for (const [index, samples] of rows.entries()) {
      if (!samples.every(row => row.audioWorklet === true)) failures[index].push('audio-worklet-coverage');
    }
  }
  if (resize && (!resizeApplied || !switchAt || !judgeResolutionSwitch(rows[0], switchAt) ||
      !rows[1].slice(-5).every(row => row.sourceSize?.[0] === 1280 && row.sourceSize?.[1] === 960))) {
    failures[0].push('camera-resolution-transition');
  }
  report.cases.push({ id, failures, rows, ...(recover ? { injections } : {}), ...(switchAt ? { switchAt, resizeApplied } : {}) });
}

async function fault(host, guest, kind) {

  const deadline = performance.now() + 8000;
  const evidence = { injected: null, guestNotice: false, hostNotice: false };
  while (performance.now() < deadline) {
    evidence.injected = await guest.eval(() => window.__ut.faultSeen);
    evidence.guestNotice ||= await guest.eval(k => window.__ut.probe.faultNotice(k, false), kind);
    evidence.hostNotice ||= await host.eval(k => window.__ut.probe.faultNotice(k, true), kind);
    if (evidence.guestNotice && evidence.hostNotice && evidence.injected) break;
    await sleep(500);
  }
  report.cases.push({ id: kind, evidence, failures: [judgeMediaFault(kind, evidence)] });
}

async function runVideoDiagnostic(host, options) {
  const rejoins = videoRejoins.includes(profile);
  const throttleCpu = ['stress', 'video-rejoins', 'video-rejoins-cpu'].includes(profile);
  const weak = throttleCpu || profile === 'video-rejoins-network';
  const black = profile === 'video-black';
  const chrome = await web('chrome', black ? { ...options, cam: 'canvas', blackCamera: true } : options);
  const cdp = throttleCpu ? await chrome.page.context().newCDPSession(chrome.page) : null;
  for (let n = 1; n <= (rejoins ? 3 : 1); n++) {
    if (rejoins && cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await join(chrome, true);
    await admit(host, chrome);
    if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await sleep(4000);
    const id = profile === 'stress' ? 'slow-cpu-and-weak-network' : rejoins ? `video-rejoin-${n}` : profile;
    await observe(host, chrome, id, (rejoins || black) ? lessonLimits.shortDurationMs : lessonLimits.safariDurationMs, { weak });
    await screenshotHost(host, rejoins ? `${profile}-${n}` : profile).catch(() => { report.cameraScreenshotError = true; });
    if (rejoins) {
      const result = report.cases.at(-1);
      if (result.failures[0].includes('video-coverage')) {
        result.secondPlayer = await host.eval(() => window.__ut.probe.diagnosticSecondPlayer());
      }
      await leave(chrome);
      await waitFor(() => host.eval(() => window.__ut.pcs.every(pc =>
        ['closed', 'disconnected', 'failed'].includes(pc.connectionState))), 'Previous guest still connected');
    }
  }
}

try {
  const host = await hostPage();
  await join(host);
  await configure(host);
  const chromeOptions = { role: 'guest', freq: 660, source: 'device' };
  const safariOptions = { role: 'guest', freq: 660, source: 'osc', rate: 44_100, cam: 'canvas', dynamicCamera: true };
  if (profile === 'sequence' || profile === 'switching') {
    const mobileOptions = { role: 'guest', freq: 660, source: 'osc' };
    if (profile === 'switching') {
      const phone = await web('iphone-webkit', mobileOptions);
      await join(phone, true);
      await admit(host, phone);
      await sleep(4000);
      await observe(host, phone, 'iphone-webkit', lessonLimits.shortDurationMs);
      await closeGuestTab(phone, host);
    }
    const safari = await web('safari', safariOptions);
    await join(safari, true);
    await admit(host, safari);
    await sleep(4000);
    const full = profile === 'sequence';
    await observe(host, safari, full ? 'safari-44100' : 'switch-safari',
      full ? lessonLimits.safariDurationMs : lessonLimits.shortDurationMs, { rate: 44_100, resize: full });
    await leave(safari);
    await safari.close();
    const chrome = await web('chrome', chromeOptions);
    for (let n = 1; n <= (full ? 3 : 1); n++) {
      await join(chrome, true);
      await admit(host, chrome);
      await sleep(4000);
      await observe(host, chrome, full ? `chrome-join-${n}` : 'switch-chrome', lessonLimits.shortDurationMs);
      await leave(chrome);
    }
    await chrome.close();
    if (profile === 'switching') {
      const tablet = await web('ipad-webkit', mobileOptions);
      await join(tablet, true);
      await admit(host, tablet);
      await sleep(4000);
      await observe(host, tablet, 'ipad-webkit', lessonLimits.shortDurationMs);
      await closeGuestTab(tablet, host);
    }
  } else if (profile === 'safari-recovery') {
    const safariFixture = process.env.SAFARI_GUEST_MODE === 'chromium-fixture';
    report.guestEngine = safariFixture ? 'chromium-fixture' : 'safari';
    const safari = await web(safariFixture ? 'chrome' : 'safari', {
      ...safariOptions, cam: 'device', dynamicCamera: false, safariFixture,
    });
    await join(safari, true);
    await admit(host, safari);
    await sleep(4000);
    await observe(host, safari, 'safari-repeated-mic-loss-44100', lessonLimits.safariDurationMs, { recover: true });
    await closeGuestTab(safari, host);
  } else if (videoDiagnostics) {
    await runVideoDiagnostic(host, chromeOptions);
  } else if (profile === 'faults') {
    for (const kind of ['NotAllowedError', 'NotFoundError', 'NotReadableError', 'OverconstrainedError', 'stale-device']) {
      const chrome = await web('chrome', { ...chromeOptions, initialFault: kind });
      try {
        await join(chrome, true);
        await admit(host, chrome);
        await fault(host, chrome, kind);
        await closeGuestTab(chrome, host);
      } finally {
        await chrome.close();
      }
    }
  } else {
    throw Error('Unknown incident profile.');
  }
} catch (error) {
  report.infrastructure = String(error.message).split(room).join('<room>')
    .replace(/https?:\/\/[^\s]+/g, '<url>').split('\n')[0].slice(0, 180);
} finally {
  for (const close of owned.reverse()) await Promise.resolve().then(close).catch(() => {});
  await mkdir('out', { recursive: true });
  await writeFile(`out/incident-${profile}.json`, JSON.stringify(report));
}

for (const { id, failures } of report.cases) {
  const codes = [...new Set(failures.flat())];
  console.log(`${id}: ${codes.length ? codes.join(', ') : 'pass'}`);
}
if (report.infrastructure) console.error('Scenario incomplete:', report.infrastructure);
process.exitCode = Number(Boolean(report.infrastructure || !report.cases.length || report.cases.some(c => c.failures.flat().length)));
