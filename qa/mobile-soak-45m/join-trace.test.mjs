import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import vm from "node:vm";

const read = (name) => readFile(new URL(name, import.meta.url), "utf8");

// The measurement window starts 180 s after the connection. AutoOpus gives HD up after about ten seconds, so the
// HD phase and the moment of the fallback were invisible (run 53181781953).
async function startProbe({ appTone = 0, role = "host", freq = 440, cards = [] } = {}) {
  const timers = [];
  const param = () => ({ value: 0 });
  const node = (extra = {}) => ({ gain: param(), frequency: param(), connect() {}, start() {}, ...extra });
  class AudioNode { connect() {} }
  class AudioContext {
    constructor() { this.state = "running"; this.sampleRate = 48000; this.currentTime = 1; this.destination = {}; }
    async resume() {}
    createGain() { return node(); }
    createOscillator() { return node(); }
    createMediaStreamSource() { return node(); }
    createAnalyser() {
      return node({
        fftSize: 4096, frequencyBinCount: 2048,
        getFloatTimeDomainData(buf) { for (let i = 0; i < buf.length; i++) buf[i] = 0.2 * Math.sin((2 * Math.PI * appTone * i) / 48000); },
        getFloatFrequencyData(buf) { buf.fill(-120); buf[Math.round((appTone * 4096) / 48000)] = -20; },
      });
    }
  }
  class NativePC {
    constructor() { this.handlers = {}; this.connectionState = "connected"; }
    addEventListener(name, fn) { this.handlers[name] = fn; }
    createDataChannel(label, options = {}) { return { label, maxPacketLifeTime: options.maxPacketLifeTime ?? null, maxRetransmits: null }; }
    getReceivers() { return this.receivers ?? []; }
    getSenders() { return this.senders ?? []; }
    async getStats() {
      return new Map([
        ["t", { type: "transport", selectedCandidatePairId: "p" }],
        ["p", { type: "candidate-pair", localCandidateId: "l", remoteCandidateId: "r", currentRoundTripTime: 0.297 }],
        ["l", { type: "local-candidate", candidateType: "relay", protocol: "udp", address: "203.0.113.7" }],
        ["r", { type: "remote-candidate", candidateType: "srflx", protocol: "udp", address: "203.0.113.8" }],
      ]);
    }
  }
  const metrics = { dataset: {} };
  const debug = { mode: "lossless", ctx: "running", peers: [] };
  const window = { __mobileSoakCfg: { role, freq, label: "HOST", fault: "none" }, addEventListener() {}, AudioContext, RTCPeerConnection: NativePC, connectAudioDebug: () => debug };
  const element = () => ({ getContext: () => ({}), style: {}, play: async () => {} });
  const sandbox = vm.createContext({
    window, navigator: { mediaDevices: {} }, AudioNode, AudioContext, MediaStream: class { addTrack() {} }, performance, console,
    document: { createElement: element, querySelectorAll: () => cards, getElementById: () => ({ hidden: false }), querySelector: (q) => (q === "#metrics" ? metrics : null), body: { appendChild() {}, classList: { contains: () => true } } },
    setInterval: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }, clearInterval() {},
  });
  vm.runInContext(await read("./probe.js"), sandbox);
  const tick = async () => { for (const timer of timers.filter((t) => t.ms === 1000)) await timer.fn(); };
  return { window, debug, tick, metrics, AudioNode, AudioContext };
}

test("the trace starts with the call and shows mode, tone, message lifetime and route", async () => {
  const { window, debug, tick, AudioNode, AudioContext } = await startProbe({ appTone: 550 });
  await tick();
  assert.equal(window.__mobileSoak.joinTrace().rows.length, 0, "nothing is recorded before there is a peer");

  const pc = new window.RTCPeerConnection();
  assert.equal(pc.createDataChannel("pcm-v3", { ordered: false, maxPacketLifeTime: 60 }).label, "pcm-v3");
  pc.handlers.datachannel({ channel: { label: "pcm-v3", maxPacketLifeTime: 250, maxRetransmits: null } });
  const ctx = new AudioContext();
  const player = Object.assign(new AudioNode(), { context: ctx });
  player.connect(ctx.destination);
  await tick();
  debug.mode = "opus";
  await tick();

  const { rows } = window.__mobileSoak.joinTrace();
  assert.deepEqual([...rows.map((row) => row.appAudio.mode)], ["lossless", "opus"]);
  assert.ok(rows[0].atMs > 1e12, "absolute time, so that the three machines can be compared");
  assert.ok(Math.abs(rows[0].app[0].tones["550"].freqHz - 550) < 1);
  assert.deepEqual([...rows[0].peers[0].channels.map((c) => c.maxPacketLifeTime)], [60, 250]);
  assert.deepEqual({ ...rows[0].peers[0].route }, { local: "relay", remote: "srflx", protocol: "udp", rttMs: 297 });
  assert.ok(!JSON.stringify(rows).includes("203.0.113"), "no addresses in the artifact");
});

test("the trace shows recorded sound that was thrown away before sending", async () => {
  const { window, tick, metrics } = await startProbe();
  new window.RTCPeerConnection();
  await tick();
  metrics.dataset.captureSnapshot = JSON.stringify({ expiredPackets: 433, expiredMs: 4330, rawMaxDelay: 212.5, late: 9, events: [{ source: "secret" }] });
  await tick();
  const { rows } = window.__mobileSoak.joinTrace();
  assert.equal(rows[0].capture, null);
  assert.deepEqual({ ...rows[1].capture }, { expiredPackets: 433, expiredMs: 4330, rawMaxDelay: 212.5, late: 9 });
});

test("the WebKit sender trace identifies the RTP track and measures its own tone band", async () => {
  const { window, tick } = await startProbe({ role: "ios", freq: 660, appTone: 700 });
  const pc = new window.RTCPeerConnection();
  pc.senders = [{ track: { kind: "audio", id: "processed-track", getSettings: () => ({ sampleRate: 44100 }) } }];
  await tick();
  const [out] = window.__mobileSoak.joinTrace().rows[0].peers[0].rtp;
  assert.equal(out.trackId, "processed-track");
  assert.equal(out.directSynthTrack, false);
  assert.equal(out.trackSampleRate, 44100);
  assert.equal(out.sampleRate, 48000);
  assert.ok(Math.abs(out.tones[660].freqHz - 700) < 1);
  assert.ok(Math.abs(out.tones[660].overallRmsDb - (-17)) < 0.2);
});

// Run 53287274867: the probe skipped the other student, and the empty place was reported as 45 minutes of silence.
for (const named of [true, false]) test(`a student measures the other student (${named ? "with" : "without"} a named picture)`, async () => {
  const video = (id) => ({ kind: "video", id });
  const card = (id, name) => ({ classList: { contains: () => false }, querySelector: (q) => (q === "p" ? { textContent: name } : { srcObject: { getVideoTracks: () => [video(id)] }, videoWidth: 0, getBoundingClientRect: () => ({ width: 320, height: 180 }) }) });
  for (const [role, other, hz] of [["android", "iPhoneSchueler", 660], ["ios", "AndroidSchueler", 550]]) {
    const cards = [card("v-host", "LehrerHost"), ...(named ? [card("v-guest", other)] : [])];
    const { window, AudioNode, AudioContext } = await startProbe({ role, appTone: hz, cards });
    for (const id of ["v-host", "v-guest"]) new window.RTCPeerConnection().receivers = [{ track: video(id) }];
    const ctx = new AudioContext();
    Object.assign(new AudioNode(), { context: ctx }).connect(ctx.destination);
    const peers = await window.__mobileSoak.sampleAll();
    assert.deepEqual([...peers.map((p) => p.label)], ["LehrerHost", other]);
    assert.equal(peers[1].inCall, true);
    assert.ok(Math.abs(peers[1].audio.freqHz - hz) < 1, "measured at the tone of the other student");
  }
});

test("the teacher without a picture is still found next to the named student", async () => {
  const video = { kind: "video", id: "v-guest" };
  const cards = [{ classList: { contains: () => false }, querySelector: (q) => (q === "p" ? { textContent: "AndroidSchueler" } : { srcObject: { getVideoTracks: () => [video] }, videoWidth: 0, getBoundingClientRect: () => ({ width: 320, height: 180 }) }) }];
  const { window } = await startProbe({ role: "ios", cards });
  new window.RTCPeerConnection();
  new window.RTCPeerConnection().receivers = [{ track: video }];
  assert.deepEqual([...(await window.__mobileSoak.sampleAll()).map((p) => p.label)], ["LehrerHost", "AndroidSchueler"]);
});

test("a lone unnamed connection is not taken for the other student", async () => {
  const { window } = await startProbe({ role: "ios" });
  new window.RTCPeerConnection();
  assert.deepEqual([...(await window.__mobileSoak.sampleAll()).map((p) => p.label)], [null]);
});

test("the trace is bounded", async () => {
  const { window, tick } = await startProbe();
  new window.RTCPeerConnection();
  for (let i = 0; i < 400; i++) await tick();
  assert.equal(window.__mobileSoak.joinTrace().rows.length, 300);
});

test("each of the three machines stores its trace in its part file", async () => {
  const runner = await read("./run-soak.mjs");
  assert.equal(runner.match(/^ {6,8}joinTrace: await readJoinTrace\((?:hostPage|iosPage|androidPage)\),$/gm)?.length, 3);
});
