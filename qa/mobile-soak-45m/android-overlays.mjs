import { execFileSync } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";

const ALLOWED_OVERLAY_PACKAGES = new Set([
  "android",
  "com.android.systemui",
  "com.android.chrome",
  "com.google.android.permissioncontroller",
]);

// Exact button texts for Chrome first-run/notification promos and Android immersive-mode overlays.
const DISMISS_BUTTON_PATTERNS = [
  /^got it$/i,
  /^no,? thanks$/i,
  /^not now$/i,
  /^dismiss$/i,
  /^use without an account$/i,
  /^accept & continue$/i,
  /^while using the app$/i,
  /^allow$/i,
  /^nein,? danke$/i,
  /^verstanden$/i,
];

const TESTED_PROCESS = /^(?:com\.android\.chrome|com\.paparafa\.connect)(?::|$)/;
let monitorSinceSec = null;

export class AndroidAnrError extends Error {
  constructor(code, detail, atMs) {
    super(`${code} at ${atMs}: ${detail}`);
    this.name = "AndroidAnrError";
    this.code = code;
    this.detail = detail;
  }
}

function decodeXmlAttr(value) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function parseAttrs(tag) {
  const attrs = {};
  const attrRe = /([a-zA-Z0-9:_-]+)="([^"]*)"/g;
  let m;
  while ((m = attrRe.exec(tag)) !== null) {
    attrs[m[1]] = decodeXmlAttr(m[2]);
  }
  return attrs;
}

function visibleAnr(xml) {
  for (const tag of xml.matchAll(/<node\b[^>]*>/g)) {
    const attrs = parseAttrs(tag[0]);
    if (attrs.package !== "android") continue;
    const title = attrs.text?.trim();
    if (!title || !/(?:isn['’]t responding|is not responding|reagiert nicht)$/i.test(title)) continue;
    return {
      code: /chrome|8020 connect/i.test(title) ? "tested-app-anr" : "foreign-anr-dialog",
      title,
    };
  }
  return null;
}

const runAdb = (args) => execFileSync("adb", args, { encoding: "utf8", timeout: 10_000 });

export function assertAndroidErrorState(adbRun = runAdb) {
  if (monitorSinceSec === null) return;
  const log = adbRun(["logcat", "-b", "events", "-d", "-v", "epoch", "-s", "am_anr"]);
  for (const line of log.split("\n")) {
    const entry = /^(\d+\.\d+)\s+.*\bam_anr\s*:\s*\[\d+,\d+,([^,\]]+),/.exec(line.trim());
    if (entry && Number(entry[1]) >= monitorSinceSec && TESTED_PROCESS.test(entry[2])) {
      throw new AndroidAnrError("tested-app-anr", entry[2], Number(entry[1]) * 1000);
    }
  }
  const windows = adbRun(["shell", "dumpsys", "window", "windows"]);
  const focusedAnr = /mCurrentFocus=.*?Application Not Responding:\s+([^\s}]+)/.exec(windows);
  if (focusedAnr) {
    const processName = focusedAnr[1];
    const code = TESTED_PROCESS.test(processName) ? "tested-app-anr" : "foreign-anr-dialog";
    throw new AndroidAnrError(code, processName, Date.now());
  }
}

function parseBounds(bounds) {
  const m = /^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$/.exec(bounds || "");
  if (!m) return null;
  const x1 = Number(m[1]);
  const y1 = Number(m[2]);
  const x2 = Number(m[3]);
  const y2 = Number(m[4]);
  if (!(x2 > x1 && y2 > y1)) return null;
  return { x: Math.round((x1 + x2) / 2), y: Math.round((y1 + y2) / 2), width: x2 - x1, height: y2 - y1 };
}

/**
 * Inspect an Android UIAutomator XML dump and return a clickable native dialog button
 * (never a WebView DOM element) if a known Chrome/SystemUI overlay is covering the screen.
 */
export function findDismissibleOverlayTarget(xml) {
  if (typeof xml !== "string" || !xml.includes("<node ")) return null;
  const nodeRe = /<node\b[^>]*>/g;
  let match;
  while ((match = nodeRe.exec(xml)) !== null) {
    const attrs = parseAttrs(match[0]);
    const pkg = attrs.package || "";
    const cls = attrs.class || "";
    const text = (attrs.text || "").trim();
    const resId = attrs["resource-id"] || "";
    if (!ALLOWED_OVERLAY_PACKAGES.has(pkg)) continue;
    // Only native Android widgets (never WebView content nodes).
    if (cls !== "android.widget.Button" && cls !== "android.widget.TextView") continue;
    if (cls === "android.widget.TextView" && attrs.clickable !== "true") continue;
    if (!text || !DISMISS_BUTTON_PATTERNS.some((re) => re.test(text))) continue;
    // For com.android.chrome, require a native Chrome widget resource-id or Button class so web DOM text is never matched.
    if (pkg === "com.android.chrome" && cls !== "android.widget.Button" && !resId.startsWith("com.android.chrome:id/")) {
      continue;
    }
    const center = parseBounds(attrs.bounds);
    if (!center) continue;
    return { text, pkg, resourceId: resId, x: center.x, y: center.y };
  }
  return null;
}

export function prepareAndroidEmulatorForChrome(adbRun = runAdb) {
  const deviceTime = adbRun(["shell", "date", "+%s"]).trim();
  if (!/^\d+$/.test(deviceTime)) throw new Error("Android ANR monitor could not read device time");
  monitorSinceSec = Number(deviceTime);
  adbRun(["shell", "settings", "put", "global", "hide_error_dialogs", "1"]);
  const cmds = [
    ["shell", "svc", "power", "stayon", "true"],
    ["shell", "settings", "put", "secure", "immersive_mode_confirmations", "confirmed"],
    ["shell", "pm", "grant", "com.android.chrome", "android.permission.POST_NOTIFICATIONS"],
    ["shell", "pm", "grant", "com.android.chrome", "android.permission.CAMERA"],
    ["shell", "pm", "grant", "com.android.chrome", "android.permission.RECORD_AUDIO"],
    ["shell", "appops", "set", "com.android.chrome", "POST_NOTIFICATION", "allow"],
  ];
  for (const args of cmds) {
    try {
      adbRun(args);
    } catch {
      // Some permissions/appops vary across API levels; best-effort pre-configuration.
    }
  }
}

export async function dismissAndroidOverlays({
  adbRun = (args) => execFileSync("adb", args, { encoding: "utf8", timeout: 15_000 }),
  maxAttempts = 5,
  settleMs = 550,
} = {}) {
  assertAndroidErrorState(adbRun);
  const dismissed = [];
  for (let i = 0; i < maxAttempts; i++) {
    let xml = "";
    try {
      adbRun(["shell", "uiautomator", "dump", "/data/local/tmp/a884-ui.xml"]);
      xml = adbRun(["shell", "cat", "/data/local/tmp/a884-ui.xml"]);
    } catch {
      break;
    }
    const anr = visibleAnr(xml);
    if (anr) throw new AndroidAnrError(anr.code, anr.title, Date.now());
    const target = findDismissibleOverlayTarget(xml);
    if (!target) break;
    try {
      adbRun(["shell", "input", "tap", String(target.x), String(target.y)]);
      dismissed.push(target);
      console.log(`[A884-SOAK] Dismissed Android overlay button "${target.text}" (${target.pkg}) at (${target.x},${target.y})`);
    } catch {
      break;
    }
    await sleep(settleMs);
  }
  return dismissed;
}

const LAUNCHER_ANR = /^(?:com\.google\.android\.apps\.nexuslauncher\b|Pixel Launcher\b)/i;

/**
 * Clears a hung home-screen app left over from the emulator boot. Call only BEFORE the guest joins.
 * Anything else (Chrome, Connect, another system app, or a launcher that keeps hanging) still fails,
 * and after the join dismissAndroidOverlays treats every ANR as a failure.
 */
export async function settleAndroidBeforeJoin({ maxRecoveries = 3, recoverMs = 5_000, adbRun = runAdb, ...options } = {}) {
  for (let recoveries = 0; ; recoveries++) {
    try {
      await dismissAndroidOverlays({ ...options, adbRun });
      return recoveries;
    } catch (error) {
      const launcherHung = error instanceof AndroidAnrError && error.code === "foreign-anr-dialog"
        && LAUNCHER_ANR.test(error.detail);
      if (!launcherHung || recoveries >= maxRecoveries) throw error;
      console.log(`[A884-SOAK] Launcher hung before the join, restarting it (${recoveries + 1}/${maxRecoveries}): ${error.detail}`);
      adbRun(["shell", "am", "force-stop", "com.google.android.apps.nexuslauncher"]);
      await sleep(recoverMs);
    }
  }
}
