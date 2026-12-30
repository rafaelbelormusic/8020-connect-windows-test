// Pre-lesson AudioContext clock sanity check for macOS cloud runners.
// Measures AudioContext.currentTime against performance.now() before the lesson starts and
// aborts early (exit 3) as an infrastructure failure if drift exceeds ±0.3 %.
// Never loosens any report threshold and never counts an aborted run as green.
import { pathToFileURL } from 'node:url';

export function evaluateClockDrift({
  perfStartMs,
  perfEndMs,
  ctxStartSec,
  ctxEndSec,
  ctxState,
  maxDriftPct = 0.3,
  minDurationSec = 3,
}) {
  if (ctxState !== 'running') {
    return {
      ok: false,
      reason: 'clock-not-running',
      driftPct: null,
      dtSec: null,
      detail: `AudioContext-Zustand ist "${ctxState ?? 'unbekannt'}" statt "running"`,
    };
  }
  const dtSec = (perfEndMs - perfStartMs) / 1000;
  const dCtx = ctxEndSec - ctxStartSec;
  if (!Number.isFinite(dtSec) || dtSec < minDurationSec || !Number.isFinite(dCtx) || dCtx <= 0) {
    return {
      ok: false,
      reason: 'invalid-window',
      driftPct: null,
      dtSec: Number.isFinite(dtSec) ? +dtSec.toFixed(3) : null,
      detail: `Ungültiges Messfenster (dt=${dtSec}s, dCtx=${dCtx}s)`,
    };
  }
  const driftPct = +(((dCtx / dtSec) - 1) * 100).toFixed(3);
  const ok = Math.abs(driftPct) <= maxDriftPct;
  return {
    ok,
    reason: ok ? 'ok' : 'clock-drift',
    driftPct,
    dtSec: +dtSec.toFixed(3),
    detail: `AudioContext-Drift ${driftPct.toFixed(3)} % über ${dtSec.toFixed(1)} s (Grenze ±${maxDriftPct} %)`,
  };
}

const PROBE_HTML = '<!doctype html><meta charset="utf-8"><button id="go">go</button><script>' +
  'window.__probe=null;' +
  'document.getElementById("go").addEventListener("click",async()=>{' +
  'const AC=window.AudioContext||window.webkitAudioContext;' +
  'const ctx=new AC({latencyHint:"interactive"});' +
  'await ctx.resume();' +
  'const tWait=performance.now();' +
  'while(ctx.currentTime<=0&&performance.now()-tWait<4000){await new Promise(r=>setTimeout(r,50));}' +
  'window.__ctx=ctx;' +
  '});</script>';

async function measureWithSafari(durationSec) {
  const { Builder, By } = await import('selenium-webdriver');
  let d;
  for (let k = 1; ; k++) {
    try {
      d = await new Builder().forBrowser('safari').build();
      break;
    } catch (e) {
      if (k >= 3) throw e;
      await new Promise(r => setTimeout(r, 5000));
    }
  }
  try {
    await d.get('data:text/html;charset=utf-8,' + encodeURIComponent(PROBE_HTML));
    await (await d.findElement(By.css('#go'))).click();
    const waitEnd = Date.now() + 5000;
    let start = null;
    while (Date.now() < waitEnd) {
      start = await d.executeScript('const c=window.__ctx; return c?{state:c.state,ctx:c.currentTime,perf:performance.now(),sr:c.sampleRate}:null;');
      if (start && start.state === 'running' && start.ctx > 0) break;
      await new Promise(r => setTimeout(r, 100));
    }
    if (!start) return { ctxState: 'missing', perfStartMs: 0, perfEndMs: 0, ctxStartSec: 0, ctxEndSec: 0, sr: null };
    await new Promise(r => setTimeout(r, durationSec * 1000));
    const end = await d.executeScript('const c=window.__ctx; return c?{state:c.state,ctx:c.currentTime,perf:performance.now(),sr:c.sampleRate}:null;');
    await d.executeScript('try{window.__ctx&&window.__ctx.close();}catch{}').catch(() => {});
    return {
      ctxState: end?.state ?? start.state,
      perfStartMs: start.perf,
      perfEndMs: end?.perf ?? start.perf,
      ctxStartSec: start.ctx,
      ctxEndSec: end?.ctx ?? start.ctx,
      sr: end?.sr ?? start.sr ?? null,
    };
  } finally {
    await d.quit().catch(() => {});
  }
}

async function measureWithChrome(durationSec) {
  const pw = await import('playwright');
  const launchOpts = {
    headless: true,
    args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'],
  };
  let browser;
  try {
    browser = await pw.chromium.launch({ ...launchOpts, channel: 'chrome' });
  } catch {
    browser = await pw.chromium.launch(launchOpts);
  }
  try {
    const page = await browser.newPage();
    await page.setContent(PROBE_HTML);
    await page.click('#go');
    const waitEnd = Date.now() + 5000;
    let start = null;
    while (Date.now() < waitEnd) {
      start = await page.evaluate(() => {
        const c = window.__ctx;
        return c ? { state: c.state, ctx: c.currentTime, perf: performance.now(), sr: c.sampleRate } : null;
      });
      if (start && start.state === 'running' && start.ctx > 0) break;
      await new Promise(r => setTimeout(r, 100));
    }
    if (!start) return { ctxState: 'missing', perfStartMs: 0, perfEndMs: 0, ctxStartSec: 0, ctxEndSec: 0, sr: null };
    await new Promise(r => setTimeout(r, durationSec * 1000));
    const end = await page.evaluate(() => {
      const c = window.__ctx;
      return c ? { state: c.state, ctx: c.currentTime, perf: performance.now(), sr: c.sampleRate } : null;
    });
    await page.evaluate(() => window.__ctx?.close?.()).catch(() => {});
    return {
      ctxState: end?.state ?? start.state,
      perfStartMs: start.perf,
      perfEndMs: end?.perf ?? start.perf,
      ctxStartSec: start.ctx,
      ctxEndSec: end?.ctx ?? start.ctx,
      sr: end?.sr ?? start.sr ?? null,
    };
  } finally {
    await browser.close().catch(() => {});
  }
}

async function main() {
  const mode = process.argv[2] || 'chrome';
  const durationSec = Math.max(5, Math.min(30, +(process.argv[3] || 10)));
  const maxDriftPct = Math.max(0.05, Math.min(0.3, +(process.argv[4] || 0.3)));
  const sample = mode === 'safari'
    ? await measureWithSafari(durationSec)
    : await measureWithChrome(durationSec);
  const verdict = evaluateClockDrift({ ...sample, maxDriftPct });
  console.log(JSON.stringify({ mode, durationSec, maxDriftPct, sr: sample.sr, ...verdict }));
  if (!verdict.ok) {
    console.error(`::error::INFRASTRUKTUR-UHRFEHLER (${mode}): ${verdict.detail} — Abbruch vor Unterrichtsbeginn (zählt nie als grün).`);
    process.exit(3);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(err => {
    console.error(`::error::INFRASTRUKTUR-UHRFEHLER: Vorab-Uhrmessung fehlgeschlagen: ${err?.message || err}`);
    process.exit(3);
  });
}
