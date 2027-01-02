import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import vm from "node:vm";
import { evaluateSoakReport } from "./evaluate.mjs";

const RATE = 48000;
const probe = await readFile(new URL("./probe.js", import.meta.url), "utf8");
// The probe's own measurement, cut out of the page script.
const part = probe.slice(probe.indexOf("const HANN_CACHE"), probe.indexOf("// ---- Optional RTP remote audio monitor"));
const measure = vm.runInNewContext(`${part}; measureSingleBand`, { Map, Math, Float32Array, Number });

const signal = (lines) => Float32Array.from({ length: 4096 }, (_, i) => lines.reduce((sum, [hz, amp], n) => sum + amp * Math.sin((2 * Math.PI * hz * i) / RATE + n * 1.7), 0));
// Recorded lines (Hz, dB) of the received Opus track; a 0.22 tone reads -27 dB on the same scale.
const recorded = (peaks) => signal(peaks.map(([hz, db]) => [hz, 0.22 * 10 ** ((db + 27) / 20)]));
const run53259296281 = recorded([[17800, -32], [4200, -35], [4300, -35], [17900, -35], [100, -37], [13100, -37], [4000, -38], [4100, -38], [650, -45]]);
const run53256032351 = recorded([[100, -28], [200, -33], [500, -36], [600, -36], [700, -38], [650, -40], [1300, -41], [1400, -41]]);

const codes = (timeBuf, hz) => {
  const rows = Array.from({ length: 99 }, (_, i) => ({ tMs: i * 2000, inCall: true, audio: measure(timeBuf, RATE, hz) }));
  return audioCodes(rows, hz === 440 ? "hostToIos" : "iosToHost");
};
const audioCodes = (rows, direction = "iosToHost") => evaluateSoakReport({ directions: { [direction]: rows } }, { gate: "diagnostic" }).failures.filter((f) => f.startsWith(`${direction}:audio-noise`) || f.startsWith(`${direction}:audio-pitch`));

test("broadband noise from the recorded runs is reported as noise, not as a wrong pitch", () => {
  assert.deepEqual(codes(run53259296281, 660), ["iosToHost:audio-noise"]);
  assert.deepEqual(codes(run53256032351, 660), ["iosToHost:audio-noise"]);
});

test("a clean tone that is off pitch stays a pitch failure, inside and outside the searched band", () => {
  for (const hz of [668, 700, 1000, 1234.5]) assert.deepEqual(codes(signal([[hz, 0.22]]), 660), ["iosToHost:audio-pitch-out-of-band"], `${hz} Hz`);
});

test("clean tones pass, alone and mixed with the other participants", () => {
  assert.deepEqual(codes(signal([[660, 0.22]]), 660), []);
  assert.deepEqual(codes(signal([[440, 0.08], [550, 0.22], [660, 0.22]]), 440), []);
});

test("older receipts without the new reading still fail as pitch", () => {
  const rows = Array.from({ length: 99 }, (_, i) => ({ tMs: i * 2000, inCall: true, audio: { rmsDb: -28.87, overallRmsDb: -11.09, peakDb: -2.17, freqHz: 649.25 } }));
  assert.deepEqual(audioCodes(rows), ["iosToHost:audio-pitch-out-of-band"]);
});
