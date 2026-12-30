import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateClockDrift } from '../clock-precheck.mjs';

test('evaluateClockDrift accepts stable clocks within ±0.3 %', () => {
  const clean = evaluateClockDrift({
    perfStartMs: 1000,
    perfEndMs: 11000,
    ctxStartSec: 0.5,
    ctxEndSec: 10.5,
    ctxState: 'running',
  });
  assert.equal(clean.ok, true);
  assert.equal(clean.reason, 'ok');
  assert.equal(clean.driftPct, 0);

  const edge = evaluateClockDrift({
    perfStartMs: 1000,
    perfEndMs: 11000,
    ctxStartSec: 0.5,
    ctxEndSec: 10.529,
    ctxState: 'running',
  });
  assert.equal(edge.ok, true);
  assert.equal(edge.driftPct, 0.29);
});

test('evaluateClockDrift rejects drifting VM clocks (e.g. Lauf 8 -1.164 % and -0.31 %)', () => {
  const lauf8 = evaluateClockDrift({
    perfStartMs: 1000,
    perfEndMs: 11000,
    ctxStartSec: 1.0,
    ctxEndSec: 10.8836,
    ctxState: 'running',
  });
  assert.equal(lauf8.ok, false);
  assert.equal(lauf8.reason, 'clock-drift');
  assert.equal(lauf8.driftPct, -1.164);

  const slight = evaluateClockDrift({
    perfStartMs: 1000,
    perfEndMs: 11000,
    ctxStartSec: 1.0,
    ctxEndSec: 10.969,
    ctxState: 'running',
  });
  assert.equal(slight.ok, false);
  assert.equal(slight.reason, 'clock-drift');
  assert.equal(slight.driftPct, -0.31);
});

test('evaluateClockDrift rejects suspended context or too-short measurement window', () => {
  const suspended = evaluateClockDrift({
    perfStartMs: 1000,
    perfEndMs: 11000,
    ctxStartSec: 0,
    ctxEndSec: 0,
    ctxState: 'suspended',
  });
  assert.equal(suspended.ok, false);
  assert.equal(suspended.reason, 'clock-not-running');

  const shortWin = evaluateClockDrift({
    perfStartMs: 1000,
    perfEndMs: 2000,
    ctxStartSec: 0.1,
    ctxEndSec: 1.1,
    ctxState: 'running',
  });
  assert.equal(shortWin.ok, false);
  assert.equal(shortWin.reason, 'invalid-window');
});
