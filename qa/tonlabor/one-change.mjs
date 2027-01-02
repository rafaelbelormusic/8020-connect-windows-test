// WebKit -> Chromium, Opus over RTP. One baseline, each case flips exactly one thing. No speaker, no microphone.
// node one-change.mjs <playwright-core dir> <out.json> <connect public dir, or - to skip the cases that need it> [seconds] [case,case] [webkit executable]
import { createServer } from "node:http";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { networkInterfaces } from "node:os";
import { pathToFileURL } from "node:url";

const [pwDir, out, connectDir, secondsArg = "10", only = "", webkitExe = ""] = process.argv.slice(2);
const seconds = Number(secondsArg), HZ = 660;
const { webkit, chromium } = (await import(pathToFileURL(resolve(pwDir, "index.js")))).default;
const ip = Object.values(networkInterfaces()).flat().find((n) => n.family === "IPv4" && !n.internal)?.address ?? "127.0.0.1";
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

// plain = no SDP is touched at all.
const base = { engine: "webkit", rate: 0, channels: 1, stereo: false, ptime: 0, red: false, chain: false, monitor: false, connect: false, source: "osc" };
const cases = {
  "chromium plain": { engine: "chromium" },
  "webkit plain": {},
  "webkit stereo": { stereo: true },
  "webkit ptime10": { ptime: 10 },
  "webkit ptime20": { ptime: 20 },
  "webkit red": { red: true },
  "webkit rate44100": { rate: 44100 },
  "webkit rate48000": { rate: 48000 },
  "webkit source2ch": { channels: 2 },
  "webkit chain": { chain: true },
  "webkit monitor": { monitor: true },
  "webkit hd-switch": { hdSwitch: true },
  "webkit connect": { connect: true },
  "webkit connect legacy": { connect: true, legacy: true },
  "webkit tonlabor": { stereo: true, ptime: 20 },
  "chromium connect": { engine: "chromium", connect: true },
};

function tools() {
  window.meter = (ctx, node) => {
    const a = ctx.createAnalyser();
    a.fftSize = 32768;
    a.smoothingTimeConstant = 0;
    node.connect(a);
    return a;
  };
  // share: part of all energy (50 Hz to 20 kHz) that sits within 20 Hz of the tone. Clean tone ~1, noise ~0.
  window.reading = (a, hz) => {
    const bins = new Float32Array(a.frequencyBinCount), pcm = new Float32Array(a.fftSize);
    a.getFloatFrequencyData(bins);
    a.getFloatTimeDomainData(pcm);
    const width = a.context.sampleRate / a.fftSize;
    let all = 0, near = 0, top = 0, rms = 0;
    for (let i = Math.ceil(50 / width); i < Math.min(bins.length, 20000 / width); i++) {
      const e = 10 ** (bins[i] / 10);
      all += e;
      if (Math.abs(i * width - hz) <= 20) near += e;
      if (!top || bins[i] > bins[top]) top = i;
    }
    for (const x of pcm) rms += x * x;
    // Repeated blocks: correlation with itself 10 and 20 ms later (660 Hz: cos(2*pi*6.6)=-0.81 and 0.31).
    const again = (ms) => {
      const d = Math.round(a.context.sampleRate * ms / 1000);
      let xy = 0, xx = 0;
      for (let i = 0; i + d < pcm.length; i++) { xy += pcm[i] * pcm[i + d]; xx += pcm[i] * pcm[i]; }
      return +(xy / (xx || 1)).toFixed(3);
    };
    return { hz: +(top * width).toFixed(1), share: +(near / (all || 1)).toFixed(4), rms: +Math.sqrt(rms / pcm.length).toFixed(4), same10: again(10), same20: again(20) };
  };
  window.gathered = async (pc) => {
    for (let i = 0; i < 30 && pc.iceGatheringState !== "complete"; i++) await new Promise((d) => setTimeout(d, 100));
    return pc.localDescription.sdp;
  };
  window.codecStats = async (pc, kind) => {
    const all = [...(await pc.getStats()).values()];
    return all.filter((x) => x.type === kind && x.kind === "audio").map((x) => {
      const c = all.find((y) => y.id === x.codecId) ?? {};
      const keep = {};
      for (const k of ["packetsSent", "bytesSent", "packetsReceived", "bytesReceived", "packetsLost", "concealedSamples", "totalSamplesReceived", "fecPacketsReceived", "insertedSamplesForDeceleration", "removedSamplesForAcceleration"]) if (k in x) keep[k] = x[k];
      return { mimeType: c.mimeType, payloadType: c.payloadType, sdpFmtpLine: c.sdpFmtpLine, channels: c.channels, clockRate: c.clockRate, ...keep };
    });
  };
}
// Audio part only, without credentials, addresses, fingerprints.
const audioSdp = (sdp) => sdp.split(/(?=^m=)/m).filter((s) => s.startsWith("m=audio")).join("").split(/\r?\n/).filter((l) => /^(m=|a=rtpmap|a=fmtp|a=ptime|a=maxptime|a=rtcp-fb|a=extmap|a=sendrecv|a=sendonly|a=recvonly)/.test(l)).map((l) => l.replace(/^m=audio \d+/, "m=audio P"));

// Both ends sit on this machine: every candidate points to ADDR. On Linux the LAN address, as in opus-ton.mjs, which connected there.
const ADDR = process.env.ADDR || (process.platform === "linux" ? ip : "127.0.0.1");
const here = (sdp) => sdp.replace(/^(a=candidate:\S+ \d+ udp \d+ )\S+/gim, `$1${ADDR}`);
async function measure(name, flip) {
  const o = { ...base, ...flip };
  const args = ["--autoplay-policy=no-user-gesture-required", "--disable-features=WebRtcHideLocalIpsWithMdns", "--mute-audio"];
  const sender = await (o.engine === "webkit" ? webkit.launch(webkitExe ? { executablePath: webkitExe } : {}) : chromium.launch({ args }));
  const receiver = await chromium.launch({ args });
  try {
    const from = await sender.newPage(), to = await receiver.newPage();
    for (const page of [from, to]) { await page.goto(origin); await page.evaluate(tools); }
    await from.click("button");
    const offer = await from.evaluate(async ({ o, hz }) => {
      const first = new AudioContext(o.rate ? { sampleRate: o.rate } : {});
      await first.resume();
      const tone = first.createOscillator(), gain = first.createGain(), dest = first.createMediaStreamDestination();
      tone.frequency.value = hz;
      gain.gain.value = 0.22;
      dest.channelCount = o.channels;
      tone.connect(gain).connect(dest);
      tone.start();
      window.meters = { source: meter(first, gain) };
      let stream = dest.stream;
      if (o.chain) {
        const second = new AudioContext();
        await second.resume();
        const input = second.createMediaStreamSource(stream), sent = second.createMediaStreamDestination();
        input.connect(sent);
        window.meters.second = meter(second, input);
        stream = sent.stream;
      }
      if (o.monitor) {
        const extra = new AudioContext();
        await extra.resume();
        window.meters.sentTrack = meter(extra, extra.createMediaStreamSource(stream));
      }
      window.rate = first.sampleRate;
      window.pc = new RTCPeerConnection();
      window.track = stream.getAudioTracks()[0];
      window.sender = pc.addTrack(track, stream);
      if (o.hdSwitch) await sender.replaceTrack(null);
      if (o.connect) await (await import("/connect/bundled-extmaps.js")).setCompatibleLocalDescription(pc, { opusStereo: true, opusPacketMs: "10", audioRedundancy: !o.legacy, legacyAudio: !!o.legacy });
      else {
        if (o.red) (await import("/connect/audio-redundancy.js")).configureAudioRedundancy(pc, true);
        await pc.setLocalDescription(await pc.createOffer());
      }
      return gathered(pc);
    }, { o, hz: HZ });
    const answer = await to.evaluate(async ({ o, sdp }) => {
      window.pc = new RTCPeerConnection({ encodedInsertableStreams: true });
      window.frames = [];
      pc.ontrack = async ({ track, receiver }) => {
        const { readable, writable } = receiver.createEncodedStreams();
        readable.pipeThrough(new TransformStream({
          async transform(frame, next) {
            const bytes = new Uint8Array(frame.data);
            if (frames.length < 400) {
              const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-1", bytes))].slice(0, 6).map((x) => x.toString(16)).join("");
              const meta = frame.getMetadata();
              frames.push({ toc: bytes[0], size: bytes.length, hash, pt: meta.payloadType, ts: meta.rtpTimestamp ?? frame.timestamp, head: [...bytes.slice(0, 12)] });
            }
            next.enqueue(frame);
          },
        })).pipeTo(writable);
        const stream = new MediaStream([track]);
        const element = window.element = new Audio();
        element.muted = true;
        element.srcObject = stream;
        element.play().catch(() => {});
        const ctx = new AudioContext({ sampleRate: 48000 });
        await ctx.resume();
        window.meters = { received: meter(ctx, ctx.createMediaStreamSource(stream)) };
      };
      await pc.setRemoteDescription({ type: "offer", sdp });
      if (o.connect) await (await import("/connect/bundled-extmaps.js")).setCompatibleLocalDescription(pc, { opusStereo: true, opusPacketMs: "10", audioRedundancy: true });
      else {
        if (o.red) (await import("/connect/audio-redundancy.js")).configureAudioRedundancy(pc, true);
        await pc.setLocalDescription(await pc.createAnswer());
      }
      return gathered(pc);
    }, { o, sdp: here(offer) });
    let back = here(answer);
    if (o.stereo) back = back.replace(/(a=fmtp:111 [^\r]*)/, "$1;stereo=1;sprop-stereo=1");
    if (o.ptime) back = back.replace(/a=ptime:\d+\r\n/g, "").replace(/(a=fmtp:111 [^\r]*)/, `$1\r\na=ptime:${o.ptime}`);
    await from.evaluate(async ({ sdp, legacy }) => pc.setRemoteDescription({ type: "answer", sdp: legacy ? (await import("/connect/audio-redundancy.js")).legacyAppleAudioDescription(sdp) : sdp }), { sdp: back, legacy: o.legacy });
    const sdp = { offer: audioSdp(offer), answer: audioSdp(back), candidates: [offer, back].map((s) => (s.match(/a=candidate/g) ?? []).length) };
    for (let i = 0; ; i++) {
      const state = await to.evaluate(() => [pc.connectionState, !!window.meters]);
      if (state[0] === "connected" && state[1]) break;
      if (i === 60) return { name, options: o, error: `not connected (${state[0]}), sender ${await from.evaluate(() => pc.connectionState)}`, sdp };
      await sleep(250);
    }
    if (o.hdSwitch) { await sleep(3000); await from.evaluate(() => sender.replaceTrack(track)); }
    await sleep(3000);
    const rows = [];
    for (let s = 0; s < seconds; s++) {
      const read = (hz) => Object.fromEntries(Object.entries(window.meters).map(([k, a]) => [k, reading(a, hz)]));
      const [a, b] = await Promise.all([from.evaluate(read, HZ), to.evaluate(read, HZ)]);
      rows.push({ ...a, ...b });
      await sleep(900);
    }
    const sent = await from.evaluate(() => codecStats(pc, "outbound-rtp")), got = await to.evaluate(() => codecStats(pc, "inbound-rtp"));
    const frames = await to.evaluate(() => frames);
    return { name, options: o, version: sender.version(), rate: await from.evaluate(() => window.rate), sdp, sent, got, rows, frames };
  } finally {
    await sender.close();
    await receiver.close();
  }
}

const server = createServer((req, res) => {
  if (req.url.startsWith("/connect/")) {
    const file = join(connectDir, req.url.slice(9).replace(/[^\w.-]/g, ""));
    try { return res.writeHead(200, { "content-type": "text/javascript" }).end(readFileSync(file)); } catch { return res.writeHead(404).end(); }
  }
  res.writeHead(200, { "content-type": "text/html" }).end("<!doctype html><button>start</button>");
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = `http://127.0.0.1:${server.address().port}`;
const results = [];
const needsConnect = (c) => c.connect || c.red;
for (const name of only ? only.split(",") : Object.keys(cases).filter((n) => connectDir !== "-" || !needsConnect(cases[n]))) {
  const r = await measure(name, cases[name]).catch((e) => ({ name, error: String(e?.message ?? e).slice(0, 400) }));
  results.push(r);
  if (r.error) { console.log(`${name}: NOT MEASURED ${r.error} ${JSON.stringify(r.sdp?.candidates ?? "")}`); continue; }
  const good = (k) => r.rows.filter((x) => Math.abs(x[k].hz - HZ) <= 2 && x[k].share > 0.9).length;
  const list = (k) => JSON.stringify(r.rows[Math.floor(r.rows.length / 2)][k]);
  console.log(`${name} (${r.version}, ${r.rate} Hz): clean ${Object.keys(r.rows[0]).map((k) => `${k} ${good(k)}/${r.rows.length}`).join(", ")}`);
  console.log(`   received ${list("received")}`);
  console.log(`   sent ${JSON.stringify(r.sent)}\n   got ${JSON.stringify(r.got)}`);
  console.log(`   frames ${r.frames.length}, different ${new Set(r.frames.map((f) => f.hash)).size}, toc ${[...new Set(r.frames.map((f) => f.toc))]}, pt ${[...new Set(r.frames.map((f) => f.pt))]}, step ${[...new Set(r.frames.slice(1).map((f, i) => f.ts - r.frames[i].ts))].slice(0, 6)}`);
}
server.close();
writeFileSync(out, JSON.stringify(results, null, 1));
