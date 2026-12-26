import test from 'node:test';
import assert from 'node:assert/strict';
import { gradeDownload, gradeIncident, gradeMobile, gradeSharedMobileLesson, sameBuild } from '../lesson-release-gate.mjs';

import { sanitizeMobileWindow } from '../record-mobile-lesson.mjs';

const build = 'abcdef123456';
const digest = '2'.repeat(64);

test('rejects empty or unrelated candidate evidence', () => {
  assert.equal(sameBuild(build, '0123456789'), false);
  assert.equal(sameBuild(build, 'abcdef1'), true);
  assert.equal(sameBuild(build, ''), false);
  assert.deepEqual(gradeMobile(null, build, 'ios'), ['missing-or-wrong-package']);
  assert.deepEqual(gradeDownload({ build: 'abcdef1' }, build), ['safari', 'chrome']);
  assert.deepEqual(gradeIncident({ build, profile: 'sequence', cases: [] }, build, 'sequence'), ['missing-case']);
});

test('download gate requires click, downloaded bytes, installation and room join in both browsers', () => {
  const valid = { clicked: true, downloaded: true, installed: true, joined: true, fileSha256: digest };
  const attempts = ['safari', 'chrome'].map(browser => ({ ...valid, browser }));
  assert.deepEqual(gradeDownload({ build, attempts }, build), []);
  assert.deepEqual(gradeDownload({ build, attempts }, build, digest), []);
  assert.deepEqual(gradeDownload({ build, attempts }, build, '0'.repeat(64)), ['wrong-download-package']);
  for (const step of ['clicked', 'downloaded', 'installed', 'joined', 'fileSha256']) {
    assert.deepEqual(gradeDownload({ build, attempts: [attempts[0], { ...attempts[1], [step]: undefined }] }, build), ['chrome']);
  }
  assert.deepEqual(gradeDownload({ build, attempts: [...attempts, attempts[1]] }, build), ['chrome']);
  assert.deepEqual(gradeDownload({ build, attempts: [attempts[0], { ...attempts[1], fileSha256: '0'.repeat(64) }] }, build),
    ['package-bytes-differ']);
  assert.deepEqual(gradeDownload({ build, attempts: attempts.map(({ fileSha256, ...rest }) => ({
    ...rest, fileSha512: '5'.repeat(128),
  })) }, build), []);
});

const mobileRows = (durationS, hz) => Array.from({ length: durationS + 1 }, (_, second) => ({
  ms: second * 1000,
  inCall: true, fullscreen: second >= 30 && second <= 35, unavailable: false, bufferMs: 40, concealmentPct: 0,
  audio: [{ ms: second * 1000, hz, db: -16, peakDb: -12, gap: 0 }],
  probeClock: { id: 0, rate: 48000, state: 'running', time: second },
  appClock: { id: 0, rate: 48000, state: 'running', time: second },
  video: { width: 640, height: 480, frames: second * 25, motion: second * 5 },
}));

test('the stressed browser gate requires audio render-thread coverage in each direction', () => {
  const rows = [mobileRows(120, 660), mobileRows(120, 440)].map(direction =>
    direction.map(row => ({ ...row, audioWorklet: true })));
  const report = { build, profile: 'stress', cases: [{ id: 'slow-cpu-and-weak-network', rows }] };
  assert.deepEqual(gradeIncident(report, build, 'stress'), []);
  rows[1][10].audioWorklet = false;
  assert.deepEqual(gradeIncident(report, build, 'stress'), ['slow-cpu-and-weak-network:audio-worklet-coverage']);
});

test('the unthrottled rejoin gate requires moving pixels on all three original calls', () => {
  const cases = [1, 2, 3].map(attempt => ({
    id: `video-rejoin-${attempt}`, rows: [mobileRows(20, 660), mobileRows(20, 440)].map(direction =>
      direction.map(row => ({ ...row, audioWorklet: true }))),
  }));
  const profile = 'video-rejoins-control';
  const report = { build, profile, cases };
  assert.deepEqual(gradeIncident(report, build, profile), []);
  cases[2].rows[0].forEach(row => { row.video = null; row.inboundVideo = { decoded: 25 }; });
  cases[2].secondPlayer = { rendered: true };
  assert.deepEqual(gradeIncident(report, build, profile), ['video-rejoin-3:video-coverage']);
  cases.pop();
  assert.deepEqual(gradeIncident(report, build, profile), ['missing-case']);
});

for (const [platform, runtime] of [['ios', 'simulator'], ['android', 'emulator']]) {
  test(`${platform} gate rejects short calls, dropped media, missing gestures and browser substitutes`, () => {
    const report = { build, platform, runtime, applicationId: 'com.paparafa.connect', packageSha256: digest,
      touch: { enteredFullscreen: true, exitedFullscreen: true, appAliveAfterFullscreen: true, verifiedScreenshots: true },
      hostToGuest: mobileRows(2700, 440), guestToHost: mobileRows(2700, 660) };
    assert.deepEqual(gradeMobile(report, build, platform), []);
    assert.deepEqual(gradeMobile(report, build, platform, '0'.repeat(64)), ['wrong-mobile-package']);
    assert.deepEqual(gradeMobile({ ...report, runtime: 'browser' }, build, platform), ['missing-or-wrong-package']);
    assert.ok(gradeMobile({ ...report, touch: {} }, build, platform).includes('fullscreen'));
    const inlineOnly = report.hostToGuest.map(row => ({ ...row, fullscreen: false }));
    assert.ok(gradeMobile({ ...report, hostToGuest: inlineOnly }, build, platform).includes('fullscreen'));
    assert.ok(gradeMobile({ ...report, guestToHost: report.guestToHost.slice(0, -1) }, build, platform).includes('guestToHost:duration'));
    for (const row of report.hostToGuest.slice(1990, 1996)) row.video = null;
    assert.ok(gradeMobile(report, build, platform).includes('hostToGuest:video-coverage'));
  });
}

test('both mobile apps must be in the same 45-minute lesson at the same time', () => {
  const ios = { lessonId: '1'.repeat(32), startedAtMs: 30_000, endedAtMs: 2_730_000 };
  assert.deepEqual(gradeSharedMobileLesson(ios, { ...ios }), []);
  assert.deepEqual(gradeSharedMobileLesson(ios, { ...ios, endedAtMs: 2_729_999 }), ['shared-mobile-call-under-45-minutes']);
  assert.deepEqual(gradeSharedMobileLesson(ios, { ...ios, lessonId: '2'.repeat(32) }), ['missing-shared-mobile-call']);
  assert.deepEqual(gradeSharedMobileLesson(ios, { ...ios, startedAtMs: 2_730_000, endedAtMs: 5_430_000 }),
    ['shared-mobile-call-under-45-minutes']);
});

test('mobile proof strips private metadata and retains quantitative evidence', () => {
  const sample = mobileRows(1, 660)[1];
  sample.room = 'not for the evidence';
  sample.video.deviceName = 'not for the evidence';
  sample.audio[0].log = 'not for the evidence';
  const proof = sanitizeMobileWindow(sample);
  assert.equal(JSON.stringify(proof).includes('not for the evidence'), false);
  assert.equal(proof.audio[0].hz, 660);
  assert.equal(proof.video.frames, 25);
});
