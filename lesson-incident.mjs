import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium, devices, webkit } from 'playwright';
import { judgeLessonWindow, judgeMediaFault, judgeResolutionSwitch, lessonLimits } from './lesson-quality.mjs';

const room = process.env.QA_ROOM;
const base = new URL(process.env.BASE || 'https://connect.8020musicschool.com:8443');
const build = (process.env.BUILD || '').toLowerCase();
const profile = process.env.INCIDENT_PROFILE || 'sequence';
if (!/^qa-[a-zA-Z0-9._-]+$/.test(room ?? '') || !/^[a-f0-9]{7,40}$/.test(build)) {
  throw Error('A synthetic QA room and an expected build are required.');
}
const live = (await (await fetch(new URL('/build-commit.txt', base), { cache: 'no-store' })).text()).trim();
if (!/^[\da-f]{7,40}$/i.test(live) || !live.startsWith(build)) throw Error('Unexpected Connect build.');

const hook = await readFile(new URL('./unterricht-hook.js', import.meta.url), 'utf8');
const probe = await readFile(new URL('./lesson-probe.js', import.meta.url), 'utf8');
const source = options => `window.__utCfg=${JSON.stringify({ incident: true, ...options })};\n${hook}\n${probe}`;
const chromeArgs = frequency => [
  '--use-fake-device-for-media-stream',
  '--use-fake-ui-for-media-stream',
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
  click: selector => page.locator(selector).click({ timeout: 5000 }),
  fill: (selector, value) => page.locator(selector).fill(value),
  page,
});

async function web(kind, options) {
  if (kind === 'safari') {
    const { Builder } = await import('selenium-webdriver');
    const driver = await new Builder().forBrowser('safari').build();
    const quit = track(() => driver.quit());
    return {
      async goto(url) {
        await driver.get(url.href);
        await driver.executeScript(source(options));
      },
      eval: (fn, arg) => driver.executeScript(`return (${fn.toString()})(arguments[0]);`, arg),
      click: async selector => (await driver.findElement({ css: selector })).click(),
      fill: async (selector, value) => {
        const input = await driver.findElement({ css: selector });
        await input.clear();
        await input.sendKeys(value);
      },
      close: quit,
    };
  }
  const mobile = ['iphone-webkit', 'ipad-webkit'].includes(kind);
  const browser = mobile ? await webkit.launch() : await chromium.launch({ channel: 'chrome', args: chromeArgs(options.freq) });
  track(() => browser.close());
  const model = kind === 'iphone-webkit' ? devices['iPhone 13'] : devices['iPad Mini'];
  const ctx = await browser.newContext(mobile ? { ...model } : {
    permissions: ['camera', 'microphone'], viewport: { width: 1280, height: 900 },
  });
  await ctx.addInitScript(source(options));
  return { ...pwPage(await ctx.newPage()), close: () => browser.close() };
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
const waiting = d => d.eval(() => JSON.parse(sessionStorage.getItem('8020-session') || '{}').waiting === true);

async function join(d, guest = false) {
  await d.goto(new URL(guest ? `/room/${encodeURIComponent(room)}` : '/', base));
  await waitFor(() => d.eval(() => typeof document.querySelector('#room-form')?.onsubmit === 'function'
    && !document.querySelector('#enter-room')?.disabled), 'Join form not ready');
  await d.click('#ut-kick');
  await d.fill('#name', guest ? 'QA Test Guest' : 'QA Test Host');
  if (!guest) await d.fill('#room', room);
  await d.click('#enter-room');
  if (!guest) await waitFor(() => inCall(d), 'Host not in room');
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
  const selector = await waitFor(async () => {
    const show = await host.eval(() => document.getElementById('show-waiting-room')?.getClientRects().length > 0
      && !document.querySelector('#waiting-dialog')?.open);
    if (show) await host.click('#show-waiting-room');
    return host.eval(() => {
      const buttons = [...document.querySelectorAll('#waiting-dialog button')];
      const index = buttons.findIndex(b => /^Hereinlassen/.test(b.innerText) && b.getClientRects().length);
      if (index < 0) return null;
      buttons[index].setAttribute('data-qa-admit', '');
      return '#waiting-dialog button[data-qa-admit]';
    });
  }, 'Host admit button unavailable');
  await host.click(selector);
  await waitFor(() => inCall(guest), 'Guest not in room');
  await guest.click('#ut-kick');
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

async function observe(host, guest, id, durationMs, expectedRate, weak = false) {
  const rows = [[], []];
  await Promise.all([host, guest].map(d => d.eval(() => window.__ut.probe.begin())));
  const epoch = performance.now();
  let tick = 0;
  do {
    const samples = await Promise.all([host, guest].map(d => d.eval(() => window.__ut.probe.sample())));
    samples.forEach((value, i) => rows[i].push(value));
    tick++;
    const observed = samples.every((sample, i) => sample.ms - rows[i][0].ms >= durationMs);
    if (observed) break;
    if (performance.now() - epoch > durationMs + 15_000) throw Error('Observation deadline exceeded');
    await sleep(Math.max(0, epoch + 1500 * tick - performance.now()));
  } while (true);
  const failures = rows.map((samples, i) => judgeLessonWindow({
    rows: samples, durationMs, sampleRate: i ? expectedRate : undefined, expectedHz: i ? 440 : 660, weak,
  }));
  report.cases.push({ id, failures, rows });
}

async function fault(host, guest, kind) {
  const stopped = await guest.eval(() => document.querySelector('#stop-camera')?.getClientRects().length > 0);
  if (stopped) await guest.click('#stop-camera');
  const selector = await guest.eval(failure => {
    const U = window.__ut;
    U.fault = failure;
    U.faultSeen = null;
    if (failure === 'stale-device') {
      const camera = document.querySelector('#camera');
      if (!camera) return null;
      camera.add(new Option('QA old camera', 'qa-stale-camera', true, true));
    }
    return '#start-camera';
  }, kind);
  if (!selector) throw Error('Camera selector missing');
  await guest.click(selector);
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
  await guest.eval(() => { window.__ut.fault = null; });
}

try {
  const host = await hostPage();
  await join(host);
  await configure(host);
  const chromeOptions = { role: 'guest', freq: 660, source: 'device' };
  const safariOptions = { role: 'guest', freq: 660, source: 'osc', rate: 44_100 };
  if (profile === 'sequence') {
    const safari = await web('safari', safariOptions);
    await join(safari, true);
    await admit(host, safari);
    await sleep(4000);
    await observe(host, safari, 'safari-44100', lessonLimits.safariDurationMs, 44_100);
    await leave(safari);
    await safari.close();
    const chrome = await web('chrome', chromeOptions);
    for (let n = 1; n <= 3; n++) {
      await join(chrome, true);
      await admit(host, chrome);
      await sleep(4000);
      await observe(host, chrome, `chrome-join-${n}`, lessonLimits.shortDurationMs);
      await leave(chrome);
    }
    await chrome.close();
  } else if (profile === 'faults') {
    const chrome = await web('chrome', chromeOptions);
    await join(chrome, true);
    await admit(host, chrome);
    for (const kind of ['NotAllowedError', 'NotFoundError', 'NotReadableError', 'OverconstrainedError', 'stale-device']) {
      await fault(host, chrome, kind);
    }
  } else {
    throw Error('Unknown incident profile.');
  }
} catch (error) {
  report.infrastructure = String(error.message).split(room).join('<room>').slice(0, 180);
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
