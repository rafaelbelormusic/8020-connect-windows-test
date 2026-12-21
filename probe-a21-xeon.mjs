import os from 'node:os';
import {chromium} from 'playwright';

const TARGETS = [
  {label: 'BEFORE_LIVE', base: 'https://connect.8020musicschool.com'},
  {label: 'AFTER_STAGING', base: 'https://connect.8020musicschool.com:8443'},
];

const cpuModel = os.cpus()?.[0]?.model || 'unknown';
const isXeon = /xeon|intel/i.test(cpuModel);
console.log(JSON.stringify({event: 'env', platform: process.platform, arch: process.arch, cpus: os.cpus().length, cpuModel, isXeon}));

async function runCase(page, {base, mode, rate, scenario}) {
  await page.goto(base + '/', {waitUntil: 'domcontentloaded'});
  const build = await page.evaluate(async () => {
    try { return (await (await fetch('/build-commit.txt')).text()).trim(); } catch { return '?'; }
  });
  const result = await page.evaluate(async ({mode, rate, scenario}) => {
    const appCtx = new AudioContext({latencyHint: 'interactive', sampleRate: rate});
    const hookCtx = new AudioContext({latencyHint: 'interactive'});
    await appCtx.resume();
    await hookCtx.resume();

    // Load real Connect worklets & WASM from the page's origin
    const wasmAec3 = await WebAssembly.compile(await (await fetch('/vendor/own-echo/aec3.wasm')).arrayBuffer());
    let wasmFast = null;
    if (rate === 48000) {
      const r = await fetch('/vendor/own-echo/echo-block.wasm');
      if (r.ok) wasmFast = await WebAssembly.compile(await r.arrayBuffer());
    }
    await appCtx.audioWorklet.addModule('/own-echo-worklet.js');
    await appCtx.audioWorklet.addModule('/auto-leveler-worklet.js');
    await appCtx.audioWorklet.addModule('/peak-guard-worklet.js');

    const oscMic = appCtx.createOscillator();
    oscMic.frequency.value = 440;
    const micGain = appCtx.createGain();
    micGain.gain.value = 0.25;

    const oscRef = appCtx.createOscillator();
    oscRef.frequency.value = 330;
    const refGain = appCtx.createGain();
    refGain.gain.value = 0.25;

    // Echo bleed into mic so own-echo-presence opens during active phase
    const echoBleed = appCtx.createGain();
    echoBleed.gain.value = 0.15;

    const micSum = appCtx.createGain();
    oscMic.connect(micGain).connect(micSum);
    oscRef.connect(refGain).connect(echoBleed).connect(micSum);

    const silent = appCtx.createGain();
    silent.gain.value = 0;
    silent.connect(appCtx.destination);

    let chain = micSum;
    const nodes = [];
    if (mode === 'full' || mode === 'echo') {
      const echo = new AudioWorkletNode(appCtx, 'own-echo', {
        numberOfInputs: 2, numberOfOutputs: 1, outputChannelCount: [1],
        channelCountMode: 'max', channelInterpretation: 'discrete',
        processorOptions: {module: wasmAec3, ...(wasmFast ? {fast: wasmFast} : {}), channels: 1, allowSilentInput: true},
      });
      chain.connect(echo, 0, 0);
      refGain.connect(echo, 0, 1);
      chain = echo;
      nodes.push(echo);
    }
    if (mode === 'full' || mode === 'leveler') {
      const leveler = new AudioWorkletNode(appCtx, 'auto-leveler', {
        numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1],
        processorOptions: {enabled: true},
      });
      chain.connect(leveler);
      chain = leveler;
      nodes.push(leveler);
    }
    if (mode === 'full') {
      const guard = new AudioWorkletNode(appCtx, 'peak-guard', {
        numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1],
        processorOptions: {ceiling: 0.98, autoRelease: true},
      });
      chain.connect(guard);
      chain = guard;
      nodes.push(guard);
    }
    chain.connect(silent);

    // Keep hookCtx ticking like unterricht-hook.js
    const hOsc = hookCtx.createOscillator();
    const hGain = hookCtx.createGain();
    hGain.gain.value = 0;
    hOsc.connect(hGain).connect(hookCtx.destination);
    hOsc.start();
    oscMic.start();
    oscRef.start();

    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const snap = () => ({perf: performance.now(), app: appCtx.currentTime, hook: hookCtx.currentTime});

    // Phase 1: 5s active signal (opens echo gate & warms biquads + AEC3)
    const p0 = snap();
    await sleep(5000);
    const p1 = snap();
    const activeAppDrift = +(((p1.app - p0.app) / ((p1.perf - p0.perf) / 1000) - 1) * 100).toFixed(2);

    // Phase 2: Silence (windows scenario) or ref-silent/mic-active (host scenario)
    if (scenario === 'all_silent') {
      micGain.gain.value = 0;
      refGain.gain.value = 0;
    } else if (scenario === 'ref_silent') {
      refGain.gain.value = 0;
    }

    const intervals = [];
    let prev = snap();
    const totalSteps = scenario === 'all_silent' ? 7 : 5; // 35s or 25s
    for (let step = 1; step <= totalSteps; step++) {
      await sleep(5000);
      const cur = snap();
      const dt = (cur.perf - prev.perf) / 1000;
      const appDrift = +(((cur.app - prev.app) / dt - 1) * 100).toFixed(2);
      const hookDrift = +(((cur.hook - prev.hook) / dt - 1) * 100).toFixed(2);
      intervals.push({s: step * 5, appDrift, hookDrift});
      prev = cur;
    }

    for (const n of nodes) try { n.port.postMessage({dispose: true}); } catch {}
    await appCtx.close();
    await hookCtx.close();
    return {activeAppDrift, minAppDrift: Math.min(...intervals.map(x => x.appDrift)), minHookDrift: Math.min(...intervals.map(x => x.hookDrift)), intervals};
  }, {mode, rate, scenario});

  return {build, mode, rate, scenario, ...result};
}

const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'],
});
const context = await browser.newContext();
const page = await context.newPage();

const cases = [
  {mode: 'full', rate: 48000, scenario: 'all_silent'},
  {mode: 'full', rate: 48000, scenario: 'ref_silent'},
  {mode: 'full', rate: 44100, scenario: 'all_silent'},
  {mode: 'leveler', rate: 48000, scenario: 'all_silent'},
  {mode: 'echo', rate: 48000, scenario: 'all_silent'},
];

const summary = [];
for (const target of TARGETS) {
  for (const c of cases) {
    const r = await runCase(page, {base: target.base, ...c});
    const row = {target: target.label, cpuModel, isXeon, ...r};
    summary.push(row);
    console.log(JSON.stringify(row));
  }
}

await browser.close();
