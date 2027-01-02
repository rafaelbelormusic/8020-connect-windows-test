import { createRequire } from "node:module";
import { execFileSync, execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile, appendFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";
import { captureBuckets, fullscreenSnapshot, installDiagnostic, instrumentModule, rtpWindow, teacherCaption } from "./diagnostics.mjs";
import { SOAK_LIMITS } from "./limits.mjs";
import { evaluateSoakReport } from "./evaluate.mjs";
import { measureSettledTile } from "./tile-baseline.mjs";
import { AndroidAnrError, assertAndroidErrorState, dismissAndroidOverlays, prepareAndroidEmulatorForChrome, settleAndroidBeforeJoin } from "./android-overlays.mjs";

const rootDir = resolve(fileURLToPath(new URL("../../", import.meta.url)));
const probeSource = `const soakRtpWindow = ${rtpWindow.toString()};\n` +
  await readFile(new URL("./probe.js", import.meta.url), "utf8");

function loadPlaywright() {
  const candidates = [
    process.env.PLAYWRIGHT_MODULE_DIR ? join(process.env.PLAYWRIGHT_MODULE_DIR, "playwright") : null,
    join(rootDir, "node_modules/playwright"),
    "/home/brainbot-test/tmp/pw/node_modules/playwright",
    "playwright",
  ].filter(Boolean);
  const req = createRequire(import.meta.url);
  for (const mod of candidates) {
    try {
      return req(mod);
    } catch {}
  }
  throw new Error("Playwright not found. Set PLAYWRIGHT_MODULE_DIR or install playwright.");
}

function parseArgs(argv) {
  const opts = {
    profile: "smoke",
    durationSec: null,
    intervalSec: 2,
    base: "local",
    outDir: resolve(rootDir, "soak-out"),
    fault: "none",
    faultTarget: "android",
    faultAfterSec: 6,
    iosEngine: "webkit",
    topology: "shared",
    strictGate: false,
    requireWebKitPcm: false,
    splitRole: null,
    lessonId: null,
    room: null,
  };
  for (const arg of argv) {
    if (arg.startsWith("--profile=")) opts.profile = arg.slice(10);
    else if (arg.startsWith("--duration=")) opts.durationSec = Number(arg.slice(11));
    else if (arg.startsWith("--interval=")) opts.intervalSec = Number(arg.slice(11));
    else if (arg.startsWith("--base=")) opts.base = arg.slice(7);
    else if (arg.startsWith("--out=")) opts.outDir = resolve(arg.slice(6));
    else if (arg.startsWith("--fault=")) opts.fault = arg.slice(8);
    else if (arg.startsWith("--fault-target=")) opts.faultTarget = arg.slice(15);
    else if (arg.startsWith("--fault-after=")) opts.faultAfterSec = Number(arg.slice(14));
    else if (arg.startsWith("--ios-engine=")) opts.iosEngine = arg.slice(13);
    else if (arg.startsWith("--topology=")) opts.topology = arg.slice(11);
    else if (arg.startsWith("--split-role=")) opts.splitRole = arg.slice(13);
    else if (arg.startsWith("--lesson-id=")) opts.lessonId = arg.slice(12);
    else if (arg.startsWith("--room=")) opts.room = arg.slice(7);
    else if (arg === "--strict-gate") opts.strictGate = true;
    else if (arg === "--require-webkit-pcm") opts.requireWebKitPcm = true;
  }
  if (!Number.isFinite(opts.durationSec) || opts.durationSec <= 0) {
    opts.durationSec = opts.profile === "release-45m" ? SOAK_LIMITS.releaseDurationSec : SOAK_LIMITS.defaultSmokeDurationSec;
  }
  return opts;
}

async function blockThirdParty(context, allowedOrigin, diagnosticRole = null) {
  const modules = {};
  if (diagnosticRole) {
    await context.addInitScript(`(() => {
      const captureBuckets = ${captureBuckets.toString()};
      (${installDiagnostic.toString()})(${JSON.stringify(diagnosticRole)});
    })();`);
  }
  await context.route("**/*", async (route) => {
    const url = route.request().url();
    if (diagnosticRole && url.startsWith(allowedOrigin + "/")) {
      const file = new URL(url).pathname.split("/").pop();
      const names = diagnosticRole === "android"
        ? ["app.js", "auto-opus.js", "session-audio-mode.js", "capture-worklet.js", "channel-worker-core.js", "channel-bridge.js"]
        : ["app.js", "auto-opus.js", "session-audio-mode.js"];
      if (names.includes(file)) {
        let response;
        try {
          response = await route.fetch({ maxRedirects: 0 });
        } catch (error) {
          modules[file] = `fetch: ${error.name}`;
          return route.continue();
        }
        if (!response.ok()) {
          modules[file] = `HTTP ${response.status()}`;
          return route.fulfill({ response });
        }
        let body;
        const headers = response.headers();
        try {
          body = instrumentModule(file, await response.text());
        } catch (error) {
          modules[file] = error.message;
          console.warn("[A884-SOAK] Diagnostic instrumentation:", error.message);
          return route.fulfill({ response });
        }
        for (const name of ["content-length", "content-encoding", "etag"]) delete headers[name];
        await route.fulfill({ response, headers, body });
        modules[file] = "instrumented";
        return;
      }
    }
    if (url.startsWith("data:") || url.startsWith("blob:") || new URL(url).origin === allowedOrigin) {
      return route.continue();
    }
    return route.abort();
  });
  return modules;
}

const androidTouchSessions = new WeakMap();

async function tap(page, locator, pointKnown) {
  const session = androidTouchSessions.get(page);
  if (!session) return locator.tap({ timeout: 8000 });
  await locator.scrollIntoViewIfNeeded({ timeout: 8000 });
  const box = await locator.boundingBox({ timeout: 8000 });
  if (!box || box.width <= 0 || box.height <= 0) throw new Error("Android touch target is not visible");
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  pointKnown?.(point);
  await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
  await sleep(85);
  await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

async function joinRoom(page, { baseUrl, name, room, useTap }) {
  let phase = "open page";
  try {
    const response = await page.goto(baseUrl + "/", { waitUntil: "domcontentloaded", timeout: 45_000 });
    console.log(`[A884-SOAK] ${name} lobby HTTP ${response?.status() ?? "unknown"}`);
    phase = "name input";
    await page.locator("#name").waitFor({ state: "visible", timeout: 25_000 });
    if (androidTouchSessions.has(page)) await dismissAndroidOverlays();
    await page.locator("#name").fill(name, { timeout: 15_000 });
    phase = "room input";
    await page.locator("#room").fill(room, { timeout: 15_000 });
    if (androidTouchSessions.has(page)) {
      await page.locator("#room").blur().catch(() => {});
      await dismissAndroidOverlays();
    }
    phase = "join control";
    const enterBtn = page.locator("#enter-room");
    await enterBtn.scrollIntoViewIfNeeded({ timeout: 15_000 }).catch(() => {});
    if (useTap && !androidTouchSessions.has(page)) {
      await tap(page, enterBtn);
    } else {
      await enterBtn.click({ timeout: 20_000 });
    }
  } catch (error) {
    if (error instanceof AndroidAnrError) throw error;
    const state = page ? await page.evaluate(() => ({
      title: (document.title || "").includes("Connect") ? "Connect" : "other",
      hasName: !!document.querySelector("#name"),
      ready: !!document.querySelector("#room-form")?.onsubmit,
      errors: window.__mobileSoak?.pageErrors()?.length ?? 0,
    })).catch(() => null) : null;
    console.log(`[A884-SOAK] ${name} lobby ${phase} failed (${error.name}) ${JSON.stringify(state)}`);
    throw new Error(`${name} lobby ${phase}`);
  }
}

async function admitWaitingGuests(hostPage, expectedCount, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  let admitted = 0;
  while (Date.now() < deadline && admitted < expectedCount) {
    const allowBtn = hostPage.locator("#waiting-dialog button").filter({ hasText: /hereinlassen|einlassen|zulassen|admit/i }).first();
    if (await allowBtn.isVisible().catch(() => false)) {
      await allowBtn.click();
      admitted++;
      await sleep(500);
    } else {
      await sleep(300);
    }
  }
  return admitted;
}

async function waitForInCall(page, label = "page", timeoutMs = 30_000) {
  try {
    await page.waitForFunction(
      () => document.body.classList.contains("in-call") && !document.getElementById("session")?.hidden,
      null,
      { timeout: timeoutMs }
    );
  } catch (error) {
    const diag = await page.evaluate(() => ({
      inCall: document.body.classList.contains("in-call"),
      sessionHidden: document.getElementById("session")?.hidden,
      joinVisible: !!document.querySelector("#enter-room")?.getClientRects().length,
      waitingDialogOpen: !!document.querySelector("#waiting-dialog[open]"),
      noticeVisible: !!document.querySelector("#notice:not([hidden])")?.getClientRects().length,
      pageErrors: window.__mobileSoak?.pageErrors()?.length ?? 0,
    })).catch(() => null);
    console.log(`[A884-SOAK] ${label} did not enter the call (${error.name}) ${JSON.stringify(diag)}`);
    throw new Error(`${label} did not enter the call`);
  }
}

function findByLabel(peers, expected) {
  if (!Array.isArray(peers) || !peers.length) return null;
  return peers.find((p) => p.label && p.label.includes(expected)) || null;
}

function normalizeSample(sample, elapsedMs) {
  return sample
    ? { tMs: elapsedMs, inCall: sample.inCall, audio: sample.audio, video: sample.video, heapMb: sample.heapMb }
    : { tMs: elapsedMs, inCall: false, audio: { rmsDb: -150, peakDb: -150, freqHz: null }, video: null, heapMb: null };
}

async function captureScreen(page, path, device = null) {
  if (device) {
    // Capture the Android display independently of Chrome's page compositor.
    await device.screenshot({ path });
  } else {
    await page.screenshot({ path, timeout: 5000 });
  }
}

async function performTouchFullscreen(page, outDir, prefix, tickFn = null, device = null, tiles = 3) {
  const androidDiagnostics = prefix === "android";
  const hostCard = androidDiagnostics
    ? page.locator("#videos .video-card").filter({
        has: page.locator("p").filter({ hasText: teacherCaption }),
      }).filter({ has: page.locator("video") })
    : page.locator("#videos .video-card").filter({ hasText: "LehrerHost" }).first();
  const videoEl = hostCard.locator("video").first();
  const fsBtn = androidDiagnostics
    ? page.locator('.guest-own-controls .guest-presentation-controls button[aria-label="Vollbild"]:visible')
    : page.locator('button[aria-label="Vollbild"]:visible').first();
  let point = null;
  let diagnosticIndex = 0;
  let tapEvents = [];
  async function record(phase) {
    if (!androidDiagnostics) return;
    const screenshot = `${prefix}-fullscreen-diagnostic-${++diagnosticIndex}.png`;
    const snapshot = await page.evaluate(`(${fullscreenSnapshot.toString()})(document, ${JSON.stringify(point)})`).catch((error) => ({ error: error.name, point, atMs: Date.now() }));
    const screenshotRequestedAtMs = Date.now();
    let screenshotError = null;
    try {
      await captureScreen(page, join(outDir, screenshot), device);
    } catch (error) {
      screenshotError = error.name;
    }
    await appendFile(join(outDir, "android-fullscreen-diagnostic.ndjson"),
      JSON.stringify({ phase, ...snapshot, tapEvents, screenshotRequestedAtMs, screenshot: screenshotError ? null : screenshot, screenshotError }) + "\n");
  }
  async function observedTap(locator, phase) {
    point = null;
    tapEvents = [];
    if (!androidDiagnostics || !androidTouchSessions.has(page)) return tap(page, locator);
    await page.evaluate(() => {
      const events = [];
      const controller = new AbortController();
      const observe = (event) => {
        const card = event.target.closest?.(".video-card");
        events.push({
          type: event.type, atMs: performance.timeOrigin + performance.now(),
          x: event.clientX, y: event.clientY, trusted: event.isTrusted,
          tag: event.target.tagName, classes: event.target.getAttribute?.("class"),
          card: card?.id ?? null, member: card?.dataset.member ?? null,
        });
      };
      for (const type of ["pointerdown", "pointerup", "click"]) {
        document.addEventListener(type, observe, { capture: true, signal: controller.signal });
      }
      window.__soakTouchReceipt = () => {
        controller.abort();
        delete window.__soakTouchReceipt;
        return events;
      };
    });
    try {
      await tap(page, locator, (value) => { point = value; });
    } finally {
      tapEvents = await page.evaluate(() => window.__soakTouchReceipt?.() ?? []).catch(() => []);
      if (point) await record(phase);
    }
    if (device) assertAndroidErrorState();
  }
  try {
    console.log(`[A884-SOAK] ${prefix} fullscreen: wait for teacher video`);
    await videoEl.waitFor({ state: "visible", timeout: 15_000 });
    if (device) await dismissAndroidOverlays();
    const { box: beforeBox, tilesReady: tilesReadyBefore } = await measureSettledTile(page, videoEl, { tiles });
    const beforeShot = `${prefix}-before-fullscreen.png`;
    await captureScreen(page, join(outDir, beforeShot), device);

    const revealAttempts = androidDiagnostics ? 1 : 3;
    for (let attempt = 1; attempt <= revealAttempts; attempt++) {
      console.log(`[A884-SOAK] ${prefix} fullscreen: tap teacher video (attempt ${attempt})`);
      await observedTap(videoEl, `teacher-tap-${attempt}`);
      await sleep(500);
      if (await fsBtn.isVisible().catch(() => false)) break;
    }
    await fsBtn.waitFor({ state: "visible", timeout: 10_000 });
    if (androidDiagnostics) {
      await hostCard.and(page.locator(".controls-visible")).waitFor({ state: "visible", timeout: 1000 });
    }
    try {
      await observedTap(fsBtn, "fullscreen-button");
    } catch (error) {
      if (androidDiagnostics) throw error;
      // Re-reveal controls if auto-hide closed the overlay before tap completed.
      await observedTap(videoEl, "teacher-tap-reveal");
      await sleep(400);
      await fsBtn.waitFor({ state: "visible", timeout: 10_000 });
      await observedTap(fsBtn, "fullscreen-button-retry");
    }
    await sleep(700);
    if (device) await dismissAndroidOverlays();
    if (tickFn) await tickFn();

    const isFocused = await hostCard.evaluate((el) => el.classList.contains("video-focused"));
    const duringBox = await videoEl.boundingBox();
    const closeBtn = (androidDiagnostics ? hostCard : page).locator("button.fullscreen-close").first();
    console.log(`[A884-SOAK] ${prefix} fullscreen: measure fullscreen and locate close control`);
    await closeBtn.waitFor({ state: "visible", timeout: 5_000 });
    const closeBox = await closeBtn.boundingBox();
    const viewport = await page.evaluate(() => [window.innerWidth, window.innerHeight]);
    const closeVisibleDuring = closeBox !== null && await closeBtn.isEnabled() &&
      closeBox.width > 0 && closeBox.height > 0 && closeBox.x + closeBox.width / 2 >= 0 &&
      closeBox.y + closeBox.height / 2 >= 0 && closeBox.x + closeBox.width / 2 < viewport[0] &&
      closeBox.y + closeBox.height / 2 < viewport[1];
    const fsShot = `${prefix}-fullscreen.png`;
    console.log(`[A884-SOAK] ${prefix} fullscreen: capture fullscreen`);
    await captureScreen(page, join(outDir, fsShot), device);
    await sleep(900);
    if (tickFn) await tickFn();

    await sleep(900);
    console.log(`[A884-SOAK] ${prefix} fullscreen: tap close control`);
    await observedTap(closeBtn, "close-button");
    await sleep(900);
    if (device) await dismissAndroidOverlays();
    if (tickFn) await tickFn();

    const stillFocused = await hostCard.evaluate((el) => el.classList.contains("video-focused"));
    const afterBox = await videoEl.boundingBox();
    const closeVisibleAfter = await closeBtn.isVisible();
    const afterShot = `${prefix}-after-fullscreen.png`;
    console.log(`[A884-SOAK] ${prefix} fullscreen: capture restored teacher tile`);
    await captureScreen(page, join(outDir, afterShot), device);
    const alive = await page.evaluate(
      () => document.body.classList.contains("in-call") && !document.getElementById("session")?.hidden
    );

    return {
      enteredFullscreen: isFocused,
      exitedFullscreen: !stillFocused,
      tilesReadyBefore,
      fullscreenWidthBefore: Math.round(beforeBox?.width || 0),
      fullscreenHeightBefore: Math.round(beforeBox?.height || 0),
      fullscreenWidthDuring: Math.round(duringBox?.width || 0),
      fullscreenHeightDuring: Math.round(duringBox?.height || 0),
      fullscreenWidthAfter: Math.round(afterBox?.width || 0),
      fullscreenHeightAfter: Math.round(afterBox?.height || 0),
      appAliveAfterFullscreen: alive,
      closeVisibleDuring,
      closeVisibleAfter,
      fullscreenScreenshots: [beforeShot, fsShot, afterShot],
    };
  } catch (error) {
    await record(error.name === "TimeoutError" ? "timeout" : "failure");
    if (device && !(error instanceof AndroidAnrError)) assertAndroidErrorState();
    throw error;
  }
}

async function performRotation(page, outDir, prefix, tickFn = null, device = null) {
  const size = () => page.evaluate(() => [window.innerWidth, window.innerHeight]);
  const rotate = (value) => new Promise((resolve, reject) => {
    execFile("adb", ["shell", "settings", "put", "system", "user_rotation", value],
      (error) => error ? reject(error) : resolve());
  });
  const portrait = await size();
  if (device) await device.shell("settings put system accelerometer_rotation 0");
  let maxOverflow = await page.evaluate(() => window.__mobileSoak.layoutOverflowPx());
  if (device) await rotate("1");
  else await page.setViewportSize({ width: 844, height: 390 });
  await sleep(600);
  if (tickFn) await tickFn();
  maxOverflow = Math.max(maxOverflow, await page.evaluate(() => window.__mobileSoak.layoutOverflowPx()));
  const landscape = await size();
  const landShot = `${prefix}-landscape.png`;
  await captureScreen(page, join(outDir, landShot), device);
  await sleep(900);
  if (tickFn) await tickFn();
  await sleep(600);
  if (device) await rotate("0");
  else await page.setViewportSize({ width: 390, height: 844 });
  await sleep(900);
  if (tickFn) await tickFn();
  maxOverflow = Math.max(maxOverflow, await page.evaluate(() => window.__mobileSoak.layoutOverflowPx()));
  return {
    rotatedPortraitLandscape: portrait[0] < portrait[1] && landscape[0] > landscape[1],
    maxHorizontalOverflowPx: maxOverflow,
    screenshot: landShot,
  };
}

async function runPairwiseLeg({
  platform,
  guestName,
  guestFreq,
  guestColor,
  guestLabel,
  guestUA,
  hostBrowser,
  guestBrowser,
  baseUrl,
  allowedOrigin,
  roomName,
  opts,
  ndjsonPath,
}) {
  const hostCtx = await hostBrowser.newContext({ viewport: { width: 1280, height: 800 } });
  await blockThirdParty(hostCtx, allowedOrigin);
  await hostCtx.addInitScript(
    `window.__mobileSoakCfg = ${JSON.stringify({
      role: "host",
      freq: 440,
      width: 480,
      height: 270,
      fps: 12,
      color: "#1d4ed8",
      label: "HOST",
      fault: opts.faultTarget === "host" ? opts.fault : "none",
    })};\n${probeSource}`
  );
  const guestCtx = await guestBrowser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    userAgent: guestUA,
  });
  await blockThirdParty(guestCtx, allowedOrigin);
  await guestCtx.addInitScript(
    `window.__mobileSoakCfg = ${JSON.stringify({
      role: platform,
      freq: guestFreq,
      width: 320,
      height: 240,
      fps: 12,
      color: guestColor,
      label: guestLabel,
      fault: opts.faultTarget === platform ? opts.fault : "none",
    })};\n${probeSource}`
  );

  const [hostPage, guestPage] = await Promise.all([hostCtx.newPage(), guestCtx.newPage()]);
  try {
    await joinRoom(hostPage, { baseUrl, name: "LehrerHost", room: roomName, useTap: false });
    await waitForInCall(hostPage, `host-${platform}`);
    await joinRoom(guestPage, { baseUrl, name: guestName, room: roomName, useTap: true });
    await admitWaitingGuests(hostPage, 1, 25_000);
    await waitForInCall(guestPage, platform);

    // Wait for both directions to be connected + audio/video live
    const readyDeadline = Date.now() + 25_000;
    while (Date.now() < readyDeadline) {
      const [hPeers, gPeers] = await Promise.all([
        hostPage.evaluate(() => window.__mobileSoak.sampleAll()),
        guestPage.evaluate(() => window.__mobileSoak.sampleAll()),
      ]);
      const hGuest = findByLabel(hPeers, guestName) || hPeers[0];
      const gHost = findByLabel(gPeers, "LehrerHost") || gPeers[0];
      if (
        hGuest && gHost &&
        hGuest.connectionState === "connected" && gHost.connectionState === "connected" &&
        hGuest.video?.width >= 320 && gHost.video?.width >= 320 &&
        hGuest.audio?.rmsDb > -45 && gHost.audio?.rmsDb > -45
      ) {
        break;
      }
      await sleep(500);
    }

    await Promise.all([
      hostPage.screenshot({ path: join(opts.outDir, `host-${platform}-start.png`) }),
      guestPage.screenshot({ path: join(opts.outDir, `${platform}-start.png`) }),
    ]);

    const hostToGuest = [];
    const guestToHost = [];
    const touch = {
      joinedViaUi: true,
      enteredFullscreen: false,
      exitedFullscreen: false,
      appAliveAfterFullscreen: false,
      rotatedPortraitLandscape: false,
      maxHorizontalOverflowPx: 0,
      screenshots: [`${platform}-start.png`],
    };

    const startedAtMs = Date.now();
    const startPerf = performance.now();
    const targetMs = opts.durationSec * 1000;
    const intervalMs = opts.intervalSec * 1000;
    let didFullscreen = false;
    let didRotate = false;
    let didFault = false;
    let tick = 0;

    async function collectPairTick() {
      const elapsedMs = Math.round(performance.now() - startPerf);
      const [hPeers, gPeers] = await Promise.all([
        hostPage.evaluate(() => window.__mobileSoak.sampleAll()).catch(() => []),
        guestPage.evaluate(() => window.__mobileSoak.sampleAll()).catch(() => []),
      ]);
      const hGuest = findByLabel(hPeers, guestName) || hPeers[0] || null;
      const gHost = findByLabel(gPeers, "LehrerHost") || gPeers[0] || null;
      const h2g = normalizeSample(gHost, elapsedMs);
      const g2h = normalizeSample(hGuest, elapsedMs);
      hostToGuest.push(h2g);
      guestToHost.push(g2h);
      await appendFile(ndjsonPath, JSON.stringify({ platform, elapsedMs, hostToGuest: h2g, guestToHost: g2h }) + "\n");
      return elapsedMs;
    }

    while (true) {
      const elapsedMs = await collectPairTick();
      const elapsedSec = elapsedMs / 1000;

      if (opts.fault !== "none" && opts.faultTarget === platform && !didFault && elapsedSec >= opts.faultAfterSec) {
        didFault = true;
        await guestPage.evaluate((f) => window.__mobileSoak.triggerFault(f), opts.fault);
        console.log(`[A884-SOAK] Fault injected at ${elapsedSec.toFixed(1)}s: ${platform}:${opts.fault}`);
      } else if (opts.fault !== "none" && opts.faultTarget === "host" && !didFault && elapsedSec >= opts.faultAfterSec) {
        didFault = true;
        await hostPage.evaluate((f) => window.__mobileSoak.triggerFault(f), opts.fault);
        console.log(`[A884-SOAK] Fault injected at ${elapsedSec.toFixed(1)}s: host:${opts.fault}`);
      }

      if (!didFullscreen && opts.fault === "none" && elapsedMs >= Math.min(targetMs * 0.25, 8_000)) {
        didFullscreen = true;
        const fs = await performTouchFullscreen(guestPage, opts.outDir, platform, collectPairTick, null, 2);
        Object.assign(touch, fs);
        touch.screenshots.push(...fs.fullscreenScreenshots);
        console.log(
          `[A884-SOAK] Touch-Vollbild (${platform}): ${fs.fullscreenWidthBefore}x${fs.fullscreenHeightBefore}->${fs.fullscreenWidthDuring}x${fs.fullscreenHeightDuring}`
        );
      }

      if (!didRotate && didFullscreen && opts.fault === "none" && elapsedMs >= Math.min(targetMs * 0.6, 16_000)) {
        didRotate = true;
        const rot = await performRotation(guestPage, opts.outDir, platform, collectPairTick);
        touch.rotatedPortraitLandscape = rot.rotatedPortraitLandscape;
        touch.maxHorizontalOverflowPx = rot.maxHorizontalOverflowPx;
        touch.screenshots.push(rot.screenshot);
        console.log(`[A884-SOAK] Drehung Hoch<->Quer (${platform}): overflow=${rot.maxHorizontalOverflowPx}px`);
      }

      if (elapsedMs >= targetMs) break;
      tick++;
      const nextDue = startPerf + tick * intervalMs;
      await sleep(Math.max(150, Math.min(intervalMs, nextDue - performance.now())));
    }

    const endedAtMs = Date.now();
    await Promise.all([
      hostPage.screenshot({ path: join(opts.outDir, `host-${platform}-end.png`) }),
      guestPage.screenshot({ path: join(opts.outDir, `${platform}-end.png`) }),
    ]);
    touch.screenshots.push(`${platform}-end.png`);

    const [hErrs, gErrs] = await Promise.all([
      hostPage.evaluate(() => window.__mobileSoak.pageErrors()).catch(() => []),
      guestPage.evaluate(() => window.__mobileSoak.pageErrors()).catch(() => []),
    ]);

    return { hostToGuest, guestToHost, touch, startedAtMs, endedAtMs, errors: [...hErrs, ...gErrs] };
  } finally {
    await guestCtx.close().catch(() => {});
    await hostCtx.close().catch(() => {});
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  await mkdir(opts.outDir, { recursive: true });
  const pw = loadPlaywright();
  const androidEmulator = process.env.A884_ANDROID_EMULATOR === "1";
  const baseUrl = opts.base;
  const allowedOrigin = "https://connect.8020musicschool.com:8443";
  if (baseUrl !== allowedOrigin) throw new Error("Only Connect staging is allowed.");
  const buildSha = process.env.A884_EXPECTED_BUILD;
  async function verifyStagingBuild() {
    const buildResponse = await fetch(new URL("/build-commit.txt", allowedOrigin), {
      redirect: "error", cache: "no-store",
    });
    const buildMarker = (await buildResponse.text()).trim();
    if (!buildResponse.ok || !/^[a-f0-9]{40}$/.test(buildSha || "") ||
        (buildMarker !== buildSha && buildMarker !== buildSha.slice(0, 8))) {
      throw new Error("Unexpected staging build.");
    }
  }
  await verifyStagingBuild();

  const lessonId = opts.lessonId && /^[a-f0-9]{32}$/i.test(opts.lessonId)
    ? opts.lessonId.toLowerCase()
    : randomBytes(16).toString("hex");
  const roomName = opts.room || `qa-soak-${lessonId.slice(0, 10)}`;

  if (["host", "webkit", "host-webkit", "android"].includes(opts.splitRole)) {
    await runSplitRunner({ opts, pw, allowedOrigin, baseUrl, buildSha, verifyStagingBuild, lessonId, roomName });
    return;
  }

  const androidDevice = androidEmulator ? (await pw._android.devices())[0] : null;
  if (androidEmulator && !androidDevice) throw new Error("Android emulator unavailable.");
  if (androidDevice) prepareAndroidEmulatorForChrome();
  const androidChromePackages = androidDevice
    ? execFileSync("adb", ["shell", "pm", "path", "com.android.chrome"], { encoding: "utf8" })
      .trim().split(/\r?\n/).map(line => line.replace(/^package:/, ""))
    : [];
  const androidVersion = androidDevice ? {
    model: androidDevice.model(),
    system: execFileSync("adb", ["shell", "getprop", "ro.build.version.release"], { encoding: "utf8" }).trim(),
    chromium: execFileSync("adb", ["shell", "dumpsys", "package", "com.android.chrome"], { encoding: "utf8" })
      .match(/versionName=([^\s]+)/)?.[1],
    packages: androidChromePackages.map(path => {
      const digest = execFileSync("adb", ["shell", "sha256sum", path], { encoding: "utf8" })
        .match(/^[0-9a-f]{64}/)?.[0];
      return { file: path.split("/").at(-1), sha256: digest };
    }),
  } : null;

  const chromeArgs = [
    "--autoplay-policy=no-user-gesture-required",
    "--allow-loopback-in-peer-connection",
    "--disable-features=WebRtcHideLocalIpsWithMdns",
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
    "--use-mock-keychain",
    "--password-store=basic",
    "--disable-dev-shm-usage",
    "--disable-gpu-compositing",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
    "--disable-backgrounding-occluded-windows",
    ...(process.env.SOAK_REAL_AUDIO_CLOCK === "1" ? [] : ["--disable-audio-output"]),
    ...(process.platform === "linux" ? ["--no-sandbox"] : []),
  ];

  async function launchChromium() {
    try {
      return await pw.chromium.launch({ channel: "chrome", headless: true, args: chromeArgs });
    } catch {
      return await pw.chromium.launch({ headless: true, args: chromeArgs });
    }
  }

  // Separate browser processes per participant avoid shared audio-service clock contention
  // (e.g. macOS CoreAudio freezing AudioContext.currentTime when 3 contexts share 1 browser).
  const ownedBrowsers = [];
  const hostBrowser = await launchChromium();
  ownedBrowsers.push(hostBrowser);
  const androidBrowser = androidDevice ? null : await launchChromium();
  if (androidBrowser) ownedBrowsers.push(androidBrowser);
  let iosBrowser = null;
  let iosEngineUsed = "chromium-ios-profile";
  if (opts.iosEngine === "webkit") {
    try {
      iosBrowser = await pw.webkit.launch({ headless: process.env.A884_REQUIRE_WEBKIT !== "1" });
      ownedBrowsers.push(iosBrowser);
      iosEngineUsed = "webkit-ios-profile";
    } catch (error) {
      if (process.env.A884_REQUIRE_WEBKIT === "1") {
        await Promise.all(ownedBrowsers.map((browser) => browser.close()));
        throw new Error("Required WebKit engine could not start", { cause: error });
      }
      iosBrowser = await launchChromium();
      ownedBrowsers.push(iosBrowser);
      iosEngineUsed = "chromium-ios-profile-fallback";
    }
  } else {
    iosBrowser = await launchChromium();
    ownedBrowsers.push(iosBrowser);
  }

  const ndjsonPath = join(opts.outDir, "samples.ndjson");
  await writeFile(ndjsonPath, "");

  const androidUA =
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
  const iosUA =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

  let cleanupHost = null;
  let ownedAndroidContext = null;
  try {
    console.log(
      `[A884-SOAK] Start profile=${opts.profile} topology=${opts.topology} duration=${opts.durationSec}s iosEngine=${iosEngineUsed} fault=${opts.fault}`
    );

    let directions;
    let touchData;
    let startedAtMs;
    let endedAtMs;
    let iosTimes;
    let androidTimes;
    let allErrors = [];

    if (opts.topology === "pairwise") {
      const aLeg = await runPairwiseLeg({
        platform: "android",
        guestName: "AndroidSchueler",
        guestFreq: 550,
        guestColor: "#15803d",
        guestLabel: "ANDROID",
        guestUA: androidUA,
        hostBrowser,
        guestBrowser: androidBrowser,
        baseUrl,
        allowedOrigin,
        roomName: `${roomName}-android`,
        opts,
        ndjsonPath,
      });
      const iLeg = await runPairwiseLeg({
        platform: "ios",
        guestName: "iPhoneSchueler",
        guestFreq: 660,
        guestColor: "#c2410c",
        guestLabel: "IPHONE",
        guestUA: iosUA,
        hostBrowser,
        guestBrowser: iosBrowser,
        baseUrl,
        allowedOrigin,
        roomName: `${roomName}-ios`,
        opts,
        ndjsonPath,
      });
      directions = {
        hostToAndroid: aLeg.hostToGuest,
        androidToHost: aLeg.guestToHost,
        hostToIos: iLeg.hostToGuest,
        iosToHost: iLeg.guestToHost,
      };
      touchData = { android: aLeg.touch, ios: iLeg.touch };
      androidTimes = { startedAtMs: aLeg.startedAtMs, endedAtMs: aLeg.endedAtMs };
      iosTimes = { startedAtMs: iLeg.startedAtMs, endedAtMs: iLeg.endedAtMs };
      startedAtMs = aLeg.startedAtMs;
      endedAtMs = iLeg.endedAtMs;
      allErrors = [...aLeg.errors, ...iLeg.errors];
    } else {
      const hostCtx = await hostBrowser.newContext({ viewport: { width: 1280, height: 800 } });
      await blockThirdParty(hostCtx, allowedOrigin);
      if (opts.requireWebKitPcm) {
        await hostCtx.addInitScript((origin) => {
          if (location.origin === origin) localStorage.setItem("8020-auto-opus", "0");
        }, allowedOrigin);
      }
      await hostCtx.addInitScript(
        `window.__mobileSoakCfg = ${JSON.stringify({
          role: "host",
          freq: 440,
          width: 480,
          height: 270,
          fps: 12,
          color: "#1d4ed8",
          label: "HOST",
          fault: opts.faultTarget === "host" ? opts.fault : "none",
        })};\n${probeSource}`
      );
      const androidCtx = androidDevice ? await androidDevice.launchBrowser({
        permissions: ["camera", "microphone"],
        args: [
          "--autoplay-policy=no-user-gesture-required",
          "--disable-background-timer-throttling",
          "--no-first-run",
          "--no-default-browser-check",
          "--disable-fre",
        ],
      }) : await androidBrowser.newContext({
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
        userAgent: androidUA,
      });
      if (androidDevice) ownedAndroidContext = androidCtx;
      await blockThirdParty(androidCtx, allowedOrigin);
      await androidCtx.addInitScript(
        `window.__mobileSoakCfg = ${JSON.stringify({
          role: "android",
          freq: 550,
          width: 320,
          height: 240,
          fps: 12,
          color: "#15803d",
          label: "ANDROID",
          fault: opts.faultTarget === "android" ? opts.fault : "none",
        })};\n${probeSource}`
      );
      const iosCtx = await iosBrowser.newContext({
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
        userAgent: iosUA,
      });
      await blockThirdParty(iosCtx, allowedOrigin);
      await iosCtx.addInitScript(
        `window.__mobileSoakCfg = ${JSON.stringify({
          role: "ios",
          freq: 660,
          width: 320,
          height: 240,
          fps: 12,
          color: "#c2410c",
          label: "IPHONE",
          fault: opts.faultTarget === "ios" ? opts.fault : "none",
        })};\n${probeSource}`
      );

      const [hostPage, androidPage, iosPage] = await Promise.all([
        hostCtx.newPage(),
        androidDevice ? Promise.resolve(androidCtx.pages()[0]) : androidCtx.newPage(),
        iosCtx.newPage(),
      ]);

      if (androidDevice) {
        androidTouchSessions.set(androidPage, await androidCtx.newCDPSession(androidPage));
      }
      await joinRoom(hostPage, { baseUrl, name: "LehrerHost", room: roomName, useTap: false });
      cleanupHost = hostPage;
      await waitForInCall(hostPage, "host");
      for (const [platform, page, name] of [
        ["android", androidPage, "AndroidSchueler"],
        ["ios", iosPage, "iPhoneSchueler"],
      ]) {
        await joinRoom(page, { baseUrl, name, room: roomName, useTap: true });
        const admitted = await admitWaitingGuests(hostPage, 1, 25_000);
        console.log(`[A884-SOAK] Host clicked the waiting-room admit control for ${platform}: ${admitted === 1}`);
        await waitForInCall(page, platform, 45_000);
      }

      const readyDeadline = Date.now() + 35_000;
      while (Date.now() < readyDeadline) {
        const [hPeers, aPeers, iPeers] = await Promise.all([
          hostPage.evaluate(() => window.__mobileSoak.sampleAll()),
          androidPage.evaluate(() => window.__mobileSoak.sampleAll()),
          iosPage.evaluate(() => window.__mobileSoak.sampleAll()),
        ]);
        const hAndroid = findByLabel(hPeers, "AndroidSchueler");
        const hIos = findByLabel(hPeers, "iPhoneSchueler");
        const aHost = findByLabel(aPeers, "LehrerHost") || (aPeers.length === 1 ? aPeers[0] : null);
        const iHost = findByLabel(iPeers, "LehrerHost") || (iPeers.length === 1 ? iPeers[0] : null);
        if ([hAndroid, hIos, aHost, iHost].every((p) => p && p.connectionState === "connected" && p.video?.width >= 320 && p.audio?.rmsDb > -45)) {
          break;
        }
        await sleep(600);
      }

      async function takeDiagnosticScreenshot(page, name, device = null) {
        try {
          await captureScreen(page, join(opts.outDir, name), device);
          return name;
        } catch {
          console.log(`[A884-SOAK] Screenshot unavailable: ${name}`);
          return null;
        }
      }

      const [, androidStart, iosStart] = await Promise.all([
        takeDiagnosticScreenshot(hostPage, "host-start.png"),
        takeDiagnosticScreenshot(androidPage, "android-start.png", androidDevice),
        takeDiagnosticScreenshot(iosPage, "ios-start.png"),
      ]);

      directions = { hostToAndroid: [], androidToHost: [], hostToIos: [], iosToHost: [], iosToAndroid: [], androidToIos: [] };
      touchData = {
        android: { joinedViaUi: true, screenshots: [androidStart].filter(Boolean) },
        ios: { joinedViaUi: true, screenshots: [iosStart].filter(Boolean) },
      };

      if (opts.fault === "none") {
        for (const [platform, page, device] of [
          ["android", androidPage, androidDevice],
          ["ios", iosPage, null],
        ]) {
          try {
            const fullscreen = await performTouchFullscreen(page, opts.outDir, platform, null, device);
            Object.assign(touchData[platform], fullscreen);
            touchData[platform].screenshots.push(...fullscreen.fullscreenScreenshots);
            console.log(`[A884-SOAK] ${platform} fullscreen ${fullscreen.fullscreenWidthBefore}×${fullscreen.fullscreenHeightBefore} → ${fullscreen.fullscreenWidthDuring}×${fullscreen.fullscreenHeightDuring}`);
          } catch (error) {
            if (error instanceof AndroidAnrError) throw error;
            console.log(`[A884-SOAK] ${platform} fullscreen did not complete (${error.name})`);
          }
          try {
            const rotation = await performRotation(page, opts.outDir, platform, null, device);
            touchData[platform].rotatedPortraitLandscape = rotation.rotatedPortraitLandscape;
            touchData[platform].maxHorizontalOverflowPx = rotation.maxHorizontalOverflowPx;
            touchData[platform].screenshots.push(rotation.screenshot);
            console.log(`[A884-SOAK] ${platform} rotation=${rotation.rotatedPortraitLandscape}, overflow=${rotation.maxHorizontalOverflowPx}px`);
          } catch (error) {
            console.log(`[A884-SOAK] ${platform} rotation did not complete (${error.name})`);
          }
        }
        await sleep(6000);
      }

      const switches = {};
      if (process.env.A884_REQUIRE_WEBKIT === "1" && androidDevice) {
        const activity = () => execFileSync("adb", ["shell", "dumpsys", "activity", "activities"], { encoding: "utf8" })
          .split("\n").find((line) => /topResumedActivity=/.test(line))?.includes("com.android.chrome") ?? null;
        const adb = (...args) => execFileSync("adb", args, { stdio: "ignore", timeout: 8000 });
        const chromeBefore = activity();
        adb("shell", "input", "keyevent", "KEYCODE_HOME");
        await sleep(2500);
        const chromeInBackground = activity();
        adb("shell", "monkey", "-p", "com.android.chrome", "-c", "android.intent.category.LAUNCHER", "1");
        await sleep(2500);
        switches.android = { chromeBefore, chromeInBackground, chromeAfter: activity() };

        const visibilityBefore = await iosPage.evaluate(() => document.visibilityState);
        const otherTab = await iosCtx.newPage();
        try {
          await otherTab.bringToFront();
          await sleep(2000);
          switches.ios = { visibilityBefore, visibilityDuring: await iosPage.evaluate(() => document.visibilityState) };
        } finally {
          await otherTab.close();
          await iosPage.bringToFront();
        }
        switches.ios.visibilityAfter = await iosPage.evaluate(() => document.visibilityState);
        for (const [platform, page] of [["android", androidPage], ["ios", iosPage]]) {
          switches[platform].inCallAfter = await page.evaluate(() => document.body.classList.contains("in-call"));
        }
        console.log(`[A884-SOAK] Browser background/foreground observations: ${JSON.stringify(switches)}`);
      }
      await writeFile(join(opts.outDir, "interaction-receipt.json"), JSON.stringify({ touchData, switches }, null, 2));

      const pages = [hostPage, androidPage, iosPage];
      const labels = ["host", "android", "ios-profile"];
      const startReferenceClocks = await Promise.all(pages.map((page, index) => page.evaluate(async () => {
        const clock = new AudioContext();
        clock.__isSoakSynth = true;
        const tone = clock.createOscillator();
        const silent = clock.createGain();
        silent.gain.value = 0;
        tone.connect(silent).connect(clock.destination);
        tone.start();
        window.__a884ReferenceClock = clock;
        await Promise.race([
          clock.resume(),
          new Promise((_, reject) => setTimeout(() => reject(new Error("Reference audio clock suspended")), 7000)),
        ]);
        return [performance.now(), clock.currentTime];
      }).catch(() => {
        console.log(`[A884-SOAK] Reference audio clock ${labels[index]} did not start`);
        return null;
      })));

      startedAtMs = Date.now();
      const startPerf = performance.now();
      const targetMs = opts.durationSec * 1000;
      const intervalMs = opts.intervalSec * 1000;
      let didFault = false;
      let lastLogSec = -60;
      let tick = 0;

      async function collectOneTick() {
        const elapsedMs = Math.round(performance.now() - startPerf);
        const sampledAtMs = Date.now();
        const evidence = await Promise.all(pages.map(page => page.evaluate(async () => {
          const probe = window.__mobileSoak;
          return { source: probe.sampleSource(), appAudio: probe.sampleAppAudio(), peers: await probe.sampleAll() };
        }).catch(() => null)));
        const [hPeers, aPeers, iPeers] = evidence.map(sample => sample?.peers ?? []);
        const row = {
          elapsedMs,
          sampledAtMs,
          endpoints: Object.fromEntries(labels.map((label, index) => {
            const sample = evidence[index];
            return [label, sample ? { source: sample.source, appAudio: sample.appAudio } : null];
          })),
          hostToAndroid: normalizeSample(findByLabel(aPeers, "LehrerHost") || (aPeers.length === 1 ? aPeers[0] : null), elapsedMs),
          androidToHost: normalizeSample(findByLabel(hPeers, "AndroidSchueler"), elapsedMs),
          hostToIos: normalizeSample(findByLabel(iPeers, "LehrerHost") || (iPeers.length === 1 ? iPeers[0] : null), elapsedMs),
          iosToHost: normalizeSample(findByLabel(hPeers, "iPhoneSchueler"), elapsedMs),
          iosToAndroid: normalizeSample(findByLabel(aPeers, "iPhoneSchueler"), elapsedMs),
          androidToIos: normalizeSample(findByLabel(iPeers, "AndroidSchueler"), elapsedMs),
        };
        row.iosToHost.audio.senderMode = row.endpoints["ios-profile"]?.appAudio?.mode ?? null;
        directions.iosToAndroid.push(row.iosToAndroid);
        directions.androidToIos.push(row.androidToIos);
        directions.hostToAndroid.push(row.hostToAndroid);
        directions.androidToHost.push(row.androidToHost);
        directions.hostToIos.push(row.hostToIos);
        directions.iosToHost.push(row.iosToHost);
        await appendFile(ndjsonPath, JSON.stringify(row) + "\n");
        return elapsedMs;
      }

      while (true) {
        const elapsedMs = await collectOneTick();
        const elapsedSec = elapsedMs / 1000;

        if (opts.fault !== "none" && !didFault && elapsedSec >= opts.faultAfterSec) {
          didFault = true;
          const targetPage = opts.faultTarget === "host" ? hostPage : opts.faultTarget === "ios" ? iosPage : androidPage;
          await targetPage.evaluate((f) => window.__mobileSoak.triggerFault(f), opts.fault);
          console.log(`[A884-SOAK] Fault injected at ${elapsedSec.toFixed(1)}s: ${opts.faultTarget}:${opts.fault}`);
        }

        if (elapsedSec - lastLogSec >= 60) {
          lastLogSec = elapsedSec;
          const lastA = directions.hostToAndroid.at(-1);
          const lastI = directions.hostToIos.at(-1);
          console.log(`[A884-SOAK] t=${elapsedSec.toFixed(0)}s/${opts.durationSec}s | H->A ${lastA?.audio?.rmsDb}dBFS @${lastA?.audio?.freqHz}Hz v=${lastA?.video?.width}x${lastA?.video?.height} | H->I ${lastI?.audio?.rmsDb}dBFS @${lastI?.audio?.freqHz}Hz v=${lastI?.video?.width}x${lastI?.video?.height}`);
        }

        if (elapsedMs >= targetMs) break;
        tick++;
        const nextDue = startPerf + tick * intervalMs;
        await sleep(Math.max(150, Math.min(intervalMs, nextDue - performance.now())));
      }

      endedAtMs = Date.now();
      const endReferenceClocks = await Promise.all(pages.map(page => page.evaluate(() => {
        const clock = window.__a884ReferenceClock;
        if (!clock || clock.state !== "running") return null;
        const sample = [performance.now(), clock.currentTime];
        void clock.close().catch(() => {});
        return sample;
      }).catch(() => null)));
      for (const [index, label] of labels.entries()) {
        if (!startReferenceClocks[index] || !endReferenceClocks[index]) {
          console.log(`[A884-SOAK] Reference audio clock ${label}: unavailable`);
          continue;
        }
        const [startWall, startAudio] = startReferenceClocks[index];
        const [endWall, endAudio] = endReferenceClocks[index];
        const drift = ((endAudio - startAudio) / ((endWall - startWall) / 1000) - 1) * 100;
        console.log(`[A884-SOAK] Reference audio clock ${label}: ${drift.toFixed(3)}%`);
      }
      console.log("[A884-SOAK] Android Chrome version:", JSON.stringify(androidVersion));
      androidTimes = { startedAtMs, endedAtMs };
      iosTimes = { startedAtMs, endedAtMs };
      const [, androidEnd, iosEnd] = await Promise.all([
        takeDiagnosticScreenshot(hostPage, "host-end.png"),
        takeDiagnosticScreenshot(androidPage, "android-end.png", androidDevice),
        takeDiagnosticScreenshot(iosPage, "ios-end.png"),
      ]);
      if (androidEnd) touchData.android.screenshots.push(androidEnd);
      if (iosEnd) touchData.ios.screenshots.push(iosEnd);

      const [hErrs, aErrs, iErrs] = await Promise.all([
        hostPage.evaluate(() => window.__mobileSoak.pageErrors()).catch(() => []),
        androidPage.evaluate(() => window.__mobileSoak.pageErrors()).catch(() => []),
        iosPage.evaluate(() => window.__mobileSoak.pageErrors()).catch(() => []),
      ]);
      allErrors = [...hErrs, ...aErrs, ...iErrs];
    }

    const report = {
      schemaVersion: 1,
      profile: opts.profile,
      lessonId,
      topology: opts.topology,
      build: buildSha,
      baseUrl: opts.base === "local" ? "http://127.0.0.1" : allowedOrigin,
      startedAtMs,
      endedAtMs,
      durationSec: Number(((endedAtMs - startedAtMs) / 1000).toFixed(2)),
      sampleIntervalMs: opts.intervalSec * 1000,
      fault: opts.fault,
      pageErrors: allErrors.length,
      platforms: {
        ios: {
          platform: "ios",
          runtime: "engine-simulation",
          engine: iosEngineUsed,
          applicationId: SOAK_LIMITS.requiredApplicationId,
          build: buildSha,
          packageSha256: null,
          ...iosTimes,
          touch: touchData.ios,
        },
        android: {
          platform: "android",
          runtime: "engine-simulation",
          engine: androidDevice ? "android-emulator-chrome" : "chromium-android-profile",
          version: androidVersion,
          applicationId: SOAK_LIMITS.requiredApplicationId,
          build: buildSha,
          packageSha256: null,
          ...androidTimes,
          touch: touchData.android,
        },
      },
      directions,
    };

    await verifyStagingBuild();
    const evaluation = evaluateSoakReport(report, {
      gate: opts.strictGate ? "release" : "diagnostic",
      expectedBuild: buildSha,
      minDurationSec: opts.durationSec,
      requireWebKitPcm: opts.requireWebKitPcm,
    });

    await writeFile(join(opts.outDir, "report.json"), JSON.stringify(report, null, 2));
    await writeFile(join(opts.outDir, "evaluation.json"), JSON.stringify(evaluation, null, 2));

    const lines = [
      `# A884 Mobile-Soak Bericht (${opts.profile} · ${opts.topology})`,
      `- Build: \`${buildSha}\``,
      `- Dauer: \`${report.durationSec}s\` (Soll je Strecke: \`${opts.durationSec}s\`)`,
      `- iOS-Engine: \`${iosEngineUsed}\` · Android-Engine: \`${report.platforms.android.engine}\``,
      `- Fault: \`${opts.fault}\``,
      `- Web-Engine-Soak: **${evaluation.webEngineSoakPassed ? "BESTANDEN" : "FEHLGESCHLAGEN"}**`,
      `- Natives 45-Minuten-Release-Tor: **${evaluation.nativeReleaseGatePassed ? "BESTANDEN" : "OFFEN/NICHT ERFÜLLT"}**`,
      `- Fehler (${evaluation.failures.length}): ${evaluation.failures.length ? evaluation.failures.join(", ") : "keine"}`,
      `- Release-Tor-Blocker (${evaluation.releaseFailures.length}): ${evaluation.releaseFailures.length ? evaluation.releaseFailures.join(", ") : "keine"}`,
      "",
      "## Messwerte je Richtung",
      ...Object.entries(evaluation.directions).map(
        ([k, m]) => {
          const resolutions = [...new Set(directions[k].map(({ video }) =>
            `${video?.width ?? 0}×${video?.height ?? 0}`
          ))].sort().join(", ");
          return `- **${k}**: ${m.samples} Samples (${m.durationSec}s, maxGap=${m.maxGapMs}ms), RMS min=${m.minRmsDb} / med=${m.medianRmsDb} dBFS, Peak=${m.maxPeakDb} dBFS, Pitch in Band=${m.pitchInBandPct}%, Jitter p95=${m.p95BufferMs}ms, Conceal p95=${m.p95ConcealmentPct}%, ClockDrift=${m.clockDriftPct}%, Video ${resolutions} px, fps=${m.avgFps}, PixelDelta med=${m.medianPixelDelta}, Freeze max=${m.maxFreezeMs}ms`;
        }
      ),
    ];
    await writeFile(join(opts.outDir, "summary.md"), lines.join("\n") + "\n");
    console.log(lines.join("\n"));

    process.exitCode = evaluation.ok ? 0 : 1;
  } finally {
    if (cleanupHost && await cleanupHost.locator("#end-room").isVisible().catch(() => false)) {
      try {
        await cleanupHost.locator("#end-room").click({ timeout: 3000 });
        await cleanupHost.locator("#confirm-end-room").click({ timeout: 3000 });
        await cleanupHost.locator("#session").waitFor({ state: "hidden", timeout: 5000 });
        console.log("[A884-SOAK] Temporary room ended.");
      } catch {
        console.log("[A884-SOAK] Could not verify room termination through the host UI.");
      }
    }
    await Promise.all(ownedBrowsers.map((b) => b.close().catch(() => {})));
    if (ownedAndroidContext) await ownedAndroidContext.close().catch(() => {});
    if (androidDevice) await androidDevice.close().catch(() => {});
  }
}

const SPLIT_INTERACTION_WINDOW_MS = 180_000;
const SPLIT_MEASURE_CUSHION_SEC = 15;
const SPLIT_WAIT_FOR_PEER_MS = 25 * 60_000;

function checkAnySiblingJobFailed(siblingJobNames) {
  const repo = process.env.GITHUB_REPOSITORY;
  const runId = process.env.GITHUB_RUN_ID;
  const attempt = process.env.GITHUB_RUN_ATTEMPT || "1";
  if (!repo || !runId || !process.env.GH_TOKEN) return false;
  try {
    const raw = execFileSync(
      "gh",
      ["api", `repos/${repo}/actions/runs/${runId}/attempts/${attempt}/jobs?per_page=100`],
      { encoding: "utf8", timeout: 10_000 }
    );
    const data = JSON.parse(raw);
    for (const name of siblingJobNames) {
      const sibling = (data.jobs || []).find((job) => job.name === name);
      if (sibling && sibling.status === "completed" && sibling.conclusion !== "success") {
        return `Sibling job ${name} ended with ${sibling.conclusion}`;
      }
    }
  } catch {}
  return false;
}

function checkSiblingJobFailed(siblingJobName) {
  return checkAnySiblingJobFailed([siblingJobName]);
}

// Bounds the start of Chrome: run 53267776392 stood still for 40 minutes on an idle runner between
// the lobby check and the first sign of the guest, most likely here.
// Only the start of Chrome is retried, before the guest joins. Nothing that is measured is repeated.
async function launchAndroidChrome(pw, device, options, { attempts = 3, timeoutMs = 90_000 } = {}) {
  for (let attempt = 1; ; attempt++) {
    let timer;
    const launch = device.launchBrowser(options);
    try {
      const context = await Promise.race([
        launch,
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error(`Chrome did not start within ${timeoutMs / 1000}s`)), timeoutMs);
        }),
      ]);
      console.log(`[A884-SOAK] android Chrome started (attempt ${attempt})`);
      return { device, context };
    } catch (error) {
      console.log(`[A884-SOAK] android Chrome start failed (attempt ${attempt}/${attempts}): ${error.message.split("\n")[0]}`);
      if (attempt >= attempts) throw error;
      launch.then((late) => late.close()).catch(() => {});
      await Promise.race([device.close().catch(() => {}), sleep(5000)]);
      execFileSync("adb", ["shell", "am", "force-stop", "com.android.chrome"], { timeout: 15_000 });
      device = (await pw._android.devices())[0];
      if (!device) throw new Error("Android emulator unavailable after a failed Chrome start.");
    } finally {
      clearTimeout(timer);
    }
  }
}

async function waitForStagingConnected(allowedOrigin, minConnected, siblingJobs, label) {
  const deadline = Date.now() + SPLIT_WAIT_FOR_PEER_MS;
  let lastLog = 0;
  let lastSiblingCheck = 0;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(new URL("/api/health", allowedOrigin), { redirect: "error", cache: "no-store" });
      if (res.ok) {
        const health = await res.json();
        if (Number(health?.connected) >= minConnected) {
          console.log(`[A884-SOAK] ${label}: staging connected=${health.connected} (>= ${minConnected})`);
          return;
        }
      }
    } catch {}
    const now = Date.now();
    if (now - lastLog >= 30_000) {
      lastLog = now;
      console.log(`[A884-SOAK] ${label}: waiting for staging connected >= ${minConnected}...`);
    }
    if (now - lastSiblingCheck >= 15_000) {
      lastSiblingCheck = now;
      const failure = checkAnySiblingJobFailed(siblingJobs);
      if (failure) throw new Error(failure);
    }
    await sleep(3000);
  }
  throw new Error(`${label}: timed out waiting for staging connected >= ${minConnected}`);
}

async function sampleRtpClock(page) {
  const before = Date.now();
  const pageMs = await page.evaluate(() => performance.timeOrigin + performance.now()).catch(() => null);
  const after = Date.now();
  return pageMs === null ? null : {
    offsetMs: (before + after) / 2 - pageMs,
    uncertaintyMs: (after - before) / 2,
  };
}

async function readDiagnostics(page, modules) {
  const state = await page.evaluate(() => window.__soakDiagnostic?.state ?? null).catch(() => null);
  return { modules, state };
}

async function readJoinTrace(page) {
  return page.evaluate(() => window.__mobileSoak.joinTrace()).catch(() => null);
}

async function startReferenceClocks(pages, labels) {
  return Promise.all(pages.map((page, index) => page.evaluate(async () => {
    const clock = new AudioContext();
    clock.__isSoakSynth = true;
    const tone = clock.createOscillator();
    const silent = clock.createGain();
    silent.gain.value = 0;
    tone.connect(silent).connect(clock.destination);
    tone.start();
    window.__a884ReferenceClock = clock;
    await Promise.race([
      clock.resume(),
      new Promise((_, reject) => setTimeout(() => reject(new Error("Reference audio clock suspended")), 7000)),
    ]);
    return [performance.now(), clock.currentTime];
  }).catch(() => {
    console.log(`[A884-SOAK] Reference audio clock ${labels[index]} did not start`);
    return null;
  })));
}

async function finishReferenceClocks(pages, labels, startReferenceClocks) {
  const endReferenceClocks = await Promise.all(pages.map((page) => page.evaluate(() => {
    const clock = window.__a884ReferenceClock;
    if (!clock || clock.state !== "running") return null;
    const sample = [performance.now(), clock.currentTime];
    void clock.close().catch(() => {});
    return sample;
  }).catch(() => null)));
  for (const [index, label] of labels.entries()) {
    if (!startReferenceClocks[index] || !endReferenceClocks[index]) {
      console.log(`[A884-SOAK] Reference audio clock ${label}: unavailable`);
      continue;
    }
    const [startWall, startAudio] = startReferenceClocks[index];
    const [endWall, endAudio] = endReferenceClocks[index];
    const drift = ((endAudio - startAudio) / ((endWall - startWall) / 1000) - 1) * 100;
    console.log(`[A884-SOAK] Reference audio clock ${label}: ${drift.toFixed(3)}%`);
  }
}

async function runSplitRunner({ opts, pw, allowedOrigin, baseUrl, buildSha, verifyStagingBuild, lessonId, roomName }) {
  const iosUA =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
  const measureDurationSec = opts.durationSec + SPLIT_MEASURE_CUSHION_SEC;

  async function takeDiagnosticScreenshot(page, name, device = null) {
    try {
      await captureScreen(page, join(opts.outDir, name), device);
      return name;
    } catch {
      console.log(`[A884-SOAK] Screenshot unavailable: ${name}`);
      return null;
    }
  }

  if (opts.splitRole === "host") {
    const chromeArgs = [
      "--autoplay-policy=no-user-gesture-required",
      "--allow-loopback-in-peer-connection",
      "--disable-features=WebRtcHideLocalIpsWithMdns",
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      "--use-mock-keychain",
      "--password-store=basic",
      "--disable-dev-shm-usage",
      "--disable-gpu-compositing",
      "--disable-background-timer-throttling",
      "--disable-renderer-backgrounding",
      "--disable-backgrounding-occluded-windows",
      ...(process.env.SOAK_REAL_AUDIO_CLOCK === "1" ? [] : ["--disable-audio-output"]),
      ...(process.platform === "linux" ? ["--no-sandbox"] : []),
    ];
    let hostBrowser;
    try {
      hostBrowser = await pw.chromium.launch({ channel: "chrome", headless: true, args: chromeArgs });
    } catch {
      hostBrowser = await pw.chromium.launch({ headless: true, args: chromeArgs });
    }
    let cleanupHost = null;
    const ndjsonPath = join(opts.outDir, "host-samples.ndjson");
    await writeFile(ndjsonPath, "");
    try {
      console.log(`[A884-SOAK] Split host start room=${roomName} duration=${opts.durationSec}s (+${SPLIT_MEASURE_CUSHION_SEC}s)`);
      const hostCtx = await hostBrowser.newContext({ viewport: { width: 1280, height: 800 } });
      const hostDiagnosticModules = await blockThirdParty(hostCtx, allowedOrigin, "host");
      if (opts.requireWebKitPcm) {
        await hostCtx.addInitScript((origin) => {
          if (location.origin === origin) localStorage.setItem("8020-auto-opus", "0");
        }, allowedOrigin);
      }
      await hostCtx.addInitScript(
        `window.__mobileSoakCfg = ${JSON.stringify({
          role: "host",
          freq: 440,
          width: 480,
          height: 270,
          fps: 12,
          color: "#1d4ed8",
          label: "HOST",
          fault: opts.faultTarget === "host" ? opts.fault : "none",
        })};\n${probeSource}`
      );
      const hostPage = await hostCtx.newPage();
      await joinRoom(hostPage, { baseUrl, name: "LehrerHost", room: roomName, useTap: false });
      cleanupHost = hostPage;
      await waitForInCall(hostPage, "host");

      const waitDeadline = Date.now() + SPLIT_WAIT_FOR_PEER_MS;
      let admittedCount = 0;
      let lastLog = 0;
      let lastSiblingCheck = 0;
      while (Date.now() < waitDeadline) {
        const allowBtn = hostPage.locator("#waiting-dialog button").filter({ hasText: /hereinlassen|einlassen|zulassen|admit/i }).first();
        if (await allowBtn.isVisible().catch(() => false)) {
          await allowBtn.click();
          admittedCount++;
          console.log(`[A884-SOAK] Host admitted guest #${admittedCount}`);
          await sleep(500);
        }
        const hPeers = await hostPage.evaluate(() => window.__mobileSoak.sampleAll()).catch(() => []);
        const hAndroid = findByLabel(hPeers, "AndroidSchueler");
        const hIos = findByLabel(hPeers, "iPhoneSchueler");
        if (
          hAndroid && hIos &&
          hAndroid.connectionState === "connected" && hIos.connectionState === "connected" &&
          hAndroid.video?.width >= 320 && hIos.video?.width >= 320 &&
          hAndroid.audio?.rmsDb > -45 && hIos.audio?.rmsDb > -45
        ) {
          console.log("[A884-SOAK] Host sees both AndroidSchueler and iPhoneSchueler live with audio and video.");
          break;
        }
        const now = Date.now();
        if (now - lastLog >= 30_000) {
          lastLog = now;
          console.log(`[A884-SOAK] Host waiting for both guests live (admitted=${admittedCount}, android=${!!hAndroid}, ios=${!!hIos})...`);
        }
        if (now - lastSiblingCheck >= 15_000) {
          lastSiblingCheck = now;
          const failure = checkAnySiblingJobFailed(["webkit", "android-emulator"]);
          if (failure) throw new Error(failure);
        }
        await sleep(500);
      }
      if (Date.now() >= waitDeadline) throw new Error("Timed out waiting for both guests to connect to host.");

      const connectedAtMs = Date.now();
      await takeDiagnosticScreenshot(hostPage, "host-start.png");
      const waitUntilMs = connectedAtMs + SPLIT_INTERACTION_WINDOW_MS;
      if (Date.now() < waitUntilMs) {
        const remainingSec = Math.ceil((waitUntilMs - Date.now()) / 1000);
        console.log(`[A884-SOAK] host waiting ${remainingSec}s for synchronized measurement window...`);
        await sleep(waitUntilMs - Date.now());
      }

      const refClocks = await startReferenceClocks([hostPage], ["host"]);
      const startedAtMs = Date.now();
      const startPerf = performance.now();
      const targetMs = measureDurationSec * 1000;
      const intervalMs = opts.intervalSec * 1000;
      const directions = { androidToHost: [], iosToHost: [] };
      let lastLogSec = -60;
      let tick = 0;

      while (true) {
        const elapsedMs = Math.round(performance.now() - startPerf);
        const sampledAtMs = Date.now();
        const clock = await sampleRtpClock(hostPage);
        const sample = await hostPage.evaluate(async () => {
          const probe = window.__mobileSoak;
          return { source: probe.sampleSource(), appAudio: probe.sampleAppAudio(), peers: await probe.sampleAll() };
        }).catch(() => null);
        const hPeers = sample?.peers ?? [];
        const androidToHost = normalizeSample(findByLabel(hPeers, "AndroidSchueler"), elapsedMs);
        const iosToHost = normalizeSample(findByLabel(hPeers, "iPhoneSchueler"), elapsedMs);
        const row = {
          elapsedMs,
          sampledAtMs,
          clock,
          endpoints: { host: sample ? { source: sample.source, appAudio: sample.appAudio } : null },
          androidToHost,
          iosToHost,
        };
        directions.androidToHost.push(androidToHost);
        directions.iosToHost.push(iosToHost);
        await appendFile(ndjsonPath, JSON.stringify(row) + "\n");

        const elapsedSec = elapsedMs / 1000;
        if (elapsedSec - lastLogSec >= 60) {
          lastLogSec = elapsedSec;
          console.log(`[A884-SOAK] t=${elapsedSec.toFixed(0)}s/${measureDurationSec}s | A->H ${androidToHost?.audio?.rmsDb}dBFS @${androidToHost?.audio?.freqHz}Hz v=${androidToHost?.video?.width}x${androidToHost?.video?.height} | I->H ${iosToHost?.audio?.rmsDb}dBFS @${iosToHost?.audio?.freqHz}Hz v=${iosToHost?.video?.width}x${iosToHost?.video?.height}`);
        }
        if (elapsedMs >= targetMs) break;
        tick++;
        const nextDue = startPerf + tick * intervalMs;
        await sleep(Math.max(150, Math.min(intervalMs, nextDue - performance.now())));
      }

      const endedAtMs = Date.now();
      await finishReferenceClocks([hostPage], ["host"], refClocks);
      await takeDiagnosticScreenshot(hostPage, "host-end.png");
      const hErrs = await hostPage.evaluate(() => window.__mobileSoak.pageErrors()).catch(() => []);
      await verifyStagingBuild();

      const part = {
        role: "host",
        profile: opts.profile,
        requestedDurationSec: opts.durationSec,
        lessonId,
        roomName,
        build: buildSha,
        baseUrl: allowedOrigin,
        sampleIntervalMs: opts.intervalSec * 1000,
        fault: opts.fault,
        startedAtMs,
        endedAtMs,
        errors: hErrs,
        joinTrace: await readJoinTrace(hostPage),
        directions,
      };
      part.diagnostics = await readDiagnostics(hostPage, hostDiagnosticModules);
      await writeFile(join(opts.outDir, "host-part.json"), JSON.stringify(part, null, 2));
      console.log("[A884-SOAK] host measurement complete; waiting 25s before closing room so guests capture end screenshots.");
      await sleep(25_000);
    } finally {
      if (cleanupHost && await cleanupHost.locator("#end-room").isVisible().catch(() => false)) {
        try {
          await cleanupHost.locator("#end-room").click({ timeout: 3000 });
          await cleanupHost.locator("#confirm-end-room").click({ timeout: 3000 });
          await cleanupHost.locator("#session").waitFor({ state: "hidden", timeout: 5000 });
          console.log("[A884-SOAK] Temporary room ended.");
        } catch {
          console.log("[A884-SOAK] Could not verify room termination through the host UI.");
        }
      }
      await hostBrowser.close().catch(() => {});
    }
    return;
  }

  if (opts.splitRole === "webkit") {
    const iosEngineUsed = "webkit-ios-profile";
    const iosBrowser = await pw.webkit.launch({ headless: process.env.A884_REQUIRE_WEBKIT !== "1" });
    const ndjsonPath = join(opts.outDir, "webkit-samples.ndjson");
    await writeFile(ndjsonPath, "");
    try {
      console.log(`[A884-SOAK] Split webkit start room=${roomName} duration=${opts.durationSec}s (+${SPLIT_MEASURE_CUSHION_SEC}s)`);
      await waitForStagingConnected(allowedOrigin, 1, ["host", "android-emulator"], "webkit-join");

      const iosCtx = await iosBrowser.newContext({
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
        userAgent: iosUA,
      });
      await blockThirdParty(iosCtx, allowedOrigin);
      await iosCtx.addInitScript(
        `window.__mobileSoakCfg = ${JSON.stringify({
          role: "ios",
          freq: 660,
          width: 320,
          height: 240,
          fps: 12,
          color: "#c2410c",
          label: "IPHONE",
          fault: opts.faultTarget === "ios" ? opts.fault : "none",
        })};\n${probeSource}`
      );
      const iosPage = await iosCtx.newPage();
      await joinRoom(iosPage, { baseUrl, name: "iPhoneSchueler", room: roomName, useTap: true });
      await waitForInCall(iosPage, "ios", 60_000);

      // Wait until all 3 participants are in staging AND host media is live on WebKit.
      await waitForStagingConnected(allowedOrigin, 3, ["host", "android-emulator"], "webkit-all-3");
      const readyDeadline = Date.now() + 60_000;
      while (Date.now() < readyDeadline) {
        const iPeers = await iosPage.evaluate(() => window.__mobileSoak.sampleAll()).catch(() => []);
        const iHost = findByLabel(iPeers, "LehrerHost") || (iPeers.length === 1 ? iPeers[0] : null);
        if (iHost && iHost.connectionState === "connected" && iHost.video?.width >= 320 && iHost.audio?.rmsDb > -45) {
          break;
        }
        await sleep(600);
      }

      const connectedAtMs = Date.now();
      const iosStart = await takeDiagnosticScreenshot(iosPage, "ios-start.png");
      const iosTouch = { joinedViaUi: true, screenshots: [iosStart].filter(Boolean) };

      if (opts.fault === "none") {
        try {
          const fullscreen = await performTouchFullscreen(iosPage, opts.outDir, "ios", null, null);
          Object.assign(iosTouch, fullscreen);
          iosTouch.screenshots.push(...fullscreen.fullscreenScreenshots);
          console.log(`[A884-SOAK] ios fullscreen ${fullscreen.fullscreenWidthBefore}×${fullscreen.fullscreenHeightBefore} → ${fullscreen.fullscreenWidthDuring}×${fullscreen.fullscreenHeightDuring}`);
        } catch (error) {
          console.log(`[A884-SOAK] ios fullscreen did not complete (${error.name})`);
        }
        try {
          const rotation = await performRotation(iosPage, opts.outDir, "ios", null, null);
          iosTouch.rotatedPortraitLandscape = rotation.rotatedPortraitLandscape;
          iosTouch.maxHorizontalOverflowPx = rotation.maxHorizontalOverflowPx;
          iosTouch.screenshots.push(rotation.screenshot);
          console.log(`[A884-SOAK] ios rotation=${rotation.rotatedPortraitLandscape}, overflow=${rotation.maxHorizontalOverflowPx}px`);
        } catch (error) {
          console.log(`[A884-SOAK] ios rotation did not complete (${error.name})`);
        }
      }

      const visibilityBefore = await iosPage.evaluate(() => document.visibilityState);
      let iosSwitch;
      const otherTab = await iosCtx.newPage();
      try {
        await otherTab.bringToFront();
        await sleep(2000);
        iosSwitch = { visibilityBefore, visibilityDuring: await iosPage.evaluate(() => document.visibilityState) };
      } finally {
        await otherTab.close();
        await iosPage.bringToFront();
      }
      iosSwitch.visibilityAfter = await iosPage.evaluate(() => document.visibilityState);
      iosSwitch.inCallAfter = await iosPage.evaluate(() => document.body.classList.contains("in-call"));
      console.log(`[A884-SOAK] ios background/foreground observation: ${JSON.stringify(iosSwitch)}`);

      const waitUntilMs = connectedAtMs + SPLIT_INTERACTION_WINDOW_MS;
      if (Date.now() < waitUntilMs) {
        const remainingSec = Math.ceil((waitUntilMs - Date.now()) / 1000);
        console.log(`[A884-SOAK] webkit waiting ${remainingSec}s for synchronized measurement window...`);
        await sleep(waitUntilMs - Date.now());
      }

      const refClocks = await startReferenceClocks([iosPage], ["ios-profile"]);
      const startedAtMs = Date.now();
      const startPerf = performance.now();
      const targetMs = measureDurationSec * 1000;
      const intervalMs = opts.intervalSec * 1000;
      const directions = { hostToIos: [], androidToIos: [] };
      const senderModes = [];
      let lastLogSec = -60;
      let tick = 0;

      while (true) {
        const elapsedMs = Math.round(performance.now() - startPerf);
        const sampledAtMs = Date.now();
        const sample = await iosPage.evaluate(async () => {
          const probe = window.__mobileSoak;
          return { source: probe.sampleSource(), appAudio: probe.sampleAppAudio(), peers: await probe.sampleAll() };
        }).catch(() => null);
        const iPeers = sample?.peers ?? [];
        const hostToIos = normalizeSample(findByLabel(iPeers, "LehrerHost") || (iPeers.length === 1 ? iPeers[0] : null), elapsedMs);
        const senderMode = sample?.appAudio?.mode ?? null;
        senderModes.push(senderMode);
        const row = {
          elapsedMs,
          sampledAtMs,
          endpoints: { "ios-profile": sample ? { source: sample.source, appAudio: sample.appAudio } : null },
          hostToIos,
          androidToIos: normalizeSample(findByLabel(iPeers, "AndroidSchueler"), elapsedMs),
        };
        directions.hostToIos.push(hostToIos);
        directions.androidToIos.push(row.androidToIos);
        await appendFile(ndjsonPath, JSON.stringify(row) + "\n");

        const elapsedSec = elapsedMs / 1000;
        if (elapsedSec - lastLogSec >= 60) {
          lastLogSec = elapsedSec;
          console.log(`[A884-SOAK] t=${elapsedSec.toFixed(0)}s/${measureDurationSec}s | H->I ${hostToIos?.audio?.rmsDb}dBFS @${hostToIos?.audio?.freqHz}Hz v=${hostToIos?.video?.width}x${hostToIos?.video?.height} mode=${senderMode}`);
        }
        if (elapsedMs >= targetMs) break;
        tick++;
        const nextDue = startPerf + tick * intervalMs;
        await sleep(Math.max(150, Math.min(intervalMs, nextDue - performance.now())));
      }

      const endedAtMs = Date.now();
      await finishReferenceClocks([iosPage], ["ios-profile"], refClocks);
      const iosEnd = await takeDiagnosticScreenshot(iosPage, "ios-end.png");
      if (iosEnd) iosTouch.screenshots.push(iosEnd);
      const iErrs = await iosPage.evaluate(() => window.__mobileSoak.pageErrors()).catch(() => []);
      await verifyStagingBuild();

      const part = {
        role: "webkit",
        profile: opts.profile,
        requestedDurationSec: opts.durationSec,
        lessonId,
        roomName,
        build: buildSha,
        baseUrl: allowedOrigin,
        sampleIntervalMs: opts.intervalSec * 1000,
        fault: opts.fault,
        iosEngineUsed,
        startedAtMs,
        endedAtMs,
        touch: iosTouch,
        switches: iosSwitch,
        errors: iErrs,
        joinTrace: await readJoinTrace(iosPage),
        senderModes,
        directions,
      };
      await writeFile(join(opts.outDir, "webkit-part.json"), JSON.stringify(part, null, 2));
      // Keep the WebKit participant in the room for 15s so the host runner finishes its final sample cleanly.
      console.log("[A884-SOAK] webkit measurement complete; staying in room 15s for host final tick.");
      await sleep(15_000);
    } finally {
      await iosBrowser.close().catch(() => {});
    }
    return;
  }

  if (opts.splitRole === "host-webkit") {
    const chromeArgs = [
      "--autoplay-policy=no-user-gesture-required",
      "--allow-loopback-in-peer-connection",
      "--disable-features=WebRtcHideLocalIpsWithMdns",
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      "--use-mock-keychain",
      "--password-store=basic",
      "--disable-dev-shm-usage",
      "--disable-gpu-compositing",
      "--disable-background-timer-throttling",
      "--disable-renderer-backgrounding",
      "--disable-backgrounding-occluded-windows",
      ...(process.env.SOAK_REAL_AUDIO_CLOCK === "1" ? [] : ["--disable-audio-output"]),
      ...(process.platform === "linux" ? ["--no-sandbox"] : []),
    ];
    const ownedBrowsers = [];
    let hostBrowser;
    try {
      hostBrowser = await pw.chromium.launch({ channel: "chrome", headless: true, args: chromeArgs });
    } catch {
      hostBrowser = await pw.chromium.launch({ headless: true, args: chromeArgs });
    }
    ownedBrowsers.push(hostBrowser);
    let iosBrowser;
    let iosEngineUsed = "webkit-ios-profile";
    try {
      iosBrowser = await pw.webkit.launch({ headless: process.env.A884_REQUIRE_WEBKIT !== "1" });
      ownedBrowsers.push(iosBrowser);
    } catch (error) {
      await Promise.all(ownedBrowsers.map((b) => b.close().catch(() => {})));
      throw new Error("Required WebKit engine could not start", { cause: error });
    }

    let cleanupHost = null;
    const ndjsonPath = join(opts.outDir, "host-webkit-samples.ndjson");
    await writeFile(ndjsonPath, "");

    try {
      console.log(
        `[A884-SOAK] Split host-webkit start room=${roomName} duration=${opts.durationSec}s (+${SPLIT_MEASURE_CUSHION_SEC}s) iosEngine=${iosEngineUsed}`
      );
      const hostCtx = await hostBrowser.newContext({ viewport: { width: 1280, height: 800 } });
      const hostDiagnosticModules = await blockThirdParty(hostCtx, allowedOrigin, "host");
      if (opts.requireWebKitPcm) {
        await hostCtx.addInitScript((origin) => {
          if (location.origin === origin) localStorage.setItem("8020-auto-opus", "0");
        }, allowedOrigin);
      }
      await hostCtx.addInitScript(
        `window.__mobileSoakCfg = ${JSON.stringify({
          role: "host",
          freq: 440,
          width: 480,
          height: 270,
          fps: 12,
          color: "#1d4ed8",
          label: "HOST",
          fault: opts.faultTarget === "host" ? opts.fault : "none",
        })};\n${probeSource}`
      );
      const iosCtx = await iosBrowser.newContext({
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
        userAgent: iosUA,
      });
      await blockThirdParty(iosCtx, allowedOrigin);
      await iosCtx.addInitScript(
        `window.__mobileSoakCfg = ${JSON.stringify({
          role: "ios",
          freq: 660,
          width: 320,
          height: 240,
          fps: 12,
          color: "#c2410c",
          label: "IPHONE",
          fault: opts.faultTarget === "ios" ? opts.fault : "none",
        })};\n${probeSource}`
      );

      const [hostPage, iosPage] = await Promise.all([hostCtx.newPage(), iosCtx.newPage()]);
      await joinRoom(hostPage, { baseUrl, name: "LehrerHost", room: roomName, useTap: false });
      cleanupHost = hostPage;
      await waitForInCall(hostPage, "host");

      await joinRoom(iosPage, { baseUrl, name: "iPhoneSchueler", room: roomName, useTap: true });
      const admittedIos = await admitWaitingGuests(hostPage, 1, 25_000);
      console.log(`[A884-SOAK] Host clicked the waiting-room admit control for ios: ${admittedIos === 1}`);
      await waitForInCall(iosPage, "ios", 45_000);

      // Wait for AndroidSchueler from the sibling runner to enter the waiting room and admit it.
      const waitDeadline = Date.now() + SPLIT_WAIT_FOR_PEER_MS;
      let admittedAndroid = false;
      let lastLog = 0;
      let lastSiblingCheck = 0;
      while (Date.now() < waitDeadline) {
        const allowBtn = hostPage.locator("#waiting-dialog button").filter({ hasText: /hereinlassen|einlassen|zulassen|admit/i }).first();
        if (await allowBtn.isVisible().catch(() => false)) {
          await allowBtn.click();
          admittedAndroid = true;
          console.log("[A884-SOAK] Host clicked the waiting-room admit control for android: true");
          break;
        }
        const now = Date.now();
        if (now - lastLog >= 30_000) {
          lastLog = now;
          console.log("[A884-SOAK] Waiting for AndroidSchueler from android-emulator runner...");
        }
        if (now - lastSiblingCheck >= 15_000) {
          lastSiblingCheck = now;
          const failure = checkSiblingJobFailed("android-emulator");
          if (failure) throw new Error(failure);
        }
        await sleep(500);
      }
      if (!admittedAndroid) throw new Error("Timed out waiting for AndroidSchueler to join.");

      const readyDeadline = Date.now() + 60_000;
      while (Date.now() < readyDeadline) {
        const [hPeers, iPeers] = await Promise.all([
          hostPage.evaluate(() => window.__mobileSoak.sampleAll()),
          iosPage.evaluate(() => window.__mobileSoak.sampleAll()),
        ]);
        const hAndroid = findByLabel(hPeers, "AndroidSchueler");
        const hIos = findByLabel(hPeers, "iPhoneSchueler");
        const iHost = findByLabel(iPeers, "LehrerHost") || (iPeers.length === 1 ? iPeers[0] : null);
        if ([hAndroid, hIos, iHost].every((p) => p && p.connectionState === "connected" && p.video?.width >= 320 && p.audio?.rmsDb > -45)) {
          break;
        }
        await sleep(600);
      }

      const connectedAtMs = Date.now();
      const [, iosStart] = await Promise.all([
        takeDiagnosticScreenshot(hostPage, "host-start.png"),
        takeDiagnosticScreenshot(iosPage, "ios-start.png"),
      ]);
      const iosTouch = { joinedViaUi: true, screenshots: [iosStart].filter(Boolean) };

      if (opts.fault === "none") {
        try {
          const fullscreen = await performTouchFullscreen(iosPage, opts.outDir, "ios", null, null);
          Object.assign(iosTouch, fullscreen);
          iosTouch.screenshots.push(...fullscreen.fullscreenScreenshots);
          console.log(`[A884-SOAK] ios fullscreen ${fullscreen.fullscreenWidthBefore}×${fullscreen.fullscreenHeightBefore} → ${fullscreen.fullscreenWidthDuring}×${fullscreen.fullscreenHeightDuring}`);
        } catch (error) {
          console.log(`[A884-SOAK] ios fullscreen did not complete (${error.name})`);
        }
        try {
          const rotation = await performRotation(iosPage, opts.outDir, "ios", null, null);
          iosTouch.rotatedPortraitLandscape = rotation.rotatedPortraitLandscape;
          iosTouch.maxHorizontalOverflowPx = rotation.maxHorizontalOverflowPx;
          iosTouch.screenshots.push(rotation.screenshot);
          console.log(`[A884-SOAK] ios rotation=${rotation.rotatedPortraitLandscape}, overflow=${rotation.maxHorizontalOverflowPx}px`);
        } catch (error) {
          console.log(`[A884-SOAK] ios rotation did not complete (${error.name})`);
        }
      }

      let iosSwitch = null;
      if (process.env.A884_REQUIRE_WEBKIT === "1") {
        const visibilityBefore = await iosPage.evaluate(() => document.visibilityState);
        const otherTab = await iosCtx.newPage();
        try {
          await otherTab.bringToFront();
          await sleep(2000);
          iosSwitch = { visibilityBefore, visibilityDuring: await iosPage.evaluate(() => document.visibilityState) };
        } finally {
          await otherTab.close();
          await iosPage.bringToFront();
        }
        iosSwitch.visibilityAfter = await iosPage.evaluate(() => document.visibilityState);
        iosSwitch.inCallAfter = await iosPage.evaluate(() => document.body.classList.contains("in-call"));
        console.log(`[A884-SOAK] ios background/foreground observation: ${JSON.stringify(iosSwitch)}`);
      }

      const waitUntilMs = connectedAtMs + SPLIT_INTERACTION_WINDOW_MS;
      if (Date.now() < waitUntilMs) {
        const remainingSec = Math.ceil((waitUntilMs - Date.now()) / 1000);
        console.log(`[A884-SOAK] host-webkit waiting ${remainingSec}s for synchronized measurement window...`);
        await sleep(waitUntilMs - Date.now());
      }

      const pages = [hostPage, iosPage];
      const labels = ["host", "ios-profile"];
      const refClocks = await startReferenceClocks(pages, labels);

      const startedAtMs = Date.now();
      const startPerf = performance.now();
      const targetMs = measureDurationSec * 1000;
      const intervalMs = opts.intervalSec * 1000;
      const directions = { androidToHost: [], hostToIos: [], iosToHost: [], androidToIos: [] };
      let lastLogSec = -60;
      let tick = 0;

      while (true) {
        const elapsedMs = Math.round(performance.now() - startPerf);
        const sampledAtMs = Date.now();
        const evidence = await Promise.all(pages.map((page) => page.evaluate(async () => {
          const probe = window.__mobileSoak;
          return { source: probe.sampleSource(), appAudio: probe.sampleAppAudio(), peers: await probe.sampleAll() };
        }).catch(() => null)));
        const [hPeers, iPeers] = evidence.map((sample) => sample?.peers ?? []);
        const row = {
          elapsedMs,
          sampledAtMs,
          endpoints: {
            host: evidence[0] ? { source: evidence[0].source, appAudio: evidence[0].appAudio } : null,
            "ios-profile": evidence[1] ? { source: evidence[1].source, appAudio: evidence[1].appAudio } : null,
          },
          androidToHost: normalizeSample(findByLabel(hPeers, "AndroidSchueler"), elapsedMs),
          hostToIos: normalizeSample(findByLabel(iPeers, "LehrerHost") || (iPeers.length === 1 ? iPeers[0] : null), elapsedMs),
          iosToHost: normalizeSample(findByLabel(hPeers, "iPhoneSchueler"), elapsedMs),
          androidToIos: normalizeSample(findByLabel(iPeers, "AndroidSchueler"), elapsedMs),
        };
        row.iosToHost.audio.senderMode = row.endpoints["ios-profile"]?.appAudio?.mode ?? null;
        directions.androidToIos.push(row.androidToIos);
        directions.androidToHost.push(row.androidToHost);
        directions.hostToIos.push(row.hostToIos);
        directions.iosToHost.push(row.iosToHost);
        await appendFile(ndjsonPath, JSON.stringify(row) + "\n");

        const elapsedSec = elapsedMs / 1000;
        if (elapsedSec - lastLogSec >= 60) {
          lastLogSec = elapsedSec;
          const lastA2H = row.androidToHost;
          const lastH2I = row.hostToIos;
          const lastI2H = row.iosToHost;
          console.log(`[A884-SOAK] t=${elapsedSec.toFixed(0)}s/${measureDurationSec}s | A->H ${lastA2H?.audio?.rmsDb}dBFS @${lastA2H?.audio?.freqHz}Hz v=${lastA2H?.video?.width}x${lastA2H?.video?.height} | H->I ${lastH2I?.audio?.rmsDb}dBFS @${lastH2I?.audio?.freqHz}Hz | I->H ${lastI2H?.audio?.rmsDb}dBFS @${lastI2H?.audio?.freqHz}Hz`);
        }

        if (elapsedMs >= targetMs) break;
        tick++;
        const nextDue = startPerf + tick * intervalMs;
        await sleep(Math.max(150, Math.min(intervalMs, nextDue - performance.now())));
      }

      const endedAtMs = Date.now();
      await finishReferenceClocks(pages, labels, refClocks);
      const [, iosEnd] = await Promise.all([
        takeDiagnosticScreenshot(hostPage, "host-end.png"),
        takeDiagnosticScreenshot(iosPage, "ios-end.png"),
      ]);
      if (iosEnd) iosTouch.screenshots.push(iosEnd);

      const [hErrs, iErrs] = await Promise.all([
        hostPage.evaluate(() => window.__mobileSoak.pageErrors()).catch(() => []),
        iosPage.evaluate(() => window.__mobileSoak.pageErrors()).catch(() => []),
      ]);
      await verifyStagingBuild();

      const part = {
        role: "host-webkit",
        profile: opts.profile,
        requestedDurationSec: opts.durationSec,
        lessonId,
        roomName,
        build: buildSha,
        baseUrl: allowedOrigin,
        sampleIntervalMs: opts.intervalSec * 1000,
        fault: opts.fault,
        iosEngineUsed,
        startedAtMs,
        endedAtMs,
        touch: iosTouch,
        switches: iosSwitch,
        errors: [...hErrs, ...iErrs],
        directions,
      };
      part.diagnostics = await readDiagnostics(hostPage, hostDiagnosticModules);
      await writeFile(join(opts.outDir, "host-webkit-part.json"), JSON.stringify(part, null, 2));
      console.log("[A884-SOAK] host-webkit measurement complete; waiting 25s before closing room so Android captures end screenshot.");
      await sleep(25_000);
    } finally {
      if (cleanupHost && await cleanupHost.locator("#end-room").isVisible().catch(() => false)) {
        try {
          await cleanupHost.locator("#end-room").click({ timeout: 3000 });
          await cleanupHost.locator("#confirm-end-room").click({ timeout: 3000 });
          await cleanupHost.locator("#session").waitFor({ state: "hidden", timeout: 5000 });
          console.log("[A884-SOAK] Temporary room ended.");
        } catch {
          console.log("[A884-SOAK] Could not verify room termination through the host UI.");
        }
      }
      await Promise.all(ownedBrowsers.map((b) => b.close().catch(() => {})));
    }
    return;
  }

  // Split role: android (dedicated Android 15 emulator runner)
  prepareAndroidEmulatorForChrome();
  let androidDevice = (await pw._android.devices())[0];
  if (!androidDevice) throw new Error("Android emulator unavailable.");
  const androidChromePackages = execFileSync("adb", ["shell", "pm", "path", "com.android.chrome"], { encoding: "utf8" })
    .trim().split(/\r?\n/).map((line) => line.replace(/^package:/, ""));
  const androidVersion = {
    model: androidDevice.model(),
    system: execFileSync("adb", ["shell", "getprop", "ro.build.version.release"], { encoding: "utf8" }).trim(),
    chromium: execFileSync("adb", ["shell", "dumpsys", "package", "com.android.chrome"], { encoding: "utf8" })
      .match(/versionName=([^\s]+)/)?.[1],
    packages: androidChromePackages.map((path) => {
      const digest = execFileSync("adb", ["shell", "sha256sum", path], { encoding: "utf8" })
        .match(/^[0-9a-f]{64}/)?.[0];
      return { file: path.split("/").at(-1), sha256: digest };
    }),
  };

  let ownedAndroidContext = null;
  const ndjsonPath = join(opts.outDir, "android-samples.ndjson");
  await writeFile(ndjsonPath, "");

  try {
    console.log(
      `[A884-SOAK] Split android start room=${roomName} duration=${opts.durationSec}s (+${SPLIT_MEASURE_CUSHION_SEC}s)`
    );
    // Wait until host has created the room (connected >= 1), then join and wait for all 3 connected.
    await waitForStagingConnected(allowedOrigin, 1, ["host", "webkit", "host-webkit"], "android-join");

    const launchOptions = {
      permissions: ["camera", "microphone"],
      args: [
        "--autoplay-policy=no-user-gesture-required",
        "--disable-background-timer-throttling",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-fre",
      ],
    };
    await settleAndroidBeforeJoin();
    const launched = await launchAndroidChrome(pw, androidDevice, launchOptions);
    androidDevice = launched.device;
    const androidCtx = launched.context;
    ownedAndroidContext = androidCtx;
    const androidDiagnosticModules = await blockThirdParty(androidCtx, allowedOrigin, "android");
    await androidCtx.addInitScript(
      `window.__mobileSoakCfg = ${JSON.stringify({
        role: "android",
        freq: 550,
        width: 320,
        height: 240,
        fps: 12,
        color: "#15803d",
        label: "ANDROID",
        fault: opts.faultTarget === "android" ? opts.fault : "none",
      })};\n${probeSource}`
    );

    const androidPage = androidCtx.pages()[0];
    androidTouchSessions.set(androidPage, await androidCtx.newCDPSession(androidPage));

    await settleAndroidBeforeJoin();
    console.log("[A884-SOAK] android joining room...");
    await joinRoom(androidPage, { baseUrl, name: "AndroidSchueler", room: roomName, useTap: true });
    await waitForInCall(androidPage, "android", 60_000);
    await dismissAndroidOverlays();
    await waitForStagingConnected(allowedOrigin, 3, ["host", "webkit", "host-webkit"], "android-all-3");

    const readyDeadline = Date.now() + 60_000;
    while (Date.now() < readyDeadline) {
      const aPeers = await androidPage.evaluate(() => window.__mobileSoak.sampleAll());
      const aHost = findByLabel(aPeers, "LehrerHost") || (aPeers.length === 1 ? aPeers[0] : null);
      if (aHost && aHost.connectionState === "connected" && aHost.video?.width >= 320 && aHost.audio?.rmsDb > -45) {
        break;
      }
      await sleep(600);
    }

    const connectedAtMs = Date.now();
    await dismissAndroidOverlays();
    const androidStart = await takeDiagnosticScreenshot(androidPage, "android-start.png", androidDevice);
    const androidTouch = { joinedViaUi: true, screenshots: [androidStart].filter(Boolean) };

    if (opts.fault === "none") {
      try {
        const fullscreen = await performTouchFullscreen(androidPage, opts.outDir, "android", null, androidDevice);
        Object.assign(androidTouch, fullscreen);
        androidTouch.screenshots.push(...fullscreen.fullscreenScreenshots);
        console.log(`[A884-SOAK] android fullscreen ${fullscreen.fullscreenWidthBefore}×${fullscreen.fullscreenHeightBefore} → ${fullscreen.fullscreenWidthDuring}×${fullscreen.fullscreenHeightDuring}`);
      } catch (error) {
        if (error instanceof AndroidAnrError) throw error;
        console.log(`[A884-SOAK] android fullscreen did not complete (${error.name})`);
      }
      try {
        await dismissAndroidOverlays();
        const rotation = await performRotation(androidPage, opts.outDir, "android", null, androidDevice);
        androidTouch.rotatedPortraitLandscape = rotation.rotatedPortraitLandscape;
        androidTouch.maxHorizontalOverflowPx = rotation.maxHorizontalOverflowPx;
        androidTouch.screenshots.push(rotation.screenshot);
        console.log(`[A884-SOAK] android rotation=${rotation.rotatedPortraitLandscape}, overflow=${rotation.maxHorizontalOverflowPx}px`);
      } catch (error) {
        if (error instanceof AndroidAnrError) throw error;
        console.log(`[A884-SOAK] android rotation did not complete (${error.name})`);
      }
    }

    const activity = () => execFileSync("adb", ["shell", "dumpsys", "activity", "activities"], { encoding: "utf8" })
      .split("\n").find((line) => /topResumedActivity=/.test(line))?.includes("com.android.chrome") ?? null;
    const adb = (...args) => execFileSync("adb", args, { stdio: "ignore", timeout: 8000 });
    const chromeBefore = activity();
    adb("shell", "input", "keyevent", "KEYCODE_HOME");
    await sleep(2500);
    const chromeInBackground = activity();
    adb("shell", "monkey", "-p", "com.android.chrome", "-c", "android.intent.category.LAUNCHER", "1");
    await sleep(2500);
    await dismissAndroidOverlays();
    const androidSwitch = {
      chromeBefore,
      chromeInBackground,
      chromeAfter: activity(),
      inCallAfter: await androidPage.evaluate(() => document.body.classList.contains("in-call")),
    };
    console.log(`[A884-SOAK] android background/foreground observation: ${JSON.stringify(androidSwitch)}`);

    const waitUntilMs = connectedAtMs + SPLIT_INTERACTION_WINDOW_MS;
    if (Date.now() < waitUntilMs) {
      const remainingSec = Math.ceil((waitUntilMs - Date.now()) / 1000);
      console.log(`[A884-SOAK] android waiting ${remainingSec}s for synchronized measurement window...`);
      await sleep(waitUntilMs - Date.now());
    }

    const refClocks = await startReferenceClocks([androidPage], ["android"]);
    const startedAtMs = Date.now();
    const startPerf = performance.now();
    const targetMs = measureDurationSec * 1000;
    const intervalMs = opts.intervalSec * 1000;
    const directions = { hostToAndroid: [], iosToAndroid: [] };
    let lastLogSec = -60;
    let tick = 0;

    while (true) {
      const elapsedMs = Math.round(performance.now() - startPerf);
      const sampledAtMs = Date.now();
      const clock = await sampleRtpClock(androidPage);
      const sample = await androidPage.evaluate(async () => {
        const probe = window.__mobileSoak;
        return { source: probe.sampleSource(), appAudio: probe.sampleAppAudio(), peers: await probe.sampleAll() };
      }).catch(() => null);
      const aPeers = sample?.peers ?? [];
      const hostToAndroid = normalizeSample(findByLabel(aPeers, "LehrerHost") || (aPeers.length === 1 ? aPeers[0] : null), elapsedMs);
      const row = {
        elapsedMs,
        sampledAtMs,
        clock,
        endpoints: {
          android: sample ? { source: sample.source, appAudio: sample.appAudio } : null,
        },
        hostToAndroid,
        iosToAndroid: normalizeSample(findByLabel(aPeers, "iPhoneSchueler"), elapsedMs),
      };
      directions.hostToAndroid.push(hostToAndroid);
      directions.iosToAndroid.push(row.iosToAndroid);
      await appendFile(ndjsonPath, JSON.stringify(row) + "\n");

      const elapsedSec = elapsedMs / 1000;
      if (elapsedSec - lastLogSec >= 60) {
        lastLogSec = elapsedSec;
        console.log(`[A884-SOAK] t=${elapsedSec.toFixed(0)}s/${measureDurationSec}s | H->A ${hostToAndroid?.audio?.rmsDb}dBFS @${hostToAndroid?.audio?.freqHz}Hz v=${hostToAndroid?.video?.width}x${hostToAndroid?.video?.height} buf=${hostToAndroid?.audio?.bufferMs}ms conc=${hostToAndroid?.audio?.concealmentPct}%`);
      }

      if (elapsedMs >= targetMs) break;
      tick++;
      const nextDue = startPerf + tick * intervalMs;
      await sleep(Math.max(150, Math.min(intervalMs, nextDue - performance.now())));
    }

    const endedAtMs = Date.now();
    await finishReferenceClocks([androidPage], ["android"], refClocks);
    console.log("[A884-SOAK] Android Chrome version:", JSON.stringify(androidVersion));
    await dismissAndroidOverlays();
    const androidEnd = await takeDiagnosticScreenshot(androidPage, "android-end.png", androidDevice);
    if (androidEnd) androidTouch.screenshots.push(androidEnd);

    const aErrs = await androidPage.evaluate(() => window.__mobileSoak.pageErrors()).catch(() => []);
    await verifyStagingBuild();

    const part = {
      role: "android",
      profile: opts.profile,
      requestedDurationSec: opts.durationSec,
      lessonId,
      roomName,
      build: buildSha,
      baseUrl: allowedOrigin,
      sampleIntervalMs: opts.intervalSec * 1000,
      fault: opts.fault,
      androidEngine: "android-emulator-chrome",
      androidVersion,
      startedAtMs,
      endedAtMs,
      touch: androidTouch,
      switches: androidSwitch,
      errors: aErrs,
      joinTrace: await readJoinTrace(androidPage),
      directions,
    };
    part.diagnostics = await readDiagnostics(androidPage, androidDiagnosticModules);
    const fullscreenRows = await readFile(join(opts.outDir, "android-fullscreen-diagnostic.ndjson"), "utf8")
      .catch((error) => { if (error.code === "ENOENT") return ""; throw error; });
    part.diagnostics.fullscreen = fullscreenRows.trim().split("\n").filter(Boolean).map((line) => JSON.parse(line));
    await writeFile(join(opts.outDir, "android-part.json"), JSON.stringify(part, null, 2));
    // Keep the Android participant in the room for 15s so the host runner finishes its final sample cleanly.
    console.log("[A884-SOAK] android measurement complete; staying in room 15s for host final tick.");
    await sleep(15_000);
  } finally {
    if (ownedAndroidContext) await ownedAndroidContext.close().catch(() => {});
    if (androidDevice) await androidDevice.close().catch(() => {});
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    const detail = err instanceof AndroidAnrError
      ? err.message
      : err.message.match(/^[^:\n(]{1,70}/)?.[0] ?? "unknown";
    console.error("[A884-SOAK] Fatal stage:", err.name, detail);
    process.exit(2);
  });
}
