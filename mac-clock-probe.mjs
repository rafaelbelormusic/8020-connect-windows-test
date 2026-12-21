import fs from 'node:fs';
import { spawn, execFileSync } from 'node:child_process';
import { chromium } from 'playwright';

const BASE = (process.env.BASE || 'https://connect.8020musicschool.com:8443').replace(/\/$/, '');
const APP_BIN = '/Applications/8020 Connect.app/Contents/MacOS/8020 Connect';
const sleep = ms => new Promise(r => setTimeout(r, ms));

const MATRIX_FN = async (durationMs = 10000) => {
  const specs = [
    { name: 'none_interactive_empty', opts: { latencyHint: 'interactive', sinkId: { type: 'none' } }, nodes: false },
    { name: 'none_interactive_osc0', opts: { latencyHint: 'interactive', sinkId: { type: 'none' } }, nodes: true },
    { name: 'none_balanced_osc0', opts: { latencyHint: 'balanced', sinkId: { type: 'none' } }, nodes: true },
    { name: 'none_playback_osc0', opts: { latencyHint: 'playback', sinkId: { type: 'none' } }, nodes: true },
    { name: 'none_48k_interactive', opts: { latencyHint: 'interactive', sampleRate: 48000, sinkId: { type: 'none' } }, nodes: true },
    { name: 'none_0.05s_hint', opts: { latencyHint: 0.05, sinkId: { type: 'none' } }, nodes: true },
    { name: 'device_interactive_empty', opts: { latencyHint: 'interactive' }, nodes: false },
    { name: 'device_interactive_osc0', opts: { latencyHint: 'interactive' }, nodes: true },
    { name: 'device_48k_osc0', opts: { latencyHint: 'interactive', sampleRate: 48000 }, nodes: true },
  ];
  const results = [];
  for (const spec of specs) {
    try {
      const ctx = new AudioContext(spec.opts);
      if (spec.nodes) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        g.gain.value = 0;
        osc.connect(g).connect(ctx.destination);
        osc.start();
      }
      await ctx.resume();
      await new Promise(r => setTimeout(r, 300));
      const t0 = performance.now(), c0 = ctx.currentTime;
      const steps = [];
      let prevT = t0, prevC = c0;
      const end = t0 + durationMs;
      while (performance.now() < end) {
        await new Promise(r => setTimeout(r, 200));
        const nt = performance.now(), nc = ctx.currentTime;
        steps.push([+(nt - prevT).toFixed(1), +((nc - prevC) * 1000).toFixed(2)]);
        prevT = nt; prevC = nc;
      }
      const t1 = performance.now(), c1 = ctx.currentTime;
      const dp = t1 - t0, dc = (c1 - c0) * 1000;
      const driftPct = +(((dc / dp) - 1) * 100).toFixed(3);
      results.push({
        name: spec.name,
        state: ctx.state,
        sinkId: ctx.sinkId,
        sr: ctx.sampleRate,
        baseMs: +(ctx.baseLatency * 1000).toFixed(2),
        outMs: +(ctx.outputLatency * 1000).toFixed(2),
        dpMs: +dp.toFixed(1),
        dcMs: +dc.toFixed(1),
        driftPct,
        visibility: document.visibilityState,
        focus: document.hasFocus(),
        sampleSteps: steps.slice(0, 6),
      });
      await ctx.close();
    } catch (e) {
      results.push({ name: spec.name, error: String(e?.message || e) });
    }
  }
  return results;
};

async function runPlaywrightChrome() {
  console.log('\n=== 1. PLAYWRIGHT CHROMIUM ON MACOS-15 ===');
  const b = await chromium.launch({
    channel: 'chrome',
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'],
  });
  const c = await b.newContext();
  const p = await c.newPage();
  await p.goto(BASE + '/build-commit.txt');
  const res = await p.evaluate(MATRIX_FN, 6000);
  for (const r of res) console.log(JSON.stringify(r));
  await b.close();
}

async function runAppProbe(label, extraArgs, testRoom) {
  console.log(`\n=== ${label} ===`);
  const port = 9333;
  const args = [
    '--remote-debugging-port=' + port,
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    '--autoplay-policy=no-user-gesture-required',
    ...extraArgs,
  ];
  const app = spawn(APP_BIN, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  let stderrCount = 0;
  app.stderr.on('data', d => { if (stderrCount++ < 10) console.log('APP-ERR:', String(d).trim().slice(0, 180)); });
  for (let i = 0; i < 60; i++) {
    await sleep(500);
    try { await fetch(`http://127.0.0.1:${port}/json/version`); break; } catch {}
  }
  await sleep(6000);
  try {
    for (const k of ['Cancel', 'Abbrechen', 'Später', 'Nicht jetzt']) {
      execFileSync('osascript', ['-e', `tell application "System Events" to tell process "8020 Connect" to repeat with w in windows\ntry\nclick button "${k}" of sheet 1 of w\nend try\ntry\nclick button "${k}" of w\nend try\nend repeat`], { encoding: 'utf8', timeout: 10000 });
    }
  } catch {}
  const b = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const origin = new URL(BASE).origin;
  let p = null;
  for (let i = 0; i < 60 && !p; i++) {
    for (const c of b.contexts()) for (const q of c.pages()) if (q.url().startsWith(origin)) p = q;
    if (!p) await sleep(500);
  }
  if (!p) throw Error('App page not found');

  if (!testRoom) {
    await p.goto(BASE + '/build-commit.txt');
    const res = await p.evaluate(MATRIX_FN, 6000);
    for (const r of res) console.log(JSON.stringify(r));
  } else {
    const c = p.context();
    await c.addInitScript(() => {
      const appCtx = [];
      window.__probeCtx = appCtx;
      const OrigAC = window.AudioContext;
      window.AudioContext = function (...a) {
        const ctx = new OrigAC(...a);
        appCtx.push({ ctx, opts: a[0] || null, stack: (new Error().stack || '').split('\n').slice(1, 4).join(' | ') });
        return ctx;
      };
      window.AudioContext.prototype = OrigAC.prototype;
    });
    await p.goto(BASE + '/');
    for (let i = 0; i < 60; i++) {
      const ok = await p.evaluate(() => {
        const b = document.getElementById('enter-room'), f = document.getElementById('room-form');
        return !!b && !b.disabled && typeof (f && f.onsubmit) === 'function';
      }).catch(() => false);
      if (ok) break;
      await sleep(500);
    }
    await p.evaluate(([n, r]) => {
      for (const [k, v] of [['name', n], ['room', r]]) {
        const e = document.getElementById(k);
        if (e) { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }
      }
    }, ['Probe Host', testRoom]);
    await p.click('#enter-room');
    for (let i = 0; i < 60; i++) {
      const inCall = await p.evaluate(() => document.body.classList.contains('in-call')).catch(() => false);
      if (inCall) break;
      await sleep(500);
    }
    await sleep(3000);
    const t0 = await p.evaluate(() => ({
      perf: performance.now(),
      vis: document.visibilityState,
      focus: document.hasFocus(),
      ctxs: (window.__probeCtx || []).map(x => ({
        opts: x.opts,
        sinkId: x.ctx.sinkId,
        sr: x.ctx.sampleRate,
        state: x.ctx.state,
        baseMs: +(x.ctx.baseLatency * 1000).toFixed(2),
        outMs: +(x.ctx.outputLatency * 1000).toFixed(2),
        t: x.ctx.currentTime,
      })),
    }));
    await sleep(20000);
    const t1 = await p.evaluate(() => ({
      perf: performance.now(),
      vis: document.visibilityState,
      focus: document.hasFocus(),
      ctxs: (window.__probeCtx || []).map(x => ({
        opts: x.opts,
        sinkId: x.ctx.sinkId,
        sr: x.ctx.sampleRate,
        state: x.ctx.state,
        baseMs: +(x.ctx.baseLatency * 1000).toFixed(2),
        outMs: +(x.ctx.outputLatency * 1000).toFixed(2),
        t: x.ctx.currentTime,
      })),
    }));
    const dp = t1.perf - t0.perf;
    console.log(`Room probe dp=${dp.toFixed(1)}ms vis=${t0.vis}->${t1.vis} focus=${t0.focus}->${t1.focus}`);
    for (let i = 0; i < t1.ctxs.length; i++) {
      const a = t0.ctxs[i], b2 = t1.ctxs[i];
      const dc = a ? (b2.t - a.t) * 1000 : null;
      const drift = dc != null ? +(((dc / dp) - 1) * 100).toFixed(3) : null;
      console.log(JSON.stringify({ idx: i, ...b2, dcMs: dc != null ? +dc.toFixed(1) : null, driftPct: drift }));
    }
  }
  await b.close().catch(() => {});
  app.kill('SIGTERM');
  await sleep(2000);
}

const mode = process.argv[2] || 'all';
const roomKey = process.env.ROOM_KEY || 'probe';
const room = `qa-clk-${roomKey}-${Date.now().toString(36)}`;

if (mode === 'chrome') {
  await runPlaywrightChrome();
} else if (mode === 'app-matrix') {
  await runAppProbe('2A. ELECTRON 45 (DEFAULT FLAGS) MATRIX', [], null);
  await runAppProbe('2B. ELECTRON 45 (NO-THROTTLE FLAGS) MATRIX', [
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--disable-features=CalculateNativeWinOcclusion',
  ], null);
} else if (mode === 'app-room') {
  await runAppProbe(`3. CONNECT ROOM PROBE (${process.env.LABEL || 'app'})`, [], room);
}
process.exit(0);
