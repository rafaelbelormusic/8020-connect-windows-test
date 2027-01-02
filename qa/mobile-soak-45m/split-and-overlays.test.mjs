import { strict as assert } from "node:assert";
import { test } from "node:test";
import { dismissAndroidOverlays, findDismissibleOverlayTarget, prepareAndroidEmulatorForChrome,
  settleAndroidBeforeJoin } from "./android-overlays.mjs";
import { mergeSplitParts } from "./merge-split.mjs";

test("findDismissibleOverlayTarget locates Chrome notification promo and immersive-mode overlay", () => {
  const notifXml = `
    <hierarchy rotation="0">
      <node index="0" text="Chrome notifications make things easier" class="android.widget.TextView" package="com.android.chrome" clickable="false" bounds="[48,540][672,620]" />
      <node index="1" text="No thanks" resource-id="com.android.chrome:id/negative_button" class="android.widget.Button" package="com.android.chrome" clickable="true" bounds="[100,800][300,880]" />
      <node index="2" text="Continue" resource-id="com.android.chrome:id/positive_button" class="android.widget.Button" package="com.android.chrome" clickable="true" bounds="[340,800][620,880]" />
    </hierarchy>`;
  const target1 = findDismissibleOverlayTarget(notifXml);
  assert.deepEqual(target1, {
    text: "No thanks",
    pkg: "com.android.chrome",
    resourceId: "com.android.chrome:id/negative_button",
    x: 200,
    y: 840,
  });

  const immersiveXml = `
    <hierarchy rotation="0">
      <node index="0" text="Viewing full screen" class="android.widget.TextView" package="android" clickable="false" bounds="[120,100][600,160]" />
      <node index="1" text="Got it" resource-id="android:id/ok" class="android.widget.Button" package="android" clickable="true" bounds="[420,300][620,380]" />
    </hierarchy>`;
  const target2 = findDismissibleOverlayTarget(immersiveXml);
  assert.deepEqual(target2, {
    text: "Got it",
    pkg: "android",
    resourceId: "android:id/ok",
    x: 520,
    y: 340,
  });

  const webContentXml = `
    <hierarchy rotation="0">
      <node index="0" text="No thanks" resource-id="" class="android.widget.TextView" package="com.android.chrome" clickable="true" bounds="[10,10][100,50]" />
    </hierarchy>`;
  assert.equal(findDismissibleOverlayTarget(webContentXml), null);
});

test("emulator suppresses error popups and treats a remaining launcher ANR as a failure without tapping", async () => {
  const commands = [];
  const adbRun = (args) => {
    commands.push(args);
    if (args.includes("+%s")) return "1798868960\n";
    if (args.includes("cat")) {
      return `<node package="android" text="Pixel Launcher isn&apos;t responding" />
        <node package="android" class="android.widget.Button" text="Dismiss" bounds="[10,10][100,50]" />`;
    }
    return "";
  };
  prepareAndroidEmulatorForChrome(adbRun);
  assert.ok(commands.some((args) => args.join(" ") === "shell settings put global hide_error_dialogs 1"));
  await assert.rejects(dismissAndroidOverlays({ adbRun }), { code: "foreign-anr-dialog" });
  assert.ok(!commands.some((args) => args.includes("tap")));
});

test("Chrome and Connect ANRs fail from device events even with dialogs hidden", async () => {
  for (const process of ["com.android.chrome", "com.paparafa.connect:remote"]) {
    const adbRun = (args) => {
      if (args.includes("+%s")) return "1798868960\n";
      if (args[0] === "logcat") return [
        "1798868959.100  1  2 I am_anr: [0,42,com.android.chrome,0,old]",
        "1798868961.100  1  2 I am_anr: [0,43,com.google.android.apps.nexuslauncher,0,hidden]",
        `1798868961.200  1  2 I am_anr: [0,44,${process},0,input timeout]`,
      ].join("\n");
      assert.ok(!args.includes("tap"));
      return "";
    };
    prepareAndroidEmulatorForChrome(adbRun);
    await assert.rejects(dismissAndroidOverlays({ adbRun }), { code: "tested-app-anr" });
  }
});

function makeRows(freq, count = 91) {
  const rows = [];
  for (let i = 0; i < count; i++) {
    rows.push({
      tMs: i * 2000,
      inCall: true,
      audio: {
        rmsDb: -20,
        peakDb: -12,
        freqHz: freq,
        clockSec: i * 2,
        clockState: "running",
        pagePerfMs: 1000 + i * 2000,
        bufferMs: 40,
        concealmentPct: 0,
      },
      video: {
        width: 480,
        height: 270,
        presentedFrames: 10 + i * 20,
        pixelDelta: 12,
        fullscreen: false,
      },
      heapMb: 25,
    });
  }
  return rows;
}

const okTouch = (prefix) => ({
  joinedViaUi: true,
  enteredFullscreen: true,
  exitedFullscreen: true,
  fullscreenWidthBefore: 220,
  fullscreenHeightBefore: 100,
  fullscreenWidthDuring: 320,
  fullscreenHeightDuring: 640,
  fullscreenWidthAfter: 220,
  fullscreenHeightAfter: 100,
  appAliveAfterFullscreen: true,
  closeVisibleDuring: true,
  closeVisibleAfter: false,
  fullscreenScreenshots: [
    `${prefix}-before-fullscreen.png`,
    `${prefix}-fullscreen.png`,
    `${prefix}-after-fullscreen.png`,
  ],
  rotatedPortraitLandscape: true,
  maxHorizontalOverflowPx: 0,
});

test("mergeSplitParts enforces shared overlap, matching room/build, and unchanged limits", () => {
  const build = "d327b10c2a8f42aecedc1d2ab3fc1fb6c12df250";
  const lessonId = "a".repeat(32);
  const t0 = 1_700_000_000_000;
  const hostPart = {
    profile: "release-45m",
    lessonId,
    roomName: "qa-soak-aaaaaaaaaa",
    build,
    baseUrl: "https://connect.8020musicschool.com:8443",
    startedAtMs: t0,
    endedAtMs: t0 + 190_000,
    iosEngineUsed: "webkit-ios-profile",
    touch: okTouch("ios"),
    switches: { visibilityBefore: "visible", visibilityDuring: "visible", visibilityAfter: "visible", inCallAfter: true },
    errors: [],
    directions: {
      androidToHost: makeRows(550, 96),
      hostToIos: makeRows(440, 96),
      iosToHost: makeRows(660, 96),
      androidToIos: makeRows(550, 96),
    },
  };
  const androidPart = {
    profile: "release-45m",
    lessonId,
    roomName: "qa-soak-aaaaaaaaaa",
    build,
    baseUrl: "https://connect.8020musicschool.com:8443",
    startedAtMs: t0 + 4_000,
    endedAtMs: t0 + 194_000,
    androidEngine: "android-emulator-chrome",
    touch: okTouch("android"),
    switches: { chromeBefore: true, chromeInBackground: false, chromeAfter: true, inCallAfter: true },
    errors: [],
    directions: {
      hostToAndroid: makeRows(440, 96),
      iosToAndroid: makeRows(660, 96),
    },
  };

  const ok = mergeSplitParts(hostPart, androidPart, { expectedBuild: build, minDurationSec: 180 });
  assert.equal(ok.evaluation.ok, true, JSON.stringify(ok.evaluation.failures));
  assert.equal(ok.report.durationSec, 186);

  // Non-overlapping timestamps must fail the shared-overlap check.
  const disjoint = mergeSplitParts(hostPart, { ...androidPart, startedAtMs: t0 + 150_000, endedAtMs: t0 + 340_000 }, {
    expectedBuild: build,
    minDurationSec: 180,
  });
  assert.equal(disjoint.evaluation.ok, false);
  assert.ok(disjoint.evaluation.failures.some((f) => f.startsWith("shared-overlap-too-short:")));

  // Mismatched room must throw.
  assert.throws(() => mergeSplitParts(hostPart, { ...androidPart, roomName: "qa-soak-other" }));

  // 3-way runner split (dedicated host, webkit, android runners).
  const hostOnly = {
    ...hostPart,
    touch: undefined,
    switches: undefined,
    directions: { androidToHost: makeRows(550, 96), iosToHost: makeRows(660, 96) },
  };
  const webkitOnly = {
    profile: "release-45m",
    lessonId,
    roomName: "qa-soak-aaaaaaaaaa",
    build,
    baseUrl: "https://connect.8020musicschool.com:8443",
    startedAtMs: t0 + 2_000,
    endedAtMs: t0 + 192_000,
    iosEngineUsed: "webkit-ios-profile",
    touch: okTouch("ios"),
    switches: { visibilityBefore: "visible", visibilityDuring: "visible", visibilityAfter: "visible", inCallAfter: true },
    errors: [],
    senderModes: Array(96).fill("lossless"),
    directions: { hostToIos: makeRows(440, 96), androidToIos: makeRows(550, 96) },
  };
  const threeWay = mergeSplitParts(hostOnly, androidPart, { webkitPart: webkitOnly, expectedBuild: build, minDurationSec: 180 });
  assert.equal(threeWay.evaluation.ok, true, JSON.stringify(threeWay.evaluation.failures));
  assert.equal(threeWay.report.topology, "shared-three-runners");
  assert.equal(threeWay.report.durationSec, 186);

  // Sound between the guests counts like every other direction: silent, wrong tone or never measured is red.
  const withGuest = (iosToAndroid) => mergeSplitParts(hostOnly, { ...androidPart, directions: { ...androidPart.directions, iosToAndroid } }, { webkitPart: webkitOnly, expectedBuild: build, minDurationSec: 180 }).evaluation.failures;
  const silent = makeRows(660, 96).map((row) => ({ ...row, audio: { ...row.audio, rmsDb: -76, freqHz: null } }));
  assert.ok(withGuest(silent).includes("iosToAndroid:audio-silent-run"));
  assert.deepEqual(withGuest(makeRows(550, 96)), ["iosToAndroid:audio-pitch-out-of-band"]);
  assert.deepEqual(withGuest(undefined), ["iosToAndroid:missing-samples"]);
  assert.deepEqual(withGuest(makeRows(660, 96).map((row) => ({ ...row, video: null }))), [], "only sound is scored between guests");
});

test("before the join a hung launcher is restarted, everything else still fails", async () => {
  const device = (title, hungDumps) => {
    const commands = [];
    let dumps = 0;
    const adbRun = (args) => {
      commands.push(args.join(" "));
      if (args.includes("+%s")) return "1798868960\n";
      if (args.includes("cat") && dumps++ < hungDumps) return `<node package="android" text="${title} isn&apos;t responding" />`;
      return "";
    };
    prepareAndroidEmulatorForChrome(adbRun);
    return { adbRun, stops: () => commands.filter((c) => c.includes("force-stop")) };
  };
  const quick = { settleMs: 0, recoverMs: 0 };

  const once = device("Pixel Launcher", 1);
  assert.equal(await settleAndroidBeforeJoin({ ...quick, adbRun: once.adbRun }), 1);
  assert.deepEqual(once.stops(), ["shell am force-stop com.google.android.apps.nexuslauncher"]);

  const stuck = device("Pixel Launcher", Infinity);
  await assert.rejects(settleAndroidBeforeJoin({ ...quick, adbRun: stuck.adbRun }), { code: "foreign-anr-dialog" });
  assert.equal(stuck.stops().length, 3);

  for (const [title, code] of [["Chrome", "tested-app-anr"], ["8020 Connect", "tested-app-anr"], ["System UI", "foreign-anr-dialog"]]) {
    const other = device(title, 1);
    await assert.rejects(settleAndroidBeforeJoin({ ...quick, adbRun: other.adbRun }), { code });
    assert.equal(other.stops().length, 0);
  }
});
