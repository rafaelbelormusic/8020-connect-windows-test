(() => {
  const U = window.__ut;
  if (!U || U.probe) return;
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 24;
  const drawing = canvas.getContext('2d', { willReadFrequently: true });
  const directions = new Map();
  function direction(index) {
    if (!directions.has(index)) directions.set(index, {
      peer: null, videos: new WeakMap(), previousStats: new Map(), presented: 0, motion: 0,
    });
    return directions.get(index);
  }

  function peerVideos(peer) {
    const tracks = new Set(peer.getReceivers().filter(r => r.track?.kind === 'video').map(r => r.track));
    const ids = new Set([...tracks].map(track => track.id));
    const mounted = [...document.querySelectorAll('.video-card video')];
    const bound = mounted.filter(video =>
      video.srcObject?.getVideoTracks().some(track => tracks.has(track) || ids.has(track.id)));
    const visible = bound.filter(video => video.getClientRects().length && getComputedStyle(video).visibility === 'visible');
    return { mounted, bound, visible };
  }

  function measureVideo(video, received) {
    const { videos } = received;
    if (!videos.has(video)) {
      const reading = { frames: null, countedFrames: null };
      videos.set(video, reading);
      if (video.requestVideoFrameCallback) {
        const onFrame = (_, metadata) => {
          reading.frames = metadata.presentedFrames;
          if (video.isConnected) video.requestVideoFrameCallback(onFrame);
        };
        video.requestVideoFrameCallback(onFrame);
      }
    }
    const data = videos.get(video);
    if (!video.videoWidth || video.readyState < 2) return null;
    drawing.drawImage(video, 0, 0, canvas.width, canvas.height);
    const pixels = drawing.getImageData(0, 0, canvas.width, canvas.height).data;
    let variation = 0;
    let difference = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      variation += Math.abs(pixels[i] - pixels[0]) + Math.abs(pixels[i + 1] - pixels[1]) + Math.abs(pixels[i + 2] - pixels[2]);
      if (data.pixels) difference += Math.abs(pixels[i] - data.pixels[i]) +
        Math.abs(pixels[i + 1] - data.pixels[i + 1]) + Math.abs(pixels[i + 2] - data.pixels[i + 2]);
    }
    const size = pixels.length / 4;
    if (variation / size > 12 && difference / size > 4) received.motion++;
    data.pixels = pixels;
    const frameCounter = data.frames ?? video.getVideoPlaybackQuality?.().totalVideoFrames ?? video.webkitDecodedFrameCount;
    if (Number.isFinite(frameCounter)) {
      if (data.countedFrames !== null && frameCounter >= data.countedFrames) received.presented += frameCounter - data.countedFrames;
      data.countedFrames = frameCounter;
    }
    return {
      width: video.videoWidth, height: video.videoHeight,
      frames: Number.isFinite(frameCounter) ? received.presented : null, motion: received.motion,
    };
  }

  setInterval(() => {
    for (const received of directions.values()) {
      try {
        const video = received.peer && peerVideos(received.peer).visible[0];
        if (video) measureVideo(video, received);
      } catch { /* Missing pixel access remains an unmeasured video window. */ }
    }
  }, 200);

  const clock = (context, id) => context ? {
    time: context.currentTime, state: context.state, rate: context.sampleRate, id,
  } : null;
  let selectedAppClock;
  const currentAppClock = () => {
    const contexts = [...new Set([...U.appCtx, ...U.measuredAppContexts])];
    if (!selectedAppClock || selectedAppClock.state === 'closed') {
      selectedAppClock = contexts.find(c => U.appCtx.includes(c) && c.currentTime > 0) ??
        contexts.find(c => c.state === 'running' && c.currentTime > 0);
    }
    return clock(selectedAppClock, contexts.indexOf(selectedAppClock));
  };
  const faults = new Map([
    ['NotAllowedError', [/kamera/i, /freigab|erlaub|verweig|berechtig/i]],
    ['NotFoundError', [/kamera/i, /schließe.*gerät an|anderes gerät|anderes/i]],
    ['NotReadableError', [/kamera/i, /andere apps|andere tabs|belegt|benutzt/i]],
    ['OverconstrainedError', [/kamera/i, /quellenmenü|einstellung|format|anforderung/i]],
    ['stale-device', [/kamera/i, /quellenmenü|neu wähl|wähle.*neu|ander/i]],
  ]);
  const messages = () => [...document.querySelectorAll(
    '#notice, #app-status-message, #room-action-status, .join-failure, [role=alert], [role=status]',
  )].filter(element => element.getClientRects().length && getComputedStyle(element).visibility !== 'hidden')
    .map(element => element.innerText.trim())
    .filter(Boolean);

  U.probe = {
    begin(index) {
      if (Number.isInteger(index)) {
        directions.delete(index);
        U.take(index);
      } else {
        directions.clear();
        selectedAppClock = undefined;
        U.take();
      }
    },
    peers() {
      return U.pcs.map((pc, index) => {
        const video = peerVideos(pc).visible[0];
        return { index, connected: pc.connectionState === 'connected',
          role: video?.closest('[data-role]')?.dataset.role ?? null,
          name: video?.closest('.video-card')?.querySelector('p')?.innerText ?? null };
      });
    },
    faultNotice(kind, host) {
      const expected = host ? [/kamera|bild/i, /gast|guest|schüler|teilnehmer/i, /kein|nicht|fehlt|ausgefallen|verweig/i] : faults.get(kind);
      return messages().some(message => expected.every(pattern => pattern.test(message)));
    },
    async sample(peerIndex) {
      const timing = performance.now();
      const state = U.state();
      const index = Number.isInteger(peerIndex) ? peerIndex : U.pcs.findLastIndex(pc => pc.connectionState === 'connected');
      const peer = U.pcs[index];
      const received = direction(index);
      const remote = Object.values(U.take(Number.isInteger(peerIndex) ? index : undefined)).filter(c => c.info.pc === index && c.info.remote);
      const audio = remote.length === 1 ? remote[0].rows.map(([t, db, hz, , peakDb, gap, jumps]) => ({
        ms: t - performance.timeOrigin, db, hz, peakDb, gap, jumps,
      })) : [];
      const measure = {
        ms: timing, inCall: state.inCall && !state.waiting, audio, captureGeneration: U.gum,
        audioWorklet: remote.length === 1 && remote[0].worklet,
        liveCaptureTracks: U.returnedInputs.filter(t => t.readyState === 'live').length,
        inboundVideo: null,
        probeClock: clock(U.ctx, 0), appClock: currentAppClock(),
        unavailable: null, bufferMs: null, concealmentPct: null, video: null,
        sourceSize: null,
        captureLost: !U.cfg.syntheticWebkit && U.realInputs.length > 0 && !U.realInputs.some(track => track.readyState === 'live' && !track.muted),
      };
      const camera = document.querySelector('#local-camera video');
      if (camera?.videoWidth) measure.sourceSize = [camera.videoWidth, camera.videoHeight];
      const debug = globalThis.connectAudioDebug?.();
      if (U.remoteSourceAvailability.has(peer)) {
        measure.unavailable = U.remoteSourceAvailability.get(peer) || measure.captureLost;
      } else if (debug?.peers?.length === 1) {
        measure.unavailable = debug.peers[0].sources.some(source => source.unavailable) || measure.captureLost;
      }
      received.peer = peer;
      if (!peer) return measure;
      const stats = await peer.getStats();
      measure.inboundVideo = { tracks: 0, decoded: 0, packets: 0 };
      const next = new Map();
      for (const [id, row] of stats) {
        if (row.type !== 'inbound-rtp') continue;
        const kind = row.kind ?? row.mediaType;
        if (kind === 'video') {
          measure.inboundVideo.tracks++;
          measure.inboundVideo.decoded += row.framesDecoded || 0;
          measure.inboundVideo.packets += row.packetsReceived || 0;
        }
        if (kind !== 'audio') continue;
        next.set(id, row);
        const previous = received.previousStats.get(id);
        if (!previous || row.packetsReceived <= previous.packetsReceived) continue;
        const delta = key => Number.isFinite(row[key]) && Number.isFinite(previous[key])
          ? row[key] - previous[key] : NaN;
        const emitted = delta('jitterBufferEmittedCount');
        const samples = delta('totalSamplesReceived');
        const buffer = 1000 * delta('jitterBufferDelay') / emitted;
        const concealment = 100 * delta('concealedSamples') / samples;
        if (emitted > 0 && Number.isFinite(buffer) && buffer >= 0) measure.bufferMs = Math.max(buffer, measure.bufferMs ?? 0);
        if (samples > 0 && Number.isFinite(concealment) && concealment >= 0 && concealment <= 100) measure.concealmentPct = Math.max(concealment, measure.concealmentPct ?? 0);
      }
      received.previousStats = next;
      const { mounted, bound, visible } = peerVideos(peer);
      const video = visible[0];
      measure.videoBinding = { mounted: mounted.length, bound: bound.length, visible: visible.length };
      measure.fullscreen = visible.some(element =>
        Boolean(element.closest('.video-focused') || document.fullscreenElement?.contains(element) || element.webkitDisplayingFullscreen));
      if (video) measure.video = measureVideo(video, received);
      return measure;
    },
  };
})();
