// 80/20 Connect modifications: applied DSP configuration readback and
// allocation-free range copies on the warmed, caller-supplied output path.
export const supportedSampleRate = value => Number.isInteger(value) && value >= 8000 && value <= 384000 && value % 100 === 0;
const LEVELS = { low: 1, moderate: 2, high: 3, veryHigh: 4 };
const STATS = 5;
const LATENCY = { 16000: [288, 96], 48000: [910, 288] };
const ESPIPE = 70;
const COPY_QUANTA = [32, 64, 128, 256, 512, 1024, 2048];

function finite(buf, from, to) {
  let bad = 0;
  for (let i = from; i < to; i++) {
    const v = buf[i];
    if (v - v !== 0) {
      buf[i] = 0;
      bad++;
    }
  }
  return bad;
}

// Preserve TypedArray#set overlap semantics without allocating a subarray.
function copyRange(target, at, source, from, to) {
  if (from === 0 && to === source.length) {
    target.set(source, at);
    return;
  }
  const count = to - from;
  const sourceByte = source.byteOffset + from * 4;
  const targetByte = target.byteOffset + at * 4;
  if (target.buffer === source.buffer && targetByte > sourceByte &&
      targetByte < sourceByte + count * 4) {
    for (let i = count - 1; i >= 0; i--) target[at + i] = source[from + i];
  } else {
    for (let i = 0; i < count; i++) target[at + i] = source[from + i];
  }
}

function compile(wasm) {
  if (wasm instanceof WebAssembly.Module) return wasm;
  if (wasm instanceof ArrayBuffer || ArrayBuffer.isView(wasm)) return new WebAssembly.Module(wasm);
  throw new TypeError('webrtc-audio-processing: wasm must be a WebAssembly.Module, an ArrayBuffer or a typed array');
}

function noiseLevel(value) {
  if (value === undefined || value === false) return 0;
  if (value === true) return LEVELS.moderate;
  const level = LEVELS[value];
  if (level === undefined) throw new RangeError(`webrtc-audio-processing: noiseSuppression must be a boolean or one of ${Object.keys(LEVELS).join(', ')}`);
  return level;
}

function vadMode(value) {
  if (value === undefined || value === false) return -1;
  if (value === true) return 1;
  if (Number.isInteger(value) && value >= 0 && value <= 3) return value;
  throw new RangeError('webrtc-audio-processing: vad must be a boolean or an aggressiveness from 0 to 3');
}

export function instantiate(wasm, options = {}) {
  const module = compile(wasm);
  const log = typeof options.log === 'function' ? options.log : null;
  let memory = null;
  let text = '';
  const view = () => new DataView(memory.buffer);
  const imports = {
    env: {
      emscripten_notify_memory_growth() {},
    },
    wasi_snapshot_preview1: {
      clock_time_get(id, precision, out) {
        view().setBigUint64(out, BigInt(Math.round(Date.now() * 1e6)), true);
        return 0;
      },
      fd_write(fd, iovs, count, written) {
        const dv = view();
        let total = 0;
        for (let i = 0; i < count; i++) {
          const ptr = dv.getUint32(iovs + i * 8, true);
          const len = dv.getUint32(iovs + i * 8 + 4, true);
          if (log) {
            for (let k = 0; k < len; k++) {
              const c = dv.getUint8(ptr + k);
              if (c === 10) {
                log(text);
                text = '';
              } else {
                text += String.fromCharCode(c);
              }
            }
          }
          total += len;
        }
        dv.setUint32(written, total, true);
        return 0;
      },
      fd_close() {
        return 0;
      },
      fd_seek() {
        return ESPIPE;
      },
    },
  };
  const instance = new WebAssembly.Instance(module, imports);
  const x = instance.exports;
  memory = x.memory;
  x._initialize();

  function create(opts = {}) {
    const sampleRate = opts.sampleRate;
    if (!supportedSampleRate(sampleRate)) throw new RangeError('own echo: sampleRate needs exact 10 ms frames in the supported range');
    const vad = vadMode(opts.vad);
    const ns = noiseLevel(opts.noiseSuppression);
    let handle = x.wap_create(sampleRate, ns, vad);
    if (!handle) throw new Error('webrtc-audio-processing: the audio processing module could not be created');
    const frame = x.wap_frame(handle);
    const micPtr = x.wap_mic(handle);
    const refPtr = x.wap_ref(handle);
    const outPtr = x.wap_out(handle);
    const statsPtr = x.wap_alloc(STATS * 8);
    const refCap = sampleRate + frame;
    const refRing = new Float32Array(refCap);
    let refStart = 0;
    let refSize = 0;
    let refDropped = 0;
    let refShort = 0;
    let nonFinite = 0;
    let fill = 0;
    let buffer = null;
    let mic = null;
    let ref = null;
    let out = null;
    const outParts = new Map();
    let failed = 0;

    function views() {
      if (buffer !== memory.buffer) {
        buffer = memory.buffer;
        mic = new Float32Array(buffer, micPtr, frame);
        ref = new Float32Array(buffer, refPtr, frame);
        out = new Float32Array(buffer, outPtr, frame);
        outParts.clear();
        // Prepare views once for the supported AudioWorklet quanta, including
        // fractional10ms boundaries at rates such as44.1kHz. Prefixes cover
        // the remainder after a frame boundary; uncommon caller lengths use
        // the nonallocating indexed fallback.
        let step = frame, divisor = 32;
        while (divisor) { const remainder = step % divisor; step = divisor; divisor = remainder; }
        const remember = (from, count) => {
          const key = from * (frame + 1) + count;
          if (!outParts.has(key)) outParts.set(key,
            from === 0 && count === frame ? out : out.subarray(from, from + count));
        };
        for (let from = 0; from < frame; from += step)
          for (const quantum of COPY_QUANTA)
            remember(from, Math.min(quantum, frame - from));
        for (let count = step; count <= frame; count += step) remember(0, count);
      }
    }

    function pushRef(samples, from = 0, to = samples.length) {
      let length = to - from;
      if (length > refCap) {
        refDropped += length - refCap;
        from = to - refCap;
        length = refCap;
      }
      const over = refSize + length - refCap;
      if (over > 0) {
        refStart = (refStart + over) % refCap;
        refSize -= over;
        refDropped += over;
      }
      let at = (refStart + refSize) % refCap;
      let i = 0;
      while (i < length) {
        const k = Math.min(length - i, refCap - at);
        copyRange(refRing, at, samples, from + i, from + i + k);
        nonFinite += finite(refRing, at, at + k);
        i += k;
        at = (at + k) % refCap;
      }
      refSize += length;
    }

    function takeRef() {
      const n = Math.min(frame, refSize);
      let i = 0;
      while (i < n) {
        const k = Math.min(n - i, refCap - refStart);
        copyRange(ref, i, refRing, refStart, refStart + k);
        i += k;
        refStart = (refStart + k) % refCap;
      }
      refSize -= n;
      if (n < frame) {
        ref.fill(0, n);
        refShort += frame - n;
      }
    }

    function live() {
      if (!handle) throw new Error('webrtc-audio-processing: the canceller was destroyed');
    }

    // Creation/preparation occurs outside the rendering callback. Shared
    // module users prepare again after all channel filters have been created.
    views();
    return {
      sampleRate,
      prepare() { live(); views(); },
      configuration() { return typeof x.wap_configuration === 'function' ? x.wap_configuration(handle) : null; },
      frameSize: frame,
      latencySamples: LATENCY[sampleRate] ? LATENCY[sampleRate][0] + (ns ? LATENCY[sampleRate][1] : 0) : null,
      cancel(micIn, refIn, target) {
        live();
        if (!(micIn instanceof Float32Array) || !(refIn instanceof Float32Array)) {
          throw new TypeError('webrtc-audio-processing: cancel(mic, reference) takes two Float32Arrays');
        }
        const n = micIn.length;
        const result = target === undefined ? new Float32Array(n) : target;
        if (!(result instanceof Float32Array) || result.length < n) {
          throw new TypeError('webrtc-audio-processing: the output must be a Float32Array at least as long as mic');
        }
        const refs = refIn.length;
        views();
        let j = 0;
        while (j < n) {
          const k = Math.min(frame - fill, n - j);
          if (j < refs) pushRef(refIn, j, Math.min(j + k, refs));
          copyRange(mic, fill, micIn, j, j + k);
          nonFinite += finite(mic, fill, fill + k);
          const part = outParts.get(fill * (frame + 1) + k);
          if (part) result.set(part, j);
          else copyRange(result, j, out, fill, fill + k);
          fill += k;
          j += k;
          if (fill === frame) {
            takeRef();
            if (x.wap_process(handle) !== 0) failed++;
            views();
            fill = 0;
          }
        }
        if (n < refs) pushRef(refIn, n, refs);
        return result;
      },
      stats() {
        live();
        const have = x.wap_stats(handle, statsPtr);
        const s = new Float64Array(memory.buffer, statsPtr, STATS);
        const voice = vad < 0 ? null : x.wap_voice(handle);
        return {
          delayMs: have & 1 ? s[0] : null,
          erleDb: have & 2 ? s[1] : null,
          erlDb: have & 4 ? s[2] : null,
          divergentFilterFraction: have & 8 ? s[3] : null,
          delayMedianMs: have & 16 ? s[4] : null,
          voice: voice === null || voice < 0 ? null : voice === 1,
          referenceDropped: refDropped,
          referenceShort: refShort,
          nonFiniteSamples: nonFinite,
          errors: failed,
        };
      },
      destroy() {
        if (!handle) return;
        x.wap_destroy(handle);
        x.wap_free(statsPtr);
        outParts.clear();
        handle = 0;
      },
    };
  }

  return { create, memory };
}

export function create(options) {
  if (!options || options.wasm === undefined) {
    throw new TypeError('webrtc-audio-processing: create({ wasm, sampleRate }) needs the wasm (a WebAssembly.Module or its bytes); in Node, import create from "@ai-ecoverse/wasm-webrtc-audio-processing/node"');
  }
  return instantiate(options.wasm, options).create(options);
}
