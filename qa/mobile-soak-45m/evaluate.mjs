import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { SOAK_LIMITS } from "./limits.mjs";

const L = SOAK_LIMITS;
const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const isHexSha = (v) => typeof v === "string" && /^[a-f0-9]{7,40}$/i.test(v);
const isSha256 = (v) => typeof v === "string" && /^[a-f0-9]{64}$/i.test(v);

export function sameBuild(a, b) {
  if (!isHexSha(a) || !isHexSha(b)) return false;
  const la = a.toLowerCase();
  const lb = b.toLowerCase();
  return la.startsWith(lb) || lb.startsWith(la);
}

function quantile(values, q) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * q) - 1));
  return sorted[idx];
}

function centsDiff(actualHz, expectedHz) {
  if (!isNum(actualHz) || actualHz <= 0 || !isNum(expectedHz) || expectedHz <= 0) return Infinity;
  return Math.abs(1200 * Math.log2(actualHz / expectedHz));
}

function evaluateDirection(name, rows, { expectedHz, requiredDurationSec, audioOnly = false }) {
  const failures = [];
  const add = (code) => {
    if (audioOnly && code.startsWith("video-")) return; // still measured and listed in the metrics
    const full = `${name}:${code}`;
    if (!failures.includes(full)) failures.push(full);
  };

  if (!Array.isArray(rows) || rows.length < 2 || !rows.every((r) => r && isNum(r.tMs))) {
    add("missing-samples");
    return { failures, metrics: { samples: Array.isArray(rows) ? rows.length : 0 } };
  }

  const first = rows[0];
  const last = rows[rows.length - 1];
  const durationSec = (last.tMs - first.tMs) / 1000;
  if (durationSec < requiredDurationSec - 2) {
    add(`duration-too-short:${durationSec.toFixed(1)}s<${requiredDurationSec}s`);
  }

  let maxGapMs = 0;
  for (let i = 1; i < rows.length; i++) {
    const gap = rows[i].tMs - rows[i - 1].tMs;
    if (gap <= 0 || gap > L.maxSampleGapMs) add("observation-gap-too-large");
    if (gap > maxGapMs) maxGapMs = gap;
  }

  if (rows.some((r) => r.inCall !== true)) add("left-room");

  const rmsValues = [];
  const peakValues = [];
  const bufferValues = [];
  const concealmentValues = [];
  let silentStartMs = null;
  let maxSilentRunMs = 0;
  let audibleCount = 0;
  let pitchInBandCount = 0;
  let noiseCount = 0;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const audio = row.audio ?? {};
    const rms = audio.rmsDb;
    const peak = audio.peakDb;
    const freq = audio.freqHz;

    if (isNum(rms)) rmsValues.push(rms);
    if (isNum(peak)) {
      peakValues.push(peak);
      if (peak >= L.maxAudioPeakDb) add("audio-clipping");
    }
    if (isNum(audio.bufferMs)) bufferValues.push(audio.bufferMs);
    if (isNum(audio.concealmentPct)) concealmentValues.push(audio.concealmentPct);

    const isAudible = isNum(rms) && rms >= L.minAudioRmsDb;
    const inBand = isAudible && centsDiff(freq, expectedHz) <= L.pitchToleranceCents;
    // Most energy is no participant's tone and no other single clean tone either.
    if (!inBand && audio.overallRmsDb >= L.minAudioRmsDb && audio.noiseShare >= 0.5 && audio.lineShare < 0.8) noiseCount++;
    if (isAudible) {
      audibleCount++;
      silentStartMs = null;
      if (inBand) pitchInBandCount++;
    } else {
      if (silentStartMs === null) silentStartMs = i > 0 ? rows[i - 1].tMs : row.tMs;
      const silentRun = row.tMs - silentStartMs;
      if (silentRun > maxSilentRunMs) maxSilentRunMs = silentRun;
      if (silentRun > L.maxSilentRunMs) add("audio-silent-run");
    }
  }

  const pitchInBandRatio = rows.length ? pitchInBandCount / rows.length : 0;
  if (audibleCount === 0 || pitchInBandRatio < L.minPitchInBandRatio) {
    // Same limit, same failure; only the name says whether a tone is wrong or there is no tone at all.
    add(noiseCount * 2 > rows.length - pitchInBandCount ? "audio-noise" : "audio-pitch-out-of-band");
  }

  const maxBufferMs = bufferValues.length ? Math.max(...bufferValues) : null;
  const p95BufferMs = quantile(bufferValues, 0.95);
  if (isNum(maxBufferMs) && (maxBufferMs > L.maxJitterBufferMs || (isNum(p95BufferMs) && p95BufferMs > L.p95JitterBufferMs))) {
    add("jitter-buffer-high");
  }

  const maxConcealmentPct = concealmentValues.length ? Math.max(...concealmentValues) : null;
  const p95ConcealmentPct = quantile(concealmentValues, 0.95);
  if (
    isNum(maxConcealmentPct) &&
    (maxConcealmentPct > L.maxConcealmentPct || (isNum(p95ConcealmentPct) && p95ConcealmentPct > L.p95ConcealmentPct))
  ) {
    add("concealment-high");
  }

  const clockRows = rows.filter((r) => isNum(r.audio?.clockSec) && r.audio?.clockState === "running");
  let clockDriftPct = null;
  if (clockRows.length >= 2) {
    const c0 = clockRows[0];
    const c1 = clockRows[clockRows.length - 1];
    const sameDomain = isNum(c0.audio?.pagePerfMs) && isNum(c1.audio?.pagePerfMs);
    const wallSec = sameDomain ? (c1.audio.pagePerfMs - c0.audio.pagePerfMs) / 1000 : (c1.tMs - c0.tMs) / 1000;
    if (wallSec >= 5) {
      const audioSec = c1.audio.clockSec - c0.audio.clockSec;
      clockDriftPct = Math.abs(audioSec / wallSec - 1) * 100;
      if (clockDriftPct > L.maxClockDriftPct) add("audio-clock-drift");
    }
  } else if (durationSec >= 10) {
    add("audio-clock-unmeasured");
  }

  let freezeStartMs = null;
  let maxFreezeMs = 0;
  const deltas = [];
  let prevFrames = null;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const video = row.video;
    if (!video || !isNum(video.width) || !isNum(video.height) || video.width < L.minVideoWidth || video.height < L.minVideoHeight) {
      add("video-missing-resolution");
      continue;
    }
    const frames = isNum(video.presentedFrames) ? video.presentedFrames : null;
    const delta = isNum(video.pixelDelta) ? video.pixelDelta : null;
    if (isNum(delta)) deltas.push(delta);

    if (i > 0) {
      const framesMoved = frames !== null && prevFrames !== null && frames > prevFrames;
      const pixelsMoved = delta !== null && delta >= L.minPixelMotionDelta;
      if (!framesMoved && !pixelsMoved) {
        if (freezeStartMs === null) freezeStartMs = rows[i - 1].tMs;
        const freezeMs = row.tMs - freezeStartMs;
        if (freezeMs > maxFreezeMs) maxFreezeMs = freezeMs;
        if (freezeMs > L.maxVideoFreezeMs) add("video-frozen");
      } else {
        freezeStartMs = null;
      }
    }
    if (frames !== null) prevFrames = frames;
  }

  const frameRows = rows.filter((r) => isNum(r.video?.presentedFrames));
  let avgFps = null;
  if (frameRows.length >= 2) {
    const dtSec = (frameRows[frameRows.length - 1].tMs - frameRows[0].tMs) / 1000;
    if (dtSec > 0) {
      avgFps = (frameRows[frameRows.length - 1].video.presentedFrames - frameRows[0].video.presentedFrames) / dtSec;
      if (avgFps < L.minVideoFps) add("video-fps-low");
    }
  } else if (durationSec >= 4) {
    add("video-fps-unmeasured");
  }
  if (deltas.length === 0 && durationSec >= 4) {
    add("video-motion-unmeasured");
  }

  const heapValues = rows.map((r) => r.heapMb).filter(isNum);
  let heapGrowthMb = null;
  if (heapValues.length >= 2) {
    heapGrowthMb = Math.max(...heapValues) - heapValues[0];
    if (heapGrowthMb > L.maxHeapGrowthMb) add("heap-growth-high");
  }

  return {
    failures,
    metrics: {
      samples: rows.length,
      durationSec: Number(durationSec.toFixed(2)),
      maxGapMs: Math.round(maxGapMs),
      minRmsDb: rmsValues.length ? Number(Math.min(...rmsValues).toFixed(2)) : null,
      medianRmsDb: rmsValues.length ? Number(quantile(rmsValues, 0.5).toFixed(2)) : null,
      maxPeakDb: peakValues.length ? Number(Math.max(...peakValues).toFixed(2)) : null,
      maxSilentRunMs: Math.round(maxSilentRunMs),
      pitchInBandPct: Number((pitchInBandRatio * 100).toFixed(1)),
      p95BufferMs: isNum(p95BufferMs) ? Number(p95BufferMs.toFixed(1)) : null,
      maxBufferMs: isNum(maxBufferMs) ? Number(maxBufferMs.toFixed(1)) : null,
      p95ConcealmentPct: isNum(p95ConcealmentPct) ? Number(p95ConcealmentPct.toFixed(2)) : null,
      maxConcealmentPct: isNum(maxConcealmentPct) ? Number(maxConcealmentPct.toFixed(2)) : null,
      clockDriftPct: isNum(clockDriftPct) ? Number(clockDriftPct.toFixed(3)) : null,
      avgFps: isNum(avgFps) ? Number(avgFps.toFixed(1)) : null,
      medianPixelDelta: deltas.length ? Number(quantile(deltas, 0.5).toFixed(2)) : null,
      maxFreezeMs: Math.round(maxFreezeMs),
      heapGrowthMb: isNum(heapGrowthMb) ? Number(heapGrowthMb.toFixed(2)) : null,
    },
  };
}

// What arrives at the receiver says nothing about Connect while the synthetic source itself stands still.
function evaluateSource(name, rows) {
  const measured = rows.filter(Boolean);
  if (!measured.length) return [`${name}:test-source-unmeasured`];
  const stopped = measured.filter((row, i) => row.clockState !== "running" || !isNum(row.clockSec) ||
    (i > 0 && isNum(measured[i - 1].clockSec) && row.clockSec <= measured[i - 1].clockSec)).length;
  return stopped ? [`${name}:test-source-not-running:${stopped}/${measured.length}`] : [];
}

export function sourcesFromRows(rows) {
  return Object.fromEntries(["host", "ios-profile", "android"].map((name) => [name, rows.map((row) => {
    const source = row.endpoints?.[name]?.source;
    return source ? { clockState: source.clockState, clockSec: source.clockSec } : null;
  })]));
}

function hasFullscreenTransition(rows) {
  if (!Array.isArray(rows)) return false;
  const visible = rows.filter((r) => r?.inCall === true && r?.video?.width > 0);
  const before = visible.findIndex((r) => r.video.fullscreen === false);
  if (before < 0) return false;
  const during = visible.findIndex((r, idx) => idx > before && r.video.fullscreen === true);
  if (during < 0) return false;
  return visible.some((r, idx) => idx > during && r.video.fullscreen === false);
}

function hasBrowserFullscreenEvidence(touch) {
  const before = [touch.fullscreenWidthBefore, touch.fullscreenHeightBefore];
  const during = [touch.fullscreenWidthDuring, touch.fullscreenHeightDuring];
  const after = [touch.fullscreenWidthAfter, touch.fullscreenHeightAfter];
  const screenshots = touch.fullscreenScreenshots;
  return (
    [...before, ...during, ...after].every((value) => isNum(value) && value > 0) &&
    during[0] * during[1] > before[0] * before[1] &&
    after.every((value, index) => Math.abs(value - before[index]) <= 2) &&
    touch.closeVisibleDuring === true &&
    touch.closeVisibleAfter === false &&
    Array.isArray(screenshots) && screenshots.length === 3 &&
    screenshots.every((file) => typeof file === "string" && file.endsWith(".png")) &&
    new Set(screenshots).size === 3
  );
}

function evaluatePlatform(platform, info, report, { strictRelease, expectedBuild, expectedDigest, hostToPlatformRows }) {
  const failures = [];
  const add = (code) => {
    const full = `${platform}:${code}`;
    if (!failures.includes(full)) failures.push(full);
  };

  if (!info || info.platform !== platform) {
    add("missing-platform-receipt");
    return failures;
  }

  if (expectedBuild && !sameBuild(expectedBuild, info.build)) add("build-mismatch");
  if (report.build && !sameBuild(report.build, info.build)) add("build-mismatch");

  if (strictRelease) {
    if (info.runtime !== "native-app") add("native-app-required");
    if (info.applicationId !== L.requiredApplicationId) add("wrong-application-id");
    if (!isSha256(info.packageSha256)) add("missing-package-digest");
    else if (expectedDigest && info.packageSha256.toLowerCase() !== expectedDigest.toLowerCase()) {
      add("package-digest-mismatch");
    }
  }

  const touch = info.touch ?? {};
  const hasExplicitDims =
    isNum(touch.fullscreenWidthBefore) &&
    isNum(touch.fullscreenWidthDuring) &&
    isNum(touch.fullscreenHeightBefore) &&
    isNum(touch.fullscreenHeightDuring);
  const areaGrew = hasExplicitDims
    ? touch.fullscreenWidthDuring * touch.fullscreenHeightDuring > touch.fullscreenWidthBefore * touch.fullscreenHeightBefore
    : hasFullscreenTransition(hostToPlatformRows);

  const fullscreenEvidence = info.runtime === "engine-simulation"
    ? hasBrowserFullscreenEvidence(touch)
    : touch.verifiedScreenshots === true && areaGrew;
  if (
    touch.enteredFullscreen !== true ||
    touch.exitedFullscreen !== true ||
    touch.tilesReadyBefore === false ||
    touch.appAliveAfterFullscreen !== true ||
    !fullscreenEvidence
  ) {
    add("touch-fullscreen-unverified");
  }

  if (touch.rotatedPortraitLandscape === false) {
    add("touch-rotation-unverified");
  }
  if (info.runtime === "engine-simulation" && (touch.joinedViaUi !== true || touch.rotatedPortraitLandscape !== true || !isNum(touch.maxHorizontalOverflowPx))) {
    add("touch-rotation-unverified");
  }
  if (isNum(touch.maxHorizontalOverflowPx) && touch.maxHorizontalOverflowPx > L.maxHorizontalOverflowPx) {
    add("layout-overflow-on-rotate");
  }

  return failures;
}

export function evaluateSoakReport(report, options = {}) {
  const { gate = "release", expectedBuild = null, expectedDigests = null, minDurationSec = null, requireWebKitPcm = false } = options;
  const strictRelease = gate === "release";
  const failures = [];
  const releaseFailures = [];

  if (!report || typeof report !== "object") {
    return {
      ok: false,
      gate,
      webEngineSoakPassed: false,
      nativeReleaseGatePassed: false,
      failures: ["invalid-report"],
      releaseFailures: ["invalid-report"],
      directions: {},
    };
  }

  const add = (code, releaseOnly = false) => {
    if (!releaseFailures.includes(code)) releaseFailures.push(code);
    if (!releaseOnly && !failures.includes(code)) failures.push(code);
    if (strictRelease && !failures.includes(code)) failures.push(code);
  };

  if (!isHexSha(report.build)) add("invalid-build-sha");
  if (expectedBuild && !sameBuild(expectedBuild, report.build)) add("build-mismatch");
  if (isNum(report.pageErrors) && report.pageErrors > 0) add(`page-errors:${report.pageErrors}`);
  if (requireWebKitPcm) {
    const rows = report.directions?.iosToHost ?? [];
    const hasPcmSample = ({ audio }) => audio?.senderMode === "lossless" &&
      audio.statsAvailable === true &&
      audio.pcm?.some(({ state }) => state === "open") &&
      !audio.rtp?.some(({ type, packetsReceived }) => type === "inbound-rtp" && packetsReceived > 0);
    const invalidSamples = rows.filter((row) => !hasPcmSample(row)).length;
    if (!rows.length || invalidSamples) add(`iosToHost:pcm-transport-unverified:${invalidSamples}/${rows.length}`);
  }

  if (report.profile !== "release-45m") {
    add(`non-release-profile:${report.profile ?? "unknown"}`, true);
  }
  if (!/^[a-f0-9]{32}$/i.test(report.lessonId ?? "")) {
    add("missing-lesson-id", true);
  }

  const requiredDurationSec = strictRelease
    ? L.releaseDurationSec
    : (isNum(minDurationSec) ? minDurationSec : (isNum(report.durationSec) ? report.durationSec : L.defaultSmokeDurationSec));

  const iosInfo = report.platforms?.ios;
  const androidInfo = report.platforms?.android;

  if (
    isNum(iosInfo?.startedAtMs) &&
    isNum(iosInfo?.endedAtMs) &&
    isNum(androidInfo?.startedAtMs) &&
    isNum(androidInfo?.endedAtMs)
  ) {
    const overlapSec = (Math.min(iosInfo.endedAtMs, androidInfo.endedAtMs) - Math.max(iosInfo.startedAtMs, androidInfo.startedAtMs)) / 1000;
    if (overlapSec < L.releaseDurationSec - 2) {
      add(`shared-overlap-too-short:${overlapSec.toFixed(1)}s<${L.releaseDurationSec}s`, true);
    }
    if (!strictRelease && report.topology !== "pairwise" && overlapSec < requiredDurationSec - 2) {
      add(`shared-overlap-too-short:${overlapSec.toFixed(1)}s<${requiredDurationSec}s`, false);
    }
  } else {
    add("missing-platform-timestamps", true);
  }

  for (const [name, rows] of Object.entries(report.sources ?? {})) {
    for (const f of evaluateSource(name, rows)) add(f);
  }

  const directionResults = {};
  const sharedRoom = String(report.topology ?? "").startsWith("shared");
  for (const [dirName, cfg] of Object.entries(sharedRoom ? { ...L.directions, ...L.guestDirections } : L.directions)) {
    const rows = report.directions?.[dirName];
    const diagEval = evaluateDirection(dirName, rows, {
      expectedHz: cfg.expectedHz,
      audioOnly: cfg.audioOnly,
      requiredDurationSec,
    });
    directionResults[dirName] = diagEval.metrics;
    for (const f of diagEval.failures) add(f, false);

    if (!strictRelease) {
      const relEval = evaluateDirection(dirName, rows, {
        expectedHz: cfg.expectedHz,
        audioOnly: cfg.audioOnly,
        requiredDurationSec: L.releaseDurationSec,
      });
      for (const f of relEval.failures) add(f, true);
    }
  }

  for (const platform of L.requiredPlatforms) {
    const hostToPlatformRows = platform === "ios" ? report.directions?.hostToIos : report.directions?.hostToAndroid;
    const platDiag = evaluatePlatform(platform, report.platforms?.[platform], report, {
      strictRelease: false,
      expectedBuild,
      expectedDigest: expectedDigests?.[platform] ?? null,
      hostToPlatformRows,
    });
    for (const f of platDiag) add(f, false);

    const platRel = evaluatePlatform(platform, report.platforms?.[platform], report, {
      strictRelease: true,
      expectedBuild,
      expectedDigest: expectedDigests?.[platform] ?? null,
      hostToPlatformRows,
    });
    for (const f of platRel) add(f, true);
  }

  return {
    ok: failures.length === 0,
    gate,
    webEngineSoakPassed: failures.length === 0,
    nativeReleaseGatePassed: releaseFailures.length === 0,
    failures,
    releaseFailures,
    directions: directionResults,
  };
}

export function adaptWindowsTestReceipts(iosReceipt, androidReceipt) {
  if (!iosReceipt || !androidReceipt) {
    throw new Error("Both iosReceipt and androidReceipt are required");
  }
  const mapRows = (rows = []) => {
    let prevMotion = 0;
    return rows.map((row, idx) => {
      const audioEntry = Array.isArray(row.audio) && row.audio.length ? row.audio[row.audio.length - 1] : null;
      const motion = isNum(row.video?.motion) ? row.video.motion : 0;
      const moved = idx === 0 ? motion > 0 : motion > prevMotion;
      prevMotion = motion;
      return {
        tMs: row.ms,
        inCall: row.inCall === true,
        audio: {
          rmsDb: isNum(audioEntry?.db) ? audioEntry.db : null,
          peakDb: isNum(audioEntry?.peakDb) ? audioEntry.peakDb : null,
          freqHz: isNum(audioEntry?.hz) ? audioEntry.hz : null,
          clockSec: isNum(row.probeClock?.time) ? row.probeClock.time : null,
          clockState: row.probeClock?.state ?? null,
          bufferMs: isNum(row.bufferMs) ? row.bufferMs : null,
          concealmentPct: isNum(row.concealmentPct) ? row.concealmentPct : null,
        },
        video: row.video
          ? {
              width: row.video.width,
              height: row.video.height,
              presentedFrames: row.video.frames,
              pixelDelta: moved ? 5.0 : 0.0,
              fullscreen: row.fullscreen === true,
            }
          : null,
      };
    });
  };

  const startedAtMs = Math.min(iosReceipt.startedAtMs ?? Infinity, androidReceipt.startedAtMs ?? Infinity);
  const endedAtMs = Math.max(iosReceipt.endedAtMs ?? 0, androidReceipt.endedAtMs ?? 0);
  return {
    schemaVersion: 1,
    profile: "release-45m",
    lessonId: iosReceipt.lessonId === androidReceipt.lessonId ? iosReceipt.lessonId : null,
    build: iosReceipt.build,
    startedAtMs,
    endedAtMs,
    durationSec: Number(((endedAtMs - startedAtMs) / 1000).toFixed(1)),
    sampleIntervalMs: 1500,
    pageErrors: 0,
    platforms: {
      ios: {
        platform: "ios",
        runtime: iosReceipt.runtime === "simulator" || iosReceipt.runtime === "device" ? "native-app" : iosReceipt.runtime,
        deviceType: iosReceipt.runtime,
        applicationId: iosReceipt.applicationId,
        build: iosReceipt.build,
        packageSha256: iosReceipt.packageSha256,
        startedAtMs: iosReceipt.startedAtMs,
        endedAtMs: iosReceipt.endedAtMs,
        touch: { ...iosReceipt.touch },
      },
      android: {
        platform: "android",
        runtime: androidReceipt.runtime === "emulator" || androidReceipt.runtime === "device" ? "native-app" : androidReceipt.runtime,
        deviceType: androidReceipt.runtime,
        applicationId: androidReceipt.applicationId,
        build: androidReceipt.build,
        packageSha256: androidReceipt.packageSha256,
        startedAtMs: androidReceipt.startedAtMs,
        endedAtMs: androidReceipt.endedAtMs,
        touch: { ...androidReceipt.touch },
      },
    },
    directions: {
      hostToIos: mapRows(iosReceipt.hostToGuest),
      iosToHost: mapRows(iosReceipt.guestToHost),
      hostToAndroid: mapRows(androidReceipt.hostToGuest),
      androidToHost: mapRows(androidReceipt.guestToHost),
    },
  };
}

async function cli() {
  const args = process.argv.slice(2);
  let file = null;
  let iosFile = null;
  let androidFile = null;
  let gate = "release";
  let expectedBuild = null;
  let expectedDigests = null;
  let minDurationSec = null;

  for (const arg of args) {
    if (arg.startsWith("--gate=")) gate = arg.slice(7);
    else if (arg.startsWith("--expected-build=")) expectedBuild = arg.slice(17);
    else if (arg.startsWith("--expected-digests=")) {
      const [ios, android] = arg.slice(19).split(",");
      expectedDigests = { ios, android };
    } else if (arg.startsWith("--min-duration=")) minDurationSec = Number(arg.slice(15));
    else if (arg.startsWith("--windows-test-ios=")) iosFile = arg.slice(19);
    else if (arg.startsWith("--windows-test-android=")) androidFile = arg.slice(23);
    else if (!arg.startsWith("--") && !file) file = arg;
  }

  let report;
  if (iosFile && androidFile) {
    const ios = JSON.parse(await readFile(iosFile, "utf8"));
    const android = JSON.parse(await readFile(androidFile, "utf8"));
    report = adaptWindowsTestReceipts(ios, android);
  } else if (file) {
    report = JSON.parse(await readFile(file, "utf8"));
  } else {
    console.error(
      "Usage: node qa/mobile-soak-45m/evaluate.mjs <report.json> [--gate=release|diagnostic] [--expected-build=<sha>] [--expected-digests=<iosSha,androidSha>] [--min-duration=<sec>]"
    );
    process.exitCode = 2;
    return;
  }

  const result = evaluateSoakReport(report, { gate, expectedBuild, expectedDigests, minDurationSec });
  process.stdout.write(JSON.stringify(result, null, 2) + "\n");
  process.exitCode = result.ok ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  cli().catch((err) => {
    console.error(err?.message || String(err));
    process.exitCode = 2;
  });
}
