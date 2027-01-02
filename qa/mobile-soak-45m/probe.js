(() => {
  if (window.__mobileSoak) return;
  const cfg = window.__mobileSoakCfg || {
    role: "host",
    freq: 440,
    width: 640,
    height: 360,
    color: "#1d4ed8",
    label: "HOST",
    fault: "none",
  };

  const tOrigin = performance.now();
  let faultActive = false;
  let videoFrozen = false;
  let outCtx = null;
  const micNodes = [];
  const camTracks = []; // { track }
  const pcs = [];
  const rtpAudioMonitors = new Map(); // track.id -> monitor
  const appAudioTaps = []; // { ctx, analyser, timeBuf, tappedNodes }
  const videoMonitors = new Map(); // videoEl -> monitor
  const prevRtpStats = new WeakMap();
  const pageErrors = [];
  const keepAlive = [];

  window.addEventListener("error", (e) => pageErrors.push(String(e?.message || e)));
  window.addEventListener("unhandledrejection", (e) => pageErrors.push(String(e?.reason || e)));

  // ---- Intercept AudioNode.prototype.connect to tap Connect's actual AudioContext playback ----
  const origConnect = AudioNode.prototype.connect;
  function getOrCreateAppTap(ctx) {
    if (!ctx || ctx.__isSoakSynth) return null;
    let tap = appAudioTaps.find((t) => t.ctx === ctx);
    if (!tap) {
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 4096;
      analyser.smoothingTimeConstant = 0;
      const mute = ctx.createGain();
      mute.gain.value = 0;
      origConnect.call(analyser, mute);
      origConnect.call(mute, ctx.destination);
      tap = {
        ctx,
        analyser,
        timeBuf: new Float32Array(analyser.fftSize),
        tappedNodes: new WeakSet(),
      };
      appAudioTaps.push(tap);
    }
    return tap;
  }

  AudioNode.prototype.connect = function (dest, ...rest) {
    const res = origConnect.apply(this, [dest, ...rest]);
    try {
      const ctx = this.context;
      if (ctx && !ctx.__isSoakSynth && dest === ctx.destination) {
        const tap = getOrCreateAppTap(ctx);
        if (tap && this !== tap.analyser && !tap.tappedNodes.has(this)) {
          tap.tappedNodes.add(this);
          origConnect.call(this, tap.analyser);
        }
      }
    } catch {}
    return res;
  };

  // ---- Synthetic camera track ----
  function makeCameraTrack(w, h) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    let frame = 0;
    let stopped = false;
    const draw = () => {
      if (stopped || videoFrozen) return;
      frame++;
      ctx.fillStyle = cfg.color || "#1d4ed8";
      ctx.fillRect(0, 0, w, h);
      const x = (frame * 13) % w;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(x, 0, Math.max(24, w * 0.08), h);
      const y = (frame * 9) % h;
      ctx.fillStyle = "#facc15";
      ctx.fillRect(0, y, w, Math.max(18, h * 0.07));
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(16, 16, Math.min(w - 32, 260), 74);
      ctx.fillStyle = "#f8fafc";
      ctx.font = "bold 24px monospace";
      ctx.fillText(`${cfg.label} ${cfg.freq}Hz`, 26, 48);
      ctx.fillText(`F:${frame}`, 26, 78);
    };
    draw();
    const fps = cfg.fps || 12;
    const timer = setInterval(draw, Math.round(1000 / fps));
    const stream = canvas.captureStream(fps);
    const track = stream.getVideoTracks()[0];
    const settings = { deviceId: "soak-cam-1", groupId: "g-cam", width: w, height: h, frameRate: fps };
    try {
      Object.defineProperty(track, "label", { configurable: true, get: () => `${cfg.label} Camera` });
      Object.defineProperty(track, "getSettings", { configurable: true, value: () => ({ ...settings }) });
      Object.defineProperty(track, "getCapabilities", { configurable: true, value: () => ({ deviceId: "soak-cam-1", width: { min: 160, max: 1920 }, height: { min: 120, max: 1080 } }) });
      Object.defineProperty(track, "getConstraints", { configurable: true, value: () => ({ deviceId: "soak-cam-1" }) });
      Object.defineProperty(track, "applyConstraints", { configurable: true, value: async () => undefined });
      const origStop = track.stop.bind(track);
      Object.defineProperty(track, "stop", {
        configurable: true,
        value: () => {
          stopped = true;
          clearInterval(timer);
          origStop();
        },
      });
    } catch {}
    keepAlive.push(canvas, stream);
    camTracks.push({ track });
    return track;
  }

  // WebKit can leave the synthetic source suspended after the first request (run 53181781953: clock 0 -> 0).
  // This touches only the probe's own context, never one of Connect's.
  function keepSourceRunning() {
    if (outCtx && outCtx.state !== "running" && outCtx.state !== "closed") outCtx.resume().catch(() => {});
  }

  // ---- Synthetic microphone track (full WebRTC track metadata, no .clone() issues) ----
  function makeMicTrack() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!outCtx) {
      outCtx = new AC();
      outCtx.__isSoakSynth = true;
      setInterval(keepSourceRunning, 1000);
    }
    outCtx.resume().catch(() => {});
    const osc = outCtx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = faultActive && cfg.fault === "pitch-drift" ? (cfg.freq || 440) + 35 : (cfg.freq || 440);
    const gain = outCtx.createGain();
    gain.gain.value = faultActive && cfg.fault === "silent-audio" ? 0 : 0.22; // ~ -16 dBFS RMS, clean headroom
    const dest = outCtx.createMediaStreamDestination();
    try {
      dest.channelCount = 1;
      dest.channelCountMode = "explicit";
    } catch {}
    origConnect.call(osc, gain);
    origConnect.call(gain, dest);
    const analyser = outCtx.createAnalyser();
    analyser.fftSize = 4096;
    origConnect.call(gain, analyser);
    osc.start();
    const track = dest.stream.getAudioTracks()[0];
    const settings = {
      deviceId: "soak-mic-1",
      groupId: "g-mic",
      sampleRate: outCtx.sampleRate,
      channelCount: 1,
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
      voiceIsolation: false,
    };
    try {
      Object.defineProperty(track, "label", { configurable: true, get: () => `${cfg.label} Studio Mic` });
      Object.defineProperty(track, "getSettings", { configurable: true, value: () => ({ ...settings }) });
      Object.defineProperty(track, "getCapabilities", {
        configurable: true,
        value: () => ({ deviceId: "soak-mic-1", sampleRate: { min: 48000, max: 48000 }, channelCount: { min: 1, max: 1 } }),
      });
      Object.defineProperty(track, "getConstraints", { configurable: true, value: () => ({ deviceId: "soak-mic-1" }) });
      Object.defineProperty(track, "applyConstraints", { configurable: true, value: async () => undefined });
      const origStop = track.stop.bind(track);
      Object.defineProperty(track, "stop", {
        configurable: true,
        value: () => {
          try { osc.stop(); } catch {}
          try { osc.disconnect(); gain.disconnect(); } catch {}
          origStop();
        },
      });
    } catch {}
    micNodes.push({ osc, gain, track, analyser, timeBuf: new Float32Array(analyser.fftSize) });
    keepAlive.push(dest);
    return track;
  }

  const fakeDevices = [
    { deviceId: "soak-mic-1", groupId: "g-mic", kind: "audioinput", label: `${cfg.label} Studio Mic` },
    { deviceId: "soak-cam-1", groupId: "g-cam", kind: "videoinput", label: `${cfg.label} Camera` },
    { deviceId: "default", groupId: "g-out", kind: "audiooutput", label: "Standard Output" },
  ].map((d) => ({ ...d, toJSON() { return d; } }));

  const fakeGum = async (constraints = {}) => {
    const stream = new MediaStream();
    if (constraints.audio) stream.addTrack(makeMicTrack());
    if (constraints.video) stream.addTrack(makeCameraTrack(cfg.width || 640, cfg.height || 360));
    return stream;
  };

  const md = navigator.mediaDevices || {};
  const mdProxy = new Proxy(md, {
    get(target, prop) {
      if (prop === "getUserMedia") return fakeGum;
      if (prop === "enumerateDevices") return async () => fakeDevices;
      const val = target[prop];
      return typeof val === "function" ? val.bind(target) : val;
    },
  });
  try {
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: mdProxy });
  } catch {
    try {
      navigator.mediaDevices.getUserMedia = fakeGum;
      navigator.mediaDevices.enumerateDevices = async () => fakeDevices;
    } catch {}
  }

  try {
    localStorage.setItem(
      "8020-device-preferences-v1",
      JSON.stringify({
        inputs: ["soak-mic-1"],
        outputs: ["default"],
        microphoneEnabled: true,
        cameraEnabled: true,
      })
    );
  } catch {}

  // ---- Fault trigger API ----
  function triggerFault(kind) {
    if (faultActive || !kind || kind === "none") return;
    faultActive = true;
    if (kind === "silent-audio") {
      for (const m of micNodes) {
        try { m.gain.gain.setValueAtTime(0, outCtx.currentTime); } catch {}
      }
    } else if (kind === "freeze-video") {
      videoFrozen = true;
    } else if (kind === "black-video") {
      videoFrozen = true;
      for (const c of camTracks) {
        try { c.track.stop(); } catch {}
      }
    } else if (kind === "pitch-drift") {
      for (const m of micNodes) {
        try { m.osc.frequency.setValueAtTime((cfg.freq || 440) + 35, outCtx.currentTime); } catch {}
      }
    } else if (kind === "drop-guest") {
      for (const pc of pcs) {
        try { pc.close(); } catch {}
      }
      document.getElementById("leave")?.click();
    }
  }

  // ---- Precomputed Hann window + On-Demand Band-Selective Goertzel (low CPU!) ----
  const HANN_CACHE = new Map();
  function getHann(N) {
    let w = HANN_CACHE.get(N);
    if (!w) {
      w = new Float32Array(N);
      for (let i = 0; i < N; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1));
      HANN_CACHE.set(N, w);
    }
    return w;
  }

  function goertzelMag(windowed, sampleRate, freq) {
    const N = windowed.length;
    const w = (2 * Math.PI * freq) / sampleRate;
    const coeff = 2 * Math.cos(w);
    let s0 = 0;
    let s1 = 0;
    let s2 = 0;
    for (let i = 0; i < N; i++) {
      s0 = windowed[i] + coeff * s1 - s2;
      s2 = s1;
      s1 = s0;
    }
    return Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - coeff * s1 * s2));
  }

  // Part of all energy held by the strongest single line: ~1 for any clean tone, whatever its pitch.
  function strongestLineShare(windowed) {
    const N = windowed.length;
    let energy = 0;
    for (const v of windowed) energy += v * v;
    let [a, b, best] = [0, 0, 0];
    for (let k = 1; k < N / 2; k++) {
      const c = goertzelMag(windowed, N, k) ** 2;
      best = Math.max(best, a + b + c);
      [a, b] = [b, c];
    }
    return (2 * best) / (N * energy);
  }

  const PARTICIPANT_TONES = [440, 550, 660];

  // Non-overlapping bands: 440 +/- 48 [392..488], 550 +/- 48 [502..598], 660 +/- 48 [612..708]
  function measureSingleBand(timeBuf, sampleRate, centerHz) {
    let sumSq = 0;
    let peak = 0;
    for (let i = 0; i < timeBuf.length; i++) {
      const v = timeBuf[i];
      sumSq += v * v;
      const a = Math.abs(v);
      if (a > peak) peak = a;
    }
    const overallRms = Math.sqrt(sumSq / timeBuf.length);
    const overallRmsDb = overallRms > 1e-8 ? 20 * Math.log10(overallRms) : -150;
    const peakDb = peak > 1e-8 ? Number((20 * Math.log10(peak)).toFixed(2)) : -150;
    if (overallRmsDb <= -70) {
      return { rmsDb: -150, overallRmsDb: Number(overallRmsDb.toFixed(2)), peakDb, freqHz: null };
    }
    const N = timeBuf.length;
    const hann = getHann(N);
    const windowed = new Float32Array(N);
    for (let i = 0; i < N; i++) windowed[i] = timeBuf[i] * hann[i];

    let bestF = centerHz;
    let bestMag = -1;
    for (let f = centerHz - 48; f <= centerHz + 48; f += 8) {
      const m = goertzelMag(windowed, sampleRate, f);
      if (m > bestMag) { bestMag = m; bestF = f; }
    }
    let midF = bestF;
    let midMag = bestMag;
    for (let f = Math.max(centerHz - 48, bestF - 8); f <= Math.min(centerHz + 48, bestF + 8); f += 2) {
      const m = goertzelMag(windowed, sampleRate, f);
      if (m > midMag) { midMag = m; midF = f; }
    }
    let fineF = midF;
    let fineMag = midMag;
    for (let f = midF - 2; f <= midF + 2; f += 0.25) {
      const m = goertzelMag(windowed, sampleRate, f);
      if (m > fineMag) { fineMag = m; fineF = f; }
    }
    const rms = (2 * Math.SQRT2 * fineMag) / N;
    const rmsDb = rms > 1e-8 ? Number((20 * Math.log10(rms)).toFixed(2)) : -150;
    // Energy that belongs to no participant's tone. The app tap mixes all of them, so one band alone proves nothing.
    let tonal = rms * rms;
    for (const hz of PARTICIPANT_TONES) if (hz !== centerHz) tonal += ((2 * Math.SQRT2 * goertzelMag(windowed, sampleRate, hz)) / N) ** 2;
    const noiseShare = Number(Math.max(0, 1 - tonal / (overallRms * overallRms)).toFixed(3));
    return {
      noiseShare,
      // Only worth the work when something else dominates.
      ...(noiseShare >= 0.5 ? { lineShare: Number(strongestLineShare(timeBuf.slice(0, 2048).map((v, i) => v * getHann(2048)[i])).toFixed(3)) } : {}),
      rmsDb,
      overallRmsDb: Number(overallRmsDb.toFixed(2)),
      peakDb,
      freqHz: rmsDb >= -52 ? Number(fineF.toFixed(2)) : null,
    };
  }

  // ---- Optional RTP remote audio monitor (for Opus/Speech RTP tracks) ----
  let rtpAudioCtx = null;
  function attachRtpRemoteAudio(track) {
    if (!track || track.kind !== "audio" || rtpAudioMonitors.has(track.id)) return;
    try {
      if (!rtpAudioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        rtpAudioCtx = new AC();
        rtpAudioCtx.__isSoakSynth = true;
      }
      if (rtpAudioCtx.state === "suspended") rtpAudioCtx.resume().catch(() => {});
      const stream = new MediaStream([track]);
      const sinkEl = document.createElement("audio");
      sinkEl.muted = true;
      sinkEl.autoplay = true;
      sinkEl.playsInline = true;
      sinkEl.srcObject = stream;
      sinkEl.style.display = "none";
      (document.body || document.documentElement).appendChild(sinkEl);
      sinkEl.play().catch(() => {});

      const src = rtpAudioCtx.createMediaStreamSource(stream);
      const analyser = rtpAudioCtx.createAnalyser();
      analyser.fftSize = 4096;
      analyser.smoothingTimeConstant = 0;
      const mute = rtpAudioCtx.createGain();
      mute.gain.value = 0;
      origConnect.call(src, analyser);
      origConnect.call(analyser, mute);
      origConnect.call(mute, rtpAudioCtx.destination);

      rtpAudioMonitors.set(track.id, {
        track,
        ctx: rtpAudioCtx,
        analyser,
        timeBuf: new Float32Array(analyser.fftSize),
      });
    } catch {}
  }

  // ---- Remote video monitor (real rendered <video> pixels + presentedFrames) ----
  const sampleCanvas = document.createElement("canvas");
  sampleCanvas.width = 32;
  sampleCanvas.height = 24;
  const sampleCtx = sampleCanvas.getContext("2d", { willReadFrequently: true });

  function getOrAttachVideoMonitor(video) {
    if (videoMonitors.has(video)) return videoMonitors.get(video);
    const mon = {
      presentedFrames: 0,
      lastCallbackFrames: null,
      lastPixels: null,
      deltas: [],
    };
    if (typeof video.requestVideoFrameCallback === "function") {
      const onFrame = (_, meta) => {
        if (Number.isFinite(meta?.presentedFrames)) {
          mon.lastCallbackFrames = meta.presentedFrames;
          mon.presentedFrames = meta.presentedFrames;
        } else {
          mon.presentedFrames++;
        }
        if (video.isConnected) video.requestVideoFrameCallback(onFrame);
      };
      video.requestVideoFrameCallback(onFrame);
    }
    videoMonitors.set(video, mon);
    return mon;
  }

  setInterval(() => {
    const cards = document.querySelectorAll("#videos .video-card");
    for (const card of cards) {
      if (cfg.role !== "host") {
        const lbl = card.querySelector("p")?.textContent?.trim() || "";
        if (lbl && !lbl.includes("LehrerHost")) continue;
      }
      const video = card.querySelector("video");
      if (!video) continue;
      const mon = getOrAttachVideoMonitor(video);
      if (!video.videoWidth || video.readyState < 2) continue;
      try {
        sampleCtx.drawImage(video, 0, 0, sampleCanvas.width, sampleCanvas.height);
        const data = sampleCtx.getImageData(0, 0, sampleCanvas.width, sampleCanvas.height).data;
        if (mon.lastPixels) {
          let diff = 0;
          const nPix = data.length / 4;
          for (let i = 0; i < data.length; i += 4) {
            diff +=
              Math.abs(data[i] - mon.lastPixels[i]) +
              Math.abs(data[i + 1] - mon.lastPixels[i + 1]) +
              Math.abs(data[i + 2] - mon.lastPixels[i + 2]);
          }
          const delta = diff / (nPix * 3);
          mon.deltas.push(delta);
          if (mon.deltas.length > 8) mon.deltas.shift();
        }
        mon.lastPixels = new Uint8ClampedArray(data);
      } catch {}
    }
  }, 400);

  // Message lifetime as the browser confirms it: HD packets older than this are given up by the sender.
  const dataChannels = new WeakMap(); // pc -> [channel]
  function watchDataChannels(pc) {
    const list = [];
    dataChannels.set(pc, list);
    try {
      const create = pc.createDataChannel.bind(pc);
      pc.createDataChannel = (...args) => {
        const channel = create(...args);
        list.push(channel);
        return channel;
      };
      pc.addEventListener("datachannel", (ev) => list.push(ev.channel));
    } catch {}
  }

  // ---- Wrap RTCPeerConnection ----
  const NativePC = window.RTCPeerConnection;
  if (typeof NativePC === "function") {
    function WrappedPC(...args) {
      const pc = new NativePC(...args);
      pcs.push(pc);
      watchDataChannels(pc);
      pc.addEventListener("track", (ev) => {
        if (ev.track?.kind === "audio") attachRtpRemoteAudio(ev.track);
      });
      return pc;
    }
    WrappedPC.prototype = NativePC.prototype;
    Object.setPrototypeOf(WrappedPC, NativePC);
    window.RTCPeerConnection = WrappedPC;
  }

  function findVideoCardForPeer(pc) {
    const rxVideoTracks = pc
      .getReceivers()
      .map((r) => r.track)
      .filter((t) => t && t.kind === "video");
    const ids = new Set(rxVideoTracks.map((t) => t.id));
    const cards = [...document.querySelectorAll("#videos .video-card")];
    for (const card of cards) {
      const v = card.querySelector("video");
      const tracks = v?.srcObject?.getVideoTracks?.() || [];
      if (tracks.some((t) => ids.has(t.id))) {
        return { card, video: v };
      }
    }
    return { card: null, video: null };
  }

  function cardLabel(pc) {
    return findVideoCardForPeer(pc).card?.querySelector("p")?.textContent?.trim() || null;
  }

  // A tile without a picture carries no name for us. Next to the one named place the other one is unambiguous.
  function peerLabel(pc) {
    const label = cardLabel(pc);
    if (label || cfg.role === "host") return label;
    const open = pcs.filter((p) => p.connectionState !== "closed");
    const other = open.length === 2 ? cardLabel(open.find((p) => p !== pc)) : null;
    if (!other) return null;
    return !other.includes("LehrerHost") ? "LehrerHost" : cfg.role === "android" ? "iPhoneSchueler" : "AndroidSchueler";
  }

  function expectedFreqForLabel(label) {
    if (!label) return 440;
    if (label.includes("Android")) return 550;
    if (label.includes("iPhone")) return 660;
    return 440;
  }

  function measureAudioNow(pc, targetHz) {
    // Always track clock from the single primary app AudioContext (never switch clocks mid-run!)
    const primaryCtx = appAudioTaps.find((t) => t.ctx.state !== "closed")?.ctx || rtpAudioCtx || null;
    const pagePerfMs = Number(performance.now().toFixed(2));
    const clockSec = primaryCtx ? Number(primaryCtx.currentTime.toFixed(4)) : null;
    const clockState = primaryCtx ? primaryCtx.state : null;

    let best = { rmsDb: -150, peakDb: -150, freqHz: null, clockSec, clockState, pagePerfMs };
    const appPlayback = [];
    const rtpPlayback = [];
    for (const tap of appAudioTaps) {
      if (tap.ctx.state === "closed") continue;
      try {
        tap.analyser.getFloatTimeDomainData(tap.timeBuf);
        const r = measureSingleBand(tap.timeBuf, tap.ctx.sampleRate, targetHz);
        appPlayback.push({ ...r, clockState: tap.ctx.state });
        if (r.rmsDb > best.rmsDb) {
          best = { ...r, clockSec, clockState, pagePerfMs };
        }
      } catch {}
    }
    const audioReceivers = pc.getReceivers().filter((r) => r.track?.kind === "audio");
    for (const r of audioReceivers) {
      attachRtpRemoteAudio(r.track);
      const mon = rtpAudioMonitors.get(r.track.id);
      if (mon && mon.track.readyState === "live") {
        try {
          mon.analyser.getFloatTimeDomainData(mon.timeBuf);
          const m = measureSingleBand(mon.timeBuf, mon.ctx.sampleRate, targetHz);
          rtpPlayback.push({ ...m, clockState: mon.ctx.state, muted: mon.track.muted });
          if (m.rmsDb > best.rmsDb) {
            best = { ...m, clockSec, clockState, pagePerfMs };
          }
        } catch {}
      }
    }
    return { ...best, appPlayback, rtpPlayback };
  }

  function numericFields(object, fields) {
    return Object.fromEntries(fields.filter((name) => Number.isFinite(object?.[name]))
      .map((name) => [name, object[name]]));
  }

  const rtpFields = [
    "timestamp", "ssrc", "packetsReceived", "packetsSent", "packetsLost", "bytesReceived", "bytesSent",
    "jitter", "jitterBufferDelay", "jitterBufferEmittedCount", "jitterBufferTargetDelay", "jitterBufferMinimumDelay",
    "totalSamplesReceived", "concealedSamples", "silentConcealedSamples", "concealmentEvents",
    "insertedSamplesForDeceleration", "removedSamplesForAcceleration", "audioLevel", "totalAudioEnergy",
    "totalSamplesDuration", "roundTripTime", "packetsDiscarded", "fractionLost",
  ];
  const dataChannelFields = [
    "timestamp", "dataChannelIdentifier", "messagesSent", "messagesReceived", "bytesSent", "bytesReceived",
  ];

  function sampleSource() {
    const capturedAtMs = Date.now();
    const tracks = micNodes.filter(({ track }) => track.readyState === "live").map(({ track, gain, analyser, timeBuf }) => {
      analyser.getFloatTimeDomainData(timeBuf);
      return {
        trackId: track.id,
        sampleRate: outCtx.sampleRate,
        enabled: track.enabled,
        muted: track.muted,
        configuredGain: gain.gain.value,
        ...measureSingleBand(timeBuf, outCtx.sampleRate, cfg.freq),
      };
    });
    const evidence = {
      capturedAtMs,
      clockState: outCtx?.state ?? null,
      clockSec: outCtx?.currentTime ?? null,
      tracks,
    };
    keepSourceRunning(); // after recording the state that was really found
    return evidence;
  }

  // PCM uses an RTC data channel, so this path may legitimately have no audio RTP counters.
  function sampleAppAudio() {
    const debug = window.connectAudioDebug?.();
    if (!Array.isArray(debug?.peers)) return null;
    return {
      mode: ["lossless", "opus", "speech"].includes(debug.mode) ? debug.mode : null,
      contextState: debug.ctx,
      peers: debug.peers.map((peer) => ({
        role: peer.role,
        pcmState: peer.pcm,
        linkOpus: peer.fast?.linkOpus ?? null,
        tx: numericFields(peer.tx, ["accepted", "requested", "skipped", "blocked", "buffered", "backlog", "rttMs"]),
        worker: numericFields(peer.workerStats, ["received", "waiting", "prerollDropped", "blocked", "ageMs"]),
        receive: numericFields(peer.fast?.rx, ["orig", "gaps", "late", "stale", "staleMs", "wrongRev", "reorderStale", "opus", "f32"]),
        playout: numericFields(peer.workerStats?.playout, [
          "targetMs", "reserveMs", "queuedMs", "underrunMs", "underrunEpisodes", "renderedAudioMs",
          "renderedGapMs", "maxForwardGapMs", "maxArrivalRenderGapMs", "dispatchDelayedPackets",
        ]),
        sources: peer.sources.map((source) => ({
          mode: source.mode, muted: source.muted, player: source.player, peak: source.peak ?? null,
        })),
      })),
    };
  }

  const prevDiagnosticRtp = new WeakMap();

  async function samplePeer(pc, index) {
    const { card, video } = findVideoCardForPeer(pc);
    const label = peerLabel(pc);
    const targetHz = expectedFreqForLabel(label);
    const sampledAtMs = Date.now();
    const audioReading = measureAudioNow(pc, targetHz);

    let bufferMs = null;
    let concealmentPct = null;
    let packetsReceived = null;
    let framesDecoded = null;
    const rtp = [];
    const pcm = [];
    const rtpWindows = [];
    let statsAvailable = false;
    try {
      const stats = await pc.getStats();
      const statsAtMs = performance.timeOrigin + performance.now();
      statsAvailable = true;
      const prevMap = prevRtpStats.get(pc) || new Map();
      const nextMap = new Map();
      for (const [id, row] of stats) {
        const kind = row.kind || row.mediaType;
        if (row.type === "data-channel" && row.label === "pcm-v3") {
          pcm.push({ state: row.state, ...numericFields(row, dataChannelFields) });
        }
        if (kind === "audio" && ["inbound-rtp", "remote-inbound-rtp", "outbound-rtp", "remote-outbound-rtp", "media-source"].includes(row.type)) {
          rtp.push({ type: row.type, ...numericFields(row, rtpFields) });
          if (["inbound-rtp", "outbound-rtp", "remote-outbound-rtp"].includes(row.type)) {
            const current = { ...numericFields(row, rtpFields), sampledAtMs: statsAtMs };
            const windows = prevDiagnosticRtp.get(pc) ?? new Map();
            prevDiagnosticRtp.set(pc, windows);
            const previous = windows.get(id);
            rtpWindows.push({ id, type: row.type, ssrc: row.ssrc ?? null,
              localId: row.localId ?? null, ...soakRtpWindow(previous, current),
              packetsSentTotal: current.packetsSent ?? null });
            windows.set(id, current);
          }
        }
        if (row.type !== "inbound-rtp") continue;
        if (kind === "video") framesDecoded = (framesDecoded ?? 0) + (row.framesDecoded || 0);
        if (kind !== "audio") continue;
        nextMap.set(id, row);
        packetsReceived = (packetsReceived ?? 0) + (row.packetsReceived || 0);
        const prev = prevMap.get(id);
        if (prev && row.packetsReceived > prev.packetsReceived) {
          const dEmit = row.jitterBufferEmittedCount - prev.jitterBufferEmittedCount;
          const dDelay = row.jitterBufferDelay - prev.jitterBufferDelay;
          if (dEmit > 0 && dDelay >= 0) bufferMs = Number(((1000 * dDelay) / dEmit).toFixed(1));
          const dSamples = row.totalSamplesReceived - prev.totalSamplesReceived;
          const dConc = row.concealedSamples - prev.concealedSamples;
          if (dSamples > 0 && dConc >= 0) concealmentPct = Number(((100 * dConc) / dSamples).toFixed(2));
        }
      }
      prevRtpStats.set(pc, nextMap);
    } catch {}

    const mon = video ? getOrAttachVideoMonitor(video) : null;
    const rect = video ? video.getBoundingClientRect() : null;
    const qualityFrames = video?.getVideoPlaybackQuality?.()?.totalVideoFrames;
    const presentedFrames =
      mon?.lastCallbackFrames != null
        ? mon.lastCallbackFrames
        : Number.isFinite(qualityFrames)
          ? qualityFrames
          : framesDecoded;
    const recentDeltas = mon ? mon.deltas.slice(-5) : [];
    const pixelDelta = recentDeltas.length ? Number(Math.max(...recentDeltas).toFixed(2)) : null;
    const fullscreen = Boolean(
      card?.classList.contains("video-focused") ||
        (video && document.fullscreenElement?.contains(video)) ||
        video?.webkitDisplayingFullscreen === true
    );

    const heapMb =
      performance.memory && Number.isFinite(performance.memory.usedJSHeapSize)
        ? Number((performance.memory.usedJSHeapSize / (1024 * 1024)).toFixed(2))
        : null;

    return {
      peerIndex: index,
      connectionState: pc.connectionState,
      label,
      tMs: Math.round(performance.now() - tOrigin),
      inCall: document.body.classList.contains("in-call") && !document.getElementById("session")?.hidden,
      audio: {
        ...audioReading,
        sampledAtMs,
        statsAvailable,
        rtp,
        rtpWindows,
        pcm,
        bufferMs,
        concealmentPct,
        packetsReceived,
      },
      video: video
        ? {
            width: video.videoWidth,
            height: video.videoHeight,
            boxWidth: rect ? Math.round(rect.width) : 0,
            boxHeight: rect ? Math.round(rect.height) : 0,
            presentedFrames: Number.isFinite(presentedFrames) ? presentedFrames : null,
            pixelDelta,
            fullscreen,
          }
        : null,
      heapMb,
    };
  }

  // ---- Trace from the first connection on: HD phase, moment of the fallback, route, and what the tones really are ----
  const JOIN_TRACE_ROWS = 300;
  const TRACE_TONES = { host: [440, 550, 660], android: [440], ios: [440] };
  const joinTrace = [];
  let tracing = false;

  // Strongest lines of the whole spectrum, so an unexpected tone is not squeezed into the expected band.
  function spectrumPeaks(analyser, sampleRate) {
    const bins = new Float32Array(analyser.frequencyBinCount);
    analyser.getFloatFrequencyData(bins);
    const peaks = [];
    for (let i = 2; i < bins.length - 1; i++) {
      if (bins[i] > -80 && bins[i] >= bins[i - 1] && bins[i] > bins[i + 1]) {
        peaks.push([Math.round((i * sampleRate) / analyser.fftSize), Math.round(bins[i])]);
      }
    }
    return peaks.sort((a, b) => b[1] - a[1]).slice(0, 8);
  }

  function readTap({ ctx, analyser, timeBuf }, frequencies = TRACE_TONES[cfg.role] || [440]) {
    analyser.getFloatTimeDomainData(timeBuf);
    const tones = {};
    for (const hz of frequencies) tones[hz] = measureSingleBand(timeBuf, ctx.sampleRate, hz);
    return { clockState: ctx.state, sampleRate: ctx.sampleRate, tones, peaks: spectrumPeaks(analyser, ctx.sampleRate) };
  }

  async function traceRoute(pc) {
    const stats = new Map(await pc.getStats());
    const rows = [...stats.values()];
    const pair = stats.get(rows.find((row) => row.type === "transport" && row.selectedCandidatePairId)?.selectedCandidatePairId) ||
      rows.find((row) => row.type === "candidate-pair" && row.nominated && row.state === "succeeded");
    if (!pair) return null;
    const local = stats.get(pair.localCandidateId);
    // Types only: addresses never leave the page.
    return {
      local: local?.candidateType ?? null,
      remote: stats.get(pair.remoteCandidateId)?.candidateType ?? null,
      protocol: local?.protocol ?? null,
      rttMs: Number.isFinite(pair.currentRoundTripTime) ? Math.round(pair.currentRoundTripTime * 1000) : null,
    };
  }

  async function tracePeer(pc) {
    const monitors = [];
    for (const receiver of pc.getReceivers()) {
      if (receiver.track?.kind !== "audio") continue;
      attachRtpRemoteAudio(receiver.track);
      const mon = rtpAudioMonitors.get(receiver.track.id);
      if (mon) monitors.push({ direction: "in", muted: receiver.track.muted, ...readTap(mon) });
    }
    for (const sender of pc.getSenders()) {
      if (sender.track?.kind !== "audio") continue;
      attachRtpRemoteAudio(sender.track); // the track Connect really hands to WebRTC
      const mon = rtpAudioMonitors.get(sender.track.id);
      monitors.push({
        direction: "out",
        trackId: sender.track.id,
        directSynthTrack: micNodes.some(({ track }) => track === sender.track),
        trackSampleRate: sender.track.getSettings?.()?.sampleRate ?? null,
        muted: sender.track.muted,
        enabled: sender.track.enabled,
        ...(mon ? readTap(mon, [cfg.freq || 440]) : {}),
      });
    }
    return {
      label: findVideoCardForPeer(pc).card?.querySelector("p")?.textContent?.trim() || null,
      connectionState: pc.connectionState,
      channels: (dataChannels.get(pc) || []).map((channel) => ({
        label: channel.label, maxPacketLifeTime: channel.maxPacketLifeTime ?? null, maxRetransmits: channel.maxRetransmits ?? null,
      })),
      route: await traceRoute(pc).catch(() => null),
      rtp: monitors,
    };
  }

  function traceFallback() {
    const debug = window.connectAudioDebug?.();
    return (Array.isArray(debug?.peers) ? debug.peers : []).map((peer) => ({
      role: peer.role, lifetime: peer.lifetime ?? null, peerAccepts: peer.peerAccepts ?? null, health: peer.health ?? null,
    }));
  }

  // Recorded blocks that got too old in the page are numbered but never sent: the receiver only sees a gap.
  function traceCapture() {
    const text = document.querySelector("#metrics")?.dataset.captureSnapshot;
    return text ? numericFields(JSON.parse(text), ["expiredPackets", "expiredMs", "rawMaxDelay", "maxDelay", "late"]) : null;
  }

  async function traceOnce() {
    const open = pcs.filter((pc) => pc.connectionState !== "closed");
    if (tracing || !open.length || joinTrace.length >= JOIN_TRACE_ROWS) return;
    tracing = true;
    try {
      const row = {
        atMs: Date.now(),
        source: sampleSource(),
        appAudio: sampleAppAudio(),
        capture: traceCapture(),
        fallback: traceFallback(),
        app: appAudioTaps.filter((tap) => tap.ctx.state !== "closed").map((tap) => readTap(tap)),
        peers: [],
      };
      joinTrace.push(row);
      for (const pc of open) row.peers.push(await tracePeer(pc));
    } catch (error) {
      pageErrors.push("join-trace: " + String(error?.name || error));
    } finally {
      tracing = false;
    }
  }
  setInterval(traceOnce, 1000);

  window.__mobileSoak = {
    joinTrace: () => ({ rows: joinTrace }),
    triggerFault,
    pageErrors: () => [...pageErrors],
    sampleSource,
    sampleAppAudio,
    layoutOverflowPx: () => Math.max(0, Math.round(document.documentElement.scrollWidth - window.innerWidth)),
    async sampleAll() {
      const results = [];
      for (let i = 0; i < pcs.length; i++) {
        const pc = pcs[i];
        if (pc.connectionState === "closed") continue;
        results.push(await samplePeer(pc, i));
      }
      return results;
    },
  };
})();
