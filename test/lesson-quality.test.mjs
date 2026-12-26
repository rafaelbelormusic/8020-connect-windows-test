import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { inspectSession, judgeLessonWindow, judgeMediaFault, judgeResolutionSwitch, judgeSafariRecovery, lessonLimits } from '../lesson-quality.mjs';

test('the audio worklet batches PCM by render frame and separates interrupted input', () => {
  const messages = [];
  let probe;
  const scope = {
    currentFrame: 0,
    AudioWorkletProcessor: class {
      port = { postMessage: value => messages.push(value) };
    },
    registerProcessor: (name, Processor) => {
      assert.equal(name, 'lesson-audio-probe');
      probe = new Processor();
    },
  };
  runInNewContext(readFileSync(new URL('../lesson-audio-probe.js', import.meta.url), 'utf8'), scope);

  const block = new Float32Array(128);
  const advance = (start, count, value) => {
    block.fill(value);
    for (let n = 0; n < count; n++) {
      scope.currentFrame = start + n * block.length;
      assert.equal(probe.process([[block]]), true);
    }
  };
  advance(0, 4, 1);
  advance(1024, 32, 2);
  advance(5120, 32, 3);
  assert.deepEqual(messages.map(message => message.endFrame), [5120, 9216]);
  assert.ok(messages[0].samples.every(value => value === 2));
  assert.ok(messages[1].samples.every(value => value === 3));
});

function healthy() {
  const hz = 660;
  const rate = 44_100;
  const durationMs = lessonLimits.safariDurationMs;
  const rows = Array.from({ length: 121 }, (_, second) => ({
    ms: second * 1000,
    inCall: true,
    unavailable: false,
    bufferMs: 40,
    concealmentPct: 0,
    audio: [{ ms: second * 1000, hz, db: -16, peakDb: -12, gap: 0 }],
    probeClock: { id: 0, rate, state: 'running', time: second },
    appClock: { id: 0, rate, state: 'running', time: second },
    video: { width: 640, height: 480, frames: second * 25, motion: second * 5 },
  }));
  return { rows, durationMs, expectedHz: hz, sampleRate: rate };
}

test('complete bidirectional gate accepts each clean 44.1 kHz receiver', () => {
  for (const hz of [440, 660]) {
    const report = healthy();
    for (const row of report.rows) row.audio[0].hz = hz;
    assert.deepEqual(judgeLessonWindow({ ...report, expectedHz: hz }), []);
  }
});

for (const [name, inject, code] of [
  ['source unavailable after warmup', r => { r.rows[20].unavailable = true; }, 'source-unavailable'],
  ['silent despite received media', r => {
    for (const row of r.rows.slice(20, 25)) row.audio[0].db = -150;
  }, 'audio-missing'],
  ['buffer high for one interval', r => { r.rows[20].bufferMs = 800; }, 'buffer'],
  ['concealed samples with healthy pitch/level', r => { r.rows[20].concealmentPct = 9; }, 'concealment'],
  ['context stalls and later catches up', r => {
    for (let i = 20; i < 25; i++) r.rows[i].appClock.time -= 0.2;
  }, 'appClock-stall'],
  ['app context falls behind', r => {
    for (const row of r.rows) row.appClock.time *= 0.994;
  }, 'appClock-drift'],
  ['wrong sample rate', r => { r.rows[20].appClock.rate = 48_000; }, 'appClock-coverage'],
  ['wrong pitch', r => {
    for (const row of r.rows.slice(20, 60)) row.audio[0].hz = 640;
  }, 'pitch'],
  ['connected Chrome with no guest video', r => {
    for (const row of r.rows) row.video = null;
  }, 'video-coverage'],
  ['decoded black or static frames', r => { r.rows[20].video.motion = r.rows[19].video.motion; }, 'video-missing-or-frozen'],
  ['camera drops to 1 fps after resize', r => {
    for (const [i, row] of r.rows.entries()) if (i >= 20) {
      row.video = { width: 1280, height: 960, motion: i * 5, frames: 500 + i - 20 };
    }
  }, 'video-fps'],
  ['missing samples', r => { r.rows.splice(20, 15); }, 'coverage'],
  ['no concealment telemetry', r => { for (const row of r.rows) row.concealmentPct = null; }, 'concealment-coverage'],
  ['early exit', r => { r.rows.pop(); }, 'duration'],
]) {
  test(`rejects ${name}`, () => {
    const report = healthy();
    inject(report);
    assert.ok(judgeLessonWindow(report).includes(code), code);
  });
}

test('resolution check requires both sizes on the remote video after the transition', () => {
  const { rows } = healthy();
  assert.equal(judgeResolutionSwitch(rows, 20_000), false);
  for (const row of rows.slice(20)) Object.assign(row.video, { width: 1280, height: 960 });
  assert.equal(judgeResolutionSwitch(rows, 20_000), true);
  assert.deepEqual(judgeLessonWindow({ ...healthy(), rows }), []);
});

for (const kind of ['NotAllowedError', 'NotFoundError', 'NotReadableError', 'OverconstrainedError', 'stale-device']) {
  test(`reports ${kind} visibly at both ends`, () => {
    assert.deepEqual(judgeMediaFault(kind, { injected: kind, guestNotice: true, hostNotice: true }), []);
    assert.deepEqual(judgeMediaFault(kind, { injected: kind, guestNotice: true }), ['no-host-notice']);
    assert.deepEqual(judgeMediaFault(kind, { injected: kind, hostNotice: true }), ['no-guest-notice']);
  });
}

test('restricts local alerts to repeated bad intervals and resets at guest departure', () => {
  const guest = (t, clockMs, bufMs) => ({ t, slot: 1, e: 'guest', clockMs, audio: [{ mid: 'a', bufMs, concealPct: 0 }] });
  const healthyCamera = { t: 0, slot: 1, e: 'peer-stats', rx: [{ fps: 25 }] };
  const brokenCamera = t => ({ t, slot: 1, e: 'peer-stats', rx: [{ fps: 1 }] });
  const result = inspectSession([healthyCamera, guest(0, 0, 30), guest(1000, 0, 800),
    guest(2000, 0, 800), guest(3000, -250, 800), guest(4000, -300, 800),
    brokenCamera(4000), brokenCamera(5500), brokenCamera(7000),
    { t: 7500, slot: 1, e: 'peer-source', what: 'mikrofon', state: 'unavailable' },
    { t: 8000, slot: 1, e: 'guest-left' }, { t: 9000, slot: 1, e: 'peer-stats', rx: [] },
    { t: 10500, slot: 1, e: 'peer-stats', rx: [] }, { t: 12000, slot: 1, e: 'peer-stats', rx: [] }]);
  assert.deepEqual(result.map(alert => alert.code), [
    'guest-buffer', 'guest-clock-stall', 'host-camera-stalled', 'guest-mic-unavailable',
  ]);
});


test('detects an admitted guest with no expected media from the first samples', () => {
  const rows = Array.from({ length: 10 }, (_, i) => [
    { t: i * 1000, peers: [{ slot: 1, state: 'connected', rx: [] }] },
    { t: i * 1000, slot: 1, e: 'peer-stats', rx: [] },
  ]).flat();
  assert.deepEqual(inspectSession(rows, { expectMic: true, expectCamera: true }).map(x => x.code),
    ['no-guest-audio-packets', 'host-camera-stalled']);
  assert.deepEqual(inspectSession(rows), []);
});

test('Safari recovery gate rejects the old second-fault cooldown with a known good 44.1 kHz input', () => {
  const host = healthy().rows;
  const guest = structuredClone(host);
  const event = time => ({ ended: 1, generation: time === 20_000 ? 1 : 2, guestMs: time, hostMs: time });
  for (const row of guest) {
    row.captureGeneration = row.ms < 22_000 ? 1 : row.ms < 42_000 ? 2 : 3;
    row.liveCaptureTracks = 1;
  }
  assert.deepEqual(judgeSafariRecovery([host, guest], [event(20_000), event(40_000)]), []);
  for (const row of guest) if (row.ms >= 42_000 && row.ms < 50_000) {
    row.liveCaptureTracks = 0;
    row.captureGeneration = 2;
  }
  for (const row of host) if (row.ms >= 40_000 && row.ms < 50_000) row.audio[0].db = -150;
  assert.deepEqual(judgeSafariRecovery([host, guest], [event(20_000), event(40_000)]),
    ['mic-drop-2:device-did-not-reopen', 'mic-drop-2:tone-did-not-return']);
});
