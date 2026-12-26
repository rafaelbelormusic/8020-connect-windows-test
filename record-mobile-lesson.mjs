import { createHash, randomBytes } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { gradeMobile, gradeSharedMobileLesson } from './lesson-release-gate.mjs';
import { lessonLimits } from './lesson-quality.mjs';

async function readJson(path) {
  return JSON.parse(await readFile(path, 'utf8'));
}

async function packageDigest(path) {
  const sha = createHash('sha256');
  for await (const chunk of createReadStream(path)) sha.update(chunk);
  return sha.digest('hex');
}

export async function inspector(address, label) {
  const url = new URL(address);
  if (!['ws:', 'wss:'].includes(url.protocol) || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) {
    throw Error(`${label}: use a loopback inspector endpoint`);
  }
  const socket = new WebSocket(url);
  const pending = new Map();
  let next = 0;
  await new Promise((ok, no) => {
    const alarm = setTimeout(() => no(Error(`${label}: inspector did not open`)), 6000);
    socket.onopen = () => { clearTimeout(alarm); ok(); };
    socket.onerror = () => { clearTimeout(alarm); no(Error(`${label}: inspector did not open`)); };
  });
  socket.onmessage = event => {
    const value = JSON.parse(event.data);
    const callback = pending.get(value.id);
    if (!callback) return;
    clearTimeout(callback.alarm);
    pending.delete(value.id);
    if (value.error || value.result?.exceptionDetails) callback.no(Error(`${label}: inspector command failed`));
    else callback.ok(value.result);
  };
  const command = (method, params = {}) => new Promise((ok, no) => {
      const id = ++next;
      const alarm = setTimeout(() => {
        pending.delete(id);
        no(Error(`${label}: inspector timed out`));
      }, 7000);
      pending.set(id, { alarm, ok, no });
      socket.send(JSON.stringify({ id, method, params }));
    });
  return {
    close: () => socket.close(), command,
    evaluate: async expression => (await command('Runtime.evaluate', {
      expression, awaitPromise: true, returnByValue: true,
    }))?.result?.value,
  };
}

const finite = value => Number.isFinite(value) ? value : null;
const boolean = value => typeof value === 'boolean' ? value : null;
const clock = value => value ? {
  time: finite(value.time), rate: finite(value.rate), id: finite(value.id),
  state: ['running', 'suspended', 'interrupted', 'closed'].includes(value.state) ? value.state : null,
} : null;
export function sanitizeMobileWindow(row) {
  if (!row) throw Error('A device did not return a measurement');
  return {
    ms: finite(row.ms), inCall: boolean(row.inCall), bufferMs: finite(row.bufferMs),
    fullscreen: boolean(row.fullscreen),
    concealmentPct: finite(row.concealmentPct), unavailable: boolean(row.unavailable),
    probeClock: clock(row.probeClock), appClock: clock(row.appClock),
    audio: Array.isArray(row.audio) ? row.audio.map(audio => ({
      ms: finite(audio.ms), db: finite(audio.db), hz: finite(audio.hz),
      peakDb: finite(audio.peakDb), gap: finite(audio.gap), jumps: finite(audio.jumps),
    })) : [],
    video: row.video ? {
      width: finite(row.video.width), height: finite(row.video.height),
      frames: finite(row.video.frames), motion: finite(row.video.motion),
    } : null,
  };
}

async function validatePeer(endpoint, index) {
  if (!Number.isSafeInteger(index) || index < 0 ||
    !await endpoint.evaluate(`window.__ut?.probe?.peers().some(p => p.index === ${index} && p.connected)`)) {
    throw Error('A configured media connection is not active');
  }
  await endpoint.evaluate(`window.__ut.probe.begin(${index})`);
}

async function verifyBuild(endpoint, expectedOrigin, expectedBuild) {
  const origin = await endpoint.evaluate(`(async()=>{
    const config=await import(new URL('./service-config.js',location.href));
    return new URL(config.SERVICE_ORIGIN??location.origin).origin;
  })()`);
  if (origin !== expectedOrigin) throw Error('App is connected to a different lesson service');
  const response = await fetch(new URL('/build-commit.txt', expectedOrigin), {
    cache: 'no-store', signal: AbortSignal.timeout(6000),
  });
  const actual = response.ok ? (await response.text()).trim() : null;
  if (typeof actual !== 'string' || !/^[a-f0-9]{7,40}$/.test(actual) ||
    !expectedBuild.startsWith(actual) && !actual.startsWith(expectedBuild)) throw Error('Lesson service build differs from the candidate');
}

async function syntheticRoom(endpoint) {
  const title = await endpoint.evaluate(`(() => {
    if (!document.body.classList.contains('in-call')) return null;
    return document.getElementById('room-title')?.textContent?.trim() ?? null;
  })()`);
  if (typeof title !== 'string' || !/^qa-[a-zA-Z0-9._-]+$/.test(title)) {
    throw Error('Join an isolated synthetic QA room before recording');
  }
  return title;
}

async function prepareAndroid(config) {
  const hook = await readFile(new URL('./unterricht-hook.js', import.meta.url), 'utf8');
  const probe = await readFile(new URL('./lesson-probe.js', import.meta.url), 'utf8');
  for (const [label, address] of [['host', config.hostInspector], ['android', config.android.inspector]]) {
    const endpoint = await inspector(address, label);
    try {
      if (await endpoint.evaluate("document.body?.classList.contains('in-call')")) {
        throw Error(`${label}: leave the room before preparing the inspector`);
      }
      const options = { incident: true, source: 'osc', cam: 'canvas',
        role: label === 'host' ? 'host' : 'guest', freq: label === 'host' ? 440 : 660 };
      const previousDocument = await endpoint.evaluate('performance.timeOrigin');
      const initialized = `Boolean(window.__ut?.probe && performance.timeOrigin !== ${Number(previousDocument)})`;
      await endpoint.command('Page.enable');
      await endpoint.command('Page.addScriptToEvaluateOnNewDocument', {
        source: `if (window === window.top) { window.__utCfg=${JSON.stringify(options)};\n${hook}\n${probe}\n}`,
      });
      await endpoint.command('Page.reload', { ignoreCache: true });
      const until = performance.now() + 10_000;
      while (performance.now() < until) {
        if (await endpoint.evaluate(initialized).catch(() => false)) break;
        await sleep(250);
      }
      if (!await endpoint.evaluate(initialized)) throw Error(`${label}: probe did not initialize in the new document`);
      await verifyBuild(endpoint, config.serviceOrigin, config.build);
    } finally {
      endpoint.close();
    }
  }
  console.log('Android and host recording probes installed. Join the synthetic room through the app controls.');
}

async function main() {
  const [configFile, out, mode] = process.argv.slice(2);
  const preparing = out === '--prepare-android' && !mode;
  if (!configFile || !out || (mode && mode !== '--android-diagnostic')) {
    throw Error('Usage: node record-mobile-lesson.mjs <private-config.json> <receipt-directory> [--android-diagnostic] or <private-config.json> --prepare-android');
  }
  const diagnostic = mode === '--android-diagnostic';
  const config = await readJson(configFile);
  if (!/^[a-f0-9]{7,40}$/.test(config.build)) throw Error('Supply the exact tested service build');
  const service = new URL(config.serviceOrigin);
  if (service.protocol !== 'https:' || service.origin !== config.serviceOrigin) throw Error('Supply an HTTPS QA service origin');
  if (preparing) return prepareAndroid(config);
  const runtimeOf = diagnostic ? { android: 'emulator' } : { ios: 'simulator', android: 'emulator' };
  const owned = [];
  const reports = [];
  const lessons = [];
  const open = async (socket, label) => {
    const endpoint = await inspector(socket, label);
    owned.push(endpoint);
    return endpoint;
  };
  try {
    const host = await open(config.hostInspector, 'host');
    await verifyBuild(host, service.origin, config.build);
    const room = await syntheticRoom(host);
    if (!diagnostic && config.ios.hostPeer === config.android.hostPeer) throw Error('The host must receive two distinct device connections');
    const lessonId = randomBytes(16).toString('hex');
    for (const [platform, expected] of Object.entries(runtimeOf)) {
      const app = config[platform];
      const endpoint = await open(app.inspector, platform);
      const native = await endpoint.evaluate(`(async()=>{
        const c=window.Capacitor;
        let id;
        try { id=(await c?.Plugins?.App?.getInfo?.())?.id; } catch {}
        return { platform:c?.getPlatform?.(), native:c?.isNativePlatform?.()===true, id };
      })()`);
      if (native?.platform !== platform || !native.native || app.installedApplicationId !== 'com.paparafa.connect' ||
          (native.id && native.id !== app.installedApplicationId) || app.runtime !== expected || app.build !== config.build) {
        throw Error(`${platform}: installed native Connect app required`);
      }
      await verifyBuild(endpoint, service.origin, config.build);
      if (await syntheticRoom(endpoint) !== room) throw Error('Each native app must join the host’s synthetic room');
      await validatePeer(endpoint, app.guestPeer);
      await validatePeer(host, app.hostPeer);
      const report = {
        build: config.build, platform, runtime: expected, applicationId: app.installedApplicationId,
        ...(diagnostic ? {} : { lessonId }),
        packageSha256: await packageDigest(app.packageArchive), hostToGuest: [], guestToHost: [],
      };
      reports.push(report);
      lessons.push({ app, endpoint, report });
    }
    const first = performance.now();
    const startedAtMs = Date.now();
    console.log('Recording started. Enter and exit fullscreen on each app during this measurement.');
    let tick = 0;
    do {
      const samples = await Promise.all(lessons.flatMap(({ app, endpoint }) => [
        endpoint.evaluate(`window.__ut.probe.sample(${app.guestPeer})`),
        host.evaluate(`window.__ut.probe.sample(${app.hostPeer})`),
      ]));
      for (const [index, report] of reports.entries()) {
        report.hostToGuest.push(sanitizeMobileWindow(samples[index * 2]));
        report.guestToHost.push(sanitizeMobileWindow(samples[index * 2 + 1]));
      }
      tick++;
      const wall = performance.now() - first;
      const complete = reports.every(report => [report.hostToGuest, report.guestToHost].every(rows =>
        rows.at(-1).ms - rows[0].ms >= lessonLimits.mobileDurationMs));
      if (wall >= lessonLimits.mobileDurationMs && complete) break;
      if (wall > lessonLimits.mobileDurationMs + 15_000) throw Error('Incomplete 45-minute measurement');
      await sleep(Math.max(0, first + tick * 1500 - performance.now()));
    } while (true);
    const endedAtMs = Date.now();
    await verifyBuild(host, service.origin, config.build);
    await Promise.all(lessons.map(({ endpoint }) => verifyBuild(endpoint, service.origin, config.build)));
    await mkdir(out, { recursive: true, mode: 0o700 });
    const errors = [];
    for (const { app, report } of lessons) {
      const touch = await readJson(app.touchReceipt);
      report.startedAtMs = startedAtMs;
      report.endedAtMs = endedAtMs;
      report.touch = {
        enteredFullscreen: touch.enteredFullscreen === true,
        exitedFullscreen: touch.exitedFullscreen === true,
        appAliveAfterFullscreen: touch.appAliveAfterFullscreen === true,
        verifiedScreenshots: touch.verifiedScreenshots === true,
      };
      const failures = gradeMobile(report, config.build, report.platform);
      errors.push(...failures);
      await writeFile(join(out, `${diagnostic ? 'diagnostic' : 'mobile'}-${report.platform}.json`),
        JSON.stringify(report), { mode: 0o600 });
      console.log(`${report.platform}: ${failures.length ? failures.join(', ') : 'pass'}`);
    }
    const overlap = diagnostic ? [] : gradeSharedMobileLesson(...reports);
    if (overlap.length) console.log(overlap.join(', '));
    process.exitCode = Number(errors.length > 0 || overlap.length > 0);
  } finally {
    for (const endpoint of owned) endpoint.close();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 2; });
}
