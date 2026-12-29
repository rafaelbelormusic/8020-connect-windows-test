import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mobileLessonPlan } from '../record-mobile-lesson.mjs';

const build = '1234567890abcdef';
const app = (runtime, port, hostPeer) => ({
  runtime, build, installedApplicationId: 'com.paparafa.connect',
  inspector: `ws://127.0.0.1:${port}/devtools/page/private-fixture`,
  hostPeer, guestPeer: 0, packageArchive: '/private/package', touchReceipt: '/private/touch.json',
});
const config = () => ({
  build, serviceOrigin: 'https://qa.example.invalid', hostInspector: 'ws://127.0.0.1:1/private',
  ios: app('simulator', 2, 0), android: app('emulator', 3, 1),
});

function dryRun(change = () => {}) {
  const dir = mkdtempSync(join(tmpdir(), 'mobile-lesson-config-'));
  try {
    const file = join(dir, 'config.json');
    const data = config();
    change(data);
    writeFileSync(file, JSON.stringify(data));
    return spawnSync(process.execPath, ['record-mobile-lesson.mjs', file, '--dry-run'], {
      encoding: 'utf8', timeout: 10000,
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('dry run validates a 45-minute plan without using inspectors or private files', () => {
  const result = dryRun();
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    durationMs: 2_700_000, platforms: ['ios', 'android'], directions: 4, sampleIntervalMs: 1500,
  });
});

test('dry run rejects invalid task wiring before opening anything', () => {
  for (const [change, message] of [
    [c => { delete c.ios; }, /ios: missing/],
    [c => { c.android.build = 'a'.repeat(12); }, /android: expected candidate/],
    [c => { c.android.hostPeer = c.ios.hostPeer; }, /distinct device connections/],
    [c => { c.ios.inspector = 'ws://outside.invalid/private'; }, /loopback inspector/],
    [c => { c.ios.inspector = c.hostInspector; }, /distinct inspector endpoints/],
    [c => { c.ios.guestPeer = -1; }, /ios: invalid guestPeer/],
    [c => { delete c.android.touchReceipt; }, /android: missing touchReceipt/],
  ]) {
    const data = config();
    change(data);
    assert.throws(() => mobileLessonPlan(data), error =>
      message.test(error.message) && !/private|outside\.invalid/.test(error.message));
  }
});
