import test from 'node:test';
import assert from 'node:assert/strict';
import { gradeClassroom } from '../lesson-release-gate.mjs';

const build = 'abcdef123456';
function receipt() {
  const browsers = { host: 'mac-app', linux: 'firefox', windows: 'chrome', mac: 'safari', android: 'android' };
  const guests = Object.keys(browsers).slice(1);
  return {
    build, bestanden: true,
    teilnehmer: Object.fromEntries(Object.entries(browsers).map(([role, browser]) =>
      [role, { browser, ende: 'ok' }])),
    checks: [
      ...['Warteraum', 'Ton', 'Tonhöhe', 'Latenz', 'Audiotakt', 'Echo', 'Video'].map(gruppe => ({ gruppe, ok: true })),
      { gruppe: 'Freigabe', was: 'Gastgeber teilt den ganzen Bildschirm', ok: true },
      ...guests.map(role => ({ gruppe: 'Freigabe', was: `Gastgeber→${role} Bildschirm`, ok: true })),
      { gruppe: 'Freigabe', was: 'Codec der Freigabe', ok: null, info: true },
    ],
  };
}

test('complete classroom evidence permits informational rows without a verdict', () => {
  assert.deepEqual(gradeClassroom(receipt(), build), []);
});

test('classroom gate rejects substituted browsers and a host that never finished', () => {
  const report = receipt();
  report.teilnehmer.mac.browser = 'webkit';
  report.teilnehmer.host.ende = 'error';
  assert.deepEqual(gradeClassroom(report, build), ['participant:host', 'participant:mac']);
});

test('a green summary cannot mask missing phases, missing screen share, or failed measurements', () => {
  const report = receipt();
  report.checks.find(row => row.gruppe === 'Echo').ok = null;
  report.checks = report.checks.filter(row => row.gruppe !== 'Audiotakt' && row.was !== 'Gastgeber→android Bildschirm');
  report.checks.push({ gruppe: 'Video', ok: false, info: true });
  assert.deepEqual(gradeClassroom(report, build), [
    'failed-or-unrated-check', 'missing-phase:Audiotakt', 'screen-share:android',
  ]);
});
