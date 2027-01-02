import { test } from "node:test";
import assert from "node:assert/strict";
import {
  androidSenderIndex, captureBuckets, fullscreenSnapshot, instrumentModule, matchAndroidWindows,
  rtpWindow, teacherCaption,
} from "./diagnostics.mjs";

test("Android snapshot distinguishes the hit and fullscreen button owners", () => {
  function card(id, caption) {
    return {
      id, tagName: "DIV", dataset: { member: id }, hidden: false, className: "video-card",
      closest: () => result[id], querySelector: () => ({ textContent: caption }),
      querySelectorAll: () => [], getAttribute: () => "video-card",
    };
  }
  const result = {};
  result.teacher = card("teacher", "LehrerHost · Kamera");
  result.student = card("student", "AndroidSchueler");
  const button = {
    id: "student-fs", tagName: "BUTTON", disabled: false, getAttribute: () => "icon-control",
    closest: () => result.student, getClientRects: () => [{}],
  };
  const doc = {
    elementFromPoint: (x, y) => x === 20 && y === 12 ? button : null,
    fullscreenElement: result.teacher,
    querySelectorAll: (selector) => selector.startsWith("#videos") ? Object.values(result) : [button],
    defaultView: { getComputedStyle: () => ({ visibility: "visible" }) },
  };
  assert.equal(teacherCaption.test("AndererLehrerHost"), false);
  assert.equal(teacherCaption.test("LehrerHost · Kamera"), true);
  const snapshot = fullscreenSnapshot(doc, { x: 20, y: 12 }, 1000);
  assert.equal(snapshot.atMs, 1000);
  assert.deepEqual(snapshot.teacherTiles.map((tile) => tile.card.member), ["teacher"]);
  assert.equal(snapshot.hit.card.member, "student");
  assert.equal(snapshot.buttons[0].card.member, "student");
  assert.equal(snapshot.fullscreenElement.card.member, "teacher");
});

test("capture buckets preserve accepted, expired and ring drops separately", () => {
  const rows = [];
  const meter = captureBuckets((row) => rows.push(row));
  meter.record("received", 1100, 3);
  meter.record("accepted", 1100);
  for (const age of [95, 81, 130, 102]) {
    meter.record("received", 1200, age - 80);
    meter.record("expired", 1200, age);
  }
  meter.record("ringDropped", 1300, 2);
  meter.flushBefore(1999);
  assert.equal(rows.length, 0);
  meter.flushBefore(2000);
  meter.record("received", 3000, NaN);
  meter.flushBefore(4000);
  assert.deepEqual(rows[0], {
    secondMs: 1000, received: 5, accepted: 1, expired: 4, ringDropped: 2,
    expiredAgeMs: { count: 4, p50: 95, p95: 130, max: 130 },
    handoffMs: { count: 5, p50: 15, p95: 50, max: 50 },
  });
  assert.equal(rows[1].handoffMs.p95, null);
  assert.equal(rows[1].expired, 0);
});

test("Opus decision logs the actual reason before changing policy", async () => {
  const original = `export async function change(peer,targets){
    const run=this.run;this.busy=true;
    for(const id of targets)await this.choose(id);
  }`;
  const events = [];
  globalThis.__soakDiagnostic = { mode: (path, details) => events.push({ path, ...details }) };
  try {
    const { change } = await import(`data:text/javascript,${encodeURIComponent(instrumentModule("auto-opus.js", original))}`);
    await change.call({ choose: (target) => events.push({ target }) },
      { id: "fake-android", reason: "hd-local-overload", rtt: 12 }, ["fake-android"]);
    assert.equal(events[0].path, "auto-opus-decision");
    assert.equal(events[0].reason, "hd-local-overload");
    assert.deepEqual(events[1], { target: "fake-android" });
    assert.throws(() => instrumentModule("auto-opus.js", "/* changed source */"), /Unsupported diagnostic anchor/);
  } finally {
    delete globalThis.__soakDiagnostic;
  }
});

test("receiver RTP windows retain counter deltas and match sender windows by clock and SSRC", () => {
  const previous = {
    ssrc: 7, sampledAtMs: 1000, timestamp: 990, jitterBufferDelay: 1, jitterBufferTargetDelay: 2,
    insertedSamplesForDeceleration: 10, removedSamplesForAcceleration: 50, concealedSamples: 100,
  };
  const current = {
    ssrc: 7, sampledAtMs: 3150, timestamp: 3000, jitterBufferDelay: 2, jitterBufferTargetDelay: 4,
    insertedSamplesForDeceleration: 15, removedSamplesForAcceleration: 52, concealedSamples: 300,
  };
  const receiver = { type: "inbound-rtp", ssrc: 7, ...rtpWindow(previous, current) };
  assert.equal(receiver.gapMs, 2150);
  assert.equal(receiver.statsGapMs, 2010);
  assert.equal(receiver.jitterBufferDelay, 1);
  assert.equal(receiver.jitterBufferTargetDelay, 2);
  assert.equal(receiver.insertedSamplesForDeceleration, 5);
  assert.equal(receiver.removedSamplesForAcceleration, 2);
  assert.equal(receiver.concealedSamples, 200);
  assert.equal(rtpWindow(previous, { ...current, ssrc: 8 }).concealedSamples, null);
  assert.equal(rtpWindow(previous, { ...current, concealedSamples: 0 }).concealedSamples, null);
  const sender = { type: "outbound-rtp", ssrc: 7, fromMs: 4000, toMs: 6000, gapMs: 2000, packetsSent: 99 };
  const index = androidSenderIndex([{
    clock: { offsetMs: -3000, uncertaintyMs: 3 },
    hostToAndroid: { audio: { rtpWindows: [sender, { ...sender, ssrc: 8 }, { ...sender, fromMs: 7000, toMs: 9000 }] } },
  }]);
  const [matched] = matchAndroidWindows({
    clock: { offsetMs: 100, uncertaintyMs: 2 },
    androidToHost: { audio: { rtpWindows: [receiver] } },
  }, index);
  assert.equal(matched.fromMs, 1100);
  assert.equal(matched.toMs, 3250);
  assert.equal(matched.senderWindows.length, 1);
  assert.equal(matched.senderWindows[0].packetsSent, 99);
  assert.equal(matched.senderWindows[0].clockUncertaintyMs, 5);
});
