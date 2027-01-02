import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import vm from "node:vm";
import { evaluateSoakReport } from "./evaluate.mjs";
import { measureSettledTile } from "./tile-baseline.mjs";

const codes = (sources) => evaluateSoakReport({ sources }, { gate: "diagnostic" }).failures.filter((f) => f.includes("test-source"));
const source = (clockState, clockSec) => ({ clockState, clockSec, tracks: [] });

test("a stopped test source is reported as its own failure, whatever arrives at the receiver", () => {
  assert.deepEqual(codes({ "ios-profile": [source("running", 1), source("running", 3)] }), []);
  // Run 53181781953: suspended, clock 0 -> 0 throughout.
  assert.deepEqual(codes({ "ios-profile": [source("suspended", 0), source("suspended", 0)] }), ["ios-profile:test-source-not-running:2/2"]);
  // "running" with a standing clock is not running either.
  assert.deepEqual(codes({ host: [source("running", 5), source("running", 5)] }), ["host:test-source-not-running:1/2"]);
  assert.deepEqual(codes({ android: [] }), ["android:test-source-unmeasured"]);
});

// Runs 53169012711, 52860063822 and 53181781953: third tile present but without a picture -> 382x193, later 370x187.
function fakeCall({ pictureAfterMs }) {
  const t0 = Date.now();
  const decoded = () => Date.now() - t0 >= pictureAfterMs;
  const card = (late) => ({ querySelector: () => (late && !decoded() ? { videoWidth: 0, readyState: 0 } : { videoWidth: 320, readyState: 4 }) });
  const document = { querySelectorAll: () => [card(false), card(true), card(false)] };
  return {
    video: { boundingBox: async () => (decoded() ? { width: 370, height: 187 } : { width: 382, height: 193 }) },
    page: {
      async waitForFunction(fn, arg, { timeout }) {
        const run = vm.runInNewContext(`(${fn})`, { document });
        for (const end = Date.now() + timeout; Date.now() < end; await new Promise((r) => setTimeout(r, 10))) if (run(arg)) return;
        throw new Error("Timeout");
      },
    },
  };
}

test("the size before fullscreen is measured only after every tile shows a picture", async () => {
  const call = fakeCall({ pictureAfterMs: 300 });
  const { box, tilesReady } = await measureSettledTile(call.page, call.video, { timeoutMs: 2000, settleMs: 20 });
  assert.deepEqual([box.width, box.height, tilesReady], [370, 187, true]);
});

test("a picture that never arrives is reported and fails the fullscreen receipt", async () => {
  const call = fakeCall({ pictureAfterMs: Infinity });
  const { tilesReady } = await measureSettledTile(call.page, call.video, { timeoutMs: 100, settleMs: 20 });
  assert.equal(tilesReady, false);
  const touch = {
    enteredFullscreen: true, exitedFullscreen: true, appAliveAfterFullscreen: true, closeVisibleDuring: true, closeVisibleAfter: false,
    fullscreenWidthBefore: 370, fullscreenHeightBefore: 187, fullscreenWidthDuring: 390, fullscreenHeightDuring: 844,
    fullscreenWidthAfter: 370, fullscreenHeightAfter: 187, fullscreenScreenshots: ["a.png", "b.png", "c.png"],
  };
  const red = (extra) => evaluateSoakReport({ platforms: { ios: { platform: "ios", runtime: "engine-simulation", touch: { ...touch, ...extra } } } }, { gate: "diagnostic" })
    .failures.includes("ios:touch-fullscreen-unverified");
  assert.equal(red({ tilesReadyBefore: true }), false);
  assert.equal(red({ tilesReadyBefore: false }), true);
});

test("the probe restarts its own suspended microphone source and keeps its frequency", async () => {
  const probe = await readFile(new URL("./probe.js", import.meta.url), "utf8");
  const node = () => ({ gain: {}, frequency: {}, connect() {}, start() {}, getFloatTimeDomainData() {}, stream: { getAudioTracks: () => [{ readyState: "live", enabled: true, stop() {} }] } });
  let ctx;
  class AudioNode { connect() {} }
  class AudioContext {
    constructor() { ctx = this; this.state = "suspended"; this.sampleRate = 48000; this.currentTime = 0; this.resumes = 0; }
    // The first request is lost, as in the failed run; a later one succeeds.
    async resume() { if (++this.resumes > 1) this.state = "running"; }
    addEventListener() {}
    createOscillator() { return node(); } createGain() { return node(); } createAnalyser() { return node(); } createMediaStreamDestination() { return node(); }
  }
  class Empty { addEventListener() {} }
  const window = { __mobileSoakCfg: { role: "ios", freq: 660, label: "IPHONE", fault: "none" }, addEventListener() {}, AudioContext, RTCPeerConnection: Empty };
  const navigator = { mediaDevices: {} };
  class MediaStream { addTrack() {} }
  const sandbox = vm.createContext({ window, navigator, AudioNode, AudioContext, MediaStream, RTCPeerConnection: Empty, document: { createElement: () => ({ getContext: () => ({}) }), addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] },
    performance, setInterval: () => 0, clearInterval() {}, setTimeout: () => 0, requestAnimationFrame: () => 0, HTMLMediaElement: Empty, HTMLVideoElement: Empty, console });
  sandbox.globalThis = sandbox;
  vm.runInContext(probe, sandbox);
  await navigator.mediaDevices.getUserMedia({ audio: true });
  assert.equal(ctx.state, "suspended");
  window.__mobileSoak.sampleSource();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(ctx.state, "running");
  const before = ctx.resumes;
  window.__mobileSoak.sampleSource();
  assert.equal(ctx.resumes, before, "a running source is left alone");
});
