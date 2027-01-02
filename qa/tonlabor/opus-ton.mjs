// Where does the 700 Hz come from when the WebKit "iPhone" plays 660 Hz over the normal call audio (Opus/RTP)?
// Usage: node opus-ton.mjs <playwright-core dir> <output dir> [seconds per case]
// WebKit (or Chromium as the counter-check) sends 660 Hz directly to Chromium on the same machine: no Connect code,
// no relay, no Android. The tone is measured at the source, behind the second audio context and at the receiver.
// Diagnosis only: always exit 0 when every case was measured, exit 2 when one was not.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [pwDir, outDir, secondsArg = "25"] = process.argv.slice(2);
if (!outDir) {
  console.error("Usage: opus-ton.mjs <playwright-core dir> <output dir> [seconds]");
  process.exit(2);
}
const HZ = 660;
// Browsers hide their address behind a .local name; cloud Macs cannot resolve it. Both ends are on this machine.
const ip = Object.values(networkInterfaces()).flat().find((net) => net.family === "IPv4" && !net.internal)?.address ?? "127.0.0.1";
const seconds = Number(secondsArg);
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
mkdirSync(outDir, { recursive: true });
const { webkit, chromium } = (await import(pathToFileURL(resolve(pwDir, "index.js")))).default;

// Runs in both pages. Peaks: the three strongest separate lines between 300 and 1200 Hz.
function tools() {
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  window.peaks = (analyser) => {
    const bins = new Float32Array(analyser.frequencyBinCount);
    analyser.getFloatFrequencyData(bins);
    const width = analyser.context.sampleRate / analyser.fftSize;
    const found = [];
    for (let i = Math.ceil(300 / width); i < 1200 / width; i++) {
      if (bins[i] > bins[i - 1] && bins[i] >= bins[i + 1]) found.push({ hz: Math.round(i * width), db: Math.round(bins[i] * 10) / 10 });
    }
    found.sort((a, b) => b.db - a.db);
    const lines = [];
    for (const line of found) if (lines.length < 3 && lines.every((other) => Math.abs(other.hz - line.hz) > 15)) lines.push(line);
    return lines;
  };
  window.meter = (ctx, node) => {
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 32768;
    analyser.smoothingTimeConstant = 0;
    node.connect(analyser);
    return analyser;
  };
  window.gathered = async (pc) => {
    for (let i = 0; i < 50 && pc.iceGatheringState !== "complete"; i++) await wait(100);
    return pc.localDescription.sdp;
  };
}

async function measure(name, { engine, chain, ptime, load }) {
  const burners = [];
  const sender = await engine.launch(engine === chromium ? { args: ["--autoplay-policy=no-user-gesture-required", "--disable-features=WebRtcHideLocalIpsWithMdns"] } : {});
  const receiver = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required", "--disable-features=WebRtcHideLocalIpsWithMdns"] });
  try {
    const from = await sender.newPage();
    const to = await receiver.newPage();
    for (const page of [from, to]) {
      await page.goto(origin);
      await page.evaluate(tools);
    }
    await from.click("button"); // WebKit starts audio only after a real press
    const offer = await from.evaluate(async ({ hz, chained }) => {
      const first = new AudioContext();
      await first.resume();
      const tone = first.createOscillator();
      tone.frequency.value = hz;
      const gain = first.createGain();
      gain.gain.value = 0.22;
      tone.connect(gain);
      const dest = first.createMediaStreamDestination();
      gain.connect(dest);
      tone.start();
      window.meters = { source: meter(first, gain) };
      let stream = dest.stream;
      if (chained) {
        const second = new AudioContext();
        await second.resume();
        const input = second.createMediaStreamSource(stream);
        const sent = second.createMediaStreamDestination();
        input.connect(sent);
        window.meters.second = meter(second, input);
        stream = sent.stream;
      }
      window.pc = new RTCPeerConnection();
      pc.addTrack(stream.getAudioTracks()[0], stream);
      await pc.setLocalDescription(await pc.createOffer());
      return gathered(pc);
    }, { hz: HZ, chained: chain });
    const answer = await to.evaluate(async ({ sdp, packet }) => {
      window.pc = new RTCPeerConnection();
      pc.ontrack = async ({ track }) => {
        const stream = new MediaStream([track]);
        const element = new Audio();
        element.muted = true;
        element.srcObject = stream;
        await element.play();
        const ctx = new AudioContext();
        await ctx.resume();
        window.meters = { received: meter(ctx, ctx.createMediaStreamSource(stream)) };
      };
      await pc.setRemoteDescription({ type: "offer", sdp });
      await pc.setLocalDescription(await pc.createAnswer());
      const text = await gathered(pc);
      // The same preferences Connect asks for: stereo and the packet length.
      return text.replace(/a=ptime:\d+\r\n/g, "").replace(/(a=fmtp:111 [^\r]*)/, `$1;stereo=1;sprop-stereo=1\r\na=ptime:${packet}`);
    }, { sdp: offer, packet: ptime });
    await from.evaluate((sdp) => pc.setRemoteDescription({ type: "answer", sdp }), answer);
    for (let i = 0; ; i++) {
      if ((await to.evaluate(() => pc.connectionState)) === "connected" && (await to.evaluate(() => !!window.meters))) break;
      if (i === 60) throw new Error(`${name}: not connected (${await to.evaluate(() => pc.connectionState)})`);
      await sleep(250);
    }
    for (let i = 0; i < load; i++) burners.push(spawn(process.execPath, ["-e", "for(;;);"], { stdio: "ignore" }));
    await sleep(2000);
    const rows = [];
    for (let s = 0; s < seconds; s++) {
      const read = () => Object.fromEntries(Object.entries(window.meters).map(([key, analyser]) => [key, peaks(analyser)]));
      const [a, b] = await Promise.all([from.evaluate(read), to.evaluate(read)]);
      rows.push({ ...a, ...b });
      await sleep(1000);
    }
    const stats = await to.evaluate(async () => {
      for (const item of (await pc.getStats()).values()) {
        if (item.type === "inbound-rtp") {
          const { packetsReceived, packetsLost, totalSamplesReceived, concealedSamples, concealmentEvents, insertedSamplesForDeceleration, removedSamplesForAcceleration } = item;
          return { packetsReceived, packetsLost, totalSamplesReceived, concealedSamples, concealmentEvents, insertedSamplesForDeceleration, removedSamplesForAcceleration };
        }
      }
      return null;
    });
    const wrong = {};
    for (const key of Object.keys(rows[0])) wrong[key] = rows.filter((row) => !row[key][0] || Math.abs(row[key][0].hz - HZ) > 8).length;
    return { name, seconds: rows.length, wrong, stats, rows };
  } finally {
    for (const burner of burners) burner.kill();
    await sender.close();
    await receiver.close();
  }
}

// Sender and receiver in one page of the same browser.
async function measureInside(name, { engine, ptime }) {
  const browser = await engine.launch(engine === chromium ? { args: ["--autoplay-policy=no-user-gesture-required"] } : {});
  try {
    const page = await browser.newPage();
    await page.goto(origin);
    await page.evaluate(tools);
    await page.click("button");
    await page.evaluate(async ({ hz, packet, address }) => {
      const open = (candidate) => ({ candidate: candidate.candidate.replace(/\S+\.local/, address), sdpMid: candidate.sdpMid, sdpMLineIndex: candidate.sdpMLineIndex });
      window.candidates = [];
      const ctx = new AudioContext();
      await ctx.resume();
      const tone = ctx.createOscillator();
      tone.frequency.value = hz;
      const gain = ctx.createGain();
      gain.gain.value = 0.22;
      tone.connect(gain);
      const dest = ctx.createMediaStreamDestination();
      gain.connect(dest);
      tone.start();
      window.meters = { source: meter(ctx, gain) };
      const a = new RTCPeerConnection();
      const b = window.pc = new RTCPeerConnection();
      a.onicecandidate = ({ candidate }) => candidate?.candidate && (window.candidates.push(candidate.candidate), b.addIceCandidate(open(candidate)));
      b.onicecandidate = ({ candidate }) => candidate?.candidate && a.addIceCandidate(open(candidate));
      const early = b.addIceCandidate.bind(b);
      let ready;
      const described = new Promise((done) => { ready = done; });
      b.addIceCandidate = (candidate) => described.then(() => early(candidate));
      const back = a.addIceCandidate.bind(a);
      let answered;
      const complete = new Promise((done) => { answered = done; });
      a.addIceCandidate = (candidate) => complete.then(() => back(candidate));
      b.ontrack = async ({ track }) => {
        const stream = new MediaStream([track]);
        const element = window.element = new Audio();
        element.muted = true;
        element.srcObject = stream;
        element.play().catch(() => {});
        window.meters.received = meter(ctx, ctx.createMediaStreamSource(stream));
      };
      a.addTrack(dest.stream.getAudioTracks()[0], dest.stream);
      await a.setLocalDescription(await a.createOffer());
      await b.setRemoteDescription(a.localDescription);
      ready();
      await b.setLocalDescription(await b.createAnswer());
      await a.setRemoteDescription({ type: "answer", sdp: b.localDescription.sdp.replace(/a=ptime:\d+\r\n/g, "").replace(/(a=fmtp:111 [^\r]*)/, `$1;stereo=1;sprop-stereo=1\r\na=ptime:${packet}`) });
      answered();
    }, { hz: HZ, packet: ptime, address: ip });
    for (let i = 0; (await page.evaluate(() => pc.connectionState)) !== "connected"; i++) {
      if (i === 60) throw new Error(`not connected (${await page.evaluate(() => `${pc.connectionState}, ${window.candidates.length} candidates`)})`);
      await sleep(250);
    }
    await sleep(2000);
    const rows = [];
    for (let s = 0; s < seconds; s++) {
      rows.push(await page.evaluate(() => Object.fromEntries(Object.entries(window.meters).map(([key, analyser]) => [key, peaks(analyser)]))));
      await sleep(1000);
    }
    const wrong = {};
    for (const key of Object.keys(rows[0])) wrong[key] = rows.filter((row) => !row[key][0] || Math.abs(row[key][0].hz - HZ) > 8).length;
    return { name, seconds: rows.length, wrong, rows };
  } finally {
    await browser.close();
  }
}

const server = createServer((_, res) => res.writeHead(200, { "content-type": "text/html" }).end("<!doctype html><button>start</button>"));
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = `http://127.0.0.1:${server.address().port}`;

const cases = [
  ["chromium 10ms chain", { engine: chromium, chain: true, ptime: 10, load: 0 }],
  ["webkit 20ms direct", { engine: webkit, chain: false, ptime: 20, load: 0 }],
  ["webkit 10ms direct", { engine: webkit, chain: false, ptime: 10, load: 0 }],
  ["webkit 20ms chain", { engine: webkit, chain: true, ptime: 20, load: 0 }],
  ["webkit 10ms chain", { engine: webkit, chain: true, ptime: 10, load: 0 }],
  ["webkit 10ms chain, busy machine", { engine: webkit, chain: true, ptime: 10, load: 4 }],
  ["chromium 10ms chain, busy machine", { engine: chromium, chain: true, ptime: 10, load: 4 }],
];
const inside = [
  ["chromium 10ms inside one page", { engine: chromium, ptime: 10 }],
  ["webkit 20ms inside one page", { engine: webkit, ptime: 20 }],
  ["webkit 10ms inside one page", { engine: webkit, ptime: 10 }],
];
const results = [];
for (const [name, options] of [...inside, ...(process.platform === "darwin" ? [] : cases)]) {
  const result = await (inside.some(([other]) => other === name) ? measureInside : measure)(name, options).catch((error) => ({ name, error: String(error?.message || error) }));
  results.push(result);
  if (result.error) console.log(`${name}: NOT MEASURED ${result.error}`);
  else {
    console.log(`${name}: seconds with the strongest line off ${HZ} Hz ${JSON.stringify(result.wrong)} of ${result.seconds}, ${JSON.stringify(result.stats)}`);
    for (const row of [result.rows[3], result.rows[Math.floor(result.rows.length / 2)], result.rows.at(-1)]) console.log("   ", JSON.stringify(row));
  }
}
server.close();
writeFileSync(join(outDir, "opus-ton.json"), JSON.stringify(results, null, 2));
process.exitCode = results.some((result) => result.error) ? 2 : 0;
