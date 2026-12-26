import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';

export const lessonLimits = Object.freeze({
  safariDurationMs: 120_000,
  shortDurationMs: 20_000,
  mobileDurationMs: 2_700_000,
  maxObservationGapMs: 3_000,
  maxSilentMs: 2_000,
  maxBufferMs: 500,
  p95BufferMs: 250,
  maxConcealmentPct: 5,
  p95ConcealmentPct: 1,
  maxClockDriftPct: 0.3,
  maxFiveSecondClockDriftPct: 1,
  minLevelDb: -50,
  maxPeakDb: -0.1,
  pitchToleranceCents: 10,
  minPitchFraction: 0.9,
  minFps: 10,
  minWeakFps: 2,
});

const L = lessonLimits;
const number = Number.isFinite;
const p95 = values => [...values].sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1];

export function judgeLessonWindow(observation) {
  const { rows, durationMs, expectedHz, sampleRate, weak, minFps = weak ? L.minWeakFps : L.minFps } = observation;
  const failures = new Set();
  const fail = code => failures.add(code);
  if (!Array.isArray(rows) || rows.length < 2 || !rows.every(row => number(row.ms))) return ['coverage'];
  if (!number(durationMs) || rows.at(-1).ms - rows[0].ms < durationMs) fail('duration');
  if (rows.some((row, i) => i && (row.ms <= rows[i - 1].ms || row.ms - rows[i - 1].ms > L.maxObservationGapMs))) fail('coverage');
  if (rows.some(row => row.inCall !== true)) fail('left-room');
  if (rows.some(row => row.unavailable === true) || observation.unavailableEvents > 0) fail('source-unavailable');
  if (rows.some(row => typeof row.unavailable !== 'boolean')) fail('source-coverage');

  const audio = rows.flatMap(row => Array.isArray(row.audio) ? row.audio : []).sort((a, b) => a.ms - b.ms);
  const buffer = rows.map(row => row.bufferMs).filter(number);
  const concealment = rows.map(row => row.concealmentPct).filter(number);
  const statsMinimum = Math.ceil((rows.length - 1) * 0.9);
  if (buffer.length < statsMinimum) fail('buffer-coverage');
  if (buffer.some(v => v > L.maxBufferMs) || p95(buffer) > L.p95BufferMs) fail('buffer');
  if (concealment.length < statsMinimum) fail('concealment-coverage');
  if (concealment.some(v => v > L.maxConcealmentPct) || p95(concealment) > L.p95ConcealmentPct) fail('concealment');

  if (!number(expectedHz) || expectedHz <= 0 || !audio.every(row => number(row.ms))
      || audio.length < Math.floor(durationMs / 1000) - 2
      || audio[0]?.ms - rows[0].ms > L.maxObservationGapMs
      || rows.at(-1).ms - audio.at(-1)?.ms > L.maxObservationGapMs
      || audio.some((row, i) => i && (row.ms <= audio[i - 1].ms || row.ms - audio[i - 1].ms > L.maxObservationGapMs))) fail('audio-coverage');
  if (audio.some(row => !number(row.db) || !number(row.peakDb) || row.peakDb >= L.maxPeakDb)) fail('level');
  let lastAudible = rows[0].ms;
  let pitched = 0;
  let jumps = 0;
  for (const row of audio) {
    if (row.ms - lastAudible > L.maxSilentMs + 200) fail('audio-missing');
    if (row.db >= L.minLevelDb) lastAudible = row.ms;
    if (number(row.hz) && Math.abs(1200 * Math.log2(row.hz / expectedHz)) <= L.pitchToleranceCents && !row.gap) pitched++;
    jumps += row.jumps || 0;
  }
  if (rows.at(-1).ms - lastAudible > L.maxSilentMs + 200) fail('audio-missing');
  if (!audio.length || pitched / audio.length < L.minPitchFraction) fail('pitch');
  if (jumps > Math.max(2, Math.floor(audio.length / 30))) fail('discontinuity');

  function clock(which, rate) {
    const first = rows[0][which];
    if (!first || !number(first.time) || first.state !== 'running' ||
        rows.some(r => !r[which] || !number(r[which].time) || r[which].id !== first.id ||
          r[which].state !== 'running' || (rate && r[which].rate !== rate))) {
      fail(`${which}-coverage`);
      return;
    }
    const skew = (a, b) => Math.abs((b[which].time - a[which].time) * 1000 / (b.ms - a.ms) - 1) * 100;
    if (skew(rows[0], rows.at(-1)) > L.maxClockDriftPct) fail(`${which}-drift`);
    let start = rows[0];
    for (const row of rows.slice(1)) {
      if (row.ms - start.ms < 5000) continue;
      if (skew(start, row) > L.maxFiveSecondClockDriftPct) fail(`${which}-stall`);
      start = row;
    }
  }
  clock('probeClock', sampleRate);
  clock('appClock', sampleRate);

  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1].video;
    const b = rows[i].video;
    if (!a || !b || !number(a.frames) || !number(b.frames) || !number(a.motion) || !number(b.motion)) {
      fail('video-coverage');
      continue;
    }
    if (!b.width || !b.height || b.motion <= a.motion || b.frames <= a.frames) fail('video-missing-or-frozen');
    if ((b.frames - a.frames) * 1000 / (rows[i].ms - rows[i - 1].ms) < minFps) fail('video-fps');
  }
  return [...failures];
}

export function judgeResolutionSwitch(rows, switchAtMs, low = [640, 480], high = [1280, 960]) {
  const matches = (r, [w, h]) => r.video?.width === w && r.video?.height === h;
  const before = rows.filter(r => r.ms < switchAtMs);
  const after = rows.filter(r => r.ms >= switchAtMs);
  const stable = (samples, dimension) => samples.length >= 5 && samples.every(r => matches(r, dimension));
  return stable(before.slice(-5), low) && stable(after.slice(-5), high);
}

export function judgeSafariRecovery(rows, injections) {
  const failures = [];
  if (!Array.isArray(rows) || rows.length !== 2 || rows.some(dir => !Array.isArray(dir) ||
      dir.length < 2 || dir.at(-1).ms - dir[0].ms < lessonLimits.safariDurationMs ||
      dir.some((row, i) => row.inCall !== true || (i && row.ms - dir[i - 1].ms > lessonLimits.maxObservationGapMs)))) {
    return ['recovery-observation-coverage'];
  }
  const [host, guest] = rows;
  if (guest.some(row => row.probeClock?.rate !== 44_100 || row.appClock?.rate !== 44_100)) failures.push('recovery-not-44100');
  if (!Array.isArray(injections) || injections.length !== 2) return [...failures, 'recovery-injections-missing'];
  const hostAudio = host.flatMap(row => row.audio ?? []);
  const audible = row => row.db >= L.minLevelDb && Number.isFinite(row.hz) &&
    Math.abs(1200 * Math.log2(row.hz / 660)) <= L.pitchToleranceCents;
  for (const [i, event] of injections.entries()) {
    const label = `mic-drop-${i + 1}`;
    const offset = event.guestMs - guest[0].ms;
    if (event.ended < 1 || !Number.isInteger(event.generation) || offset < (i + 1) * 20_000 ||
       offset > (i + 1) * 20_000 + L.maxObservationGapMs) {
      failures.push(label + ':fault-not-injected');
      continue;
    }
    if (!hostAudio.some(row => row.ms >= event.hostMs - 4000 && row.ms < event.hostMs && audible(row))) {
      failures.push(label + ':missing-healthy-input-before-fault');
    }
    const restored = guest.some(row => row.ms > event.guestMs && row.ms <= event.guestMs + 7000 &&
      row.captureGeneration > event.generation && row.liveCaptureTracks > 0);
    const heard = hostAudio.filter(row => row.ms > event.hostMs + 1000 && row.ms <= event.hostMs + 9000 && audible(row));
    if (!restored) failures.push(label + ':device-did-not-reopen');
    if (heard.length < 2 || !restored) failures.push(label + ':tone-did-not-return');
  }
  return failures;
}

export function judgeMediaFault(expected, evidence) {
  const failures = [];
  if (!evidence || evidence.injected !== expected) failures.push('fault-not-injected');
  if (evidence?.guestNotice !== true) failures.push('no-guest-notice');
  if (evidence?.hostNotice !== true) failures.push('no-host-notice');
  return failures;
}

// Local log analysis uses the same buffer, concealment, frame and clock limits.
// The existing session log cannot establish output pitch/level or visually verify a frame.
export function createSessionWatch({ expectCamera = false, expectMic = false, emit = () => {} } = {}) {
  const active = new Map();
  const runs = new Map();
  const ended = new Set();
  const health = { guestSamples: 0, hostSamples: 0, cameraSamples: 0 };
  const publish = (row, state, code) => emit({ slot: row.slot, offsetMs: row.t - state.since, code });
  const episode = (key, bad, row, state, code, { gap = 9000, minimum = 3000 } = {}) => {
    if (!bad) {
      runs.delete(key);
      return;
    }
    let run = runs.get(key);
    if (!run || row.t - run.last > gap || row.t < run.last) {
      run = { start: row.t, last: row.t, alerted: false };
      runs.set(key, run);
    }
    run.last = row.t;
    if (!run.alerted && row.t - run.start >= minimum) {
      run.alerted = true;
      publish(row, state, code);
    }
  };
  function sample(row) {
    if (!number(row.t) || !Number.isInteger(row.slot)) return;
    if (row.e === 'guest-left') {
      active.delete(row.slot);
      ended.add(row.slot);
      for (const key of runs.keys()) if (key.startsWith(`${row.slot}:`)) runs.delete(key);
      return;
    }
    if (row.e === 'guest-client') ended.delete(row.slot);
    if (ended.has(row.slot)) return;
    if (!active.has(row.slot)) active.set(row.slot, { since: row.t });
    const state = active.get(row.slot);
    const key = `${row.slot}:`;
    if (row.e === 'peer-source' && row.what === 'mikrofon' && row.state === 'unavailable') {
      publish(row, state, 'guest-mic-unavailable');
    }
    if (row.e === 'guest-audio-silent') publish(row, state, 'guest-player-silent');
    if (row.e === 'host-sample') {
      health.hostSamples++;
      if (row.state === 'connected' && Array.isArray(row.rx)) {
        const receiving = row.rx.some(a => a.packets > 0);
        const armed = expectMic && row.t - state.since > 5000;
        episode(key + 'mic', armed && !receiving, row, state, 'no-guest-audio-packets', { gap: 2500 });
      } else {
        runs.delete(key + 'mic');
      }
    }
    if (row.e === 'guest') {
      health.guestSamples++;
      episode(key + 'buffer', row.audio?.some(a => a.bufMs > L.maxBufferMs), row, state, 'guest-buffer');
      episode(key + 'conceal', row.audio?.some(a => a.concealPct > L.maxConcealmentPct), row, state, 'guest-concealment');
      if (number(row.clockMs)) {
        const last = state.clock;
        if (last && row.t - last.t >= 4000) {
          const dt = row.t - last.t;
          // Connect reports (audio milliseconds - wall milliseconds), so a fixed offset is healthy.
          if (dt <= 9000 && Math.abs(row.clockMs - last.clockMs) / dt * 100 > L.maxFiveSecondClockDriftPct) {
            publish(row, state, 'guest-clock-stall');
          }
          state.clock = row;
        } else if (!last) state.clock = row;
      }
    }
    if (row.e === 'peer-stats') {
      health.cameraSamples++;
      const camera = (row.rx ?? []).find(v => number(v.fps));
      if (camera?.fps >= L.minFps) state.cameraObserved = true;
      const armed = state.cameraObserved || expectCamera && row.t - state.since > 5000;
      episode(key + 'fps', armed && (!camera || camera.fps < L.minFps), row, state, 'host-camera-stalled');
    }
  }
  return {
    health,
    ingest(row) {
      sample(row);
      if (!row.e && Array.isArray(row.peers)) {
        for (const peer of row.peers) sample({ ...peer, t: row.t, e: 'host-sample' });
      }
    },
  };
}

export function inspectSession(records, options) {
  const alerts = [];
  const watch = createSessionWatch({ ...options, emit: event => alerts.push(event) });
  for (const record of records) watch.ingest(record);
  return alerts;
}

async function main() {
  const [command, file, flag] = process.argv.slice(2);
  if (!file || !['window', 'session'].includes(command) || (flag && flag !== '--expect-media')) {
    console.error('Usage: node lesson-quality.mjs window <report.json> | session <Verlauf.jsonl|-> [--expect-media]');
    return 2;
  }
  if (command === 'window') {
    let input = '';
    for await (const chunk of createReadStream(file, 'utf8')) input += chunk;
    const failures = judgeLessonWindow(JSON.parse(input));
    console.log(JSON.stringify({ failures }));
    return failures.length ? 1 : 0;
  }
  let alerts = 0;
  const watch = createSessionWatch({
    expectMic: flag === '--expect-media', expectCamera: flag === '--expect-media',
    emit: alert => { alerts++; console.log(JSON.stringify(alert)); },
  });
  const input = file === '-' ? process.stdin : createReadStream(file, 'utf8');
  for await (const line of createInterface({ input, crlfDelay: Infinity })) {
    if (line.trim()) watch.ingest(JSON.parse(line));
  }
  console.log(JSON.stringify({ alerts, samples: watch.health, coverage: 'telemetry only; no verified sound or image' }));
  return alerts ? 1 : Object.values(watch.health).some(Boolean) ? 0 : 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then(code => { process.exitCode = code; }).catch(() => {
    console.error('Invalid or unreadable local report.');
    process.exitCode = 2;
  });
}
