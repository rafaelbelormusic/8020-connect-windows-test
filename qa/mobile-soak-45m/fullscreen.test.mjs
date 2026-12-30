import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { evaluateSoakReport } from './evaluate.mjs';

const touch = {
  enteredFullscreen: true,
  exitedFullscreen: true,
  appAliveAfterFullscreen: true,
  closeVisibleDuring: true,
  closeVisibleAfter: false,
  fullscreenWidthBefore: 370,
  fullscreenHeightBefore: 187,
  fullscreenWidthDuring: 390,
  fullscreenHeightDuring: 844,
  fullscreenWidthAfter: 370,
  fullscreenHeightAfter: 187,
  fullscreenScreenshots: ['ios-before-fullscreen.png', 'ios-fullscreen.png', 'ios-after-fullscreen.png'],
};

function hasBrowserFullscreenEvidence(touch) {
  const ios = { platform: 'ios', runtime: 'engine-simulation', touch };
  const result = evaluateSoakReport({ platforms: { ios } }, { gate: 'diagnostic' });
  return !result.failures.includes('ios:touch-fullscreen-unverified');
}

test('browser fullscreen requires growth, a working close control and return to the original layout', () => {
  assert.equal(hasBrowserFullscreenEvidence({ ...touch, verifiedScreenshots: false }), true);
  for (const invalid of [
    { fullscreenWidthBefore: 0 },
    { fullscreenWidthDuring: 370, fullscreenHeightDuring: 187 },
    { fullscreenWidthAfter: 390, fullscreenHeightAfter: 844 },
    { closeVisibleDuring: false },
    { closeVisibleAfter: true },
    { appAliveAfterFullscreen: false },
    { fullscreenScreenshots: ['ios-fullscreen.png'] },
  ]) {
    assert.equal(hasBrowserFullscreenEvidence({ ...touch, ...invalid, verifiedScreenshots: true }), false);
  }
});
