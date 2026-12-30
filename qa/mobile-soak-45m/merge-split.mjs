import { readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { SOAK_LIMITS } from "./limits.mjs";
import { evaluateSoakReport } from "./evaluate.mjs";

export function mergeSplitParts(hostPart, androidPart, {
  expectedBuild,
  profile = "release-45m",
  minDurationSec,
  requireWebKitPcm = false,
} = {}) {
  if (!hostPart || !androidPart) {
    throw new Error("Both host-webkit-part.json and android-part.json are required.");
  }
  if (!hostPart.lessonId || hostPart.lessonId !== androidPart.lessonId) {
    throw new Error(`Lesson ID mismatch: host=${hostPart.lessonId} android=${androidPart.lessonId}`);
  }
  if (!hostPart.roomName || hostPart.roomName !== androidPart.roomName) {
    throw new Error(`Room mismatch: host=${hostPart.roomName} android=${androidPart.roomName}`);
  }
  if (!hostPart.build || hostPart.build !== androidPart.build) {
    throw new Error(`Build mismatch: host=${hostPart.build} android=${androidPart.build}`);
  }

  const startedAtMs = Math.max(hostPart.startedAtMs ?? 0, androidPart.startedAtMs ?? 0);
  const endedAtMs = Math.min(hostPart.endedAtMs ?? 0, androidPart.endedAtMs ?? 0);
  const overlapSec = Math.max(0, (endedAtMs - startedAtMs) / 1000);

  const directions = {
    hostToAndroid: androidPart.directions?.hostToAndroid ?? [],
    androidToHost: hostPart.directions?.androidToHost ?? [],
    hostToIos: hostPart.directions?.hostToIos ?? [],
    iosToHost: hostPart.directions?.iosToHost ?? [],
  };

  const report = {
    schemaVersion: 1,
    profile,
    lessonId: hostPart.lessonId,
    roomName: hostPart.roomName,
    topology: "shared-split-runners",
    build: hostPart.build,
    baseUrl: hostPart.baseUrl,
    startedAtMs,
    endedAtMs,
    durationSec: Number(overlapSec.toFixed(2)),
    sampleIntervalMs: hostPart.sampleIntervalMs ?? 2000,
    fault: hostPart.fault ?? "none",
    pageErrors: (hostPart.errors?.length ?? 0) + (androidPart.errors?.length ?? 0),
    platforms: {
      ios: {
        platform: "ios",
        runtime: "engine-simulation",
        engine: hostPart.iosEngineUsed ?? "webkit-ios-profile",
        applicationId: SOAK_LIMITS.requiredApplicationId,
        build: hostPart.build,
        packageSha256: null,
        startedAtMs: hostPart.startedAtMs,
        endedAtMs: hostPart.endedAtMs,
        touch: hostPart.touch,
      },
      android: {
        platform: "android",
        runtime: "engine-simulation",
        engine: androidPart.androidEngine ?? "android-emulator-chrome",
        version: androidPart.androidVersion ?? null,
        applicationId: SOAK_LIMITS.requiredApplicationId,
        build: androidPart.build,
        packageSha256: null,
        startedAtMs: androidPart.startedAtMs,
        endedAtMs: androidPart.endedAtMs,
        touch: androidPart.touch,
      },
    },
    directions,
  };

  const evaluation = evaluateSoakReport(report, {
    gate: "diagnostic",
    expectedBuild: expectedBuild ?? hostPart.build,
    minDurationSec,
    requireWebKitPcm,
  });

  const interactionReceipt = {
    touchData: {
      android: androidPart.touch,
      ios: hostPart.touch,
    },
    switches: {
      android: androidPart.switches ?? null,
      ios: hostPart.switches ?? null,
    },
  };

  return { report, evaluation, interactionReceipt };
}

function mergeSampleRows(hostRows, androidRows) {
  const maxLen = Math.max(hostRows.length, androidRows.length);
  const merged = [];
  for (let i = 0; i < maxLen; i++) {
    const h = hostRows[i] || null;
    const a = androidRows[i] || null;
    merged.push({
      elapsedMs: h?.elapsedMs ?? a?.elapsedMs ?? 0,
      sampledAtMs: h?.sampledAtMs ?? a?.sampledAtMs ?? null,
      androidSampledAtMs: a?.sampledAtMs ?? null,
      endpoints: {
        host: h?.endpoints?.host ?? null,
        "ios-profile": h?.endpoints?.["ios-profile"] ?? null,
        android: a?.endpoints?.android ?? null,
      },
      hostToAndroid: a?.hostToAndroid ?? null,
      androidToHost: h?.androidToHost ?? null,
      hostToIos: h?.hostToIos ?? null,
      iosToHost: h?.iosToHost ?? null,
    });
  }
  return merged;
}

async function readNdjson(path) {
  try {
    const text = await readFile(path, "utf8");
    return text.split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
  } catch {
    return [];
  }
}

async function cli() {
  const args = process.argv.slice(2);
  let outDir = resolve("soak-out");
  let expectedBuild = process.env.A884_EXPECTED_BUILD || null;
  let durationSec = null;
  let requireWebKitPcm = false;
  for (const arg of args) {
    if (arg.startsWith("--out=")) outDir = resolve(arg.slice(6));
    else if (arg.startsWith("--expected-build=")) expectedBuild = arg.slice(17);
    else if (arg.startsWith("--duration=")) durationSec = Number(arg.slice(11));
    else if (arg === "--require-webkit-pcm") requireWebKitPcm = true;
  }

  const hostPart = JSON.parse(await readFile(join(outDir, "host-webkit-part.json"), "utf8"));
  const androidPart = JSON.parse(await readFile(join(outDir, "android-part.json"), "utf8"));
  const minDurationSec = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : hostPart.requestedDurationSec;

  const { report, evaluation, interactionReceipt } = mergeSplitParts(hostPart, androidPart, {
    expectedBuild,
    profile: hostPart.profile ?? "release-45m",
    minDurationSec,
    requireWebKitPcm,
  });

  const hostRows = await readNdjson(join(outDir, "host-webkit-samples.ndjson"));
  const androidRows = await readNdjson(join(outDir, "android-samples.ndjson"));
  const mergedRows = mergeSampleRows(hostRows, androidRows);
  await writeFile(join(outDir, "samples.ndjson"), mergedRows.map((r) => JSON.stringify(r)).join("\n") + (mergedRows.length ? "\n" : ""));
  await writeFile(join(outDir, "report.json"), JSON.stringify(report, null, 2));
  await writeFile(join(outDir, "evaluation.json"), JSON.stringify(evaluation, null, 2));
  await writeFile(join(outDir, "interaction-receipt.json"), JSON.stringify(interactionReceipt, null, 2));

  const lines = [
    `# A884 Mobile-Soak Bericht (${report.profile} · ${report.topology})`,
    `- Build: \`${report.build}\``,
    `- Gemeinsame Überlappung: \`${report.durationSec}s\` (Soll je Strecke: \`${minDurationSec}s\`)`,
    `- iOS-Engine: \`${report.platforms.ios.engine}\` · Android-Engine: \`${report.platforms.android.engine}\``,
    `- Fault: \`${report.fault}\``,
    `- Web-Engine-Soak: **${evaluation.webEngineSoakPassed ? "BESTANDEN" : "FEHLGESCHLAGEN"}**`,
    `- Natives 45-Minuten-Release-Tor: **${evaluation.nativeReleaseGatePassed ? "BESTANDEN" : "OFFEN/NICHT ERFÜLLT"}**`,
    `- Fehler (${evaluation.failures.length}): ${evaluation.failures.length ? evaluation.failures.join(", ") : "keine"}`,
    `- Release-Tor-Blocker (${evaluation.releaseFailures.length}): ${evaluation.releaseFailures.length ? evaluation.releaseFailures.join(", ") : "keine"}`,
    "",
    "## Messwerte je Richtung",
    ...Object.entries(evaluation.directions).map(([k, m]) => {
      const resolutions = [...new Set((report.directions[k] || []).map(({ video }) => `${video?.width ?? 0}×${video?.height ?? 0}`))].sort().join(", ");
      return `- **${k}**: ${m.samples} Samples (${m.durationSec}s, maxGap=${m.maxGapMs}ms), RMS min=${m.minRmsDb} / med=${m.medianRmsDb} dBFS, Peak=${m.maxPeakDb} dBFS, Pitch in Band=${m.pitchInBandPct}%, Jitter p95=${m.p95BufferMs}ms, Conceal p95=${m.p95ConcealmentPct}%, ClockDrift=${m.clockDriftPct}%, Video ${resolutions} px, fps=${m.avgFps}, PixelDelta med=${m.medianPixelDelta}, Freeze max=${m.maxFreezeMs}ms`;
    }),
  ];
  await writeFile(join(outDir, "summary.md"), lines.join("\n") + "\n");
  console.log(lines.join("\n"));

  process.exitCode = evaluation.ok ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  cli().catch((err) => {
    console.error("[A884-SOAK] Merge failed:", err?.message || String(err));
    process.exit(2);
  });
}
