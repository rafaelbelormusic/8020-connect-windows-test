// "Session starten" pressed with the real WebKit mouse while the room check is still running.
// Usage: node webkit-mouse.mjs <playwright-core dir> <Connect working copy or https address> <output dir> [attempts] [expected build]
// A working copy gets its own server on a free local port. Nothing in the page or the network is altered.
// Exit 0: every click started the session. Exit 1: at least one was lost. Exit 2: the check itself did not work.
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [pwDir, target, outDir, attemptsArg = "5", expectedBuild = ""] = process.argv.slice(2);
if (!outDir) {
  console.error("Usage: webkit-mouse.mjs <playwright-core dir> <working copy or address> <output dir> [attempts] [expected build]");
  process.exit(2);
}
const attempts = Number(attemptsArg);
const HOLD_MS = 320; // longer than the 250 ms the entry waits before it checks the room
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const out = resolve(outDir);
mkdirSync(out, { recursive: true });

const remote = /^https:/.test(target) ? target.replace(/\/$/, "") : null;
const port = remote ? 0 : await new Promise((done) => {
  const probe = createServer().listen(0, "127.0.0.1", () => {
    const { port: free } = probe.address();
    probe.close(() => done(free));
  });
});
const origin = remote ?? `http://127.0.0.1:${port}`;
const server = remote ? null : spawn(process.execPath, [resolve(target, "server/main.mjs")], {
  cwd: mkdtempSync(join(tmpdir(), "schnellklick-")),
  env: { ...process.env, PORT: String(port), PUBLIC_ORIGIN: origin },
  stdio: ["ignore", "ignore", "inherit"],
});

const rows = [];
let browser;
let broken = null;
let build = null;
try {
  for (let i = 0; i < 40; i++) {
    if (await fetch(origin).then((r) => r.ok, () => false)) break;
    if (i === 39) throw new Error("server did not start");
    await sleep(250);
  }
  if (remote) {
    build = (await (await fetch(`${origin}/build-commit.txt`, { cache: "no-store" })).text()).trim();
    if (expectedBuild && build !== expectedBuild) throw new Error(`address serves ${build}, expected ${expectedBuild}`);
  }
  const { webkit } = (await import(pathToFileURL(resolve(pwDir, "index.js")))).default;
  browser = await webkit.launch();
  for (let n = 1; n <= attempts; n++) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    await page.addInitScript(() => {
      localStorage.setItem("8020-device-preferences-v1", JSON.stringify({ inputs: [], outputs: ["default"], microphoneEnabled: false, cameraEnabled: false }));
      window.__mouse = [];
      for (const type of ["mousedown", "mouseup", "click", "submit"]) {
        document.addEventListener(type, (ev) => window.__mouse.push({ type, trusted: ev.isTrusted, target: ev.target?.id || ev.target?.tagName, room: document.querySelector("#enter-room")?.dataset.targetState, at: Math.round(performance.now()) }), true);
      }
    });
    await page.goto(origin);
    for (let i = 0; i < 60 && !(await page.evaluate(() => window.__connectRoomFormReady === true)); i++) await sleep(100);
    await page.fill("#name", "QA");
    const box = await page.locator("#enter-room").boundingBox();
    if (!box) throw new Error("button not visible");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.locator("#room").focus();
    await page.evaluate(() => {
      window.__redraws = 0;
      new MutationObserver((list) => { window.__redraws += list.length; }).observe(document.querySelector("#enter-room"), { childList: true });
    });
    await page.keyboard.type(`qa-schnellklick-${Date.now().toString(36)}-${n}`);
    await page.mouse.down();
    await sleep(HOLD_MS);
    await page.mouse.up();
    const atRelease = await page.evaluate(() => window.__redraws);
    let started = false;
    for (let i = 0; i < 50 && !started; i++) {
      started = await page.evaluate(() => document.body.classList.contains("in-call"));
      if (!started) await sleep(200);
    }
    const events = await page.evaluate(() => window.__mouse.slice());
    const pressed = events.some((ev) => ev.type === "mousedown" && ev.trusted) && events.some((ev) => ev.type === "mouseup" && ev.trusted);
    if (!pressed) throw new Error(`attempt ${n}: the real mouse press did not reach the page`);
    const down = events.find((ev) => ev.type === "mousedown");
    if (down.room !== "checking") throw new Error(`attempt ${n}: room check was not running at the press (${down.room})`);
    rows.push({ attempt: n, started, redrawsUntilRelease: atRelease, clickSeen: events.some((ev) => ev.type === "click" && ev.trusted), events });
    await page.screenshot({ path: join(out, `attempt-${n}.png`) });
    await context.close();
  }
} catch (error) {
  broken = String(error?.stack || error);
} finally {
  await browser?.close();
  server?.kill();
}

const lost = rows.filter((row) => !row.started).length;
writeFileSync(join(out, "result.json"), JSON.stringify({ target, build, attempts, lost, broken, rows }, null, 2));
for (const row of rows) console.log(`attempt ${row.attempt}: ${row.started ? "session started" : "CLICK LOST"}, click event ${row.clickSeen}, room ${row.events.filter((ev) => /mouse/.test(ev.type)).map((ev) => `${ev.type}=${ev.room}`).join(" ")}, redraws until release ${row.redrawsUntilRelease}`);
if (broken) console.error(broken);
console.log(broken ? "CHECK BROKEN" : lost ? `RED: ${lost} of ${attempts} clicks lost` : `GREEN: ${attempts} of ${attempts}`);
process.exitCode = broken ? 2 : lost ? 1 : 0;
