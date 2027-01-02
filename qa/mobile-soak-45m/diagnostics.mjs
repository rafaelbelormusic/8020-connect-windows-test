export const teacherCaption = /^\s*LehrerHost(?:\s*·.*)?\s*$/;

export function fullscreenSnapshot(doc, point, now = Date.now()) {
  const describe = (element) => {
    if (!element) return null;
    const card = element.closest(".video-card");
    return {
      tag: element.tagName, id: element.id, classes: element.getAttribute("class"),
      card: card && {
        id: card.id, participant: card.querySelector("p")?.textContent?.trim() ?? null,
        member: card.dataset.member ?? null, fullscreenMode: card.dataset.fullscreenMode ?? null, classes: card.className, hidden: card.hidden,
        controls: Array.from(card.querySelectorAll(".participant-video-controls, .video-source-menu"),
          (panel) => ({ classes: panel.className, hidden: panel.hidden, label: panel.getAttribute("aria-label") })),
      },
    };
  };
  return {
    atMs: now, point, hit: point ? describe(doc.elementFromPoint(point.x, point.y)) : null,
    teacherTiles: Array.from(doc.querySelectorAll("#videos .video-card"))
      .filter((card) => /^LehrerHost(?:\s*·.*)?$/.test(card.querySelector("p")?.textContent?.trim() ?? "")).map(describe),
    fullscreenElement: describe(doc.fullscreenElement),
    buttons: Array.from(doc.querySelectorAll('button[aria-label="Vollbild"], button.fullscreen-close'))
      .filter((button) => button.getClientRects().length &&
        doc.defaultView.getComputedStyle(button).visibility === "visible")
      .map((button) => ({ ...describe(button), disabled: button.disabled })),
  };
}

// Serialized into the worker. Per-block samples stay in one bucket and only aggregates cross threads.
export function captureBuckets(send) {
  let row, ages, handoffs;
  const stats = (values) => {
    const sorted = values.sort((a, b) => a - b);
    const at = (p) => sorted[Math.ceil(sorted.length * p) - 1] ?? null;
    return { count: sorted.length, p50: at(.5), p95: at(.95), max: at(1) };
  };
  const flush = () => {
    if (!row) return;
    send({ ...row, expiredAgeMs: stats(ages), handoffMs: stats(handoffs) });
    row = null;
  };
  return {
    record(kind, now, value) {
      const secondMs = Math.floor(now / 1000) * 1000;
      if (row?.secondMs !== secondMs) {
        flush();
        row = { secondMs, received: 0, accepted: 0, expired: 0, ringDropped: 0 };
        ages = [];
        handoffs = [];
      }
      row[kind] += kind === "ringDropped" ? value : 1;
      if (kind === "expired") ages.push(value);
      if (kind === "received" && Number.isFinite(value)) handoffs.push(value);
    },
    flushBefore(now) {
      if (row && now >= row.secondMs + 1000) flush();
    },
  };
}

export function rtpWindow(previous, current) {
  if (previous?.ssrc !== current.ssrc) previous = null;
  const delta = (key) => {
    const before = previous?.[key], after = current[key];
    return Number.isFinite(before) && Number.isFinite(after) && after >= before ? after - before : null;
  };
  return {
    fromMs: previous?.sampledAtMs ?? null, toMs: current.sampledAtMs,
    gapMs: delta("sampledAtMs"), statsGapMs: delta("timestamp"),
    ...Object.fromEntries(["jitterBufferDelay", "jitterBufferTargetDelay", "jitterBufferEmittedCount",
      "insertedSamplesForDeceleration", "removedSamplesForAcceleration", "concealedSamples",
      "packetsReceived", "packetsSent"].map((key) => [key, delta(key)])),
  };
}

export function instrumentModule(file, source) {
  const edits = {
    "capture-worklet.js": [
      ["if(!this.used)return;", `if(!this.used)return;
        const soakAt=Date.now();
        if(this.transportPort){
          const secondMs=Math.floor(soakAt/1000)*1000;
          if(this.soakHandoff?.secondMs!==secondMs){
            if(this.soakHandoff)this.transportPort.postMessage({type:"soak-handoff",row:this.soakHandoff});
            this.soakHandoff={secondMs,offered:0,port:0,ring:0,ringFull:0};
          }
          this.soakHandoff.offered++;
          if(!this.ring)this.soakHandoff.port++;
        }`],
      ["...(this.captureTiming?{emittedAt:Date.now()}: {})", "soakEmittedAt:soakAt,...(this.captureTiming?{emittedAt:soakAt}:{})"],
      ...(source.includes("writeRing(ring)") ? [
        ["{Atomics.add(ring.control,2,1);return;}", "{if(this.soakHandoff)this.soakHandoff.ringFull++;Atomics.add(ring.control,2,1);return;}"],
        ["ring.meta[at]=this.channels;", "if(this.soakHandoff)this.soakHandoff.ring++;ring.meta[at]=this.channels;"],
      ] : []),
    ],
    "channel-worker-core.js": [
      ["export class ChannelWorkerCore", `const soakBuckets = typeof document === "undefined" && typeof globalThis.postMessage === "function"
        ? (${captureBuckets.toString()})(row => globalThis.postMessage({type:"soak-capture",row})) : null;
        if (soakBuckets) setInterval(() => soakBuckets.flushBefore(Date.now()), 250);
        export class ChannelWorkerCore`],
      ["source.port.onmessage=({data})=>this.capture(source,data);", `source.port.onmessage=({data})=>{
        if(data.type==="soak-handoff"){this.emit({type:"soak-handoff",source:source.id,row:data.row});return;}
        this.capture(source,data);
      };`],
      ["try{return this.processCapture(source,data);}", 'if(data.samples)soakBuckets?.record("received",Date.now(),Date.now()-(data.soakEmittedAt??data.emittedAt));try{return this.processCapture(source,data);}'],
      ...(source.includes("if(lowerMs>80){") ?
        [["if(lowerMs>80){", 'if(lowerMs>80){soakBuckets?.record("expired",Date.now(),lowerMs);']] :
        [["if(age?.lowerMs>80){", 'if(age?.lowerMs>80){soakBuckets?.record("expired",Date.now(),age.lowerMs);']]),
      ["const packets=new Map(),budget=", 'soakBuckets?.record("accepted",Date.now());const packets=new Map(),budget='],
      ...(source.includes("new CaptureRingReader") ? [
        ["source.sequence+=count;this.expiredCapturePackets", 'soakBuckets?.record("ringDropped",Date.now(),count);source.sequence+=count;this.expiredCapturePackets'],
      ] : []),
    ],
    "channel-bridge.js": [
      ["if(captureMs+queuedMs>80){", 'if(captureMs+queuedMs>80){globalThis.__soakDiagnostic?.fallbackExpired(captureMs+queuedMs);'],
    ],
    "app.js": [
      ["mediaRecovery.handled(value.peer);globalThis.connectSessionLog", 'mediaRecovery.handled(value.peer);globalThis.__soakDiagnostic?.mode("auto-opus", {reason:value.reason,peer:value.peer,rtt:value.rtt});globalThis.connectSessionLog'],
      ["mode=requestedMode;await syncSourceLevelers", 'mode=requestedMode;if(previous!==mode)globalThis.__soakDiagnostic?.mode("commit",{from:previous,to:mode});await syncSourceLevelers'],
      ["catch(error){mode=previous;for(const source", 'catch(error){const failedMode=mode;mode=previous;if(failedMode!==mode)globalThis.__soakDiagnostic?.mode("commit-rollback",{from:failedMode,to:mode});for(const source'],
      ["fastBlitzBusy=true;void savePolicy", 'fastBlitzBusy=true;globalThis.__soakDiagnostic?.mode("fast-blitz",{to:want});void savePolicy'],
    ],
    "auto-opus.js": [
      ["const run=this.run;this.busy=true;", 'const run=this.run;this.busy=true;globalThis.__soakDiagnostic?.mode("auto-opus-decision",{reason:peer.reason??"hd-stalled",peer:peer.id,targets,rtt:peer.rtt,detail:peer.detail});'],
    ],
    "session-audio-mode.js": [
      ["if(own)await this.apply(value);", 'globalThis.__soakDiagnostic?.mode("choose",{from:previous,to:value,target:id,own});if(own)await this.apply(value);'],
      ["try{if(this.mode()!==next)await this.apply(next);", 'try{if(this.mode()!==next){globalThis.__soakDiagnostic?.mode("policy",{from:this.mode(),to:next,version:state.version,scope:state.audioOverrides?.[access.id]===undefined?"room":"participant",participant:access.id});await this.apply(next);}'],
    ],
  }[file];
  if (!edits) return null;
  for (const [anchor, replacement] of edits) {
    if (source.split(anchor).length !== 2) throw new Error(`Unsupported diagnostic anchor in ${file}: ${anchor}`);
    source = source.replace(anchor, () => replacement);
  }
  return source;
}

export function installDiagnostic(role) {
  const state = { modes: [], capture: [], fallback: [], handoffs: [], clocks: [], longTasks: [] };
  const now = () => performance.timeOrigin + performance.now();
  const fallback = captureBuckets((row) => state.fallback.push(row));
  globalThis.__soakDiagnostic = {
    state,
    fallbackExpired: (age) => fallback.record("expired", Date.now(), age),
    mode: (path, details) => state.modes.push({ atMs: now(), path, ...details }),
  };
  if (role !== "android") return;
  const NativeWorker = globalThis.Worker;
  globalThis.Worker = class extends NativeWorker {
    constructor(url, options) {
      super(url, options);
      if (new URL(url, location.href).pathname.endsWith("/channel-worker.js")) {
        this.addEventListener("message", ({ data }) => {
          if (data?.type === "soak-capture") state.capture.push({ ...data.row, deliveredAtMs: now() });
          if (data?.type === "soak-handoff") state.handoffs.push({ ...data.row, source: data.source, deliveredAtMs: now() });
        });
      }
    }
  };
  if (globalThis.PerformanceObserver?.supportedEntryTypes?.includes("longtask")) {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        state.longTasks.push({ atMs: performance.timeOrigin + entry.startTime, durationMs: entry.duration });
      }
    }).observe({ type: "longtask", buffered: true });
  }
  let previous = now();
  setInterval(() => {
    const atMs = now();
    fallback.flushBefore(Date.now());
    const debug = globalThis.connectAudioDebug?.();
    state.clocks.push({ atMs, gapMs: atMs - previous, contextState: debug?.ctx ?? null, mode: debug?.mode ?? null });
    previous = atMs;
  }, 1000);
}

// Compare completed receiver windows with the independently sampled sender windows.
export function androidSenderIndex(rows) {
  const streams = new Map();
  for (const row of rows) {
    if (!row.clock) continue;
    for (const item of row.hostToAndroid?.audio?.rtpWindows ?? []) {
      if (item.type !== "outbound-rtp" || item.ssrc === null || item.packetsSent === null ||
          item.gapMs === null || item.gapMs <= 0) continue;
      const stream = streams.get(item.ssrc) ?? [];
      stream.push({ ...item, clock: row.clock });
      streams.set(item.ssrc, stream);
    }
  }
  return streams;
}

export function matchAndroidWindows(row, senders) {
  if (!row?.clock) return [];
  return (row.androidToHost?.audio?.rtpWindows ?? []).filter((item) => item.type === "inbound-rtp").map((item) => {
    const { offsetMs, uncertaintyMs } = row.clock;
    const start = item.fromMs === null ? null : item.fromMs + offsetMs;
    const end = item.toMs + offsetMs;
    const senderWindows = start === null ? [] : (senders.get(item.ssrc) ?? []).flatMap((sender) => {
      const senderStart = sender.fromMs + sender.clock.offsetMs;
      const senderEnd = sender.toMs + sender.clock.offsetMs;
      const clockUncertaintyMs = uncertaintyMs + sender.clock.uncertaintyMs;
      // Preserve whole sender windows. Interpolating a burst across a boundary would invent packets.
      const overlapMs = Math.min(end, senderEnd) - Math.max(start, senderStart);
      return overlapMs + clockUncertaintyMs > 0 ? [{
        fromMs: senderStart, toMs: senderEnd, gapMs: sender.gapMs, statsGapMs: sender.statsGapMs,
        packetsSent: sender.packetsSent, packetsSentTotal: sender.packetsSentTotal,
        overlapMs: Math.max(0, overlapMs), clockUncertaintyMs,
      }] : [];
    });
    return { ...item, fromMs: start, toMs: end, clockUncertaintyMs: uncertaintyMs, senderWindows };
  });
}
